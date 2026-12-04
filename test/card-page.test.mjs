// The page of a card (src/app/bird-card/bird-card-detail) has two things that no spec in the
// browser can hold, because they are about files beside the app:
//
// - Its words. Every string the page hands to the translation is a row of the `Other` sheet in
//   every language's workbook, so a translator is shown it; and the fold's line on a phone,
//   "The card in words", is translated in all eleven.
// - Its plate. Where the site has a historical plate for a card, the page shows it at its end,
//   and asks for the picture only when it comes into view (page-plate.spec.ts). The service worker
//   must not fetch plates ahead of time either: they are a picture for each card, like the birds'
//   own, and are kept once a visit has shown them. The site has no plate yet, so this is held on
//   the addresses the page would ask for, with a stand-in pack of two cards.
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

// What the page draws its words with: `words('…')` in a template of the page, and the power's
// opening words, which the page takes from a table by the power's colour.
const TEMPLATES = [
  'src/app/bird-card/bird-card-detail/bird-card-detail.component.html',
  'src/app/bird-card/card-page-bar/card-page-bar.component.html',
  'src/app/bird-card/card-tiles/card-tiles.component.html',
  'src/app/page-plate/page-plate.component.html',
];
const wordsOf = file => [...read(file).matchAll(/words\('((?:[^'\\]|\\.)+)'\)/g)].map(([, text]) => text.replace(/\\'/g, '\''));
const powerTitles = [...read('src/app/store/card-words.ts').match(/POWER_TITLES[^=]*=\s*\{([^}]+)\}/)[1].matchAll(/'([A-Z ]+)'/g)].map(([, text]) => text);
const WORDS = [...new Set([...TEMPLATES.flatMap(wordsOf), ...powerTitles])];

test('the page takes its words from the translation, and the test finds them', () => {
  assert.ok(LANGUAGES.length === 11, `eleven languages beside English, found ${LANGUAGES.length}`);
  for (const word of ['The card in words', 'All cards', 'Points', 'Habitat', 'Food cost', 'Nest', 'Egg limit', 'Wingspan',
    'Beak direction', 'Continents', 'public domain', 'Scan on Wikimedia Commons', 'Also on the plate', 'WHEN ACTIVATED', 'GAME END'])
    assert.ok(WORDS.includes(word), `"${word}" is no longer among the page's words: ${WORDS.join(' | ')}`);
  // A word written into a template as plain text would be English for everyone. The headings the
  // dialog always had in English are the ones allowed to stay so.
  for (const file of TEMPLATES) {
    assert.doesNotMatch(read(file), /\|\s*translate\b/, `${file}: the pipe is pure and does not run again when the language file arrives; use words()`);
  }
});

test('every word of the page is a row of the Other sheet in every language', () => {
  const missing = [];
  for (const language of LANGUAGES) {
    const rows = other(language);
    for (const word of WORDS) if (!(word in rows)) missing.push(`${language}: "${word}"`);
  }
  assert.deepEqual(missing, [], 'add the row to the Other sheet of i18n/template.xlsx, run scripts/transform/sync-i18n-sheets.py, then the language notebook');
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
const service = read('src/app/page-plate/page-plates.service.ts');
const pack = service.match(/const PACK = '([^']+)'/)?.[1];
const pictureOf = id => '/' + service.match(/picture: id => `([^`]+)`/)[1].replace('${PACK}', pack).replace('${id}', id);
const credits = '/' + service.match(/credits: '([^']+)'/)[1];
// A stand-in pack of two cards: a bird and a hummingbird card.
const STAND_IN = [pictureOf(2), pictureOf(2000), credits];

test('the plate\'s addresses are the ones the test holds', () => {
  assert.equal(pack, 'plates');
  assert.deepEqual(STAND_IN, ['/assets/cards/birds-plates/2.webp', '/assets/cards/birds-plates/2000.webp', '/assets/data/plates.json']);
});

test('the service worker fetches no plate and no credit ahead of time, and keeps them once a visit has asked for them', () => {
  const { assetGroups } = JSON.parse(read('ngsw-config.json'));
  const ahead = assetGroups.filter(group => group.installMode === 'prefetch');
  const onRequest = assetGroups.filter(group => group.installMode === 'lazy');
  assert.ok(ahead.length && onRequest.length, 'ngsw-config.json has groups of both kinds');
  for (const file of STAND_IN) {
    for (const group of ahead)
      assert.equal(matcher(group.resources.files)(file), false, `the ${group.name} group would fetch ${file} for every visitor`);
    assert.ok(onRequest.some(group => matcher(group.resources.files)(file)), `no group keeps ${file} once it has been shown`);
  }
  // The control: the same reading does find what the worker fetches by itself.
  assert.ok(ahead.some(group => matcher(group.resources.files)('/assets/icons/png/point.webp')), 'the matcher finds nothing at all');
});
