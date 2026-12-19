// Every font file the site ships must be credited with an open licence, every @font-face
// must point at a file that exists, and every font family the code names must be defined.
// The site serves all of its fonts itself: nothing in src may name a stylesheet or a font on
// another host, every file must be the one the credits table describes, and the text of every
// language must keep the glyphs it has. Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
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
const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG',
  'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB'];
const cmapTable = file => {
  const table = fontTable(file, 'cmap');
  if (!table) throw new Error(`${file}: no cmap table`);
  return table;
};
// A table of a font file by its tag, or null where the file has none.
function fontTable(file, wanted) {
  const buf = fs.readFileSync(file);
  if (buf.subarray(0, 4).toString('latin1') !== 'wOF2') {
    for (let i = 0; i < buf.readUInt16BE(4); i++) {
      const at = 12 + 16 * i;
      if (buf.subarray(at, at + 4).toString('latin1') === wanted) return buf.subarray(buf.readUInt32BE(at + 8), buf.readUInt32BE(at + 8) + buf.readUInt32BE(at + 12));
    }
    return null;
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
    if (t.tag === wanted) return data.subarray(offset, offset + t.length);
    offset += t.length;
  }
  return null;
}
// The scripts a font's layout tables are for, by their tags: of the table that puts one glyph in
// another's place or joins glyphs (GSUB) and of the table that places a mark on its letter (GPOS).
function layoutScripts(file) {
  return Object.fromEntries(['GSUB', 'GPOS'].map(tag => {
    const table = fontTable(file, tag);
    if (!table) return [tag, null];
    const list = table.subarray(table.readUInt16BE(4));
    return [tag, Array.from({ length: list.readUInt16BE(0) }, (_, i) => list.subarray(2 + 6 * i, 6 + 6 * i).toString('latin1')).sort()];
  }));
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
// is in no text of that language, or has a glyph by now. A line can also name letters under the
// family of its language's script (scripts/fonts/script-faces.json): those are the gate's, further
// down, which holds them the same two ways.
const TODAY = JSON.parse(fs.readFileSync(path.join(root, 'test/languages-today.json'), 'utf8')).languages;
const NO_GLYPH = { Jost: '', 'Open Sans': '', Pangolin: '' };
for (const language of Object.values(TODAY))
  for (const [family, letters] of Object.entries(language.noGlyph ?? {})) if (family in NO_GLYPH) NO_GLYPH[family] = [...new Set(NO_GLYPH[family] + letters)].join('');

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
    const ofItsScript = scriptRecord().faces.find(face => face.languages.includes(code))?.family;
    for (const [family, named] of Object.entries(language.noGlyph ?? {})) {
      // The letters named under the family of the language's script are the gate's to hold.
      if (family === ofItsScript) continue;
      assert.ok(family in NO_GLYPH, `${code}: noGlyph names ${family}, which is none of ${Object.keys(NO_GLYPH).join(', ')}${ofItsScript ? ` and not ${ofItsScript}, the family of its script` : ''}`);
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
  // (After them the list names the script's property and the generic family, as every list of the site does.)
  const families = text[1].replace(/var\([^)]*\)\s*,/, '').split(',').map(name => name.trim().replace(/^['"]|['"]$/g, ''));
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
  // One upright Latin file of each text family, and the icons: without these the first screen and
  // the first card fall back to system fonts, and the first screen spells out its icons.
  for (const needed of ['jost-latin-wght-normal.woff2', 'open-sans-latin-wdth75-400-normal.woff2', 'pangolin-latin-400-normal.woff2', 'material-icons.woff2']) {
    assert.ok(files_.includes(`/media/${needed}`), `${needed} is not in the first-screen-fonts group`);
  }
});

// ---- The fonts of other scripts ----

// Jost, Open Sans and Pangolin hold Latin, Cyrillic and Greek letters. A language in another
// script has a family of its own, which scripts/fonts/script-faces.json names (the record), and
// src/_fonts.scss ties the family to the language in its second part. What follows holds the
// record, the stylesheets and the files to each other, and is what a language in a new script
// meets first: the gate fails on its first letter and says what is missing.
const SCRIPT_RECORD = 'scripts/fonts/script-faces.json';
const scriptRecord = () => JSON.parse(fs.readFileSync(path.join(root, SCRIPT_RECORD), 'utf8'));
const siteLanguages = () => JSON.parse(fs.readFileSync(path.join(root, 'i18n/languages.json'), 'utf8'));
const TEXT_FAMILIES = Object.keys(SUBSETS);
const FONTS_DIR = path.join(root, 'src/assets/fonts');
const RECIPE = 'src/assets/fonts/README.md, "The fonts of other scripts"';
const pairsOf = range => range.split(',').map(r => {
  const m = /^U\+([0-9A-F]+)(?:-([0-9A-F]+))?$/i.exec(r.trim());
  assert.ok(m, `"${r.trim()}" is no range of code points`);
  return [parseInt(m[1], 16), parseInt(m[2] || m[1], 16)];
});
const inPairs = (pairs, c) => pairs.some(([a, b]) => c >= a && c <= b);
const shown = c => `${String.fromCodePoint(c)} (U+${c.toString(16).toUpperCase().padStart(4, '0')})`;
const above = text => [...text].map(ch => ch.codePointAt(0)).filter(c => c > 0x7f);
// A character that draws nothing needs no glyph: a mark of direction, a joiner.
const DRAWS_NOTHING = /[\p{Cf}\p{Cc}]/u;
// The letters a cut family holds whole, whether a text has them or not (the record's "typed"). A
// text box of a page in the language is set in the family, and so is what the page says back of
// what was typed; a word typed in Japanese is kana before it is anything else. Without them one
// typed word is drawn by two fonts: the family's for the letters the texts have, the device's for the others.
const typedOf = face => face.typed ? pairsOf(face.typed).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)) : [];

// A language's texts as scripts/fonts/script-subset.py reads them: every character above U+007F of
// every text of its language file, of its species links and, where the language has one, of its
// rulings file (the names of the fields are English and are no texts), and of its own name. Gives
// each character with a file that has it. A ruling is shown in the language in four places of the
// site, so a letter that only a ruling has is a letter of the language's pages like any other.
const TEXT_FOLDERS = ['i18n', 'species', 'rulings'];
const textsIn = data => (language) => {
  const found = new Map();
  for (const file of TEXT_FOLDERS.map(folder => path.join(data, folder, `${language.code}.json`))) {
    if (!fs.existsSync(file)) continue;
    const walk_ = node => {
      if (typeof node === 'string') {
        for (const c of above(node)) if (!found.has(c)) found.set(c, path.basename(path.dirname(file)) + '/' + path.basename(file));
      } else if (node && typeof node === 'object') {
        for (const value of Object.values(node)) walk_(value);
      }
    };
    walk_(JSON.parse(fs.readFileSync(file, 'utf8')));
  }
  for (const c of above(language.name)) if (!found.has(c)) found.set(c, 'its name in i18n/languages.json');
  return found;
};

// A row of the interface (`other`) is filed under its English text, and a translation can keep a
// character of that text which no font of the site has: the heart of the footer's "Created with 🖤
// by {name}". The English page shows such a character from a font of the device, and the page of
// the language shows the same, so no font is owed for it. Gives the characters of a language's file
// that stand nowhere but in such a row, each with the English text of a row it stands in. A
// character that a translation adds is not among them, and neither is one that also stands in a
// card's text, in a row whose English text lacks it, in the species links or in the language's name.
const keptFromEnglish = data => (language) => {
  const kept = new Map();
  const elsewhere = new Set(above(language.name));
  const walk_ = (node, english) => {
    if (typeof node === 'string') {
      for (const c of above(node)) {
        if (english !== null && english.includes(String.fromCodePoint(c))) { if (!kept.has(c)) kept.set(c, english); } else elsewhere.add(c);
      }
    } else if (node && typeof node === 'object') {
      for (const value of Object.values(node)) walk_(value, english);
    }
  };
  const file = path.join(data, 'i18n', `${language.code}.json`);
  if (fs.existsSync(file)) {
    for (const [sheet, rows] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))) {
      if (sheet === 'other' && rows && typeof rows === 'object') for (const [english, row] of Object.entries(rows)) walk_(row, english);
      else walk_(rows, null);
    }
  }
  const species = path.join(data, 'species', `${language.code}.json`);
  if (fs.existsSync(species)) walk_(JSON.parse(fs.readFileSync(species, 'utf8')), null);
  // A ruling and a heading of the rulings file are filed under their English text as well, and a
  // translation keeps a sign of it in the same way (an arrow between two symbols).
  const rulings = path.join(data, 'rulings', `${language.code}.json`);
  if (fs.existsSync(rulings)) {
    for (const rows of Object.values(JSON.parse(fs.readFileSync(rulings, 'utf8')))) {
      if (rows && typeof rows === 'object') for (const [english, row] of Object.entries(rows)) walk_(row, english);
      else walk_(rows, null);
    }
  }
  for (const c of elsewhere) kept.delete(c);
  return kept;
};

// How many letters a language's line may name under the family of its script (`noGlyph`), to be
// left to a font of the device.
const NAMED_AT_MOST = 10;

