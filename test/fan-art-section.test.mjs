// The "Fan art" part of a bird's page (src/app/fan-art) and the files beside the app that it has to
// agree with, which a spec in the browser cannot read:
//
// - The issue form. "Submit your art" opens the form with the bird's name and the card's id filled in,
//   and GitHub fills a field in from the parameter that has the field's id. The form is a file of
//   this repository, .github/ISSUE_TEMPLATE/bird-art.yml, and the link is held to it: to its file
//   name, and to two of its fields.
// - The pages written at build time (tools/card-pages), which have the same part: the same words,
//   the same pictures with the same credits and the same link, for every bird and hummingbird card.
// - The line about the beak of a bird's Fan Art Pack card (src/app/bird-card/pack-beak), which stood
//   in the part once and is written at build time too, in the app's words.
// - The language files: every string of the part is a row of the `Other` sheet in every language.
// - The import of a player's picture (scripts/bird-art), which says what a record's `licence` can
//   be: the part has to have words for each, because it does not show a record without them. One
//   of the two is no licence but the artist's permission, and its words name no licence.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LICENCES, PERMISSION_CREDIT, PICTURE_TEXT, PLAYER_CREDIT, ROBBIE_CREDIT, ROBBIE_HELPER, SUBMIT_FORM, SUBMIT_TEMPLATE, SUBMIT_TITLE,
  submitArtUrl,
} from '../src/app/fan-art/fan-art-words.ts'
import { LICENCES as FORM_LICENCES } from '../scripts/bird-art/form.mjs'
import { RECORD_LICENCES } from '../scripts/bird-art/pack.mjs'
import { fanArtStrings, wordsOf } from '../scripts/fan-art/list-strings.mjs'
import * as pages from '../tools/card-pages/card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path), 'utf8')
const template = read('src/app/fan-art/fan-art.component.html')
const beakTemplate = read('src/app/bird-card/pack-beak/pack-beak.component.html')
const cards = pages.loadCards(join(root, 'src', 'assets', 'data'))
const birds = cards.filter(card => card.CardType !== 'Bonus')
const languages = readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json'))

// ---- the link ----

// The parameters of the link that fill a field of the form in, and the field each is to fill.
const FIELDS = ['bird', 'card']

// The form the link opens: the file of this repository that has the name the link gives GitHub.
const FORM = join('.github', 'ISSUE_TEMPLATE', SUBMIT_TEMPLATE)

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

test('the link opens a form the repository has, and fills in fields the form has', () => {
  assert.ok(existsSync(join(root, FORM)), `the link opens the form "${SUBMIT_TEMPLATE}", and the repository has no ${FORM}`)
  const form = read(FORM)
  // The title the link gives the issue begins as the form's own title does.
  assert.equal(form.match(/^title:\s*"([^"]*)"\s*$/m)?.[1], SUBMIT_TITLE, 'the form\'s own title')
  const fields = formFields(form)
  assert.ok(fields.length, `${FORM}: no field found; the form is written in a way this test does not read`)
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
  assert.doesNotMatch(template, /innerHTML|iconize|bypassSecurity/, 'nothing in the part is markup')
  assert.doesNotMatch(template, /\|\s*translate\b/, 'the pipe is pure and does not run again when the language file arrives; use words()')
})

