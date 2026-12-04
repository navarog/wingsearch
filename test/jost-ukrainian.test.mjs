// Jost has no glyph for six letters of Ukrainian: Є І Ї є і ї. The site serves them in two small
// files of its own, jost-ukrainian-wght-normal.woff2 and -italic.woff2. No outline in them was
// drawn anew: scripts/fonts/jost-ukrainian.py copies or turns outlines that are in Jost
// (src/assets/fonts/README.md says which). This holds the two files and their two rules in
// src/_fonts.scss in place: the six letters and nothing else, under a unicode-range of exactly
// those six code points, for as long as Jost's own files lack them, and files that say what
// they are. test/fonts.test.mjs has the checks every font file gets (the README row and its
// SHA-256, the order of the rules, a glyph for every letter of every language), and
// e2e/ukrainian-letters.spec.ts compares the six outlines with Jost's own in a browser.
// Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHEET = path.join(root, 'src/_fonts.scss');
const rel = p => path.relative(root, p).split(path.sep).join('/');
const UKRAINIAN = [...'ЄІЇєії'].map(ch => ch.codePointAt(0));

// One table of a WOFF2 file. Enough of the format to find a table that is stored as it is,
// which cmap and name are (only glyf, loca and hmtx may be stored in another form).
const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca'];
function table(file, wanted) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.subarray(0, 4).toString('latin1'), 'wOF2', `${rel(file)} is not a WOFF2 file`);
  let at = 48; // the WOFF2 header
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = buf[at++];
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error(`${rel(file)}: bad table directory`);
  };
  const tables = [];
  for (let i = 0; i < buf.readUInt16BE(12); i++) {
    const flags = buf[at++];
    const tag = (flags & 63) === 63 ? buf.subarray(at, at += 4).toString('latin1') : WOFF2_TAGS[flags & 63] || `#${flags & 63}`;
    const length = base128();
    // glyf and loca are stored transformed at version 0, every other table at any other version.
    const transformed = (tag === 'glyf' || tag === 'loca') ? (flags >> 6) === 0 : (flags >> 6) !== 0;
    tables.push({ tag, length: transformed ? base128() : length, transformed });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(at, at + buf.readUInt32BE(20)));
  let offset = 0;
  for (const t of tables) {
    if (t.tag === wanted) {
      assert.ok(!t.transformed, `${rel(file)}: the ${wanted} table is stored in a form this test does not read`);
      return data.subarray(offset, offset + t.length);
    }
    offset += t.length;
  }
  throw new Error(`${rel(file)}: no ${wanted} table`);
}

// The code points a font file has a glyph for, from cmap formats 4 and 12, which Jost's files use.
function codePoints(file) {
  const cmap = table(file, 'cmap');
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
  return set;
}

// What a font file says about itself: the strings of its name table, by their number.
function names(file) {
  const name = table(file, 'name');
  const strings = name.readUInt16BE(4);
  const found = new Map();
  for (let i = 0; i < name.readUInt16BE(2); i++) {
    const at = 6 + 12 * i;
    const [platform, id, length, offset] = [name.readUInt16BE(at), name.readUInt16BE(at + 6), name.readUInt16BE(at + 8), name.readUInt16BE(at + 10)];
    const bytes = name.subarray(strings + offset, strings + offset + length);
    // Windows and Unicode strings are UTF-16, big end first; the old Macintosh ones one byte a letter.
    const text = platform === 1 ? bytes.toString('latin1') : Buffer.from(bytes).swap16().toString('utf16le');
    found.set(id, [...(found.get(id) || []), text]);
  }
  return found;
}

