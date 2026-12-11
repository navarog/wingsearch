#!/usr/bin/env node
// The list of the cards for which no free painted plate was found, and the number of cards that
// carry the sign that asks for hand-made art.
//
// The list is src/app/art-wanted/art-wanted.json: the cards' ids, under `ids`, and each card's
// English name by its id, under `birds`. The ids are part of the site's bundle, as the index of
// the picture packs is; the names are for this script. A card carries the sign where two things
// hold: its id is on the list, and the historical plates have no picture of it
// (src/assets/data/extra-assets.json). So a card that gets a plate loses the sign by that alone,
// and this script then takes it off the list.
//
// Card ids are positions in the card data, and a regenerated card list can move them. The name
// the file has for each id is what tells: an entry whose name is another card's now is moved to
// that card.
//
//   node scripts/art-wanted/art-wanted.mjs <list.tsv>   # write the list from a new one
//   node scripts/art-wanted/art-wanted.mjs --mend       # write the list again as the tree stands
//   node scripts/art-wanted/art-wanted.mjs --check      # change nothing; exit 1 and say what is wrong
//   node scripts/art-wanted/art-wanted.mjs --count      # print how many cards carry the sign
//
// A new list is a text file with tabs between its columns and a first line that names them. The
// column `card_id` holds the card's id (without that name, the first column does). A column `name`,
// where there is one, has to hold the card's English name: a list that was made against other card
// data is refused. Every other column is left unread. A card of the new list that has a plate is
// left out, and the script says which. A list whose first line is a card's row, and a list with
// no row under its first line, are refused too: read as the columns' names, a first row would be
// left out without a word.
//
// `--mend` takes out what has a plate, writes an id that stands twice once, and moves an entry
// whose name is another card's to that card's id. It stops at what it cannot know: a name that no
// card has.
//
// `--in <folder>` reads and writes under that folder in place of the repository (the tests' copies).
//
// Plain Node, no package, no request. test/art-wanted.test.mjs holds the list to all of this.

import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPOSITORY = join(HERE, '..', '..')

/** The list, from the top of the repository. */
export const LIST = 'src/app/art-wanted/art-wanted.json'
const DATA = 'src/assets/data'
/** How the script is started, for a message that says what mends something. */
export const COMMAND = 'node scripts/art-wanted/art-wanted.mjs'
/** The command that mends a list the check faults. */
export const MEND = `${COMMAND} --mend`

/** What the list's file says of itself. */
export const ABOUT = 'The cards for which no free painted plate was found: their ids, and each card\'s English name by its id. '
  + 'A card of this list that has no historical plate carries the sign that asks for hand-made art. '
  + `Written by ${COMMAND.replace('node ', '')}: do not edit it by hand.`

const read = (root, file) => JSON.parse(readFileSync(join(root, file), 'utf8'))

/**
 * What the script goes by, read from a tree: the English name of every bird and hummingbird card
 * by its id, and the ids of the cards that have a historical plate.
 */
export function treeOf(root = REPOSITORY) {
  const names = new Map([...read(root, `${DATA}/master.json`), ...read(root, `${DATA}/hummingbirds.json`)]
    .map(card => [card.id, card['Common name']]))
  const plates = new Set(Object.keys(read(root, `${DATA}/extra-assets.json`).plates ?? {}).map(Number))
  return { names, plates }
}

/** The list's entries as its file has them, in the file's order: `{ id, bird }` each, the id with the name the file has for it. */
export function listOf(root = REPOSITORY) {
  const file = join(root, LIST)
  if (!existsSync(file)) return []
  const { ids, birds } = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(ids) || !birds || typeof birds !== 'object') throw new Error(`${LIST} has no ids under "ids" or no names under "birds"`)
  return ids.map(id => {
    if (typeof birds[id] !== 'string') throw new Error(`${LIST} has no name under "birds" for card ${id}`)
    return { id, bird: birds[id] }
  })
}

/**
 * The list's file as the script writes it: the ids in their order, one a line, and then each
 * id's name, one a line. The app imports the ids alone, so the names are not in the bundle.
 */
