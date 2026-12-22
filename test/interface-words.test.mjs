// Every text of the interface goes through the lookup (src/app/translate.pipe.ts), and every text
// that does is a row of the `Other` sheet of every language's workbook. Without the first a text
// is English for everyone and no translator is ever shown it; without the second the lookup has
// nothing to answer with.
//
// A template says a text with `appWords="…"`, `appAlt="…"`, `appLabel="…"`, `appTip="…"` or
// `appSentence="…"` (src/app/words.directive.ts), or hands it to a member of its component that
// asks the lookup, whatever that member is called (`words('…')`, `t('…')`). Code marks a text it
// keeps in a table with `phrase('…')`, or the whole table with `satisfies Phrases`
// (src/app/phrase.ts). The daily puzzle's templates say the texts of such a table with their
// component's `w(…)` inside `{{ }}`, and the element then says whether the text is English:
// `[appEnglish]="w.english(…)"`, with the same text. This test reads the templates and the code of
// src/app and fails on a text written any other way:
//
//   in a template   text between tags; a text in `alt`, `aria-label`, `title`, `placeholder`,
//                   `label` or `matTooltip`; a quoted text inside `{{ }}` or inside a binding of
//                   one of those that is not handed to the lookup; a quoted text in `[fill]` (a
//                   name: it has to be in NAMES); a word in `before` or `after`; `| translate`;
//                   what a member that asks the lookup answers, inside `{{ }}`, in `[innerHTML]`
//                   or in `[alt]`, on an element that does not say whether it is English
//                   (`[appEnglish]`, or `[attr.lang]` where the directive is not at hand); `w()`
//                   inside `{{ }}` in an element that does not say `[appEnglish]="w.english(…)"`
//                   of the same text; a text of a table of the code shown without the lookup
//                   (`{{ words.failed }}`); a word joined to a value where a visitor is told it,
//                   inside `{{ }}` or in a binding of a name or a tooltip (`color + ' power'`)
//   in code         a string that reads like a phrase (two words with a space between), and a
//                   string given to a property called label, title, text, display, ...; in a
//                   table that `satisfies Phrases`, a value that is not a plain string
//
// Which members ask the lookup is read from the component: a member that uses the field the lookup
// is injected into, or another such member. A text that is handed over by name
// (`this.words(LICENCE_LINE)`, `words(WORDS.title)` in a template, `translate(COUNT_WORDS.visits)`
// where `translate` is a parameter of the type `(text: string) => string`) is followed to the
// constant it names, in the same file or through the imports, and every string of that constant
// is then a text handed to the lookup.
//
// What is allowed to stay outside is listed by name below, with the reason. An entry that no
// longer matches anything fails too, so the lists do not outlive what they were for.
//
// The rule for code is a heuristic. It does not see a text of one word outside such a property,
// a text that the code puts together from pieces, a text that reaches the lookup through a
// variable (those tables are named in TABLES_FROM_DATA), or which text a string that the code
// has put together holds: for what such a member answers, the template's element has to say
// whether it is English, and this test holds it to saying something, not to saying the right
// thing.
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
  '(pointer: coarse)': 'a media query',
  '(pointer: fine)': 'a media query',
  '(display-mode: standalone)': 'a media query',
  'at once': 'a state of the species links, never shown',
  'Stonemaier Games': 'the name of a site',
  'eBird': 'the name of a site',
  'All About Birds': 'the name of a site',
  'Wikipedia': 'the name of a site',
  'Can the Bronzed Cowbird hold any eggs?': 'an example question to the rulings, which are English: it is asked as it is written',
  'Does a bird with a star nest count for a goal that asks for a bowl nest?': 'an example question to the English rulings, as above',
  'Can I look through the discard pile?': 'an example question to the English rulings, as above',
  'CC BY 4.0': 'the name of a licence, which the credit of a player\'s picture prints as the licence writes it',
  'Dansk Ornitologisk Forening, Navnegruppen': 'the name of the publisher of a published list of bird names, as its lines of the '
    + 'translation memory credit it: the note on a card\'s texts knows a list\'s name by it and shows it as it is written',
  'Bird art:': 'what the title of an issue begins with in the form a picture is sent with, on GitHub: part of an address, never shown',
  'Bird page:': 'what the title of an issue begins with in the form a bird\'s page is proposed with, on GitHub: part of an address, never shown',
  'Bird page correction:': 'the same in the form a bird\'s page is corrected with',
  'Ruling …': 'what the title of an issue about a ruling\'s translation is in the form for a better wording, on GitHub, where the '
    + 'form is English: part of an address, never shown',
  'it is not one piece of a page': 'why a map of recorded sightings is not drawn, said in the console to whoever keeps the site',
  'it holds a link, a button or a picture': 'why a map of recorded sightings is not drawn, said in the console, as above',
  'an id of it is an id of the part about the bird': 'why a map of recorded sightings is not drawn, said in the console, as above',
  'Translated bird pages': 'the name of a parameter of a language file, which names the birds whose part has texts in the language '
    + '(HAS_PAGES in scripts/i18n/pages.mjs): never shown',
  'The bird': 'the name of the part about the bird as the form for a better translation is told it, on GitHub, where the form is '
    + 'English: part of an address, never shown. (On the page the words are the part\'s own, a fixed word that is a row of the sheet.)',
  // The three lines below are said to a screen reader and are English in every language, on
  // elements that say so, until they are rows of the sheets: src/app/search/three-states.ts.
  'Not used as a filter. Press to keep only the birds that match.': 'a line that describes a filter button of three states to a '
    + 'screen reader: no row of the sheets yet, so it is English in every language and its element says so',
  'Keeps only the birds that match. Press to leave those birds out instead.': 'a line of a button of three states, as above',
  'Leaves out the birds that match. Press to stop filtering by it.': 'a line of a button of three states, as above',
};

