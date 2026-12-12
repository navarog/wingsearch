// The page of a card (src/app/bird-card/bird-card-detail) has three things that no spec in the
// browser can hold, because they are about files beside the app:
//
// - Its words. Every string the page hands to the translation is a row of the `Other` sheet in
//   every language's workbook, so a translator is shown it; and the line of the fold over what the
//   card says, "The card in words", is translated in all eleven. The bar hands over one, the name
//   of its cross, and the sign of a page that waits one, its line.
// - Its plate. Where the site has a historical plate for a card, the page shows it to every
//   visitor, whatever they chose for the cards, and asks for the picture only when it comes into
//   view (page-plate.spec.ts). The service worker must not fetch plates ahead of time either: they
//   are a picture for each card, like the birds' own, and are kept once a visit has shown them.
//   This is held on the addresses the page asks for, for a bird and a hummingbird card. The words
//   of a plate's credit are rows that come with the plates: they are asked for while the site has
//   one.
// - Its inks. A component's stylesheet cannot read another's, so each part of the page writes the
//   page's colours and its measure again. Each is held to the page's value here.
// Run with `npm run test:data`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));
const other = language => JSON.parse(read(`src/assets/data/i18n/${language}.json`)).other;

// ---- the words ----

// What the page draws its words with: a text a template of the page hands to the lookup
// (`appWords="…"` and the other ways of src/app/words.directive.ts, or `words('…')`), the power's
// opening words, which the page takes from a table by the power's colour, and the line of the sign
// a page shows while it waits, which the sign takes from a constant.
const BAR = 'src/app/bird-card/card-page-bar/card-page-bar.component.html';
const SIGN = 'src/app/bird-card/card-page-sign/card-page-sign.component.html';
const TEMPLATES = [
  'src/app/bird-card/bird-card-detail/bird-card-detail.component.html',
  BAR,
  SIGN,
  'src/app/bird-card/card-tiles/card-tiles.component.html',
  // The line about the beak of a bird's Fan Art Pack card, under the fold over what the card says.
  'src/app/bird-card/pack-beak/pack-beak.component.html',
  // The "Fan art" part.
  'src/app/fan-art/fan-art.component.html',
];
const PLATE_TEMPLATE = 'src/app/page-plate/page-plate.component.html';
const wordsOf = file => [
  ...[...read(file).matchAll(/words\('((?:[^'\\]|\\.)+)'\)/g)].map(([, text]) => text.replace(/\\'/g, '\'')),
  ...[...read(file).matchAll(/\sapp(?:Words|Alt|Label|Tip|Sentence)="([^"]+)"/g)].map(([, text]) => text),
];
const powerTitles = [...read('src/app/store/card-words.ts').match(/POWER_TITLES[^=]*=\s*\{([^}]+)\}/)[1].matchAll(/'([A-Z ]+)'/g)].map(([, text]) => text);
const signLine = read('src/app/bird-card/card-page-sign/card-page-sign.component.ts').match(/export const LOADING = '((?:[^'\\]|\\.)+)'/)?.[1];
const WORDS = [...new Set([...TEMPLATES.flatMap(wordsOf), ...powerTitles, signLine])];

