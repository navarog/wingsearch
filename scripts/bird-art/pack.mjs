// The community pack: the pictures players sent, and the one file that says whose they are.
//
//   src/assets/cards/birds-community/<card id>.webp   the picture the site serves
//   src/assets/data/community-art.json                its credit record, by card id
//
// The credit file is the record and the index at once: a card has a community picture exactly
// when its id is a key of `pictures`. There is no second list (the hand-drawn pack's is
// extra-assets.json) because whatever shows such a picture must show its credit too, so it has
// this file in hand, and a second list could only disagree with it.
//
// checkPack() is what holds the two together. test/bird-art.test.mjs runs it on the repository in
// CI, and every command that writes runs it before and after.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LICENCES, checkDate, checkLink, checkName, loadCards, Refusal } from './form.mjs'
import { STORED } from './picture.mjs'
import { PICTURE_PARTS, webpInfo } from './webp.mjs'

export const PACK_DIR = join('src', 'assets', 'cards', 'birds-community')
export const RECORD_FILE = join('src', 'assets', 'data', 'community-art.json')

/**
 * What a picture can come under, as the record names it: the two choices of the form.
 * CC-BY-4.0 is a licence to everyone. Wingsearch-only is no licence to anyone else: the artist
 * allowed Wingsearch to show the picture with the credit and to keep its file in this
 * repository, and nothing more (README.md, "The two licences").
 */
export const RECORD_LICENCES = Object.values(LICENCES)

export const ABOUT = 'Credits of the bird pictures that players sent, in assets/cards/birds-community, by card id. '
  + 'Each picture is its artist\'s and is not under the licence of the rest of the repository. '
  + 'The licence of a record says what its artist allowed. CC-BY-4.0: anyone may use the picture under the Creative Commons '
  + 'Attribution 4.0 International licence, https://creativecommons.org/licenses/by/4.0/. Wingsearch-only: the artist allowed '
  + 'Wingsearch to show the picture with the credit and to keep its file in this repository, and allowed nothing else. '
  + 'The repository is public, so GitHub\'s users can view the file and fork the repository on GitHub, as GitHub\'s terms have it for '
  + 'every public repository. '
  + 'Written by scripts/bird-art/bird-art.mjs; do not edit by hand.'

const REQUIRED = ['bird', 'scientific', 'name', 'licence', 'date', 'issue', 'changes', 'sha256']
const OPTIONAL = ['link']
// A file that keeps the folder in git while the pack is empty.
const KEEP = '.gitkeep'

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
export const pictureFile = (root, id) => join(root, PACK_DIR, `${id}.webp`)

/** The credit file as it is on disk. Throws a Refusal if it cannot be read as what it should be. */
export function readRecords(root) {
  let file
  try {
    file = JSON.parse(readFileSync(join(root, RECORD_FILE), 'utf8'))
  } catch (error) {
    throw new Refusal(`${RECORD_FILE} cannot be read: ${error.message}`)
  }
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  if (!isObject(file) || !isObject(file.pictures) || typeof file.about !== 'string' || Object.keys(file).join() !== 'about,pictures') {
    throw new Refusal(`${RECORD_FILE} is not { "about": "...", "pictures": { ... } }.`)
  }
  return file
}

/** The credit file's text: the records in the order of their card ids, the fields in one order, one field a line. */
function written(pictures) {
  const ordered = Object.keys(pictures).sort((a, b) => a - b).map(id => {
    const record = pictures[id]
    const fields = [...REQUIRED.slice(0, 3), ...OPTIONAL, ...REQUIRED.slice(3)].filter(key => record?.[key] !== undefined)
    return `    ${JSON.stringify(id)}: ${JSON.stringify(Object.fromEntries(fields.map(key => [key, record[key]])), null, 2).replaceAll('\n', '\n    ')}`
  })
  const body = ordered.length ? `{\n${ordered.join(',\n')}\n  }` : '{}'
  return `{\n  "about": ${JSON.stringify(ABOUT)},\n  "pictures": ${body}\n}\n`
}