// The gate. A character of a language's texts has to have a glyph in a font the site serves for
// that language: in a face of the three text families, or in the family the record names for the
// language. A character of a language's own name, or of the sentence that offers the language,
// has to have one in the text families or in the font of the languages' names, which is what
// draws a name on the page of another language. A character that a row of the interface keeps
// from its English text, and that stands nowhere else in the language's file, is the one thing let
// through without a glyph (`kept`, above): the English page has no glyph for it either. And a
// letter that the language's line of test/languages-today.json names under the family of its
// script (`named` gives a line's `noGlyph`) is left to a font of the device: at most
// NAMED_AT_MOST of them, each a letter of the language's texts that lies in the family's range
// and that neither the family's file nor a text family can draw.
function scriptProblems({ languages, record, faces, texts, kept = () => new Map(), named = () => ({}) }) {
  const problems = [];
  const text = faces.filter(f => TEXT_FAMILIES.includes(f.family));
  const names = faces.filter(f => f.family === record.names.family);
  for (const language of languages) {
    const face = record.faces.find(f => f.languages.includes(language.code));
    const own = face ? faces.filter(f => f.family === face.family) : [];
    const pairs = face ? pairsOf(face.range) : [];
    const why = c => !face ? `No family of ${SCRIPT_RECORD} is for "${language.code}": ${RECIPE}, says what the first language of a script brings.`
      : inPairs(pairs, c) ? (face.cut
        ? `It lies in the range of ${face.family}, and ${face.file} does not hold it: make the file again (scripts/fonts/script-subset.py ${language.code} <the package's files>).`
        : `It lies in the range of ${face.family}, which is not cut: ${face.file} is the package's whole file for its script, and the package has no glyph for the letter. `
          + `Name the letter in the language's line of test/languages-today.json ("noGlyph", under ${face.family}), which leaves it to a font of the device, or take the family from another package.`)
        : `It lies outside the range of ${face.family} (${face.range}) and no text family has it: widen the range in ${SCRIPT_RECORD} and in src/_fonts.scss, and make the file again.`;
    const asEnglish = kept(language);
    const mine = texts(language);
    const line = named(language) ?? {};
    const says = `${language.code}: its line of test/languages-today.json names`;
    for (const family of Object.keys(line)) {
      if (TEXT_FAMILIES.includes(family) || family === face?.family) continue;
      problems.push(`${says} letters under "${family}" ("noGlyph"), which is neither a text family (${TEXT_FAMILIES.join(', ')}) nor `
        + (face ? `${face.family}, the family of its script.` : `the family of a script: ${SCRIPT_RECORD} names none for "${language.code}".`));
    }
    const left = face ? [...new Set(line[face.family] ?? '')].map(ch => ch.codePointAt(0)) : [];
    if (left.length > NAMED_AT_MOST) {
      problems.push(`${says} ${left.length} letters under ${face.family} ("noGlyph"); at most ${NAMED_AT_MOST} may be left to a font of the device, `
        + 'and a language whose package lacks more does not come onto the site.');
    } else {
      for (const c of left) {
        const letter = `${says} ${shown(c)} under ${face.family} ("noGlyph"), and`;
        if (!mine.has(c)) problems.push(`${letter} no text of ${language.code} has such a letter: take the letter out of the line.`);
        else if (hasGlyph(own, c)) problems.push(`${letter} ${face.file} can draw it: take the letter out of the line.`);
        else if (hasGlyph(text, c)) problems.push(`${letter} a text family of the site can draw it: take the letter out of the line.`);
        else if (!inPairs(pairs, c)) problems.push(`${letter} the letter lies outside the family's range (${face.range}), so the family's file is not what would draw it.`);
      }
    }
    for (const [c, file] of [...mine].sort(([a], [b]) => a - b)) {
      if (DRAWS_NOTHING.test(String.fromCodePoint(c)) || hasGlyph(text, c) || hasGlyph(own, c) || asEnglish.has(c)) continue;
      if (left.length <= NAMED_AT_MOST && left.includes(c)) continue;
      problems.push(`${language.code}: ${shown(c)}, in ${file}, has no glyph in a font the site serves for this language. ${why(c)}`);
    }
    for (const c of face ? typedOf(face) : []) {
      if (hasGlyph(own, c)) continue;
      problems.push(`${language.code}: ${shown(c)}, a letter that is typed ("typed" in ${SCRIPT_RECORD}), ` + (inPairs(pairs, c)
        ? `has no glyph in ${face.file}: make the file again (scripts/fonts/script-subset.py ${language.code} <the package's files>).`
        : `lies outside the range of ${face.family} (${face.range}): a letter that is typed is one of the family's.`));
    }
    for (const c of above(language.name + (language.offer || ''))) {
      if (DRAWS_NOTHING.test(String.fromCodePoint(c)) || hasGlyph(text, c) || hasGlyph(names, c)) continue;
      problems.push(`${language.code}: ${shown(c)}, in its name or in the sentence that offers it, has no glyph in the text families or in ${record.names.file}. `
        + (face ? 'Make that file again (scripts/fonts/language-names.py <the packages\' files>) and give its rule in src/_fonts.scss the range the script prints.' : why(c)));
    }
  }
  return problems;
}

// What a made file holds that nothing asks of it any more: a character of a cut family that no
// text of its languages has and that is no letter the record says is typed, and a character of the
// font of the names that no name has. A text
// that loses a character leaves one behind, a few hundred bytes, until the file is next made. It
// is said and is no fault: the file is made again when a text has a character it lacks.
function leftOver({ languages, record, texts }) {
  const left = [];
  const inNames = new Set();
  for (const language of languages) {
    const face = record.faces.find(f => f.languages.includes(language.code));
    if (face) above(language.name + (language.offer || '')).filter(c => inPairs(pairsOf(face.range), c)).forEach(c => inNames.add(c));
  }
  for (const face of record.faces.filter(f => f.cut)) {
    const pairs = pairsOf(face.range);
    const wanted = new Set(languages.filter(l => face.languages.includes(l.code)).flatMap(l => [...texts(l).keys()]).filter(c => inPairs(pairs, c)));
    for (const c of typedOf(face)) wanted.add(c);
    for (const c of [...codePoints(path.join(FONTS_DIR, face.file))].sort((a, b) => a - b)) {
      if (!wanted.has(c)) left.push(`${face.file} holds ${shown(c)}, which no text of ${face.languages.join(', ')} has any more`);
    }
  }
  for (const c of [...codePoints(path.join(FONTS_DIR, record.names.file))].sort((a, b) => a - b)) {
    if (!inNames.has(c)) left.push(`${record.names.file} holds ${shown(c)}, which no language's name has any more`);
  }
  return left;
}

test('every character of every language\'s texts and names has a glyph in a font the site serves for that language', t => {
  const languages = siteLanguages();
  const texts = textsIn(path.join(root, 'src/assets/data'));
  assert.ok(languages.filter(l => texts(l).size > above(l.name).length).length >= 11, 'the language files of the list');
  const kept = keptFromEnglish(path.join(root, 'src/assets/data'));
  const named = language => TODAY[language.code]?.noGlyph ?? {};
  assert.deepEqual(scriptProblems({ languages, record: scriptRecord(), faces: fontFaces(), texts, kept, named }), []);
  for (const line of leftOver({ languages, record: scriptRecord(), texts })) t.diagnostic(`${line}; it goes when the file is next made`);
  // Said, and no fault: the letters that a language's line names under the family of its script.
  for (const language of languages) {
    const face = scriptRecord().faces.find(f => f.languages.includes(language.code));
    const letters = face ? [...new Set(named(language)[face.family] ?? '')] : [];
    if (letters.length) {
      t.diagnostic(`${language.code}: ${letters.map(ch => shown(ch.codePointAt(0))).join(', ')} ${letters.length === 1 ? 'is' : 'are'} left to a font of the device: `
        + `${face.file} has no glyph for ${letters.length === 1 ? 'it' : 'them'}, and the language's line of test/languages-today.json names ${letters.length === 1 ? 'it' : 'them'}`);
    }
  }
  // Said, and no fault: what a font of the device draws in a language because it draws it in English.
  const faces = fontFaces().filter(f => TEXT_FAMILIES.includes(f.family));
  const left = new Map();
  for (const language of languages) {
    for (const [c, english] of kept(language)) {
      if (hasGlyph(faces, c)) continue;
      if (!left.has(c)) left.set(c, { english, codes: [] });
      left.get(c).codes.push(language.code);
    }
  }
  for (const [c, { english, codes }] of [...left].sort(([a], [b]) => a - b)) {
    t.diagnostic(`${shown(c)} is left to a font of the device, as on the English page, in ${codes.join(', ')}: its row keeps it from "${english}"`);
  }
});

