// The site's languages are one list, i18n/languages.json, and every file that is named after a language
// goes by the codes in it: the workbook a translator fills in, the language file made from it, the
// species links.
//
//   npm run test:data
//
// A language's code is what `<html lang>` says, what `?lang=` and the `language` cookie hold and what the
// cards of that language are sorted by, so it has to be the code browsers know the language by. Danish
// was `dk` and Japanese `jp` for years: `dk` is Denmark and `jp` is Japan, and neither names a language,
// so a browser sorted both lists as if they were English. The old codes are still read (`formerly`)
// wherever a visitor may bring one, and name no file any more.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const languages = JSON.parse(readFileSync(join(root, 'i18n/languages.json'), 'utf8'))
const codes = languages.map(language => language.code)
const translated = codes.filter(code => code !== 'en')
/** What each language is today, by name (the file says what its fields mean). */
const today = JSON.parse(readFileSync(join(root, 'test/languages-today.json'), 'utf8'))

/** What the site reads of a language (src/app/store/languages.ts). */
const FIELDS = ['code', 'name', 'english', 'dir', 'formerly', 'state', 'edition', 'read', 'offer']

/** The names in `folder` that end in `ending`, without it. */
const named = (folder, ending) => readdirSync(join(root, folder))
  .filter(file => file.endsWith(ending)).map(file => file.slice(0, -ending.length)).sort()

test('every language has a code, its own name, its English name and a direction', () => {
  assert.ok(languages.length > 1)
  for (const language of languages) {
    assert.match(language.code, /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/, JSON.stringify(language))
    assert.ok(language.name?.trim() && language.english?.trim(), `${language.code} has no name`)
    assert.ok(['ltr', 'rtl'].includes(language.dir), `${language.code}: dir is ${language.dir}`)
    assert.deepEqual(Object.keys(language).filter(key => !FIELDS.includes(key)), [],
      `${language.code} has a field the site does not read`)
  }
  assert.equal(new Set(codes).size, codes.length, 'a code is in the list twice')
  assert.ok(codes.includes('en'), 'English is a language of the list: it is the one the others fall back to')
})

// What a first visit goes by (src/app/store/language-choice.ts). A language that has shipped is shown by
// itself to a visitor whose browser asks for it, where a printed edition or a reader stands behind it
// (`edition`, `read`), and is offered in one line otherwise. A language that is only listed is in the
// picker, tagged "partly translated", and the site never picks it.
test('every language says whether it has shipped, and what stands behind it is text', () => {
  for (const language of languages) {
    assert.ok(['shipped', 'listed'].includes(language.state), `${language.code}: state is ${language.state}`)
    for (const field of ['edition', 'read', 'offer']) {
      if (field in language) assert.ok(typeof language[field] === 'string' && language[field].trim(), `${language.code}: ${field} is empty`)
    }
    // The line that offers a language is drawn on an English page, where the language's own file is not
    // loaded: the sentence has to come with the list.
    const offered = language.state === 'shipped' && language.code !== 'en' && !language.edition && !language.read
    if (offered) assert.ok(language.offer, `${language.code} has shipped without an edition or a reader, so it is offered: it needs its sentence (offer)`)
  }
  assert.equal(languages.find(language => language.code === 'en').state, 'shipped', 'English is the language every other falls back to')
})

