// Fails if a repo-relative link or #anchor in the project's Markdown docs does not resolve.
// GitHub fails silently on a broken anchor (the page just opens at the top), and several anchors are
// relied on from outside the file that defines them: the app's own text, published release notes,
// ARCHITECTURE.md. Splitting and rewriting the README moves headings, so the check has to be
// mechanical and survive between sessions rather than live in someone's memory of what links where.
// Anchors are built the way GitHub builds them (github-slugger): lowercase, drop punctuation, spaces
// become hyphens, repeats get -1, -2 in order of appearance.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_FILES = [
  'README.md',
  'CLAUDE.md',
  'ARCHITECTURE.md',
  'CONTRIBUTING.md',
  'ROADMAP.md',
  'CHANGELOG.md',
  'native/cpsat-runner/README.md',
  '.github/release-notes.md',
];

// The repo's own web URLs are rewritten to repo paths, so a link written for GitHub is still checked.
const REPO_URL =
  /^https?:\/\/(?:www\.)?github\.com\/patrickgods1\/ShiftNurse(?:\/(?:(?:blob|tree)\/main(?:\/([^#?]*))?)?)?(?:\?[^#]*)?(#.*)?$/i;
const SCHEME = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

// Blanking (not deleting) keeps line numbers and offsets stable for everything found afterwards.
const blank = (s) => s.replace(/[^\n]/g, ' ');
const CODE_SPAN = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g;

function blankFences(lines) {
  let open = null;
  return lines.map((line) => {
    if (open) {
      const close = line.match(/^[ \t>]*(`{3,}|~{3,})[ \t]*$/);
      if (close && close[1][0] === open[0] && close[1].length >= open.length) open = null;
      return '';
    }
    const start = line.match(/^[ \t>]*(`{3,}|~{3,})(.*)$/);
    if (start && !(start[1][0] === '`' && start[2].includes('`'))) {
      open = start[1];
      return '';
    }
    return line;
  });
}

// GitHub renders the heading first and slugs the visible text, so markup must go before slugging.
function headingText(raw) {
  const codes = [];
  let s = raw.replace(CODE_SPAN, (m) => {
    codes.push(m.replace(/^`+|`+$/g, '').trim());
    return `\uE000${codes.length - 1}\uE001`;
  });
  s = s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!?\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\*/g, '');
  // Only emphasis underscores go: snake_case keeps its underscore in GitHub's slug.
  s = s.replace(/(^|[^\p{L}\p{N}_])_+(?=\S)(.+?)(?<=\S)_+(?![\p{L}\p{N}_])/gu, '$1$2');
  return s.replace(/\uE000(\d+)\uE001/g, (_, i) => codes[Number(i)]);
}

const slugOf = (text) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} \-_]/gu, '')
    .replace(/ /g, '-');

// Mirrors github-slugger so a repeated heading gets the same -N GitHub gives it.
function uniqueSlugger() {
  const seen = new Map();
  return (text) => {
    const base = slugOf(text);
    let slug = base;
    while (seen.has(slug)) {
      seen.set(base, seen.get(base) + 1);
      slug = `${base}-${seen.get(base)}`;
    }
    seen.set(slug, 0);
    return slug;
  };
}

function lineLocator(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}

// Reads `](target` starting just after the "(": handles <angle targets> and balanced parens in paths.
function inlineTarget(text, from) {
  let i = from;
  while (i < text.length && /\s/.test(text[i])) i++;
  if (text[i] === '<') {
    const end = text.indexOf('>', i);
    return end < 0 ? '' : text.slice(i + 1, end);
  }
  let depth = 0;
  const start = i;
  for (; i < text.length && !/\s/.test(text[i]); i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && depth-- === 0) break;
  }
  return text.slice(start, i);
}

// ATX headings (also behind ">" or a list marker) and setext headings, in document order, because a
// repeated slug is numbered by position and a missed heading would shift every later -N.
function headingsOf(lines) {
  const out = [];
  let paragraph = [];
  for (const line of lines) {
    const atx = line.match(
      /^ {0,3}(?:>[ \t]*)*(?:(?:[-*+]|\d+[.)])[ \t]+)?#{1,6}[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/,
    );
    if (atx) {
      out.push(atx[1]);
      paragraph = [];
    } else if (/^ {0,3}(?:=+|-+)[ \t]*$/.test(line) && paragraph.length > 0) {
      out.push(paragraph.join(' '));
      paragraph = [];
    } else if (
      line.trim() === '' ||
      // Not a paragraph line: quote, list item, HTML block or thematic break.
      /^ {0,3}(?:>|[-*+][ \t]|\d+[.)][ \t]|<)/.test(line) ||
      /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(line)
    ) {
      paragraph = [];
    } else {
      paragraph.push(line.trim());
    }
  }
  return out;
}