// The one thing the gate lets through without a glyph, tried on made-up files: a character that a
// row of the interface keeps from its English text. The fonts are the repository's, which have no
// heart and no clapping hands.
test('the gate lets through a character that a row of the interface keeps from its English text, and nothing else without a glyph', () => {
  const record = { ...scriptRecord(), faces: [] };
  const faces = fontFaces();
  const language = { code: 'xx', name: 'Made-up' };
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'wingsearch-kept-from-english-'));
  try {
    fs.mkdirSync(path.join(data, 'i18n'));
    fs.mkdirSync(path.join(data, 'species'));
    const say = (file, species = {}, as = language) => {
      fs.writeFileSync(path.join(data, 'i18n/xx.json'), JSON.stringify(file));
      fs.writeFileSync(path.join(data, 'species/xx.json'), JSON.stringify(species));
      return scriptProblems({ languages: [as], record, faces, texts: textsIn(data), kept: keptFromEnglish(data) });
    };
    const heart = { 'Created with 🖤 by {name}': { Translated: '{name} made it with 🖤', m: true } };
    assert.ok(!hasGlyph(faces, 0x1F5A4) && !hasGlyph(faces, 0x1F44F), 'no font of the site has the heart or the clapping hands');
    // Kept from the row's English text: nothing to say, whether the row is an entry or a plain text.
    assert.deepEqual(say({ other: heart }), []);
    assert.deepEqual(say({ other: { 'Created with 🖤 by {name}': '{name} made it with 🖤' } }), []);
    assert.deepEqual([...keptFromEnglish(data)(language)], [[0x1F5A4, 'Created with 🖤 by {name}']]);
    // Without the rule the gate names it: the rule is what lets it through.
    assert.equal(scriptProblems({ languages: [language], record, faces, texts: textsIn(data) }).length, 1);
    // A character that the translation adds: named, with its file.
    const added = say({ other: { ...heart, Close: { Translated: 'Shut 👏' } } });
    assert.equal(added.length, 1, added.join('\n'));
    assert.match(added[0], /^xx: 👏 \(U\+1F44F\), in i18n\/xx\.json, has no glyph in a font the site serves for this language\./);
    // The same character kept in one row and added in another: named, because the second row adds it.
    const twice = say({ other: { ...heart, Close: { Translated: 'Shut 🖤' } } });
    assert.equal(twice.length, 1, twice.join('\n'));
    assert.match(twice[0], /^xx: 🖤 \(U\+1F5A4\), in i18n\/xx\.json/);
    // The same character in a card's text, in the species links and in the language's name: named each time.
    assert.match(say({ other: heart, birds: { 1: { 'Common name': 'Bird 🖤' } } })[0], /^xx: 🖤 \(U\+1F5A4\)/);
    assert.match(say({ other: heart }, { 'Avis ficta': { w: '🖤' } })[0], /^xx: 🖤 \(U\+1F5A4\)/);
    assert.match(say({ other: heart }, {}, { code: 'xx', name: 'Made-up 🖤' })[0], /^xx: 🖤 \(U\+1F5A4\)/);
    // A letter of another script that a row keeps from its English text is let through as well: it is what English shows.
    assert.deepEqual(say({ other: { 'Thai: ไทย': { Translated: 'ไทย, the language' } } }), []);
    // And one that the translation writes where the English text has none is every letter's fault.
    assert.equal(say({ other: { Thai: { Translated: 'ไทย' } } }).length, new Set('ไทย').size);
  } finally {
    for (const file of ['i18n/xx.json', 'species/xx.json']) fs.rmSync(path.join(data, file), { force: true });
    for (const folder of ['i18n', 'species', '']) fs.rmdirSync(path.join(data, folder));
  }
});

// The gate is tried on files of the test's own: made-up languages, each in a folder of temporary
// files, with fonts the repository has. The made-up language `xx` takes, one after the other, each
// family of the record that is cut as its own, so a family that joins the record is tried by its
// entry alone.
const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Letters of five scripts: the first of them that lies outside a family's range is a letter the family is not for.
const OF_OTHER_SCRIPTS = [0x0E01, 0x0915, 0xAC00, 0x4E00, 0x3042];
test('the gate names the letter that a made-up language\'s font lacks, and what to do', () => {
  const record = scriptRecord();
  const faces = fontFaces();
  const text = faces.filter(f => TEXT_FAMILIES.includes(f.family));
  const cut = record.faces.filter(f => f.cut);
  assert.ok(cut.length, 'the families of the record that are cut, each of which the made-up language borrows');
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'wingsearch-script-fonts-'));
  try {
    fs.mkdirSync(path.join(data, 'i18n'));
    fs.mkdirSync(path.join(data, 'species'));
    const language = { code: 'xx', name: 'Made-up' };
    for (const borrowed of cut) {
      const holds = [...codePoints(path.join(FONTS_DIR, borrowed.file))].sort((a, b) => a - b);
      const pairs = pairsOf(borrowed.range);
      const madeUp = { ...record, faces: [{ ...borrowed, languages: ['xx'] }] };
      // A letter of the family's range that the file does not hold: the first there is.
      const lacking = pairs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))
        .find(c => /\p{L}/u.test(String.fromCodePoint(c)) && !holds.includes(c) && !hasGlyph(text, c));
      assert.ok(lacking, `${borrowed.family}: a letter of the family's range that ${borrowed.file} does not hold`);
      // A letter of another script, which the family is not for and no text family has.
      const outside = OF_OTHER_SCRIPTS.find(c => !inPairs(pairs, c) && !hasGlyph(text, c));
      assert.ok(outside, `${borrowed.family}: a letter outside the family's range`);
      const [lacks, beyond] = [lacking, outside].map(c => String.fromCodePoint(c));
      const hex = c => `U+${c.toString(16).toUpperCase()}`;
      const say = (text, species = {}) => {
        fs.writeFileSync(path.join(data, 'i18n/xx.json'), JSON.stringify({ birds: { 1: { 'Common name': text } }, other: { [`A name of a field: ${lacks}`]: { Translated: 'plain' } } }));
        fs.writeFileSync(path.join(data, 'species/xx.json'), JSON.stringify(species));
        return scriptProblems({ languages: [language], record: madeUp, faces, texts: textsIn(data) });
      };
      const all = String.fromCodePoint(...holds);
      // Exactly the characters the file holds: nothing to say. The name of a field is no text.
      assert.deepEqual(say(all), [], borrowed.family);
      // One letter more, which the file lacks: the letter by name, and the script to run.
      const told = say(all + lacks);
      assert.equal(told.length, 1, told.join('\n'));
      assert.match(told[0], new RegExp(`^xx: ${escaped(shown(lacking))}, in i18n/xx\\.json, has no glyph in a font the site serves for this language\\.`));
      assert.match(told[0], /scripts\/fonts\/script-subset\.py xx/);
      // The same letter in the names of the species links.
      assert.match(say(all, { 'Avis ficta': { w: lacks } })[0], new RegExp(`^xx: ${escaped(shown(lacking))}, in species/xx\\.json`));
      // The same letter in a ruling of the language's rulings file, which is a text of its pages too.
      fs.mkdirSync(path.join(data, 'rulings'), { recursive: true });
      fs.writeFileSync(path.join(data, 'rulings/xx.json'), JSON.stringify({ rulings: { 'An English ruling.': { t: `${lacks}`, m: true } }, headings: {} }));
      const ruled = say(all);
      fs.rmSync(path.join(data, 'rulings/xx.json'));
      assert.equal(ruled.length, 1, ruled.join('\n'));
      assert.match(ruled[0], new RegExp(`^xx: ${escaped(shown(lacking))}, in rulings/xx\\.json, has no glyph in a font the site serves for this language\\.`));
      // A letter outside the family's range that no text family has: the range is what to change.
      const past = say(all + beyond);
      assert.equal(past.length, 1, past.join('\n'));
      assert.match(past[0], new RegExp(`^xx: ${escaped(shown(outside))}.* outside the range of ${escaped(borrowed.family)}`));
      // One character fewer in the texts: no fault, and the file is said to hold a character that no text has.
      const first = holds.find(c => !typedOf(borrowed).includes(c));
      assert.deepEqual(say(String.fromCodePoint(...holds.filter(c => c !== first))), []);
      const fewer = leftOver({ languages: [language], record: madeUp, texts: textsIn(data) }).filter(line => line.startsWith(borrowed.file));
      assert.deepEqual(fewer, [`${borrowed.file} holds ${shown(first)}, which no text of xx has any more`]);
      // The same character fewer in the texts, where the record says that it is typed: nothing is left over.
      const typedToo = { ...record, faces: [{ ...borrowed, languages: ['xx'], typed: [borrowed.typed, hex(first)].filter(Boolean).join(', ') }] };
      assert.deepEqual(leftOver({ languages: [language], record: typedToo, texts: textsIn(data) }).filter(line => line.startsWith(borrowed.file)), []);
      say(all);
      assert.deepEqual(leftOver({ languages: [language], record: madeUp, texts: textsIn(data) }).filter(line => line.startsWith(borrowed.file)), []);
      // A letter that the record says is typed and the file lacks: the letter by name, and the script to run.
      const typedMore = { ...record, faces: [{ ...borrowed, languages: ['xx'], typed: hex(lacking) }] };
      const untyped = scriptProblems({ languages: [language], record: typedMore, faces, texts: textsIn(data) });
      assert.equal(untyped.length, 1, untyped.join('\n'));
      assert.match(untyped[0], new RegExp(`^xx: ${escaped(shown(lacking))}, a letter that is typed \\("typed" in scripts/fonts/script-faces\\.json\\), has no glyph in ${escaped(borrowed.file)}: make the file again \\(scripts/fonts/script-subset\\.py xx `));
      // One that lies outside the family's range.
      const typedOutside = { ...record, faces: [{ ...borrowed, languages: ['xx'], typed: hex(outside) }] };
      assert.match(scriptProblems({ languages: [language], record: typedOutside, faces, texts: textsIn(data) })[0],
        new RegExp(`^xx: ${escaped(shown(outside))}, a letter that is typed .* lies outside the range of ${escaped(borrowed.family)}`));
    }
    // A language in a script that no family of the record is for: every letter of it, with where the recipe is.
    fs.writeFileSync(path.join(data, 'i18n/th.json'), JSON.stringify({ other: { Close: { Translated: 'ปิด' } } }));
    const thai = scriptProblems({ languages: [{ code: 'th', name: 'ไทย' }], record: { ...record, faces: [] }, faces, texts: textsIn(data) }).filter(p => p.startsWith('th:'));
    assert.deepEqual([...new Set(thai.map(p => p.slice(4, 5)))].sort(), [...new Set('ปิดไทย')].sort(), 'each letter and mark of the made-up Thai texts');
    assert.ok(thai.length >= 6 && thai.every(p => p.includes(`No family of ${SCRIPT_RECORD} is for "th"`) && p.includes('The fonts of other scripts')), thai.join('\n'));
    assert.ok(thai.some(p => p.startsWith('th: ป (U+0E1B), in i18n/th.json')) && thai.some(p => p.startsWith('th: ไ (U+0E44), in its name')), thai.join('\n'));
  } finally {
    for (const file of ['i18n/xx.json', 'i18n/th.json', 'species/xx.json', 'rulings/xx.json']) fs.rmSync(path.join(data, file), { force: true });
    for (const folder of ['i18n', 'species', 'rulings', '']) if (fs.existsSync(path.join(data, folder))) fs.rmdirSync(path.join(data, folder));
  }
});

