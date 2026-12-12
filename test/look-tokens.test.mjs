// The tokens of the site's new look: its colours, type sizes, faces, spaces, corners, shadows and
// measures, as one list of custom properties in src/_tokens.scss. src/styles.scss loads the list
// directly after the fonts, so the built stylesheet holds each token once, in one `:root` rule.
//
// Every name begins with `--ws-`, which no custom property of the site's parts does (`--ink`,
// `--line`, `--text` and others are names of single components). A rule of the new look takes its
// values from the list with `var(--ws-…)` and declares no such property itself, so a value is
// changed in one place. This reads the stylesheets, the templates and the code of src as text and
// holds them to that:
//
//   - the list declares each name once, every name begins with `--ws-`, and the list is one
//     `:root` rule and nothing else: no second rule, no query, nothing about a colour scheme;
//   - src/styles.scss loads the list second, after the fonts, and no other stylesheet loads it;
//   - no other file of src declares or sets a property whose name begins with `--ws-`;
//   - every `var(--ws-…)` of src, the list's own among them, names a property the list declares.
//
// The last test plants each of those faults in a copy of what was read and fails on one that is
// not found. Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIST = 'src/_tokens.scss';
const SHEET = 'src/styles.scss';
const PREFIX = '--ws-';

/** Every stylesheet, template and file of code under src, by its path from the repository's top. */
function sources() {
  const found = {};
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (/\.(scss|css|html|ts)$/.test(entry.name)) found[file] = fs.readFileSync(path.join(root, file), 'utf8');
    }
  };
  walk('src');
  return found;
}

/** A file's text without its comments: what a browser or a compiler is handed. */
function uncomment(file, text) {
  if (file.endsWith('.html')) return text.replace(/<!--[\s\S]*?-->/g, '');
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
}

/** The list as it is written: its declarations in order, and what it holds beside its one rule. */
function readList(text) {
  const code = uncomment(LIST, text);
  const rule = /^\s*:root\s*\{([^{}]*)\}\s*$/.exec(code);
  const declared = (rule ? rule[1] : code).split(';').map(part => part.trim()).filter(Boolean).map(part => {
    const at = part.indexOf(':');
    return { name: part.slice(0, at).trim(), value: part.slice(at + 1).trim() };
  });
  return { oneRule: !!rule, declared, code };
}

