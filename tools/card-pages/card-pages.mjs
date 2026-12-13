#!/usr/bin/env node
// Writes a real HTML page for every card into a production build, one for the rules question page,
// one for the daily puzzle, plus sitemap.xml and robots.txt.
//
//   node tools/card-pages/card-pages.mjs dist/wingsearch
//
// The app is a single-page app, and GitHub Pages used to answer every /card/<id> link from
// 404.html, with status 404. Search engines do not index a 404, and a link preview only ever saw
// the home page's title. This script copies the built index.html to card/<id>.html with the card's
// own title, description, canonical URL and link-preview tags in the head, and a plain-HTML summary
// of the card inside <app-root>. GitHub Pages serves card/<id>.html for /card/<id> with status 200,
// so the URLs that are already shared keep working and now have a page of their own.
//
// The summary is only what a crawler, a reader without JavaScript, or the first moment of a page
// load sees: Angular empties <app-root> when it boots, and the app then opens the card's dialog
// from the URL exactly as it did when the same URL came through 404.html.
//
// The card data is read from the build's own copy of src/assets/data, so the pages describe the
// cards the build actually ships. No dependencies, no network: this runs in CI after `ng build`.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SITE = 'https://navarog.github.io/wingsearch/'

// The link-preview picture of each card page, drawn by card-previews.mjs after this script. 1200x630
// is the size Facebook asks for and the one the home page's ogimage.jpg already has. JPEG because
// every app that unfurls links reads it, which is not true of WebP. Quality 60 keeps the 808
// pictures under 40 MB in all (measured: 36.4 MB); the card's text stays clean at that size.
export const PREVIEW = { dir: 'preview', width: 1200, height: 630, type: 'image/jpeg', quality: 60 }

export function previewFile(id) {
  return `${PREVIEW.dir}/${id}.jpg`
}

export function previewUrl(id) {
  return SITE + previewFile(id)
}

// "bird card", or "bonus card" for the fan-made one, whose name already says "(fan-made)".
export function previewKind(info) {
  return info.name.endsWith('(fan-made)') ? info.kind.replace(/ \(fan-made\)$/, '') : info.kind
}

// What the picture shows, for og:image:alt and twitter:image:alt.
export function previewAlt(info) {
  return `${info.name}, a Wingspan ${previewKind(info)}, as drawn on Wingsearch, an unofficial fan site`
}

// Matches what the search form calls them (search.component.ts and the promo pack tooltips).
const SET_NAMES = {
  core: 'Base game',
  european: 'European expansion',
  oceania: 'Oceania expansion',
  asia: 'Wingspan Asia',
  americas: 'Americas expansion',
  promoAsia: 'Additional Asian Avians promo pack',
  promoCA: 'Birds of Canada promo pack',
  promoEurope: 'Birds of Continental Europe promo pack',
  promoNZ: 'Birds of New Zealand promo pack',
  promoUK: 'British Birds promo pack',
  promoUS: 'Birds of U.S.A. promo pack',
}

// The same power headings bird-card.component.ts prints, in sentence case.
const POWER_TITLES = {
  brown: 'When activated',
  white: 'When played',
  pink: 'Once between turns',
  teal: 'Round end',
  yellow: 'Game end',
}

const FOODS = [
  ['Invertebrate', 'invertebrate'],
  ['Seed', 'seed'],
  ['Fruit', 'fruit'],
  ['Fish', 'fish'],
  ['Rodent', 'rodent'],
  ['Nectar', 'nectar'],
  ['Wild (food)', 'wild'],
]

const NESTS = { wild: 'any nest', none: 'no nest' }