// A family that is not cut is its package's whole file for a script: the script joins its letters
// or stacks marks on them, and a cut would take the glyphs its layout tables put in a letter's
// place. So a letter that such a file lacks is one the package lacks, and no run of a script brings
// it: the gate says so, and takes the letter where the language's line names it. Tried on a made-up
// language that takes each family of the record in its turn, declared whole.
test('the gate says of a made-up family that is not cut that its file is the package\'s whole, and what to do about a letter it lacks', () => {
  const record = scriptRecord();
  const faces = fontFaces();
  const text = faces.filter(f => TEXT_FAMILIES.includes(f.family));
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'wingsearch-whole-fonts-'));
  try {
    fs.mkdirSync(path.join(data, 'i18n'));
    const language = { code: 'xx', name: 'Made-up' };
    let tried = 0;
    for (const borrowed of record.faces) {
      const { typed, ...rest } = borrowed;
      const madeUp = { ...record, faces: [{ ...rest, cut: false, languages: ['xx'] }] };
      const pairs = pairsOf(borrowed.range);
      const holds = [...codePoints(path.join(FONTS_DIR, borrowed.file))].filter(c => inPairs(pairs, c)).sort((a, b) => a - b);
      const lacking = pairs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))
        .find(c => /\p{L}/u.test(String.fromCodePoint(c)) && !holds.includes(c) && !hasGlyph(text, c));
      // A file that holds every letter of its range has nothing to be tried with.
      if (!lacking) continue;
      tried++;
      const say = (words, named = {}) => {
        fs.writeFileSync(path.join(data, 'i18n/xx.json'), JSON.stringify({ birds: { 1: { 'Common name': words } } }));
        return scriptProblems({ languages: [language], record: madeUp, faces, texts: textsIn(data), named: () => named });
      };
      const all = String.fromCodePoint(...holds);
      const lacks = String.fromCodePoint(lacking);
      assert.deepEqual(say(all), [], borrowed.family);
      // A letter the file lacks: by name, with what the file is, and no script to run.
      const told = say(all + lacks);
      assert.equal(told.length, 1, told.join('\n'));
      assert.match(told[0], new RegExp(`^xx: ${escaped(shown(lacking))}, in i18n/xx\\.json, has no glyph in a font the site serves for this language\\.`));
      assert.match(told[0], new RegExp(`${escaped(borrowed.family)}, which is not cut: ${escaped(borrowed.file)} is the package's whole file`));
      assert.match(told[0], new RegExp(`"noGlyph", under ${escaped(borrowed.family)}`));
      assert.doesNotMatch(told[0], /make the file again|script-subset\.py/);
      // Named in the language's line: left to a font of the device, and nothing to say.
      assert.deepEqual(say(all + lacks, { [borrowed.family]: lacks }), []);
      // A text with fewer characters than the file holds: a whole file holds what no text has, and nothing is said of it.
      say(String.fromCodePoint(...holds.slice(1)));
      assert.deepEqual(leftOver({ languages: [language], record: madeUp, texts: textsIn(data) }).filter(line => line.startsWith(borrowed.file)), []);
    }
    assert.ok(tried, 'a family of the record whose file lacks a letter of its range, to be tried as a whole one');
  } finally {
    fs.rmSync(path.join(data, 'i18n/xx.json'), { force: true });
    for (const folder of ['i18n', '']) if (fs.existsSync(path.join(data, folder))) fs.rmdirSync(path.join(data, folder));
  }
});

// What a visitor types is drawn by the family too. A family that is cut holds, whole, the letters
// a visitor types in its languages before they become a character of a text, whether a text of the
// site has them or not: e2e/script-fonts.spec.ts types such a word and asks the browser which
// fonts drew it. Which letters those are is said here for each cut family, and the record's
// "typed" is held to it, so that a family that is cut says them, or says that it has none.
const range = (from, to = from) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const TYPED = {
  // Japanese: every hiragana, every katakana and the mark of a long vowel. A word is typed in kana
  // before it is anything else. A kanji that no text has is still the device's: nobody can list the
  // kanji a visitor will type.
  'Noto Sans JP': [...range(0x3041, 0x3096), ...range(0x30A1, 0x30FA), 0x30FC],
  // Korean: the 51 letters of today's Korean, as a keyboard shows them while a syllable is put
  // together from two or three of them. A syllable is one character once it is whole, and there
  // are 11,172 of them: one that no text of the site has is the device's, as a typed kanji is.
  'Noto Sans KR': range(0x3131, 0x3163),
  // Chinese in simplified characters: none. It is typed in Latin letters (pinyin), which the
  // site's Latin faces draw, and a keyboard turns them into characters: one that no text of the
  // site has is the device's, as a typed kanji is.
  'Noto Sans SC': [],
  // Chinese in traditional characters: the 37 letters of Zhuyin, which a keyboard of Taiwan shows
  // while a character's sound is typed. (It is typed in Latin letters too, which the Latin faces
  // draw.) The marks of the tones beside them are no letters of the family's range: the Latin
  // faces draw the one they have, and the device the others. A character that no text of the site
  // has is the device's, as a typed kanji is.
  'Noto Sans TC': range(0x3105, 0x3129),
};
test('a family that is cut holds every letter that a visitor types in it, whether a text has it or not', () => {
  const record = scriptRecord();
  const cut = record.faces.filter(f => f.cut);
  assert.ok(cut.length, 'the families of the record that are cut');
  assert.deepEqual(Object.keys(TYPED).filter(family => !cut.some(f => f.family === family)), [], 'TYPED names a family that the record does not have as a cut one');
  for (const face of cut) {
    assert.ok(TYPED[face.family], `${face.family} is cut: say in TYPED which letters a visitor types in ${face.languages.join(', ')} before they become a character of a text, or that there are none`);
    const typed = typedOf(face);
    assert.deepEqual(typed.map(shown), TYPED[face.family].map(shown), `${face.family}: the record's "typed"`);
    const holds = codePoints(path.join(FONTS_DIR, face.file));
    assert.deepEqual(typed.filter(c => !holds.has(c)).map(shown), [],
      `${face.file} lacks a letter that is typed: make the file again (scripts/fonts/script-subset.py ${face.languages[0]} <the package's files>)`);
    // Some of them are in no text of the site: without the record's "typed" the cut would lack them.
    const texts = textsIn(path.join(root, 'src/assets/data'));
    const inTexts = new Set(face.languages.flatMap(code => [...texts({ code, name: '' }).keys()]));
    if (typed.length) assert.ok(typed.some(c => !inTexts.has(c)), `${face.family}: a letter that is typed and that no text of the site has`);
  }
});

