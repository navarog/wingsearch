// The bar of an element that scrolls by itself, for a visitor with a mouse (December 2026).
//
// Where an element of the site scrolls by itself, the site draws the bar in its own look for a
// visitor with a mouse, in the room the browser's own bar takes. The look is written once, as the
// mixin of src/_scrollbar.scss, and the stylesheet of each such element takes it in. This reads
// the stylesheets as they are written and holds them to what a browser test cannot see, or can
// see only in the one browser it runs in:
//
//   - every rule of the mixin stands inside one media rule, for a pointer that is a mouse and
//     outside forced colours, and begins at the root's class;
//   - both ways of writing a bar stand: the `::-webkit-scrollbar` parts for a browser that knows
//     them, and `scrollbar-color` for one that does not, which no browser of the tests is;
//   - the second way sets no `scrollbar-width`, so an element's bar is there of the kind it has
//     without the mixin, and an element is handed the kind its own stylesheet gives it;
//   - no colour is typed: the mixin's colours are the three `--ws-scroll-` tokens, and the
//     tokens' lines are what they were decided to be;
//   - the elements that take the mixin are the ones this file lists, each by its own rule, and
//     nothing else in src writes a bar: the rail of the chosen filters keeps none, and the
//     window's bar and the bar of a card's page are the browser's own;
//   - the class and the two numbers that the app writes on the root element (src/app/bar-room.ts)
//     are the ones the stylesheets read, and the app starts the part that writes them.
//
// The last test plants each of those faults in a copy of what was read and fails on one that is
// not found. Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIXIN = 'src/_scrollbar.scss';
const TOKENS = 'src/_tokens.scss';
const SHEET = 'src/styles.scss';
const APP = 'src/app/bar-room.ts';
const MODULE = 'src/app/app.module.ts';
const RAIL = 'src/app/search/filter-chips/filter-chips.component.scss';
const FILTERS = 'src/app/search/filters-frame.scss';
const CARD_PAGE = 'src/app/bird-card/card-page-frame.scss';

/** The media rule every rule of the bar stands in: a pointer that is a mouse, and no forced colours. */
const FOR_A_MOUSE = '@media (hover: hover) and (pointer: fine) and (forced-colors: none)';
/** The two ways of writing a bar, by whether the browser knows the parts. */
const PARTS = '@supports selector(::-webkit-scrollbar)';
const NO_PARTS = '@supports not selector(::-webkit-scrollbar)';
/** The tokens' three lines, as they were decided. */
const TOKEN_LINES = { '--ws-scroll-thumb': 'var(--ws-edge)', '--ws-scroll-thumb-on': 'var(--ws-ink)', '--ws-scroll-track': 'transparent' };
/** How a stylesheet of a component reaches the root's class, and how the site's own does. */
const BY_HOST = ':host-context(.site-bars)';
const BY_NAME = 'html.site-bars';
/** Where the filters scroll by themselves, and have a bar of the kind `thin`: beside the list. */
const BESIDE_THE_LIST = '@media (min-width: 1080px)';

/**
 * The elements that take the mixin: the stylesheet, the selector of the rule that takes it, the
 * kind of the element's own bar (its `scrollbar-width`), and how the rule reaches the root.
 */