// Tags the bonus-card texts use and the app renders as HTML. Only these survive, and only without
// attributes; everything else in the data is escaped as text.
const ALLOWED_TAGS = /^<\/?(b|i|br|ul|li|table|tr|th|td)\s*\/?>$/i

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// `[egg]` and friends are icon markers that IconizePipe turns into pictures. Here they become the
// word itself, which is what the icon's alt text says too. On the cards an icon often sits right
// against a number (`3[point]`), so a marker glued to the text before it gets a space, and a
// countable one after a number agrees with it: "3 points", "1 point", "lay 2 eggs", "2 dice".
export function markersToWords(text) {
  return String(text ?? '')
    .replace(/\b(\d+)\s*\[(point|egg|card|die)\]/g, (_, n, word) => count(Number(n), word))
    .replace(/([^\s(/>])\[(?=[a-z_-]+\])/g, '$1 [')
    .replace(/\[([a-z_-]+)\]/g, (_, name) => name.replace(/[_-]/g, ' '))
}

const PLURALS = { die: 'dice' }

export function count(n, word) {
  return `${n} ${n === 1 ? word : PLURALS[word] || word + 's'}`
}

// "the European expansion", but "Wingspan Asia", which is a game of its own.
function fromSet(set) {
  return set.startsWith('Wingspan') ? set : 'the ' + (set === 'Base game' ? 'base game' : set)
}

// Two bonus cards' conditions are a table; flattened, it reads "Eaglet: 2 or 3 points; Eagle: …".
export function plainText(text) {
  return markersToWords(text)
    .replace(/<\/t[hd]>\s*<t[hd]>/gi, ': ')
    .replace(/<\/(tr|th)>/gi, '; ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*;\s*(;\s*)*$/, '')
    .replace(/\s+([;:,.])/g, '$1')
    .trim()
}

function richText(text) {
  return markersToWords(text)
    .split(/(<[^>]*>)/)
    .map(part => ALLOWED_TAGS.test(part) ? part.toLowerCase().replace(/\s+/g, '') : escapeHtml(part))
    .join('')
}

// "[automa] Rare Species Lister" reads better as "Rare Species Lister (Automa)", and the one
// "[Fan Made] …" card in the data says so after its name rather than before it.
const AUTOMA = /^\s*\[automa\]\s*/
const FAN_MADE = /^\s*\[Fan Made\]\s*/i

function bonusName(card) {
  const name = card['Bonus card']
  if (AUTOMA.test(name)) return name.replace(AUTOMA, '') + ' (Automa)'
  if (FAN_MADE.test(name)) return name.replace(FAN_MADE, '') + ' (fan-made)'
  return plainText(name)
}

function setName(card) {
  return SET_NAMES[card.Set] || card.Set
}

function habitats(card) {
  return ['Forest', 'Grassland', 'Wetland'].filter(h => card[h]).map(h => h.toLowerCase())
}

function joinWords(words) {
  if (words.length <= 1) return words.join('')
  return words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]
}

function foodCost(card) {
  const parts = FOODS.filter(([key]) => card[key]).map(([key, word]) => `${card[key]} ${word}`)
  if (!parts.length) return 'no food'
  const cost = parts.join(card['/ (food cost)'] ? ' or ' : ' + ')
  return card['* (food cost)'] ? cost + ' (see power)' : cost
}

function truncate(text, max) {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.]$/, '') + '…'
}

// ---- the "Fan art" part of a bird's page ----
//
// A bird's and a hummingbird's page in the app has a part "Fan art" (src/app/fan-art): the pictures
// the site has of the bird (Robbie's drawing where he has drawn it, the pictures players sent), each
// with its credit under it, or the sentence that it has none, and the way to send a picture. The
// page written here has the same part: each picture with its credit, and the same link. The words
// and the link's address are the app's, and test/fan-art-section.test.mjs holds the two to each other.
//
// A credit stands under its picture and nowhere else, here as in the app: the part has no heading,
// credit or note of a picture the site does not have. So it says nothing of the publisher's Fan
// Art Pack, whose pictures the site has none of.

export const FAN_ART_WORDS = {
  heading: 'Fan art',
  picture: '{bird}, fan art by {artist}',
  robbie: 'Drawn by Robbie with the help from {name}',
  player: 'By {artist}',
  permission: 'The picture is the artist\'s own and is used with permission',
  adapted: 'adapted to fit the card',
  none: 'No fan art for this bird yet.',
  submit: 'Submit your art',
  leaves: 'opens GitHub in a new tab',
  note: 'You need a GitHub account. The picture must be your own work and not made with AI.',
}

// Where the part's pictures are, and the size of their files: Robbie's drawings and the pictures
// players sent, as src/app/fan-art/fan-art.ts has them.
export const FAN_ART_PICTURES = {
  robbie: { src: id => `assets/cards/birds-robbie/${id}.webp`, width: 671, height: 1028 },
  player: { src: id => `assets/cards/birds-community/${id}.webp`, width: 680, height: 1020 },
}

// How wide a picture of the part is drawn at most, in pixels: `$picture` in the part's stylesheet
// (src/app/fan-art) and `.card-summary-art img` in src/styles.scss say the same.
export const FAN_ART_WIDE = 220

// The words of the line about the beak of a bird's Fan Art Pack card, where it faces another way than
// the regular card's (src/app/bird-card/pack-beak). It stands with the card's facts, not in the part.
export const PACK_BEAK_WORDS = {
  beak: 'Beak direction',
  packCard: 'Fan Art card',
  regularCard: 'Regular card',
  beakNote: 'The beak filter uses the regular card.',
}

export const ROBBIE_HELPER = { name: 'nightpool', href: 'https://github.com/nightpool' }

