// What a submission says: the answers of the "Bird art" issue form, read from the issue's text.
//
// Everything here was written by a stranger. It is read as text, compared with what the form
// offers, and kept or refused. Nothing of it is run, followed, shown as markup, or used in a file
// name. The only parts that reach the credit record are the name (exactly as typed), the link (as
// a browser would read it) and the licence (one of two fixed words).

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** A plain sentence for the person running the script; the command ends without doing anything. */
export class Refusal extends Error {}

// The form's own words: .github/ISSUE_TEMPLATE/bird-art.yml. GitHub writes each answer under a
// heading with the field's label, so this table is the contract between the form and this script:
// the fields by their ids, in the form's order, each with its label, its kind and whether the form
// lets it be left empty. test/bird-art-form.test.mjs reads the form file and fails when the two
// differ, whichever side was changed. A link to the form can fill `bird` and `card`, by these ids.
export const FIELDS = {
  bird: { label: 'Which bird?', type: 'input', required: true },
  card: { label: 'Number of the bird\'s page on Wingsearch', type: 'input', required: false },
  picture: { label: 'Your picture', type: 'textarea', required: true },
  name: { label: 'Name to show with the picture', type: 'input', required: true },
  link: { label: 'Link for your name', type: 'input', required: false },
  licence: { label: 'Licence', type: 'dropdown', required: true },
  statements: { label: 'Your statements', type: 'checkboxes', required: true },
}

/** The heading of each field in an issue's text. */
export const LABELS = Object.fromEntries(Object.entries(FIELDS).map(([id, field]) => [id, field.label]))

/**
 * A heading the form had while it was being written and no longer has. An issue that still
 * carries it is read like any other, and what stands under it is not read.
 */
export const NOT_ASKED_ANY_MORE = ['How did you make it?']

/**
 * A heading and a box are compared blind to which apostrophe is written: the straight one of the
 * form's file, or the typographic one (U+2019) that an editor or a keyboard may put in its place.
 * Nothing else is taken for the same: every other character has to be the form's.
 */
const plainApostrophe = text => text.replace(/\u2019/g, '\'')

/**
 * The two choices of the form's licence field, and what the credit record calls them. The second
 * is no licence to anyone else: it is the artist's permission to show the picture on Wingsearch
 * with the credit and to keep its file in the site's repository (README.md, "The two licences").
 */
export const LICENCES = {
  'CC BY 4.0 (anyone may use the picture, with credit to me)': 'CC-BY-4.0',
  'Wingsearch only (permission to show the picture on Wingsearch, with credit to me)': 'Wingsearch-only',
}

/** The form's three boxes. Each must be ticked. */
export const STATEMENTS = [
  'I made this myself',
  'It is not AI-generated',
  'I\'m 13 or over',
]

/** What GitHub writes for an optional field left empty. */
const NO_ANSWER = '_No response_'

/** The longest name and link that are taken, in characters, and the longest issue text, in bytes. */
export const NAME_MAX = 80
export const LINK_MAX = 200
export const BODY_MAX = 100_000
/** The longest answer to "Which bird?" and the longest title that are read, in characters. */
export const BIRD_MAX = 200

// A file as GitHub writes it into a text box it was dragged into: its address. GitHub's page
// "About anonymized URLs" says such files are "hosted under github.com/user-attachments/".
// A dot at the end is not taken with the address: it ends the sentence the address stands in.
const UPLOAD = /https:\/\/github\.com\/user-attachments\/[A-Za-z0-9/_~%.-]*[A-Za-z0-9/_~%-]/g

/**
 * Whether an address is the one it looks like. A browser reads `..` in a path, also written
 * `%2e%2e`, as a step up, so an address that begins as an upload's can be one of another part of
 * github.com; such an address is not what a browser makes of it, and is not taken for an upload.
 */
function asWritten(address) {
  try {
    return new URL(address).href === address
  } catch {
    return false
  }
}

/**
 * Whether an address names a file. One that ends in a slash names a folder: that is what is left
 * of `.../assets/..` or `.../assets/1/.` once the dots at its end are not taken with it, and it
 * is not an upload either.
 */
