#!/usr/bin/env node
/**
 * Draws the README's solver benchmark chart from docs/solver-bench.md, as a light and a dark SVG
 * (docs/images/bench-{light,dark}.svg), so the picture can never drift from the committed numbers:
 * re-run `npm run bench:solvers`, then this.
 *
 * Each bar is how far a solver's median objective sits above the best solver's on the same unit,
 * in percent (0 is the best). Absolute objectives differ by two orders of magnitude between units,
 * and the interesting gaps are a few percent, so a ratio to the unit's best is the only scale on
 * which both show. Bars start at zero; one far past the cap is drawn to the cap and labelled with
 * its true value, rather than shrinking every other bar to nothing.
 *
 * No dependencies: it runs on a bare Node install. Usage: node scripts/bench-chart.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'docs', 'solver-bench.md');
const outDir = join(root, 'docs', 'images');

/** Solvers in the order the app offers them; colour follows the solver, never its rank. */
const SOLVERS = [
  { id: 'hybrid', label: 'Hybrid (default)' },
  { id: 'sa-lns', label: 'SA + LNS' },
  { id: 'cp-sat', label: 'CP-SAT' },
];

/** Validated categorical slots 1–3 (dataviz reference palette) against GitHub's two surfaces. */
const THEMES = {
  light: {
    surface: '#ffffff',
    ink: '#191919',
    muted: '#666666',
    grid: '#e7e7e7',
    axis: '#c2c2c2',
    series: ['#257de0', '#f47230', '#00b894'],
  },
  dark: {
    surface: '#0d1117',
    ink: '#efefef',
    muted: '#9c9c9c',
    grid: '#30363d',
    axis: '#484f58',
    series: ['#338ced', '#e76624', '#00a888'],
  },
};

/** Gaps past this are drawn to it and labelled with their value. */
const CAP_PERCENT = 20;