// What a player's picture can come under, as scripts/bird-art writes it into a record. CC-BY-4.0 is
// a licence, which a credit names and links to. Wingsearch-only is no licence: it is the artist's
// permission for this site alone, so a credit prints no licence's name for it and says so in words.
export const LICENCES = {
  'CC-BY-4.0': { name: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/' },
  'Wingsearch-only': null,
}

export const SUBMIT_FORM = 'https://github.com/navarog/wingsearch/issues/new'
export const SUBMIT_TEMPLATE = 'bird-art.yml'
export const SUBMIT_TITLE = 'Bird art: '

// Every character but letters, digits and `-._~` as a percent escape: encodeURIComponent leaves
// `!'()*` as they are, and an apostrophe is in 39 of the birds' names.
function escaped(text) {
  return encodeURIComponent(text).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())
}

// The address that opens the issue form for one bird, with the bird's English name and the card's id
// filled in. It holds the card and nothing else.
export function submitArtUrl(englishName, id) {
  return `${SUBMIT_FORM}?template=${escaped(SUBMIT_TEMPLATE)}&title=${escaped(SUBMIT_TITLE + englishName)}`
    + `&bird=${escaped(englishName)}&card=${escaped(String(id))}`
}

// ---- the way to propose the page about a bird ----
//
// The page of a bird or a hummingbird the site has no part "The bird" for says so in the app, before
// its fan art, and links to the form anyone can propose one with (src/app/bird-page-forms).
// The page written here says the same, before the fan art: the sentence, the link and the line
// under it, in the app's words and with the app's address; test/bird-page-forms.test.mjs holds the
// two to each other. It has no heading of its own here. A bird that has the part gets nothing: the
// page written here holds nothing of the part, so it has nothing to correct.

export const PAGE_FORMS = 'https://github.com/navarog/wingsearch/issues/new'
export const PROPOSE_TEMPLATE = 'bird-page.yml'
export const PROPOSE_TITLE = 'Bird page: '

export const PROPOSE_WORDS = {
  none: 'There is no page about this bird yet. Anyone can propose one.',
  propose: 'Propose a page for this bird',
  leaves: 'opens GitHub in a new tab',
  note: 'You need a GitHub account. Write the facts in your own words and say where each is from.',
}

// The address that opens the proposing form for one bird, with the bird's English name and the
// card's id filled in. It holds the card and nothing else.
export function proposePageUrl(englishName, id) {
  return `${PAGE_FORMS}?template=${escaped(PROPOSE_TEMPLATE)}&title=${escaped(PROPOSE_TITLE + englishName)}`
    + `&bird=${escaped(englishName)}&card=${escaped(String(id))}`
}

// What the summary of one card says of proposing its page: the form's address for a bird or a
// hummingbird that has no part "The bird", and `null` for one that has it and for a bonus card.
// `sides` is what loadBirdSides read: the scientific names of the birds that have the part.
// Without it nothing is known of the part, and nothing is said.
export function describePropose(card, sides = null) {
  if (!sides || card.CardType === 'Bonus' || sides.has(card['Scientific name'])) return null
  return { propose: proposePageUrl(card['Common name'], card.id) }
}

export function renderPropose({ propose }) {
  const words = PROPOSE_WORDS
  return [
    `<p>${words.none} ${outsideLink(propose, words.propose)} (${words.leaves})</p>`,
    `<p class="card-summary-note">${words.note}</p>`,
  ]
}

// Which way a beak counts as facing, the way the beak filter reads a card's code.
function faces(direction) {
  return { left: ['L', 'LL', 'LR'].includes(direction), right: ['LR', 'R'].includes(direction) }
}

function facing(direction) {
  const { left, right } = faces(direction)
  return left && right ? 'left and right' : left ? 'left' : right ? 'right' : 'neither way'
}

// A record of a player's picture that the page may show: one that names somebody and whose licence
// has words here. The app leaves out the same ones: no picture is named without its credit.
function usableRecord(record) {
  return !!record && typeof record === 'object' && typeof record.name === 'string' && !!record.name.trim()
    && Object.hasOwn(LICENCES, record.licence)
}