// Files of src/app that hold no text of the interface, each with its reason. They are not read.
const OUTSIDE_FILES = {
  'src/app/store/sentence-search.ts': 'the words a search is read by: English that a visitor may type, in every language, and not '
    + 'text the site shows. The labels of the chips it makes are rows, which the row of chips hands to the lookup '
    + '(understood.component.ts) and test/sentence-search-rows.test.mjs holds to every workbook and language file',
  'src/app/fan-art/part-rule.ts': 'the rule of the "Fan art" part as a function, with what a failure says: the specs and the '
    + 'browser tests load it and the app does not, which this test holds',
  'src/app/bird-side/bird-side-markup.ts': 'why a part about a bird is refused, said in the console to whoever keeps the site',
};

// Tables of texts that reach the lookup through a variable, where the reader cannot follow them.
const TABLES_FROM_DATA = {
  'src/app/plates/plates.service.ts#EDITED_WORDS': 'what a plate\'s credit can say was done to it: the credit names the words '
    + 'and each is looked up as it comes (`words(word)`); test/plate-style.test.mjs holds the line to its exact form',
};

// Templates that keep `| translate`, by how many, each with its reason.
const PIPES_AS_WRITTEN = {
  'src/app/plates/plate-credits-dialog.component.html': [2, 'the first paragraph of the list of credits: test/plates.test.mjs holds '
    + 'it to being its two parts, each through the pipe, in one bare paragraph. The component says on the paragraph whether it is '
    + 'English once it is drawn, and src/app/plates/plates.spec.ts holds that'],
  'src/app/search/search.component.html': [1, 'the label of the Fan Art Pack switch, which test/fan-art-filter.test.mjs holds to being '
    + 'said through the pipe. Its element says [appEnglish], and it is drawn anew when the language\'s words change'],
};

// Elements that another test holds to their exact form, so that the template cannot say on them
// whether their text is English: the component says it once they are drawn. By template, the class
// of each such element; the component beside the template has to mark that class (`markEnglish`).
const MARKED_BY_THE_COMPONENT = {
  'src/app/fan-art/fan-art.component.html': [['none', 'permission'], 'test/fan-art-section.test.mjs holds the sentence that a bird has '
    + 'no fan art and the sentence of an artist\'s permission to their exact form; src/app/english-in-parts.spec.ts holds the marks'],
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

// ---- what a file of code declares ----

const REACHED = new Set(Object.keys(TABLES_FROM_DATA));
const modules = new Map();
const rootOf = node => ts.isIdentifier(node) ? node.text
  : ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node) || ts.isNonNullExpression(node)
    || ts.isParenthesizedExpression(node) || ts.isAsExpression(node) ? rootOf(node.expression) : null;

/**
 * What a file of code declares, as far as the lookup goes: its constants and where its imported
 * names come from, and of its classes the fields the lookup is injected into (`lookups`), the
 * members that ask it, directly or through another member (`reaching`), and the fields that hold
 * a constant (`holders`: the field's name to the constant's).
 */
function describe(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const [consts, imports, stars] = [new Map(), new Map(), []];
  const target = written => written.startsWith('.') ? path.posix.join(path.posix.dirname(file), written) + '.ts' : null;
  for (const statement of tree.statements) {
    if (ts.isVariableStatement(statement))
      for (const declaration of statement.declarationList.declarations)
        if (ts.isIdentifier(declaration.name) && declaration.initializer) consts.set(declaration.name.text, declaration);
    if (!(ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) || !statement.moduleSpecifier) continue;
    const from = target(statement.moduleSpecifier.text);
    const named = ts.isImportDeclaration(statement) ? statement.importClause?.namedBindings : statement.exportClause;
    if (!from) continue;
    if (!named && ts.isExportDeclaration(statement)) stars.push(from);
    else if (named && (ts.isNamedImports(named) || ts.isNamedExports(named)))
      for (const element of named.elements) imports.set(element.name.text, { file: from, name: (element.propertyName ?? element.name).text });
  }
  const [lookups, reaching, holders] = [new Set(), new Set(), new Map()];
  const members = tree.statements.filter(ts.isClassDeclaration).flatMap(declared => [...declared.members])
    .filter(member => member.name && ts.isIdentifier(member.name));
  for (const member of members) {
    if (!ts.isPropertyDeclaration(member) || !member.initializer) continue;
    const written = clean(member.initializer.getText());
    if (/^inject\(\s*TranslatePipe\s*\)$/.test(written)) lookups.add(member.name.text);
    // The puzzle's `w`: the lookup as a function, which a template calls itself.
    else if (/^useWords\(\)$/.test(written)) { lookups.add(member.name.text); reaching.add(member.name.text); }
    else if (rootOf(member.initializer)) holders.set(member.name.text, rootOf(member.initializer));
  }
  for (let grew = true; grew;) {
    grew = false;
    for (const member of members) {
      if (lookups.has(member.name.text) || reaching.has(member.name.text)) continue;
      const body = member.getText();
      if ([...lookups, ...reaching].some(used => new RegExp(`\\bthis\\.${used.replace(/\$/g, '\\$')}\\b`).test(body))) {
        reaching.add(member.name.text);
        grew = true;
      }
    }
  }
  return { tree, consts, imports, stars, lookups, reaching, holders };
}