function parseMedians(markdown) {
  const section = markdown.split(/^## Median over seeds.*$/m)[1];
  if (section === undefined)
    throw new Error('docs/solver-bench.md has no "Median over seeds" table');
  const rows = [];
  for (const line of section.split('\n')) {
    if (line.startsWith('## ')) break;
    const cells = line.split('|').map((c) => c.trim());
    // | Unit | Solver | Objective | …: cells[0] is the empty text before the first pipe.
    if (cells.length < 4 || !/^[\d,]+$/.test(cells[3] ?? '')) continue;
    rows.push({ unit: cells[1], solver: cells[2], objective: Number(cells[3].replace(/,/g, '')) });
  }
  if (rows.length === 0) throw new Error('the "Median over seeds" table has no rows');
  return rows;
}

function parseHeader(markdown) {
  const match = /^Generated (\d{4}-\d{2}-\d{2}) by `npm run bench:solvers` on (.+?);/m.exec(
    markdown,
  );
  if (!match)
    throw new Error('docs/solver-bench.md has no "Generated <date> … on <machine>;" line');
  const seeds = /^## Median over seeds (\S+)$/m.exec(markdown);
  if (!seeds) throw new Error('docs/solver-bench.md has no "Median over seeds …" heading');
  return { date: match[1], machine: match[2], seeds: seeds[1] };
}

function groupByUnit(rows) {
  const units = [];
  for (const row of rows) {
    let unit = units.find((u) => u.name === row.unit);
    if (!unit) {
      unit = { name: row.unit, objectives: {} };
      units.push(unit);
    }
    unit.objectives[row.solver] = row.objective;
  }
  for (const unit of units) {
    for (const s of SOLVERS) {
      if (unit.objectives[s.id] === undefined) {
        throw new Error(`unit ${unit.name} has no ${s.id} row`);
      }
    }
    const best = Math.min(...SOLVERS.map((s) => unit.objectives[s.id]));
    unit.gaps = SOLVERS.map((s) => ((unit.objectives[s.id] - best) / best) * 100);
  }
  return units;
}

const escapeXml = (text) =>
  String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Gaps under this are a tie: the benchmark's scenario unit is regenerated each run, so a
 * fraction of a percent is noise, not a ranking.
 */
const TIE_PERCENT = 0.5;

function formatGap(gap, gaps) {
  const tied = gaps.filter((g) => g < TIE_PERCENT).length > 1;
  if (gap === 0) return tied ? 'best (tied)' : 'best';
  if (gap < TIE_PERCENT) return gap < 0.05 ? 'tied (+<0.1%)' : `tied (+${gap.toFixed(1)}%)`;
  return gap >= 10 ? `+${Math.round(gap)}%` : `+${gap.toFixed(1)}%`;
}

/** Right-rounded bar anchored square on the baseline (4px data end). */
function barPath(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  if (width <= 0) return '';
  return [
    `M${x},${y}`,
    `H${x + width - r}`,
    `Q${x + width},${y} ${x + width},${y + r}`,
    `V${y + height - r}`,
    `Q${x + width},${y + height} ${x + width - r},${y + height}`,
    `H${x}`,
    'Z',
  ].join(' ');
}

function render(units, header, theme) {
  const t = THEMES[theme];
  const width = 720;
  const left = 150;
  const right = 130;
  const plotWidth = width - left - right;
  const barHeight = 14;
  const barGap = 2;
  const groupGap = 22;
  const top = 78;
  const groupHeight = SOLVERS.length * barHeight + (SOLVERS.length - 1) * barGap;
  const plotHeight = units.length * groupHeight + (units.length - 1) * groupGap;
  const height = top + plotHeight + 64;
  const x = (gap) => left + (Math.min(gap, CAP_PERCENT) / CAP_PERCENT) * plotWidth;
  const font = `font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"`;

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    `<title id="title">Solver benchmark: gap to the best solver on each unit</title>`,
    `<desc id="desc">${escapeXml(
      units
        .map(
          (u) =>
            `${u.name}: ${SOLVERS.map((s, i) => `${s.label} ${formatGap(u.gaps[i], u.gaps)}`).join(', ')}`,
        )
        .join('. '),
    )}.</desc>`,
    `<rect width="${width}" height="${height}" fill="${t.surface}"/>`,
    `<g ${font}>`,
    `<text x="0" y="20" font-size="15" font-weight="600" fill="${t.ink}">How far each solver's median objective is from the best on that unit</text>`,
    `<text x="0" y="40" font-size="12" fill="${t.muted}">Percent above the best (0 = best; lower is better). Median of seeds ${header.seeds}.</text>`,
  );

  // Legend, one row, in the solvers' fixed order.
  let legendX = 0;
  for (const [i, s] of SOLVERS.entries()) {
    parts.push(
      `<rect x="${legendX}" y="52" width="10" height="10" rx="2" fill="${t.series[i]}"/>`,
      `<text x="${legendX + 15}" y="61" font-size="12" fill="${t.ink}">${escapeXml(s.label)}</text>`,
    );
    legendX += 15 + s.label.length * 7 + 20;
  }

  // Recessive gridlines and ticks.
  for (let tick = 0; tick <= CAP_PERCENT; tick += 5) {
    const gx = x(tick);
    parts.push(
      `<line x1="${gx}" y1="${top - 4}" x2="${gx}" y2="${top + plotHeight}" stroke="${tick === 0 ? t.axis : t.grid}" stroke-width="1"/>`,
      `<text x="${gx}" y="${top + plotHeight + 16}" font-size="11" fill="${t.muted}" text-anchor="middle">${tick}%</text>`,
    );
  }

  for (const [g, unit] of units.entries()) {
    const groupTop = top + g * (groupHeight + groupGap);
    parts.push(
      `<text x="${left - 12}" y="${groupTop + groupHeight / 2 + 4}" font-size="13" font-weight="600" fill="${t.ink}" text-anchor="end">${escapeXml(unit.name)}</text>`,
    );
    for (const [i] of SOLVERS.entries()) {
      const gap = unit.gaps[i];
      const y = groupTop + i * (barHeight + barGap);
      const end = x(gap);
      const clipped = gap > CAP_PERCENT;
      if (gap > 0) {
        parts.push(
          `<path d="${barPath(left, y, end - left, barHeight, 4)}" fill="${t.series[i]}"/>`,
        );
      } else {
        // The best solver has no bar; a marker on the baseline keeps its row from reading as missing.
        parts.push(
          `<circle cx="${left}" cy="${y + barHeight / 2}" r="4" fill="${t.series[i]}" stroke="${t.surface}" stroke-width="2"/>`,
        );
      }
      if (clipped) {
        // Two slashes across the bar's end: it runs on past the axis.
        const sx = end - 14;
        parts.push(
          `<path d="M${sx},${y + barHeight + 2} l6,${-barHeight - 4} M${sx + 5},${y + barHeight + 2} l6,${-barHeight - 4}" stroke="${t.surface}" stroke-width="2"/>`,
        );
      }
      const label = clipped
        ? `${formatGap(gap, unit.gaps)} (off scale)`
        : formatGap(gap, unit.gaps);
      parts.push(
        `<text x="${(gap > 0 ? end : left) + 8}" y="${y + barHeight - 3}" font-size="11" fill="${t.ink}">${escapeXml(label)}</text>`,
      );
    }
  }

  parts.push(
    `<text x="0" y="${height - 12}" font-size="11" fill="${t.muted}">${escapeXml(
      `npm run bench:solvers, ${header.date}, ${header.machine}. Raw medians: docs/solver-bench.md.`,
    )}</text>`,
    '</g>',
    '</svg>',
    '',
  );
  return parts.join('\n');
}

const markdown = readFileSync(source, 'utf8');
const header = parseHeader(markdown);
const units = groupByUnit(parseMedians(markdown));
for (const theme of Object.keys(THEMES)) {
  const file = join(outDir, `bench-${theme}.svg`);
  writeFileSync(file, render(units, header, theme));
  console.log(`wrote ${file}`);
}
