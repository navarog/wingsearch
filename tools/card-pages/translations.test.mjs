// Checks, in a real production build, the workbooks of every text of a language that the site
// serves to readers. Run after `npm run build-pages`, with the other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// scripts/i18n/sheets.mjs writes them as the build's last step, translations/<code>.xlsx, one for
// every language of i18n/languages.json but English. A reader fetches one by a button of the site
// ("All texts in this language as a spreadsheet"), and nobody is sent one otherwise. So:
//
//   1. the folder holds a workbook for every such language and nothing else;
//   2. each is, byte for byte, what the maker makes of the repository's memories;
//   3. its rows are the texts of the language file this build serves, as many and each once;
//   4. the service worker's list names none, no group of it reaches one, and the worker leaves a
//      request for one to the network: it does not answer it with the page;
//   5. no page of the build and no stylesheet names one, and the site's scripts hold the folder
//      and no language's file: the address is put together when the button is pressed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ABOUT, SERVED_FOLDER, run, servedLanguages } from '../../scripts/i18n/sheets.mjs'
import { Memory } from '../../scripts/i18n/memory.mjs'
import { FLAGS, places } from '../../scripts/i18n/site.mjs'
import { readWorkbook, table } from '../../scripts/i18n/workbook.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))
const read = path => readFileSync(join(dist, path), 'utf8')

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

const languages = servedLanguages(places(root))
const folder = join(dist, SERVED_FOLDER)
const base = read('index.html').match(/<base href="([^"]*)">/)[1]

test('the build has a workbook for every language of the list but English, and the folder holds nothing else', () => {
  assert.ok(existsSync(folder), `no ${SERVED_FOLDER}/ in the build; scripts/i18n/sheets.mjs did not run`)
  assert.ok(languages.length > 0)
  assert.deepEqual(readdirSync(folder).sort(), languages.map(language => `${language.code}.xlsx`).sort())
})

test('each workbook is, byte for byte, the one the maker makes of the repository\'s memories', () => {
  const { result, strangers } = run({ at: places(root), out: folder, check: true })
  assert.deepEqual(strangers, [])
  assert.deepEqual(Object.entries(result).filter(([, made]) => !made.same).map(([code]) => code), [], 'workbooks that are not the ones made here')
  // What the build adds for them, said where the test runs.
  const bytes = Object.values(result).map(made => made.bytes)
  console.log(`translations/: ${bytes.length} workbooks, ${bytes.reduce((sum, one) => sum + one, 0)} bytes in all, the largest ${Math.max(...bytes)}`)
  for (const { code } of languages) assert.equal(statSync(join(folder, `${code}.xlsx`)).size, result[code].bytes)
})

test('a workbook\'s rows are the texts of the language file this build serves: as many, and each text once', () => {
  for (const { code } of languages) {
    const file = JSON.parse(read(join('assets', 'data', 'i18n', `${code}.json`)))
    // A flag that the language's memory has no line for is the English card's and no text of the language: the builder
    // gives a bird that the translators' workbook says nothing of the flags of its English card.
    const memory = Memory.load(join(places(root).memories, `${code}.jsonl`))
    const ofTheEnglishCard = (part, entry, field) => {
      if (part !== 'birds' || !FLAGS.includes(field)) return false
      const line = memory.get('flag', field, entry['English name'])
      return !line || Boolean(line.orphan)
    }
    // The texts of the build's file, counted here: every field of a card or a goal that holds one, and every translated word of the site.
    const texts = [
      ...['birds', 'bonuses', 'goals'].flatMap(part => Object.entries(file[part]).flatMap(([id, entry]) => Object.entries(entry)
        .filter(([field, value]) => !['English name', 'm', 'c', 'o'].includes(field) && value !== null && !ofTheEnglishCard(part, entry, field))
        .map(([field, value]) => JSON.stringify([part, Number(id), field, value])))),
      ...Object.entries(file.other).filter(([, entry]) => entry.Translated !== null).map(([label, entry]) => JSON.stringify(['other', label, entry.Translated])),
    ]
    const book = readWorkbook(readFileSync(join(folder, `${code}.xlsx`)))
    assert.equal([...book.keys()][0], ABOUT, code)
    const part = { Birds: 'birds', Bonuses: 'bonuses', Goals: 'goals' }
    const rows = [...book.keys()].filter(name => name !== ABOUT && name !== 'Rulings').flatMap(name => table(book, name).rows
      .map(row => JSON.stringify(name === 'Other' ? ['other', row.English, row.Translation] : [part[name], row.Id, row.Text, row.Translation])))
    assert.ok(texts.length > 0, code)
    assert.equal(new Set(rows).size, rows.length, `${code}: no two rows are one text`)
    assert.deepEqual([...rows].sort(), [...texts].sort(), `${code}: the rows and the texts of assets/data/i18n/${code}.json`)
  }
})