// A record's link, when it is an address a credit may link to: one https address.
function linkOf(record) {
  return typeof record.link === 'string' && /^https:\/\/[^\s"'<>`\\]+$/i.test(record.link) ? record.link : null
}

// The beak of a bird's Fan Art Pack card where it counts another way than the regular card's, in
// words: which way each faces. `null` for every other card.
export function describePackBeak(card) {
  if (card.CardType !== 'Bird' || !card['Fan Art Pack?'] || !card['Fan art beak direction']) return null
  const regular = faces(card['Beak direction'])
  const pack = faces(card['Fan art beak direction'])
  if (regular.left === pack.left && regular.right === pack.right) return null
  return { pack: facing(card['Fan art beak direction']), regular: facing(card['Beak direction']) }
}

// The fan art of one bird or hummingbird card, as the values the summary prints; `null` for a bonus
// card, which has no such part. `art` is what loadFanArt read: which cards Robbie has drawn, and the
// players' records by card id.
export function describeFanArt(card, art = NO_FAN_ART) {
  if (card.CardType === 'Bonus') return null
  const record = art.pictures[String(card.id)]
  return {
    id: card.id,
    bird: card['Common name'],
    robbie: !!art.robbie[String(card.id)],
    players: usableRecord(record) ? [{ name: record.name, link: linkOf(record), licence: LICENCES[record.licence] }] : [],
    submit: submitArtUrl(card['Common name'], card.id),
  }
}

export const NO_FAN_ART = { robbie: {}, pictures: {} }

// One card, described three ways: a title, a one-paragraph description for the meta tags, and the
// rows of the visible summary. Every value is plain text here; renderSummary escapes it.
// `art` is the fan art the build has (loadFanArt); without it a bird has the part with no credits.
// `sides` is the birds that have the part "The bird" (loadBirdSides); without it nothing is said of proposing one.
export function describeCard(card, art = NO_FAN_ART, sides = null) {
  const info = describeWithoutFanArt(card)
  return { ...info, propose: describePropose(card, sides), fanArt: describeFanArt(card, art) }
}

function describeWithoutFanArt(card) {
  const set = setName(card)

  if (card.CardType === 'Bonus') {
    const name = bonusName(card)
    const fanMade = FAN_MADE.test(card['Bonus card'])
    const condition = plainText(card.Condition)
    const scoring = plainText(card.VP)
    const what = fanMade ? 'a fan-made Wingspan bonus card, not an official one' : `a Wingspan bonus card from ${fromSet(set)}`
    return {
      id: card.id,
      name,
      kind: fanMade ? 'bonus card (fan-made)' : 'bonus card',
      title: `${name} – Wingspan bonus card | Wingsearch`,
      description: truncate(`${name}, ${what}. ${condition}.`
        + (scoring ? ` Scoring: ${scoring}.` : ''), 300).replace(/\.\./g, '.'),
      subtitle: null,
      facts: [['From', fanMade ? 'Fan-made, not an official card' : set], ['Scoring', richText(card.VP)]].filter(([, v]) => v),
      paragraphs: [richText(card.Condition), richText(card['Explanatory text'])].filter(Boolean),
      flavor: null,
    }
  }

  const name = card['Common name']
  const latin = card['Scientific name']

  if (card.CardType === 'Hummingbird') {
    const benefit = plainText(card.Benefit)
    return {
      id: card.id,
      name,
      kind: 'hummingbird card',
      title: `${name} – Wingspan hummingbird card | Wingsearch`,
      description: truncate(`${name} (${latin}), a Wingspan hummingbird card from ${fromSet(set)}. `
        + `Group: ${card.Group}. Benefit: ${benefit}.`, 300),
      subtitle: latin,
      facts: [['From', set], ['Group', escapeHtml(card.Group)], ['Benefit', escapeHtml(benefit)]],
      paragraphs: [],
      flavor: null,
    }
  }

  const where = joinWords(habitats(card))
  const nest = NESTS[card['Nest type']] || `${card['Nest type']} nest`
  const wingspan = card.Wingspan === '*' ? '*' : `${card.Wingspan} cm`
  const power = card['Power text']
    ? `${POWER_TITLES[card.Color] || 'Power'}: ${plainText(card['Power text'])}`
    : 'No power.'
  return {
    id: card.id,
    name,
    kind: 'bird card',
    title: `${name} – Wingspan bird card | Wingsearch`,
    description: truncate(`${name} (${latin}), a Wingspan bird card from ${fromSet(set)}. `
      + `Habitat: ${where}. ${count(card['Victory points'], 'point')}, ${nest}, ${count(card['Egg limit'], 'egg')}, `
      + `${wingspan} wingspan, costs ${foodCost(card)}. ${power}`, 300),
    subtitle: latin,
    facts: [
      ['From', set],
      ['Habitat', where],
      ['Food cost', foodCost(card)],
      ['Victory points', card['Victory points']],
      ['Nest', nest],
      ['Egg limit', card['Egg limit']],
      ['Wingspan', wingspan],
    ].map(([k, v]) => [k, escapeHtml(v)]),
    paragraphs: [card['Power text']
      ? `<b>${POWER_TITLES[card.Color] || 'Power'}:</b> ${richText(card['Power text'])}`
      : 'This bird has no power.'],
    flavor: card['Flavor text'] ? escapeHtml(plainText(card['Flavor text'])) : null,
    packBeak: describePackBeak(card),
  }
}

export function cardUrl(id) {
  return `${SITE}card/${id}`
}

// The facts and paragraphs arrive already escaped (or allowlisted, for the bonus-card tables).
export function renderSummary(info) {
  const lines = [
    '<article class="card-summary" lang="en">',
    `<h1>${escapeHtml(info.name)}</h1>`,
  ]
  if (info.subtitle) lines.push(`<p class="card-summary-latin">${escapeHtml(info.subtitle)}</p>`)
  lines.push(`<p class="card-summary-kind">Wingspan ${info.kind}</p>`)
  lines.push('<dl>' + info.facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('') + '</dl>')
  // With the card's facts, as in the app: the beak of the bird's Fan Art Pack card, where it faces another way.
  if (info.packBeak) lines.push(renderPackBeak(info.packBeak))
  // <div>, not <p>: two bonus cards' conditions are a <table>, which a <p> cannot contain.
  for (const p of info.paragraphs) lines.push(`<div class="card-summary-text">${p}</div>`)
  if (info.flavor) lines.push(`<p class="card-summary-flavor">${info.flavor}</p>`)
  // Where the app's page has it: after what the card says and before the fan art.
  if (info.propose) lines.push(...renderPropose(info.propose))
  if (info.fanArt) lines.push(...renderFanArt(info.fanArt))
  lines.push('<p><a href="./">Search all Wingspan cards</a></p>')
  lines.push('</article>')
  return lines.join('\n')
}

// A link that leaves the site, as the app writes one: a tab of its own, and nothing told to the
// other site about the page it came from.
function outsideLink(href, text, rel = '') {
  return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer${rel}">${escapeHtml(text)}</a>`
}

// The line about the beak of the Fan Art Pack's card, in the app's words.
export function renderPackBeak(beak) {
  const words = PACK_BEAK_WORDS
  return `<p class="card-summary-text">${words.beak}: ${words.packCard} ${beak.pack}, ${words.regularCard.toLowerCase()} `
    + `${beak.regular}. ${words.beakNote}</p>`
}

// A picture of the part, over its credit, as a plain <img>: whoever is shown this summary sees the
// credit with its picture over it: a reader without scripts and, for the moment before the
// app starts, a browser that runs it. The app's own page asks for the same file again, which a
// browser answers from its cache. The size written on the picture is the size it is drawn at, in
// the shape of its file, and not the file's: the stylesheet that narrows a picture arrives after
// the summary is first drawn, and a picture as wide as its file is wider than a phone's screen.
function pictureOf(kind, fanArt, artist) {
  const { src, width, height } = FAN_ART_PICTURES[kind]
  const text = FAN_ART_WORDS.picture.replace(/\{([a-z]+)\}/g, (place, name) => ({ bird: fanArt.bird, artist })[name] ?? place)
  return `<img src="${src(fanArt.id)}" alt="${escapeHtml(text)}" width="${FAN_ART_WIDE}" height="${Math.round(height * FAN_ART_WIDE / width)}">`
}

// The part, in the app's order: the pictures (Robbie's drawing, then the players' pictures), each
// with its credit under it, or the sentence for a bird that has no picture, and last, always, the
// way to send a picture. Nothing else: a credit is written only under its picture, and a part
// without a picture says that it has none. A player's name is a stranger's text and is escaped like
// every other value; the record's link stands in an `href` and nowhere else.
export function renderFanArt(fanArt) {
  const words = FAN_ART_WORDS
  const lines = [`<h2>${words.heading}</h2>`]
  const pieces = []
  if (fanArt.robbie) {
    const [before, after] = words.robbie.split('{name}')
    pieces.push(pictureOf('robbie', fanArt, 'Robbie')
      + escapeHtml(before) + outsideLink(ROBBIE_HELPER.href, ROBBIE_HELPER.name) + escapeHtml(after))
  }
  for (const player of fanArt.players) {
    const [before, after] = words.player.split('{artist}')
    const name = player.link ? outsideLink(player.link, player.name, ' nofollow ugc') : escapeHtml(player.name)
    const terms = player.licence ? outsideLink(player.licence.href, player.licence.name, ' license') : escapeHtml(words.permission)
    pieces.push(pictureOf('player', fanArt, player.name) + escapeHtml(before) + name + escapeHtml(after) + ` · ${terms} · ${words.adapted}`)
  }
  if (pieces.length) lines.push('<ul class="card-summary-art">' + pieces.map(piece => `<li>${piece}</li>`).join('') + '</ul>')
  else lines.push(`<p>${words.none}</p>`)
  lines.push(`<p>${outsideLink(fanArt.submit, words.submit)} (${words.leaves})</p>`)
  lines.push(`<p class="card-summary-note">${words.note}</p>`)
  return lines
}

function replaceOnce(html, pattern, replacement, what) {
  if (!pattern.test(html)) throw new Error(`card-pages: index.html has no ${what}; update tools/card-pages`)
  return html.replace(pattern, () => replacement)
}

// The shell says what a shared link to the home page shows (src/index.html): its kind, the site's
// name, its title, its address, and its picture with its type and what it shows. A page written
// here says some of that for itself. Each line it says, it first takes out of the shell, so that
// no page says a thing twice: an app that reads the first of two lines would show the home
// page's. What a page does not say it keeps from the shell: the rules question page and Birdle
// have no picture of their own, so they keep the site's, with its type and what it shows.
// `tags` are the page's own lines, which go to the end of the head.
function withHead(html, tags) {
  for (const tag of tags) {
    const named = /^<meta (property|name)="([^"]+)" /.exec(tag)
    if (!named) continue
    const name = named[2].replace(/[^a-z0-9_]/gi, '\\$&')
    // The whole line, with what stands before it and its end, so that nothing is left where it stood.
    html = html.replace(new RegExp(`[ \\t]*<meta ${named[1]}="${name}" content="[^"]*"\\s*/?>(?:\\r?\\n)?`, 'g'), '')
  }
  return replaceOnce(html, /<\/head>/, tags.map(tag => '  ' + tag).join('\n') + '\n</head>', '</head>')
}