// The words of a plate's credit: the ones its template hands over, and the grounds, which it takes
// from a table whose texts are marked `phrase('…')`.
const plateService = read('src/app/plates/plates.service.ts');
const grounds = [...plateService.match(/GROUND_TEXT[^=]*=\s*\{([\s\S]+?)\n\}/)[1].matchAll(/:\s*(?:phrase\()?((?:'(?:[^'\\]|\\.)*'\s*\+?\s*)+)/g)]
  .map(([, joined]) => [...joined.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(([, part]) => part).join(''));
// And the six sentences a ground can have after it, which the credit takes from six constants.
const facts = [...plateService.matchAll(/export const (?:RIGHTS_NONE|RIGHTS_NOTICE|ARTIST_DIED|NAME_OF_ANOTHER|PRINTED_NAME|SHOWS_FEMALE) = (?:phrase\()?'((?:[^'\\]|\\.)+)'/g)]
  .map(([, text]) => text);
// And the sentences of a credit's notes, which say what is not known of a plate and how a name is tied, from their
// constants. Some have an apostrophe, which the code writes with a backslash before it.
const notes = [...plateService.matchAll(/export const NOTE_[A-Z_]+ =\s+phrase\('((?:[^'\\]|\\.)+)'\)/g)].map(([, text]) => text.replace(/\\(.)/g, '$1'));
const PLATE_WORDS = [...new Set([...wordsOf(PLATE_TEMPLATE), ...grounds, ...facts, ...notes])];
// Whether the site has plates: the entry of extra-assets.json the page reads.
const hasPlates = 'plates' in JSON.parse(read('src/assets/data/extra-assets.json'));

test('the page takes its words from the translation, and the test finds them', () => {
  assert.ok(LANGUAGES.length === 11, `eleven languages beside English, found ${LANGUAGES.length}`);
  for (const word of ['The card in words', 'Close', 'Loading…', 'Beak direction', 'Neither', 'Fan Art card', 'Regular card',
    'The beak filter uses the regular card.', 'Fan art', 'No fan art for this bird yet.', 'WHEN ACTIVATED', 'GAME END'])
    assert.ok(WORDS.includes(word), `"${word}" is no longer among the page's words: ${WORDS.join(' | ')}`);
  for (const word of ['Source', 'Also on the plate', 'Public domain: the artist died more than 100 years ago',
    'Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago'])
    assert.ok(PLATE_WORDS.includes(word), `"${word}" is no longer among the words of a plate's credit: ${PLATE_WORDS.join(' | ')}`);
  assert.equal(grounds.length, 7, `the seven grounds: ${grounds.join(' | ')}`);
  assert.deepEqual(facts, ['The source states no rights in its record of the book.',
    'The source notes a copyright of {year} in its record of the book and says nothing else about rights.', '{artist} died in {year}.',
    'The book names this bird {name}, a name that was first given to another bird.', 'The plate names this bird {name}.',
    'The plate shows the female.'],
    'the six sentences a ground can have after it');
  assert.deepEqual(notes, ['The page of this plate says that it shows another bird than this card\'s: {bird}.',
    'The scan ends before the bird does, and what is beyond its edge is not shown: {part}.',
    'The plate shows the female alone, which was read from her plumage because neither the plate nor its page says so.',
    'The print names its maker in a line that could not be read for certain, so the credit names the {role} its page gives.',
    'The plate letters this bird {name}, a name that Wikispecies, which volunteers write, lists for this card\'s bird.',
    'The plate letters this bird {name}, and the page of this plate gives it this card\'s scientific name.',
    'The plate letters this bird {name}, and only a category of the page of this plate ties it to this card\'s bird.',
    'The plate letters this bird {name}, and its own book also gives it this card\'s scientific name.',
    'The plate bears no name. Its book names the bird {name}, which Wikispecies, written by volunteers, lists for this card\'s bird.'],
    'the nine sentences of a credit\'s notes');
  // A word written into a template as plain text would be English for everyone
  // (test/interface-words.test.mjs holds every template to that; this holds the page's to the pipe).
  for (const file of [...TEMPLATES, PLATE_TEMPLATE]) {
    assert.doesNotMatch(read(file), /\|\s*translate\b/, `${file}: the pipe is pure and does not run again when the language file arrives; say it with appWords`);
  }
});

// The bar has one control, the cross, and one word, its name for a screen reader. The ways back it
// used to have are gone, words and all: "All cards" is still a row, because the daily puzzle's
// page has a link of that name; "Back to the question" is a row that no page shows any more, and
// it stays in the sheets; and "Back to {name}", which read "Back to Birdle" on a card that was
// opened from the puzzle, was a row that nothing else read, so it is taken out of every workbook
// and every language file (scripts/card-page/strings.py), and nothing the site is built from may
// ask for it again.
test('the bar hands over the name of its cross and no other word', () => {
  assert.deepEqual(wordsOf(BAR), ['Close']);
  const plain = read(BAR).replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '').replace(/\{\{[\s\S]*?\}\}/g, '');
  assert.equal(plain.replace(/\s+/g, ''), '×', 'what the bar\'s template prints beside the card\'s name is the cross');
  for (const file of TEMPLATES)
    assert.doesNotMatch(read(file).replace(/<!--[\s\S]*?-->/g, ''), /All cards|Back to/, `${file} still has a way back in words`);
});

test('the row of the way back from the puzzle is gone from every language file, and from what the site is built from', () => {
  const GONE = 'Back to {name}';
  assert.match(read('scripts/card-page/strings.py'), /^GONE = \['Back to \{name\}'\]$/m, 'the row scripts/card-page/strings.py takes out');
  for (const language of LANGUAGES)
    assert.ok(!(GONE in other(language)), `${language}.json has the row "${GONE}" again: run scripts/card-page/strings.py`);
  // Every file under src/app, the specs left out: a spec may say what is gone.
  const files = fs.readdirSync(path.join(root, 'src/app'), { recursive: true })
    .filter(file => /\.(ts|html)$/.test(file) && !/\.spec\.ts$/.test(file)).map(file => `src/app/${file}`);
  assert.ok(files.length > 100, `the files of the app, found ${files.length}`);
  for (const file of files) assert.ok(!read(file).includes(GONE), `${file} asks for "${GONE}", which has no row`);
});

// The sign's line is the one string this page added to the sheets. It is drawn while the page
// waits, which on a card's own address is before the language file can be here, so it is read
// through the component and not through the pipe; and a screen reader is told it, so it is a text
// of the page like any other.
test('the sign of a page that waits has its line from the translation, and no other word', () => {
  assert.equal(signLine, 'Loading…');
  const template = read(SIGN).replace(/<!--[\s\S]*?-->/g, '');
  assert.match(template, /\{\{\s*loading\s*\}\}/, 'the sign draws its line from the component\'s `loading`');
  const plain = template.replace(/<[^>]*>/g, '').replace(/\{\{[\s\S]*?\}\}/g, '');
  assert.doesNotMatch(plain, /\p{L}/u, `a word written into the sign's template: ${plain.replace(/\s+/g, ' ').trim()}`);
});

// The tiles are the card's symbols and numbers. The site has no translated word for what they are,
// so a word under a tile would be English in every language until someone translates it: the two
// they hand over are rows the sheets had before the page, read out for a beak that faces neither way.
// The row under them is the card's power in the card's own words: its text from the card, and the
// words that open it from the table of the five kinds, which the card itself is drawn with.
test('the tiles add no word of their own', () => {
  const tiles = 'src/app/bird-card/card-tiles/card-tiles.component.html';
  assert.deepEqual(wordsOf(tiles).sort(), ['Beak direction', 'Neither']);
  assert.match(read(tiles), /\{\{powerTitle\}\}/, 'the power\'s row no longer opens with the words of its kind');
  assert.match(read('src/app/bird-card/card-tiles/card-tiles.component.ts'), /this\.words\(POWER_TITLES\[this\.card\.Color\]\)/,
    'the words that open the power are no longer the table\'s, read through words()');
  // Nothing written between the tags either: what is left of the template without its tags, its
  // comments and its `{{ }}` and `@` blocks has no letter in it.
  const plain = read(tiles).replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '').replace(/\{\{[\s\S]*?\}\}/g, '')
    .replace(/@(?:if|else|for)\b[^{]*\{|\}/g, '');
  assert.doesNotMatch(plain, /\p{L}/u, `a word written into the tiles' template: ${plain.replace(/\s+/g, ' ').trim()}`);
});

test('every word of the page is a row of the Other sheet in every language', () => {
  const missing = [];
  for (const language of LANGUAGES) {
    const rows = other(language);
    for (const word of WORDS) if (!(word in rows)) missing.push(`${language}: "${word}"`);
  }
  assert.deepEqual(missing, [], 'for the sign\'s line run scripts/card-page/strings.py; for another word add the row to the Other sheet of '
    + 'i18n/template.xlsx, run scripts/transform/sync-i18n-sheets.py, then the language notebook');
});

// The site has no plate until the pack arrives, and the pack brings these rows with it: the same
// words are what its own credit is written in. Until then nobody is shown them, and a row here
// would be a second copy of the pack's. From the day the site has a plate, they have to be rows.
test('the words of a plate\'s credit are rows of the Other sheet once the site has plates', { skip: !hasPlates && 'the site has no plates' }, () => {
  const missing = [];
  for (const language of LANGUAGES) {
    const rows = other(language);
    for (const word of PLATE_WORDS) if (!(word in rows)) missing.push(`${language}: "${word}"`);
  }
  assert.deepEqual(missing, [], 'the plates are there and these words of their credit on a card\'s page have no row');
});

test('the fold\'s line is translated in all eleven languages', () => {
  const lines = Object.fromEntries(LANGUAGES.map(language => [language, other(language)['The card in words']?.Translated ?? null]));
  for (const [language, line] of Object.entries(lines)) {
    assert.ok(line && line.trim(), `${language} has no translation of "The card in words"`);
    assert.notEqual(line, 'The card in words', `${language} repeats the English line`);
  }
  assert.equal(new Set(Object.values(lines)).size, LANGUAGES.length, 'two languages share one line');
});

// ---- the plate ----

// `**` is any number of folders, `*` any run of characters inside one name, `?` one character; a
// pattern that begins with `!` takes files out again, in the order written. This is how Angular's
// builder reads ngsw-config.json (@angular/service-worker/config: globToRegex).
function patternToRegex(glob) {
  const parts = glob.split('/');
  const name = part => part.replace(/[.+^${}()|[\]\\*?]/g, m => m === '*' ? '[^/]*' : m === '?' ? '[^/]' : `\\${m}`);
  return new RegExp('^' + parts.map((part, i) => {
    const last = i === parts.length - 1;
    if (part === '**') return last ? '.*' : '(?:.+\\/)?';
    return name(part) + (last ? '' : '\\/');
  }).join('') + '$');
}
const matcher = patterns => file => patterns.reduce((is, p) =>
  p.startsWith('!') ? is && !patternToRegex(p.slice(1)).test(file) : is || patternToRegex(p).test(file), false);

// The addresses the page asks for, read from the one place that writes them.
const service = plateService;
const pack = read('src/app/store/asset-packs.ts').match(/export const PLATES = '([^']+)'/)?.[1];
const pictureOf = id => '/' + service.match(/picture: id => `([^`]+)`/)[1].replace('${PLATES}', pack).replace('${id}', id);
const credits = '/' + service.match(/credits: '([^']+)'/)[1];
// A stand-in pack of two cards: a bird and a hummingbird card.
const STAND_IN = [pictureOf(2), pictureOf(2000), credits];

test('the plate\'s addresses are the ones the test holds', () => {
  assert.equal(pack, 'plates');
  assert.deepEqual(STAND_IN, ['/assets/cards/birds-plates/2.webp', '/assets/cards/birds-plates/2000.webp', '/assets/data/plates.json']);
});

// "Kept" is one of two things. A group of files the worker fetches on request (`lazy`) keeps a file
// once a request for it has passed through the worker, and lists every file with its hash in
// ngsw.json, which every visitor's worker downloads. A data group keeps an answer as it is seen and
// lists nothing. The plates' pictures are a data group for that reason (a line for each of several
// hundred pictures that most visitors never ask for), and must then be in no group of files, or
// the lines would be there all the same.
test('the service worker fetches no plate and no credit ahead of time, and keeps them once a visit has asked for them', () => {
  const { assetGroups, dataGroups = [] } = JSON.parse(read('ngsw-config.json'));
  const ahead = assetGroups.filter(group => group.installMode === 'prefetch');
  const onRequest = assetGroups.filter(group => group.installMode === 'lazy');
  assert.ok(ahead.length && onRequest.length, 'ngsw-config.json has groups of both kinds');
  for (const file of STAND_IN) {
    for (const group of ahead)
      assert.equal(matcher(group.resources.files)(file), false, `the ${group.name} group would fetch ${file} for every visitor`);
    const asFile = onRequest.some(group => matcher(group.resources.files)(file));
    const asData = dataGroups.some(group => matcher(group.urls)(file));
    assert.ok(asFile || asData, `no group keeps ${file} once it has been shown`);
    assert.ok(!(asFile && asData), `${file} is in a group of files and in a data group: the first answers, and lists it in ngsw.json`);
  }
  // The pictures are kept as data, the file of credits as a file: one line in ngsw.json, not hundreds.
  assert.ok(dataGroups.some(group => matcher(group.urls)(STAND_IN[0])), 'the plates\' pictures are no longer a data group');
  assert.ok(onRequest.some(group => matcher(group.resources.files)(credits)), 'the file of credits is no longer kept as a file');
  // The control: the same reading does find what the worker fetches by itself.
  assert.ok(ahead.some(group => matcher(group.resources.files)('/assets/icons/png/point.webp')), 'the matcher finds nothing at all');
});

// ---- the inks ----

// The parts of the page are components with stylesheets of their own, and each names the colours it
// sets its text in, and how wide a block of text gets, as the page's stylesheet does: `$ink`, `$soft`
// and the others. The values are written again in each, so a colour of the page that is changed is
// changed in one place and stays in the others, as the bird side's soft brown did (test/bird-side.test.mjs
// holds that part). The line about the beak of a Fan Art Pack card and the "Fan art" part are two
// more copies.
test('what a part of the page names as the page\'s stylesheet does has the page\'s value', () => {
  const named = file => Object.fromEntries([...read(file).matchAll(/^\$([a-z-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value.trim()]));
  const page = named('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss');
  assert.deepEqual([page.ink, page.soft, page.measure], ['#4a4139', '#73675d', '540px'], 'the test reads the page\'s names');
  const PARTS = {
    'src/app/bird-card/pack-beak/pack-beak.component.scss': ['ink', 'soft', 'measure'],
    'src/app/fan-art/fan-art.component.scss': ['ink', 'soft', 'line', 'link', 'measure'],
    'src/app/bird-card/card-tiles/card-tiles.component.scss': ['paper', 'line'],
    'src/app/bird-card/card-page-bar/card-page-bar.component.scss': ['ink', 'line'],
    'src/app/bonus-card/bonus-strip/bonus-strip.component.scss': ['paper', 'soft'],
  };
  for (const [file, names] of Object.entries(PARTS)) {
    const part = named(file);
    const shared = Object.keys(part).filter(name => name in page);
    assert.deepEqual(shared, names, `${file}: what it names as the page does`);
    assert.deepEqual(Object.fromEntries(shared.map(name => [name, part[name]])), Object.fromEntries(shared.map(name => [name, page[name]])), file);
  }
});