const moduleOf = file => {
  if (!modules.has(file)) modules.set(file, fs.existsSync(path.join(root, file)) ? describe(file, read(file)) : null);
  return modules.get(file);
};

/** The constant a name stands for in a file: declared there, or brought in by an import or an `export *`. */
function constOf(file, name, depth = 0) {
  const module = depth < 6 ? moduleOf(file) : null;
  if (!module) return null;
  if (module.consts.has(name)) return { id: `${file}#${name}`, node: module.consts.get(name) };
  const from = module.imports.get(name);
  if (from) return constOf(from.file, from.name, depth + 1);
  for (const star of module.stars) {
    const found = constOf(star, name, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Whether a constant is a table of texts: it says so, it holds `phrase()`, or it was seen handed to the lookup. */
const isTable = found => !!found && (REACHED.has(found.id) || /\bsatisfies Phrases\b|\bphrase\(/.test(found.node.getText()));

// ---- a template ----

/** Where the quoted text that begins at `at` ends: the place of its closing quote. */
function quoteEnd(code, at) {
  for (let end = at + 1; end < code.length; end++) {
    if (code[end] === '\\') end++;
    else if (code[end] === code[at]) return end;
  }
  return code.length;
}

/**
 * The call a place of an expression stands in: what is called by the innermost bracket around it
 * (`words`, `w.english`), '' inside a bracket that calls nothing, undefined outside every bracket.
 */
function calleeAt(code, index) {
  const open = [];
  for (let at = 0; at < index; at++) {
    const character = code[at];
    if (character === '\'' || character === '"') at = quoteEnd(code, at);
    else if (character === '(') open.push((code.slice(0, at).match(/[A-Za-z_$][\w$.]*$/) ?? [''])[0]);
    else if (character === '[' || character === '{') open.push('');
    else if (')]}'.includes(character)) open.pop();
  }
  return open[open.length - 1];
}

/** An expression without its quoted texts, each letter of them blanked, so that a name is not found inside one. */
const unquoted = code => code.replace(LITERAL, quoted => ' '.repeat(quoted.length));
/** Where an expression names one of `names` as a name of its own (not `x.name`): `[{ index, written }]`, with what follows the name. */
function namedIn(code, names) {
  const found = [];
  if (!names.size) return found;
  for (const match of unquoted(code).matchAll(/(?<![\w.$])([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*|\[[^\]]*\])*)/g))
    if (names.has(match[1])) found.push({ index: match.index, name: match[1], written: clean(code.slice(match.index, match.index + match[0].length)) });
  return found;
}

/**
 * The quoted texts of a template expression: `[{ text, through, joined }]`, where `through` says the
 * text is handed to a member that asks the lookup and `joined` that it is put together with
 * something else by `+`. A name of a field (`card['Common name']`, `englishOnly(card, 'Note')`) and
 * a value that is compared (`layout !== 'mobile'`) are not texts.
 */
function literalsOf(code, reaches = callee => /(^|\.)words$/.test(callee ?? '')) {
  const found = [];
  for (const match of code.matchAll(LITERAL)) {
    const text = (match[1] ?? match[2]).replace(/\\(.)/g, '$1');
    const before = code.slice(0, match.index);
    const after = code.slice(match.index + match[0].length);
    if (/\[\s*$/.test(before) && /^\s*\]/.test(after)) continue;
    if (/[!=]==?\s*$/.test(before) || /^\s*[!=]==?/.test(after)) continue;
    const through = reaches(calleeAt(code, match.index));
    if (!through && FIELDS.has(text)) continue;
    found.push({ text, through, joined: /\+\s*$/.test(before) || /^\s*\+/.test(after) });
  }
  return found;
}

const MARKS = ['[appEnglish]', 'appEnglish', '[attr.lang]'];
const marked = attributes => MARKS.some(mark => attributes.has(mark));
// Where a binding shows a text as the content of its element, which can then say what language it is in.
const SHOWN = new Set(['innerHTML', 'textContent', 'innerText', 'alt']);
const attributesOf = written => new Map([...written.matchAll(/\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)]
  .map(found => [found[1], found[2] ?? found[3] ?? '']));

/**
 * What a template says: `keys`, the texts it hands to the lookup, and `bare`, the texts it writes
 * any other way. Not a full parser: comments out, then tags, `{{ }}` and `@` blocks are told apart
 * with regular expressions, which is enough for these templates; the planted templates below hold
 * it to every way a text can be written.
 *
 * `file` is the template's own, whose component (the `.ts` beside it) says which of its members
 * ask the lookup and which hold a table of texts. Without one, `words()` is taken to ask it.
 */
function readTemplate(source, file = null) {
  const keys = [];
  const bare = [];
  const code = file ? file.replace(/\.html$/, '.ts') : null;
  const component = code ? moduleOf(code) : null;
  const reaching = new Set(component ? component.reaching : ['words']);
  // The fields of the component that hold a table of texts, and the names a template gives to what it takes from one.
  const tables = new Set(component ? [...component.holders].filter(([, held]) => isTable(constOf(code, held))).map(([field]) => field) : []);
  const reaches = callee => !!callee && (reaching.has(callee.split('.')[0]) || (!component && /(^|\.)words$/.test(callee)));
  const lineAt = index => source.slice(0, index).split('\n').length;
  const blank = text => text.replace(/[^\n]/g, ' ');
  const key = (index, text) => { if (clean(text)) keys.push({ line: lineAt(index), text: clean(text) }); };
  const fault = (index, text, why) => { if (hasLetter(text)) bare.push({ line: lineAt(index), text: clean(text), why }); };
  const looksLikeText = text => hasLetter(text) && !codeLike(clean(text)) && (/\p{Lu}/u.test(text[0]) || PHRASE.test(text));
  // A constant that a field of the component holds, handed to the lookup by the field's name: a table of texts.
  const handed = written => {
    for (const { name } of namedIn(written, new Set(component ? component.holders.keys() : []))) {
      const found = constOf(code, component.holders.get(name));
      if (found) REACHED.add(found.id);
    }
  };

  let s = source.replace(/<!--[\s\S]*?-->/g, blank);
  const pipes = [...s.matchAll(/('(?:[^'\\\n]|\\.)*'|[\w$.[\]]*)\s*\|\s*translate\b/g)];
  const kept = PIPES_AS_WRITTEN[file]?.[0];
  if (kept === pipes.length) for (const pipe of pipes) {
    // A pipe that stays as written hands the lookup a name of the component's, or a text in quotes, which is then a key.
    if (!pipe[1].startsWith('\'')) { handed(pipe[1]); continue; }
    key(pipe.index, pipe[1].slice(1, -1).replace(/\\(.)/g, '$1'));
    s = s.slice(0, pipe.index) + blank(pipe[1]) + s.slice(pipe.index + pipe[1].length);
  }
  else for (const pipe of pipes)
    bare.push({ line: lineAt(pipe.index), text: '| translate', why: 'the pipe does not run again when the language file arrives, and cannot mark English' });
  // The names a block gives to what a member answers: `@if (line(); as said)`, `@for (fact of facts(row); …)`, `@let`.
  const given = [...s.matchAll(/@if\s*\(([^{}]*?);\s*as\s+([A-Za-z_$][\w$]*)\s*\)/g)].map(found => [found[2], found[1]])
    .concat([...s.matchAll(/@for\s*\(\s*([A-Za-z_$][\w$]*)\s+of\s+([^;]*);/g)].map(found => [found[1], found[2]]))
    .concat([...s.matchAll(/@let\s+([A-Za-z_$][\w$]*)\s*=([^;]*);/g)].map(found => [found[1], found[2]]));
  for (let round = 0; round < 3; round++) {
    for (const [name, from] of given) {
      if (namedIn(from, reaching).length) reaching.add(name);
      if (namedIn(from, tables).length) tables.add(name);
    }
  }
  s = s.replace(/@(if|for|else if|switch|case|defer)\s*\((?:[^()]|\([^()]*\))*\)\s*\{?/g, blank)
    .replace(/@(else|empty|default)\s*\{/g, blank);
  // In an expression: a text handed to a member that asks the lookup is a key, any other quoted text is written bare.
  // `said`: the expression is what a visitor is told (between `{{ }}`, a name, a tooltip). There a
  // word that is joined to a value (`color + ' power'`) is a piece of a text, however short it is;
  // a symbol's marker (`points + '[point]'`) is no word.
  const expression = (written, index, { names = false, said = false } = {}) => {
    for (const { text, through, joined } of literalsOf(written, reaches)) {
      if (through) key(index, text);
      else if (names && !NAMES.includes(text)) fault(index, text, 'a text in [fill] that is not handed to the lookup and is not in NAMES');
      else if (!names && looksLikeText(text)) fault(index, text, 'a quoted text in an expression');
      else if (said && joined && hasLetter(text) && !NAMES.includes(clean(text)) && !/^\s*(\[[a-z\-_]+\]\s*)+$/.test(text))
        fault(index, text, 'a piece of a text, joined to a value: say the whole text through the lookup, with a {place} for the value');
    }
    for (const { index: at, name } of namedIn(written, new Set(component ? component.holders.keys() : [])))
      if (reaches(calleeAt(written, at))) handed(name);
  };
  // What a member that asks the lookup answers is shown: the element has to say whether it is English.
  const asks = written => namedIn(written, reaching).length > 0;
  // An element that the component marks once it is drawn, named above by its class.
  const later = MARKED_BY_THE_COMPONENT[file]?.[0] ?? [];
  const markedLater = attributes => later.includes(attributes.get('class') ?? '');
  // A text of a table of the code, shown as it stands.
  const shownBare = (written, index) => {
    for (const { index: at, written: name } of namedIn(written, tables)) {
      const piped = kept === pipes.length && /^\s*\|\s*translate\b/.test(written.slice(at + name.length));
      if (!piped && !reaches(calleeAt(written, at))) fault(index, name, 'a text of a table of the code, shown without the lookup');
    }
  };
  s = s.replace(/@let\s+[A-Za-z_$][\w$]*\s*=([^;]*);/g, (all, written, index) => { expression(written, index); return blank(all); });

  const tag = /<([a-zA-Z][\w-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*)\s*\/?>/g;
  for (const match of s.matchAll(tag)) {
    const own = attributesOf(match[2]);
    for (const attribute of match[2].matchAll(/\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
      const [written, name] = attribute;
      const value = attribute[2] ?? attribute[3];
      if (value === undefined) continue;
      const index = match.index + match[0].indexOf(written);
      const bound = /^\[.*\]$/.test(name) || /^\(.*\)$/.test(name);
      const plain = name.replace(/^\[(attr\.)?|\]$/g, '');
      if (SAID.test(name)) key(index, value);
      else if (name === 'before' || name === 'after') fault(index, value, `a word in ${name}: it belongs in the text`);
      else if (SAID.test(plain)) {
        for (const { text } of literalsOf(value, reaches)) key(index, text);
        handed(value);
      }
      else if (plain === 'fill') expression(value, index, { names: true });
      else if (bound) {
        expression(value, index, { said: SHOWN.has(plain) || VISIBLE.has(plain) });
        if (SHOWN.has(plain) && asks(value) && !marked(own))
          fault(index, value, `what the lookup answers, in ${name} of an element that does not say whether it is English ([appEnglish])`);
        if (SHOWN.has(plain) || VISIBLE.has(plain)) shownBare(value, index);
      }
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
    expression(inner[1], inner.index, { said: true });
    // A text of a table, said with the component's `w()`: the element says whether it is English.
    const said = saidWith(inner[1]);
    if (said.length && clean(elementAt(inner.index).get('[appEnglish]') ?? '') !== `w.english(${said.join(', ')})`)
      for (const text of said) fault(inner.index, text, 'w() inside {{ }} in an element that does not say whether the text is English: '
        + `[appEnglish]="w.english(${said.join(', ')})"`);
    else if (!said.length && asks(inner[1]) && !marked(elementAt(inner.index)) && !markedLater(elementAt(inner.index)))
      fault(inner.index, inner[1], 'what the lookup answers, inside {{ }} in an element that does not say whether it is English: '
        + 'appWords does both, and where the text has to stay in {{ }} the element says [appEnglish]="…"');
    shownBare(inner[1], inner.index);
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
    tags.push({ index: match.index, close: false, alone: !!match[4] || VOID.test(match[2]), attributes: attributesOf(match[3]) });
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

// ---- a file of code ----

// Calls whose strings are never text: selectors, events, storage, errors.
const IGNORED_CALL = new RegExp('^(console\\.|querySelector|getElementById|addEventListener|removeEventListener|matchMedia|setAttribute'
  + '|getAttribute|removeAttribute|classList\\.|closest$|matches$|createElement$|inject$|select$|createAction$|createEffect$|ofType$'
  + '|props$|InjectionToken$|Error$|TypeError$|RegExp$|URL$|fetch$)');
// The same by the name of what is called on something: what the page is asked for.
const IGNORED_METHOD = /^(querySelector(All)?|closest|matches|(set|get|has|remove|toggle)Attribute)$/;
const THROUGH = /(^|\.)(phrase|words|transform|inEnglish)$/;
// A parameter that is the lookup, handed in by whoever calls: `words: (text: string) => string`.
const LOOKUP_TYPE = '(text: string) => string';

/** The same for a file of code: `keys` handed to the lookup or marked with `phrase()`, and `bare` texts. */
function readCode(file, source) {
  const keys = [];
  const bare = [];
  modules.set(file, describe(file, source));
  const { tree, reaching, holders } = modules.get(file);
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
  const key = (node, text) => { if (clean(text)) keys.push({ line: lineOf(node), text: clean(text) }); };
  // A table that says of itself that every string in it is a text handed to the lookup.
  const table = node => {
    if (ts.isObjectLiteralExpression(node))
      return node.properties.forEach(property => ts.isPropertyAssignment(property) ? table(property.initializer)
        : bare.push({ line: lineOf(property), text: clean(property.getText()), why: 'a table of Phrases holds texts and tables of texts only' }));
    const text = constantText(node);
    if (text === null) bare.push({ line: lineOf(node), text: clean(node.getText()), why: 'a value of a table of Phrases that is not a plain string' });
    else key(node, text);
  };
  // A constant that was seen handed to the lookup by its name: its strings are texts, whatever else it holds is read as code.
  const texts = node => {
    const text = constantText(node);
    if (text !== null) return key(node, text);
    if (ts.isObjectLiteralExpression(node)) return node.properties.forEach(property => ts.isPropertyAssignment(property) ? texts(property.initializer) : visit(property));
    if (ts.isArrayLiteralExpression(node)) return node.elements.forEach(texts);
    if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node) || ts.isSatisfiesExpression(node)) return texts(node.expression);
    visit(node);
  };
  // The constant that what is handed to the lookup names: `LINE`, `WORDS.title`, `TEXT[credit.scene]`, `this.about`.
  const named = node => {
    for (let at = node; at; at = at.expression) {
      if (ts.isIdentifier(at)) return constOf(file, at.text);
      if (ts.isPropertyAccessExpression(at) && at.expression.kind === ts.SyntaxKind.ThisKeyword)
        return holders.has(at.name.text) ? constOf(file, holders.get(at.name.text)) : null;
      if (!(ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at) || ts.isNonNullExpression(at) || ts.isParenthesizedExpression(at))) return null;
    }
    return null;
  };
  // What is handed to the lookup: a text, one of two texts, or the name of a constant that holds texts.
  const said = node => {
    if (ts.isParenthesizedExpression(node)) return said(node.expression);
    if (ts.isConditionalExpression(node)) { visit(node.condition); said(node.whenTrue); said(node.whenFalse); return; }
    const constant = constantText(node);
    if (constant !== null) return key(node, constant);
    if (textOf(node) !== null) { key(node, textOf(node)); return; }
    const found = named(node);
    if (found) REACHED.add(found.id);
    else visit(node);
  };
  // Whether a call asks the lookup: by the lookup's own names, a member of this file's class that asks it, or a parameter that is it.
  const asks = node => {
    const callee = node.expression.getText();
    if (THROUGH.test(callee)) return true;
    const member = callee.match(/^this\.([A-Za-z_$][\w$]*)(\.english)?$/);
    if (member && reaching.has(member[1])) return true;
    if (!ts.isIdentifier(node.expression)) return false;
    for (let at = node.parent; at; at = at.parent)
      if (ts.isFunctionLike(at) && at.parameters.some(parameter => ts.isIdentifier(parameter.name) && parameter.name.text === callee
        && parameter.type && clean(parameter.type.getText()) === LOOKUP_TYPE)) return true;
    return false;
  };
  const visit = node => {
    if (ts.isSatisfiesExpression(node) && node.type.getText() === 'Phrases') { table(node.expression); return; }
    // The values of an enum are values of the card data, which the code compares with it.
    if (ts.isImportDeclaration(node) || ts.isTypeNode(node) || ts.isDecorator(node) || ts.isThrowStatement(node)
      || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isEnumDeclaration(node)) return;
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) return;
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && node.parent.parent.parent === tree
      && REACHED.has(`${file}#${node.name.text}`)) { texts(node.initializer); return; }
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
      if (IGNORED_CALL.test(callName) || IGNORED_METHOD.test(callee.split('.').pop())) return;
      const first = node.arguments?.[0];
      if (first && asks(node)) {
        said(first);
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

const EVERY_FILE = walk('src/app').filter(file => /\.(html|ts)$/.test(file) && !/\.(spec|fake)\.ts$/.test(file)).sort();
const FILES = EVERY_FILE.filter(file => !(file in OUTSIDE_FILES));
const readAll = () => FILES.map(file => ({ file, ...(file.endsWith('.html') ? readTemplate(read(file), file) : readCode(file, read(file))) }));
// Which constants are handed to the lookup by name is only known once every file is read, and what a
// file's own constants are read as goes by it: so the files are read until nothing more is found.
let READ = readAll();
for (let known = -1; known !== REACHED.size;) { known = REACHED.size; READ = readAll(); }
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
  // A word joined to a value is a piece of a text, in a name, a tooltip and between tags.
  assert.deepEqual(template('<span role="button" [attr.aria-label]="color + \' power\'"></span>'), ['power']);
  assert.deepEqual(template('<span [matTooltip]="button.name + \' excluded\'"></span><b>{{ count + \' birds\' }}</b>'), ['excluded', 'birds']);
  assert.deepEqual(template('<span>{{ \'Applies to\' | translate }}:</span>'), ['| translate', 'Applies to']);
  assert.deepEqual(template('<h2>{{words(\'Fan Art Pack\')}}</h2>'), ['words(\'Fan Art Pack\')']);
  assert.deepEqual(template('<span class="icons" [innerHTML]="symbols || words(\'Neither\') | iconize"></span>'), ['symbols || words(\'Neither\') | iconize']);
  assert.deepEqual(template('<img src="x.webp" [alt]="words(\'Fan art\')">'), ['words(\'Fan art\')']);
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
    '<span role="button" [appLabel]="on ? \'{food} excluded\' : button.name" [fill]="{ food: words(button.name) }"></span>',
    '<span [innerHTML]="card[\'Victory points\'] + \'[point]\' | iconize" [class]="\'tile-\' + kind"></span><i>{{ name + \': \' + credit }}</i>',
    '<!-- A comment is not text. -->\n<mat-icon>close</mat-icon> <span>+{{hidden}}</span> <span>“{{ typed }}”.</span>',
    '<img src="assets/icons/png/{{nest}}.webp" alt="{{card[\'Nest type\']}}" [alt]="card.Set">',
    '<p class="what" [appEnglish]="w.english(words.heading)">{{ w(words.heading) }}</p>',
    '<p [appEnglish]="w.english(words.number)">{{ w(words.number, { n: number() }) }}</p>',
    '<a routerLink="/" [appEnglish]="w.english(words.allCards)"><span aria-hidden="true">←</span> {{ w(words.allCards) }}</a>',
    '<button [appEnglish]="w.english(on() ? words.helpStart : words.close)">{{ w(on() ? words.helpStart : words.close) }}</button>',
    '<img src="x.webp">\n<span [appEnglish]="w.english(words.clue[clue])">{{ w(words.clue[clue]) }}</span>',
    '<ul [attr.aria-label]="w(words.hints)"><li [appEnglish]="english()[$index]">{{ hint }}</li></ul>',
    // A text that has to stay in {{ }}: its element says whether it is English, with the directive or with the attribute itself.
    '<h2 [appEnglish]="headingInEnglish">{{words(\'Fan art\')}}</h2>',
    '<div [attr.lang]="lang" [attr.dir]="dir">{{words(\'Beak direction\')}}</div>',
    '<span class="icons" [appEnglish]="neither" [innerHTML]="symbols || words(\'Neither\') | iconize"></span>',
    '<img src="x.webp" [alt]="words(\'Fan art\')" [appEnglish]="headingInEnglish">',
  ])
    assert.deepEqual(template(fine), [], fine);
  assert.deepEqual(readTemplate('<h2 [appEnglish]="headingInEnglish">{{words(\'Fan art\')}}</h2>').keys.map(found => found.text), ['Fan art']);

  // A template beside its component. Which member asks the lookup is read from the component, whatever the
  // member is called, and so is which of its fields holds a table of texts.
  const beside = (component, source) => {
    modules.set('planted/words.ts', describe('planted/words.ts',
      'export const WORDS = { failed: \'The puzzle could not be loaded.\', again: \'Try again\' } satisfies Phrases\n'
      + 'export const LINE = \'Edited for the site: {what}\'\nexport const NOTE = { title: \'Summary\', name: \'About this text\' }'));
    modules.set('planted/shown.component.ts', describe('planted/shown.component.ts', component));
    return readTemplate(source, 'planted/shown.component.html');
  };
  const SHOWN_BY = 'import { LINE, NOTE, WORDS } from \'./words\'\nexport class ShownComponent {\n  private translate = inject(TranslatePipe)\n'
    + '  readonly dailyWords = WORDS\n  readonly NOTE = NOTE\n  readonly line = LINE\n  rows = []\n'
    + '  t(text: string) { return this.translate.transform(text) }\n  english(text: string) { return this.translate.inEnglish(text) }\n'
    + '  heading() { return this.t(this.open ? \'Open\' : \'Closed\') }\n  get lead() { return this.t(\'Source\') + \': \' }\n'
    + '  plain(text: string) { return text.trim() }\n}';
  const shown = source => beside(SHOWN_BY, source).bare.map(found => found.text);
  // A text of a table that the template shows as it stands, and one it hands to a helper of any name without a mark.
  assert.deepEqual(shown('<p>{{ dailyWords.failed }}</p>'), ['dailyWords.failed']);
  assert.deepEqual(shown('<p>{{ plain(dailyWords.failed) }}</p>'), ['dailyWords.failed']);
  assert.deepEqual(shown('<p [attr.aria-label]="dailyWords.again">x</p>'), ['dailyWords.again', 'x']);
  assert.deepEqual(shown('<p>{{ t(dailyWords.failed) }}</p>'), ['t(dailyWords.failed)']);
  assert.deepEqual(shown('<p>{{ t(\'Official rulings\') }}</p>'), ['t(\'Official rulings\')']);
  assert.deepEqual(shown('<p>{{ heading() }}</p><p>{{ lead }}<a href="#">{{ rows.length }}</a></p>'), ['heading()', 'lead']);
  assert.deepEqual(shown('@if (heading(); as said) {\n  <p>{{ said }}</p>\n}'), ['said']);
  assert.deepEqual(shown('@for (fact of facts(row); track fact) {\n  <p>{{ fact }}</p>\n}'), []);
  assert.deepEqual(shown('<p>{{ words(\'Official rulings\') }}</p>'), ['Official rulings'], 'this component has no words() that asks the lookup');
  for (const fine of [
    '<p [appEnglish]="english(dailyWords.failed)">{{ t(dailyWords.failed) }}</p>',
    '<p [appEnglish]="english(\'Official rulings\')">{{ t(\'Official rulings\') }}</p>',
    '<p [attr.lang]="english(NOTE.title) ? \'en\' : null">{{ t(NOTE.title) }}</p>',
    '<button [attr.aria-label]="t(NOTE.name)"><mat-icon>info_outline</mat-icon></button>',
    '@if (heading(); as said) {\n  <p [appEnglish]="english(line)">{{ said }}</p>\n}',
    '<p [appWords]="dailyWords.failed"></p><p>{{ rows.length }} {{ plain(name) }}</p>',
  ])
    assert.deepEqual(shown(fine), [], fine);
  assert.deepEqual(beside(SHOWN_BY, '<p [appEnglish]="english(\'Official rulings\')">{{ t(on ? \'Official rulings\' : \'Related rulings\') }}</p>')
    .keys.map(found => found.text), ['Official rulings', 'Official rulings', 'Related rulings']);
  // A constant that a template hands to the lookup by a field's name is a table of texts from then on.
  REACHED.delete('planted/words.ts#NOTE');
  beside(SHOWN_BY, '<p [appEnglish]="english(NOTE.title)">{{ t(NOTE.title) }}</p>');
  assert.ok(REACHED.has('planted/words.ts#NOTE'));
  [...REACHED].filter(id => id.startsWith('planted')).forEach(id => REACHED.delete(id));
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

  // A text handed to the lookup by the name of its constant, by a helper of any name or by a parameter that is the lookup.
  const read = source => { const found = readCode('planted.ts', source); return { keys: found.keys.map(key => key.text), bare: found.bare.map(text => text.text) }; };
  const forget = () => [...REACHED].filter(id => id.startsWith('planted')).forEach(id => REACHED.delete(id));
  // Read twice, as the site's files are: what a constant is read as goes by what was seen handed to the lookup.
  const twice = source => { forget(); read(source); return read(source); };
  const LINES = 'const LINE = \'Edited for the site: {what}\'\nconst COUNT = { visits: \'Every visit is counted.\', views: \'Every page too.\' }\n';
  assert.deepEqual(read(LINES).bare, ['Edited for the site: {what}', 'Every visit is counted.', 'Every page too.']);
  assert.deepEqual(twice(LINES + 'const line = (words: (text: string) => string) => words(LINE)'),
    { keys: ['Edited for the site: {what}'], bare: ['Every visit is counted.', 'Every page too.'] });
  assert.deepEqual(twice(LINES + 'function line(count: Count, translate: (text: string) => string) { return translate(COUNT.visits) }'),
    { keys: ['Every visit is counted.', 'Every page too.'], bare: ['Edited for the site: {what}'] });
  assert.deepEqual(twice(LINES + 'function line(translate: (word: number) => string) { return translate(COUNT.visits) }').keys, [],
    'a parameter of another type is not the lookup');
  assert.deepEqual(twice(LINES + 'class Shown {\n  private translate = inject(TranslatePipe)\n  readonly line = LINE\n'
    + '  t(text: string) { return this.translate.transform(text) }\n'
    + '  heading() { return this.t(this.count ? COUNT.visits : \'May we count your visit?\') + this.t(this.line) + this.t(\'\') }\n}'),
  { keys: ['Edited for the site: {what}', 'Every visit is counted.', 'Every page too.', 'May we count your visit?'], bare: [] });
  forget();
  // What is asked of the page is no text.
  assert.deepEqual(read('link.setAttribute(\'rel\', \'noopener noreferrer\')').bare, []);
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

test('what is left outside the lookup is still there, and still outside the app where its reason says so', () => {
  for (const file of Object.keys(OUTSIDE_FILES)) assert.ok(EVERY_FILE.includes(file), `OUTSIDE_FILES names ${file}, which src/app no longer has`);
  const loads = EVERY_FILE.filter(file => file.endsWith('.ts') && /from '[^']*\/part-rule'/.test(read(file)));
  assert.deepEqual(loads, [], 'src/app/fan-art/part-rule.ts is left out because only tests load it');
  for (const id of Object.keys(TABLES_FROM_DATA)) {
    const [file, name] = id.split('#');
    assert.ok(constOf(file, name), `TABLES_FROM_DATA names ${id}, which is no constant of that file`);
  }
  for (const [file, [classes]] of Object.entries(MARKED_BY_THE_COMPONENT)) {
    const component = read(file.replace(/\.html$/, '.ts'));
    for (const name of classes) {
      assert.match(read(file), new RegExp(`class="${name}"`), `MARKED_BY_THE_COMPONENT names .${name}, which ${file} does not draw`);
      assert.match(component, new RegExp(`querySelectorAll\\('\\.${name}'\\)\\)\\s*markEnglish\\(`),
        `the component beside ${file} no longer marks .${name}, which the template cannot`);
    }
  }
  for (const [file, [count]] of Object.entries(PIPES_AS_WRITTEN))
    assert.equal([...read(file).replace(/<!--[\s\S]*?-->/g, '').matchAll(/\|\s*translate\b/g)].length, count,
      `PIPES_AS_WRITTEN allows ${count} uses of the pipe in ${file}`);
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
  for (const text of ['Official rulings', 'Appendix entry', 'Compatible bonus cards', 'brown power', 'beak pointing left', 'Close', 'WHEN ACTIVATED',
    'Base game', '{n} eggs', 'Hide official rulings', 'Created with 🖤 by {name}', '{pack} promo pack', 'Ruling source: {source}'])
    assert.ok(KEYS.has(text), `"${text}" is no longer among the texts handed to the lookup`);
  assert.ok(KEYS.size > 150, `${KEYS.size} texts`);
  for (const name of ['forest', 'point', 'no-food', 'beak_pointing_left', 'egg', 'wild'])
    assert.ok(SYMBOLS.includes(name), `"${name}" is no longer among the symbols: ${SYMBOLS.join(' ')}`);
  assert.equal(LANGUAGES.length, JSON.parse(read('i18n/languages.json')).length - 1, 'a language file for every language of the list but English');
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
// i18n/README.md tells translators where the site shows the rows that have no note of their own,
// in a table of runs of rows, "in the sheet's order". The rows come into a workbook in the order
// this test's reader finds them, so the order can change when the workbooks are made again, and
// the table then names a run that is none. A language file keeps the sheet's order.
test('the translators\' table of the rest of the site\'s words names runs of rows, one after the other as the sheet has them', () => {
  const notes = read('i18n/README.md');
  const table = notes.slice(notes.indexOf('#### The rest of the site\'s words')).split('\n').filter(line => line.startsWith('| `'));
  assert.ok(table.length > 10, `${table.length} lines of the table were read`);
  const sheet = Object.keys(other('de'));
  let last = null;
  for (const line of table) {
    const cell = line.slice(1, line.replace(/\\\|/g, '\u0000\u0000').indexOf('|', 1));
    const names = [...cell.matchAll(/`([^`]+)`/g)].map(([, name]) => name.replace(/\\\|/g, '|'));
    const places = names.map(name => sheet.indexOf(name));
    assert.ok(names.length >= 1 && names.length <= 2 && !places.includes(-1), `${cell.trim()}: no row of the Other sheet`);
    const [from, to] = [places[0], places[places.length - 1]];
    assert.ok(from <= to, `${cell.trim()}: the sheet has the second row before the first`);
    if (last !== null)
      assert.equal(from, last + 1, `${cell.trim()}: the run before it ends at "${sheet[last]}", and the next row of the sheet is "${sheet[last + 1]}"`);
    last = to;
  }
});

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