/** Writes the credit file. */
export function writeRecords(root, pictures) {
  const path = join(root, RECORD_FILE)
  writeFileSync(path + '.new', written(pictures))
  renameSync(path + '.new', path)
}

/**
 * Everything that is wrong with the pack, as sentences; an empty list means picture, record and
 * index hold together:
 *   - every file in the pack's folder is `<id>.webp` and has a record;
 *   - every record has its file, and the record's sha256 is the file's;
 *   - the record's bird is the card with that id in the site's data, by both names;
 *   - the licence is one of the two, the issue a positive whole number, the date a day;
 *   - the name and the link are ones the import would take;
 *   - the file is a WebP of the pack's size that carries nothing but the picture;
 *   - the credit file is written the way the script writes it, so that a change to it reads as
 *     the one record that changed.
 */
export function checkPack(root) {
  const problems = []
  let pictures
  try {
    pictures = readRecords(root).pictures
  } catch (error) {
    return [error.message]
  }
  const cards = new Map(loadCards(root).map(card => [String(card.id), card]))
  const folder = join(root, PACK_DIR)
  const files = existsSync(folder) ? readdirSync(folder).filter(name => name !== KEEP) : []
  if (!existsSync(folder)) problems.push(`${PACK_DIR} is missing.`)

  for (const name of files) {
    const id = /^([1-9]\d*)\.webp$/.exec(name)?.[1]
    if (!id) problems.push(`${PACK_DIR}/${name} is not a picture of the pack (<card id>.webp).`)
    else if (!Object.hasOwn(pictures, id)) problems.push(`${PACK_DIR}/${name} has no record in ${RECORD_FILE}.`)
  }

  // Read as text: once parsed, a list of ids is in the order of the numbers whatever the file says.
  if (readFileSync(join(root, RECORD_FILE), 'utf8') !== written(pictures)) {
    problems.push(`${RECORD_FILE} is not written the way the script writes it: the records in the order of their card ids, `
      + 'the fields of a record in one order, each on a line of its own.')
  }
  for (const id of Object.keys(pictures)) {
    const record = pictures[id]
    const say = text => problems.push(`Record ${id}: ${text}`)
    if (!/^[1-9]\d*$/.test(id)) {
      say('its key is not a card id.')
      continue
    }
    if (record === null || typeof record !== 'object' || Array.isArray(record)) {
      say('it is not a record.')
      continue
    }
    problems.push(...recordProblems(id, record, cards))

    const path = pictureFile(root, id)
    if (!existsSync(path)) {
      say(`its picture ${PACK_DIR}/${id}.webp is missing.`)
      continue
    }
    const bytes = readFileSync(path)
    if (sha256(bytes) !== record.sha256) say(`its sha256 is not that of ${PACK_DIR}/${id}.webp (${sha256(bytes)}).`)
    const info = webpInfo(bytes)
    if (!info) say(`${PACK_DIR}/${id}.webp is not a WebP.`)
    else {
      if (info.width !== STORED.width || info.height !== STORED.height) {
        say(`${PACK_DIR}/${id}.webp is ${info.width} x ${info.height}, not the pack's ${STORED.width} x ${STORED.height}.`)
      }
      const extra = info.chunks.filter(type => !PICTURE_PARTS.includes(type))
      if (extra.length) say(`${PACK_DIR}/${id}.webp carries more than the picture (${extra.join(', ')}).`)
    }
  }
  return problems
}

/**
 * What is wrong with one record as a record, whatever its picture is: its fields, its bird, its
 * licence, its issue, its name, date and link. checkPack runs it on what is on disk, and the
 * commands that write run it on what they are about to write, so that nothing is written that
 * the check would then find wrong.
 */
