// Birdle in the site's look, as far as files show it (src/app/daily, and the shell that draws the
// band above the puzzle as above the list). The browser tests hold what is drawn
// (e2e/look-birdle.spec.ts); this reads the stylesheets, the templates and the code as text:
//
//   - the colours of the tiles' states are variables of one marked block at the head of
//     src/app/daily/_daily.scss, each a token of the look (src/_tokens.scss), and the puzzle
//     writes no colour out but the stripes of a band and the three squares of a shared result,
//     in that block and nowhere else; every face, corner and shadow is a token as well, but for
//     the two faces the test names with why;
//   - the shell draws the band once, above the puzzle and the list alike, tells it which of the
//     two is on the page, and gives the puzzle the window's height by the unit that follows a
//     phone's bars, after the unit a browser without it knows;
//   - the puzzle's page has no link of its own, and the band's door "Cards" tells the count the
//     name of the way from the puzzle to the list;
//   - no page has the large name, the room over it or the painted flycatcher;
//   - the page that Birdle's address is served with changes its block for the band at the widths
//     at which the band changes its height.
//
// The second test plants a fault of each kind in a stylesheet in memory and fails on one that the
// reading does not find. Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DAILY = 'src/app/daily';
const SHARED = `${DAILY}/_daily.scss`;
/** The line of the shared stylesheet under which no colour is written out. */
const END_OF_COLOURS = '// ---- No colour is written out below this line, or in any other file of the puzzle ----';

const read = file => fs.readFileSync(path.join(root, file), 'utf8');
/** A stylesheet without its comments. */
const uncomment = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');

/** The files of the puzzle that a visitor's browser is handed: its stylesheets, its templates and its code, without the specs. */
function puzzleFiles() {
  return fs.readdirSync(path.join(root, DAILY)).filter(name => /\.(scss|html|ts)$/.test(name) && !/\.spec\.ts$/.test(name)).sort()
    .map(name => `${DAILY}/${name}`);
}

/** The words that are a colour by name. A stylesheet of the puzzle writes none. */
const NAMED = ['white', 'black', 'red', 'green', 'blue', 'gray', 'grey', 'yellow', 'orange', 'purple', 'pink', 'brown', 'silver', 'gold', 'navy',
  'teal', 'maroon', 'olive', 'lime', 'aqua', 'fuchsia', 'crimson', 'beige', 'ivory', 'tan', 'khaki', 'coral', 'salmon', 'indigo', 'violet'];
/** A property whose value can be a colour. */
const TAKES_A_COLOUR = /^(color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|box-shadow|text-shadow|fill|stroke|caret-color|text-decoration(-color)?|accent-color|column-rule(-color)?)$/;

/**
 * The colours a stylesheet writes out, each with the line it stands in: a hex colour, a colour
 * function, and in a property that takes a colour a colour by name. `var(--ws-…)`, a variable of
 * the shared stylesheet, `transparent`, `currentColor`, `inherit`, `initial` and `none` are no
 * colour written out.
 */