const ELEMENTS = [
  { what: 'the filters beside the list', file: 'src/app/search/search.component.scss', rule: '.filters', kind: 'thin', page: BY_HOST, within: BESIDE_THE_LIST },
  { what: 'the list of languages', file: 'src/app/language-picker/language-picker.component.scss', rule: '.scroll', kind: 'auto', page: BY_HOST },
  { what: 'Birdle\'s list of birds', file: 'src/app/daily/daily-guess.scss', rule: '.options', kind: 'auto', page: BY_HOST },
  { what: 'Birdle\'s sheet "How to play"', file: 'src/app/daily/daily-help.component.scss', rule: '.inside', kind: 'auto', page: BY_HOST },
  { what: 'Birdle\'s sheet of the results', file: 'src/app/daily/daily-stats.component.scss', rule: 'dialog', kind: 'auto', page: BY_HOST },
  { what: 'the box of the note on a card\'s texts', file: 'src/app/translation-note/translation-note.component.scss', rule: '.box', kind: 'auto', page: BY_HOST },
  { what: 'the row of bonus cards on a card\'s page', file: 'src/app/bonus-card/bonus-strip/bonus-strip.component.scss', rule: '.strip', kind: 'auto', page: BY_HOST, within: '@media (max-width: 760px)' },
  // The rules question page is off (src/app/store/rules-page.ts), so no browser test opens its results.
  { what: 'the results of the rules question page', file: 'src/app/ruling-finder/ruling-finder.component.scss', rule: '.finder-body', kind: 'auto', page: BY_HOST },
  // Material draws its lists and its dialogs outside every component, so the site's own stylesheet has their rules.
  { what: 'a list of Material\'s autocomplete (the bonus cards field)', file: SHEET, rule: '.mat-mdc-autocomplete-panel', kind: 'auto', page: BY_NAME },
  { what: 'a list of Material\'s select ("Bird display")', file: SHEET, rule: '.mat-mdc-select-panel', kind: 'auto', page: BY_NAME },
  { what: 'what a dialog of Material\'s holds, but a card\'s page', file: SHEET, rule: '.mat-mdc-dialog-content:not(.card-page)', kind: 'auto', page: BY_NAME },
  { what: 'a dialog of Material\'s itself, but a card\'s page', file: SHEET, rule: '.cdk-overlay-pane:not(.card-page-panel) .mat-mdc-dialog-surface', kind: 'auto', page: BY_NAME },
  { what: 'a box of the part about the bird', file: SHEET, rule: 'app-bird-side .pop', kind: 'auto', page: BY_NAME },
  { what: 'Birdle\'s result as a text to copy', file: SHEET, rule: 'app-daily-reveal .share-text', kind: 'auto', page: BY_NAME },
];

/** Every stylesheet under src, and the files of code this test reads, by their path from the repository's top. */
function sources() {
  const found = {};
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (/\.(scss|css)$/.test(entry.name) || [APP, MODULE].includes(file)) found[file] = fs.readFileSync(path.join(root, file), 'utf8');
    }
  };
  walk('src');
  return found;
}

/** A stylesheet's text without its comments. */
const uncomment = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
const plain = text => text.replace(/\s+/g, ' ').trim();

/**
 * A stylesheet as a tree: a declaration is `{ says }`, and a rule `{ head, holds }` with what stands
 * between its braces. `#{…}` is part of the text it stands in.
 */
function tree(text) {
  const code = uncomment(text);
  let at = 0;
  const block = () => {
    const items = [];
    let words = '';
    const said = () => {
      if (plain(words)) items.push({ says: plain(words) });
      words = '';
    };
    while (at < code.length) {
      const sign = code[at];
      if (sign === '#' && code[at + 1] === '{') {
        const end = code.indexOf('}', at);
        words += code.slice(at, end + 1);
        at = end + 1;
      } else if (sign === '{') {
        at++;
        const head = plain(words);
        words = '';
        items.push({ head, holds: block() });
      } else if (sign === '}') {
        at++;
        said();
        return items;
      } else if (sign === ';') {
        at++;
        said();
      } else {
        words += sign;
        at++;
      }
    }
    said();
    return items;
  };
  return block();
}

/** Every declaration of a tree, each with the heads of the rules it stands in, the outermost first. */
function declarations(items, within = []) {
  return items.flatMap(item => item.head === undefined ? [{ says: item.says, within }] : declarations(item.holds, [...within, item.head]));
}
const rules = items => items.filter(item => item.head !== undefined);
const said = items => items.filter(item => item.head === undefined).map(item => item.says);

/** What an `@include` of the mixin hands it: the kind, how far the thumb keeps from the bar's ends, and how the root is reached. */
function handed(include, file) {
  const given = /^@include scrollbar\.bar(?:\((.*)\))?$/.exec(include);
  if (!given) return { fault: `${file}: \`${include}\` is no plain use of the mixin` };
  const out = { kind: 'auto', page: BY_HOST };
  const order = ['kind', 'ends'];
  for (const [index, part] of (given[1] ? given[1].split(',').map(plain) : []).entries()) {
    const named = /^\$(kind|ends|page):\s*(.+)$/.exec(part);
    const [name, value] = named ? [named[1], named[2]] : [order[index], part];
    if (!name) return { fault: `${file}: \`${include}\` hands the mixin more than it takes` };
    out[name] = value.replace(/^'(.*)'$/, '$1');
  }
  return out;
}