export function written(entries) {
  const sorted = [...entries].sort((a, b) => a.id - b.id)
  const ids = sorted.map(entry => `    ${JSON.stringify(entry.id)}`)
  const birds = [...new Map(sorted.map(entry => [entry.id, entry.bird]))]
    .map(([id, bird]) => `    ${JSON.stringify(String(id))}: ${JSON.stringify(bird)}`)
  return `{\n  "about": ${JSON.stringify(ABOUT)},\n  "ids": [\n${ids.join(',\n')}\n  ],\n  "birds": {\n${birds.join(',\n')}\n  }\n}\n`
}

const said = entry => `${entry.id} (${entry.bird})`

/**
 * What is wrong with a list, a sentence each, and beside each whether `--mend` puts it right.
 * `plate`: on the list and has a plate. `card`: no bird's or hummingbird's card. `twice`: an id
 * that stands twice. `name`: the name beside the id is not that card's name.
 */
export function faults(entries, { names, plates }) {
  const found = []
  const seen = new Map()
  const idOf = new Map([...names].map(([id, name]) => [name, id]))
  entries.forEach((entry, at) => {
    const place = `entry ${at + 1}`
    if (!entry || !Number.isInteger(entry.id) || typeof entry.bird !== 'string') {
      found.push({ kind: 'card', id: entry?.id, mended: false, says: `${place} of the list is not an id with a bird's name: ${JSON.stringify(entry)}` })
      return
    }
    if (seen.has(entry.id))
      found.push({ kind: 'twice', id: entry.id, mended: true, says: `card ${said(entry)} stands twice on the list (entries ${seen.get(entry.id)} and ${at + 1})` })
    else seen.set(entry.id, at + 1)
    const name = names.get(entry.id)
    if (name === entry.bird) {
      if (plates.has(entry.id))
        found.push({ kind: 'plate', id: entry.id, mended: true, says: `card ${said(entry)} is on the list and has a historical plate: it carries no sign, and leaves the list` })
    } else if (idOf.has(entry.bird)) {
      found.push({
        kind: name === undefined ? 'card' : 'name', id: entry.id, mended: true,
        says: (name === undefined
          ? `card ${said(entry)} is on the list and ${entry.id} is no bird's or hummingbird's card`
          : `card ${entry.id} is on the list as ${entry.bird} and is ${name} in the card data`)
          + `: ${entry.bird} is card ${idOf.get(entry.bird)} now`,
      })
    } else if (name === undefined) {
      found.push({
        kind: 'card', id: entry.id, mended: false,
        says: `card ${said(entry)} is on the list, and neither is ${entry.id} a bird's or a hummingbird's card nor has any card that name`,
      })
    } else {
      found.push({
        kind: 'name', id: entry.id, mended: false,
        says: `card ${entry.id} is on the list as ${entry.bird} and is ${name} in the card data, and no card has the list's name`,
      })
    }
  })
  return found
}

/** What the mended list holds: every entry that `--mend` can put right put right, the others as they are. */
export function mended(entries, { names, plates }) {
  const idOf = new Map([...names].map(([id, name]) => [name, id]))
  const kept = new Map()
  for (const entry of entries) {
    if (!entry || !Number.isInteger(entry.id) || typeof entry.bird !== 'string') continue
    const id = names.get(entry.id) === entry.bird ? entry.id : idOf.get(entry.bird) ?? entry.id
    if (names.get(id) === entry.bird && plates.has(id)) continue
    if (!kept.has(id)) kept.set(id, { id, bird: entry.bird })
  }
  return [...kept.values()].sort((a, b) => a.id - b.id)
}

/** The ids of the cards that carry the sign: on the list, a card, and without a plate. */
export function carrying(entries, { names, plates }) {
  return [...new Set(entries.filter(entry => names.get(entry?.id) === entry?.bird && !plates.has(entry.id)).map(entry => entry.id))]
    .sort((a, b) => a - b)
}

/**
 * The entries of a new list (a text with tabs between its columns and a first line that names
 * them), and what the script says of it. Throws, naming every such row, where a row's id is no
 * card's or its name is not that card's, where the first line is a row itself, and where the
 * list has no row.
 */
