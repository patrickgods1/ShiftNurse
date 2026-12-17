/**
 * Page scripts shared by the smoke test and the screenshot harness.
 *
 * Both drive the real window the same way (the welcome flow, the Generate dialog), and a README
 * screenshot taken through a different path than the one the smoke test checks would show a UI
 * nobody verified. Keeping the scripts here means they are written once; this module has no
 * top-level side effects and imports nothing from the smoke harness, so the screenshot mode can
 * load it without also arming the smoke test's timers and exit handling.
 */

import type { BrowserWindow, NativeImage } from 'electron';

/** Wait for a selector, polling, for up to 10 s; resolves with how many matched. */
export const WAIT_FOR = `
  const waitFor = (selector, test = () => true) => new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const found = [...document.querySelectorAll(selector)].filter(test);
      if (found.length > 0 || Date.now() - started > 10000) resolve(found);
      else setTimeout(tick, 100);
    };
    tick();
  });`;

/**
 * First run, through the real UI: the empty database must open on the welcome screen, "Explore a
 * demo unit" must list the three demos, and picking the community med-surg unit must seed it and
 * land on the dashboard without a reload — the renderer's own invalidation has to carry it there.
 * The dashboard's 10 s starts once seeding has finished, however long that took.
 * Every later check runs on that demo; `db/seed/demo/*.test.ts` covers the other two.
 */
export const WELCOME_SCRIPT = `
  (async () => {
    ${WAIT_FOR}
    const api = window.shiftnurse;
    const before = await api.setup.status();
    const welcome = (await waitFor('[data-testid="setup-welcome"]')).length;
    const choices = (await waitFor('[data-testid^="setup-choose-"]')).length;
    const demo = document.querySelector('[data-testid="setup-choose-demo"]');
    if (demo) demo.click();
    const demos = (await waitFor('[data-demo-id]')).length;
    const community = document.querySelector('[data-testid="setup-demo-community-med-surg"]');
    if (community) community.click();
    // Seeding the demo takes as long as the machine needs (the emulated x64 runner once took
    // more than 10 s), so wait for it to finish before giving the dashboard its 10 s to render;
    // otherwise a slow seed reads as a dashboard that never came.
    const seeded = Date.now();
    let after = await api.setup.status();
    while (after.phase !== 'ready' && Date.now() - seeded < 180000) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      after = await api.setup.status();
    }
    const dashboard = (await waitFor('[data-testid="stat-card"]')).length;
    const unit = await api.units.home();
    return { before: before.phase, welcome, choices, demos, dashboard, after: after.phase, mode: after.state?.mode, unit: unit?.name };
  })()`;

/**
 * Reopen the assisted guide from Settings through the bridge. The raw bridge bypasses the
 * renderer's cache invalidation, so the caller reloads before the guide shows.
 */
export const GUIDE_SCRIPT = `
  (async () => {
    location.hash = '#/settings';
    await window.shiftnurse.setup.resume();
    return true;
  })()`;

/** Poll `test` (a JS expression) until truthy or `ms` pass; resolves to its last value. */
export function waitScript(test: string, ms: number): string {
  return `
  new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const value = (() => { ${test} })();
      if (value || Date.now() - started > ${ms}) resolve(value || null);
      else setTimeout(tick, 100);
    };
    tick();
  })`;
}

/**
 * Open the Generate dialog on the Schedule page, choose the variation count and solver, and press
 * Generate once the dialog has an estimate. Resolves with `{ estimate }`, or `{ error }` if the
 * dialog never became ready.
 *
 * `maxIterations` is saved on the unit first, as the API checks pass one; leave it undefined to
 * run at the unit's own budget, in which case the solver settings are not touched at all.
 */
export function generateStartScript(opts: {
  solver: 'hybrid' | 'sa-lns' | 'cp-sat';
  count: number;
  maxIterations?: number;
}): string {
  const dialog = `new Promise((resolve) => {
    location.hash = '#/schedule';
    const started = Date.now();
    const set = (el, value) => {
      const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    };
    let opened = false, configured = false;
    const tick = () => {
      if (Date.now() - started > 20000) return resolve({ error: 'Generate dialog never became ready' });
      if (!opened) {
        const open = document.querySelector('[data-testid="generate-open"]');
        if (open) { open.click(); opened = true; }
        return setTimeout(tick, 100);
      }
      const count = document.querySelector('[data-testid="generate-count"]');
      const solver = document.querySelector('[data-testid="generate-solver"]');
      if (!count || !solver || solver.disabled) return setTimeout(tick, 100);
      if (!configured) { set(count, ${JSON.stringify(String(opts.count))}); set(solver, ${JSON.stringify(opts.solver)}); configured = true; return setTimeout(tick, 300); }
      const estimate = document.querySelector('[data-testid="generate-estimate"]')?.textContent ?? '';
      if (!/Takes/.test(estimate)) return setTimeout(tick, 100);
      document.querySelector('[data-testid="generate-confirm"]').click();
      resolve({ estimate });
    };
    tick();
  })`;
  if (opts.maxIterations === undefined) return `\n  ${dialog}`;
  return `
  (async () => {
    const api = window.shiftnurse;
    const unit = await api.units.home();
    const settings = await api.solverSettings.get(unit.id);
    await api.solverSettings.save(unit.id, { ...settings, maxIterations: ${JSON.stringify(opts.maxIterations)} });
  })().then(() => ${dialog})`;
}