// A letter that a script's package cannot draw. A cut family is made of the files of one package,
// and a language's texts can hold a rare letter that no file of that package has: a name of a bird
// that people wrote is not reworded to suit a font. Such a letter is named in the language's line
// of test/languages-today.json (`noGlyph`, under the family of its script) and is then left to a
// font of the device, as the letters named there under a text family are. The gate takes a named
// letter and no other, and holds each named letter both ways: a text of the language has it, and
// the family's file cannot draw it, so that the line does not outlive a better package. At most
// ten letters a language may be named so; a language whose package lacks more does not come onto
// the site. Tried on a made-up language that borrows each cut family of the record in its turn.
function withNamedLetters(run) {
  const record = scriptRecord();
  const faces = fontFaces();
  const text = faces.filter(f => TEXT_FAMILIES.includes(f.family));
  const cut = record.faces.filter(f => f.cut);
  assert.ok(cut.length, 'the families of the record that are cut, each of which the made-up language borrows');
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'wingsearch-named-letters-'));
  try {
    fs.mkdirSync(path.join(data, 'i18n'));
    for (const borrowed of cut) {
      const holds = [...codePoints(path.join(FONTS_DIR, borrowed.file))].sort((a, b) => a - b);
      const pairs = pairsOf(borrowed.range);
      // Letters of the family's range that its file does not hold: one more than may be named.
      const lacking = pairs.flatMap(([a, b]) => range(a, b))
        .filter(c => /\p{L}/u.test(String.fromCodePoint(c)) && !holds.includes(c) && !hasGlyph(text, c)).slice(0, NAMED_AT_MOST + 1);
      assert.equal(lacking.length, NAMED_AT_MOST + 1, `${borrowed.family}: letters of the family's range that ${borrowed.file} does not hold`);
      const madeUp = { ...record, faces: [{ ...borrowed, languages: ['xx'] }] };
      /** What the gate says of a made-up language whose one name holds these letters, with these letters named in its line. */
      const gate = (letters, named) => {
        fs.writeFileSync(path.join(data, 'i18n/xx.json'), JSON.stringify({ birds: { 1: { 'Common name': String.fromCodePoint(...holds.slice(0, 20), ...letters) } } }));
        return scriptProblems({ languages: [{ code: 'xx', name: 'Made-up' }], record: madeUp, faces, texts: textsIn(data), named: () => named });
      };
      run({ borrowed, holds, lacking, gate, under: letters => ({ [borrowed.family]: String.fromCodePoint(...letters) }) });
    }
  } finally {
    fs.rmSync(path.join(data, 'i18n/xx.json'), { force: true });
    for (const folder of ['i18n', '']) fs.rmdirSync(path.join(data, folder));
  }
}

test('the gate lets through a letter that a language\'s line names under the family of its script', () => {
  withNamedLetters(({ borrowed, lacking, gate, under }) => {
    const [one, other] = lacking;
    assert.deepEqual(gate([one], under([one])), [], borrowed.family);
    assert.deepEqual(gate([one, other], under([one, other])), [], borrowed.family);
    // As many as may be named, each of them in a text: nothing to say.
    assert.deepEqual(gate(lacking.slice(0, NAMED_AT_MOST), under(lacking.slice(0, NAMED_AT_MOST))), [], borrowed.family);
  });
});

test('the gate names a letter without a glyph that a language\'s line does not name', () => {
  withNamedLetters(({ borrowed, lacking, gate, under }) => {
    const [one, other] = lacking;
    const lacks = c => new RegExp(`^xx: ${escaped(shown(c))}, in i18n/xx\\.json, has no glyph in a font the site serves for this language\\.`);
    // No line at all, and a line that names another letter: the letter by name, as before.
    const plain = gate([one], {});
    assert.equal(plain.length, 1, plain.join('\n'));
    assert.match(plain[0], lacks(one), borrowed.family);
    const beside = gate([one, other], under([one]));
    assert.equal(beside.length, 1, beside.join('\n'));
    assert.match(beside[0], lacks(other), borrowed.family);
    // A letter that is named under a text family is not named under the script's: it has no glyph all the same.
    assert.match(gate([one], { Jost: String.fromCodePoint(one) })[0], lacks(one), borrowed.family);
  });
});

test('the gate names a letter of a language\'s line that the family\'s file can draw, or that no text has', () => {
  withNamedLetters(({ borrowed, holds, lacking, gate, under }) => {
    const [one, other] = lacking;
    // A letter the file holds, in a text and named: the line has outlived its reason.
    const drawn = holds.find(c => /\p{L}/u.test(String.fromCodePoint(c)) && inPairs(pairsOf(borrowed.range), c));
    const can = gate([one], under([one, drawn]));
    assert.equal(can.length, 1, can.join('\n'));
    assert.match(can[0], new RegExp(`^xx: its line of test/languages-today\\.json names ${escaped(shown(drawn))} under ${escaped(borrowed.family)} \\("noGlyph"\\), and ${escaped(borrowed.file)} can draw it: take the letter out of the line\\.`));
    // A letter that no text of the language has.
    const nowhere = gate([one], under([one, other]));
    assert.equal(nowhere.length, 1, nowhere.join('\n'));
    assert.match(nowhere[0], new RegExp(`^xx: its line of test/languages-today\\.json names ${escaped(shown(other))} under ${escaped(borrowed.family)} \\("noGlyph"\\), and no text of xx has such a letter: take the letter out of the line\\.`));
    // A family that is neither a text family nor the family of the language's script.
    const elsewhere = gate([one], { ...under([one]), 'Noto Sans Nowhere': String.fromCodePoint(other) });
    assert.equal(elsewhere.length, 1, elsewhere.join('\n'));
    assert.match(elsewhere[0], new RegExp(`^xx: its line of test/languages-today\\.json names letters under "Noto Sans Nowhere" \\("noGlyph"\\), which is neither a text family \\(Jost, Open Sans, Pangolin\\) nor ${escaped(borrowed.family)}, the family of its script\\.`));
    // A letter outside the family's range: the family's file is not what would draw it.
    const outside = OF_OTHER_SCRIPTS.find(c => !inPairs(pairsOf(borrowed.range), c) && !hasGlyph(fontFaces().filter(f => TEXT_FAMILIES.includes(f.family)), c));
    const past = gate([one, outside], under([one, outside]));
    assert.equal(past.length, 1, past.join('\n'));
    assert.match(past[0], new RegExp(`^xx: its line of test/languages-today\\.json names ${escaped(shown(outside))} under ${escaped(borrowed.family)} \\("noGlyph"\\), and the letter lies outside the family's range`));
  });
});

test('the gate takes at most ten letters that a language\'s line names under the family of its script', () => {
  assert.equal(NAMED_AT_MOST, 10);
  withNamedLetters(({ borrowed, lacking, gate, under }) => {
    const eleven = gate(lacking, under(lacking));
    assert.match(eleven[0], new RegExp(`^xx: its line of test/languages-today\\.json names 11 letters under ${escaped(borrowed.family)} \\("noGlyph"\\); at most 10 may be left to a font of the device, and a language whose package lacks more does not come onto the site\\.`));
    // And none of the eleven is let through: each is named as a letter without a glyph, as it is without a line.
    assert.deepEqual(eleven.slice(1).map(problem => problem.slice(0, problem.indexOf(', in '))), lacking.map(c => `xx: ${shown(c)}`), borrowed.family);
  });
});

test('the gate names a character of a language\'s name that the font of the names lacks, and the font is said to hold one for no name', () => {
  const record = scriptRecord();
  const faces = fontFaces();
  const languages = siteLanguages();
  const none = () => new Map();
  const names = problems => problems.filter(p => p.includes(record.names.file));
  assert.deepEqual(names(scriptProblems({ languages, record, faces, texts: none })), []);
  assert.deepEqual(leftOver({ languages, record, texts: none }).filter(line => line.startsWith(record.names.file)), []);
  const held = codePoints(path.join(FONTS_DIR, record.names.file));
  // What the font holds for a language: the characters of its name and of the sentence that offers it that lie in its family's range.
  const faceOf = language => record.faces.find(f => f.languages.includes(language.code));
  const inNames = language => above(language.name + (language.offer || '')).filter(c => inPairs(pairsOf(faceOf(language).range), c));
  const named = languages.filter(faceOf);
  assert.ok(named.length, 'the languages of the list that have a family of the record');
  for (const language of named) {
    const { code } = language;
    const face = faceOf(language);
    // Letters of the language's family that the font of the names does not hold: the first there are.
    // (Of the family's range: a file that is not cut holds a letter or two outside it, which the text families draw.)
    const more = [...codePoints(path.join(FONTS_DIR, face.file))].sort((a, b) => a - b)
      .filter(c => /\p{L}/u.test(String.fromCodePoint(c)) && inPairs(pairsOf(face.range), c) && !held.has(c)).slice(0, 12);
    assert.equal(more.length, 12, `${code}: letters of ${face.file} that ${record.names.file} does not hold`);
    // A name with a character more, and a sentence that offers the language.
    const longer = languages.map(l => l.code === code ? { ...l, name: l.name + String.fromCodePoint(more[0]) } : l);
    assert.deepEqual(names(scriptProblems({ languages: longer, record, faces, texts: none })).map(p => p.slice(0, p.indexOf(', ') + 2)), [`${code}: ${shown(more[0])}, `]);
    const offered = languages.map(l => l.code === code ? { ...l, offer: (l.offer || '') + String.fromCodePoint(...more) } : l);
    const told = names(scriptProblems({ languages: offered, record, faces, texts: none }));
    assert.ok(told.length === more.length && told.every(p => p.startsWith(`${code}: `) && p.includes('scripts/fonts/language-names.py')), told.join('\n'));
    // Without the language whose name it holds, the font holds characters for no name: said, and no fault.
    const without = languages.filter(l => l.code !== code);
    assert.deepEqual(names(scriptProblems({ languages: without, record, faces, texts: none })), []);
    const others = new Set(without.filter(faceOf).flatMap(inNames));
    const alone = [...new Set(inNames(language))].filter(c => !others.has(c)).sort((a, b) => a - b);
    assert.ok(alone.length, `${code}: a character of its name that no other language's name has`);
    assert.deepEqual(leftOver({ languages: without, record, texts: none }).filter(line => line.startsWith(record.names.file)),
      alone.map(c => `${record.names.file} holds ${shown(c)}, which no language's name has any more`));
  }
});

