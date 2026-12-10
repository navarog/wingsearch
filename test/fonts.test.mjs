// Every font file the site ships must be credited with an open licence, every @font-face
// must point at a file that exists, and every font family the code names must be defined.
// The site serves all of its fonts itself: nothing in src may name a stylesheet or a font on
// another host, every file must be the one the credits table describes, and the text of every
// language must keep the glyphs it has. Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CREDITS = path.join(root, 'src/assets/fonts/README.md');
const FONT_EXT = /\.(ttf|otf|woff2?|eot)$/i;
// Licences that allow the files to sit in a public repository and be served to every visitor.
const ALLOWED = new Set(['OFL-1.1', 'Apache-2.0', 'CC-BY-4.0', 'CC0-1.0']);
// These two require their full text to travel with the font.
const NEEDS_TEXT = new Set(['OFL-1.1', 'Apache-2.0']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'build', 'dist', '.git', '.angular'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const files = ['src', 'public'].filter(d => fs.existsSync(path.join(root, d))).flatMap(d => walk(path.join(root, d)));
const rel = p => path.relative(root, p).split(path.sep).join('/');
// Build tools and test scripts set text too (link-preview pictures, reports), so the family check reads them as well.
const codeFiles = [...files, ...['tools', 'scripts', 'e2e'].filter(d => fs.existsSync(path.join(root, d))).flatMap(d => walk(path.join(root, d)))];

// Rows of the credits table:
// | `file` | font | designer | licence | `licence file` | source | package | file in the package | `sha-256` |
function credits() {
  const rows = [];
  for (const line of fs.readFileSync(CREDITS, 'utf8').split('\n')) {
    const cells = line.split('|').slice(1, -1).map(c => c.trim());
    if (cells.length < 6 || !cells[0].startsWith('`')) continue;
    const [file, font, designer, licence, licenceFile, source, pkg, packageFile, sha256] = cells.map(c => c.replace(/`/g, ''));
    rows.push({ file, font, designer, licence, licenceFile, source, pkg, packageFile, sha256 });
  }
  return rows;
}

test('every font file in the repository is credited with an allowed licence', () => {
  const byFile = new Map(credits().map(r => [r.file, r]));
  const fonts = files.filter(f => FONT_EXT.test(f));
  assert.ok(fonts.length > 0, 'no font files found');
  for (const f of fonts) {
    const row = byFile.get(path.basename(f));
    assert.ok(row, `${rel(f)} is not listed in src/assets/fonts/README.md`);
    assert.ok(ALLOWED.has(row.licence), `${rel(f)}: licence "${row.licence}" is not one of ${[...ALLOWED].join(', ')}`);
    assert.ok(row.designer && row.source.startsWith('http'), `${rel(f)}: designer and source URL are required`);
    if (NEEDS_TEXT.has(row.licence)) {
      assert.ok(row.licenceFile && fs.existsSync(path.join(path.dirname(CREDITS), row.licenceFile)),
        `${rel(f)}: ${row.licence} needs its licence text next to the font (${row.licenceFile || 'none given'})`);
    }
  }
});

test('every credited font file exists', () => {
  for (const r of credits()) {
    assert.ok(fs.existsSync(path.join(path.dirname(CREDITS), r.file)), `credited ${r.file} is not in src/assets/fonts`);
  }
});

test('every @font-face source exists and woff2 files are real WOFF2', () => {
  const sheets = files.filter(f => /\.(s?css)$/.test(f));
  let faces = 0;
  for (const sheet of sheets) {
    const css = fs.readFileSync(sheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const block of css.match(/@font-face\s*\{[^}]*\}/g) || []) {
      faces++;
      const urls = [...block.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)].map(m => m[2].replace(/\\(.)/g, '$1'));
      assert.ok(urls.length, `${rel(sheet)}: @font-face without a url()`);
      for (const u of urls) {
        assert.ok(!/^(https?:)?\/\//.test(u), `${rel(sheet)}: ${u} is an external font request`);
        const target = path.resolve(path.dirname(sheet), u);
        assert.ok(fs.existsSync(target), `${rel(sheet)}: ${u} does not exist`);
        if (/\.woff2$/i.test(u)) assert.equal(fs.readFileSync(target).subarray(0, 4).toString('latin1'), 'wOF2', `${u} is not a WOFF2 file`);
      }
    }
  }
  assert.ok(faces > 0, 'no @font-face rules found');
});

// Families that are not defined here but are fine to name: generic families, CSS keywords, and
// common system fonts used as fallbacks.
const SYSTEM = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'inherit', 'initial',
  'unset', 'revert', 'helvetica', 'helvetica neue', 'arial', 'roboto', 'menlo', 'monaco', 'consolas', 'courier new',
  'source-code-pro', 'apple-system', '-apple-system', 'blinkmacsystemfont', 'segoe ui']);

// A family requested from Google Fonts used to count as defined. The site asks no other host for
// a font any more, so only an @font-face of its own does.
test('every font family the code names is defined by an @font-face of the site, or is a system font', () => {
  const defined = new Set();
  const sources = codeFiles.filter(f => /\.(s?css|[cm]?jsx?|tsx?|html)$/.test(f) && !/\.test\./.test(f));
  const text = new Map(sources.map(f => [f, fs.readFileSync(f, 'utf8')]));
  for (const [, t] of text) {
    for (const block of t.match(/@font-face\s*\{[^}]*\}/g) || []) {
      const m = block.match(/font-family\s*:\s*([^;]+);/);
      if (m) defined.add(m[1].trim().replace(/^['"]|['"]$/g, '').toLowerCase());
    }
  }
  const unknown = [];
  for (const [f, t] of text) {
    const values = [
      ...[...t.matchAll(/(?<![\w$-])font-family\s*:\s*([^;{}]+)/g)].map(m => m[1]),
      ...[...t.matchAll(/fontFamily\s*:\s*(['"`])(.*?)\1/g)].map(m => m[2]),
    ];
    for (const v of values) {
      if (/[$#{]|var\(/.test(v)) continue; // Sass variables and custom properties are resolved elsewhere
      for (const name of v.split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '').toLowerCase()).filter(Boolean)) {
        if (!defined.has(name) && !SYSTEM.has(name)) unknown.push(`${rel(f)}: ${name}`);
      }
    }
  }
  assert.deepEqual([...new Set(unknown)], [], 'font families with no @font-face of the site and no system font');
});