function recordProblems(id, record, cards) {
  const problems = []
  const say = text => problems.push(`Record ${id}: ${text}`)
  const keys = Object.keys(record)
  for (const key of REQUIRED) if (!keys.includes(key)) say(`it has no "${key}".`)
  for (const key of keys) if (![...REQUIRED, ...OPTIONAL].includes(key)) say(`it has a field the record does not know, "${key}".`)

  const card = cards.get(String(id))
  if (!card) say('no bird or hummingbird card of the site has this id.')
  else if (record.bird !== card.name || record.scientific !== card.scientific) {
    say(`it is for ${JSON.stringify(record.bird)} (${JSON.stringify(record.scientific)}), but card ${id} is ${card.name} (${card.scientific}). `
      + 'Card ids move when a card is added to the data: the picture belongs with the bird the record names.')
  }
  if (!RECORD_LICENCES.includes(record.licence)) say(`its licence is ${JSON.stringify(record.licence)}, not one of ${RECORD_LICENCES.join(' and ')}.`)
  if (!Number.isInteger(record.issue) || record.issue < 1) say(`its issue is ${JSON.stringify(record.issue)}, not a positive whole number.`)
  if (typeof record.changes !== 'string' || !record.changes.trim()) say('it does not say what was changed.')
  for (const [what, check, value] of [['name', checkName, record.name], ['date', checkDate, record.date],
    ...(keys.includes('link') ? [['link', checkLink, record.link]] : [])]) {
    try {
      const result = check(value)
      if (what === 'link' && result.href !== value) say(`its link is not written as a browser reads it (${result.href}).`)
    } catch (error) {
      say(`its ${what} would not be taken: ${error.message}`)
    }
  }
  return problems
}

/**
 * A record as it will be written (a field without a value is not written), refused if the pack's
 * check would find it wrong. Nothing has been written when it throws.
 */
function soundRecord(root, id, record) {
  const whole = Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined))
  const problems = recordProblems(id, whole, new Map(loadCards(root).map(card => [String(card.id), card])))
  if (problems.length) throw new Refusal(`The record would not hold together, so nothing was written:\n  ${problems.join('\n  ')}`)
  return whole
}

/** Stops a command that writes when the pack does not hold together as it stands. */
export function requireSoundPack(root) {
  const problems = checkPack(root)
  if (problems.length) {
    throw new Refusal(`The pack does not hold together, so nothing was changed:\n  ${problems.join('\n  ')}`)
  }
}

/**
 * Puts a picture and its record into the pack in one step. `replace` says that the card may have
 * a picture already, which then goes with its record.
 */
export function addPicture(root, id, bytes, record, { replace = false } = {}) {
  const { pictures } = readRecords(root)
  if (Object.hasOwn(pictures, String(id)) && !replace) throw new Refusal(`Card ${id} has a picture already.`)
  const whole = soundRecord(root, id, { ...record, sha256: sha256(bytes) })
  mkdirSync(join(root, PACK_DIR), { recursive: true })
  const path = pictureFile(root, id)
  writeFileSync(path + '.new', bytes)
  renameSync(path + '.new', path)
  writeRecords(root, { ...pictures, [id]: whole })
}

/** Takes a card's picture and its record out in one step. Returns the record that went. */
export function removePicture(root, id) {
  const { pictures } = readRecords(root)
  const record = pictures[id]
  const path = pictureFile(root, id)
  if (!record && !existsSync(path)) throw new Refusal(`Card ${id} has no picture in the pack.`)
  rmSync(path, { force: true })
  const rest = { ...pictures }
  delete rest[id]
  writeRecords(root, rest)
  return record
}

/** Changes what a record shows of the artist: the name, the link, or both. The picture stays. */
export function changeCredit(root, id, { name, link }) {
  const { pictures } = readRecords(root)
  const record = pictures[id]
  if (!record) throw new Refusal(`Card ${id} has no picture in the pack.`)
  const changed = { ...record }
  if (name !== undefined) changed.name = name
  if (link === null) delete changed.link
  else if (link !== undefined) changed.link = link
  const whole = soundRecord(root, id, changed)
  writeRecords(root, { ...pictures, [id]: whole })
  return { before: record, after: whole }
}
