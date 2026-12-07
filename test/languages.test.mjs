// The site's languages are one list, i18n/languages.json, and every file that is named after a language
// goes by the codes in it: the workbook a translator fills in, the language file made from it, the
// species links, the flag in the select.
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

/** The names in `folder` that end in `ending`, without it. */
const named = (folder, ending) => readdirSync(join(root, folder))
  .filter(file => file.endsWith(ending)).map(file => file.slice(0, -ending.length)).sort()

test('every language has a code, its own name, its English name and a direction', () => {
  assert.ok(languages.length > 1)
  for (const language of languages) {
    assert.match(language.code, /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/, JSON.stringify(language))
    assert.ok(language.name?.trim() && language.english?.trim(), `${language.code} has no name`)
    assert.ok(['ltr', 'rtl'].includes(language.dir), `${language.code}: dir is ${language.dir}`)
    assert.deepEqual(Object.keys(language).filter(key => !['code', 'name', 'english', 'dir', 'formerly'].includes(key)), [],
      `${language.code} has a field the site does not read`)
  }
  assert.equal(new Set(codes).size, codes.length, 'a code is in the list twice')
  assert.ok(codes.includes('en'), 'English is a language of the list: it is the one the others fall back to')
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
  assert.deepEqual(named('src/assets/icons/i18n', '.webp'), [...codes].sort(),
    'src/assets/icons/i18n/<code>.webp: the flag the select shows')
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