export function renderPage(shell, info) {
  const title = escapeHtml(info.title)
  const description = escapeHtml(info.description)
  const url = escapeHtml(cardUrl(info.id))
  const image = escapeHtml(previewUrl(info.id))
  const alt = escapeHtml(previewAlt(info))
  const head = [
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Wingsearch">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image:type" content="${PREVIEW.type}">`,
    `<meta property="og:image:alt" content="${alt}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:image" content="${image}">`,
    `<meta name="twitter:image:alt" content="${alt}">`,
  ]

  let html = shell
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${title}</title>`, '<title>')
  html = replaceOnce(html, /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${description}">`, 'meta description')
  html = replaceOnce(html, /<meta property="og:description" content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${description}">`, 'og:description')
  // The home page's picture and its size become this card's.
  html = replaceOnce(html, /<meta property="og:image" content="[^"]*"\s*\/?>/,
    `<meta property="og:image" content="${image}">`, 'og:image')
  html = replaceOnce(html, /<meta property="og:image:width" content="[^"]*"\s*\/?>/,
    `<meta property="og:image:width" content="${PREVIEW.width}">`, 'og:image:width')
  html = replaceOnce(html, /<meta property="og:image:height" content="[^"]*"\s*\/?>/,
    `<meta property="og:image:height" content="${PREVIEW.height}">`, 'og:image:height')
  html = withHead(html, head)
  html = replaceOnce(html, /<app-root><\/app-root>/,
    `<app-root>\n${renderSummary(info)}\n</app-root>`, 'empty <app-root>')
  return html
}