const namesFile = address => !address.endsWith('/')

/** The addresses of the files that were uploaded into an answer, each once, in the answer's order. */
export const uploads = answer => [...new Set((answer.match(UPLOAD) || []).filter(asWritten).filter(namesFile))]

// Characters that change the direction of the text around them.
const DIRECTION = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu
// Characters that take no room on screen: format characters, fillers, the blank of Braille.
const INVISIBLE = /[\p{Cf}\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u2800\u3164\uFFA0]/gu
// Private-use and unassigned code points: no font agrees on what they are.
const NO_MEANING = /[\p{Co}\p{Cn}]/gu
// Spaces other than the plain one.
const OTHER_SPACE = /(?! )\p{Zs}/gu
// Never taken: control characters, line and paragraph separators, halves of a surrogate pair.
const REFUSED = /[\p{Cc}\p{Zl}\p{Zp}\p{Cs}]/u

const codePoint = char => 'U+' + char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')
const listed = (text, pattern) => [...new Set(text.match(pattern) || [])].map(codePoint).join(', ')

/**
 * A stranger's text made safe to print on a terminal: in quotes, with every character that is
 * not plainly visible written as its code point, and cut at `max` characters.
 */
export function show(text, max = 120) {
  const chars = [...String(text)]
  const shown = chars.slice(0, max).map(char =>
    /[\p{C}\p{Zl}\p{Zp}\u034F\u115F\u1160\u2800\u3164\uFFA0]/u.test(char) || (char !== ' ' && /\p{Zs}/u.test(char))
      ? `\\u{${char.codePointAt(0).toString(16)}}` : char).join('')
  return `"${shown}"` + (chars.length > max ? ` (cut: ${chars.length} characters in all)` : '')
}

/**
 * The name to credit. It is kept exactly as typed, so the rules only say what cannot be a name at
 * all: nothing, a line break or another control character, more than NAME_MAX characters. What a
 * reader could be misled by is returned as notes, for the eye.
 */
export function checkName(name) {
  if (typeof name !== 'string' || !name.trim()) throw new Refusal('The name to credit is empty.')
  if (REFUSED.test(name)) {
    throw new Refusal(`The name to credit holds a line break or a control character: ${show(name)}. `
      + 'Ask for a name without it.')
  }
  const length = [...name].length
  if (length > NAME_MAX) {
    throw new Refusal(`The name to credit is ${length} characters long; at most ${NAME_MAX} are taken: ${show(name)}.`)
  }
  // Each kind is listed, and noted when the list is not empty. (Not `pattern.test(name)`: these
  // patterns find every match, and such a pattern remembers where its last test ended, so the
  // next name would be searched from there and a character before that place missed.)
  const notes = []
  const direction = listed(name, DIRECTION)
  if (direction) notes.push(`characters that change the direction of text (${direction})`)
  const invisible = listed(name.replace(DIRECTION, ''), INVISIBLE)
  if (invisible) notes.push(`characters that are not seen (${invisible})`)
  const noMeaning = listed(name, NO_MEANING)
  if (noMeaning) notes.push(`characters without a fixed meaning (${noMeaning})`)
  const otherSpace = listed(name, OTHER_SPACE)
  if (otherSpace) notes.push(`spaces that are not the plain space (${otherSpace})`)
  if (/[<>]|\]\(/.test(name)) notes.push('characters of markup (< > or ](...)): the site must show them as written')
  return { name, length, notes }
}

/**
 * The link for the name: one plain https address. Returns it as a browser reads it (`href`), so
 * what is stored is what a click would open. That form is the one the limit is for: a browser
 * writes a letter outside the plain Latin ones as six or nine characters, so an address of 70
 * typed characters can be 280 long once stored. The stored form is itself a link this function
 * takes and returns unchanged, which is what lets the pack's check run it on a record.
 */