// Every rule of a stylesheet of src, by its selector, with what it declares.
function declaredBy(sheet, wanted) {
  const css = uncomment(fs.readFileSync(path.join(root, sheet), 'utf8'));
  return [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].filter(m => wanted.test(m[1].trim())).map(m => ({
    selector: m[1].trim(),
    says: Object.fromEntries(m[2].split(';').filter(d => d.includes(':')).map(d => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()])),
  }));
}

// A family of the record is one file under two names: its own, drawn at the weight a text asks
// for, and its own with " Bold", always drawn at 700, for the names that stand in a title face.
// Each has an upright and an italic rule with the same file, so that a browser does not slant a
// script that has no italics. `:lang()` sets the two properties the stacks name, for exactly the
// record's languages.
test('src/_fonts.scss declares every family of the record as the record says and ties it to its languages', () => {
  const record = scriptRecord();
  const textFaces = fontFaces().filter(f => TEXT_FAMILIES.includes(f.family));
  const rules = declaredBy('src/_fonts.scss', /^@font-face$/).map(r => r.says);
  const plain = name => name.replace(/^['"]|['"]$/g, '');
  const tied = new Map();
  for (const rule of declaredBy('src/_fonts.scss', /^:lang\(/)) {
    for (const code of [...rule.selector.matchAll(/:lang\(([^)]+)\)/g)].map(m => m[1].trim())) {
      assert.ok(!tied.has(code), `two rules for :lang(${code})`);
      tied.set(code, rule.says);
    }
  }
  assert.deepEqual([...tied.keys()].sort(), record.faces.flatMap(f => f.languages).sort(), `a :lang() rule for each language of ${SCRIPT_RECORD}, and for no other`);
  for (const face of record.faces) {
    assert.ok(fs.existsSync(path.join(FONTS_DIR, face.file)), `${face.file} is not in src/assets/fonts`);
    for (const [family, weight] of [[face.family, '400 700'], [`${face.family} Bold`, '700']]) {
      const mine = rules.filter(r => plain(r['font-family']) === family);
      assert.deepEqual(mine.map(r => r['font-style']).sort(), ['italic', 'normal'], `${family}: an upright and an italic rule`);
      for (const rule of mine) {
        assert.equal(rule['font-weight'], weight, `${family}: font-weight`);
        assert.equal(rule['font-display'], 'swap', `${family}: font-display`);
        assert.equal(rule.src, `local('${family}'), url('assets/fonts/${face.file}') format('woff2')`, `${family}: the device's own copy first, then the site's file`);
        assert.deepEqual(pairsOf(rule['unicode-range']), pairsOf(face.range), `${family}: the unicode-range of ${SCRIPT_RECORD}`);
      }
    }
    // The range holds every character of the file, or the file would hold glyphs that are never drawn.
    // A family that is not cut is its package's whole file, which brings a space and the like with
    // it: outside its range it holds only what draws nothing, or what the site's own text faces
    // draw before it.
    const pairs = pairsOf(face.range);
    const outside = [...codePoints(path.join(FONTS_DIR, face.file))].filter(c => !inPairs(pairs, c));
    if (face.cut) assert.deepEqual(outside.map(shown), [], `${face.file}: characters outside its family's range`);
    else {
      assert.deepEqual(outside.filter(c => c > 0x20 && !DRAWS_NOTHING.test(String.fromCodePoint(c)) && !hasGlyph(textFaces, c)).map(shown), [],
        `${face.file}: characters outside its family's range that no text family of the site draws either`);
    }
    for (const code of face.languages) {
      assert.equal(plain(tied.get(code)['--script-face']), face.family, `:lang(${code}) { --script-face }`);
      assert.equal(plain(tied.get(code)['--script-name-face']), `${face.family} Bold`, `:lang(${code}) { --script-name-face }`);
      // How much taller a line of a fitted text is in the language: what the record says ("line"), and nothing where it says nothing.
      assert.equal(tied.get(code)['--script-line'], face.line, `:lang(${code}) { --script-line }: the "line" of ${face.family} in ${SCRIPT_RECORD}`);
    }
    // A family that is not cut is of a script that stacks marks over and under its letters, or joins them:
    // its lines were measured, and the record says what the measure came to.
    if (!face.cut) assert.match(String(face.line), /^0(\.\d+)?em$/, `${face.family} is not cut: its "line" in ${SCRIPT_RECORD}, in em of the text's own size`);
    else assert.equal(face.line, undefined, `${face.family} is cut: no "line" in ${SCRIPT_RECORD}`);
  }
  // The font of the languages' names: one rule, for exactly the characters it holds. With a wider
  // range, or none, every page would ask for it: the picker's button names it after two families
  // that a visitor's device need not have.
  const names = rules.filter(r => plain(r['font-family']) === record.names.family);
  assert.equal(names.length, 1, `one rule for ${record.names.family}`);
  assert.equal(names[0].src, `url('assets/fonts/${record.names.file}') format('woff2')`);
  const held = [...codePoints(path.join(FONTS_DIR, record.names.file))].sort((a, b) => a - b);
  const range = pairsOf(names[0]['unicode-range']).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)).sort((a, b) => a - b);
  assert.deepEqual(range.map(shown), held.map(shown), `${record.names.family}: its unicode-range is the characters of ${record.names.file} (scripts/fonts/language-names.py prints it)`);
  // Nothing else sets the two properties, or the line's.
  for (const sheet of files.filter(f => /\.(s?css|html|ts)$/.test(f) && rel(f) !== 'src/_fonts.scss')) {
    assert.ok(!/--script-(name-)?(face|line)\s*:/.test(uncomment(fs.readFileSync(sheet, 'utf8'))), `${rel(sheet)} sets a script's property; only src/_fonts.scss does`);
  }
});

// The lines of a script that stacks marks. A card sets its texts in lines that are as tall as
// their letters and a pixel, which is right for Latin letters and too tight for a script whose
// marks stand over and under its letters: a mark of one line then stands in the letters of the
// next. So the texts of a card that are fitted to their box add `var(--script-line, 0px)` to
// their line, and `:lang()` says how much that is for a language whose family's record says so.
// A text that is not fitted to its box (a bird's name, its flavour text) has no room for a taller
// line, and keeps its own. Without the property a line is what it was: `0px` is what is added.
const TALLER_LINES = [
  ['src/app/bird-card/bird-card.component.scss', 'line-height: calc(var(--power-font-size) + 1px + var(--script-line, 0px));', 'a bird\'s power text'],
  ['src/app/bonus-card/bonus-card.component.scss', 'line-height: calc(5.6cqh + 1px + var(--script-line, 0px));', 'a bonus card\'s name'],
  ['src/app/bonus-card/bonus-card.component.scss', 'line-height: calc(var(--description-font-size) + 1px + var(--script-line, 0px));', 'its condition'],
  ['src/app/bonus-card/bonus-card.component.scss', 'line-height: calc(5cqh + 1px + var(--script-line, 0px));', 'a line of its scoring'],
  ['src/app/bonus-card/bonus-card.component.scss', 'line-height: calc(4.2cqh + 1px + var(--script-line, 0px));', 'its explanation'],
  ['src/app/bonus-card/bonus-card.component.scss', 'line-height: calc(3.4cqh + 1px + var(--script-line, 0px));', 'its share of cards'],
];
test('the texts of a card that are fitted to their box add the script\'s line to their own, and nothing where no language sets it', () => {
  for (const [sheet, declaration, what] of TALLER_LINES) {
    assert.ok(uncomment(fs.readFileSync(path.join(root, sheet), 'utf8')).includes(declaration), `${sheet}: ${what} is set in "${declaration}"`);
  }
  // Every use of the property says what is added where no language sets it: nothing.
  const uses = files.filter(f => /\.(s?css|html|ts)$/.test(f)).flatMap(f => [...uncomment(fs.readFileSync(f, 'utf8')).matchAll(/var\(--script-line[^)]*\)/g)].map(m => [rel(f), m[0]]));
  assert.equal(uses.length, TALLER_LINES.length, `the uses of the property under src: ${uses.map(([file]) => file).join(', ')}`);
  for (const [file, use] of uses) assert.equal(use, 'var(--script-line, 0px)', file);
});

// The font of the languages' names is made of single characters of each family. A family that is
// not cut is of a script that puts one glyph in another's place, joins glyphs or sets a mark on
// its letter by its layout tables: without them a name is drawn as its letters one after the
// other, which is another word. So the font of the names has the layout tables of every such
// family that gives it a character, for the script's own tags.
const NOT_A_SCRIPT_OF_ITS_OWN = ['DFLT', 'latn', 'cyrl', 'grek'];
test('the font of the names keeps the layout tables of a family that is not cut', (t) => {
  const record = scriptRecord();
  const names = path.join(FONTS_DIR, record.names.file);
  const held = codePoints(names);
  const whole = record.faces.filter(f => !f.cut);
  if (!whole.length) t.diagnostic(`no family of ${SCRIPT_RECORD} is whole ("cut": false): nothing is held here until one is`);
  for (const face of whole) {
    const pairs = pairsOf(face.range);
    const gives = [...held].filter(c => inPairs(pairs, c));
    if (!gives.length) continue;
    const own = layoutScripts(path.join(FONTS_DIR, face.file));
    const made = layoutScripts(names);
    for (const table of ['GSUB', 'GPOS']) {
      const wanted = (own[table] ?? []).filter(tag => !NOT_A_SCRIPT_OF_ITS_OWN.includes(tag));
      if (!wanted.length) continue;
      assert.ok(made[table], `${record.names.file} has no ${table} table, and ${face.family}, which gives it ${gives.length} characters, has one: its names are drawn letter by letter. `
        + 'Make the file again (scripts/fonts/language-names.py <the packages\' files>).');
      // A script can have two tags, an older and a newer way of shaping it (deva and dev2): one of them is enough.
      assert.ok(wanted.some(tag => made[table].includes(tag)), `${record.names.file}: its ${table} table is for ${made[table].join(', ')}, and for none of the scripts of ${face.family} (${wanted.join(', ')})`);
    }
  }
});

