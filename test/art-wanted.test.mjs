// The sign that asks for hand-made art (src/app/art-wanted) stands under the card on the page of a
// bird for which no free painted plate was found. Which birds those are is a list in the repository,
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
// - Every bird's and every hummingbird's card has a plate, stands on the list, or has a record of
//   the plates that is held back: a card with none of the three is named.
// - The list travels in the bundle: the app imports it, nothing fetches it, and no build copies it
//   as a file. Only a spec can try another list.
// - The sign is a link of its own, drawn by a bird's page and by nothing else: not by the list,
//   whose tiles hold a card's control alone, and never in the card's place on a page. It stands
//   inside no element that counts a press. What the sign and the place it opens are, word for
//   word, is test/draw-ask.test.mjs.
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

// ---- every card: a plate, the sign, or a record that is held back ----

// The list is in order with any card left off it, so nothing above sees a card that the site shows
// as a silhouette with no sign under it: a bird without a plate that no list names. This holds the
// pack as a whole. Every bird's and every hummingbird's card of the card data has a historical
// plate (an entry of the packs' index), or stands on the list, or has a record of the plates that
// is held back (a line under "held" of the plates' hand review).
//
// Its limit: a card whose plate is held back and which is not on the list passes. A plate leaves
// the site by one line under "held", and this asks for no second step. Such a card shows its
// silhouette without the sign until its plate comes back or a new list names it.
//
// It reads the card data, the packs' index, the list and the hand review, and no build. It holds no
// number and names no card.
const HELD = 'scripts/plates/decisions.json'
const CARDS = ['src/assets/data/master.json', 'src/assets/data/hummingbirds.json']
/** The cards with none of the three, each as the message names it. */
const withNone = (cards, plates, listed, held) => cards
  .filter(card => !plates.has(card.id) && !listed.has(card.id) && !held.has(card.id))
  .map(card => `card ${card.id} (${card['Common name']})`)

