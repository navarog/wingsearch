// The display a visitor starts with is the historical plates: a card that has a plate shows it, a
// card without one keeps its silhouette, and what a visitor chose themselves stays. The Karma specs
// hold who is shown what (src/app/store/default-display.spec.ts). These are the things about it
// that are about files beside the app:
//
// - Its words. The footer has one line about the painted birds, which is a row of the `Other`
//   sheet in every workbook and every language file, so that a translator is shown it. The title
//   the pack's note used to have spoke of a hidden pack; the "Bird display" list is in plain sight
//   now, the note is headed by the chosen pack's name, and the old title's row is taken out of
//   every workbook and every language file (scripts/bird-display/strings.py).
// - The way to the choice. The "Bird display" select was drawn only while the search text was the
//   word `images`. Its template now asks the search text for nothing.
// - The link previews. They show the silhouettes whatever the site starts with: the renderer says
//   so with the cookie a visitor's own choice of the silhouettes is stored in.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readWorkbook, table } from '../scripts/i18n/workbook.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(file => file.endsWith('.json')).map(file => file.replace('.json', ''))
const WORKBOOKS = fs.readdirSync(path.join(root, 'i18n')).filter(file => file.endsWith('.xlsx')).sort()
const other = language => JSON.parse(read(`src/assets/data/i18n/${language}.json`)).other
/** The English texts of a workbook's `Other` sheet, in the sheet's order. */
const rowsOf = workbook => table(readWorkbook(fs.readFileSync(path.join(root, 'i18n', workbook))), 'Other').rows.map(row => row['English name'])
const withoutComments = text => text.replace(/<!--[\s\S]*?-->/g, '')

const LINE = 'The painted birds are plates from old bird books, not the game\'s art.'
const OLD_TITLE = 'You just selected a hidden asset pack! 🥚'
const SCRIPT = 'scripts/bird-display/strings.py'

test('this test reads the files it is about', () => {
  // By the list of languages, so that a language that joins it changes no line here.
  const listed = JSON.parse(read('i18n/languages.json')).length
  assert.equal(LANGUAGES.length, listed - 1, 'a language file for every language of the list but English')
  assert.equal(WORKBOOKS.length, listed, 'their workbooks and the template')
  assert.ok(rowsOf('template.xlsx').length > 400, 'the rows of the template\'s Other sheet')
})

test('the footer says what the painted birds are, in one line that ends with the way to the plates\' credits', () => {
  const footer = withoutComments(read('src/app/app.component.html')).split('<footer>')[1]
  const line = footer.match(/<span class="pictures">([\s\S]*?)<\/span><br>/)
  assert.ok(line, 'the footer has no line of the class "pictures"')
  assert.ok(line[1].includes(`appWords="${LINE}" after=" "`), 'the line\'s sentence is said through the lookup, with the space before its button')
  // (The button also says its name to the count without cookies, like the same button under a plate.)
  assert.match(line[1], /<button\s+type="button" class="plate-credits" appCount="plate-credits" \(click\)="showPlateCredits\(\)" appWords="Plate credits"><\/button>$/,
    'the line ends with a button that opens the list of credits')
  assert.equal(footer.split(LINE).length - 1, 1, 'the sentence stands in the footer once')
  // The button opens the list that the credit under a plate opens, by the same function.
  assert.match(read('src/app/app.component.ts'), /showPlateCredits\(\) \{\s*openPlateCredits\(this\.dialog\)\s*\}/)
})

test('the footer\'s line is a row of every workbook and of every language file, and the script that adds it names it', () => {
  assert.ok(read(SCRIPT).includes(`SHOWN = [${JSON.stringify(LINE)}]`), `the row ${SCRIPT} adds`)
  for (const workbook of WORKBOOKS)
    assert.equal(rowsOf(workbook).filter(text => text === LINE).length, 1, `i18n/${workbook} has the row "${LINE}" once: run ${SCRIPT}`)
  for (const language of LANGUAGES)
    assert.ok(LINE in other(language), `${language}.json has no row "${LINE}": run ${SCRIPT}`)
})

test('the title that spoke of a hidden pack is gone from every workbook and language file, and from what the site is built from', () => {
  assert.ok(read(SCRIPT).includes(`GONE = ['${OLD_TITLE}']`), `the row ${SCRIPT} takes out`)
  for (const workbook of WORKBOOKS)
    assert.ok(!rowsOf(workbook).includes(OLD_TITLE), `i18n/${workbook} has the row "${OLD_TITLE}" again: run ${SCRIPT}`)
  for (const language of LANGUAGES)
    assert.ok(!(OLD_TITLE in other(language)), `${language}.json has the row "${OLD_TITLE}" again: run ${SCRIPT}`)
  for (const memory of fs.readdirSync(path.join(root, 'i18n/tm')))
    assert.ok(!read(`i18n/tm/${memory}`).includes('hidden asset pack'), `i18n/tm/${memory} still has a line for "${OLD_TITLE}"`)
  // Every file under src/app, the specs left out: a spec may say what is gone.
  const files = fs.readdirSync(path.join(root, 'src/app'), { recursive: true })
    .filter(file => /\.(ts|html)$/.test(file) && !/\.spec\.ts$/.test(file)).map(file => `src/app/${file}`)
  assert.ok(files.length > 100, `the files of the app, found ${files.length}`)
  for (const file of files) assert.ok(!/hidden asset pack/i.test(read(file)), `${file} speaks of a hidden asset pack`)
  assert.ok(!read('i18n/README.md').includes(OLD_TITLE), 'i18n/README.md still names the row that is gone')
})