// The stacks. A list of families that ends in a generic family is where a browser goes on to a
// font of the device, so that is where a script's family has to stand: `var(--script-face, <the
// generic family>)` before the generic family, or `var(--script-name-face, …)` where the list
// names one of the cards' title faces. Without a rule for the page's language the property is not
// set and the list is what it was.
const GENERIC_FAMILIES = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded']);
const TITLE_FACES = new Set(['cardeniomodernbold', 'amaticscbold']);
// Left as they are, each for its reason:
const STACKS_LEFT = [
  // The part about the bird is English, and says so on its element; its style sheet is taken in
  // and never changed.
  // Not left: the mark of a part whose texts are shown in a language (NOTE_OF_THE_PART). Its box
  // holds the site's own words in the site's language, as the site's two other notes do.
  // Not left either: the frame's own sheet (FRAME_OF_THE_PART), which gives the part its two lists
  // of families. The part's fixed words are shown in the page's language where the language has
  // them, so in a script that has a family of its own they are that family's.
  /^src\/app\/bird-side\/(?!bird-texts-note\.component\.|bird-side\.component\.scss$)/, /^src\/assets\/bird-side\//,
];
const NOTE_OF_THE_PART = 'src/app/bird-side/bird-texts-note.component.scss';
const FRAME_OF_THE_PART = 'src/app/bird-side/bird-side.component.scss';
function stackProblems(text, file) {
  const problems = [];
  uncomment(text).split('\n').forEach((line, at) => {
    for (const m of line.matchAll(/([^;{}]*?),\s*(sans-serif|serif|monospace|cursive|fantasy)\s*(?=['"]?\s*(?:!important\s*)?(?:[;}]|,?\s*$))/g)) {
      const generic = m[2];
      const held = [];
      const value = m[1].slice(m[1].lastIndexOf(':') + 1).replace(/var\([^)]*\)/g, v => `\u0000${held.push(v) - 1}`);
      const items = value.split(',').map(item => item.trim().replace(/^\u0000(\d+)$/, (_, n) => held[n]));
      // In a `font` shorthand the first family follows the sizes: its last word, or what its quotes hold.
      items[0] = (/(["'])[^"']*\1$/.exec(items[0]) || /[^\s'"]+$/.exec(items[0]) || [items[0]])[0];
      const families = items.map(item => item.replace(/^['"]|['"]$/g, ''));
      const own = families.filter(f => !f.startsWith('var(')).map(f => f.toLowerCase());
      const properties = families.filter(f => f.startsWith('var('));
      if (!properties.length && own.every(f => GENERIC_FAMILIES.has(f))) continue; // a font of the device, on purpose
      const where = `${file}:${at + 1}`;
      if (own.includes('site language names')) {
        if (properties.length) problems.push(`${where}: a language's name is drawn by the font of the names and never by a script's font: take ${properties.join(', ')} out of this list`);
        continue;
      }
      const property = `var(--script-${own.some(f => TITLE_FACES.has(f)) ? 'name-' : ''}face, ${generic})`;
      if (families.at(-1) !== property || properties.length !== 1) {
        problems.push(`${where}: this list of families ends in ${generic} without the script's property before it: write "${items.filter(i => !i.startsWith('var(')).join(', ')}, ${property}, ${generic}"`);
      }
    }
  });
  return problems;
}

// A list that ends in no generic family is not read by the check above. After its last family a
// browser goes on to a font of the device all the same, so a text in another script that is set in
// such a list is the device's. Each such list of a stylesheet is named here, with why no text in
// another script is drawn by it; a new one fails until it has the script's property and a generic
// family, or a line here. (Not seen: such a list in a template or in code, and one that is written
// as the value of a variable or of a custom property and used elsewhere.)
const NO_GENERIC_LEFT = [
  // The icons: the font turns an icon's name into its picture, and no text is set in it.
  ['src/_fonts.scss', 'Material Icons'],
  // A scientific name, which is Latin in every language.
  ['src/app/bird-card/bird-card.component.scss', 'Yellowtail, Arial, Helvetica'],
  ['src/app/hummingbird-card/hummingbird-card.component.scss', 'Yellowtail, Arial, Helvetica'],
];
function noGenericLists(text, file) {
  const found = [];
  let inFace = false;
  uncomment(text).split('\n').forEach((line, at) => {
    // The family a rule of @font-face declares is a name, not a list.
    if (/@font-face\s*\{/.test(line)) inFace = true;
    if (inFace) {
      if (line.includes('}')) inFace = false;
      return;
    }
    const m = /(?:^|[\s;{])font(-family)?\s*:\s*([^;{}]+?)\s*(?:!important\s*)?(?:[;}]|$)/.exec(line);
    if (!m) return;
    const items = m[2].split(',').map(item => item.trim());
    // In a `font` shorthand the first family follows the sizes: its last word, or what its quotes hold.
    if (!m[1]) items[0] = (/(["'])[^"']*\1$/.exec(items[0]) || /[^\s'"]+$/.exec(items[0]) || [items[0]])[0];
    const families = items.map(item => item.replace(/^['"]|['"]$/g, ''));
    const last = families.at(-1).toLowerCase();
    // A keyword, or a value that is written elsewhere (a Sass variable, a custom property): read where it is written.
    if (GENERIC_FAMILIES.has(last) || /^(inherit|initial|unset|revert)$/.test(last) || families.some(f => /[$]|var\(/.test(f))) return;
    found.push({ where: `${file}:${at + 1}`, file, list: families.join(', ') });
  });
  return found;
}

test('a list of families that ends in no generic family is one the test names, with why', () => {
  const sheets = files.filter(f => /\.s?css$/.test(f) && !STACKS_LEFT.some(left => left.test(rel(f))));
  const found = sheets.flatMap(f => noGenericLists(fs.readFileSync(f, 'utf8'), rel(f)));
  assert.deepEqual(found.map(l => `${l.file}: ${l.list}`).sort(), NO_GENERIC_LEFT.map(([file, list]) => `${file}: ${list}`).sort(),
    'a list of families that ends in no generic family: give it the script\'s property and a generic family, or name it in NO_GENERIC_LEFT with why no text in another script is drawn by it');
  // The reading, on planted lists.
  const told = line => noGenericLists(`.rule {\n    ${line}\n}`, 'made-up.scss').map(l => l.list);
  assert.deepEqual(told('font-family: Pangolin;'), ['Pangolin']);
  assert.deepEqual(told('font-family: Yellowtail, Arial, Helvetica !important;'), ['Yellowtail, Arial, Helvetica']);
  assert.deepEqual(told('font: 400 14px/20px Jost;'), ['Jost']);
  assert.deepEqual(told('font: italic 400 14px/20px "Open Sans", Jost'), ['Open Sans, Jost']);
  for (const line of [
    'font-family: inherit;',
    'font: inherit;',
    'font-family: $head;',
    'font: 400 30px/24px $plain;',
    'font: 400 1rem/1.2 var(--text);',
    'font-family: Jost, var(--script-face, sans-serif), sans-serif;',
    'font-family: system-ui, sans-serif;',
    'font-size: 14px;',
    '// font-family: Pangolin;',
  ]) assert.deepEqual(told(line), [], line);
  assert.deepEqual(noGenericLists('@font-face {\n    font-family: Jost;\n    src: url(x);\n}\n.a {\n    font-family: Jost;\n}', 'made-up.scss').map(l => l.where), ['made-up.scss:6']);
});

test('every list of families that ends in a generic family names the script\'s property before it', () => {
  const sheets = files.filter(f => /\.(s?css|html|ts)$/.test(f) && !/\.spec\.ts$/.test(f) && !STACKS_LEFT.some(left => left.test(rel(f))));
  const lists = sheets.flatMap(f => uncomment(fs.readFileSync(f, 'utf8')).split('\n').filter(line => /var\(--script-(name-)?face, /.test(line)));
  assert.ok(lists.length > 40, `only ${lists.length} lists name the script's property`);
  assert.deepEqual(sheets.flatMap(f => stackProblems(fs.readFileSync(f, 'utf8'), rel(f))), []);
  // The one stylesheet of the part's folder that is read, and its list.
  assert.ok(sheets.some(f => rel(f) === NOTE_OF_THE_PART), `${NOTE_OF_THE_PART} is read, though it lies in the part's folder`);
  assert.ok(uncomment(fs.readFileSync(path.join(root, NOTE_OF_THE_PART), 'utf8')).includes('font-family: Jost, var(--script-face, sans-serif), sans-serif;'),
    `${NOTE_OF_THE_PART} sets its box in Jost and, after it, in the script's family`);
  // The frame of the part, and the two lists it hands the part.
  assert.ok(sheets.some(f => rel(f) === FRAME_OF_THE_PART), `${FRAME_OF_THE_PART} is read, though it lies in the part's folder`);
  const frame = uncomment(fs.readFileSync(path.join(root, FRAME_OF_THE_PART), 'utf8'));
  assert.match(frame, /--text: [^;]*, var\(--script-face, sans-serif\), sans-serif;/, `${FRAME_OF_THE_PART}: the part's list for its texts ends in the script's family`);
  assert.match(frame, /--head: [^;]*, var\(--script-name-face, sans-serif\), sans-serif;/, `${FRAME_OF_THE_PART}: the part's list for its headings ends in the script's bold family`);
});

test('the check of the lists of families finds a list without the property, and says what to write', () => {
  const told = (line) => stackProblems(`.rule {\n    ${line}\n}`, 'made-up.scss');
  // As the stylesheets write them.
  for (const line of [
    'font-family: Jost, var(--script-face, sans-serif), sans-serif;',
    'font-family: "Open Sans", var(--script-face, sans-serif), sans-serif;',
    'font-family: CardenioModernBold, AmaticSCBold, var(--script-name-face, sans-serif), sans-serif;',
    'font: 500 15px/20px Jost, var(--script-face, sans-serif), sans-serif;',
    'font: 400 14px/20px Roboto, \'Helvetica Neue\', var(--script-face, sans-serif), sans-serif;',
    '$head: CardenioModernBold, AmaticSCBold, var(--script-name-face, sans-serif), sans-serif;',
    '$font-family: \'Roboto, "Helvetica Neue", var(--script-face, sans-serif), sans-serif\',',
    'font-family: Yellowtail, var(--script-face, cursive), cursive;',
    'font-family: Jost, \'Site Language Names\', sans-serif;',
    'font: 400 20px/1.3 system-ui, sans-serif;',
    'font: 14px/20px monospace;',
    'font-family: Pangolin;',
    '// font-family: Jost, sans-serif;',
  ]) assert.deepEqual(told(line), [], line);
  // Each with one fault.
  assert.deepEqual(told('font-family: Jost, sans-serif;'),
    ['made-up.scss:2: this list of families ends in sans-serif without the script\'s property before it: write "Jost, var(--script-face, sans-serif), sans-serif"']);
  assert.deepEqual(told('font: 500 15px/20px "Open Sans", sans-serif;'),
    ['made-up.scss:2: this list of families ends in sans-serif without the script\'s property before it: write ""Open Sans", var(--script-face, sans-serif), sans-serif"']);
  assert.match(told('font-family: CardenioModernBold, AmaticSCBold, sans-serif;')[0], /write "CardenioModernBold, AmaticSCBold, var\(--script-name-face, sans-serif\), sans-serif"$/);
  // A title face with the text's property, and a text face with the titles'.
  assert.match(told('font-family: CardenioModernBold, var(--script-face, sans-serif), sans-serif;')[0], /write "CardenioModernBold, var\(--script-name-face, sans-serif\), sans-serif"$/);
  assert.match(told('font-family: Pangolin, var(--script-name-face, sans-serif), sans-serif;')[0], /write "Pangolin, var\(--script-face, sans-serif\), sans-serif"$/);
  // The property is not the last family before the generic one, or falls back to another generic family.
  assert.equal(told('font-family: var(--script-face, sans-serif), Jost, sans-serif;').length, 1);
  assert.equal(told('font-family: Yellowtail, var(--script-face, sans-serif), cursive;').length, 1);
  assert.match(told('--text: Jost, \'Open Sans\', sans-serif;')[0], /write "Jost, 'Open Sans', var\(--script-face, sans-serif\), sans-serif"$/);
  // A script's font in a list for the languages' names.
  assert.match(told('font-family: Jost, \'Site Language Names\', var(--script-face, sans-serif), sans-serif;')[0], /never by a script's font/);
});

// The test of the families far above leaves out a list with `var(` in it. With the property in
// nearly every list that would leave their families unread, so they are read here.
test('every font family in a list that names the script\'s property is defined by an @font-face of the site, or is a system font', () => {
  const defined = new Set(fontFaces().map(f => f.family.toLowerCase()));
  const unknown = [];
  for (const f of files.filter(f => /\.(s?css)$/.test(f))) {
    for (const line of uncomment(fs.readFileSync(f, 'utf8')).split('\n').filter(line => /var\(--script-(name-)?face, /.test(line))) {
      const list = line.slice(line.lastIndexOf(':') + 1).replace(/var\([^)]*\)/g, '').replace(/[;'"]+\s*,?\s*$/, '');
      const names = list.split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
      names[0] = (/[^\s'"]+$/.exec(names[0]) || [names[0]])[0]; // after the sizes of a `font` shorthand
      for (const name of names.map(n => n.toLowerCase())) {
        if (!defined.has(name) && !SYSTEM.has(name) && !defined.has(line.slice(line.lastIndexOf(':') + 1).split(',')[0].trim().replace(/^.*["']([^"']+)["']$/, '$1').toLowerCase())) unknown.push(`${rel(f)}: ${name}`);
      }
    }
  }
  assert.deepEqual([...new Set(unknown)], []);
});

// A language's own name stands on the pages of other languages: in the rows of the language
// picker, on its button, and in the line that offers a language. Each of those is marked with the
// language, so a list of families with the script's property there would have an English page ask
// for the script's file. They name the font of the languages' names in its place.
test('the picker\'s names and the line that offers a language are drawn from the font of the names', () => {
  const { names } = scriptRecord();
  const stack = (sheet, selector) => {
    const rule = declaredBy(sheet, new RegExp(`(^|,\\s*)${selector.replace(/[.[\]]/g, '\\$&')}(\\s*,|$)`)).find(r => r.says['font-family']);
    assert.ok(rule, `${sheet}: no rule for ${selector} with a list of families`);
    return rule.says['font-family'];
  };
  assert.equal(stack('src/app/language-picker/language-picker.component.scss', '.own'), `Jost, '${names.family}', sans-serif`);
  assert.equal(stack('src/app/first-visit/first-visit.component.scss', '.first-visit[lang]'), `Pangolin, '${names.family}', sans-serif`);
  assert.equal(stack('src/app/first-visit/first-visit.component.scss', '.way[lang]'), `Pangolin, '${names.family}', sans-serif`);
  // The button has the filters' letters, which are Material's: the same list, with the font of
  // the names where that list has the script's property.
  const material = /\$font-family:\s*'([^']+)'/.exec(uncomment(fs.readFileSync(path.join(root, 'src/styles.scss'), 'utf8')));
  assert.ok(material, 'src/styles.scss gives Material its list of families');
  assert.equal(stack('src/app/language-picker/language-picker.component.scss', '.name'), material[1].replace('var(--script-face, sans-serif)', `'${names.family}'`));
});

// A script's font is for the pages in its language. The service worker keeps it once such a page
// has asked for it (the lazy group that holds /media/**); in a group that the worker fetches by
// itself, every visitor's worker would download it.
test('no group that the service worker fetches ahead holds a script\'s font', () => {
  const { assetGroups } = JSON.parse(fs.readFileSync(path.join(root, 'ngsw-config.json'), 'utf8'));
  const record = scriptRecord();
  const fonts = [...record.faces.map(f => f.file), record.names.file].map(file => `/media/${file}`);
  // A pattern of the worker's configuration: `**` is any run of characters, `*` any within a folder.
  const fits = (pattern, address) => new RegExp('^' + pattern.split('**').map(part => part.split('*').map(p => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*') + '$').test(address);
  // (The lazy group updates by `prefetch`: with a new version the worker fetches again what it has kept, and nothing else.)
  const ahead = assetGroups.filter(g => g.installMode === 'prefetch');
  assert.ok(ahead.length >= 2, 'the groups the worker fetches by itself');
  for (const group of ahead) {
    const listed = group.resources.files.filter(p => !p.startsWith('!'));
    const out = group.resources.files.filter(p => p.startsWith('!')).map(p => p.slice(1));
    for (const font of fonts) {
      assert.ok(!listed.some(p => fits(p, font)) || out.some(p => fits(p, font)), `${font} is in the group "${group.name}", which every visitor's worker fetches by itself`);
    }
  }
  const lazy = assetGroups.find(g => g.installMode === 'lazy' && g.resources.files.includes('/media/**'));
  assert.ok(lazy, 'the lazy group that keeps a font once a page has asked for it');
  // The check finds a font that is put into such a group.
  assert.ok(fits('/media/*.woff2', fonts[0]) && fits('/media/**', fonts[0]) && fits(fonts[0], fonts[0]) && !fits('/media/jost-*.woff2', fonts[0]));
});

// Every font file of the tree is one the site serves, and a script's font is the largest kind.
// The whole of them stays under 5 MB.
const FONT_BYTES_AT_MOST = 5_000_000;
test('the font files of the tree are under 5 MB together', t => {
  const fonts = files.filter(f => FONT_EXT.test(f));
  const bytes = fonts.reduce((sum, f) => sum + fs.statSync(f).size, 0);
  t.diagnostic(`${fonts.length} font files under src, ${bytes.toLocaleString('en-US')} bytes`);
  assert.ok(bytes < FONT_BYTES_AT_MOST, `${fonts.length} font files, ${bytes.toLocaleString('en-US')} bytes: more than ${FONT_BYTES_AT_MOST.toLocaleString('en-US')}`);
});