test('every bird and hummingbird card has a plate, stands on the list, or has a record that is held back', () => {
  const cards = CARDS.flatMap(file => JSON.parse(read(file))).filter(card => ['Bird', 'Hummingbird'].includes(card.CardType))
  const plates = new Set(Object.keys(JSON.parse(read('src/assets/data/extra-assets.json')).plates).map(Number))
  const listed = new Set(JSON.parse(read(LIST)).ids)
  const held = new Set(Object.keys(JSON.parse(read(HELD)).held).filter(id => /^\d+$/.test(id)).map(Number))

  assert.ok(cards.length > 0 && plates.size > 0 && listed.size > 0, 'the card data, the packs\' index and the list each hold a card')
  assert.deepEqual(withNone(cards, plates, listed, held), [],
    `a card has no historical plate, does not stand on the list (${LIST}) and has no record that is held back (${HELD}, under "held"): `
    + 'its page shows a silhouette with no sign under it. A plate brings such a card in; so does a new list that names it: '
    + `\`${COMMAND} <list.tsv>\`.`)

  // And the rule can fail. A card of the list that has no plate and no record that is held back, taken off the list:
  const onlyListed = cards.find(card => listed.has(card.id) && !plates.has(card.id) && !held.has(card.id))
  assert.ok(onlyListed, 'a card that the list alone holds')
  assert.deepEqual(withNone(cards, plates, new Set([...listed].filter(id => id !== onlyListed.id)), held),
    [`card ${onlyListed.id} (${onlyListed['Common name']})`])
  // and a card with a plate that is not on the list and has no record that is held back, without its plate.
  const onlyPlate = cards.find(card => plates.has(card.id) && !listed.has(card.id) && !held.has(card.id))
  assert.ok(onlyPlate, 'a card that its plate alone holds')
  assert.deepEqual(withNone(cards, new Set([...plates].filter(id => id !== onlyPlate.id)), listed, held),
    [`card ${onlyPlate.id} (${onlyPlate['Common name']})`])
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

test('the sign is a link of its own that stays on the site: the form is one press further, in the place it opens', () => {
  const links = sign.match(/<a\b[^>]*>/g) ?? []

  assert.equal(links.length, 1, 'the sign is one link')
  assert.match(links[0], /\[routerLink\]="\['\/card', card\.id\]"/, 'it leads to the card\'s own address')
  assert.match(links[0], /\[fragment\]="place"/, 'with the place\'s name after it')
  assert.match(links[0], /\[attr\.aria-label\]="label"/)
  assert.doesNotMatch(links[0], /\bhref\b|target=|\brel=/, 'it does not leave the site')
  assert.doesNotMatch(sign, /<(button|mat-card|input)\b|\(click\)/, 'nothing but the link takes a press')
  // The form's address is the place's to know, by the one function the site has for it, with the card's English name.
  assert.doesNotMatch(code(read('src/app/art-wanted/art-wanted.component.ts')), /submitArtUrl|formUrl/)
  const place = code(read('src/app/art-wanted/draw-ask.component.ts'))
  assert.match(place, /return submitArtUrl\(englishName\(this\.card\.id\) \?\? this\.card\['Common name'\], this\.card\.id\)/)
})

test('the sign is drawn by a bird\'s page and by nothing else: under the card, never in the card\'s place, and not in the list', () => {
  const templates = filesUnder('src/app').filter(file => /\.html$/.test(file) && /<app-art-wanted\b/.test(markup(read(file))))
  assert.deepEqual(templates, ['src/app/bird-card/bird-card-detail/bird-card-detail.component.html'],
    'one template draws the sign: not the list, not a card itself, so not the daily puzzle\'s rows or its reveal, and not a link\'s preview picture')
  const made = filesUnder('src/app').filter(file => /\.ts$/.test(file) && !/\.spec\.ts$/.test(file) && !file.startsWith('src/app/art-wanted/'))
    .filter(file => /\bArtWantedComponent\b/.test(code(read(file))))
  assert.deepEqual(made, ['src/app/app.module.ts'], 'nothing makes the sign by its class')

  // The list: a tile holds a card's control and nothing else, and no tile is told apart for a sign.
  const tiles = markup(read('src/app/display/display.component.html'))
  const controls = tiles.match(/<mat-card\b[\s\S]*?<\/mat-card>/g) ?? []
  assert.ok(controls.length >= 3, 'the list\'s cards are controls')
  assert.doesNotMatch(tiles, /art-wanted|asks-for-art|asksForArt/, 'the list\'s template knows nothing of the sign')
  assert.match(tiles, /<div class="card-tile">/, 'a tile is a tile like every other')
  for (const file of ['src/app/display/display.component.ts', 'src/app/display/display.component.scss'])
    assert.doesNotMatch(read(file), /art-wanted|asks-for-art|asksForArt|artWanted/, `${file} knows nothing of the sign`)

  // On a bird's page the card alone is in the card's place: the card is the first and only thing
  // there, which is what the pictures of the link previews are copied from
  // (tools/card-pages/card-previews.mjs). The sign follows that place and comes before the links to the species.
  const page = markup(read('src/app/bird-card/bird-card-detail/bird-card-detail.component.html'))
  const from = page.indexOf('<div class="card-content">')
  assert.ok(from > 0, 'the card\'s place is a plain box: no class tells the page of a card with a sign apart')
  const place = page.slice(from, page.indexOf('</div>', from))
  assert.match(place, /<app-bird-card\b/)
  assert.match(place, /<app-hummingbird-card\b/)
  assert.doesNotMatch(place, /app-art-wanted/, 'the sign stands in the card\'s place')
  const [at, links] = [page.indexOf('<app-art-wanted'), page.indexOf('<app-species-links')]
  assert.ok(at > from + place.length && at < links, 'the sign stands after the card\'s place and before the links to the species')
  assert.match(page.slice(at, links), /^<app-art-wanted \[card\]="data\.card" \[sent\]="sentByPlayer\(data\.card\)"><\/app-art-wanted>/)
  assert.doesNotMatch(read('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss'), /asks-for-art/)
})

// The elements of a template that hold a sign and say something to the count without cookies: an
// element that says `appCount` counts a press on anything inside it, so the sign stands inside none.
const COUNTS = /\bappCount\b|\bcountOf\b/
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

test('the sign tells the count its own name, and stands inside no other element that counts a press', () => {
  // The sign's one link says its name. The link to the form in the place it opens says another (test/draw-ask.test.mjs).
  assert.deepEqual(sign.match(/\bappCount="[^"]*"/g), ['appCount="art-wanted-sign"'])
  assert.doesNotMatch(sign, /countOf/, 'the sign says nothing of which card it was')
  assert.doesNotMatch(code(read('src/app/art-wanted/art-wanted.component.ts')), /CountService|\.used\(/, 'the sign tells the count by its element alone')
  // Where the sign is drawn, no element that counts a press holds it, and its own element carries no second name.
  const file = 'src/app/bird-card/bird-card-detail/bird-card-detail.component.html'
  const template = markup(read(file))
  assert.match(template, /<app-art-wanted\b/, `${file} draws the sign`)
  assert.deepEqual(countingHolders(template), [], `${file}: a press on the sign is counted by what holds it as well`)
  // The reading, tried: a sign inside a control that counts, a sign whose element counts beside its link, and a sign beside such a control.
  assert.deepEqual(countingHolders('<div appCount="card-opened-bird" class="a > b"><img src="x"><app-art-wanted [card]="card"></app-art-wanted></div>'),
    ['<div appCount="card-opened-bird" class="a > b">'])
  assert.deepEqual(countingHolders('<p><app-art-wanted appCount="card-link"></app-art-wanted></p>'), ['<app-art-wanted appCount="card-link">'])
  assert.deepEqual(countingHolders('<div><mat-card appCount="card-opened-bird"><b>x</b></mat-card><app-art-wanted></app-art-wanted></div>'), [])
})

test('the sign\'s words are one row of every language file, listed for the script that adds it', () => {
  const words = read('src/app/art-wanted/draw-ask-words.ts')
  const lines = words.match(/^export const SIGN_WORDS = '((?:[^'\\]|\\.)*)'$/gm) ?? []
  assert.equal(lines.length, 1, 'one line holds the sign\'s words')
  const said = lines[0].replace(/^export const SIGN_WORDS = '/, '').replace(/'$/, '').replace(/\\'/g, '\'')
  assert.match(app, /^export \{ SIGN_WORDS \} from '\.\/draw-ask-words'$/m, 'the sign\'s words are the ones of the place\'s file')

  for (const file of filesUnder('src/assets/data/i18n').filter(file => file.endsWith('.json')))
    assert.ok(Object.hasOwn(JSON.parse(read(file)).other, said), `${file} has no row "${said}": scripts/art-wanted/add-strings.py adds it`)
  assert.ok(Object.hasOwn(JSON.parse(read('scripts/art-wanted/strings.json')).strings, said), 'scripts/art-wanted/strings.json lists the sign\'s words')
})

test('the guide names the list, its command and the number\'s command', () => {
  const guide = read('CLAUDE.md')

  assert.ok(guide.includes(LIST), `CLAUDE.md names ${LIST}`)
  assert.ok(guide.includes(`${COMMAND} <list.tsv>`), 'CLAUDE.md names the command that takes a new list')
  assert.ok(guide.includes(MEND), 'CLAUDE.md names the command that mends the list')
  assert.ok(guide.includes(`${COMMAND} --count`), 'CLAUDE.md names the command that prints the number')
})
