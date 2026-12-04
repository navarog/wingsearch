// The icon font, src/assets/fonts/material-icons.woff2, is not the package's file: it holds only
// the icons the site uses, which are listed in material-icons.list beside it. A page draws an
// icon by writing its name (<mat-icon>close</mat-icon>), and the font turns the name into the
// icon with a ligature. With a name the file does not have, the visitor gets the letters instead.
// So: every name a template or component writes must be in the list, every listed icon must be
// in use, and the file must hold exactly the list. Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = path.join(root, 'src/assets/fonts');
const LIST = path.join(FONTS, 'material-icons.list');
const FONT = path.join(FONTS, 'material-icons.woff2');
const REMAKE = 'scripts/fonts/subset-material-icons.py makes the file again from the list (see src/assets/fonts/README.md)';
const rel = p => path.relative(root, p).split(path.sep).join('/');

// One name per line; `#` opens a note. scripts/fonts/subset-material-icons.py reads it the same way.
const listed = () => fs.readFileSync(LIST, 'utf8').split('\n').map(line => line.split('#')[0].trim()).filter(Boolean);

test('the list of icons names each icon once', () => {
  const names = listed();
  assert.ok(names.length > 0, 'material-icons.list lists no icon');
  for (const name of names) assert.match(name, /^[a-z0-9_]+$/, `"${name}" is not an icon name`);
  assert.deepEqual(names.filter((name, i) => names.indexOf(name) !== i), [], 'listed twice');
});

// ---- The names the site writes ----

const RUN_TIME = 'takes its name at run time, so no check can tell which icon it draws: write each name in the template';

