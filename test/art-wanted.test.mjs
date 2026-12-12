// The sign that asks for hand-made art (src/app/art-wanted) stands on the silhouette of a bird for
// which no free painted plate was found. Which birds those are is a list in the repository,
// src/app/art-wanted/art-wanted.json, and a card carries the sign where it is on the list and the
// historical plates have no picture of it. The specs in the browser hold what a visitor sees. This
// holds what is about the files:
//
// - The list is in order: every entry is a bird's or a hummingbird's card under the name the card
//   data has for that id, none has a plate, none stands twice, and the file is written as
//   scripts/art-wanted/art-wanted.mjs writes it. A fault is named, with the command that mends it.
// - That command does what its first lines say, on copies in a folder of temporary files: it names
//   each kind of fault, mends what it can know, stops at what it cannot, takes a new list, and
//   prints the number of cards that carry the sign.
// - The list travels in the bundle: the app imports it, nothing fetches it, and no build copies it
//   as a file. Only a spec can try another list.
// - The sign is a link of its own, in two templates and no other, never inside a card's control,
//   and nothing of it is counted.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ABOUT, COMMAND, LIST, MEND, carrying, faults, listOf, mended, taken, treeOf, written } from '../scripts/art-wanted/art-wanted.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const SCRIPT = 'scripts/art-wanted/art-wanted.mjs'
const DATA = ['src/assets/data/master.json', 'src/assets/data/hummingbirds.json', 'src/assets/data/extra-assets.json']
/** Every file under a folder of the repository, as paths from its root. */
const filesUnder = folder => fs.readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)))
/** TypeScript without its comments. The files read here have no `//` or `/*` inside a string. */
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '')
/** A template without its comments. */
const markup = text => text.replace(/<!--[\s\S]*?-->/g, '')

const tree = treeOf(root)
const list = listOf(root)

// A bird that has a plate, one that has none and is not on the list, and an id that is no card's.
const withPlate = [...tree.plates].sort((a, b) => a - b)[0]
const NO_CARD = 999999
const said = id => ({ id, bird: tree.names.get(id) })

// ---- the list as the repository has it ----

test('the list is in order: cards under their own names, none with a plate, none twice', () => {
  const found = faults(list, tree)

  assert.deepEqual(found.map(fault => fault.says), [],
    `${LIST} is not in order. \`${MEND}\` mends it: it takes out a card that has a plate, writes a card that stands twice once, `
    + `and moves an entry whose name is another card's to that card's id. A name that no card has needs a list of ids: \`${COMMAND} <list.tsv>\`.`)
  assert.ok(list.length > 0, 'the list holds no card: the sign would stand nowhere')
  assert.equal(read(LIST), written(list), `${LIST} is not written as the script writes it: \`${MEND}\` writes it again`)
  assert.equal(JSON.parse(read(LIST)).about, ABOUT, 'the file says of itself what the script has it say')
})

test('the list holds ids and names and nothing of how a card came onto it', () => {
  const file = JSON.parse(read(LIST))

  assert.deepEqual(Object.keys(file), ['about', 'ids', 'birds'])
  assert.ok(file.ids.every(id => Number.isInteger(id)), 'the ids are whole numbers')
  assert.deepEqual(Object.keys(file.birds), file.ids.map(String), 'a name for each id, in the ids\' order, and for no other')
  assert.ok(Object.values(file.birds).every(name => typeof name === 'string' && name.trim() === name && name), 'each name is a text')
})