/** What is wrong, as sentences; none when all is as it should be. */
function faults(files) {
  const found = [];
  for (const file of [MIXIN, TOKENS, SHEET, APP, MODULE, RAIL, FILTERS, CARD_PAGE]) if (!(file in files)) return [`${file} is not there`];
  const sheets = Object.keys(files).filter(file => /\.(scss|css)$/.test(file));

  // ---- the mixin ----
  const partial = tree(files[MIXIN]);
  const mixins = rules(partial);
  const mixin = mixins.find(rule => rule.head.startsWith('@mixin bar('));
  if (!mixin || mixins.length !== 1) return [`${MIXIN} is to hold one mixin, \`bar\`, and no other rule`];
  if (!mixin.head.includes(`$page: '${BY_HOST}'`)) found.push(`${MIXIN}: the mixin reaches the root by \`${BY_HOST}\` unless it is told otherwise`);
  for (const line of said(partial)) if (!/^(\$|@use 'sass:)/.test(line)) found.push(`${MIXIN}: \`${line}\` stands outside the mixin`);
  for (const line of said(mixin.holds)) if (!line.startsWith('$')) found.push(`${MIXIN}: \`${line}\` stands outside the media rule for a pointer that is a mouse`);
  if (!said(mixin.holds).includes('$room: var(--bar-room-#{$kind})')) found.push(`${MIXIN}: the bar's room is the root's number of the element's kind, \`var(--bar-room-#{$kind})\``);
  const media = rules(mixin.holds);
  if (media.length !== 1 || media[0].head !== FOR_A_MOUSE)
    found.push(`${MIXIN}: every rule of the mixin stands inside one \`${FOR_A_MOUSE}\`, and the mixin holds: ${media.map(rule => `\`${rule.head}\``).join(', ') || 'no rule'}`);
  const ways = media.flatMap(rule => rule.head.startsWith('@media') ? rules(rule.holds) : [rule]);
  for (const rule of media) if (rule.head.startsWith('@media')) for (const line of said(rule.holds)) found.push(`${MIXIN}: \`${line}\` stands in neither way of writing a bar`);
  const way = head => ways.filter(rule => rule.head === head);
  for (const rule of ways) if (![PARTS, NO_PARTS].includes(rule.head)) found.push(`${MIXIN}: \`${rule.head}\` is neither way of writing a bar`);
  if (way(PARTS).length !== 1) found.push(`${MIXIN}: the way of a browser that knows the parts stands once, as \`${PARTS}\``);
  if (way(NO_PARTS).length !== 1) found.push(`${MIXIN}: the way of a browser that does not know the parts stands once, as \`${NO_PARTS}\``);
  for (const rule of ways) {
    const inside = rules(rule.holds);
    if (said(rule.holds).length || inside.length !== 1 || inside[0].head !== '#{$page} &')
      found.push(`${MIXIN}: \`${rule.head}\` holds one rule, which begins at the root's class (\`#{$page} &\`)`);
  }
  const first = way(PARTS).flatMap(rule => rules(rule.holds)).flatMap(rule => rule.holds);
  const second = way(NO_PARTS).flatMap(rule => rules(rule.holds)).flatMap(rule => rule.holds);
  if (way(PARTS).length === 1) {
    // A browser looks at the parts only while `scrollbar-width` is `auto`.
    if (said(first).join('; ') !== 'scrollbar-width: auto') found.push(`${MIXIN}: with the parts the element itself is given \`scrollbar-width: auto\` and nothing else`);
    for (const rule of rules(first)) if (!rule.head.split(',').every(head => plain(head).startsWith('&::-webkit-scrollbar'))) found.push(`${MIXIN}: \`${rule.head}\` is no part of a bar`);
    const part = head => rules(first).filter(rule => rule.head === head).flatMap(rule => said(rule.holds));
    if (plain(part('&::-webkit-scrollbar').join('; ')) !== 'width: $room; height: $room') found.push(`${MIXIN}: the bar is as wide and as high as the room of the browser's own (\`width: $room; height: $room\`)`);
    if (!part('&::-webkit-scrollbar-track').includes('background: var(--ws-scroll-track)')) found.push(`${MIXIN}: the track has the colour of --ws-scroll-track`);
    // Beside the grip of a text box, or a second bar, a browser paints a white corner unless it is told otherwise.
    if (part('&::-webkit-scrollbar-corner').join('; ') !== 'background: var(--ws-scroll-track)') found.push(`${MIXIN}: the corner beside a bar has the colour of --ws-scroll-track`);
    if (!part('&::-webkit-scrollbar-thumb').includes('background: var(--ws-scroll-thumb) padding-box')) found.push(`${MIXIN}: the thumb has the colour of --ws-scroll-thumb`);
    const on = rules(first).filter(rule => /:hover/.test(rule.head) && /:active/.test(rule.head)).flatMap(rule => said(rule.holds));
    if (on.join('; ') !== 'background-color: var(--ws-scroll-thumb-on)') found.push(`${MIXIN}: under the pointer and while it is dragged the thumb has the colour of --ws-scroll-thumb-on`);
  }
  if (way(NO_PARTS).length === 1) {
    // No `scrollbar-width` here: the element keeps the kind of bar it has without the mixin.
    if (rules(second).length || said(second).join('; ') !== 'scrollbar-color: var(--ws-scroll-thumb) var(--ws-scroll-track)')
      found.push(`${MIXIN}: without the parts the element is given \`scrollbar-color: var(--ws-scroll-thumb) var(--ws-scroll-track)\` and nothing else, ` +
        `so its \`scrollbar-width\` is its own; it is given: ${said(second).join('; ') || 'nothing'}`);
  }
  // No colour is typed.
  for (const { says } of declarations(mixin.holds)) {
    if (/#(?!\{)|\brgba?\(|\bhsla?\(/i.test(says)) found.push(`${MIXIN}: \`${says}\` types a colour`);
    const [property, value] = [says.slice(0, says.indexOf(':')), plain(says.slice(says.indexOf(':') + 1))];
    const colour = '(var\\(--ws-scroll-(thumb|thumb-on|track)\\))';
    if (/^(background|background-color|scrollbar-color|color|outline|box-shadow)$/.test(property) && !new RegExp(`^${colour}( ${colour})?( padding-box)?$`).test(value))
      found.push(`${MIXIN}: \`${says}\` names a colour that is none of the three tokens`);
    if (/^border(-color)?$/.test(property) && !new RegExp(`${colour}$`).test(value)) found.push(`${MIXIN}: \`${says}\` names a colour that is none of the three tokens`);
    for (const [, name] of says.matchAll(/var\((--ws-[a-z0-9-]+)/g)) if (!(name in TOKEN_LINES) && name !== '--ws-r-pill') found.push(`${MIXIN}: \`${says}\` reads ${name}, which is no token of the bar`);
  }

  // ---- the tokens ----
  const list = declarations(tree(files[TOKENS])).map(({ says }) => [says.slice(0, says.indexOf(':')), plain(says.slice(says.indexOf(':') + 1))]);
  for (const [name, value] of Object.entries(TOKEN_LINES)) {
    const lines = list.filter(([declared]) => declared === name);
    if (lines.length !== 1 || lines[0][1] !== value) found.push(`${TOKENS}: \`${name}: ${value}\` stands once, and the list has: ${lines.map(line => line.join(': ')).join('; ') || 'no such line'}`);
    const read = /^var\((--ws-[a-z0-9-]+)\)$/.exec(value);
    if (read && !list.some(([declared]) => declared === read[1])) found.push(`${TOKENS}: ${name} reads ${read[1]}, which the list does not declare`);
  }
  for (const [name] of list) if (name.startsWith('--ws-scroll-') && !(name in TOKEN_LINES)) found.push(`${TOKENS}: ${name} is no token of the bar that this test knows`);

  // ---- the elements ----
  const taken = [];
  for (const file of sheets) {
    if (file === MIXIN) continue;
    const sheet = tree(files[file]);
    const lines = declarations(sheet);
    const uses = lines.filter(({ says }) => /^@use\b.*\bscrollbar'/.test(says));
    const includes = lines.filter(({ says }) => /^@include\b.*\bbar\b/.test(says) && /scrollbar/.test(says));
    if (!includes.length) {
      if (uses.length) found.push(`${file} loads the mixin and takes it for no element`);
      continue;
    }
    // The stylesheet loads the mixin's own file, by the name the rules use.
    const loads = uses.map(({ says }) => /^@use '([^']+)'$/.exec(says)?.[1]).filter(Boolean);
    const loaded = loads.some(from => path.posix.join(path.posix.dirname(file), from) === 'src/scrollbar');
    if (!loaded) found.push(`${file} takes the mixin and does not load ${MIXIN} as \`scrollbar\``);
    for (const { says, within } of includes) {
      const given = handed(says, file);
      if (given.fault) {
        found.push(given.fault);
        continue;
      }
      const selectors = (within.filter(head => !head.startsWith('@')).at(-1) ?? '').split(',').map(plain).filter(Boolean);
      if (within.filter(head => !head.startsWith('@')).length !== 1) found.push(`${file}: \`${says}\` stands in a rule inside a rule (${within.join(' > ')}), which this test does not follow`);
      for (const rule of selectors) taken.push({ file, rule, kind: given.kind, page: given.page, within: within.filter(head => head.startsWith('@')) });
    }
  }
  const name = ({ file, rule }) => `${file} \`${rule}\``;
  for (const element of ELEMENTS) {
    const its = taken.filter(one => one.file === element.file && one.rule === element.rule);
    if (its.length !== 1) {
      found.push(`${element.what} takes the mixin once, in ${name(element)}, and takes it ${its.length} times`);
      continue;
    }
    if (its[0].kind !== element.kind) found.push(`${element.what} (${name(element)}) has a bar of the kind \`${element.kind}\` of its own, and the mixin is handed \`${its[0].kind}\``);
    if (its[0].page !== element.page) found.push(`${element.what} (${name(element)}) reaches the root by \`${element.page}\`, and the mixin is handed \`${its[0].page}\``);
    if ((its[0].within.join(' ') || undefined) !== element.within)
      found.push(`${element.what} (${name(element)}) takes the mixin ${element.within ? `inside \`${element.within}\`` : 'under no condition'}, and takes it inside: ${its[0].within.join(' ') || 'none'}`);
  }
  for (const one of taken) if (!ELEMENTS.some(element => element.file === one.file && element.rule === one.rule))
    found.push(`${name(one)} takes the mixin and is no element of this test's list`);
  // The site's own stylesheet reaches the root by its name, a component's by its host.
  for (const one of taken) if ((one.file === SHEET) !== (one.page === BY_NAME)) found.push(`${name(one)} reaches the root by \`${one.page}\``);

  // ---- nothing else writes a bar ----
  for (const file of sheets) {
    if (file === MIXIN) continue;
    const text = uncomment(files[file]);
    const lines = declarations(tree(files[file]));
    if (/::-webkit-scrollbar/.test(text) && file !== RAIL) found.push(`${file} writes parts of a bar itself (\`::-webkit-scrollbar\`): the mixin is the one place`);
    if (/\bscrollbar-color\s*:/.test(text)) found.push(`${file} sets \`scrollbar-color\` itself: the mixin is the one place`);
    if (/\bscrollbar-gutter\s*:/.test(text)) found.push(`${file} sets \`scrollbar-gutter\`, which gives a bar another room`);
    if (/--bar-room-(auto|thin)\s*:/.test(text)) found.push(`${file} sets a number of a bar's room: the app measures it (${APP})`);
    // An element's own kind of bar: the filters beside the list have a thin one, the rail has none, and that is all.
    const widths = lines.filter(({ says }) => /^scrollbar-width\s*:/.test(says)).map(({ says, within }) => `${plain(says.split(':')[1])} in ${within.join(' > ')}`);
    const own = { [FILTERS]: [`thin in ${BESIDE_THE_LIST} > .filters`], [RAIL]: ['none in :host(.rail)'] }[file] ?? [];
    if (widths.join('; ') !== own.join('; '))
      found.push(`${file}: \`scrollbar-width\` is set ${own.length ? `once, as ${own[0]}` : 'nowhere'}, and the file sets: ${widths.join('; ') || 'none'}. ` +
        'An element that is given another kind of bar is handed that kind where it takes the mixin, and this test is told');
  }
  // The rail of the chosen filters draws no bar, in either way of writing one.
  const rail = tree(files[RAIL]);
  const hidden = declarations(rail).filter(({ says, within }) => says === 'display: none' && within.at(-1) === '&::-webkit-scrollbar');
  if (hidden.length !== 1) found.push(`${RAIL}: the rail takes its bar away (\`&::-webkit-scrollbar { display: none }\`)`);
  // A card's page scrolls in the window's place, and its bar is the browser's own, as the window's is.
  if (/scrollbar/.test(uncomment(files[CARD_PAGE]))) found.push(`${CARD_PAGE} speaks of a bar: the bar of a card's page is the browser's own`);
  for (const one of taken) if (/(^|[\s,>])(html|body|:root)\b|\.card-page(?![\w-])(?!\))|\.card-page-panel(?!\))/.test(one.rule))
    found.push(`${name(one)} gives the site's bar to the window or to a card's page, whose bars are the browser's own`);

  // ---- the app writes what the stylesheets read ----
  const app = files[APP];
  const klass = /export const SITE_BARS = '([^']+)'/.exec(app)?.[1];
  if (!klass || `:host-context(.${klass})` !== BY_HOST || `html.${klass}` !== BY_NAME) found.push(`${APP} names the root's class \`${klass}\`, and the stylesheets read \`site-bars\``);
  if (!/`--bar-room-\$\{kind\}`/.test(app)) found.push(`${APP} writes the room of a bar as \`--bar-room-<kind>\`, which is what the mixin reads`);
  if (!/provideAppInitializer\(\(\) => inject\(BarRoom\)\.follow\(\)\)/.test(files[MODULE])) found.push(`${MODULE} starts the part that measures a bar's room (\`inject(BarRoom).follow()\`)`);
  return found;
}