/** What is wrong with the list and with what uses it, as sentences; none when all is as it should be. */
function faults(files) {
  const found = [];
  const list = readList(files[LIST] ?? '');
  if (!(LIST in files)) return [`${LIST} is not there`];

  // The list itself.
  if (!list.oneRule) found.push(`${LIST} holds something beside one :root rule: a second rule, a query or a nested block`);
  if (/color-scheme|@media|@supports|@container|@import|@use/.test(list.code))
    found.push(`${LIST} holds a query or loads something: the list is the light values, one :root rule and nothing else`);
  const names = list.declared.map(({ name }) => name);
  for (const { name, value } of list.declared) {
    if (!/^--ws-[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) found.push(`${LIST} declares "${name}": every name of the list begins with ${PREFIX}, in small letters, digits and hyphens`);
    if (!value) found.push(`${LIST} declares ${name} without a value`);
  }
  for (const name of new Set(names.filter((name, at) => names.indexOf(name) !== at)))
    found.push(`${LIST} declares ${name} twice`);
  if (names.length === 0) found.push(`${LIST} declares nothing`);

  // The stylesheet that loads it.
  const uses = [...uncomment(SHEET, files[SHEET] ?? '').matchAll(/^\s*@use\s+'([^']+)'/gm)].map(([, name]) => name);
  if (uses[0] !== 'fonts' || uses[1] !== 'tokens')
    found.push(`${SHEET} loads ${uses.slice(0, 2).map(name => `'${name}'`).join(' and then ') || 'nothing'} first: `
      + 'the fonts open the built stylesheet and the list of tokens follows them, `@use \'tokens\';` directly under `@use \'fonts\';`');
  if (uses.filter(name => name === 'tokens').length > 1) found.push(`${SHEET} loads the list twice`);

  // Everything else under src.
  const declared = new Set(names);
  for (const [file, text] of Object.entries(files)) {
    const code = uncomment(file, text);
    for (const [, name] of code.matchAll(/var\(\s*(--ws-[A-Za-z0-9_-]*)/g))
      if (!declared.has(name)) found.push(`${file} asks for var(${name}), which ${LIST} does not declare`);
    if (file === LIST) continue;
    if (file !== SHEET && /@(use|import|forward)\s+['"][^'"]*\btokens['"]/.test(code))
      found.push(`${file} loads the list of tokens: ${SHEET} loads it, once, for the whole site`);
    // Whatever names such a property outside var() declares or sets it: `--ws-x: …` in a stylesheet or a
    // style attribute, `[style.--ws-x]` in a template, `setProperty('--ws-x', …)` in code.
    for (const [, before, name] of code.matchAll(/(var\(\s*)?(--ws-[A-Za-z0-9_-]*)/g))
      if (!before) found.push(`${file} declares or sets ${name}: a property whose name begins with ${PREFIX} is declared in ${LIST} and nowhere else`);
  }
  return [...new Set(found)];
}

const FILES = sources();

test('the list of tokens is one :root rule whose names begin with --ws-, each declared once', () => {
  const list = readList(FILES[LIST]);
  assert.ok(list.oneRule, `${LIST} is one :root rule`);
  assert.ok(list.declared.length >= 50, `${list.declared.length} tokens were read`);
  for (const name of ['--ws-band', '--ws-ground', '--ws-ink', '--ws-edge', '--ws-line', '--ws-accent', '--ws-focus', '--ws-f-text', '--ws-f-head',
    '--ws-t-body', '--ws-s4', '--ws-r-card', '--ws-shadow-drop', '--ws-field-h'])
    assert.ok(list.declared.some(token => token.name === name), `the reader finds ${name}`);
  assert.deepEqual(faults({ [LIST]: FILES[LIST], [SHEET]: FILES[SHEET] }), []);
});

// A face of the site has a font of its own for a script the text families do not hold, which a
// list of families names by a custom property (src/_fonts.scss). The two faces of the list are
// written that way, so that a rule which takes its face from the list draws such a script as the
// rest of the site does.
test('the two faces of the list name the script\'s own font before the generic family', () => {
  const value = name => readList(FILES[LIST]).declared.find(token => token.name === name)?.value;
  assert.match(value('--ws-f-text') ?? '', /,\s*var\(--script-face, sans-serif\),\s*sans-serif$/);
  assert.match(value('--ws-f-head') ?? '', /,\s*var\(--script-name-face, sans-serif\),\s*sans-serif$/);
});

test('src/styles.scss loads the list second, no other file of src declares a --ws- property, and every var(--ws-…) names a token', () => {
  assert.ok(Object.keys(FILES).length > 200, `${Object.keys(FILES).length} files of src were read`);
  assert.deepEqual(faults(FILES), []);
});

test('the check finds each fault it is for: a name declared twice, a token that is not in the list, a --ws- property declared elsewhere, and others', () => {
  const part = 'src/app/display/display.component.scss';
  assert.ok(part in FILES, `${part} is a stylesheet of a part of the site`);
  const planted = (change, wanted) => {
    const files = { ...FILES };
    change(files);
    const found = faults(files);
    assert.ok(found.some(line => wanted.test(line)), `not found: ${wanted}\n  the check says: ${found.join('\n  ') || 'nothing'}`);
  };
  // The three a later change is most likely to bring.
  planted(files => { files[LIST] = files[LIST].replace('--ws-ground:', '--ws-band: #000;\n  --ws-ground:'); }, /declares --ws-band twice/);
  planted(files => { files[part] += '\n.card-grid { color: var(--ws-inky); }\n'; }, /display\.component\.scss asks for var\(--ws-inky\), which src\/_tokens\.scss does not declare/);
  planted(files => { files[part] += '\n.card-grid { --ws-ink: #000; }\n'; }, /display\.component\.scss declares or sets --ws-ink/);
  // The same from a template and from code, and a token asked for with a second value behind it.
  planted(files => { files['src/app/app.component.html'] += '<p [style.--ws-ground]="paper"></p>'; }, /app\.component\.html declares or sets --ws-ground/);
  planted(files => { files['src/app/app.component.ts'] += '\ndocument.body.style.setProperty(\'--ws-ink\', \'#000\')\n'; }, /app\.component\.ts declares or sets --ws-ink/);
  planted(files => { files[part] += '\n.card-grid { gap: var(--ws-s9, 8px); }\n'; }, /asks for var\(--ws-s9\)/);
  // The list: a name without the prefix, a second rule, a dark look, a query.
  planted(files => { files[LIST] = files[LIST].replace('--ws-ground:', '--ground:'); }, /declares "--ground"/);
  planted(files => { files[LIST] += '\nbody { color: var(--ws-ink); }\n'; }, /something beside one :root rule/);
  planted(files => { files[LIST] = files[LIST].replace(':root {', ':root {\n  color-scheme: light dark;'); }, /holds a query or loads something|declares "color-scheme"/);
  planted(files => { files[LIST] += '\n@media (prefers-color-scheme: dark) { :root { --ws-ground: #000; } }\n'; }, /something beside one :root rule/);
  // Where it is loaded.
  planted(files => { files[SHEET] = files[SHEET].replace('@use \'tokens\';\n', ''); }, /loads 'fonts' and then '@angular\/material' first/);
  planted(files => { files[SHEET] = files[SHEET].replace('@use \'fonts\';\n@use \'tokens\';', '@use \'tokens\';\n@use \'fonts\';'); }, /loads 'tokens' and then 'fonts' first/);
  planted(files => { files[part] = '@use \'../../tokens\';\n' + files[part]; }, /display\.component\.scss loads the list of tokens/);
  // And a comment that names a token is no use of it.
  const files = { ...FILES, [part]: FILES[part] + '\n// --ws-ink is the page\'s ink\n/* var(--ws-none) */\n' };
  assert.deepEqual(faults(files), []);
});