// Every place in a template where the icon font is asked for an icon: what it asks for, or why
// that cannot be read. An icon is asked for by the text of a <mat-icon>, by its `fontIcon`, or by
// the text of any element with the class the font is attached to. A <mat-icon svgIcon> is a
// picture of its own and asks the font for nothing.
function iconUses(text) {
  const uses = [];
  const line = at => text.slice(0, at).split('\n').length;
  const add = (at, attributes, content) => {
    const bound = /\[(?:attr\.)?fontIcon\]|\bfontIcon\s*=\s*(["'])[^"']*\{\{/i.test(attributes);
    const fontIcon = /(?:^|\s)fontIcon\s*=\s*(["'])([^"']*)\1/i.exec(attributes)?.[2];
    const name = (fontIcon ?? content).trim();
    if (bound || name.includes('{{')) uses.push({ line: line(at), problem: RUN_TIME });
    else if (/^[a-z0-9_]+$/.test(name)) uses.push({ line: line(at), name });
    else uses.push({ line: line(at), problem: `asks the icon font for "${name.replace(/\s+/g, ' ')}", which is not one icon name` });
  };
  for (const m of text.matchAll(/<mat-icon\b([^>]*)>([\s\S]*?)<\/mat-icon\s*>/gi)) {
    if (!/\[?svgIcon\]?\s*=/i.test(m[1])) add(m.index, m[1], m[2]);
  }
  for (const m of text.matchAll(/<(?!mat-icon\b)([a-z][\w-]*)\b([^>]*\bclass\s*=\s*(["'])[^"']*\bmaterial-icons\b[^"']*\3[^>]*)>([\s\S]*?)<\/\1\s*>/gi)) {
    add(m.index, m[2], m[4]);
  }
  return uses;
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
// Templates, and components with a template of their own. The specs draw nothing a visitor sees.
const sources = () => walk(path.join(root, 'src')).filter(f => /\.(html|ts)$/.test(f) && !/\.spec\.ts$/.test(f));
const siteUses = () => sources().flatMap(file => iconUses(fs.readFileSync(file, 'utf8')).map(use => ({ ...use, file: rel(file) })));

test('every icon a template or component asks for is in the list', () => {
  const names = new Set(listed());
  const uses = siteUses();
  assert.ok(uses.length > 0, 'no <mat-icon> found in src');
  const wrong = uses.filter(use => use.problem || !names.has(use.name))
    .map(use => `${use.file}:${use.line} ${use.problem || `asks for "${use.name}", which is not in src/assets/fonts/material-icons.list`}`);
  assert.deepEqual(wrong, [], `the icon font has only the listed icons; add the name to the list, and ${REMAKE}`);
});

test('every listed icon is used', () => {
  const used = new Set(siteUses().map(use => use.name));
  assert.deepEqual(listed().filter(name => !used.has(name)), [],
    `listed, but no template asks for it: take it off the list, and ${REMAKE}`);
});

// The two checks above are only worth something if they see an icon however it is written.
test('an icon is noticed however a template asks for it', () => {
  const names = text => iconUses(text).map(use => use.name ?? 'PROBLEM');
  assert.deepEqual(names('<mat-icon>home</mat-icon>'), ['home']);
  assert.deepEqual(names('<button mat-icon-button>\n  <mat-icon\n    iconPositionEnd\n    class="big">\n    filter_alt\n  </mat-icon>\n</button>'), ['filter_alt']);
  assert.deepEqual(names('<mat-icon matChipRemove>cancel</mat-icon> <mat-icon>close</mat-icon>'), ['cancel', 'close']);
  assert.deepEqual(names('<mat-icon fontIcon="home"></mat-icon>'), ['home']);
  assert.deepEqual(names('<i class="material-icons">home</i> <span class=\'x material-icons y\'>3d_rotation</span>'), ['home', '3d_rotation']);
  assert.deepEqual(names('@Component({ template: `<mat-icon>home</mat-icon>` })'), ['home']);
  assert.deepEqual(iconUses('a\nb\n<mat-icon>home</mat-icon>')[0].line, 3);
  // A name the check cannot read is reported, not passed over.
  assert.deepEqual(names('<mat-icon>{{ icon }}</mat-icon>'), ['PROBLEM']);
  assert.deepEqual(names('<mat-icon [fontIcon]="icon"></mat-icon>'), ['PROBLEM']);
  assert.deepEqual(names('<mat-icon fontIcon="{{icon}}"></mat-icon>'), ['PROBLEM']);
  assert.deepEqual(names('<mat-icon>Close</mat-icon>'), ['PROBLEM']);
  assert.deepEqual(names('<mat-icon>&#xe5cd;</mat-icon>'), ['PROBLEM']);
  assert.deepEqual(names('<mat-icon></mat-icon>'), ['PROBLEM']);
  assert.deepEqual(names('<mat-icon>@if (open) { close } @else { menu }</mat-icon>'), ['PROBLEM']);
  // And it does not cry wolf: a picture, a button that only holds an icon, a word in a sentence.
  assert.deepEqual(names('<mat-icon svgIcon="externalLink" aria-hidden="true"></mat-icon>'), []);
  assert.deepEqual(names('<mat-icon [svgIcon]="picture"></mat-icon>'), []);
  assert.deepEqual(names('<button mat-icon-button aria-label="Close">x</button><p>the material-icons font</p>'), []);
});

// ---- What the file holds ----

// A table of a WOFF2 file. Only tables that are stored as they are; glyf, loca and hmtx may be
// stored transformed, and nothing here reads those.
const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG',
  'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB'];
function tables(file) {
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
  const directory = [];
  for (let i = 0; i < buf.readUInt16BE(12); i++) {
    const flags = buf[at++];
    const tag = (flags & 63) === 63 ? buf.subarray(at, at += 4).toString('latin1') : WOFF2_TAGS[flags & 63] || `#${flags & 63}`;
    const length = base128();
    // glyf and loca are stored transformed at version 0, every other table at any other version.
    const transformed = (tag === 'glyf' || tag === 'loca') ? (flags >> 6) === 0 : (flags >> 6) !== 0;
    directory.push({ tag, length: transformed ? base128() : length, transformed });
  }
  const data = zlib.brotliDecompressSync(buf.subarray(at, at + buf.readUInt32BE(20)));
  const out = new Map();
  let offset = 0;
  for (const t of directory) {
    if (!t.transformed) out.set(t.tag, data.subarray(offset, offset + t.length));
    offset += t.length;
  }
  return out;
}

// The character each glyph is drawn for, from the cmap table: format 4, which this file has, and
// format 12, which the package's file has as well.
function characters(cmap) {
  const byGlyph = new Map();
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
          if (glyph) byGlyph.set(glyph, String.fromCodePoint(c));
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < sub.readUInt32BE(12); g++) {
        const [start, end, glyph] = [sub.readUInt32BE(16 + 12 * g), sub.readUInt32BE(20 + 12 * g), sub.readUInt32BE(24 + 12 * g)];
        for (let c = start; c <= end; c++) byGlyph.set(glyph + c - start, String.fromCodePoint(c));
      }
    } else {
      throw new Error(`cmap format ${format} is not read by this test`);
    }
  }
  return byGlyph;
}

// Every ligature of the GSUB table: the glyphs that are written, and the glyph drawn for them.
function ligatures(gsub) {
  const found = [];
  const lookups = gsub.subarray(gsub.readUInt16BE(8));
  for (let i = 0; i < lookups.readUInt16BE(0); i++) {
    const lookup = lookups.subarray(lookups.readUInt16BE(2 + 2 * i));
    for (let s = 0; s < lookup.readUInt16BE(4); s++) {
      let type = lookup.readUInt16BE(0);
      let sub = lookup.subarray(lookup.readUInt16BE(6 + 2 * s));
      if (type === 7) [type, sub] = [sub.readUInt16BE(2), sub.subarray(sub.readUInt32BE(4))]; // an extension
      assert.equal(type, 4, 'the icon font should hold ligatures and no other substitution');
      const coverage = sub.subarray(sub.readUInt16BE(2));
      const first = [];
      if (coverage.readUInt16BE(0) === 1) {
        for (let g = 0; g < coverage.readUInt16BE(2); g++) first.push(coverage.readUInt16BE(4 + 2 * g));
      } else {
        for (let r = 0; r < coverage.readUInt16BE(2); r++) {
          for (let g = coverage.readUInt16BE(4 + 6 * r); g <= coverage.readUInt16BE(6 + 6 * r); g++) first.push(g);
        }
      }
      assert.equal(sub.readUInt16BE(4), first.length);
      for (const [n, glyph] of first.entries()) {
        const set = sub.subarray(sub.readUInt16BE(6 + 2 * n));
        for (let l = 0; l < set.readUInt16BE(0); l++) {
          const ligature = set.subarray(set.readUInt16BE(2 + 2 * l));
          const written = [glyph];
          for (let c = 0; c < ligature.readUInt16BE(2) - 1; c++) written.push(ligature.readUInt16BE(4 + 2 * c));
          found.push({ written, drawn: ligature.readUInt16BE(0) });
        }
      }
    }
  }
  return found;
}

test('the font file holds exactly the listed icons', () => {
  const font = tables(FONT);
  const character = characters(font.get('cmap'));
  const all = ligatures(font.get('GSUB'));
  // The names the file answers to, spelt with the characters it has.
  const names = all.map(l => l.written.map(glyph => character.get(glyph) ?? '?').join(''));
  const list = listed();
  assert.deepEqual([...names].sort(), [...list].sort(), `the icons in the file are not the icons in the list; ${REMAKE}`);
  assert.equal(new Set(all.map(l => l.drawn)).size, list.length, 'one glyph for each icon');
  // Nothing else: the characters of the names, the icons, and the glyph for a missing character.
  const letters = [...new Set(list.join(''))].sort();
  assert.deepEqual([...character.values()].sort(), letters, 'the characters the file has are the ones the names are written in');
  assert.equal(font.get('maxp').readUInt16BE(4), 1 + letters.length + list.length, 'glyphs in the file');
});

// The font is published under the Apache License 2.0, which asks that a changed file carries a
// notice saying so. This file is served to every visitor, so it says so itself, in its name table.
test('the font file says that it was changed, and names its licence', () => {
  const name = tables(FONT).get('name');
  const entries = new Map();
  for (let i = 0; i < name.readUInt16BE(2); i++) {
    const record = name.subarray(6 + 12 * i);
    const text = name.subarray(name.readUInt16BE(4) + record.readUInt16BE(10), name.readUInt16BE(4) + record.readUInt16BE(10) + record.readUInt16BE(8));
    // Platform 3 (Windows) strings are UTF-16, high byte first.
    if (record.readUInt16BE(0) === 3) entries.set(record.readUInt16BE(6), Buffer.from(text).swap16().toString('utf16le'));
  }
  assert.equal(entries.get(1), 'Material Icons', 'the family name');
  assert.match(entries.get(0) || '', /Copyright .* Google/, 'the copyright notice of the package\'s file');
  assert.match(entries.get(10) || '', /changed copy of Material Icons .*all other icons were removed/, 'the description');
  assert.match(entries.get(13) || '', /Apache License, Version 2\.0/, 'the licence');
  assert.equal(entries.get(14), 'http://www.apache.org/licenses/LICENSE-2.0', 'the licence\'s address');
});

// The README of the fonts folder names the icons too, for a reader; the script writes that line.
test('the fonts README names the listed icons', () => {
  const line = fs.readFileSync(path.join(FONTS, 'README.md'), 'utf8').split('\n').find(l => l.startsWith('The icons in the file:'));
  assert.ok(line, 'src/assets/fonts/README.md has no line "The icons in the file: ..."');
  assert.deepEqual([...line.matchAll(/`([^`]+)`/g)].map(m => m[1]), [...listed()].sort(), REMAKE);
});