export function taken(text, { names, plates }) {
  const rows = text.split(/\r?\n/).map(line => line.split('\t'))
  const head = rows[0].map(cell => cell.trim())
  const idAt = Math.max(head.indexOf('card_id'), 0)
  const nameAt = head.indexOf('name')
  const wrong = []
  const notes = []
  const kept = new Map()
  // The first line is never read as a row, so one that holds a card's id would lose its card.
  const first = head[idAt] ?? ''
  if (/^\d+$/.test(first))
    wrong.push(`line 1: "${first}" is a card's id, and a list's first line names its columns (card_id, and name where the list has one)`)
  let read = 0
  rows.slice(1).forEach((row, at) => {
    if (row.every(cell => !cell.trim())) return
    read += 1
    const line = at + 2
    const cell = (row[idAt] ?? '').trim()
    const id = /^\d+$/.test(cell) ? Number(cell) : NaN
    const name = names.get(id)
    if (name === undefined) return wrong.push(`line ${line}: "${cell}" is no bird's or hummingbird's card`)
    if (nameAt >= 0 && (row[nameAt] ?? '').trim() !== name)
      return wrong.push(`line ${line}: card ${id} is ${name} in the card data and "${(row[nameAt] ?? '').trim()}" in the list`)
    if (kept.has(id)) return notes.push(`card ${id} (${name}) stands twice in the new list: written once`)
    if (plates.has(id)) return notes.push(`card ${id} (${name}) has a historical plate: left out`)
    kept.set(id, { id, bird: name })
  })
  if (!wrong.length && !read)
    wrong.push('the list has no row: a card stands a line, under the line that names the columns')
  if (wrong.length)
    throw new Error(`The new list is not taken, and nothing was written:\n  ${wrong.join('\n  ')}`)
  return { entries: [...kept.values()].sort((a, b) => a.id - b.id), notes }
}

function main(args) {
  const at = args.indexOf('--in')
  const root = at >= 0 ? args.splice(at, 2)[1] : REPOSITORY
  const [what] = args
  const tree = treeOf(root)
  const file = join(root, LIST)

  if (what === '--count') {
    console.log(carrying(listOf(root), tree).length)
    return 0
  }
  if (what === '--check' || what === undefined) {
    const entries = listOf(root)
    const found = faults(entries, tree)
    for (const fault of found) console.error(fault.says)
    const asWritten = existsSync(file) && readFileSync(file, 'utf8') === written(entries)
    if (!found.length && !asWritten) console.error(`${LIST} is not written as this script writes it`)
    if (found.length || !asWritten) {
      console.error(found.every(fault => fault.mended)
        ? `\`${MEND}\` puts this right.`
        : `\`${MEND}\` puts right what it can know. A card whose name no card has needs a list of ids: \`${COMMAND} <list.tsv>\`.`)
      return 1
    }
    console.log(`${entries.length} cards are on the list, and ${carrying(entries, tree).length} of them carry the sign.`)
    return 0
  }
  if (what === '--mend') {
    const entries = listOf(root)
    const left = faults(entries, tree).filter(fault => !fault.mended)
    if (left.length) {
      for (const fault of left) console.error(fault.says)
      console.error(`Nothing was written. Such a card needs a list of ids: \`${COMMAND} <list.tsv>\`.`)
      return 1
    }
    for (const fault of faults(entries, tree)) console.log(fault.says)
    const now = mended(entries, tree)
    writeFileSync(file, written(now))
    console.log(`${now.length} cards are on the list, and ${carrying(now, tree).length} of them carry the sign.`)
    return 0
  }
  if (what.startsWith('--')) {
    console.error(`${what} is no way to start this script. See its first lines.`)
    return 2
  }
  let text
  try {
    text = readFileSync(what, 'utf8')
  } catch (error) {
    console.error(`${what} cannot be read (${error.code ?? error.message}).`)
    return 2
  }
  try {
    const { entries, notes } = taken(text, tree)
    for (const note of notes) console.log(note)
    writeFileSync(file, written(entries))
    console.log(`${entries.length} cards are on the list, and ${carrying(entries, tree).length} of them carry the sign.`)
    return 0
  } catch (error) {
    console.error(error.message)
    return 1
  }
}

// Started as a program, by a path that may have a link in it.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)))
  process.exitCode = main(process.argv.slice(2))
