// The site's languages are one list, i18n/languages.json, and every file that is named after a language
// goes by the codes in it: the workbook a translator fills in, the language file made from it, the
// species links, the flag in the language picker.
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

test('the workbooks, the language files, the species links and the flags are named by the list, and nothing else is', () => {
  assert.deepEqual(named('i18n', '.xlsx').filter(name => name !== 'template'), [...translated].sort(),
    'i18n/<code>.xlsx: one workbook for every language but English, beside the template')
  assert.deepEqual(named('src/assets/data/i18n', '.json'), [...translated].sort(),
    'src/assets/data/i18n/<code>.json: made from the workbooks by the language notebook')
  assert.deepEqual(named('src/assets/data/species', '.json'), [...codes].sort(),
    'src/assets/data/species/<code>.json: made by scripts/species/species-links.py')
})

// Every language has its flag. The picker draws it on its button and at the start of every row of its
// list (src/app/language-picker), from `assets/icons/i18n/<code>.webp`, so a language without the file
// is a broken picture there. The flags are the pictures the language select showed, 80px high and
// drawn 16px high; the `.jpg` beside each is its master and is not shipped.
// The folder can hold a flag before its language is in the list (scripts/flags/flags.json is the record
// of those, and test/flags.test.mjs holds every file of the folder to where it is from). Such a flag is
// no file of the site yet: a build ships a flag for every language of the list and for nothing else.
const FLAGS = 'src/assets/icons/i18n'

/** Whether `name`, a path inside src/assets, is one that the glob `pattern` of angular.json fits. */
const fits = (pattern, name) => new RegExp('^' + pattern.split('**/').map(part => part.split('**').map(piece =>
  piece.split('*').map(text => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')).join('(?:.*/)?') + '$').test(name)

test('every language has its flag, the picker draws it by the language\'s code, and every build ships it', () => {
  for (const { code, english } of languages) {
    const file = `${FLAGS}/${code}.webp`
    assert.ok(existsSync(join(root, file)), `${english} (${code}) has no flag: add ${file}, a WebP picture 80px high like the flags beside it. `
      + 'The language picker draws it on its button and in the language\'s row')
    const bytes = readFileSync(join(root, file))
    assert.ok(bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP', `${file} is not a WebP picture`)
  }
  const waiting = named(FLAGS, '.webp').filter(code => !codes.includes(code))

  // The picker names the flag in two places, each by the code of the language it stands for, with no
  // name of its own (the language's name stands beside it) and with its size.
  const template = readFileSync(join(root, 'src/app/language-picker/language-picker.component.html'), 'utf8')
  const drawn = [...template.matchAll(/<img\b[^>]*>/g)].map(match => match[0])
  assert.deepEqual(drawn.map(img => /\bsrc="assets\/icons\/i18n\/\{\{ ([\w.()]+) \}\}\.webp"/.exec(img)?.[1]), ['current().code', 'language.code'],
    'the picker draws a flag on its button, for the language in use, and one in a row, for the row\'s language')
  for (const img of drawn) {
    assert.match(img, /\balt=""/, `${img}: a flag has an empty alt`)
    assert.match(img, /\bwidth="\d+" height="\d+"/, `${img}: a flag has its width and its height, so that nothing moves when it arrives`)
  }

  // A build configuration replaces a list whole, so every list of copied assets has to take the flags.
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
  for (const copy of copies) {
    for (const code of codes) {
      const left = (copy.ignore ?? []).filter(pattern => fits(pattern, `icons/i18n/${code}.webp`))
      assert.deepEqual(left, [], `a build does not copy the flag of ${code}: this copy of src/assets leaves it out`)
    }
    // A build ships every flag it copies, and every visitor's service worker fetches it.
    for (const code of waiting) {
      assert.ok((copy.ignore ?? []).some(pattern => fits(pattern, `icons/i18n/${code}.webp`)),
        `a build copies ${FLAGS}/${code}.webp, the flag of no language of the list: leave it out of this copy of src/assets with the line "icons/i18n/${code}.*" until the language is in the list`)
    }
  }
  // The measure itself: it knows a pattern that leaves the flags out, and one that leaves out their masters only.
  assert.ok(fits('icons/i18n/**', 'icons/i18n/de.webp') && fits('**/*.webp', 'icons/i18n/de.webp') && fits('icons/*/de.webp', 'icons/i18n/de.webp'))
  assert.ok(!fits('**/*.jpg', 'icons/i18n/de.webp') && !fits('fonts/**', 'icons/i18n/de.webp') && !fits('icons/*.webp', 'icons/i18n/de.webp'))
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