test('the number of cards that carry the sign is the cards of the list that have no plate', () => {
  // Counted here from the two files themselves, not by the script's function.
  const index = JSON.parse(read('src/assets/data/extra-assets.json')).plates
  const counted = JSON.parse(read(LIST)).ids.filter(id => !index[id]).length

  assert.equal(carrying(list, tree).length, counted)
  const run = spawnSync('node', [SCRIPT, '--count'], { cwd: root, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  assert.equal(run.stdout, `${counted}\n`, '`--count` prints the number and nothing else')
})

// ---- the check, on lists with one fault each ----

test('a card of the list that has a plate is named, and mended by taking it out', () => {
  const planted = [...list, said(withPlate)]
  const found = faults(planted, tree)

  assert.deepEqual(found.map(fault => [fault.kind, fault.id, fault.mended]), [['plate', withPlate, true]])
  assert.match(found[0].says, new RegExp(`card ${withPlate} \\(.+\\) is on the list and has a historical plate`))
  assert.deepEqual(mended(planted, tree), list)
  assert.deepEqual(carrying(planted, tree), carrying(list, tree), 'a card with a plate carries no sign, whatever the list says')
})

test('an id of the list that is no card\'s is named', () => {
  const found = faults([...list, { id: NO_CARD, bird: 'No Such Bird' }], tree)

  assert.deepEqual(found.map(fault => [fault.kind, fault.id, fault.mended]), [['card', NO_CARD, false]])
  assert.match(found[0].says, new RegExp(`card ${NO_CARD} \\(No Such Bird\\) is on the list`))
  // A bonus card is no bird's card either.
  const bonus = JSON.parse(read('src/assets/data/bonus.json'))[0]
  assert.deepEqual(faults([{ id: bonus.id, bird: bonus['Bonus card'] }], tree).map(fault => fault.kind), ['card'])
})

test('an id that stands twice on the list is named, and mended by writing it once', () => {
  const planted = [...list, list[0]]
  const found = faults(planted, tree)

  assert.deepEqual(found.map(fault => [fault.kind, fault.id, fault.mended]), [['twice', list[0].id, true]])
  assert.match(found[0].says, new RegExp(`card ${list[0].id} \\(.+\\) stands twice on the list`))
  assert.deepEqual(mended(planted, tree), list)
})

test('an entry whose name is another card\'s is named and moved to that card: card ids are positions', () => {
  // As after card data that moved the ids: the first entry stands one id too low.
  const moved = { id: list[0].id - 1, bird: list[0].bird }
  const planted = [moved, ...list.slice(1)]
  const found = faults(planted, tree)

  assert.deepEqual(found.map(fault => [fault.kind, fault.id, fault.mended]), [['name', moved.id, true]])
  assert.match(found[0].says, new RegExp(`card ${moved.id} is on the list as .+ and is .+ in the card data: .+ is card ${list[0].id} now`))
  assert.deepEqual(mended(planted, tree), list)
  // A name that no card has cannot be followed, and nothing is guessed.
  const lost = faults([{ id: list[0].id, bird: 'No Such Bird' }], tree)
  assert.deepEqual(lost.map(fault => [fault.kind, fault.mended]), [['name', false]])
})

test('the test\'s own planted cards are what it takes them for', () => {
  assert.ok(tree.plates.has(withPlate) && tree.names.has(withPlate), 'a card with a plate')
  assert.ok(!tree.names.has(NO_CARD), 'an id that is no card\'s')
  assert.ok(tree.names.has(list[0].id - 1) && !list.some(entry => entry.id === list[0].id - 1), 'the id before the first entry is another card, not on the list')
})

// ---- the command, on copies ----

/** A folder of temporary files that stands for the repository: the list and the three files the script reads. */
function copy(entries = list) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'art-wanted-'))
  for (const file of [...DATA, LIST]) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true })
    fs.copyFileSync(path.join(root, file), path.join(folder, file))
  }
  fs.writeFileSync(path.join(folder, LIST), written(entries))
  return folder
}
const start = (folder, ...args) => spawnSync('node', [SCRIPT, '--in', folder, ...args], { cwd: root, encoding: 'utf8' })
const listIn = folder => fs.readFileSync(path.join(folder, LIST), 'utf8')
function gone(folder) {
  fs.rmSync(folder, { recursive: true, force: true })
}

test('the command checks the repository\'s list and finds nothing', () => {
  const run = spawnSync('node', [SCRIPT, '--check'], { cwd: root, encoding: 'utf8' })

  assert.equal(run.status, 0, run.stderr)
  assert.equal(run.stdout, `${list.length} cards are on the list, and ${carrying(list, tree).length} of them carry the sign.\n`)
})

test('the command names each fault and says what mends it, and writes nothing when it only checks', () => {
  const planted = [...list, said(withPlate), list[0], { id: NO_CARD, bird: 'No Such Bird' }]
  const folder = copy(planted)
  try {
    const before = listIn(folder)
    const run = start(folder, '--check')

    assert.equal(run.status, 1)
    assert.match(run.stderr, new RegExp(`card ${withPlate} \\(.+\\) is on the list and has a historical plate`))
    assert.match(run.stderr, new RegExp(`card ${list[0].id} \\(.+\\) stands twice on the list`))
    assert.match(run.stderr, new RegExp(`card ${NO_CARD} \\(No Such Bird\\) is on the list`))
    assert.ok(run.stderr.includes(MEND), `the message names the command that mends: ${run.stderr}`)
    assert.equal(listIn(folder), before, '`--check` writes nothing')
    // The number goes by the tree: the card with a plate and the id that is no card's carry no sign.
    assert.equal(start(folder, '--count').stdout, `${carrying(list, tree).length}\n`)
  } finally {
    gone(folder)
  }
})