// The part is its heading, the pictures with their credits or the sentence that there are none, and
// the way to send a picture. A credit is written in one place, under a picture's place, and the
// sentence is the other branch of the same question, so the template cannot draw a heading or a
// credit over nothing. (What the part draws for every bird is held by fan-art.spec.ts.)
test('the part\'s template writes a credit only under a picture\'s place, and the sentence wherever there is no picture', () => {
  const bare = template.replace(/<!--[\s\S]*?-->/g, '')
  assert.deepEqual([...bare.matchAll(/<(h[1-6])\b/g)].map(([, tag]) => tag), ['h2'], 'the part\'s own heading and no other')
  assert.equal(bare.split('<figcaption>').length - 1, 1, 'one place for a credit')
  assert.match(bare, /<figure class="piece">\s*<div class="frame" \[style\.aspect-ratio\]="[^"]+">[\s\S]*?<\/div>\s*<figcaption>/,
    'the credit follows the picture\'s place, inside one figure')
  assert.match(bare, /@if \(pictures\.length\) \{\s*<ul class="pictures">[\s\S]*<\/ul>\s*\} @else \{\s*<p class="none">\{\{words\('No fan art for this bird yet\.'\)\}\}<\/p>\s*\}\s*<p class="submit">/,
    'the pictures, or else the sentence, and then the way to send a picture')
  // Nothing of the publisher's Fan Art Pack, of whose cards the site has no picture.
  assert.doesNotMatch(template + read('src/app/fan-art/fan-art.component.ts').replace(/\/\*\*[\s\S]*?\*\//, ''), /Fan Art Pack|flavor|beak/i)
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

// The part leaves out, without a word, a record whose licence it has no words for: a picture is not
// shown without its credit. So what the import starts to accept has to get its words here first, or
// the first picture under it is shown nowhere and its bird's page says that it has none.
test('the part has words for every licence a record can hold, and for no other', () => {
  const held = [...RECORD_LICENCES].sort()
  const add = 'give it its words in LICENCES of src/app/fan-art/fan-art-words.ts and of tools/card-pages/card-pages.mjs'
  assert.deepEqual(Object.keys(LICENCES).sort(), held, `the licences the import writes into a record are not those the part has words for; ${add}`)
  assert.deepEqual(Object.keys(pages.LICENCES).sort(), held, `the same for the pages written at build time; ${add}`)
  // The form's choices are written into a record as one of the import's list.
  assert.deepEqual([...new Set(Object.values(FORM_LICENCES))].sort(), held, 'what the form\'s choices are called in a record')
  // A licence has a name, which the credit shows, and a page, which the name leads to.
  const licences = Object.entries(LICENCES).filter(([, words]) => words)
  assert.ok(licences.length, 'no licence with a name')
  for (const [licence, { name, href }] of licences) {
    assert.ok(name.trim(), licence)
    assert.match(href, /^https:\/\/[^\s"'<>]+$/, licence)
  }
})

// The form's second choice is not a licence: it is the artist's permission for this site alone
// (scripts/bird-art/README.md, "The two licences"). Whatever shows such a picture prints no
// licence's name beside it and says that the picture is the artist's and is used with permission.
test('a picture that is shown by its artist\'s permission is credited without the name of a licence', () => {
  assert.deepEqual(Object.keys(LICENCES).filter(licence => LICENCES[licence] === null), ['Wingsearch-only'],
    'the one thing a record can hold that is no licence; a licence has a name and a link')
  assert.match(PERMISSION_CREDIT, /artist/)
  assert.match(PERMISSION_CREDIT, /permission/)
  assert.doesNotMatch(PERMISSION_CREDIT, /licen[cs]e|\bCC\b|Creative Commons|Wingsearch-only/i)
  // The template prints the licence's name only where there is one, and the sentence otherwise.
  assert.match(template, /@if \(picture\.licence\) \{<a \[href\]="picture\.licence\.href"[^>]*>\{\{picture\.licence\.name\}\}/)
  assert.match(template, /\} @else \{<span class="permission">\{\{permission\}\}<\/span>\}/)
  assert.match(read('src/app/fan-art/fan-art.component.ts'), /return this\.words\(PERMISSION_CREDIT\)/)
  // The same on the pages written at build time, for a made-up record of each kind.
  const kereru = cards.find(card => card['Common name'] === 'Kererū')
  const record = licence => ({ bird: kereru['Common name'], scientific: kereru['Scientific name'], name: 'Jane Example', licence,
    date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64) })
  const credit = licence => pages.renderFanArt(pages.describeFanArt(kereru, { robbie: {}, pictures: { [kereru.id]: record(licence) } }))
    .find(line => line.startsWith('<ul'))
  assert.equal(credit('Wingsearch-only'), `<ul class="card-summary-art"><li><img src="assets/cards/birds-community/${kereru.id}.webp" `
    + `alt="Kererū, fan art by Jane Example" width="220" height="330">By Jane Example · ${PERMISSION_CREDIT} · adapted to fit the card</li></ul>`)
  assert.match(credit('CC-BY-4.0'), /· <a href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"[^>]*>CC BY 4\.0<\/a> · adapted to fit the card/)
})

// ---- the words ----

// TranslatePipe reads a key with its no-break spaces as plain ones.
const plain = key => key.replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ')

test('every string of the part is a row of every language file', () => {
  const strings = fanArtStrings()
  for (const string of ['Fan art', 'No fan art for this bird yet.', 'Submit your art', 'opens GitHub in a new tab',
    'You need a GitHub account. The picture must be your own work and not made with AI.', PICTURE_TEXT, ROBBIE_CREDIT, PLAYER_CREDIT,
    PERMISSION_CREDIT]) {
    assert.ok(strings.includes(string), `"${string}" is no longer among the part's strings: ${strings.join(' | ')}`)
  }
  assert.equal(languages.length, JSON.parse(read('i18n/languages.json')).length - 1, 'a language file for every language of the list but English')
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
  assert.equal(words.picture, PICTURE_TEXT)
  assert.equal(words.robbie, ROBBIE_CREDIT)
  assert.equal(words.player, PLAYER_CREDIT)
  assert.equal(words.permission, PERMISSION_CREDIT)
  // The others are the strings the part's template hands to the translation, letter for letter.
  const app = wordsOf(template)
  const { picture, robbie, player, permission, ...written } = words
  for (const [name, text] of Object.entries(written)) assert.ok(app.includes(text), `${name}: the app does not say "${text}"`)
  // And none of the part's strings is missing there.
  assert.deepEqual(fanArtStrings().filter(string => !Object.values(words).includes(string)), [])
  assert.deepEqual(pages.LICENCES, LICENCES)
  assert.deepEqual(pages.ROBBIE_HELPER, ROBBIE_HELPER)
})

// The beak of a bird's Fan Art Pack card stood in the part and stands with the card's facts now, in
// the app (under the fold over what the card says) and on the page written at build time.
test('the line about the beak of the Fan Art Pack\'s card is said in the app\'s words, which are rows of every language file', () => {
  const app = wordsOf(beakTemplate)
  assert.deepEqual(app, ['Beak direction', 'Fan Art card', 'Neither', 'Regular card', 'The beak filter uses the regular card.'])
  // The page written at build time says a direction in words, so it has no use for the word of a beak that faces neither way.
  assert.deepEqual(Object.values(pages.PACK_BEAK_WORDS), app.filter(word => word !== 'Neither'))
  for (const language of languages) {
    const other = new Set(Object.keys(JSON.parse(read(`src/assets/data/i18n/${language}`)).other).map(plain))
    assert.deepEqual(app.filter(string => !other.has(string)), [], `${language} has no row for these`)
  }
  assert.doesNotMatch(beakTemplate, /\|\s*translate\b/, 'the pipe is pure and does not run again when the language file arrives; use words()')
  // The same birds in the app's page and on the page written at build time.
  assert.match(read('src/app/bird-card/pack-beak/pack-beak.component.ts'), /return fanArtBeakDiffers\(this\.card\)/)
  assert.equal(cards.filter(card => pages.describePackBeak(card)).length, 39)
})
