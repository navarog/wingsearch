// Every font file the site ships must be credited with an open licence, and every
// @font-face must point at a file that exists. Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

// Rows of the credits table: | `file` | font | designer | licence | `licence file` | source |
function credits() {
  const rows = [];
  for (const line of fs.readFileSync(CREDITS, 'utf8').split('\n')) {
    const cells = line.split('|').slice(1, -1).map(c => c.trim());
    if (cells.length < 6 || !cells[0].startsWith('`')) continue;
    const [file, font, designer, licence, licenceFile, source] = cells.map(c => c.replace(/`/g, ''));
    rows.push({ file, font, designer, licence, licenceFile, source });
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
