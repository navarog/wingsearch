// The "Fan art" part of a bird's page (src/app/fan-art) and the files beside the app that it has to
// agree with, which a spec in the browser cannot read:
//
// - The issue form. "Submit your art" opens the form with the bird's name and the card's id filled in,
//   and GitHub fills a field in from the parameter that has the field's id. The form is a file of
//   this repository, .github/ISSUE_TEMPLATE/bird-art.yml; where it is present (or BIRD_ART_FORM names
//   one) the link is held to it, and until then to the ids the form is to have.
// - The pages written at build time (tools/card-pages), which have the same part as text: the same
//   words, the same credits and the same link, for every bird and hummingbird card.
// - The language files: every string of the part is a row of the `Other` sheet in every language.
// - The import of a player's picture (scripts/bird-art), which says which licences a record can
//   hold: the part has to have words for each, because it does not show a record without them.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LICENCES, PICTURE_TEXT, PLAYER_CREDIT, ROBBIE_CREDIT, ROBBIE_HELPER, SUBMIT_FORM, SUBMIT_TEMPLATE, SUBMIT_TITLE, submitArtUrl,
} from '../src/app/fan-art/fan-art-words.ts'
import { LICENCES as FORM_LICENCES } from '../scripts/bird-art/form.mjs'
import { RECORD_LICENCES } from '../scripts/bird-art/pack.mjs'
import { fanArtStrings, wordsOf } from '../scripts/fan-art/list-strings.mjs'
import * as pages from '../tools/card-pages/card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path), 'utf8')
const template = read('src/app/fan-art/fan-art.component.html')
const cards = pages.loadCards(join(root, 'src', 'assets', 'data'))
const birds = cards.filter(card => card.CardType !== 'Bonus')
const languages = readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json'))

// ---- the link ----

// The parameters of the link that fill a field of the form in, and the field each is to fill.
const FIELDS = ['bird', 'card']

function formFile() {
  const path = process.env.BIRD_ART_FORM || join(root, '.github', 'ISSUE_TEMPLATE', SUBMIT_TEMPLATE)
  return existsSync(path) ? path : null
}