function coloursWritten(text) {
  const found = [];
  uncomment(text).split('\n').forEach((line, at) => {
    const where = `line ${at + 1}: ${line.trim()}`;
    // The address of a picture can hold the name of a colour, which is no colour: assets/powers/brown.webp.
    const plain = line.replace(/url\([^)]*\)/g, 'url()');
    if (/#[0-9a-fA-F]{3,8}\b/.test(plain)) found.push(where);
    else if (/\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(/.test(plain)) found.push(where);
    else {
      const declared = /^\s*([a-z-]+)\s*:\s*([^;{]+);?\s*$/.exec(plain);
      if (declared && TAKES_A_COLOUR.test(declared[1]) && new RegExp(`(^|[\\s,(])(${NAMED.join('|')})($|[\\s,)])`).test(declared[2])) found.push(where);
    }
  });
  return found;
}

/** The shared stylesheet in two parts: the block of the tiles' colours, and everything under it. */
function sharedParts(text) {
  const at = text.indexOf(END_OF_COLOURS);
  assert.ok(at > 0, `${SHARED} has the line that ends its block of colours`);
  assert.equal(text.indexOf(END_OF_COLOURS, at + 1), -1, 'that line stands once');
  return { block: text.slice(0, at), rest: text.slice(at + END_OF_COLOURS.length) };
}

/**
 * What the puzzle's stylesheets write that is no token of the look and no colour of a tile's
 * state, as sentences: a colour written out, a face that is named, a corner that is a number and
 * a shadow in a colour of its own.
 */
function faults(sheets) {
  const found = [];
  for (const [file, text] of Object.entries(sheets)) {
    const code = file === SHARED ? sharedParts(text).rest : text;
    for (const colour of coloursWritten(code)) found.push(`${file}: a colour is written out, ${colour}`);
    uncomment(code).split('\n').forEach(line => {
      const declared = /^\s*([a-z-]+)\s*:\s*([^;{]+);?\s*$/.exec(line);
      if (!declared) return;
      const [, property, value] = declared;
      const where = `${file}: ${line.trim()}`;
      if ((property === 'font' || property === 'font-family') && !/var\(--ws-f-(text|head)\)/.test(value) && value.trim() !== 'inherit'
        && !OWN_FACES.some(([sheet, face]) => sheet === file && value.includes(face)))
        found.push(`a face that is no token of the look, ${where}`);
      if (/^border(-[a-z]+)*-radius$/.test(property) && !/^(var\(--ws-r-(card|panel|pill)\)|0|50%|inherit)(\s+(var\(--ws-r-(card|panel|pill)\)|0))*$/.test(value.trim()))
        found.push(`a corner that is no token of the look, ${where}`);
      if (/^(box|text)-shadow$/.test(property) && value.trim() !== 'none' && !/var\(--ws-/.test(value))
        found.push(`a shadow that is no token of the look, ${where}`);
    });
  }
  return found;
}

/** The two faces of the puzzle's stylesheets that are no token, each with the stylesheet it stands in and why. */
const OWN_FACES = [
  // The box of the day's bird's card gives the card what a tile of the list gives its card: the
  // face and the size of text a card takes from around it, which are Material's and not the look's.
  [`${DAILY}/daily-reveal.component.scss`, 'Roboto, \'Helvetica Neue\', var(--script-face, sans-serif), sans-serif'],
  // The text of a result, shown to be copied by hand: its squares stand in columns in a face of
  // one width, which is the device's.
  [`${DAILY}/daily-reveal.component.scss`, 'monospace'],
];

const sheets = () => Object.fromEntries(puzzleFiles().filter(file => file.endsWith('.scss')).map(file => [file, read(file)]));

test('the puzzle writes no colour out but a band\'s stripes and the squares of a shared result, in one block, and takes every other colour, its faces, corners and shadows from the look', () => {
  const all = sheets();
  assert.ok(Object.keys(all).length >= 8, `the puzzle's stylesheets were found (${Object.keys(all).length})`);
  assert.deepEqual(faults(all), []);

  // The block: variables of the tiles' states and of the squares of a shared result, each a
  // colour, and nothing else. A state is what a tile says: the same, close or in part, no match.
  // Its band, its face, its edge and what is written on its band are tokens of the look. What is
  // written out is what the look has no colour for: the stripes of a band, which are a tenth of
  // black, and the three squares of a shared result, which are a device's own colours.
  const { block, rest } = sharedParts(all[SHARED]);
  const declared = [...uncomment(block).matchAll(/^\s*(\$[a-z-]+)\s*:\s*([^;]+);/gm)].map(found => [found[1], found[2].trim()]);
  assert.ok(declared.length >= 9, `the block declares the tiles' colours (${declared.length})`);
  const tokens = new Set([...read('src/_tokens.scss').matchAll(/^\s*(--ws-[a-z0-9-]+)\s*:/gm)].map(found => found[1]));
  for (const [name, value] of declared) {
    assert.match(name, /^\$(hit|near|miss|on-(hit|near|miss)|band-stripe|square-(hit|near|miss))(-(face|edge))?$/, `${name} is a colour of a tile's state`);
    if (name === '$band-stripe') assert.match(value, /^rgba\(0, 0, 0, 0?\.\d+\)$/, `${name} is a share of black`);
    else if (name.startsWith('$square-')) assert.match(value, /^#[0-9a-f]{6}$/, `${name} is a colour`);
    else {
      const token = /^var\((--ws-[a-z0-9-]+)\)$/.exec(value);
      assert.ok(token, `${name} is a token of the look, and no colour written out: ${value}`);
      assert.ok(tokens.has(token[1]), `${token[1]} is a token the look's list declares`);
    }
  }
  assert.deepEqual(declared.filter(([, value]) => !value.startsWith('var(')).map(([name]) => name),
    ['$band-stripe', '$square-hit', '$square-near', '$square-miss'], 'the colours the block writes out');
  assert.equal(uncomment(block).replace(/^\s*\$[a-z-]+\s*:\s*[^;]+;\s*$/gm, '').trim(), '', 'the block holds its variables and nothing else');
  assert.equal(new Set(declared.map(([name]) => name)).size, declared.length, 'each variable is declared once');
  // Under the block nothing declares a variable of that kind again, and every one of the block is used by a stylesheet of the puzzle.
  for (const [name] of declared) {
    assert.doesNotMatch(uncomment(rest), new RegExp(`^\\s*\\${name}\\s*:`, 'm'), `${name} is declared in the block alone`);
    const used = Object.entries(all).some(([file, text]) =>
      new RegExp(`(daily\\.)?\\${name}\\b(?!-)`).test(file === SHARED ? uncomment(rest) : uncomment(text)));
    assert.ok(used, `${name} is used by a stylesheet of the puzzle`);
  }

  // A template and the code of the puzzle set no colour either: no style is written in them.
  for (const file of puzzleFiles().filter(file => !file.endsWith('.scss'))) {
    const text = file.endsWith('.html') ? read(file).replace(/<!--[\s\S]*?-->/g, '') : read(file);
    assert.doesNotMatch(text, /\sstyle="|\[style\.(color|background|border|outline|fill|stroke)|\[ngStyle\]|styles:\s*\[/, `${file} writes no style`);
    assert.doesNotMatch(text, /rgba?\(\s*\d|#[0-9a-fA-F]{6}\b/, `${file} writes no colour`);
  }
});

test('the reading finds a colour, a face, a corner and a shadow that are planted in a stylesheet of the puzzle', () => {
  const all = sheets();
  const file = `${DAILY}/daily-page.component.scss`;
  const planted = {
    'a hex colour': '.head { color: #2b2b2b; }'.replace('{ ', '{\n    ').replace(' }', '\n}'),
    'a short hex colour': '.head {\n    background: #fff;\n}',
    'a colour function': '.head {\n    border: 1px solid rgba(0, 0, 0, 0.2);\n}',
    'a colour by name': '.head {\n    color: white;\n}',
    'a colour by name in a border': '.head {\n    border-bottom: 2px solid black;\n}',
    'a gradient of two colours': '.head {\n    background-image: linear-gradient(#ffffff, #eeeeee);\n}',
    'a named face': '.head {\n    font-family: Georgia, serif;\n}',
    'a named face in the short form': '.head {\n    font: 400 16px/1.4 Jost, sans-serif;\n}',
    'a corner in pixels': '.head {\n    border-radius: 6px;\n}',
    'a shadow in a colour of its own': '.head {\n    box-shadow: 0 2px 4px #00000033;\n}',
  };
  const missed = [];
  for (const [what, rule] of Object.entries(planted)) {
    if (!faults({ ...all, [file]: `${all[file]}\n${rule}\n` }).length) missed.push(what);
  }
  assert.deepEqual(missed, [], 'planted faults that were not found');
  // A colour of a tile under the block's last line is a colour written out, and so is one in another stylesheet's variable.
  assert.ok(faults({ ...all, [SHARED]: `${all[SHARED]}\n$late: #123456;\n` }).length, 'a colour declared under the block');
  assert.ok(faults({ ...all, [file]: `$own: #123456;\n${all[file]}` }).length, 'a colour declared in another stylesheet');
  // What is no colour written out: a token, a variable of the block, a picture whose address holds a colour's name, and the keywords.
  const fine = '.head {\n    color: var(--ws-ink);\n    background: daily.$hit-face;\n    background-image: url(\'../../assets/powers/brown.webp\');\n'
    + '    border-color: transparent;\n    outline-color: currentColor;\n    border-radius: var(--ws-r-panel);\n    box-shadow: var(--ws-shadow-drop);\n}';
  assert.deepEqual(faults({ [file]: fine }), [], 'what is no fault');
  // A comment that names a colour is no colour.
  assert.deepEqual(faults({ [file]: '// It was #2b2b2b on white.\n.head {\n    color: var(--ws-ink); // not black\n}' }), []);
});

test('the shell draws the band once, above the puzzle and the list alike, and the puzzle fills the window by the unit that follows a phone\'s bars', () => {
  const shell = read('src/app/app.component.html').replace(/<!--[\s\S]*?-->/g, '');
  assert.equal(shell.match(/<app-site-band\b/g)?.length, 1, 'one band in the shell\'s template');
  assert.match(shell, /<app-site-band \[puzzle\]="onDaily\(\)">/, 'the band is told whether the puzzle is on the page');
  assert.match(shell, /<app-daily-link \[current\]="onDaily\(\)">/, 'Birdle\'s door is told whether it is the page');
  // The band stands under no condition: before the first `@if` that asks which page it is.
  const band = shell.indexOf('<app-site-band');
  const first = shell.search(/@if \(!?onDaily\(\)\)/);
  assert.ok(band >= 0 && first > band, 'the band stands before the first condition on the page');
  assert.doesNotMatch(shell.slice(0, band), /@if|@else|@switch/, 'no condition stands before the band');
  // The search form, with the list in it, is drawn where the puzzle is not.
  assert.match(shell, /@if \(!onDaily\(\)\) \{\s*<app-search\b/, 'the search form is the list\'s page\'s');
  // No other template of the app draws a band.
  const others = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith('.html') && file !== 'src/app/app.component.html' && /<app-site-band\b/.test(read(file))) others.push(file);
    }
  };
  walk('src/app');
  assert.deepEqual(others, [], 'templates beside the shell\'s that draw a band');

  // The height: the window's, in the unit that follows a phone's bars as they come and go, written
  // after the older unit, which a browser that does not know the newer one keeps.
  const sheet = uncomment(read('src/app/app.component.scss'));
  const rule = /\.first-screen\.of-puzzle\s*\{([^}]*)\}/.exec(sheet);
  assert.ok(rule, 'the shell\'s stylesheet has the rule of the puzzle\'s first screen');
  const heights = [...rule[1].matchAll(/min-height:\s*([^;]+);/g)].map(found => found[1].trim());
  assert.deepEqual(heights, ['100vh', '100dvh'], 'the least height of the band and the puzzle together');
  assert.match(rule[1], /flex:\s*none/, 'the first screen is not squeezed by the footer under it');
  // On the list's page the box around the band takes no part in the layout: the band is laid out as it was.
  assert.match(sheet, /\.first-screen\s*\{\s*display:\s*contents;\s*\}/, 'on the list\'s page the box around the band is no box');
});

test('the puzzle\'s page has no link of its own, and the band\'s door "Cards" tells the count which page it was pressed on', () => {
  const page = read(`${DAILY}/daily-page.component.html`).replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(page, /<a\b|routerLink|href=/, 'the puzzle\'s template has no link');
  assert.doesNotMatch(read(`${DAILY}/daily-page.component.ts`), /RouterLink/, 'the puzzle\'s page does not ask for the router\'s link');
  assert.doesNotMatch(read(`${DAILY}/daily-words.ts`), /allCards|'All cards'/, 'the words of the link that went');
  assert.equal(page.match(/<h1\b/g)?.length, 1, 'one heading of the first rank');
  assert.equal(page.match(/<main\b/g)?.length, 1, 'one main');

  // The door is one element on both pages, so it hands no name over in the template: the band's code says which.
  const band = read('src/app/band/band.component.html').replace(/<!--[\s\S]*?-->/g, '');
  const door = /<a class="door"[^>]*>/.exec(band);
  assert.ok(door, 'the band\'s template has the door "Cards"');
  assert.doesNotMatch(door[0], /appCount/, 'the door hands no name over in the template');
  assert.match(door[0], /\(click\)="toCards\(\)"/, 'a press is the band\'s code\'s');
  assert.match(door[0], /\[attr\.aria-current\]="onCards\(\) \? 'page' : null"/, 'the door says whether it is the page');
  const code = read('src/app/band/band.component.ts');
  assert.match(code, /\.used\(onPuzzle \? 'birdle-to-list' : 'cards-link'\)/, 'the name of the way from the puzzle on the puzzle, and the door\'s own on the list');
  // Birdle's door says its one name wherever it is pressed.
  const link = read(`${DAILY}/daily-link.component.html`);
  assert.match(link, /appCount="birdle-link"/);
  assert.match(link, /\[attr\.aria-current\]="current\(\) \? 'page' : null"/, 'Birdle\'s door says whether it is the page');
});

test('no page has the large name, the room over it or the painted flycatcher', () => {
  assert.doesNotMatch(read('src/index.html'), /wingsearch-title|WINGSEARCH/, 'the shell\'s page has no large name');
  const global = uncomment(read('src/styles.scss'));
  assert.doesNotMatch(global, /wingsearch-title|where-no-puzzle|flycatcher\.webp/, 'the global stylesheet has no rule of the large name or the painting');
  // The box around the app paints nothing and keeps no room: its rules are its height and, from 850px, its column.
  const rules = [...global.matchAll(/\.flycatcher\s*\{([^}]*)\}/g)].map(found => found[1].replace(/\s+/g, ' ').trim());
  assert.deepEqual(rules, ['height: 100%;', 'display: flex; flex-direction: column;'].filter(rule => rules.includes(rule)), 'the rules of the box around the app');
  assert.ok(rules.includes('display: flex; flex-direction: column;'), 'from 850px the box around the app is a column, as the list was measured in');
  // Nothing under src draws the painting, and the service worker fetches it for nobody.
  const drawn = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (/\.(scss|css|html|ts)$/.test(entry.name) && /flycatcher\.webp/.test(read(file))) drawn.push(file);
    }
  };
  walk('src');
  assert.deepEqual(drawn, [], 'files under src that name the painting');
  assert.doesNotMatch(read('ngsw-config.json'), /flycatcher/, 'the service worker\'s lists');
});

test('the page that Birdle\'s address is served with changes its block for the band where the band changes its height', async () => {
  const { DAILY_PAGE_STYLE } = await import('../tools/card-pages/card-pages.mjs');
  // The block is the band's colour by the look's token, and its rules are the page's own, written into its head.
  assert.match(DAILY_PAGE_STYLE, /^<style>\.band-room\{height:\d+px;background:var\(--ws-band\)\}/);
  assert.doesNotMatch(DAILY_PAGE_STYLE, /#[0-9a-fA-F]{3,8}\b|rgba?\(/, 'no colour is written out');
  const steps = [...new Set([...DAILY_PAGE_STYLE.matchAll(/min-width:(\d+)px/g)].map(found => Number(found[1])))];
  assert.ok(steps.length >= 2, `the block has a height for each step of the band (${steps.join(', ')})`);
  // Each of its steps is a width at which the band's or the puzzle's own stylesheet takes a step.
  const band = uncomment(read('src/app/band/band.component.scss'));
  const puzzle = uncomment(read(`${DAILY}/daily-page.component.scss`));
  for (const step of steps)
    assert.ok(new RegExp(`min-width:\\s*${step}px`).test(band) || new RegExp(`min-width:\\s*${step}px`).test(puzzle),
      `${step}px is a step of the band's stylesheet or of the puzzle's`);
});