test('the command mends a list with a card that has a plate and a card twice, and the check then passes', () => {
  const folder = copy([...list, said(withPlate), list[0]])
  try {
    assert.equal(start(folder, '--check').status, 1)
    const run = start(folder, '--mend')

    assert.equal(run.status, 0, run.stderr)
    assert.equal(listIn(folder), written(list))
    assert.equal(start(folder, '--check').status, 0)
    // A second run changes nothing.
    assert.equal(start(folder, '--mend').status, 0)
    assert.equal(listIn(folder), written(list))
  } finally {
    gone(folder)
  }
})

test('the command stops at a name that no card has, and writes nothing', () => {
  const folder = copy([...list, { id: NO_CARD, bird: 'No Such Bird' }])
  try {
    const before = listIn(folder)
    const run = start(folder, '--mend')

    assert.equal(run.status, 1)
    assert.match(run.stderr, new RegExp(`card ${NO_CARD} \\(No Such Bird\\)`))
    assert.match(run.stderr, /Nothing was written/)
    assert.equal(listIn(folder), before)
  } finally {
    gone(folder)
  }
})

test('the command says so when the file is not written as it writes it', () => {
  const folder = copy()
  try {
    const birds = Object.fromEntries(list.map(entry => [entry.id, entry.bird]))
    fs.writeFileSync(path.join(folder, LIST), JSON.stringify({ about: ABOUT, ids: list.map(entry => entry.id).reverse(), birds }))
    const run = start(folder, '--check')

    assert.equal(run.status, 1)
    assert.match(run.stderr, /is not written as this script writes it/)
    assert.equal(start(folder, '--mend').status, 0)
    assert.equal(listIn(folder), written(list))
  } finally {
    gone(folder)
  }
})

// ---- a new list ----

const tsv = rows => ['card_id\tname\tscientific\tnote', ...rows.map(row => row.join('\t'))].join('\n') + '\n'
const rowOf = entry => [entry.id, entry.bird, 'left unread', 'left unread']

test('a new list is taken: its ids, under the card data\'s names, without the cards that have a plate', () => {
  const some = list.slice(0, 5)
  const text = tsv([...some.map(rowOf).reverse(), rowOf(said(withPlate)), rowOf(some[0])])
  const { entries, notes } = taken(text, tree)

  assert.deepEqual(entries, some, 'the entries by their ids, each once')
  assert.deepEqual(notes, [
    `card ${withPlate} (${tree.names.get(withPlate)}) has a historical plate: left out`,
    `card ${some[0].id} (${some[0].bird}) stands twice in the new list: written once`,
  ])
  // Without the names, and with the id in the first column whatever it is called.
  assert.deepEqual(taken(`id\n${some.map(entry => entry.id).join('\n')}\n`, tree).entries, some)
  // With the line ends of another system, and an empty line.
  assert.deepEqual(taken(tsv(some.map(rowOf)).replace(/\n/g, '\r\n') + '\r\n', tree).entries, some)
})

test('a new list with an id that is no card\'s, or a name that is not the card\'s, is refused whole', () => {
  const some = list.slice(0, 3)

  assert.throws(() => taken(tsv([...some.map(rowOf), [NO_CARD, 'No Such Bird', '', '']]), tree),
    new RegExp(`nothing was written:\\n  line 5: "${NO_CARD}" is no bird's or hummingbird's card`))
  assert.throws(() => taken(tsv([[some[0].id, 'Another Bird', '', '']]), tree),
    new RegExp(`line 2: card ${some[0].id} is .+ in the card data and "Another Bird" in the list`))
  assert.throws(() => taken(tsv([['', some[0].bird, '', '']]), tree), /line 2: "" is no bird's or hummingbird's card/)
})