// The rules question page (src/app/ruling-finder) is a route of the app like a card's, and it gets a
// file for the same reason: without one, Pages answers /rulings from 404.html with status 404, and a
// link to a question previews as nothing. Pages serves rulings.html for /rulings, query and all. The
// question itself is read by the app from the address, so one file serves every question.
export const RULINGS_FILE = 'rulings.html'
export const RULINGS_URL = SITE + 'rulings'
export const RULINGS_TITLE = 'Rules questions – the closest Wingspan rulings | Wingsearch'
export const RULINGS_DESCRIPTION = 'Type a Wingspan rules question in plain words and see the closest rulings collected on '
  + 'Wingsearch, each with the cards it belongs to and its source.'

export function renderRulingsPage(shell) {
  const title = escapeHtml(RULINGS_TITLE)
  const description = escapeHtml(RULINGS_DESCRIPTION)
  const url = escapeHtml(RULINGS_URL)
  const head = [
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Wingsearch">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:url" content="${url}">`,
  ]
  const summary = [
    '<article class="card-summary" lang="en">',
    '<h1>Wingspan rules questions</h1>',
    `<p>${description}</p>`,
    '<p>The page shows each ruling in this site\'s summary, with its source. It does not write an answer of its own.</p>',
    '<p><a href="./">Search all Wingspan cards</a></p>',
    '</article>',
  ].join('\n')

  let html = shell
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${title}</title>`, '<title>')
  html = replaceOnce(html, /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${description}">`, 'meta description')
  html = replaceOnce(html, /<meta property="og:description" content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${description}">`, 'og:description')
  html = withHead(html, head)
  html = replaceOnce(html, /<app-root><\/app-root>/, `<app-root>\n${summary}\n</app-root>`, 'empty <app-root>')
  return html
}

// Whether the site has the rules question page is one line of the app's source, and this script
// reads that line as it is written: the page's file and its line of the sitemap then say what the
// app does, and nothing has to be changed here when the line is.
export const RULES_PAGE_SOURCE = 'src/app/store/rules-page.ts'

export function rulesPageIn(source) {
  const line = source.match(/^export const RULES_PAGE: boolean = (true|false)$/m)
  if (!line) throw new Error(`card-pages: ${RULES_PAGE_SOURCE} has no line that sets RULES_PAGE to true or false; update tools/card-pages`)
  return line[1] === 'true'
}

export function readRulesPage() {
  return rulesPageIn(readFileSync(fileURLToPath(new URL('../../' + RULES_PAGE_SOURCE, import.meta.url)), 'utf8'))
}

// While the site has no rules question page, its address still has a file: Pages then answers a
// link from before with status 200, as it did, and the app shows the list in the address's place.
// The file is the list's own page under that name: the shell as it is, with the list's title and
// description, nothing inside <app-root> and nothing that names the rules page or leads to it.
// What it adds is the list's address as the canonical one, so that a search engine files the
// address under the list and not as a second page with the list's title.
export function renderRulingsGonePage(shell) {
  return replaceOnce(shell, /<\/head>/, `  <link rel="canonical" href="${escapeHtml(SITE)}">\n</head>`, '</head>')
}

// The addresses of the sitemap, in its order: the list, the rules question page while the site has
// it, the daily puzzle and every card.
export function sitemapUrls(cards, rulesPage) {
  return [SITE, ...(rulesPage ? [RULINGS_URL] : []), DAILY_URL, ...cards.map(c => cardUrl(c.id))]
}

// Birdle, the daily puzzle (src/app/daily), is a route of the app like a card's, and it gets a file for
// the same reason: without one, Pages answers /birdle from 404.html with status 404, no search
// engine lists it and a shared link previews as nothing. Pages serves birdle.html for /birdle.
//
// The page is the same every day, and it names no bird: which bird is the day's is worked out in
// the visitor's browser from their own date, so neither this file nor its link preview can give
// it away. The preview keeps the site's own picture, the one the home page's link shows.
export const DAILY_FILE = 'birdle.html'
export const DAILY_URL = SITE + 'birdle'
export const DAILY_NAME = 'Birdle'
export const DAILY_TITLE = 'Birdle – a daily Wingspan puzzle | Wingsearch'
export const DAILY_DESCRIPTION = 'A new Wingspan bird to guess every day. Each guess shows how its habitat, food, nest, '
  + 'wingspan, points, eggs and power colour compare with the bird of the day.'

// Where the page stands until the app starts. The app draws the band at the page's head and the
// puzzle under it; the page written here holds a summary in the puzzle's place. So that the summary
// begins where the puzzle's page then begins, the room of the band stands above it, in the band's
// colour, and the summary is as far under it as the puzzle's first line is under the band. The
// rules are the page's own, in its head, and not the stylesheet's: the stylesheet arrives after the
// page is first drawn, and the page stands at one place with it and without it. The heights are the
// band's on Birdle (src/app/band/band.component.scss): its padding over the doors, the doors or,
// from 1024px, the site's name with its line, and its padding under them. The colour is the look's
// token, which the build writes into every page's own styles. e2e/look-band.spec.ts holds the room
// to the band and the summary to the puzzle.
export const DAILY_PAGE_STYLE = '<style>'
  + '.band-room{height:76px;background:var(--ws-band)}'
  + '.card-summary.daily-summary{margin-top:12px;padding-top:16px}'
  + '@media (min-width:700px){.band-room{height:80px}.card-summary.daily-summary{margin-top:16px}}'
  + '@media (min-width:1024px){.band-room{height:calc(34px + 3.495rem)}}'
  + '</style>'

export function renderDailyPage(shell) {
  const title = escapeHtml(DAILY_TITLE)
  const description = escapeHtml(DAILY_DESCRIPTION)
  const url = escapeHtml(DAILY_URL)
  const head = [
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Wingsearch">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    DAILY_PAGE_STYLE,
  ]
  const summary = [
    // The room of the band. It says nothing, and goes with the summary when the app starts.
    '<div class="band-room" aria-hidden="true"></div>',
    '<article class="card-summary daily-summary" lang="en">',
    `<h1>${escapeHtml(DAILY_NAME)}</h1>`,
    '<p>Guess today&#39;s bird</p>',
    `<p>${description}</p>`,
    '<p>Eight guesses, the same bird for everyone, and a new one at your midnight.</p>',
    '<p><a href="./">Search all Wingspan cards</a></p>',
    '</article>',
  ].join('\n')

  let html = shell
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${title}</title>`, '<title>')
  html = replaceOnce(html, /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${description}">`, 'meta description')
  html = replaceOnce(html, /<meta property="og:description" content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${description}">`, 'og:description')
  html = withHead(html, head)
  html = replaceOnce(html, /<app-root><\/app-root>/, `<app-root>\n${summary}\n</app-root>`, 'empty <app-root>')
  return html
}

export function renderSitemap(urls) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + urls.map(u => `  <url><loc>${escapeHtml(u)}</loc></url>`).join('\n')
    + '\n</urlset>\n'
}

// GitHub Pages serves a project site under the owner's host, and crawlers only ever read
// robots.txt from the root of a host, never from /wingsearch/. This file is therefore not what
// decides crawling; it is here so the sitemap's address is written down next to it, and for any
// tool that does look in the directory. For search engines to find the sitemap it has to be
// submitted to them (Google Search Console, Bing Webmaster Tools) or named in a robots.txt at
// https://navarog.github.io/robots.txt.
export function renderRobots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`
}

// Birds (with hummingbirds) and bonus cards are exactly the arrays selectCard in
// src/app/store/router.ts resolves /card/:id against.
export function loadCards(dataDir) {
  const read = name => JSON.parse(readFileSync(join(dataDir, name), 'utf8'))
  return [...read('master.json'), ...read('hummingbirds.json'), ...read('bonus.json')]
    .sort((a, b) => a.id - b.id)
}

// The fan art the build has: the cards Robbie has drawn, from the packs' index, and the records of
// the pictures players sent, by card id. Both are files the app reads too.
export function loadFanArt(dataDir) {
  const read = name => JSON.parse(readFileSync(join(dataDir, name), 'utf8'))
  const pictures = read('community-art.json').pictures
  if (!pictures || typeof pictures !== 'object' || Array.isArray(pictures)) {
    throw new Error('card-pages: community-art.json has no records of pictures; update tools/card-pages')
  }
  return { robbie: read('extra-assets.json').robbie ?? {}, pictures }
}

// The birds the build has the part "The bird" for, by their scientific names: the keys of the part's
// index, the file the app has in its bundle.
export function loadBirdSides(dataDir) {
  const birds = JSON.parse(readFileSync(join(dataDir, 'bird-side', 'index.json'), 'utf8')).birds
  if (!birds || typeof birds !== 'object' || Array.isArray(birds)) {
    throw new Error('card-pages: bird-side/index.json has no list of birds; update tools/card-pages')
  }
  return new Set(Object.keys(birds))
}

export function generate(outDir, rulesPage = readRulesPage()) {
  const shell = readFileSync(join(outDir, 'index.html'), 'utf8')
  const cards = loadCards(join(outDir, 'assets', 'data'))
  const art = loadFanArt(join(outDir, 'assets', 'data'))
  const sides = loadBirdSides(join(outDir, 'assets', 'data'))
  const ids = new Set()
  mkdirSync(join(outDir, 'card'), { recursive: true })

  for (const card of cards) {
    if (!Number.isInteger(card.id) || ids.has(card.id)) throw new Error(`card-pages: bad or duplicate id ${card.id}`)
    ids.add(card.id)
    const page = renderPage(shell, describeCard(card, art, sides))
    writeFileSync(join(outDir, 'card', `${card.id}.html`), page)
  }

  writeFileSync(join(outDir, RULINGS_FILE), rulesPage ? renderRulingsPage(shell) : renderRulingsGonePage(shell))
  writeFileSync(join(outDir, DAILY_FILE), renderDailyPage(shell))
  writeFileSync(join(outDir, 'sitemap.xml'), renderSitemap(sitemapUrls(cards, rulesPage)))
  writeFileSync(join(outDir, 'robots.txt'), renderRobots())
  return cards.length
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2]
  if (!outDir || !existsSync(join(outDir, 'index.html'))) {
    console.error('usage: node tools/card-pages/card-pages.mjs <build output dir containing index.html>')
    process.exit(2)
  }
  const started = Date.now()
  const count = generate(outDir)
  console.log(`card-pages: wrote ${count} card pages, ${RULINGS_FILE}, ${DAILY_FILE}, sitemap.xml and robots.txt in ${Date.now() - started} ms`)
}