// The fields of an issue form, as far as the link needs them: each item of the form's `body` list
// with its type and its id. Read by the lines' own words; a form written in another layout than
// one field a list item gives no fields, and the test then says so.
function formFields(form) {
  const fields = []
  for (const line of form.split('\n')) {
    const item = line.match(/^\s*-\s+type:\s*["']?([\w-]+)["']?\s*$/)
    const id = line.match(/^\s+id:\s*["']?([\w-]+)["']?\s*$/)
    if (item) fields.push({ type: item[1], id: null })
    else if (id && fields.length) fields.at(-1).id ??= id[1]
  }
  return fields
}

test('the link opens the site\'s own issue form, and names in it the bird and the card and nothing else', () => {
  assert.equal(SUBMIT_FORM, 'https://github.com/navarog/wingsearch/issues/new')
  for (const card of birds) {
    const written = submitArtUrl(card['Common name'], card.id)
    const address = new URL(written)
    assert.equal(address.origin + address.pathname, SUBMIT_FORM)
    // Nothing of the visitor: no language, no setting, no address of the page.
    assert.deepEqual([...address.searchParams.keys()], ['template', 'title', ...FIELDS], card['Common name'])
    assert.equal(address.searchParams.get('template'), SUBMIT_TEMPLATE)
    assert.equal(address.searchParams.get('title'), SUBMIT_TITLE + card['Common name'])
    assert.equal(address.searchParams.get('bird'), card['Common name'])
    assert.equal(address.searchParams.get('card'), String(card.id))
    assert.equal(address.hash, '')
    // Every character that is not a letter, a digit or one of `-._~` is escaped, an apostrophe too.
    // Read in the address as the site writes it: `URL` escapes an apostrophe itself, so what it
    // hands back would not show one that the site had left as it is.
    assert.ok(written.startsWith(`${SUBMIT_FORM}?`), written)
    assert.match(written.slice(SUBMIT_FORM.length), /^\?[A-Za-z0-9%=&._~-]+$/, card['Common name'])
  }
  assert.equal(SUBMIT_TITLE, 'Bird art: ')
})

test('the link is written out for a name with an apostrophe and for one with a letter outside the plain Latin ones', () => {
  const named = name => birds.find(card => card['Common name'] === name)
  const address = name => submitArtUrl(name, named(name).id)
  assert.equal(address('Abbott\'s Booby'), 'https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml'
    + '&title=Bird%20art%3A%20Abbott%27s%20Booby&bird=Abbott%27s%20Booby&card=263')
  assert.equal(address('Kererū'), 'https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml'
    + '&title=Bird%20art%3A%20Kerer%C5%AB&bird=Kerer%C5%AB&card=300')
  assert.equal(decodeURIComponent(address('Abbott\'s Booby').split('?')[1]),
    'template=bird-art.yml&title=Bird art: Abbott\'s Booby&bird=Abbott\'s Booby&card=263')
  assert.equal(decodeURIComponent(address('Chiloé Wigeon').split('?')[1]),
    'template=bird-art.yml&title=Bird art: Chiloé Wigeon&bird=Chiloé Wigeon&card=618')
})

test('the link fills in fields the form has', () => {
  const file = formFile()
  if (!file) {
    // The form is not in this checkout yet. It is to be this file, with these two fields.
    assert.equal(SUBMIT_TEMPLATE, 'bird-art.yml')
    assert.deepEqual(FIELDS, ['bird', 'card'])
    return
  }
  assert.equal(basename(file), SUBMIT_TEMPLATE, 'the link names the form by its file name')
  const fields = formFields(readFileSync(file, 'utf8'))
  assert.ok(fields.length, `${file}: no field found; the form is written in a way this test does not read`)
  for (const name of FIELDS) {
    const field = fields.find(one => one.id === name)
    assert.ok(field, `the link fills in "${name}", and the form has no field with that id: ${fields.map(one => one.id).filter(Boolean).join(', ')}`)
    // GitHub fills in what can hold a text: a field that is a list of choices takes a text only if it is one of them.
    assert.ok(['input', 'textarea'].includes(field.type), `the form's field "${name}" is a ${field.type}, which a link cannot fill in with a text`)
  }
  // `template` and `title` are GitHub's own parameters; a field with one of those ids would be filled in with them.
  for (const taken of ['template', 'title']) assert.ok(!fields.some(one => one.id === taken), `the form has a field with the id "${taken}"`)
})

test('the form is read as a list of fields with their ids', () => {
  const form = ['name: Bird art', 'body:', '  - type: markdown', '    attributes:', '      value: Thanks', '  - type: input', '    id: bird',
    '    attributes:', '      label: Which bird?', '  - type: "input"', '    id: \'card\'', '  - type: dropdown', '    id: licence'].join('\n')
  assert.deepEqual(formFields(form), [{ type: 'markdown', id: null }, { type: 'input', id: 'bird' }, { type: 'input', id: 'card' },
    { type: 'dropdown', id: 'licence' }])
  assert.deepEqual(formFields('name: Bird art\nabout: a form of the old kind\n'), [])
})

// ---- the part's template ----

test('every link of the part leaves the site in a tab of its own, tells the other site nothing of the page, and is not counted', () => {
  const links = [...template.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag)
  assert.equal(links.length, 4, 'the helper of Robbie, a player\'s own link, the licence and the form')
  for (const link of links) {
    assert.match(link, /target="_blank"/, link)
    const rel = link.match(/rel="([^"]*)"/)?.[1].split(' ') ?? []
    assert.ok(rel.includes('noopener') && rel.includes('noreferrer'), link)
    assert.match(link, /\[href\]="(picture\.link|picture\.licence\.href|helper\.href|submitUrl)"/, link)
  }
  // No event and no parameter is counted for the part: nothing in it is handed to the analytics.
  assert.doesNotMatch(template, /appAnalyticsEvent|sendEvent|gtag/i)
  for (const file of ['fan-art.component.ts', 'fan-art.ts', 'fan-art-words.ts', 'community-art.service.ts']) {
    assert.doesNotMatch(read(`src/app/fan-art/${file}`), /Analytics|sendEvent|gtag|document\.cookie|location\.|navigator\./, file)
  }
  // A player's name and link are a stranger's: the name is text, and the link is in an `href` and nowhere else.
  assert.doesNotMatch(template.replace(/\[innerHTML\]="(fanArtBeakIcons|regularBeakIcons) \|\| words\('Neither'\) \| iconize"/g, ''),
    /innerHTML|iconize|bypassSecurity/, 'only the beak symbols of the Fan Art Pack are markup')
  assert.doesNotMatch(template, /\|\s*translate\b/, 'the pipe is pure and does not run again when the language file arrives; use words()')
})

test('a picture of the part is left to the browser to ask for, has a text and has its place before it arrives', () => {
  const pictures = [...template.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag)
  assert.equal(pictures.length, 1)
  assert.match(pictures[0], /loading="lazy"/)
  assert.match(pictures[0], /\[alt\]="pictureText\(picture\)"/)
  assert.match(pictures[0], /\[attr\.width\]="picture\.width"/)
  assert.match(pictures[0], /\[attr\.height\]="picture\.height"/)
  assert.match(template, /\[style\.aspect-ratio\]="picture\.width \+ ' \/ ' \+ picture\.height"/)
})

// ---- the licences ----

// The part leaves out, without a word, a record whose licence it has no name and link for: a picture
// is not shown without its credit. So a licence that the import starts to accept has to get its words
// here first, or the first picture under it is shown nowhere and its bird's page says that it has none.
test('the part has words for every licence a record can hold, and for no other', () => {
  const held = [...RECORD_LICENCES].sort()
  const add = 'give it a name and a link in LICENCES of src/app/fan-art/fan-art-words.ts and of tools/card-pages/card-pages.mjs'
  assert.deepEqual(Object.keys(LICENCES).sort(), held, `the licences the import writes into a record are not those the part has words for; ${add}`)
  assert.deepEqual(Object.keys(pages.LICENCES).sort(), held, `the same for the pages written at build time; ${add}`)
  // The form's choices are written into a record as one of the import's list.
  assert.deepEqual([...new Set(Object.values(FORM_LICENCES))].sort(), held, 'what the form\'s choices are called in a record')
  for (const [licence, { name, href }] of Object.entries(LICENCES)) {
    assert.ok(name.trim(), licence)
    assert.match(href, /^https:\/\/[^\s"'<>]+$/, licence)
  }
})

// ---- the words ----

// TranslatePipe reads a key with its no-break spaces as plain ones.
const plain = key => key.replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ')

test('every string of the part is a row of every language file', () => {
  const strings = fanArtStrings()
  for (const string of ['Fan art', 'Fan Art Pack', 'No fan art for this bird yet.', 'Submit your art', 'opens GitHub in a new tab',
    'You need a GitHub account. The picture must be your own work and not made with AI.', PICTURE_TEXT, ROBBIE_CREDIT, PLAYER_CREDIT]) {
    assert.ok(strings.includes(string), `"${string}" is no longer among the part's strings: ${strings.join(' | ')}`)
  }
  assert.equal(languages.length, 11)
  for (const language of languages) {
    const other = new Set(Object.keys(JSON.parse(read(`src/assets/data/i18n/${language}`)).other).map(plain))
    assert.deepEqual(strings.filter(string => !other.has(string)), [], `${language} has no row for these; run scripts/fan-art/add-strings.py`)
  }
})

// A sentence with a place in it is filled in after it is translated. The part does not use a
// translation that has lost a place, so such a row would be English for good.
test('a translation of a sentence of the part keeps its places', () => {
  const places = text => (text.match(/\{[a-z]+\}/g) || []).sort()
  assert.deepEqual([PICTURE_TEXT, ROBBIE_CREDIT, PLAYER_CREDIT].map(places), [['{artist}', '{bird}'], ['{name}'], ['{artist}']])
  for (const language of languages) {
    const other = JSON.parse(read(`src/assets/data/i18n/${language}`)).other
    for (const sentence of [PICTURE_TEXT, ROBBIE_CREDIT, PLAYER_CREDIT]) {
      const translated = other[sentence]?.Translated
      if (translated) assert.deepEqual(places(translated), places(sentence), `${language}: ${sentence}`)
    }
  }
})

// ---- the pages written at build time ----

test('the page written at build time has the app\'s link for every bird and hummingbird card', () => {
  assert.equal(birds.length, 747)
  for (const card of birds) {
    assert.equal(pages.submitArtUrl(card['Common name'], card.id), submitArtUrl(card['Common name'], card.id), card['Common name'])
    assert.equal(pages.describeCard(card).fanArt.submit, submitArtUrl(card['Common name'], card.id))
  }
  assert.deepEqual([pages.SUBMIT_FORM, pages.SUBMIT_TEMPLATE, pages.SUBMIT_TITLE], [SUBMIT_FORM, SUBMIT_TEMPLATE, SUBMIT_TITLE])
})

test('the page written at build time says the part in the app\'s words', () => {
  const words = pages.FAN_ART_WORDS
  assert.equal(words.robbie, ROBBIE_CREDIT)
  assert.equal(words.player, PLAYER_CREDIT)
  // The others are the strings the part's template hands to the translation, letter for letter.
  const app = wordsOf(template)
  const { robbie, player, ...written } = words
  for (const [name, text] of Object.entries(written)) assert.ok(app.includes(text), `${name}: the app does not say "${text}"`)
  // And none of the part's strings is missing there, but the text of a picture: the page written at build time has none.
  assert.deepEqual(fanArtStrings().filter(string => !Object.values(words).includes(string)).sort(), ['Neither', PICTURE_TEXT].sort())
  assert.deepEqual(pages.LICENCES, LICENCES)
  assert.deepEqual(pages.ROBBIE_HELPER, ROBBIE_HELPER)
})