test('a new list without the line that names its columns, or without a row, is refused whole', () => {
  const some = list.slice(0, 3)
  const ids = some.map(entry => entry.id)

  // The first line is never read as a row: taken for the columns' names, its card was left out without a word.
  assert.throws(() => taken(`${ids.join('\n')}\n`, tree),
    new RegExp(`nothing was written:\\n  line 1: "${ids[0]}" is a card's id, and a list's first line names its columns`))
  assert.throws(() => taken(some.map(entry => rowOf(entry).join('\t')).join('\n') + '\n', tree),
    new RegExp(`line 1: "${ids[0]}" is a card's id`), 'with the names beside the ids')
  assert.throws(() => taken(`${ids[0]}\n`, tree), new RegExp(`line 1: "${ids[0]}" is a card's id`), 'one id and nothing else')
  // The same ids under such a line are the list.
  assert.deepEqual(taken(`card_id\n${ids.join('\n')}\n`, tree).entries, some)

  // No row: an empty file, a line of names alone, and lines that hold nothing.
  for (const text of ['', '\n', 'card_id\tname\n', 'card_id\tname\n\n\t\n'])
    assert.throws(() => taken(text, tree), /nothing was written:\n  the list has no row/, JSON.stringify(text))
  // A list whose every card has a plate has rows: it is taken, and says of each card why it is left out.
  const plated = taken(tsv([rowOf(said(withPlate))]), tree)
  assert.deepEqual(plated.entries, [])
  assert.equal(plated.notes.length, 1)
})

test('the command writes the list from a new one, and leaves the list alone when it refuses one', () => {
  const folder = copy()
  try {
    const some = list.slice(2, 9)
    const file = path.join(folder, 'new.tsv')
    fs.writeFileSync(file, tsv([...some.map(rowOf), rowOf(said(withPlate))]))
    const run = start(folder, file)

    assert.equal(run.status, 0, run.stderr)
    assert.match(run.stdout, new RegExp(`card ${withPlate} \\(.+\\) has a historical plate: left out`))
    assert.match(run.stdout, new RegExp(`${some.length} cards are on the list, and ${some.length} of them carry the sign`))
    assert.equal(listIn(folder), written(some))
    assert.equal(start(folder, '--check').status, 0)

    fs.writeFileSync(file, tsv([[NO_CARD, 'No Such Bird', '', '']]))
    const refused = start(folder, file)
    assert.equal(refused.status, 1)
    assert.match(refused.stderr, /nothing was written/)
    assert.equal(listIn(folder), written(some))

    // A list of ids without the line that names the columns, and an empty file.
    fs.writeFileSync(file, some.slice(0, 2).map(entry => entry.id).join('\n') + '\n')
    const headless = start(folder, file)
    assert.equal(headless.status, 1)
    assert.match(headless.stderr, new RegExp(`nothing was written:\\n  line 1: "${some[0].id}" is a card's id`))
    assert.equal(listIn(folder), written(some))
    fs.writeFileSync(file, '')
    const empty = start(folder, file)
    assert.equal(empty.status, 1)
    assert.match(empty.stderr, /the list has no row/)
    assert.equal(listIn(folder), written(some))

    const missing = start(folder, path.join(folder, 'no-such-file.tsv'))
    assert.equal(missing.status, 2)
    assert.equal(listIn(folder), written(some))
  } finally {
    gone(folder)
  }
})

// ---- the list travels in the bundle ----

const APP = 'src/app/art-wanted/art-wanted.ts'
const app = code(read(APP))

test('the app imports the list, and nothing fetches it', () => {
  // Its ids, by name, and not the file whole: the bundle then holds the ids, and not the birds' names or what the file says of itself.
  assert.match(app, /^import \{ ids \} from '\.\/art-wanted\.json'$/m, 'the list\'s ids are imported, so they are part of the bundle')
  const sources = filesUnder('src').filter(file => /\.(ts|html)$/.test(file) && !/\.spec\.ts$/.test(file))
  const naming = sources.filter(file => /art-wanted\.json/.test(code(read(file))))
  assert.deepEqual(naming, [APP], 'one file reads the list, by an import')
  for (const file of filesUnder('src/app/art-wanted').filter(file => /\.ts$/.test(file) && !/\.spec\.ts$/.test(file)))
    assert.doesNotMatch(code(read(file)), /\b(HttpClient|fetch|XMLHttpRequest)\b/, `${file} asks a server for something`)
})