export function checkLink(link) {
  if (typeof link !== 'string' || !link) throw new Refusal('The link is empty.')
  if ([...link].length > LINK_MAX) {
    throw new Refusal(`The link is ${[...link].length} characters long; at most ${LINK_MAX} are taken.`)
  }
  if (/[\s\p{C}\p{Z}<>"'`\\]/u.test(link)) {
    throw new Refusal(`The link is not one plain address (it holds a space, a quote, a backslash or a character that is not seen): ${show(link)}.`)
  }
  if (!/^https:\/\//i.test(link)) throw new Refusal(`The link does not begin with https:// : ${show(link)}.`)
  let url
  try {
    url = new URL(link)
  } catch {
    throw new Refusal(`The link is not an address: ${show(link)}.`)
  }
  if (url.protocol !== 'https:') throw new Refusal(`The link does not begin with https:// : ${show(link)}.`)
  // Looked for in the text as well: an address may hide its host behind "name@".
  if (url.username || url.password || /^https:\/\/[^/?#]*@/i.test(link)) {
    throw new Refusal(`The link holds a user name or a password before the site's name: ${show(link)}.`)
  }
  const host = url.hostname
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.startsWith('[') || host.endsWith('.')) {
    throw new Refusal(`The link does not name a site (${show(host)}): ${show(link)}.`)
  }
  const { href } = url
  if (href.length > LINK_MAX) {
    throw new Refusal(`The link is ${[...link].length} characters long as typed and ${href.length} as a browser writes it `
      + `(a letter outside the plain Latin ones counts several times); at most ${LINK_MAX} are taken: ${show(link)}.`)
  }
  // What is stored must be a link that is taken, and must stay as it is when it is read again.
  if (href !== link) {
    let again
    try {
      again = checkLink(href)
    } catch (error) {
      throw new Refusal(`The link cannot be stored as a browser writes it (${show(href, LINK_MAX)}): ${error.message}`)
    }
    if (again.href !== href) throw new Refusal(`The link does not stay the same when a browser reads it twice: ${show(link)}.`)
  }
  const notes = []
  if (/(^|\.)xn--/.test(host)) {
    notes.push(`the site's name is not in plain Latin letters; a browser reads it as ${host}`)
  }
  if (url.port) notes.push(`it names a port (${url.port})`)
  return { href, host, notes }
}

/** A day as the record keeps it: YYYY-MM-DD, a real day, and not after today. */
export function checkDate(text, today = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const day = match && new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]))
  if (!day || day.toISOString().slice(0, 10) !== text) throw new Refusal(`The date is not a day written as YYYY-MM-DD: ${show(text)}.`)
  // A day of grace for the time zones: the form may have been sent on a day that has not begun here.
  if (day.getTime() > today.getTime() + 24 * 3600 * 1000) throw new Refusal(`The date ${text} has not come yet.`)
  return text
}

/**
 * The answers in the text of an issue made with the form. The form's headings must each be there
 * once, in the form's order: a heading that is missing, twice there or out of place means the text
 * was changed by hand or a field holds a heading of its own, and the text is refused rather than
 * guessed at. A heading the form no longer has (NOT_ASKED_ANY_MORE) is read over, with what
 * stands under it.
 */