// The state of the list today, by name: test/languages-today.json says of every language but English
// what a visitor whose browser asks for it gets on a first visit, and the list has to say the same. A
// language changes its state in both, one language at a time, so a line of the list that is changed
// alone, by a slip or by a merge, fails here.
test('today each language is what test/languages-today.json says: shown by itself, offered, or only listed', () => {
  // What the list says of a language, by the rule of src/app/store/language-choice.ts.
  const firstVisit = language => language.state !== 'shipped' ? 'english' : language.edition || language.read ? 'shown' : 'offered'
  const byTheList = Object.fromEntries(languages.filter(language => language.code !== 'en').map(language => [language.code, firstVisit(language)]))
  const byName = Object.fromEntries(Object.entries(today.languages).map(([code, language]) => [code, language.firstVisit]))
  assert.deepEqual(byTheList, byName, 'i18n/languages.json and test/languages-today.json say another thing of a language')
  for (const [code, language] of Object.entries(today.languages)) {
    assert.ok(['shown', 'offered', 'english'].includes(language.firstVisit), `${code}: firstVisit is ${language.firstVisit}`)
    assert.equal(typeof language.machineTexts, 'boolean', `${code}: machineTexts says whether the language has a machine's texts`)
    assert.deepEqual(Object.keys(language).filter(key => !['firstVisit', 'machineTexts', 'noGlyph', 'heldBack'].includes(key)), [], `${code} says something no test reads`)
    // A language that is held back is only listed, though its texts are there, and says which cards hold it back.
    if (language.heldBack !== undefined) {
      assert.match(String(language.heldBack), /\(card \d+\)/, `${code}: heldBack names the cards that hold the language back`)
      assert.equal(language.firstVisit, 'english', `${code} is held back, so it is only listed`)
      assert.ok(language.machineTexts, `${code} is held back for texts that a translation run brought`)
    }
  }
  // A sentence that offers a language is drawn for a language that is offered and for no other, and
  // nobody is named as its reader who has not read it.
  for (const language of languages.filter(language => language.code !== 'en')) {
    if (byName[language.code] === 'offered') assert.ok(language.offer, `${language.code} is offered, so it has its sentence (offer)`)
    else assert.ok(!language.offer || today.languages[language.code].heldBack,
      `${language.code}: a language has its sentence (offer) while it is offered, and keeps it only while it is held back from that`)
    assert.ok(!language.read, `${language.code}: no person has read a language's texts for this list yet; say who and when in the same change as the test`)
  }
  // English is the language the site is written in: nobody is offered it, and nobody is named as its reader.
  const english = languages.find(language => language.code === 'en')
  assert.ok(!english.offer && !english.read, 'English has no sentence that offers it and no reader')
})

// What a language's built files hold has to be what the record says of it: a text that a machine
// translated is marked in the file (`m`), on a card's entry or on a row of the interface.
test('a language has a machine\'s texts exactly where test/languages-today.json says so, and then it has a rulings file', () => {
  for (const [code, language] of Object.entries(today.languages)) {
    const file = JSON.parse(readFileSync(join(root, `src/assets/data/i18n/${code}.json`), 'utf8'))
    const marked = [...Object.values(file.birds), ...Object.values(file.bonuses)].some(entry => entry.m?.length)
      || Object.values(file.other).some(row => row.m)
    assert.equal(marked, language.machineTexts, `${code}: its language file ${marked ? 'holds' : 'holds no'} text that a machine translated`)
    const rulings = existsSync(join(root, `src/assets/data/rulings/${code}.json`))
    assert.equal(!!file.parameters['Translated rulings']?.Value, rulings, `${code}: the language file says that there is a rulings file exactly when there is one`)
    if (rulings) assert.ok(language.machineTexts, `${code} has a rulings file, and every translated ruling of the site is a machine's today`)
  }
})

// The footer's sentence that the site is no official app of the publisher's is said in English in
// every language: it is a row of every language file, and no file has a text for it. A translation
// run leaves it as it is written, and a file that gains a text for it fails here, so that saying it
// in another language is a decision and no slip of a run or of a workbook.
const NOT_OFFICIAL = 'This is not an official Stonemaier Games app and has no official connection to Wingspan'
test('the sentence that the site is no official app is English in every language file', () => {
  assert.ok(readFileSync(join(root, 'src/app/app.component.html'), 'utf8').includes(`appWords="${NOT_OFFICIAL}"`), 'the footer says the sentence')
  const others = languages.filter(language => language.code !== 'en')
  assert.ok(others.length > 0)
  for (const { code } of others) {
    const { other } = JSON.parse(readFileSync(join(root, `src/assets/data/i18n/${code}.json`), 'utf8'))
    assert.ok(NOT_OFFICIAL in other, `${code}: the sentence is a row of the language file`)
    assert.equal(other[NOT_OFFICIAL].Translated ?? null, null, `${code}: the language file has a text for the sentence, which the site says in English in every language`)
    assert.ok(!other[NOT_OFFICIAL].m, `${code}: the row is marked as a machine's text`)
  }
})

test('every code is one a browser knows the language by', () => {
  for (const code of codes) {
    assert.deepEqual(Intl.getCanonicalLocales(code), [code], `${code} is not written the way the tag is`)
    // A code that names no language (`dk`, `jp`) is not in what Intl has data for, and text in it is
    // sorted, hyphenated and read aloud as the browser's default language.
    assert.deepEqual(Intl.Collator.supportedLocalesOf([code]), [code], `no browser sorts by "${code}"`)
    assert.deepEqual(Intl.DisplayNames.supportedLocalesOf([code]), [code], `no browser has a name for "${code}"`)
  }
})

