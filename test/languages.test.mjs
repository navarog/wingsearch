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
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const languages = JSON.parse(readFileSync(join(root, 'i18n/languages.json'), 'utf8'))
const codes = languages.map(language => language.code)
const translated = codes.filter(code => code !== 'en')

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

// The state of the list today, which a wave of translations changes one language at a time. Until a
// language ships, a visitor whose browser asks for it gets the English page with no line, as before.
test('today no language but English has shipped, so no first visit is shown or offered another language', () => {
  assert.deepEqual(languages.filter(language => language.state === 'shipped').map(language => language.code), ['en'])
  assert.deepEqual(languages.filter(language => language.read || language.offer).map(language => language.code), [])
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
