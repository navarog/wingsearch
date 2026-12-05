// Every text of the interface goes through the lookup (src/app/translate.pipe.ts), and every text
// that does is a row of the `Other` sheet of every language's workbook. Without the first a text
// is English for everyone and no translator is ever shown it; without the second the lookup has
// nothing to answer with.
//
// A template says a text with `appWords="…"`, `appAlt="…"`, `appLabel="…"`, `appTip="…"` or
// `appSentence="…"` (src/app/words.directive.ts), or hands it to its component's `words('…')`
// where it needs a plain string. Code marks a text it keeps in a table with `phrase('…')`, or the
// whole table with `satisfies Phrases` (src/app/phrase.ts). The daily puzzle's templates say the
// texts of such a table with their component's `w(…)` inside `{{ }}`, and the element then says
// whether the text is English: `[appEnglish]="w.english(…)"`, with the same text. This test reads
// the templates and the code of src/app and fails on a text written any other way:
//
//   in a template   text between tags; a text in `alt`, `aria-label`, `title`, `placeholder`,
//                   `label` or `matTooltip`; a quoted text inside `{{ }}` or inside a binding of
//                   one of those; a quoted text in `[fill]` (a name: it has to be in NAMES);
//                   a word in `before` or `after`; `| translate`; `words()` inside `{{ }}`
//                   (appWords marks English, it cannot); `w()` inside `{{ }}` in an element
//                   that does not say `[appEnglish]="w.english(…)"` of the same text
//   in code         a string that reads like a phrase (two words with a space between), and a
//                   string given to a property called label, title, text, display, ...; in a
//                   table that `satisfies Phrases`, a value that is not a plain string
//
// What is allowed to stay outside is listed by name below, with the reason. An entry that no
// longer matches anything fails too, so the lists do not outlive what they were for.
//
// The rule for code is a heuristic. It does not see a text of one word outside such a property,
// a text put together from pieces, or which table a binding like `[appWords]="pack.display"`
// reads, or which text a string that the code has put together holds (the page then marks it
// itself); the tables it reads today are marked with `phrase()` or `satisfies Phrases`.
//
// Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const walk = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]);

// ---- what may stay outside the lookup ----

// Names: of people, of fonts, of sites and of the game. They are the same in every language.
const NAMES = [
  'Navarog', 'TawnyFrogmouth', 'nightpool', 'matej.cief@gmail.com',
  'Cardenio Modern', 'Nils Cordes', 'Jost*', 'Owen Earl', 'Open Sans', 'Steve Matteson', 'Pangolin', 'Kevin Burke',
  'Amatic SC', 'Vernon Adams', 'Ben Nathan', 'Thomas Jockin', 'Yellowtail', 'Astigmatic',
  // The daily puzzle's name and the site's: a name is the same in every language and is in no sheet.
  'Birdle', 'Wingsearch',
];

// Texts in the code that are not said to a visitor in the site's language, each with its reason.
const NOT_WORDS = {
  'Wingsearch - Wingspan cards search': 'the tab\'s title, which is English in every language (HOME_TITLE, the title of index.html)',
  'Scroll cards': 'the name of an event sent to analytics, never shown',
  '(pointer: coarse)': 'a media query',
  '(pointer: fine)': 'a media query',
  'at once': 'a state of the species links, never shown',
  'Stonemaier Games': 'the name of a site',
  'eBird': 'the name of a site',
  'All About Birds': 'the name of a site',
  'Wikipedia': 'the name of a site',
  'Can the Bronzed Cowbird hold any eggs?': 'an example question to the rulings, which are English: it is asked as it is written',
  'Does a bird with a star nest count for a goal that asks for a bowl nest?': 'an example question to the English rulings, as above',
  'Can I look through the discard pile?': 'an example question to the English rulings, as above',
};

// The names of the fields of the card data (`'Common name'`, `'Power text'`): the code names a
// field in quotes wherever it reads one, and a field's name is never shown.
const FIELDS = new Set(['master', 'hummingbirds', 'bonus'].flatMap(name =>
  JSON.parse(fs.readFileSync(path.join(root, `src/assets/data/${name}.json`), 'utf8')).flatMap(card => Object.keys(card))));