test('the service worker names no workbook, reaches none by a group, and leaves a request for one to the network', () => {
  const ngsw = JSON.parse(read('ngsw.json'))
  const address = code => `${base}${SERVED_FOLDER}/${code}.xlsx`
  const listed = [...Object.keys(ngsw.hashTable), ...ngsw.assetGroups.flatMap(group => group.urls)]
  assert.ok(listed.some(url => url.endsWith('/index.html')), 'the list is the worker\'s')
  assert.deepEqual(listed.filter(url => url.includes(`/${SERVED_FOLDER}/`) || /\.xlsx$/.test(url)), [])
  for (const { code } of languages) {
    for (const group of ngsw.assetGroups)
      assert.deepEqual(group.patterns.filter(pattern => new RegExp(pattern).test(address(code))), [], `the worker's group ${group.name} reaches ${address(code)}`)
    for (const group of ngsw.dataGroups ?? [])
      assert.deepEqual(group.patterns.filter(pattern => new RegExp(pattern).test(address(code))), [], `the worker's data group ${group.name} reaches ${address(code)}`)
    // An address the worker takes for a page is answered with index.html: a workbook's is none.
    const navigable = ngsw.navigationUrls.every(({ positive, regex }) => new RegExp(regex).test(address(code)) === positive)
    assert.equal(navigable, false, `${address(code)} would be answered with the page`)
  }
  // The reading is held to addresses the worker is known to have: a language file is a file of its list, and a plate is reached by a data group.
  assert.ok(listed.includes(`${base}assets/data/i18n/${languages[0].code}.json`))
  assert.ok((ngsw.dataGroups ?? []).some(group => group.patterns.some(pattern => new RegExp(pattern).test(`${base}assets/cards/birds-plates/12.webp`))))
})

test('no page and no stylesheet of the build names a workbook, and no script holds the address of one', () => {
  const pages = ['index.html', '404.html', 'rulings.html', 'birdle.html', ...readdirSync(join(dist, 'card')).map(file => join('card', file))]
  assert.ok(pages.length > 800, `only ${pages.length} pages found`)
  for (const page of pages) assert.doesNotMatch(read(page), new RegExp(`\\.xlsx|/?${SERVED_FOLDER}/`), page)
  assert.doesNotMatch(read('sitemap.xml'), new RegExp(`\\.xlsx|/${SERVED_FOLDER}/`))
  for (const sheet of readdirSync(dist).filter(name => name.endsWith('.css'))) assert.doesNotMatch(read(sheet), /\.xlsx/, sheet)
  // The app knows the folder and the kind of file, and puts a language's code between them when the button is pressed.
  const scripts = readdirSync(dist).filter(name => name.endsWith('.js'))
  const knowing = scripts.filter(name => read(name).includes(`"${SERVED_FOLDER}"`) && read(name).includes('.xlsx'))
  assert.equal(knowing.length, 1, `the folder and the kind of file are named in one script: ${knowing}`)
  for (const name of scripts)
    for (const { code } of languages)
      assert.ok(!read(name).includes(`${SERVED_FOLDER}/${code}.xlsx`), `${name} holds the address of ${code}.xlsx`)
})