const cache = new Map();
function parseDoc(file) {
  if (cache.has(file)) return cache.get(file);
  const prose = blankFences(readFileSync(file, 'utf8').split(/\r?\n/));
  // Code spans are blanked before comments are found, or a `<!--` written in code would swallow the
  // rest of the file. Only closed comments count; an unterminated one is literal text on GitHub.
  const noCode = prose.map((l) => l.replace(CODE_SPAN, blank)).join('\n');
  const comments = [...noCode.matchAll(/<!--[\s\S]*?-->/g)];
  const blankComments = (s) =>
    comments.reduce(
      (acc, m) => acc.slice(0, m.index) + blank(m[0]) + acc.slice(m.index + m[0].length),
      s,
    );
  // Commented-out markup is invisible on GitHub, so a link or heading in one is not a link or heading.
  const body = blankComments(prose.join('\n'));
  const anchors = new Set();
  const slug = uniqueSlugger();
  for (const heading of headingsOf(body.split('\n'))) anchors.add(slug(headingText(heading)));

  const text = blankComments(noCode);
  const lineOf = lineLocator(text);
  const links = [];
  const add = (offset, target) => {
    if (target) links.push({ line: lineOf(offset), target });
  };

  for (const m of text.matchAll(/\]\(/g)) add(m.index, inlineTarget(text, m.index + 2));
  for (const m of text.matchAll(/^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*(<[^>\n]*>|\S+)/gm)) {
    add(m.index, m[1].replace(/^<|>$/g, ''));
  }
  for (const tag of text.matchAll(/<(a|img|source)\b[^>]*>/gi)) {
    const name = tag[1].toLowerCase();
    for (const attr of tag[0].matchAll(/\b([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      const key = attr[1].toLowerCase();
      const value = attr[2] ?? attr[3] ?? attr[4];
      const at = tag.index + attr.index;
      if (name === 'a' && (key === 'id' || key === 'name')) anchors.add(value);
      else if (name === 'a' && key === 'href') add(at, value);
      else if (name === 'img' && key === 'src') add(at, value);
      else if (name === 'source' && key === 'srcset') {
        for (const candidate of value.split(',')) add(at, candidate.trim().split(/\s+/)[0]);
      }
    }
  }
  const doc = { anchors, links };
  cache.set(file, doc);
  return doc;
}

const decode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

const listings = new Map();
function namesIn(dir) {
  if (!listings.has(dir)) {
    try {
      listings.set(dir, new Set(readdirSync(dir)));
    } catch {
      listings.set(dir, null);
    }
  }
  return listings.get(dir);
}

// existsSync is case-insensitive on macOS and Windows but GitHub is not, so each segment of the link
// is looked up by its exact name; "B.MD" must not pass because "b.md" exists on a developer's laptop.
function resolveExact(base, path) {
  let current = base;
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      current = dirname(current);
    } else if (namesIn(current)?.has(segment)) {
      current = join(current, segment);
    } else {
      return null;
    }
  }
  return current;
}

// Returns why a link is broken, or null when it resolves or is deliberately not checked.
function problem(from, rawTarget) {
  let target = rawTarget;
  let base = dirname(from);
  const github = target.match(REPO_URL);
  if (github) {
    target = `${github[1] ?? 'README.md'}${github[2] ?? ''}`;
    base = ROOT;
  } else if (SCHEME.test(target)) {
    return null;
  }
  const hash = target.indexOf('#');
  const fragment = hash < 0 ? '' : decode(target.slice(hash + 1));
  const path = decode((hash < 0 ? target : target.slice(0, hash)).replace(/\?.*$/, ''))
    .replace(/^\.\//, '')
    .replace(/\/$/, '');

  let file = from;
  if (path) {
    // A leading "/" is repo-root-relative on GitHub.
    file = path.startsWith('/') ? resolveExact(ROOT, path.slice(1)) : resolveExact(base, path);
    if (!file) return 'missing file';
  }
  if (!fragment || !statSync(file).isFile() || !/\.md$/i.test(file)) return null;
  // Line anchors only exist on GitHub's file view, but linking to them from docs is legitimate.
  if (/^L\d+(?:C\d+)?(?:-L\d+(?:C\d+)?)?$/.test(fragment)) return null;
  return parseDoc(file).anchors.has(fragment) ? null : 'missing anchor';
}

function targets(args) {
  if (args.length > 0) {
    const files = args.map((a) => {
      const file = resolve(a);
      if (!existsSync(file) || !statSync(file).isFile()) {
        console.error(`check-links: no such file: ${a}`);
        process.exit(2);
      }
      return file;
    });
    return { files, missing: [] };
  }
  const docsDir = join(ROOT, 'docs');
  const docs = existsSync(docsDir)
    ? readdirSync(docsDir)
        .filter((f) => f.endsWith('.md'))
        .sort()
        .map((f) => `docs/${f}`)
    : [];
  const wanted = [...DEFAULT_FILES.slice(0, 1), ...docs, ...DEFAULT_FILES.slice(1)];
  // A renamed or deleted default file must fail the run, or the check would quietly shrink.
  const missing = wanted.filter((f) => !existsSync(join(ROOT, f)));
  if (!existsSync(docsDir)) missing.push('docs/');
  return { files: wanted.filter((f) => !missing.includes(f)).map((f) => join(ROOT, f)), missing };
}

const { files, missing } = targets(process.argv.slice(2));
const display = (f) => {
  const rel = relative(ROOT, f);
  return (rel.startsWith('..') || resolve(rel) === rel ? f : rel).split(sep).join('/');
};
let checked = 0;
const broken = [];
for (const file of files) {
  // Definitions and HTML are found after inline links, so sort to report in reading order.
  const links = [...parseDoc(file).links].sort((a, b) => a.line - b.line);
  for (const { line, target } of links) {
    const github = REPO_URL.test(target);
    if (!github && SCHEME.test(target)) continue;
    checked++;
    const reason = problem(file, target);
    if (reason) broken.push(`${display(file)}:${line} → ${target} (${reason})`);
  }
}

for (const f of missing) console.error(`check-links: missing default file: ${f}`);
const summary = `checked ${checked} links in ${files.length} files, ${broken.length} broken${
  missing.length > 0 ? `, ${missing.length} missing` : ''
}`;
if (broken.length > 0 || missing.length > 0) {
  if (broken.length > 0) console.error(broken.join('\n'));
  console.error(summary);
  process.exit(1);
}
console.log(summary);