// The faces of Jost in src/_fonts.scss, in the order they are declared: style, file and
// unicode-range (as a list of code points).
function jostFaces() {
  const css = fs.readFileSync(SHEET, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"(])\/\/.*$/gm, '$1');
  const faces = [];
  for (const block of css.match(/@font-face\s*\{[^}]*\}/g) || []) {
    const value = name => (new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*([^;}]+)`).exec(block) || [])[1]?.trim();
    if (value('font-family')?.replace(/^['"]|['"]$/g, '') !== 'Jost') continue;
    const url = /url\(\s*(['"]?)([^'")]+)\1\s*\)/.exec(block)[2];
    const range = (value('unicode-range') || '').split(',').filter(r => r.trim()).flatMap(r => {
      const m = /^U\+([0-9A-F]+)(?:-([0-9A-F]+))?$/i.exec(r.trim());
      assert.ok(m, `${rel(SHEET)}: unicode-range "${r.trim()}"`);
      const [first, last] = [parseInt(m[1], 16), parseInt(m[2] || m[1], 16)];
      return Array.from({ length: last - first + 1 }, (_, i) => first + i);
    });
    faces.push({ style: value('font-style') || 'normal', file: path.resolve(path.dirname(SHEET), url), range });
  }
  return faces;
}

const isUkrainian = face => path.basename(face.file).includes('-ukrainian-');

test('the ukrainian faces of Jost hold the six letters Jost lacks, and only those', () => {
  const faces = jostFaces();
  assert.deepEqual([...new Set(faces.map(f => f.style))].sort(), ['italic', 'normal'], 'the styles Jost is declared in');
  for (const style of ['normal', 'italic']) {
    const mine = faces.filter(f => f.style === style);
    const ukrainian = mine.filter(isUkrainian);
    assert.equal(ukrainian.length, 1, `Jost ${style}: one ukrainian face`);
    const [face] = ukrainian;
    // The range is what makes a browser ask for the file: these six code points and no other,
    // or a page in another language would download it.
    assert.deepEqual(face.range, UKRAINIAN, `${rel(face.file)}: unicode-range`);
    assert.deepEqual([...codePoints(face.file)].sort((a, b) => a - b), UKRAINIAN, `${rel(face.file)}: the letters in the file`);
    // The files stand in for letters Jost lacks. When a Jost file has one of them itself, the
    // designer's own letter is the one to draw, and the stand-in should go.
    const others = mine.filter(f => f !== face);
    assert.ok(others.length > 0, `Jost ${style}: the faces with Jost's own files`);
    for (const other of others) {
      assert.deepEqual(UKRAINIAN.filter(c => codePoints(other.file).has(c)), [],
        `${rel(other.file)} has these letters itself, so the ukrainian files are no longer needed`);
    }
  }
});

// The two files are a changed version of Jost, which its licence allows on conditions: the
// copyright notice and the licence stay with the files, and nobody is led to take them for the
// designer's own. A browser gets the files without the README, so they say it themselves.
test('the two files name themselves as a changed Jost, say what was changed, and keep its notice and licence', () => {
  const files = jostFaces().filter(isUkrainian).map(f => f.file);
  assert.equal(files.length, 2);
  for (const file of files) {
    const said = names(file);
    const all = id => (said.get(id) || []);
    assert.ok(all(1).length > 0 && all(1).every(text => text === 'Jost Ukrainian Letters'), `${rel(file)}: the family name is "${all(1)}"`);
    assert.ok(all(4).length > 0 && all(4).every(text => text.startsWith('Jost Ukrainian Letters')), `${rel(file)}: the full name is "${all(4)}"`);
    assert.ok(all(0).some(text => /Copyright 2020 The Jost Project Authors/.test(text)), `${rel(file)}: Jost's copyright notice`);
    assert.ok(all(14).some(text => /scripts\.sil\.org\/OFL|openfontlicense\.org/.test(text)), `${rel(file)}: the address of the licence`);
    const [description] = all(10);
    assert.ok(description, `${rel(file)}: a description`);
    // What was changed, and that nothing was drawn: four letters are Jost's as they stand, two are Jost's turned.
    assert.match(description, /modified version of Jost/);
    assert.match(description, /U\+0406, U\+0456, U\+0407 and U\+0457 are Jost's Latin I, i, Idieresis and idieresis, unchanged/);
    assert.match(description, /U\+0404 and U\+0454 are Jost's U\+042D and U\+044D turned half a turn/);
  }
});