test('no build copies the list as a file', () => {
  assert.ok(!LIST.startsWith('src/assets/'), 'the list is not under src/assets, which a build copies whole')
  const copies = filesUnder('src/assets').filter(file => path.basename(file) === path.basename(LIST))
  assert.deepEqual(copies, [], 'no copy of the list under src/assets')
  // What a build copies is what angular.json names, and it names nothing of the app's folders.
  assert.doesNotMatch(read('angular.json'), /art-wanted/)
  assert.doesNotMatch(read('ngsw-config.json'), /art-wanted/)
})

test('a card carries the sign where it is on the list and has no plate, with the plates as the display', () => {
  assert.match(app, /^export const artWanted = \(id: number\): boolean => listed\.has\(id\) && !hasPlate\(id\)$/m)
  assert.match(app, /^export const showsArtSign = \(assetPack: string, id: number\): boolean => assetPack === PLATES && artWanted\(id\)$/m)
  assert.match(app, /^let listed = LISTED$/m, 'the list the app asks starts as the file\'s')
  const written = [...app.matchAll(/\blisted\s*=[^=>]/g)]
  assert.equal(written.length, 2, `\`listed\` is written where it is made and in \`tryArtWantedList\`, found ${written.length} places`)
})

test('nothing but a spec can try another list', () => {
  const callers = ['src', 'e2e', 'tools', 'scripts'].flatMap(filesUnder)
    .filter(file => /\.(ts|js|mjs|cjs|html)$/.test(file) && file !== APP)
    .filter(file => /\btryArtWantedList\b/.test(read(file)))

  assert.deepEqual(callers.filter(file => !/^src\/.*\.spec\.ts$/.test(file)), [])
})

// ---- the sign ----

const SIGN = 'src/app/art-wanted/art-wanted.component.html'
const sign = markup(read(SIGN))

test('the sign is a link of its own to the form, in a tab of its own, told nothing of the page', () => {
  const links = sign.match(/<a\b[^>]*>/g) ?? []

  assert.equal(links.length, 1, 'the sign is one link')
  assert.match(links[0], /\[href\]="formUrl"/)
  assert.match(links[0], /target="_blank"/)
  assert.match(links[0], /rel="noopener noreferrer"/)
  assert.match(links[0], /\[attr\.aria-label\]="label"/)
  assert.doesNotMatch(sign, /<(button|mat-card|input)\b|routerLink|\(click\)/, 'nothing but the link takes a press')
  // The address is the one function the site has for the form, with the card's English name.
  const component = code(read('src/app/art-wanted/art-wanted.component.ts'))
  assert.match(component, /return submitArtUrl\(englishName\(this\.card\.id\) \?\? this\.card\['Common name'\], this\.card\.id\)/)
})

test('the sign is drawn by the list and by a bird\'s page, beside the card and never inside its control', () => {
  const templates = filesUnder('src/app').filter(file => /\.html$/.test(file) && /<app-art-wanted\b/.test(markup(read(file))))
  assert.deepEqual(templates.sort(), ['src/app/bird-card/bird-card-detail/bird-card-detail.component.html', 'src/app/display/display.component.html'],
    'two templates draw the sign: not a card itself, so not the daily puzzle\'s rows or its reveal, and not a link\'s preview picture')
  const made = filesUnder('src/app').filter(file => /\.ts$/.test(file) && !/\.spec\.ts$/.test(file) && !file.startsWith('src/app/art-wanted/'))
    .filter(file => /\bArtWantedComponent\b/.test(code(read(file))))
  assert.deepEqual(made, ['src/app/app.module.ts'], 'nothing makes the sign by its class')

  const tiles = markup(read('src/app/display/display.component.html'))
  const controls = tiles.match(/<mat-card\b[\s\S]*?<\/mat-card>/g) ?? []
  assert.ok(controls.length >= 3, 'the list\'s cards are controls')
  for (const control of controls) assert.doesNotMatch(control, /app-art-wanted/, 'the sign stands inside a card\'s control')
  // After the bird's and the hummingbird's card in the tile, so that Tab comes to the card first.
  assert.ok(tiles.indexOf('<app-art-wanted') > tiles.indexOf('<app-hummingbird-card'), 'the sign follows the cards it stands on')

  // On a bird's page it follows the card in the card's place: the card stays the first thing there,
  // which is what the pictures of the link previews are copied from (tools/card-pages/card-previews.mjs).
  const page = markup(read('src/app/bird-card/bird-card-detail/bird-card-detail.component.html'))
  const place = page.slice(page.indexOf('<div class="card-content"'), page.indexOf('<app-species-links'))
  assert.ok(place.indexOf('<app-art-wanted') > place.indexOf('<app-bird-card') && place.indexOf('<app-bird-card') > 0)
  assert.ok(place.indexOf('<app-art-wanted') > place.indexOf('<app-hummingbird-card') && place.indexOf('<app-hummingbird-card') > 0)
})