test('the pack\'s note is headed by the name of the pack that was chosen', () => {
  const note = withoutComments(read('src/app/search/asset-pack-dialog/asset-pack-dialog.component.html'))
  assert.match(note, /^\s*<h2 matDialogTitle \[appWords\]="data\.name"><\/h2>/, 'the note\'s heading')
  assert.match(read('src/app/search/search.component.ts'), /data: \{ assetPack, name: this\.currentAssetPackDisplay\(\) \}/,
    'the form hands the note the name its select shows')
})

/** The control-flow blocks of a template (`@if (…) {`, `@for (…) {`) that are open where the "Bird display" select stands. */
const blocksAroundTheSelect = template => {
  const at = template.indexOf('<div class="assetPack-wrapper">')
  assert.ok(at > 0 && template.indexOf('<div class="assetPack-wrapper">', at + 1) === -1, 'the select stands in the form once')
  // Without what is quoted and what is between double braces, the braces left are the blocks' own.
  const before = template.slice(0, at).replace(/"[^"]*"/g, '""').replace(/\{\{[\s\S]*?\}\}/g, '')
  const open = []
  for (const [token] of before.matchAll(/@(?:if|else|for|empty|switch|case|default)\b[^{}]*\{|\}/g)) {
    if (token === '}') open.pop()
    else open.push(token.replace(/\s+/g, ' '))
  }
  return open
}

test('the "Bird display" select is drawn whatever the search text is', () => {
  const template = withoutComments(read('src/app/search/search.component.html'))
  assert.doesNotMatch(template, /images/i, 'the form\'s template names the word that used to draw the select')
  assert.deepEqual(blocksAroundTheSelect(template), [], 'the select stands inside a block that is not always drawn')
  // The reading finds a condition that is put round the select, also after a block that is closed.
  const planted = template.replace('<div class="assetPack-wrapper">', '@if (query.main === \'heron\') {\n<div class="assetPack-wrapper">')
  assert.deepEqual(blocksAroundTheSelect(planted), ['@if (query.main === \'heron\') {'])
  assert.ok(template.slice(0, template.indexOf('<div class="assetPack-wrapper">')).includes('@if (hasFanArtFilter) {'),
    'a block stands before the select and is closed there')
})

// A plate is a file some twenty times the size of a silhouette, and the list draws eighteen cards at
// a time, most of them below the window on a phone. So a card of the list asks for its bird's
// picture when it comes near the screen (src/app/near-screen.ts). Only the list says so: the card
// of a bird's page, of the puzzle's reveal and of a link's preview picture paints its bird at once.
test('the list has its bird and hummingbird cards wait for their pictures until they are near the screen, and nothing else does', () => {
  const list = withoutComments(read('src/app/display/display.component.html'))
  // (Beside that wish the list hands each of the two whether a beak filter is on, for the card's beak mark.)
  assert.match(list, /<app-bird-card \[card\]="card" \[artWhenNear\]="true" \[showBeakDirection\]="beakMarks"><\/app-bird-card>/)
  assert.match(list, /<app-hummingbird-card \[card\]="card" \[artWhenNear\]="true" \[showBeakDirection\]="beakMarks"><\/app-hummingbird-card>/)
  const templates = fs.readdirSync(path.join(root, 'src/app'), { recursive: true }).filter(file => file.endsWith('.html')).map(file => `src/app/${file}`)
  assert.ok(templates.length > 30, `the templates of the app, found ${templates.length}`)
  assert.deepEqual(templates.filter(file => read(file).includes('artWhenNear')), ['src/app/display/display.component.html'])
  // A card that is made by its class, as the puzzle's reveal makes it, is handed no such wish either.
  const code = fs.readdirSync(path.join(root, 'src/app'), { recursive: true })
    .filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts')).map(file => `src/app/${file}`)
  assert.deepEqual(code.filter(file => read(file).includes('artWhenNear')).sort(),
    ['src/app/bird-card/bird-card.component.ts', 'src/app/hummingbird-card/hummingbird-card.component.ts'])
  // The renderer of the link previews draws a card from a card's page, which is no card of the list.
  assert.doesNotMatch(read('tools/card-pages/card-previews.mjs'), /card-tile|card-grid/)
})

// The pictures a link shows are drawn from the app's own cards. They stay the silhouettes whatever
// a visitor is shown first, because the renderer stores the choice of the silhouettes as a visitor
// who chose them has it stored, and the app honours a stored choice.
test('the link previews are drawn for a visitor whose stored choice is the silhouettes, and the app honours that choice', () => {
  const renderer = read('tools/card-pages/card-previews.mjs')
  assert.match(renderer, /export const PREVIEW_ASSET_PACK = 'silhouette'/)
  assert.match(renderer, /addCookies\(\[\{ name: 'assetPack', value: PREVIEW_ASSET_PACK, url: ORIGIN \+ BASE \}\]\)/)
  const packs = read('src/app/store/asset-packs.ts')
  assert.match(packs, /export const SILHOUETTES = 'silhouette'/)
  assert.match(packs, /stored && \(stored === SILHOUETTES \|\| Object\.hasOwn\(ExtraAssets, stored\)\) \? stored : DEFAULT_ASSET_PACK/,
    'a stored choice of the silhouettes is the display the store starts with')
  assert.match(read('src/app/store/app.reducer.ts'), /assetPack: displayFor\(cookies\.getCookie\('assetPack'\)\),/)
})