/** Wait up to `timeoutMs` for the Generate dialog's finished summary, with its run rows. */
export function generateSummaryScript(timeoutMs: number): string {
  return waitScript(
    `const done = document.querySelector('[data-testid="generate-finished"][data-state="done"]');
     return done
       ? { runs: done.querySelectorAll('[data-testid="generate-run"][data-state="done"]').length,
           names: [...done.querySelectorAll('[data-testid="generate-run"] th')].map((th) => th.textContent),
           gridBest: !!done.querySelector('[data-testid="generate-grid-best"]') }
       : null;`,
    timeoutMs,
  );
}

/**
 * From the finished summary to the grid: "Preview option N" when an option wins, otherwise "Keep
 * the grid" and the bar's own preview button. Resolves once the differing shifts are outlined and
 * every readout above the grid is the variation's, with the first outlined shift scrolled to.
 */
export const PREVIEW_OPTION_SCRIPT = waitScript(
  `const best = document.querySelector('[data-testid="generate-preview-best"]');
     if (best) { best.click(); return null; }
     const keep = document.querySelector('[data-testid="generate-keep"]');
     if (keep) { keep.click(); return null; }
     const toggle = document.querySelector('[data-testid="candidate-preview"]');
     if (!document.querySelector('[data-testid="preview-banner"]')) {
       if (toggle && !document.querySelector('[data-testid="generate-dialog"]')) toggle.click();
       return null;
     }
     const banner = document.querySelector('[data-testid="preview-banner"]');
     if (!banner || /Loading/.test(banner.textContent)) return null;
     const outlined = document.querySelectorAll('[data-testid="assignment-chip"][aria-label*="differs from the draft"]');
     if (outlined.length === 0) return null;
     outlined[0].scrollIntoView({ block: 'center' });
     // Every readout above the grid must be the variation's: the violation count and the cost
     // strip always render, the alerts panel whenever there are alerts.
     const tagged = ['violation-summary', 'cost-summary', 'alerts-panel'].filter((id) =>
       document.querySelector('[data-testid="' + id + '"] [data-testid="preview-scope"]'));
     const alerts = !!document.querySelector('[data-testid="alerts-panel"]');
     if (tagged.length < (alerts ? 3 : 2)) return null;
     return { banner: banner.textContent, outlined: outlined.length, tagged: tagged.length };`,
  20_000,
);

/** The candidates bar's Compare: resolves with the comparison table's row and column counts. */
export const COMPARE_SCRIPT = `
  (() => { document.querySelector('[data-testid="candidate-compare"]').click(); })(),
  ${waitScript(
    `const dialog = document.querySelector('[data-testid="compare-dialog"]');
     const rows = dialog ? dialog.querySelectorAll('tbody tr').length : 0;
     const columns = dialog ? dialog.querySelectorAll('thead th').length : 0;
     return rows > 0 ? { rows, columns } : null;`,
    20_000,
  )}`;

/**
 * `capturePage` straight after a reload fails with `UnknownVizError`: the new document has no
 * compositor surface until its first frame is presented, and viz cannot copy from a surface it
 * does not have yet. Measured at 840x440 with 300 back-to-back captures and a reload every 50:
 * every failure fell on the capture(s) right after a reload (up to two in a row), none in the
 * 300 captures without a reload, whatever the scrolling. It is how long the first frame takes, not
 * the app: the grid does not re-layout (zero `fit` calls over ten frames before the capture).
 * `invalidate()` asks for a fresh frame; any other error, or no frame within the limit, still fails.
 */
export async function captureAfterFirstFrame(
  win: BrowserWindow,
  limitMs = 5000,
): Promise<NativeImage> {
  const started = Date.now();
  for (;;) {
    try {
      return await win.webContents.capturePage();
    } catch (err) {
      if (!String(err).includes('UnknownVizError') || Date.now() - started > limitMs) throw err;
      win.webContents.invalidate();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}