test('the English name of a language is the one its code has', () => {
  const names = new Intl.DisplayNames(['en'], { type: 'language' })
  for (const language of languages)
    assert.equal(names.of(language.code), language.english, language.code)
})

test('a code the site once used names no language of today, and one language only', () => {
  const former = languages.flatMap(language => language.formerly ?? [])
  assert.equal(new Set(former).size, former.length, 'a former code stands for two languages')
  for (const code of former) {
    assert.ok(!codes.includes(code), `${code} is a language of the list and a former code of another`)
    assert.equal(code, code.toLowerCase().trim(), `${code}: a former code is compared in lower case`)
  }
  // The two the site had. Taking one out breaks every link and every cookie written with it.
  assert.deepEqual(languages.find(language => language.code === 'da').formerly, ['dk'])
  assert.deepEqual(languages.find(language => language.code === 'ja').formerly, ['jp'])
})

test('the workbooks, the language files and the species links are named by the list, and nothing else is', () => {
  assert.deepEqual(named('i18n', '.xlsx').filter(name => name !== 'template'), [...translated].sort(),
    'i18n/<code>.xlsx: one workbook for every language but English, beside the template')
  assert.deepEqual(named('src/assets/data/i18n', '.json'), [...translated].sort(),
    'src/assets/data/i18n/<code>.json: made from the workbooks by the language notebook')
  assert.deepEqual(named('src/assets/data/species', '.json'), [...codes].sort(),
    'src/assets/data/species/<code>.json: made by scripts/species/species-links.py')
})

// A flag stands for a country, and a language is not one: the picker names a language in its own
// letters and draws no flag. The pictures the select used to show (src/assets/icons/i18n) are still
// in the repository, for the twelve languages the select listed, and no build ships them. So a language
// that joins the list needs no flag, and a flag that is drawn again fails here.
test('no flag is drawn for a language, and none is shipped', () => {
  const walk = folder => readdirSync(join(root, folder), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(join(folder, entry.name)) : [join(folder, entry.name)])
  const names = walk('src').filter(name => !name.startsWith(join('src', 'assets')) && /\.(ts|html|s?css)$/.test(name))
    .filter(name => /icons\/i18n/.test(readFileSync(join(root, name), 'utf8')))
  assert.deepEqual(names, [], 'a file of the site names a flag: the picker shows a language by its name')

  // A build configuration replaces a list whole, so every list of copied assets has to leave them out.
  const copies = []
  const look = value => {
    if (Array.isArray(value)) value.forEach(look)
    else if (value && typeof value === 'object') {
      if (value.glob === '**/*' && value.input === 'src/assets') copies.push(value)
      Object.values(value).forEach(look)
    }
  }
  look(JSON.parse(readFileSync(join(root, 'angular.json'), 'utf8')))
  assert.ok(copies.length >= 2, 'the copies of src/assets were not found in angular.json')
  for (const copy of copies)
    assert.ok(copy.ignore?.includes('icons/i18n/**'), 'a build copies the flags: leave icons/i18n/** out of this copy of src/assets')
})

test('the app has no list of languages of its own', () => {
  // The select, the address and the cookie read src/app/store/languages.ts, which reads the list. A
  // second list in the app is how a language gets a file and no entry in the select, or the other way.
  const own = readFileSync(join(root, 'src/app/store/languages.ts'), 'utf8')
  assert.match(own, /from '\.\.\/\.\.\/\.\.\/i18n\/languages\.json'/)

  const walk = folder => readdirSync(join(root, folder), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(join(folder, entry.name)) : [join(folder, entry.name)])
  const others = codes.filter(code => code !== 'en')
  const lists = []
  const read = walk('src/app').filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts') && !name.endsWith('store/languages.ts'))
  for (const file of read) {
    // Three or more of the codes as quoted words on one line is a list of languages.
    readFileSync(join(root, file), 'utf8').split('\n').forEach((line, at) => {
      const quoted = [...line.matchAll(/['"`]([a-z]{2})['"`]/g)].map(match => match[1])
      if (new Set(quoted.filter(word => others.includes(word))).size >= 3)
        lists.push(`${file}:${at + 1}`)
    })
  }
  assert.deepEqual(lists, [], 'a list of language codes outside i18n/languages.json')
})