const files = sources();

test('the mixin is one media rule for a pointer that is a mouse, with both ways of writing a bar, and types no colour', () => {
  const found = faults(files).filter(fault => fault.startsWith(MIXIN) || fault.startsWith(TOKENS));
  assert.deepEqual(found, []);
});

test('the elements that scroll by themselves take the mixin, each with its own kind of bar, and nothing else in src writes a bar', () => {
  assert.deepEqual(faults(files), []);
});

test('the list of this test is the list of the guide', () => {
  // CLAUDE.md names each stylesheet that takes the mixin, so that a reader finds where an element's bar is written.
  const guide = fs.readFileSync(path.join(root, 'CLAUDE.md'), 'utf8');
  for (const file of new Set([MIXIN, APP, ...ELEMENTS.map(element => element.file)])) assert.ok(guide.includes(`\`${file}\``), `CLAUDE.md names ${file}`);
});

test('a planted fault of each kind is found', () => {
  const change = (file, from, to) => {
    assert.ok(files[file].includes(from), `${file} has \`${from}\` to change`);
    return { ...files, [file]: files[file].replace(from, to) };
  };
  const add = (file, text) => ({ ...files, [file]: `${files[file]}\n${text}\n` });
  const planted = {
    'the media rule taken off the mixin': change(MIXIN, '    @media (hover: hover) and (pointer: fine) and (forced-colors: none) {', '    @media all {'),
    'the mixin for every pointer': change(MIXIN, '(hover: hover) and (pointer: fine) and ', ''),
    'the mixin with forced colours too': change(MIXIN, ' and (forced-colors: none)', ''),
    'a rule of the mixin beside the media rule': change(MIXIN, '    $thumb: map.get(', '    scrollbar-color: var(--ws-scroll-thumb) var(--ws-scroll-track);\n    $thumb: map.get('),
    'a colour typed for the thumb': change(MIXIN, 'background: var(--ws-scroll-thumb) padding-box', 'background: #62430f padding-box'),
    'a colour typed for the thumb under the pointer': change(MIXIN, 'background-color: var(--ws-scroll-thumb-on)', 'background-color: rgb(70, 44, 8)'),
    'a colour typed on the second way': change(MIXIN, 'scrollbar-color: var(--ws-scroll-thumb) var(--ws-scroll-track)', 'scrollbar-color: hsl(38, 73%, 22%) transparent'),
    'a colour of the page in a token\'s place': change(MIXIN, 'background: var(--ws-scroll-thumb) padding-box', 'background: var(--ws-accent) padding-box'),
    'a colour typed in a token': change(TOKENS, '--ws-scroll-thumb: var(--ws-edge)', '--ws-scroll-thumb: #62430f'),
    'a corner that is drawn': change(MIXIN, '&::-webkit-scrollbar-corner {', '&::-webkit-scrollbar-button {'),
    'a track that is drawn': change(TOKENS, '--ws-scroll-track: transparent', '--ws-scroll-track: var(--ws-sunken)'),
    'a fourth token of the bar': change(TOKENS, '--ws-scroll-track: transparent;', '--ws-scroll-track: transparent;\n    --ws-scroll-glow: var(--ws-ink);'),
    '`thin` given on the second way': change(MIXIN, 'scrollbar-color: var(--ws-scroll-thumb) var(--ws-scroll-track);', 'scrollbar-color: var(--ws-scroll-thumb) var(--ws-scroll-track);\n                scrollbar-width: thin;'),
    'the second way taken out': change(MIXIN, '@supports not selector(::-webkit-scrollbar)', '@supports selector(::-webkit-scrollbar)'),
    'the first way without `scrollbar-width: auto`': change(MIXIN, '                scrollbar-width: auto;\n', ''),
    'a bar wider than the browser\'s own': change(MIXIN, 'width: $room;', 'width: calc($room + 2px);'),
    'the mixin taken off the list of languages': change('src/app/language-picker/language-picker.component.scss', '@include scrollbar.bar;', ''),
    '`thin` handed for the list of languages, whose bar is of the kind `auto`': change('src/app/language-picker/language-picker.component.scss', '@include scrollbar.bar;', '@include scrollbar.bar(thin);'),
    '`auto` handed for the filters, whose bar is of the kind `thin`': change('src/app/search/search.component.scss', '@include scrollbar.bar(thin, 10px);', '@include scrollbar.bar($ends: 10px);'),
    'the filters\' bar at every width': change('src/app/search/search.component.scss', '@media (min-width: 1080px) {\n    .filters {\n        @include scrollbar.bar(thin, 10px);', '@media (min-width: 1px) {\n    .filters {\n        @include scrollbar.bar(thin, 10px);'),
    'the mixin on the rail of the chosen filters': add(RAIL, '@use \'../../../scrollbar\';\n:host(.rail) {\n    @include scrollbar.bar;\n}'),
    'the rail\'s `none` taken off': change(RAIL, '    scrollbar-width: none;\n', ''),
    'the rail\'s bar no longer taken away': change(RAIL, '&::-webkit-scrollbar {', '&::-webkit-scrollbar-button {'),
    'the mixin on a card\'s page': change(SHEET, '.mat-mdc-dialog-content:not(.card-page),', '.mat-mdc-dialog-content,'),
    'the mixin on the window': change(SHEET, 'app-bird-side .pop {', 'app-bird-side .pop,\nhtml {'),
    'a stylesheet that writes parts of a bar itself': add('src/app/daily/daily-guess.scss', '.options::-webkit-scrollbar-thumb {\n    background: var(--ws-ink);\n}'),
    'a stylesheet that sets `scrollbar-color` itself': add('src/app/daily/daily-help.component.scss', '.inside {\n    scrollbar-color: var(--ws-ink) transparent;\n}'),
    'a stylesheet that gives an element another kind of bar': add('src/app/daily/daily-help.component.scss', '.inside {\n    scrollbar-width: thin;\n}'),
    'a stylesheet that keeps a bar\'s room free': add('src/app/daily/daily-help.component.scss', '.inside {\n    scrollbar-gutter: stable;\n}'),
    'a stylesheet that types the room of a bar': add(SHEET, 'html {\n    --bar-room-auto: 15px;\n}'),
    'a stylesheet that loads the mixin under another name': change('src/app/daily/daily-guess.scss', '@use \'../../scrollbar\';', '@use \'../../scrollbar\' as bars;'),
    'the root\'s class under another name': change(APP, 'SITE_BARS = \'site-bars\'', 'SITE_BARS = \'own-bars\''),
    'the app that measures no room': change(MODULE, 'provideAppInitializer(() => inject(BarRoom).follow()),', ''),
  };
  const before = faults(files);
  const missed = Object.entries(planted).filter(([, changed]) => faults(changed).length <= before.length).map(([what]) => what);
  assert.deepEqual(missed, [], 'each planted fault is named');
});