// The elements of a template that hold a sign and say something to a counter: an element counts a
// press on anything inside it (`appAnalyticsEvent` for Google Analytics, `appCount` for the count
// without cookies), so the sign stands inside none.
const COUNTS = /\bappAnalyticsEvent\b|\bappCount\b|\bcountOf\b/
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const countingHolders = template => {
  const open = []
  const found = []
  for (const [tag, closing, name] of template.matchAll(/<(\/?)([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^'">])*>/g)) {
    if (closing) {
      while (open.length && open.pop().name !== name);
      continue
    }
    if (name === 'app-art-wanted')
      found.push(...open.filter(holder => COUNTS.test(holder.tag)).map(holder => holder.tag.replace(/\s+/g, ' ')), ...(COUNTS.test(tag) ? [tag] : []))
    if (!VOID.has(name) && !tag.endsWith('/>'))
      open.push({ name, tag })
  }
  return found
}

test('nothing of the sign is counted', () => {
  for (const file of filesUnder('src/app/art-wanted').filter(file => /\.(ts|html)$/.test(file) && !/\.spec\.ts$/.test(file))) {
    const text = file.endsWith('.html') ? markup(read(file)) : code(read(file))
    assert.doesNotMatch(text, /appAnalyticsEvent|appCount|countOf|AnalyticsService|CountService|sendEvent|gtag/, `${file} tells a counter something`)
  }
  // Where the sign is drawn, no element that counts a press holds it and it carries no name for a counter.
  for (const file of ['src/app/display/display.component.html', 'src/app/bird-card/bird-card-detail/bird-card-detail.component.html']) {
    const template = markup(read(file))
    assert.match(template, /<app-art-wanted\b/, `${file} draws the sign`)
    assert.deepEqual(countingHolders(template), [], `${file}: a press on the sign is counted by what holds it`)
  }
  // The reading, tried: a sign inside a control that counts, a sign that counts itself, and a sign beside such a control.
  assert.deepEqual(countingHolders('<div appCount="card-opened-bird" class="a > b"><img src="x"><app-art-wanted [card]="card"></app-art-wanted></div>'),
    ['<div appCount="card-opened-bird" class="a > b">'])
  assert.deepEqual(countingHolders('<p><app-art-wanted appAnalyticsEvent="Sign"></app-art-wanted></p>'), ['<app-art-wanted appAnalyticsEvent="Sign">'])
  assert.deepEqual(countingHolders('<div><mat-card appCount="card-opened-bird"><b>x</b></mat-card><app-art-wanted></app-art-wanted></div>'), [])
})

test('the sign\'s words are one row of every language file, read by the script that adds it', () => {
  const lines = app.match(/^export const SIGN_WORDS = '((?:[^'\\]|\\.)*)'$/gm) ?? []
  assert.equal(lines.length, 1, 'one line holds the sign\'s words, as scripts/art-wanted/add-strings.py reads it')
  const words = lines[0].replace(/^export const SIGN_WORDS = '/, '').replace(/'$/, '').replace(/\\'/g, '\'')

  for (const file of filesUnder('src/assets/data/i18n').filter(file => file.endsWith('.json')))
    assert.ok(Object.hasOwn(JSON.parse(read(file)).other, words), `${file} has no row "${words}": scripts/art-wanted/add-strings.py adds it`)
  assert.match(read('scripts/art-wanted/add-strings.py'), /SIGN_WORDS/)
})

test('the guide names the list, its command and the number\'s command', () => {
  const guide = read('CLAUDE.md')

  assert.ok(guide.includes(LIST), `CLAUDE.md names ${LIST}`)
  assert.ok(guide.includes(`${COMMAND} <list.tsv>`), 'CLAUDE.md names the command that takes a new list')
  assert.ok(guide.includes(MEND), 'CLAUDE.md names the command that mends the list')
  assert.ok(guide.includes(`${COMMAND} --count`), 'CLAUDE.md names the command that prints the number')
})