// ---- reading ----

const VISIBLE = new Set(['label', 'title', 'placeholder', 'aria-label', 'alt', 'matTooltip', 'aria-description',
  'aria-roledescription', 'aria-valuetext', 'summary', 'caption']);
const SAID = /^app(Words|Alt|Label|Tip|Sentence)$/;
const LABEL_PROPS = new Set(['label', 'title', 'placeholder', 'tooltip', 'text', 'description', 'heading', 'display',
  'ariaLabel', 'aria-label', 'alt', 'caption', 'message', 'hint', 'note', 'legend']);
const PHRASE = /\p{L}{2,}[,.:;!?]? \p{L}{2,}/u;
const hasLetter = text => /\p{L}/u.test(text);
const clean = text => text.replace(/\s+/g, ' ').trim();

// A string that is code and not text: a class list, a selector, an address, a CSS value.
function codeLike(text) {
  if (/^[a-z0-9_-]+( [a-z0-9_:\-[\]/.%()!#]+)*$/.test(text) && !/[.!?]$/.test(text) && /[-_:\d/]/.test(text)) return true;
  if (/^(\.|#|\/|https?:|mailto:|@|--|\[)/.test(text)) return true;
  if (/[{};]|=>|^\s*</.test(text) && !/\{\w+(\|[^{}]*)?\}/.test(text)) return true;
  if (/^(rgba?|hsla?|calc|var|url|translate|scale|rotate)\(/.test(text) || /\burl\(/.test(text)) return true;
  if (/^[a-z-]+: [^ ]+( [^ ]+){0,3}$/.test(text) && !/[A-Z]/.test(text)) return true;
  if (/^\s*[a-z-]+="[^"]*"( [a-z-]+="[^"]*")*$/.test(text)) return true;
  return false;
}

const LITERAL = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g;

/**
 * The quoted texts of a template expression: `[{ text, through }]`, where `through` says the text
 * is handed to `words()`. A name of a field (`card['Common name']`, `englishOnly(card, 'Note')`)
 * and a value that is compared (`layout !== 'mobile'`) are not texts.
 */
function literalsOf(code) {
  const found = [];
  for (const match of code.matchAll(LITERAL)) {
    const text = (match[1] ?? match[2]).replace(/\\(.)/g, '$1');
    const before = code.slice(0, match.index);
    const after = code.slice(match.index + match[0].length);
    if (/\[\s*$/.test(before) && /^\s*\]/.test(after)) continue;
    if (/[!=]==?\s*$/.test(before) || /^\s*[!=]==?/.test(after)) continue;
    const through = /\bwords\(\s*$/.test(before);
    if (!through && FIELDS.has(text)) continue;
    found.push({ text, through });
  }
  return found;
}

/**
 * What a template says: `keys`, the texts it hands to the lookup, and `bare`, the texts it writes
 * any other way. Not a full parser: comments out, then tags, `{{ }}` and `@` blocks are told apart
 * with regular expressions, which is enough for these templates; the planted templates below hold
 * it to every way a text can be written.
 */
function readTemplate(source) {
  const keys = [];
  const bare = [];
  const lineAt = index => source.slice(0, index).split('\n').length;
  const blank = text => text.replace(/[^\n]/g, ' ');
  const key = (index, text) => keys.push({ line: lineAt(index), text: clean(text) });
  const fault = (index, text, why) => { if (hasLetter(text)) bare.push({ line: lineAt(index), text: clean(text), why }); };
  const looksLikeText = text => hasLetter(text) && !codeLike(clean(text)) && (/\p{Lu}/u.test(text[0]) || PHRASE.test(text));

  let s = source.replace(/<!--[\s\S]*?-->/g, blank);
  for (const pipe of s.matchAll(/\|\s*translate\b/g))
    bare.push({ line: lineAt(pipe.index), text: '| translate', why: 'the pipe does not run again when the language file arrives, and cannot mark English' });
  s = s.replace(/@(if|for|else if|switch|case|defer)\s*\((?:[^()]|\([^()]*\))*\)\s*\{?/g, blank)
    .replace(/@(else|empty|default)\s*\{/g, blank);
  // In an expression: a text handed to `words()` is a key, any other quoted text is written bare.
  const expression = (code, index, { inText = false, names = false } = {}) => {
    for (const { text, through } of literalsOf(code)) {
      if (through && inText) fault(index, text, 'words() inside {{ }}: say it with appWords, which marks English in another language');
      else if (through) key(index, text);
      else if (names && !NAMES.includes(text)) fault(index, text, 'a text in [fill] that is not handed to words() and is not in NAMES');
      else if (!names && looksLikeText(text)) fault(index, text, 'a quoted text in an expression');
    }
  };
  s = s.replace(/@let\s+[A-Za-z_$][\w$]*\s*=([^;]*);/g, (all, code, index) => { expression(code, index); return blank(all); });

  const tag = /<([a-zA-Z][\w-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*)\s*\/?>/g;
  for (const match of s.matchAll(tag)) {
    for (const attribute of match[2].matchAll(/\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
      const [written, name] = attribute;
      const value = attribute[2] ?? attribute[3];
      if (value === undefined) continue;
      const index = match.index + match[0].indexOf(written);
      const bound = /^\[.*\]$/.test(name) || /^\(.*\)$/.test(name);
      const plain = name.replace(/^\[(attr\.)?|\]$/g, '');
      if (SAID.test(name)) key(index, value);
      else if (name === 'before' || name === 'after') fault(index, value, `a word in ${name}: it belongs in the text`);
      else if (SAID.test(plain)) for (const { text } of literalsOf(value)) key(index, text);
      else if (plain === 'fill') expression(value, index, { names: true });
      else if (bound) expression(value, index, VISIBLE.has(plain) ? {} : { names: false });
      else if (VISIBLE.has(name)) {
        for (const inner of value.matchAll(/\{\{([\s\S]*?)\}\}/g)) expression(inner[1], index);
        fault(index, value.replace(/\{\{[\s\S]*?\}\}/g, ' '), `a text in ${name}`);
      }
    }
  }
  // Text between tags. The text of a <mat-icon> is the name of an icon, not a word.
  const noTags = s.replace(/<mat-icon\b[^>]*>[\s\S]*?<\/mat-icon>/g, blank).replace(/<\/?[a-zA-Z][^>]*>/g, m => '\u0002' + blank(m).slice(1));
  const elementAt = elementsOf(s);
  for (const inner of noTags.matchAll(/\{\{([\s\S]*?)\}\}/g)) {
    expression(inner[1], inner.index, { inText: true });
    // A text of a table, said with the component's `w()`: the element says whether it is English.
    const said = saidWith(inner[1]);
    if (said.length && clean(elementAt(inner.index).get('[appEnglish]') ?? '') !== `w.english(${said.join(', ')})`)
      for (const text of said) fault(inner.index, text, 'w() inside {{ }} in an element that does not say whether the text is English: '
        + `[appEnglish]="w.english(${said.join(', ')})"`);
  }
  const text = noTags.replace(/\{\{[\s\S]*?\}\}/g, m => '\u0001'.repeat(m.length));
  for (const run of text.matchAll(/[^\u0001\u0002{}]+/g)) {
    const words = clean(run[0].replace(/&ngsp;|&nbsp;/g, ' '));
    if (hasLetter(words) && !NAMES.includes(words))
      fault(run.index + (run[0].length - run[0].trimStart().length), words, 'text between tags');
  }
  return { keys, bare };
}

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;

/**
 * For a place in a template, the attributes of the element it stands in, as written. The tags are
 * followed with a stack, which is enough for templates that close what they open.
 */
function elementsOf(source) {
  const tags = [];
  for (const match of source.matchAll(/<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*)\s*(\/?)>/g)) {
    if (match[1]) { tags.push({ index: match.index, close: true }); continue; }
    const attributes = new Map([...match[3].matchAll(/\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)].map(found => [found[1], found[2] ?? found[3] ?? '']));
    tags.push({ index: match.index, close: false, alone: !!match[4] || VOID.test(match[2]), attributes });
  }
  return index => {
    const open = [];
    for (const tag of tags) {
      if (tag.index > index) break;
      if (tag.close) open.pop();
      else if (!tag.alone) open.push(tag.attributes);
    }
    return open[open.length - 1] ?? new Map();
  };
}

/** The first argument of each call of the puzzle's `w(…)` in a template expression, as written. */
function saidWith(code) {
  const said = [];
  for (const call of code.matchAll(/(?<![\w.$])w\(/g)) {
    let depth = 0;
    let at = call.index + call[0].length;
    const from = at;
    for (; at < code.length; at++) {
      const character = code[at];
      if ('([{'.includes(character)) depth++;
      else if (')]}'.includes(character)) { if (depth === 0) break; depth--; }
      else if (character === ',' && depth === 0) break;
    }
    said.push(clean(code.slice(from, at)));
  }
  return said;
}

// Calls whose strings are never text: selectors, events, storage, errors.
const IGNORED_CALL = new RegExp('^(console\\.|querySelector|getElementById|addEventListener|removeEventListener|matchMedia|setAttribute'
  + '|getAttribute|removeAttribute|classList\\.|closest$|matches$|createElement$|inject$|select$|createAction$|createEffect$|ofType$'
  + '|props$|InjectionToken$|Error$|TypeError$|RegExp$|URL$|fetch$)');
const THROUGH = /(^|\.)(phrase|words|transform|inEnglish)$/;

/** The same for a file of code: `keys` handed to the lookup or marked with `phrase()`, and `bare` texts. */
function readCode(file, source) {
  const keys = [];
  const bare = [];
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const lineOf = node => tree.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const textOf = node => ts.isStringLiteralLike(node) ? node.text
    : ts.isTemplateExpression(node) ? [node.head.text, ...node.templateSpans.map(span => span.literal.text)].join(' … ') : null;
  const onlyStrings = node => ts.isParenthesizedExpression(node) ? onlyStrings(node.expression)
    : ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken ? onlyStrings(node.left) && onlyStrings(node.right)
      : ts.isStringLiteralLike(node);
  // A string, or strings joined with `+`: the text they come to.
  const constantText = node => ts.isParenthesizedExpression(node) ? constantText(node.expression)
    : ts.isStringLiteralLike(node) ? node.text
      : ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken
        && constantText(node.left) !== null && constantText(node.right) !== null ? constantText(node.left) + constantText(node.right) : null;
  // A table that says of itself that every string in it is a text handed to the lookup.
  const table = node => {
    if (ts.isObjectLiteralExpression(node))
      return node.properties.forEach(property => ts.isPropertyAssignment(property) ? table(property.initializer)
        : bare.push({ line: lineOf(property), text: clean(property.getText()), why: 'a table of Phrases holds texts and tables of texts only' }));
    const text = constantText(node);
    if (text === null) bare.push({ line: lineOf(node), text: clean(node.getText()), why: 'a value of a table of Phrases that is not a plain string' });
    else keys.push({ line: lineOf(node), text: clean(text) });
  };
  const visit = node => {
    if (ts.isSatisfiesExpression(node) && node.type.getText() === 'Phrases') { table(node.expression); return; }
    // The values of an enum are values of the card data, which the code compares with it.
    if (ts.isImportDeclaration(node) || ts.isTypeNode(node) || ts.isDecorator(node) || ts.isThrowStatement(node)
      || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isEnumDeclaration(node)) return;
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) return;
    // A string that is cut into a list where it stands (`'a an and the'.split(' ')`) is a list of
    // the code's own, however much it reads like a phrase.
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'split'
      && onlyStrings(node.expression.expression)) {
      node.arguments.forEach(visit);
      return;
    }
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const callee = node.expression.getText();
      const callName = callee.replace(/^this\./, '');
      if (IGNORED_CALL.test(callName)) return;
      const first = node.arguments?.[0];
      if (THROUGH.test(callee) && first && textOf(first) !== null) {
        keys.push({ line: lineOf(first), text: clean(textOf(first)) });
        node.arguments.slice(1).forEach(visit);
        return;
      }
    }
    if (ts.isPropertyAssignment(node)) {
      const name = ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : null;
      const text = textOf(node.initializer);
      if (text !== null && name && LABEL_PROPS.has(name) && hasLetter(text) && !codeLike(clean(text))) {
        bare.push({ line: lineOf(node.initializer), text: clean(text), why: `a text given to "${name}"` });
        return;
      }
      if (ts.isComputedPropertyName(node.name)) visit(node.name);
      visit(node.initializer);
      return;
    }
    if (ts.isElementAccessExpression(node)) {
      visit(node.expression);
      if (!ts.isStringLiteralLike(node.argumentExpression)) visit(node.argumentExpression);
      return;
    }
    if (ts.isBinaryExpression(node) && /^[!=]==?$/.test(node.operatorToken.getText())) {
      for (const side of [node.left, node.right]) if (textOf(side) === null) visit(side);
      return;
    }
    if (ts.isCaseClause(node)) { node.statements.forEach(visit); return; }
    const text = textOf(node);
    if (text !== null) {
      if (PHRASE.test(clean(text)) && !codeLike(clean(text)) && !FIELDS.has(text))
        bare.push({ line: lineOf(node), text: clean(text), why: 'a string that reads like a phrase' });
      if (ts.isTemplateExpression(node)) node.templateSpans.forEach(span => visit(span.expression));
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return { keys, bare };
}

// ---- the site's own files ----

const FILES = walk('src/app').filter(file => /\.(html|ts)$/.test(file) && !/\.(spec|fake)\.ts$/.test(file)).sort();
const READ = FILES.map(file => ({ file, ...(file.endsWith('.html') ? readTemplate(read(file)) : readCode(file, read(file))) }));
const KEYS = new Map();
for (const { file, keys } of READ) for (const { text, line } of keys) KEYS.set(text, [...KEYS.get(text) ?? [], `${file}:${line}`]);

// The symbols a card's text can draw: a `[name]` marker in the card data, in a language file or in
// the app, with a picture of that name. IconizePipe asks the lookup for each one's name, and for
// the words around it ("{name} icon").
const ICONS = new Set(fs.readdirSync(path.join(root, 'src/assets/icons/png')).filter(f => f.endsWith('.webp')).map(f => f.replace('.webp', '')));
const LANGUAGES = JSON.parse(read('i18n/languages.json')).map(language => language.code).filter(code => code !== 'en');
const MARKED_IN = [
  ...['master', 'hummingbirds', 'bonus', 'general'].map(name => `src/assets/data/${name}.json`),
  ...LANGUAGES.map(code => `src/assets/data/i18n/${code}.json`),
  ...FILES,
];
const SYMBOLS = [...new Set(MARKED_IN.flatMap(file => [...read(file).matchAll(/\[([a-z\-_]+)\]/g)].map(([, name]) => name)))]
  .filter(name => ICONS.has(name)).sort();
const SYMBOL_WORDS = '{name} icon';

const other = code => JSON.parse(read(`src/assets/data/i18n/${code}.json`)).other;
const placesOf = text => [...text.matchAll(/\{(\w+)(?:\|[^{}]*)?\}/g)].map(([, name]) => name).sort();

// ---- the tests ----

test('the reader finds a text written in each way a template or the code can write one', () => {
  const template = source => readTemplate(source).bare.map(found => found.text);
  // Each of these is a text outside the lookup.
  assert.deepEqual(template('<h2>Official rulings</h2>'), ['Official rulings']);
  assert.deepEqual(template('<p>\n  Created with love by <a href="#">Navarog</a> and friends\n</p>'), ['Created with love by', 'and friends']);
  assert.deepEqual(template('<img src="x.webp" alt="brown power">'), ['brown power']);
  assert.deepEqual(template('<button aria-label="Close"><mat-icon>close</mat-icon></button>'), ['Close']);
  assert.deepEqual(template('<div matTooltip="Filter by wingspan"></div>'), ['Filter by wingspan']);
  assert.deepEqual(template('<input placeholder="Search" title="Search the cards">'), ['Search', 'Search the cards']);
  assert.deepEqual(template('<img alt="{{pack}} promo pack">'), ['promo pack']);
  assert.deepEqual(template('<div [matTooltip]="(on ? \'Hide\' : \'Show\') + \' official rulings\'"></div>'), ['Hide', 'Show', 'official rulings']);
  assert.deepEqual(template('<h2>{{ on ? "Related rulings" : heading }}</h2>'), ['Related rulings']);
  assert.deepEqual(template('<span>{{ \'Applies to\' | translate }}:</span>'), ['| translate', 'Applies to']);
  assert.deepEqual(template('<h2>{{words(\'Fan Art Pack\')}}</h2>'), ['Fan Art Pack']);
  assert.deepEqual(template('<p appSentence="{font} by {name}" [fill]="{ name: \'Somebody New\' }"></p>'), ['Somebody New']);
  assert.deepEqual(template('@if (phone) {\n  <summary>The card in words</summary>\n} @else {\n  <b>Wide</b>\n}'), ['The card in words', 'Wide']);
  assert.deepEqual(template('@let heading = phone ? \'Short heading\' : \'A longer heading\';'), ['Short heading', 'A longer heading']);
  assert.deepEqual(template('<span appWords="Applies to" after=" cards:"></span>'), ['cards:']);
  assert.deepEqual(template('<p class="what">{{ w(words.heading) }}</p>'), ['words.heading']);
  assert.deepEqual(template('<p [appEnglish]="w.english(words.played)">{{ w(words.won) }}</p>'), ['words.won']);
  assert.deepEqual(template('<div [appEnglish]="w.english(words.heading)"><p>{{ w(words.heading) }}</p></div>'), ['words.heading']);
  assert.deepEqual(template('<p [appEnglish]="w.english(words.heading)">x</p>\n<p>{{ w(kept() ? words.keptHere : words.notKept, { n: 1 }) }}</p>'),
    ['kept() ? words.keptHere : words.notKept', 'x']);
  // And these are not: a text handed to the lookup, a name, a field of the data, a value, an icon.
  for (const fine of [
    '<h2 appWords="Official rulings"></h2>',
    '<mat-icon>palette</mat-icon><span appWords="Fan Art Pack" before=" " after=": "></span>',
    '<img src="x.webp" appAlt="brown power" appLabel="Toggle brown power" aria-hidden="true">',
    '<div [appTip]="on ? \'Hide official rulings\' : \'Show official rulings\'"></div>',
    '<nav [attr.aria-label]="words(\'Learn more about this bird\')"></nav>',
    '<p appSentence="{font} by {name}," [fill]="{ name: \'Owen Earl\' }"><ng-template appPart="font"><a href="#">Jost*</a></ng-template></p>',
    '<img appAlt="{pack} promo pack" [fill]="{ pack: words(\'British Birds\') }">',
    '<h1 [class.phone]="layout === \'mobile\'">{{data.card[\'Common name\']}}</h1>',
    '<!-- A comment is not text. -->\n<mat-icon>close</mat-icon> <span>+{{hidden}}</span> <span>“{{ typed }}”.</span>',
    '<img src="assets/icons/png/{{nest}}.webp" alt="{{card[\'Nest type\']}}" [alt]="card.Set">',
    '<p class="what" [appEnglish]="w.english(words.heading)">{{ w(words.heading) }}</p>',
    '<p [appEnglish]="w.english(words.number)">{{ w(words.number, { n: number() }) }}</p>',
    '<a routerLink="/" [appEnglish]="w.english(words.allCards)"><span aria-hidden="true">←</span> {{ w(words.allCards) }}</a>',
    '<button [appEnglish]="w.english(on() ? words.helpStart : words.close)">{{ w(on() ? words.helpStart : words.close) }}</button>',
    '<img src="x.webp">\n<span [appEnglish]="w.english(words.clue[clue])">{{ w(words.clue[clue]) }}</span>',
    '<ul [attr.aria-label]="w(words.hints)"><li [appEnglish]="english()[$index]">{{ hint }}</li></ul>',
  ])
    assert.deepEqual(template(fine), [], fine);
  assert.deepEqual(readTemplate('<h2 appWords="Official rulings"></h2><i [appWords]="on ? \'Show less\' : more"></i>'
    + '<b [title]="words(\'Reset all filters\')"></b>').keys.map(found => found.text), ['Official rulings', 'Show less', 'Reset all filters']);

  const code = source => readCode('planted.ts', source).bare.map(found => found.text);
  assert.deepEqual(code('const heading = on ? \'Additional related rulings\' : \'Related rulings\''), ['Additional related rulings', 'Related rulings']);
  assert.deepEqual(code('const packs = [{ value: \'silhouette\', display: \'Silhouettes\' }]'), ['Silhouettes']);
  assert.deepEqual(code('const label = `Ruling source: ${where}`'), ['Ruling source: …']);
  assert.deepEqual(code('const first = (\'Showing the closest \' + kind).split(\' \')[0]'), ['Showing the closest']);
  for (const fine of [
    'const heading = on ? phrase(\'Additional related rulings\') : phrase(\'Related rulings\')',
    'const packs = [{ value: \'silhouette\', display: phrase(\'Silhouettes\') }]',
    'const name = this.words(\'Most eggs\') + this.translate.transform(\'Fewest eggs\')',
    'import { a } from \'./some file\'\nconst b = card[\'Common name\'] === \'Barn Owl\'\nthrow new Error(\'no such card\')',
    'const el = document.querySelector(\'.card-content .title-border\')',
    'const STOPWORDS = new Set((\'a an and are\' + \' the their then\').split(\' \'))',
  ])
    assert.deepEqual(code(fine), [], fine);
  assert.deepEqual(readCode('planted.ts', 'const a = phrase(\'Asia\'); const b = this.words(\'Most eggs\')').keys.map(found => found.text),
    ['Asia', 'Most eggs']);
  // A table of texts: every string of it is handed to the lookup when the table says so, and is a text outside it otherwise.
  const words = '{ heading: \'Guess the bird\', verdict: { hit: \'A match.\' }, long: \'One half, \' + \'and the other.\' }';
  assert.deepEqual(code(`const WORDS = ${words}`), ['Guess the bird', 'One half,', 'and the other.']);
  assert.deepEqual(code(`const WORDS = ${words} satisfies Phrases`), []);
  assert.deepEqual(readCode('planted.ts', `const WORDS = ${words} satisfies Phrases`).keys.map(found => found.text),
    ['Guess the bird', 'A match.', 'One half, and the other.']);
  assert.deepEqual(code('const WORDS = { heading: `Guess ${name}`, ...more } satisfies Phrases'), ['`Guess ${name}`', '...more']);
});

// A title is names with words between them, `Birdle – a daily Wingspan puzzle | Wingsearch`. It is
// no text of its own when each part is a name or a text the code hands to the lookup elsewhere.
const namesAndTexts = (text, texts = KEYS) => {
  const parts = text.split(/ [–|] /);
  return parts.length > 1 && parts.some(part => texts.has(part)) && parts.every(part => NAMES.includes(part) || texts.has(part));
};

test('a string of names with a text of the lookup between them is no text of its own, and any other string is', () => {
  const texts = new Set(['a daily Wingspan puzzle']);
  assert.equal(namesAndTexts('Birdle – a daily Wingspan puzzle | Wingsearch', texts), true);
  for (const not of ['Birdle – a puzzle of the day | Wingsearch', 'Birdle | Wingsearch', 'a daily Wingspan puzzle', 'Osprey – a daily Wingspan puzzle'])
    assert.equal(namesAndTexts(not, texts), false, not);
});

test('no text of the interface is written outside the lookup', () => {
  const used = new Set();
  const outside = [];
  for (const { file, bare } of READ) {
    for (const { line, text, why } of bare) {
      if (file.endsWith('.ts') && text in NOT_WORDS) { used.add(text); continue; }
      if (file.endsWith('.ts') && namesAndTexts(text)) continue;
      outside.push(`${file}:${line}  "${text}"  (${why})`);
    }
  }
  assert.deepEqual(outside, [], 'say the text through the lookup (appWords, appAlt, appLabel, appTip, appSentence, words(), or phrase() '
    + 'in a table) and add its row to the Other sheet; a name that is the same in every language goes into NAMES');
  // An entry that matches nothing is taken out, so that the lists stay what is true.
  assert.deepEqual(Object.keys(NOT_WORDS).filter(text => !used.has(text)), [], 'NOT_WORDS names a text the code no longer has');
  const everything = FILES.map(read).join('\n');
  assert.deepEqual(NAMES.filter(name => !everything.includes(name)), [], 'NAMES names what src/app no longer has');
});

test('the reader finds the texts the site hands to the lookup', () => {
  assert.ok(FILES.length > 60 && FILES.some(file => file.endsWith('search.component.html')), `read ${FILES.length} files`);
  for (const text of ['Official rulings', 'Appendix entry', 'Compatible bonus cards', 'Toggle brown power', 'Close', 'WHEN ACTIVATED',
    'Base game', 'Most eggs', 'Hide official rulings', 'Created with 🖤 by {name}', '{pack} promo pack', 'Ruling source: {source}'])
    assert.ok(KEYS.has(text), `"${text}" is no longer among the texts handed to the lookup`);
  assert.ok(KEYS.size > 150, `${KEYS.size} texts`);
  for (const name of ['forest', 'point', 'no-food', 'beak_pointing_left', 'egg', 'wild'])
    assert.ok(SYMBOLS.includes(name), `"${name}" is no longer among the symbols: ${SYMBOLS.join(' ')}`);
  assert.equal(LANGUAGES.length, 11, 'eleven languages beside English');
});

test('every text handed to the lookup is a row of the Other sheet in every language', () => {
  const missing = [];
  for (const code of LANGUAGES) {
    const rows = other(code);
    for (const [text, where] of KEYS) {
      if (!(text in rows)) missing.push(`${code}: "${text}"  (${where[0]})`);
    }
  }
  assert.deepEqual(missing, [], 'add the row to the Other sheet of i18n/template.xlsx, run scripts/transform/sync-i18n-sheets.py, '
    + 'then the language notebook (scripts/transform/run.py language-to-json)');
});

test('every symbol\'s name is a row of the Other sheet in every language, and so are the words around it', () => {
  const missing = [];
  for (const code of LANGUAGES) {
    const rows = other(code);
    for (const name of [...SYMBOLS, SYMBOL_WORDS]) if (!(name in rows)) missing.push(`${code}: "${name}"`);
  }
  assert.deepEqual(missing, [], 'a symbol\'s name is read out by a screen reader: add the row as for any other text');
  assert.match(read('src/app/iconize.pipe.ts'), /LABEL = '\{name\} icon'/, 'IconizePipe no longer says "{name} icon"');
});

// A text with places in it (`{pack} promo pack`, `Using {link|data} made by {name}`) is filled when
// it is shown. A translation that loses a place loses what stood there, and one that renames a
// place shows the place as it is written.
test('a translation keeps the places of its text', () => {
  const lost = [];
  for (const code of LANGUAGES) {
    for (const [text, row] of Object.entries(other(code))) {
      const translated = row?.Translated;
      if (typeof translated !== 'string' || !translated.trim()) continue;
      const [wanted, has] = [placesOf(text), placesOf(translated)];
      if (wanted.join() !== has.join()) lost.push(`${code}: "${text}" is translated as "${translated}"`);
    }
  }
  assert.deepEqual(lost, []);
});