export function parseIssueBody(text) {
  if (Buffer.byteLength(text) > BODY_MAX) throw new Refusal(`The issue's text is longer than ${BODY_MAX} bytes.`)
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const keys = Object.keys(LABELS)
  const byLabel = new Map(keys.map(key => [plainApostrophe(LABELS[key]), key]))
  const dropped = new Set(NOT_ASKED_ANY_MORE.map(plainApostrophe))
  // Every heading that ends the answer before it: the form's own, and one no longer asked, which has no key.
  const marks = []
  lines.forEach((line, index) => {
    if (!line.startsWith('### ')) return
    const heading = plainApostrophe(line.slice(4).trim())
    if (byLabel.has(heading)) marks.push({ key: byLabel.get(heading), index })
    else if (dropped.has(heading)) marks.push({ index })
  })
  const found = marks.filter(mark => mark.key)
  for (const key of keys) {
    const count = found.filter(heading => heading.key === key).length
    if (count === 0) throw new Refusal(`The issue's text has no heading "${LABELS[key]}": it was not made with the form, or it was changed.`)
    if (count > 1) {
      throw new Refusal(`The issue's text has the heading "${LABELS[key]}" ${count} times: it was changed, or an answer holds a heading.`)
    }
  }
  if (found.some((heading, position) => heading.key !== keys[position])) {
    throw new Refusal('The issue\'s text has the form\'s headings in another order than the form: it was changed.')
  }
  const answers = {}
  marks.forEach(({ key, index }, position) => {
    if (!key) return
    const end = position + 1 < marks.length ? marks[position + 1].index : lines.length
    const answer = lines.slice(index + 1, end).join('\n').trim()
    answers[key] = answer === NO_ANSWER ? '' : answer
  })
  const oneLine = key => {
    if (answers[key].includes('\n')) throw new Refusal(`The answer under "${LABELS[key]}" is more than one line: ${show(answers[key])}.`)
    return answers[key]
  }

  const bird = oneLine('bird')
  if (!bird) throw new Refusal('The form names no bird.')
  if ([...bird].length > BIRD_MAX) {
    throw new Refusal(`The answer under "${LABELS.bird}" is ${[...bird].length} characters long; a bird's name is at most ${BIRD_MAX}: ${show(bird)}.`)
  }
  // The card's number is the link's to fill, and a person may leave it empty or write it their
  // own way. It is read when it is a number or the address of a card's page, and nothing else is
  // looked for in it. An answer that is neither is not a reason to refuse the picture, since the
  // name says which bird it is: it is handed on as it is, to be told to the person at the keyboard.
  const cardText = oneLine('card')
  const cardNumber = [...cardText].length <= BIRD_MAX
    && (/^#?([1-9]\d{0,5})$/.exec(cardText) || /^(?:https:\/\/)?[\w.-]+(?:\/[\w.-]+)*\/card\/([1-9]\d{0,5})\/?(?:[?#]\S*)?$/.exec(cardText))
  const name = oneLine('name')
  const link = oneLine('link')
  const licenceText = oneLine('licence')
  if (!licenceText) throw new Refusal('No licence is chosen. The picture can only be used under one of the two the form offers.')
  if (!Object.hasOwn(LICENCES, licenceText)) {
    throw new Refusal(`The licence is not one of the two the form offers: ${show(licenceText)}.`)
  }

  // The three boxes, word for word, each ticked. GitHub writes a ticked box as "- [X]".
  const ticks = answers.statements.split('\n').filter(line => line.trim()).map(line => /^- \[([ xX])\] (.*)$/.exec(line.trim()))
  if (ticks.length !== STATEMENTS.length || ticks.some((tick, i) => !tick || plainApostrophe(tick[2].trim()) !== plainApostrophe(STATEMENTS[i]))) {
    throw new Refusal(`The boxes under "${LABELS.statements}" are not the form's ${STATEMENTS.length}, word for word: the text was changed.`)
  }
  const missing = STATEMENTS.filter((statement, i) => ticks[i][1] === ' ')
  if (missing.length) {
    throw new Refusal(`${missing.length > 1 ? 'These boxes are' : 'This box is'} not ticked: ${missing.map(statement => `"${statement}"`).join(', ')}. `
      + `The picture can only be used when all ${STATEMENTS.length} are.`)
  }

  return {
    bird,
    ...(cardNumber ? { card: Number(cardNumber[1]) } : cardText ? { cardNotRead: cardText } : {}),
    // Where the picture is, as far as the text says: the files uploaded under "Your picture".
    pictures: uploads(answers.picture),
    name,
    link,
    licence: LICENCES[licenceText],
    ticked: ticks.length,
  }
}

/** A name as it is compared: without accents, case and punctuation. */
const key = text => String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const KINDS = { Bird: 'a bird card', Hummingbird: 'a hummingbird card' }

// A card's id as an issue may carry it: "card 182", "card #182", or the address of the card's page, ".../card/182".
const CARD_ID = /\bcard[\s/#:]*(\d{1,6})\b/i
const CARD_ID_ALL = new RegExp(CARD_ID.source, 'gi')

/**
 * The cards that have a bird picture: the birds and the hummingbird cards of the site's data, each
 * with the names it goes by: its English name, its scientific name, and its name in every language
 * file (the form asks for "the name as it is printed on the card").
 */
export function loadCards(root) {
  const data = join(root, 'src', 'assets', 'data')
  const read = file => JSON.parse(readFileSync(join(data, file), 'utf8'))
  const cards = [...read('master.json'), ...read('hummingbirds.json')].map(card => ({
    id: card.id,
    kind: card.CardType,
    name: card['Common name'],
    scientific: card['Scientific name'],
    // A bird's power has a painted band unless it is white or the bird has none.
    paintedPower: card.CardType === 'Bird' && !!card.Color && card.Color.toLowerCase() !== 'white',
    names: new Set([key(card['Common name']), key(card['Scientific name'])].filter(Boolean)),
  }))
  const byId = new Map(cards.map(card => [String(card.id), card]))
  let languages = []
  try {
    languages = readdirSync(join(data, 'i18n')).filter(file => file.endsWith('.json'))
  } catch { /* a checkout without language files still knows the English names */ }
  for (const file of languages) {
    for (const [id, row] of Object.entries(read(join('i18n', file)).birds || {})) {
      const translated = key(row?.['Common name'])
      if (translated) byId.get(id)?.names.add(translated)
    }
  }
  return cards
}

export const describeCard = card => `card ${card.id}, ${card.name} (${card.scientific}), ${KINDS[card.kind]}`

/**
 * The card a submission is for. The form's answer is a name ("Acorn Woodpecker (Melanerpes
 * formicivorus)"); a card id may come with it: from the person running the script (`given`), else
 * from the form's own field for it (`written`), else written as "card <id>" or ".../card/<id>" in
 * the name's answer or in the issue's title. An id never stands alone against the name: where
 * both are known they must be the same card.
 */
export function findCard(cards, answer, { given, written, title = '' } = {}) {
  // Both are a stranger's text and are searched with patterns: neither is read past BIRD_MAX.
  if ([...answer].length > BIRD_MAX) throw new Refusal(`The form's bird is ${[...answer].length} characters long; a bird's name is at most ${BIRD_MAX}.`)
  title = [...String(title)].slice(0, BIRD_MAX).join('')
  // The name, without an address or a "card <id>" written beside it; those are read further down.
  const plain = answer.replace(/https?:\/\/\S+/gi, ' ').replace(CARD_ID_ALL, ' ')
  const outer = plain.replace(/\([^)]*\)/g, ' ')
  const inner = [...plain.matchAll(/\(([^)]*)\)/g)].map(match => match[1])
  const wanted = new Set([answer, plain, outer, ...inner].map(key).filter(Boolean))
  const named = cards.filter(card => [...wanted].some(name => card.names.has(name)))
  const list = found => found.map(card => `${card.id} ${card.name}, ${KINDS[card.kind]}`).join('; ')

  let id = given
  let from = '--card'
  if (id == null && written != null) [id, from] = [written, 'the form\'s card number']
  if (id == null) {
    const inText = CARD_ID.exec(title) || CARD_ID.exec(answer)
    if (inText) [id, from] = [Number(inText[1]), 'the issue']
  }
  if (id != null) {
    const card = cards.find(candidate => candidate.id === Number(id))
    if (!card) throw new Refusal(`There is no bird or hummingbird card with the id ${show(String(id))} (from ${from}).`)
    if (named.length && !named.includes(card)) {
      throw new Refusal(`The form names ${show(answer)}, which is ${list(named)}; ${from} says ${describeCard(card)}. They must be the same card.`)
    }
    if (!named.length && given == null) {
      throw new Refusal(`The form names ${show(answer)}: no card of the site goes by that name. If you know the card, say it with --card <id>.`)
    }
    return { card, byName: named.length > 0 }
  }
  if (!named.length) {
    throw new Refusal(`The form names ${show(answer)}: no card of the site goes by that name. If you know the card, say it with --card <id>.`)
  }
  if (named.length > 1) {
    throw new Refusal(`The form names ${show(answer)}, and ${named.length} cards go by that name: ${list(named)}. Say which with --card <id>.`)
  }
  return { card: named[0], byName: true }
}