// ---- The site serves its own fonts: nothing is asked of another host ----

// Sass `//` comments and CSS/JS `/* */` comments, so that a note about where a font came from is
// not mistaken for a request. `//` does not open a comment after `:` (https://), after a quote, or
// after `url(`, where it opens an address on another host with the scheme left out. CSS reads
// `url(` and the names of its rules in any case, so the patterns below do too.
const uncomment = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\burl\(\s+/gi, 'url(').replace(/(^|[^:'"(])\/\/.*$/gm, '$1');
const external = u => /^(https?:)?\/\//i.test(u.trim());

// Everything in one file's text that loads a stylesheet or a font from another host.
function offSite(raw, html) {
  const found = [];
  // The hosts the site used to load its fonts from must not be named at all, comments included:
  // a link can also be put in the page by a script.
  for (const m of raw.matchAll(/fonts\.(?:googleapis|gstatic)\.com/g)) found.push(`names ${m[0]}`);
  const t = html ? raw.replace(/<!--[\s\S]*?-->/g, '') : uncomment(raw);
  // <link rel="stylesheet | preload | prefetch | preconnect | dns-prefetch | modulepreload" href="https://...">
  for (const m of t.matchAll(/<link\b[^>]*>/gi)) {
    const href = /\bhref\s*=\s*(['"]?)([^'"\s>]+)\1/i.exec(m[0])?.[2] || '';
    const rel_ = /\brel\s*=\s*(['"]?)([^'">]+)\1/i.exec(m[0])?.[2] || '';
    if (external(href) && /stylesheet|preload|prefetch|preconnect/i.test(rel_)) found.push(m[0]);
  }
  // @import url(https://...), @import "https://...", @import '//...', @import url(//...)
  for (const m of t.matchAll(/@import\s+(?:url\(\s*)?(['"]?)([^'")\s;]+)\1/gi)) {
    if (external(m[2])) found.push(`@import ${m[2]}`);
  }
  // @font-face { src: url(https://...) }, in a stylesheet, a template or a component's inline styles
  for (const block of t.match(/@font-face\s*\{[^}]*\}/gi) || []) {
    for (const m of block.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) {
      if (external(m[2])) found.push(`@font-face url(${m[2]})`);
    }
  }
  return found;
}

test('nothing in src loads a stylesheet or a font from another host', () => {
  const found = [];
  for (const f of files.filter(f => /\.(s?css|[cm]?jsx?|tsx?|html)$/.test(f))) {
    for (const what of offSite(fs.readFileSync(f, 'utf8'), /\.html$/.test(f))) found.push(`${rel(f)}: ${what}`);
  }
  assert.deepEqual(found, [], 'the site must serve its own fonts and stylesheets');
});

// The check above is only worth something if it sees the request however it is written.
test('a stylesheet or a font on another host is noticed however it is written', () => {
  const face = src => `@font-face { font-family: X; src: ${src} format('woff2'); }`;
  const styles = [
    `@import url('https://fonts.example.net/css2?family=Jost');`,
    `@import "https://fonts.example.net/css2?family=Jost";`,
    `@import url(https://fonts.example.net/css2?family=Jost);`,
    // No quotes and no scheme: after `url(`, `//` is an address, not a comment.
    `@import url(//fonts.example.net/css?family=jost);`,
    `@import url( //fonts.example.net/css?family=jost );`,
    `@import '//fonts.example.net/css?family=jost';`,
    face(`url('https://fonts.example.net/s/jost.woff2')`),
    face(`url(https://fonts.example.net/s/jost.woff2)`),
    face(`url(//fonts.example.net/s/jost.woff2)`),
    face(`url( "//fonts.example.net/s/jost.woff2" )`),
    `@Component({ styles: ["${face('url(https://fonts.example.net/s/jost.woff2)')}"] })`,
    `// a note\n@import url(//fonts.example.net/css); // and another`,
    // CSS reads `url(` and the names of its rules in any case.
    `@import URL(//fonts.example.net/css?family=jost);`,
    `@IMPORT Url( //fonts.example.net/css?family=jost );`,
    `@FONT-FACE { font-family: X; src: URL(//fonts.example.net/s/jost.woff2); }`,
  ];
  for (const text of styles) assert.notDeepEqual(offSite(text, false), [], `not noticed in a stylesheet or script: ${text}`);
  const pages = [
    `<link href="https://fonts.example.net/icon?family=Material+Icons" rel="stylesheet">`,
    `<link rel=stylesheet href=https://fonts.example.net/icon>`,
    `<link rel="stylesheet" href="//fonts.example.net/icon">`,
    `<link rel="preconnect" href="https://fonts.example.net" crossorigin>`,
    `<link rel="preload" as="font" href="https://fonts.example.net/s/jost.woff2">`,
    `<style>${face('url(https://fonts.example.net/s/jost.woff2)')}</style>`,
  ];
  for (const text of pages) assert.notDeepEqual(offSite(text, true), [], `not noticed in a page: ${text}`);
  // And it does not cry wolf: the site's own files, notes, and links that load nothing.
  const fine = [
    `@use 'fonts';\n@import 'theme';`,
    face(`url('assets/fonts/jost-latin-wght-normal.woff2')`),
    `// Jost comes from https://github.com/indestructible-type/Jost\n/* see https://example.net/fonts.css */`,
    `const page = 'https://example.net/about' // not a stylesheet`,
  ];
  for (const text of fine) assert.deepEqual(offSite(text, false), [], text);
  assert.deepEqual(offSite(`<a href="https://example.net/Jost.html">Jost</a><link rel="icon" href="favicon.ico"><!-- <link rel="stylesheet" href="https://example.net/x.css"> -->`, true), []);
});

test('every font file is the file the credits table describes', () => {
  const rows = credits();
  assert.ok(rows.length > 0);
  for (const r of rows) {
    assert.match(r.sha256 || '', /^[0-9a-f]{64}$/, `${r.file}: the credits table needs its SHA-256`);
    const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(path.dirname(CREDITS), r.file))).digest('hex');
    assert.equal(actual, r.sha256, `${r.file} is not the file the credits table describes`);
  }
});

// ---- Subsets and glyphs ----

// The code points a font file has a glyph for, from its cmap table. Enough of WOFF2 and SFNT to
// find that table, and cmap formats 4 and 12, which are the ones these files use.
const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca'];
function cmapTable(file) {
  const buf = fs.readFileSync(file);
  if (buf.subarray(0, 4).toString('latin1') !== 'wOF2') {
    for (let i = 0; i < buf.readUInt16BE(4); i++) {
      const at = 12 + 16 * i;
      if (buf.subarray(at, at + 4).toString('latin1') === 'cmap') return buf.subarray(buf.readUInt32BE(at + 8), buf.readUInt32BE(at + 8) + buf.readUInt32BE(at + 12));
    }
    throw new Error(`${file}: no cmap table`);
  }
  let at = 48; // the WOFF2 header
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = buf[at++];
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error(`${file}: bad table directory`);
  };
  const tables = [];
  for (let i = 0; i < buf.readUInt16BE(12); i++) {
    const flags = buf[at++];
    const tag = (flags & 63) === 63 ? buf.subarray(at, at += 4).toString('latin1') : WOFF2_TAGS[flags & 63] || `#${flags & 63}`;
    const length = base128();
    // glyf and loca are stored transformed at version 0, every other table at any other version.
    const transformed = (tag === 'glyf' || tag === 'loca') ? (flags >> 6) === 0 : (flags >> 6) !== 0;
    tables.push({ tag, length: transformed ? base128() : length });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(at, at + buf.readUInt32BE(20)));
  let offset = 0;
  for (const t of tables) {
    if (t.tag === 'cmap') return data.subarray(offset, offset + t.length);
    offset += t.length;
  }
  throw new Error(`${file}: no cmap table`);
}

const glyphCache = new Map();
function codePoints(file) {
  if (glyphCache.has(file)) return glyphCache.get(file);
  const cmap = cmapTable(file);
  const set = new Set();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const sub = cmap.subarray(cmap.readUInt32BE(4 + 8 * i + 4));
    const format = sub.readUInt16BE(0);
    if (format === 4) {
      const n = sub.readUInt16BE(6) / 2;
      const [ends, starts, deltas, offsets] = [14, 16 + 2 * n, 16 + 4 * n, 16 + 6 * n];
      for (let s = 0; s < n; s++) {
        const [start, end, rangeOffset] = [sub.readUInt16BE(starts + 2 * s), sub.readUInt16BE(ends + 2 * s), sub.readUInt16BE(offsets + 2 * s)];
        for (let c = start; c <= end && c < 0xffff; c++) {
          const glyph = rangeOffset === 0 ? (c + sub.readUInt16BE(deltas + 2 * s)) & 0xffff
            : sub.readUInt16BE(offsets + 2 * s + rangeOffset + 2 * (c - start));
          if (glyph) set.add(c);
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < sub.readUInt32BE(12); g++) {
        for (let c = sub.readUInt32BE(16 + 12 * g); c <= sub.readUInt32BE(20 + 12 * g); c++) set.add(c);
      }
    } else {
      throw new Error(`${rel(file)}: cmap format ${format} is not read by this test`);
    }
  }
  glyphCache.set(file, set);
  return set;
}

// Every @font-face in src: its family, style, file and unicode-range (as [first, last] pairs).
function fontFaces() {
  const faces = [];
  for (const sheet of files.filter(f => /\.(s?css)$/.test(f))) {
    const css = uncomment(fs.readFileSync(sheet, 'utf8'));
    for (const block of css.match(/@font-face\s*\{[^}]*\}/g) || []) {
      const value = name => (new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*([^;}]+)`).exec(block) || [])[1]?.trim();
      const url = /url\(\s*(['"]?)([^'")]+)\1\s*\)/.exec(block)[2];
      const ranges = value('unicode-range')?.split(',').map(r => {
        const m = /^U\+([0-9A-F]+)(?:-([0-9A-F]+))?$/i.exec(r.trim());
        assert.ok(m, `${rel(sheet)}: unicode-range "${r.trim()}"`);
        return [parseInt(m[1], 16), parseInt(m[2] || m[1], 16)];
      });
      faces.push({ family: value('font-family').replace(/^['"]|['"]$/g, ''), style: value('font-style') || 'normal',
        weight: value('font-weight') || 'normal', file: path.resolve(path.dirname(sheet), url), ranges });
    }
  }
  return faces;
}

// A browser draws a character with a face when the face's unicode-range holds it and the file
// has a glyph for it; otherwise it goes on to the next face, and in the end to a system font.
const hasGlyph = (faces, c) => faces.some(f => (!f.ranges || f.ranges.some(([a, b]) => c >= a && c <= b)) && codePoints(f.file).has(c));

// The subsets Google's stylesheet offered for each family when the fonts moved here (3 December
// 2026). Dropping one would send a script back to a system font. Jost has one more, `ukrainian`,
// which is the site's own: the six letters Jost lacks (test/jost-ukrainian.test.mjs holds the two
// files to that). It stands first, so that the `cyrillic` face, whose range covers those letters
// too, is asked before it. Jost and Pangolin each have a `greek` face that Google's stylesheet did
// not give them: neither family has a Greek letter, and the face is Open Sans' Greek file (the test
// of the Greek letters below holds it to that).
const SUBSETS = {
  Jost: { styles: ['normal', 'italic'], subsets: ['ukrainian', 'cyrillic', 'greek', 'latin-ext', 'latin'] },
  'Open Sans': { styles: ['normal', 'italic'],
    subsets: ['cyrillic-ext', 'cyrillic', 'greek-ext', 'greek', 'hebrew', 'math', 'symbols', 'vietnamese', 'latin-ext', 'latin'] },
  Pangolin: { styles: ['normal'], subsets: ['cyrillic-ext', 'cyrillic', 'greek', 'vietnamese', 'latin-ext', 'latin'] },
};

// Each subset's unicode-range as Google's stylesheet gave it: how many ranges, how many code
// points they hold, and the start of the SHA-256 of the ranges written as `first-last` in
// lower-case hex, joined by commas. A range that loses a code point sends that character to a
// system font, and one that gains a code point makes visitors download a file for nothing, and
// neither shows in any other check: the files and their order stay the same.
const RANGES = {
  // Not Google's: the six code points of the site's own `ukrainian` faces of Jost.
  ukrainian: { ranges: 4, codePoints: 6, sha256: 'ec176a6384899c71' },
  cyrillic: { ranges: 5, codePoints: 102, sha256: '2ced24687f1593bd' },
  'latin-ext': { ranges: 17, codePoints: 1166, sha256: '96e4bb806db77c8b' },
  latin: { ranges: 19, codePoints: 387, sha256: 'be76e48cf21b7ed9' },
  'cyrillic-ext': { ranges: 6, codePoints: 350, sha256: 'c23acdfa4274caae' },
  'greek-ext': { ranges: 1, codePoints: 256, sha256: '87b4f4cc4555e22d' },
  greek: { ranges: 6, codePoints: 135, sha256: 'd08ff8e23cf6fd29' },
  hebrew: { ranges: 6, codePoints: 172, sha256: '24b7372005271838' },
  math: { ranges: 78, codePoints: 2614, sha256: 'a1c81e69c0aab456' },
  symbols: { ranges: 128, codePoints: 3960, sha256: '0c318ed246f35e37' },
  vietnamese: { ranges: 13, codePoints: 111, sha256: 'd29b7c05eec1739c' },
};
// Not Google's, by two code points: the range of Jost's two `latin` faces is Google's without
// U+0304 (the bar over a long vowel) and U+0308 (the two dots). The `latin` file has no ā. With the
// bar in its range a browser drew ā with the file's a and the file's bar, and Jost's files do not
// place a mark over a letter: the bar stood over the letter after the a ("Maōri"). The test after
// this one holds the rule that came of it, and e2e/marks-over-letters.spec.ts measures the marks
// as a browser draws them. Open Sans and Pangolin have the two marks in their `latin` ranges as
// Google gave them: their files place a mark over its letter (measured by that spec).
const OWN_RANGES = {
  Jost: { latin: { ranges: 17, codePoints: 385, sha256: 'd0eecba8f092354c' } },
};
const NOT_IN_JOST_LATIN = [0x0304, 0x0308];
const fingerprint = ranges => ({
  ranges: ranges.length,
  codePoints: ranges.reduce((n, [a, b]) => n + b - a + 1, 0),
  sha256: crypto.createHash('sha256').update(ranges.map(([a, b]) => `${a.toString(16)}-${b.toString(16)}`).join(',')).digest('hex').slice(0, 16),
});

test('every subset has the unicode-range Google\'s stylesheet gave it', () => {
  const faces = fontFaces();
  for (const [family, { subsets }] of Object.entries(SUBSETS)) {
    for (const face of faces.filter(f => f.family === family)) {
      const subset = subsets.find(s => path.basename(face.file).includes(`-${s}-`));
      assert.deepEqual(face.ranges && fingerprint(face.ranges), OWN_RANGES[family]?.[subset] || RANGES[subset],
        `${rel(face.file)}: the unicode-range of the ${subset} subset has changed; compare it with the other ${subset} faces in src/_fonts.scss`);
    }
  }
  // Jost's own `latin` range is Google's, which Open Sans and Pangolin still have, less exactly the two marks.
  const inRanges = face => new Set(face.ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
  const latin = family => faces.filter(f => f.family === family && path.basename(f.file).includes('-latin-') && !path.basename(f.file).includes('-ext-'));
  const googles = inRanges(latin('Open Sans')[0]);
  assert.deepEqual(fingerprint(latin('Open Sans')[0].ranges), RANGES.latin);
  assert.equal(latin('Jost').length, 2, 'the upright and the italic `latin` face of Jost');
  for (const face of latin('Jost')) {
    const mine = inRanges(face);
    assert.deepEqual([...googles].filter(c => !mine.has(c)), NOT_IN_JOST_LATIN, `${rel(face.file)}: what its range leaves out of Google's`);
    assert.deepEqual([...mine].filter(c => !googles.has(c)), [], `${rel(face.file)}: what its range adds to Google's`);
  }
});

// A browser's shaper draws a letter that a face has no glyph for in parts, where the face has
// the parts: the letter's last mark, and before it the rest of the letter as one character,
// parted again in the same way where the face lacks that too. A face has a character when its
// unicode-range holds it and its file has a glyph for it.
function inParts(face, c) {
  const has = x => face.ranges.some(([a, b]) => x >= a && x <= b) && codePoints(face.file).has(x);
  if (has(c)) return [c];
  const parts = [...String.fromCodePoint(c).normalize('NFD')];
  if (parts.length < 2) return null;
  const rest = [...parts.slice(0, -1).join('').normalize('NFC')];
  const mark = parts.at(-1).codePointAt(0);
  if (rest.length !== 1 || !has(mark)) return null;
  const before = inParts(face, rest[0].codePointAt(0));
  return before && [...before, mark];
}

// Jost's files do not place a mark over a letter: a mark's glyph is drawn after the pen, which
// after a letter is where the next letter begins. So a letter that Jost draws in parts has its
// mark over the next letter. The faces of a family are asked last rule first, and a face that can
// draw a letter in parts is not passed over for a later one that has it whole. So no face of Jost
// may be able to draw in parts a letter that another face of Jost holds as one glyph: that is why
// U+0304 and U+0308 are out of the `latin` range. (A letter that no face of Jost holds whole is
// not this rule's: with the two marks gone the `latin` face cannot draw such a letter at all, and
// a browser takes it from a font of the device. The site's texts hold none.)
test('no face of Jost can draw in parts a letter that another face of Jost has whole', () => {
  const faces = fontFaces();
  for (const style of SUBSETS.Jost.styles) {
    const mine = faces.filter(f => f.family === 'Jost' && f.style === style);
    const apart = [];
    for (const face of mine) {
      const whole = new Set(mine.filter(other => other !== face).flatMap(other =>
        [...codePoints(other.file)].filter(c => other.ranges.some(([a, b]) => c >= a && c <= b))));
      for (const c of [...whole].sort((a, b) => a - b)) {
        const parts = inParts(face, c);
        if (parts && parts.length > 1) {
          apart.push(`${String.fromCodePoint(c)} by ${path.basename(face.file)} as ${parts.map(x => 'U+' + x.toString(16).toUpperCase().padStart(4, '0')).join(' and ')}`);
        }
      }
    }
    assert.deepEqual(apart, [], `Jost ${style}: letters a face would draw in parts, with the mark over the next letter, where another face has them whole`);
  }
});

test('Jost, Open Sans and Pangolin keep every subset, each under its own unicode-range', () => {
  const faces = fontFaces();
  for (const [family, { styles, subsets }] of Object.entries(SUBSETS)) {
    for (const style of styles) {
      const mine = faces.filter(f => f.family === family && f.style === style);
      assert.deepEqual(mine.map(f => subsets.find(s => path.basename(f.file).includes(`-${s}-`))), subsets,
        `${family} ${style}: one file per subset, in the order of Google's stylesheet (where two ranges overlap, the later rule wins)`);
      for (const face of mine) {
        assert.ok(face.ranges, `${rel(face.file)} needs a unicode-range, or every visitor downloads it`);
        // The file belongs under this range: no other file of the family has more of the range's characters.
        const inRange = f => [...codePoints(f.file)].filter(c => face.ranges.some(([a, b]) => c >= a && c <= b)).length;
        assert.ok(inRange(face) > 0, `${rel(face.file)} has no glyph in its own unicode-range`);
        for (const other of mine) {
          assert.ok(inRange(other) <= inRange(face), `${rel(other.file)} fits the unicode-range of ${rel(face.file)} better than that file does`);
        }
      }
    }
  }
  assert.equal(faces.filter(f => f.family === 'Material Icons').length, 1);
});

// Letters of the Latin and Cyrillic alphabets that the text families cannot draw, so that a
// browser takes them from a system font. The card data has none. Jost's own files have no
// Є І Ї є і ї, and until the `ukrainian` faces a browser took those six from a system font; that
// was so when Google served Jost, too. A language whose texts bring such a letter names it, by
// family, in its line of test/languages-today.json (`noGlyph`): an addition there means a letter is
// drawn in another face than its neighbours, and the test below fails on a letter that is named and
// is in no text of that language, or has a glyph by now.
const TODAY = JSON.parse(fs.readFileSync(path.join(root, 'test/languages-today.json'), 'utf8')).languages;
const NO_GLYPH = { Jost: '', 'Open Sans': '', Pangolin: '' };
for (const language of Object.values(TODAY))
  for (const [family, letters] of Object.entries(language.noGlyph ?? {})) NO_GLYPH[family] = [...new Set(NO_GLYPH[family] + letters)].join('');

test('every Latin and Cyrillic letter of every language has a glyph in Jost, Open Sans and Pangolin', () => {
  const data = path.join(root, 'src/assets/data');
  // The rulings in a language are files of a folder of their own, which is there once a language has some.
  const folder = name => fs.existsSync(path.join(data, name))
    ? fs.readdirSync(path.join(data, name)).filter(f => f.endsWith('.json')).map(f => path.join(data, name, f)) : [];
  const sources = ['master.json', 'hummingbirds.json', 'bonus.json', 'general.json'].map(f => path.join(data, f))
    .concat(folder('i18n'), folder('rulings'));
  assert.ok(sources.length >= 15, 'the card data and the language files');
  const letters = new Map(); // letter -> a file that uses it
  const walk_ = (node, file) => {
    if (typeof node === 'string') {
      for (const ch of node.match(/[\p{Script=Latin}\p{Script=Cyrillic}]/gu) || []) if (!letters.has(ch)) letters.set(ch, rel(file));
    } else if (node && typeof node === 'object') {
      for (const value of Object.values(node)) walk_(value, file);
    }
  };
  for (const file of sources) walk_(JSON.parse(fs.readFileSync(file, 'utf8')), file);
  assert.ok(letters.size > 150, `only ${letters.size} letters found`);

  // A letter that a language names as one without a glyph is a letter of that language's own file.
  for (const [code, language] of Object.entries(TODAY)) {
    // The file writes a letter beyond ASCII as an escape: read, and written again, it is the letter.
    const text = ['i18n', 'rulings'].map(name => path.join(data, name, `${code}.json`)).filter(file => fs.existsSync(file))
      .map(file => JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')))).join('\n');
    for (const [family, named] of Object.entries(language.noGlyph ?? {})) {
      assert.ok(family in NO_GLYPH, `${code}: noGlyph names ${family}, which is none of ${Object.keys(NO_GLYPH).join(', ')}`);
      for (const ch of named) assert.ok(text.includes(ch), `${code}: noGlyph names "${ch}" for ${family}, and no file of ${code} has such a letter`);
    }
  }

  const faces = fontFaces();
  for (const [family, { styles }] of Object.entries(SUBSETS)) {
    for (const style of styles) {
      const mine = faces.filter(f => f.family === family && f.style === style);
      const missing = [...letters.keys()].filter(ch => !hasGlyph(mine, ch.codePointAt(0))).sort();
      assert.deepEqual(missing.map(ch => `${ch} (${letters.get(ch)})`), [...NO_GLYPH[family]].sort().map(ch => `${ch} (${letters.get(ch)})`),
        `${family} ${style}: letters without a glyph`);
    }
  }
});

// Greek. None of Jost, Pangolin and Cardenio Modern has a Greek letter, so a Greek text set in one
// of them was a text in whatever font the visitor's device has. Each of the three has one face more,
// for Google's `greek` range alone, and that face is Open Sans' Greek file of the same style
// (src/_fonts.scss says how it is declared and why). Held here: every Greek letter of the card data,
// of the language files and of the rulings files has a glyph in each family the site sets a text
// in; the Greek face of a family that has no Greek letter of its own is Open Sans' Greek file and
// no other, under the range Open Sans has for it; and it says the weight the family's other faces
// say, because a browser puts the faces of a family together by what they say of themselves and
// leaves out one that says something else. e2e/greek-letters.spec.ts asks a browser which font drew
// the letters.
const GREEK_FROM_OPEN_SANS = { Jost: ['normal', 'italic'], Pangolin: ['normal'], CardenioModernBold: ['normal'] };

test('every Greek letter of every language has a glyph in each family a text is set in, from Open Sans\' Greek files', () => {
  const data = path.join(root, 'src/assets/data');
  const folder = name => fs.existsSync(path.join(data, name))
    ? fs.readdirSync(path.join(data, name)).filter(f => f.endsWith('.json')).map(f => path.join(data, name, f)) : [];
  const sources = ['master.json', 'hummingbirds.json', 'bonus.json', 'general.json'].map(f => path.join(data, f))
    .concat(folder('i18n'), folder('rulings'));
  const letters = new Map(); // letter -> a file that uses it
  for (const file of sources) {
    // A file writes a letter beyond ASCII as an escape: read, and written again, it is the letter.
    for (const ch of JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8'))).match(/\p{Script=Greek}/gu) || [])
      if (!letters.has(ch)) letters.set(ch, rel(file));
  }
  assert.ok(letters.size > 40, `only ${letters.size} Greek letters found: the Greek language file has more`);

  const faces = fontFaces();
  const named = (face, subset) => path.basename(face.file).includes(`-${subset}-`);
  const openSans = style => faces.filter(f => f.family === 'Open Sans' && f.style === style && named(f, 'greek') && !named(f, 'greek-ext'));
  const without = (mine, family, style) => assert.deepEqual(
    [...letters.keys()].filter(ch => !hasGlyph(mine, ch.codePointAt(0))).sort().map(ch => `${ch} (${letters.get(ch)})`), [],
    `${family} ${style}: Greek letters without a glyph, which a font of the device would draw`);
  for (const style of SUBSETS['Open Sans'].styles) {
    assert.equal(openSans(style).length, 1, `Open Sans ${style}: its one greek face`);
    without(faces.filter(f => f.family === 'Open Sans' && f.style === style), 'Open Sans', style);
  }
  for (const [family, styles] of Object.entries(GREEK_FROM_OPEN_SANS)) {
    const all = faces.filter(f => f.family === family);
    assert.deepEqual([...new Set(all.map(f => f.style))].sort(), [...styles].sort(), `${family}: the styles it is declared in`);
    for (const style of styles) {
      const mine = all.filter(f => f.style === style);
      const own = mine.filter(f => !path.basename(f.file).startsWith('open-sans-'));
      const greek = mine.filter(f => path.basename(f.file).startsWith('open-sans-'));
      assert.ok(own.length > 0, `${family} ${style}: the family's own faces`);
      for (const face of own) {
        assert.deepEqual([...letters.keys()].filter(ch => hasGlyph([face], ch.codePointAt(0))), [],
          `${rel(face.file)} draws a Greek letter itself: the letter is the family's own then, and the Greek face can go`);
      }
      assert.equal(greek.length, 1, `${family} ${style}: one face of Open Sans' in it, for the Greek letters`);
      assert.equal(greek[0].file, openSans(style)[0].file, `${family} ${style}: its Greek face is Open Sans' Greek file of that style`);
      assert.deepEqual(fingerprint(greek[0].ranges), RANGES.greek, `${family} ${style}: its Greek face has Open Sans' range for that file`);
      assert.deepEqual([...new Set(own.map(f => f.weight))], [greek[0].weight],
        `${family} ${style}: the Greek face says the weight the family's other faces say, or a browser leaves it out of the family`);
      without(mine, family, style);
    }
  }
});

// The part about the bird at the end of some birds' pages (scripts/bird-side) prints the words of
// old books and the names Wikipedia gives. Its text is set in Jost, then in the pages' own small
// fonts for a few signs (Bird Side Signs), then in Open Sans, as the component's stylesheet says.
// These are the characters of its pages that none of the three has in any file, so that a browser
// takes them from a font of the device. There are none. Before the sign fonts came with the pages
// there were four, and with the first twenty pages in sections there would have been five.
const BIRD_SIDE_NO_GLYPH = '';
const BIRD_SIDE_SHEET = 'src/app/bird-side/bird-side.component.scss';

test('the pages of the bird side use no character that their text’s fonts lack', () => {
  const dir = path.join(root, 'src/assets/data/bird-side');
  const pages = fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'index.json');
  assert.ok(pages.length >= 20, 'the pages of the bird side');
  const used = new Map(); // character -> a file that uses it
  const walk_ = (node, file) => {
    if (typeof node === 'string') {
      for (const ch of node) if (ch.codePointAt(0) > 0x7e && !/\s/u.test(ch) && !used.has(ch)) used.set(ch, file);
    } else if (node && typeof node === 'object') {
      for (const value of Object.values(node)) walk_(value, file);
    }
  };
  for (const file of pages) walk_(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), file);
  assert.ok(used.size > 10, `only ${used.size} characters found`);

  // The fonts of the part's text are the ones the component's stylesheet names, in its order.
  const text = /--text:\s*([^;]+);/.exec(uncomment(fs.readFileSync(path.join(root, BIRD_SIDE_SHEET), 'utf8')));
  assert.ok(text, `${BIRD_SIDE_SHEET} names the fonts of the part's text (--text)`);
  const families = text[1].split(',').map(name => name.trim().replace(/^['"]|['"]$/g, ''));
  assert.deepEqual(families, ['Jost', 'Bird Side Signs', 'Open Sans', 'sans-serif']);

  const faces = fontFaces();
  const signs = faces.filter(f => f.family === 'Bird Side Signs');
  assert.equal(signs.length, 3, 'the three files of the signs are declared');
  for (const face of signs) {
    // Each for exactly the signs it holds: a wider range would have a page without a sign download the file.
    assert.ok(face.ranges, `${rel(face.file)} needs a unicode-range`);
    const inRange = [...codePoints(face.file)].filter(c => c > 0x20 && face.ranges.some(([a, b]) => c >= a && c <= b)).sort((a, b) => a - b);
    const range = face.ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)).sort((a, b) => a - b);
    assert.deepEqual(range, inRange, `${rel(face.file)}: the unicode-range names a character the file does not hold`);
    assert.deepEqual([...codePoints(face.file)].filter(c => c > 0x20 && c !== 0xa0 && !range.includes(c)), [],
      `${rel(face.file)} holds a character its unicode-range leaves out`);
  }
  for (const style of ['normal', 'italic']) {
    // The signs have one face, which a browser slants for a text in italics.
    const mine = [...faces.filter(f => (f.family === 'Jost' || f.family === 'Open Sans') && f.style === style), ...signs];
    const missing = [...used.keys()].filter(ch => !hasGlyph(mine, ch.codePointAt(0))).sort();
    assert.deepEqual(missing.map(ch => `${ch} (${used.get(ch)})`), [...BIRD_SIDE_NO_GLYPH].sort().map(ch => `${ch} (${used.get(ch)})`),
      `Jost, the signs and Open Sans, ${style}: characters of the bird side without a glyph`);
  }
  // A sign goes to the pages' own font and not to Open Sans, which draws two of the eight in another shape:
  // so every character the signs' ranges name is one Jost does not hold.
  const jost = faces.filter(f => f.family === 'Jost');
  for (const face of signs)
    for (const [a, b] of face.ranges)
      for (let c = a; c <= b; c++)
        assert.ok(!hasGlyph(jost, c), `U+${c.toString(16).toUpperCase()} is in Jost: the sign font would never draw it`);
});

// ---- The service worker and the fonts ----

// Most fonts are in the worker's lazy group: kept once a page has asked for them through the
// worker. The fonts of the first screen are not left to that. A visitor who already has the
// worker gets a new version of the site in the background, and the next visit runs it; if that
// visit is without a connection, the page has only what the worker fetched by itself. So the
// worker fetches these with every version (installMode prefetch). A glob that matches no file
// is dropped without a word when the worker's manifest is built, hence this check.
// e2e/offline-fonts.spec.ts checks, in the build, that these are exactly the fonts the first
// screen and a card opened from it load.
test('the service worker fetches the fonts of the first screen with every version', () => {
  const { assetGroups } = JSON.parse(fs.readFileSync(path.join(root, 'ngsw-config.json'), 'utf8'));
  const at = assetGroups.findIndex(g => g.name === 'first-screen-fonts');
  assert.ok(at >= 0, 'ngsw-config.json has no first-screen-fonts group');
  const group = assetGroups[at];
  assert.equal(group.installMode, 'prefetch');
  assert.ok(!group.updateMode || group.updateMode === 'prefetch', 'a new version must fetch them as well');
  // A file belongs to the first group that names it, and the lazy group names all of /media/.
  const lazy = assetGroups.findIndex(g => g.installMode === 'lazy' && g.resources.files.includes('/media/**'));
  assert.ok(lazy > at, 'first-screen-fonts must come before the lazy group that holds /media/**');
  // The builder puts a font that a stylesheet names at media/<its file name>.
  const declared = new Set(fontFaces().map(f => `/media/${path.basename(f.file)}`));
  const files_ = group.resources.files;
  assert.deepEqual(files_.filter(f => !declared.has(f)), [], 'not a font file that an @font-face of the site names');
  assert.equal(new Set(files_).size, files_.length);
  // One upright Latin file of each text family, and the icons: without these the first screen
  // falls back to system fonts and spells out its icons.
  for (const needed of ['jost-latin-wght-normal.woff2', 'open-sans-latin-wdth75-400-normal.woff2', 'pangolin-latin-400-normal.woff2', 'material-icons.woff2']) {
    assert.ok(files_.includes(`/media/${needed}`), `${needed} is not in the first-screen-fonts group`);
  }
});
