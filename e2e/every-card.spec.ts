import { readFileSync } from 'node:fs'
import { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { LISTED } from './languages-today'
import { partFaults, PartRule } from '../src/app/fan-art/part-rule'

// Every bird and every hummingbird card has a page, and each one is opened here, in English, at
// both sizes: nothing may reach past its box sideways, no picture may be broken, no heading may be
// empty, no part may be a heading with nothing under it, and the power the drawn card shows is in
// words once beside it, as the last tile of the card in words. The "Fan art" part of every page is read by
// its rule: no heading, credit or note in it that stands under no picture, and without a picture
// the sentence that the bird has none, followed by the way to send one. And the beak of a bird's
// Fan Art Pack card is told with the card's facts on the birds where it faces another way than the
// card's, and on no other. The page of a card the site has a historical plate for has one part
// more, for every visitor: the plate whole, in a frame of the shape of its bird, with its credit
// under it; the page of a card without one has no such part. The visitor of these pages has chosen
// no "Bird display", so the card on the page of a bird that has a plate is painted with the plate
// as well, and every other card with its silhouette. Then the cards with the longest strings are
// opened in each of the other languages, and the cards with the widest values at the widths where
// a page has least room. Then the page of every card that has a plate once more, for a visitor who
// has chosen the silhouettes, whose card on the page is the silhouette beside the plate. Last, the
// plates with the longest credits at more widths.
// card-page.spec.ts holds how one page behaves, and plates.spec.ts and display-and-plate.spec.ts the plate on it.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))

interface Card { id: number, name: string }
type Row = Record<string, string | number | unknown[]>
const named = (card: Row): Card => ({ id: Number(card.id), name: String(card['Common name']) })
const MASTER: Row[] = data('master.json')
// The pictures the build has of a bird for the "Fan art" part of its page: Robbie's drawing, by the
// packs' index, and what players sent, by the file of their records. A credit of the part has to
// stand under one of these.
const ROBBIE: Record<string, boolean> = data('extra-assets.json').robbie
const FROM_PLAYERS: Record<string, unknown> = data('community-art.json').pictures
const fanArtOf = (card: Card) => [
  ...(ROBBIE[card.id] ? [`assets/cards/birds-robbie/${card.id}.webp`] : []),
  ...(card.id in FROM_PLAYERS ? [`assets/cards/birds-community/${card.id}.webp`] : []),
]
// The birds whose card in the Fan Art Pack has a beak that counts another way than the card's own:
// read here from the two codes, by which sides each names (`LL` and `L` are both the left alone).
const sides = (code: unknown) => ['L', 'R'].filter(side => String(code ?? '').includes(side)).join('')
const OTHER_BEAK = new Set(MASTER.filter(card => card['Fan Art Pack?'] && card['Fan art beak direction']
  && sides(card['Fan art beak direction']) !== sides(card['Beak direction'])).map(card => Number(card.id)))
// The words the tests below read on a page, in English; a test in another language hands over that language's.
const WORDS = ['No fan art for this bird yet.', 'Fan Art card', 'Regular card', 'Neither', 'The beak filter uses the regular card.']
type Say = (text: string) => string
// What the "Fan art" part of a card's page is held to (src/app/fan-art/part-rule.ts): the pictures
// the build has of the bird, the form its link opens, and the words of its four lines that stand
// without a picture, in the page's language. With the words, a credit that is written into the
// heading, the link's line or the note is found as one beside them is.
const partRule = (card: Card, say: Say = text => text): PartRule => ({
  files: fanArtOf(card),
  heading: say('Fan art'),
  none: say('No fan art for this bird yet.'),
  link: say('Submit your art'),
  note: say('You need a GitHub account. The picture must be your own work and not made with AI.'),
  form: 'https://github.com/navarog/wingsearch/issues/new?',
})
const BIRDS: Card[] = MASTER.map(named)
const HUMMINGBIRDS: Card[] = data('hummingbirds.json').map(named)
// The cards that have a historical plate: the keys of the file of credits. The page of such a card
// shows the plate, whatever the visitor chose as "Bird display".
const PLATES: Record<string, unknown> = data('plates.json').plates
const WITH_PLATE: Card[] = [...BIRDS, ...HUMMINGBIRDS].filter(card => card.id in PLATES)
// The birds whose page ends with the part about the bird itself: the part's index names them by their
// scientific names, each with the name its files and the ids of its boxes begin with.
const SIDES: Record<string, string> = data('bird-side/index.json').birds
const sideOf = (id: number) => SIDES[String(MASTER.find(card => Number(card.id) === id)?.['Scientific name'])] ?? null
// The cards whose page shows a map of the bird's recorded sightings: the build's list names them by their
// scientific names. The map stands in the part about the bird where the bird has that part, and alone at the
// end of the sheet where it has not.
const SEEN: Record<string, string> = data('bird-sightings/index.json').birds
const SCIENTIFIC = new Map([...MASTER, ...data('hummingbirds.json') as Row[]].map(card => [Number(card.id), String(card['Scientific name'])]))
const seenOn = (id: number) => String(SCIENTIFIC.get(id)) in SEEN
// Where the bird is in each plate's picture of 446 by 684 pixels: left, top, width, height. The page frames the bird.
const BOXES: Record<string, number[]> = data('plate-boxes.json').boxes
// The site's languages without English, in the order of the list (i18n/languages.json).
const LANGUAGES = LISTED.map(language => language.code).filter(code => code !== 'en')
// So many cards to a test: the tests run side by side, and one that fails names few cards.
const CHUNK = 101

/**
 * Moves the open page to a card the way Back and Forward do, waits until the page is complete,
 * and returns what is wrong with it. All of it runs in the page: 747 cards are too many to be
 * asked about one question at a time.
 */
const visit = (page: Page, card: Card, openFold: boolean, say: Say = text => text, silhouettes = false) => page.evaluate(async (
  { id, name, openFold, plate, silhouettes, box, side, seen, fanArt, fanArtRule, otherBeak, words }) => {
  // The picture of the page's plate is drawn larger than its frame, which cuts it: the frame is
  // held to its place like every other box, and the picture to its frame further down.
  const SKIPPED = 'app-bird-card, app-hummingbird-card, app-bonus-card, app-page-plate .frame img'
  const frame = () => new Promise(done => requestAnimationFrame(done))
  const describe = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string'
    ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`

  if (!location.pathname.endsWith(`/card/${id}`)) {
    history.pushState(null, '', `/wingsearch/card/${id}`)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }

  // Complete: the card component is this card's (its picture is named by the id), the heading has
  // its name, the species links have arrived, every picture has loaded or failed, and the page
  // shows what it holds (it keeps a card back until the card's symbols and fonts are there, and
  // what is in sight on a page is asked further down).
  const sheet = () => document.querySelector('.card-page .sheet')
  const ready = () => {
    const art = sheet()?.querySelector<HTMLElement>('.card-content .content-wrapper')
    return !!art && new RegExp(`/${id}\\.webp`).test(art.style.backgroundImage)
      && sheet().querySelector('h1')?.textContent === name
      && !sheet().querySelector('.rail.links-pending')
      && !document.querySelector('.card-page.arriving')
      // Not the pictures of the fan art, which are asked for when they come near the screen: further down.
      && [...sheet().querySelectorAll('img')].every(img => img.complete || !!img.closest('app-fan-art .piece'))
      // On the page of a card that has a plate: the credit under the plate has arrived.
      && (!plate || !!sheet().querySelector('app-page-plate figcaption .credit'))
  }
  const since = performance.now()
  while (!ready()) {
    if (performance.now() - since > 15000) return [`the page of ${name} was not complete after 15 s`]
    await frame()
  }
  // The page's plate is put in when its place comes into view, which on a phone is at the page's end.
  const whole = () => sheet().querySelector<HTMLImageElement>('app-page-plate img')
  if (plate) {
    sheet().querySelector('app-page-plate .frame').scrollIntoView({ block: 'nearest' })
    while (!whole()?.complete) {
      if (performance.now() - since > 15000) return [`the plate on the page of ${name} was not there after 15 s`]
      await frame()
    }
  }
  // The pictures of the fan art are asked for when their places come near the screen, as a reader gets there.
  const art = () => [...sheet().querySelectorAll<HTMLImageElement>('app-fan-art .piece img')]
  for (const picture of art()) picture.scrollIntoView({ block: 'nearest' })
  while (!art().every(picture => picture.complete)) {
    if (performance.now() - since > 15000) return [`the fan art on the page of ${name} was not there after 15 s`]
    await frame()
  }
  // The part about the bird itself, on a bird that has one, arrives after its page, and its pictures are
  // asked for when their places come near the screen too.
  if (side) {
    const figures = () => [...sheet().querySelectorAll<HTMLImageElement>('app-bird-side img[data-figure]')]
    while (!sheet().querySelector(`app-bird-side [id^="p-${side}-"]`)) {
      if (performance.now() - since > 15000) return [`the part about the bird on the page of ${name} was not there after 15 s`]
      await frame()
    }
    for (const picture of figures()) picture.scrollIntoView({ block: 'nearest' })
    while (!figures().every(picture => picture.hasAttribute('src') && picture.complete)) {
      if (performance.now() - since > 15000) return [`a picture of the part about the bird on the page of ${name} was not there after 15 s`]
      await frame()
    }
  }
  // The map of the bird's recorded sightings, on a bird that has one, arrives after its page as well, and a
  // page is looked at with it.
  if (seen) {
    while (!sheet().querySelector('app-bird-side .map-frame svg.seenmap')) {
      if (performance.now() - since > 15000) return [`the map of the recorded sightings on the page of ${name} was not there after 15 s`]
      await frame()
    }
  }
  // What the card says in words stands open under its heading at every width. On a phone the
  // related rulings are folded, and are looked at open.
  const fold = sheet().querySelector<HTMLElement>('.in-words')
  for (const folded of openFold ? sheet().querySelectorAll<HTMLDetailsElement>('details') : []) {
    if (folded.open) continue
    folded.querySelector('summary').click()
    await frame()
  }
  await document.fonts.ready
  await frame()

  const found: string[] = []
  const page = document.querySelector('.card-page')
  const paper = sheet()

  // Sideways. The page itself:
  if (page.scrollWidth > page.clientWidth) found.push(`the page is ${page.scrollWidth}px wide in ${page.clientWidth}px`)
  if (document.documentElement.scrollWidth > window.innerWidth) found.push('the window scrolls sideways')
  // Then every box that holds text or symbols, and everything in it. The cards themselves are
  // drawn as the list draws them and are left out; the row of bonus cards scrolls on a phone, so
  // there each bonus card is held to its own place in the row and not to the sheet.
  const within = (box: Element, what: string) => {
    const frame = box.getBoundingClientRect()
    for (const el of box.querySelectorAll('*')) {
      if (el.closest(SKIPPED) || el.closest('.visually-hidden')) continue
      const rect = el.getBoundingClientRect()
      if (!rect.width && !rect.height) continue
      if (rect.left < frame.left - 1 || rect.right > frame.right + 1)
        found.push(`${describe(el)} reaches ${Math.round(Math.max(frame.left - rect.left, rect.right - frame.right))}px past ${what}`)
    }
  }
  const row = paper.querySelector('app-bonus-strip .strip')
  const scrolls = !!row && getComputedStyle(row).overflowX !== 'visible'
  const paperFrame = paper.getBoundingClientRect()
  // A map of the part about the bird, or of the bird's recorded sightings, is a drawing that cuts what reaches
  // out of its box: its lands are the whole world's, and the map shows the part of them that its frame takes.
  // So such a drawing is held to the sheet as a box, like everything else, and a shape in it is not, which is
  // how the part's own tests hold a map. A drawing that cuts nothing has every shape held.
  const cuts = new Map<Element, boolean>()
  const cutByItsMap = (el: Element) => {
    const map = el.closest('app-bird-side svg')
    if (!map || map === el) return false
    if (!cuts.has(map)) cuts.set(map, getComputedStyle(map).overflowX !== 'visible')
    return cuts.get(map)
  }
  for (const el of paper.querySelectorAll('*')) {
    if (el.closest(SKIPPED) || el.closest('.visually-hidden') || (scrolls && row.contains(el) && el !== row) || cutByItsMap(el)) continue
    const rect = el.getBoundingClientRect()
    if (!rect.width && !rect.height) continue
    if (rect.left < paperFrame.left - 1 || rect.right > paperFrame.right + 1) found.push(`${describe(el)} reaches past the sheet`)
  }
  for (const [selector, what] of [['.tile', 'its tile'], ['app-bonus-strip li', 'its bonus card\'s place'], ['.rules', 'the rulings'],
    ['details.related', 'the related rulings\' fold'], ['.species-links', 'the links under the card'],
    ['.note', 'the appendix entry'], ['.tiles > .power', 'the power\'s row'], ['app-pack-beak', 'the line about the Fan Art card\'s beak'],
    ['app-fan-art', 'the fan art'],
    ['app-fan-art .piece', 'a picture of the fan art and its credit'], ['.head', 'the name\'s column'],
    ['.rail', 'the card\'s column'], ['app-page-plate', 'the plate\'s place'], ['app-page-plate figcaption', 'the plate\'s credit']])
    for (const box of paper.querySelectorAll(selector)) within(box, what)
  // The plate: there exactly when the site has one for the card, whatever is chosen, in a frame of the shape of its bird,
  // its credit under it and no taller than the room the page holds for it where the plate has a column of its own.
  const hero = paper.querySelector('app-page-plate')
  if (!!hero !== plate) found.push(plate ? 'the page has no plate' : 'the page has a plate, and the site has none for the card')
  // The card on the page is another matter: it is painted with the plate of a bird that has one, for a visitor who has
  // chosen nothing, and never for one who chose the silhouettes.
  const painted = /birds-plates\//.test(paper.querySelector<HTMLElement>('.card-content .content-wrapper').style.backgroundImage)
  if (painted !== (!silhouettes && plate)) {
    found.push(!painted ? 'the card is not painted with its plate'
      : plate ? 'the card is painted with a plate, and the silhouettes were chosen' : 'the card is painted with a plate, and the site has none for the card')
  }
  if (hero) {
    const frameBox = hero.querySelector('.frame').getBoundingClientRect()
    const caption = hero.querySelector('figcaption')
    const captionBox = caption.getBoundingClientRect()
    const held = parseFloat(getComputedStyle(caption).minHeight) || 0
    // The frame: between twice as wide as tall and the picture's own shape. In it the bird, which
    // is the box of the picture's drawn pixels: in the middle, with a margin of a twentieth of the
    // frame's width on the two sides where it is nearest, and no more than that and half a step
    // of the frame's height (an eightieth of its width) on the other two, unless the frame is the
    // lowest or the tallest there is.
    // What the frame's line encloses, from the frame's own box and not from `clientHeight`, which
    // is a whole number of pixels where the frame's height is not. A page that has just been opened
    // is still growing to its size (a bird's page after a hummingbird's is a new dialog), so the
    // line is taken as wide as it is drawn at that moment.
    const line = hero.querySelector<HTMLElement>('.frame')
    const drawn = frameBox.width / line.offsetWidth
    const [edge, lid] = [line.clientLeft * drawn, line.clientTop * drawn]
    const inner = {
      left: frameBox.left + edge, top: frameBox.top + lid,
      width: frameBox.width - 2 * edge, height: frameBox.height - 2 * lid,
    }
    const shape = inner.height / inner.width
    if (shape < 0.5 - 0.005 || shape > 684 / 446 + 0.005)
      found.push(`the plate's frame is ${Math.round(inner.width)} by ${Math.round(inner.height)}`)
    const picture = whole().getBoundingClientRect()
    // A screen with more device pixels is given the plate's larger picture, where it has one: the
    // bird's box alone, so where that picture lies is where the bird is. Every other screen is
    // given the card's picture, in which the bird is the box.
    const alone = /\/large\/\d+\.webp$/.test(whole().currentSrc)
    const pixel = alone ? picture.width / box[2] : picture.width / 446
    if (Math.abs(picture.height / (alone ? box[3] : 684) - pixel) > 0.002) found.push('the plate is pulled out of shape')
    const [left, top] = alone ? [0, 0] : [box[0], box[1]]
    const sides = [picture.left + left * pixel - inner.left, inner.left + inner.width - picture.left - (left + box[2]) * pixel]
    const ends = alone
      ? [picture.top - inner.top, inner.top + inner.height - picture.bottom]
      : [picture.top + top * pixel - inner.top, inner.top + inner.height - picture.top - (top + box[3]) * pixel]
    const margin = inner.width / 20
    const spaces = [...sides, ...ends].map(space => Math.round(space * 10) / 10).join(', ')
    const said = `${spaces}px around the bird in a frame ${Math.round(inner.width * 10) / 10}px wide`
    if (Math.abs(sides[0] - sides[1]) > 0.5 || Math.abs(ends[0] - ends[1]) > 0.5)
      found.push(`the plate's bird is not in the middle: ${said}`)
    if (Math.abs(Math.min(sides[0], ends[0]) - margin) > 0.5)
      found.push(`the plate's bird does not fill its frame up to the margin: ${said}`)
    const most = Math.max(sides[0], ends[0])
    if (shape > 0.5 + 0.005 && shape < 122 / 80 - 0.005 && (sides[0] > margin + 0.5 || most > margin + inner.width / 160 + 0.5))
      found.push(`the plate's frame is taller than its bird takes: ${said}`)
    if (captionBox.top < frameBox.bottom) found.push('the plate\'s credit lies over the plate')
    if (held && captionBox.height > held + 0.5) found.push(`the plate's credit is ${Math.round(captionBox.height)}px tall in ${held}px`)
    for (const line of caption.querySelectorAll('.credit, .source, .ground'))
      if (!line.textContent.trim()) found.push('an empty line in the plate\'s credit')
  }
  if (fold && paper.querySelectorAll('.in-words .tile:not(.power)').length !== 8) found.push('the card in words does not hold eight tiles')
  for (const tile of paper.querySelectorAll('.in-words .tile'))
    if (!tile.querySelector('dt')?.textContent.trim()) found.push('a tile of the card in words has no label')
  // The fan art: one part on every page, with the way to send a picture, and each picture in a place of its own shape.
  if (paper.querySelectorAll('app-fan-art').length !== 1 || !paper.querySelector('.bird-box > app-fan-art')) found.push('the page does not have one "Fan art" part')
  if (paper.querySelectorAll('app-fan-art .submit a[href^="https://github.com/navarog/wingsearch/issues/new?"]').length !== 1)
    found.push('the fan art has no way to send a picture')
  for (const piece of paper.querySelectorAll('app-fan-art .piece')) {
    const place = piece.querySelector('.frame').getBoundingClientRect()
    const picture = piece.querySelector('img')
    if (!picture) found.push('a place of the fan art without its picture')
    else if (Math.abs(place.height / place.width - picture.naturalHeight / picture.naturalWidth) > 0.02)
      found.push('a place of the fan art is not its picture\'s shape')
  }
  // And nothing in it stands under no picture: a heading, a credit, a note. The pictures are the
  // ones the build has of this bird, each drawn, so a credit stands under something a reader sees;
  // a bird the build has no picture of gets the sentence, and after it the way to send one.
  // The rule is handed the part's element, and so reads what the part draws beside the section
  // of its lines as well.
  const rule = (window as unknown as { partFaults: (part: Element, rule: object) => string[] }).partFaults
  for (const part of paper.querySelectorAll('app-fan-art')) {
    for (const fault of rule(part, fanArtRule)) found.push(`in the fan art, ${fault}`)
    const shown = [...part.querySelectorAll<HTMLImageElement>('.piece img')].filter(picture => picture.naturalWidth > 0)
      .map(picture => picture.getAttribute('src'))
    if (shown.join() !== fanArt.join()) found.push(`the fan art shows ${shown.join(', ') || 'no picture'}, and the build has ${fanArt.join(', ') || 'none'} of the bird`)
    for (const piece of part.querySelectorAll('.piece')) {
      const [place, credit] = [piece.querySelector('.frame').getBoundingClientRect(), piece.querySelector('figcaption').getBoundingClientRect()]
      if (!place.height || !credit.height || credit.top < place.bottom - 0.5) found.push('a credit of the fan art is not drawn under its picture')
    }
    const none = part.querySelector<HTMLElement>('.none')
    if (none && !(none.getBoundingClientRect().height > 0 && getComputedStyle(none).visibility === 'visible'))
      found.push('the sentence that the bird has no fan art is not in sight')
  }
  // The beak of the Fan Art Pack's card, where it counts another way than this card's: with the
  // card's facts, in sight under the tiles of the card in words, both directions and which the beak filter uses.
  const beaks = [...paper.querySelectorAll('app-pack-beak .pack-beak')]
  if (beaks.length !== (otherBeak ? 1 : 0)) {
    found.push(otherBeak ? 'the page does not tell the beak of the bird\'s Fan Art card, which faces another way'
      : 'the page tells the beak of a Fan Art card that the bird does not have, or that faces as this card\'s does')
  }
  for (const beak of beaks) {
    const at = beak.getBoundingClientRect()
    if (!at.height || getComputedStyle(beak).visibility !== 'visible') found.push('the line about the Fan Art card\'s beak is not in sight')
    if (!beak.closest('.in-words') || beak.closest('details') || paper.querySelector('app-fan-art').contains(beak))
      found.push('the line about the Fan Art card\'s beak is not with the card\'s facts')
    const tiles = fold?.querySelector('app-card-tiles')
    if (tiles && at.top < tiles.getBoundingClientRect().bottom - 0.5) found.push('the line about the Fan Art card\'s beak lies on the tiles')
    // Each of the two cards by its name, and after the name one or two beak symbols, or the word for a beak that faces neither way.
    const directions = [...beak.querySelectorAll('.direction')]
    const told = directions.map(direction => direction.textContent.replace(/\s+/g, ' ').trim())
    const cards = [words['Fan Art card'], words['Regular card']]
    if (told.length !== 2 || told.some((text, i) => text !== cards[i] && text !== `${cards[i]} ${words.Neither}`))
      found.push(`the beak's line names "${told.join('", "')}"`)
    directions.forEach((direction, i) => {
      if (!direction.querySelectorAll('img').length === (told[i] === cards[i]))
        found.push('a direction of the beak\'s line is not one or two symbols, or the word for neither')
    })
    if (directions[0]?.querySelector('.icons').innerHTML === directions[1]?.querySelector('.icons').innerHTML)
      found.push('the beak\'s line shows the same direction twice')
    if (beak.querySelector('.beak-note')?.textContent.trim() !== words['The beak filter uses the regular card.'])
      found.push('the beak\'s line does not say which card the beak filter uses')
  }

  // The power: what the drawn card says, in words once beside the card, as the last tile of the
  // card in words. A hummingbird card has no power, and its page has no such part.
  const said = (el: Element) => (el.textContent + ' ' + [...el.querySelectorAll('img')].map(img => img.alt).join(' '))
    .replace(/\s+/g, ' ').trim().toLowerCase()
  const onCard = paper.querySelector('.card-content .power-row .text')
  const rows = [...paper.querySelectorAll('.power')].filter(row => !row.closest('.card-content'))
  if (rows.length !== (onCard ? 1 : 0)) found.push(`the power is beside the card ${rows.length} times`)
  for (const row of rows) {
    if (!fold || row !== fold.querySelector('.tiles')?.lastElementChild || !fold.contains(row.closest('app-card-tiles')))
      found.push('the power is not the last tile of the card in words')
    if (said(row.querySelector('.power-text')) !== said(onCard)) found.push('the power\'s row does not say what the card says')
    if (row.scrollWidth > row.clientWidth) found.push('the power\'s words reach past their row')
    // A page without the part is named by the two lines about it, and not by an error of this reading.
    const [box, frame] = [row.getBoundingClientRect(), fold?.getBoundingClientRect()]
    if (!frame || !box.height || box.bottom > frame.bottom + 0.5) found.push('the power\'s row is not inside the card in words')
  }

  // Pictures: the ones in the text, and the ones that are backgrounds (the bird itself is one).
  for (const img of paper.querySelectorAll('img'))
    if (!img.naturalWidth) found.push(`broken picture ${img.getAttribute('src')}`)
  const backgrounds = new Set<string>()
  for (const el of [paper, ...paper.querySelectorAll('*')])
    for (const [, url] of getComputedStyle(el).backgroundImage.matchAll(/url\("?([^")]+)"?\)/g)) backgrounds.add(url)
  if (![...backgrounds].some(url => url.endsWith(`/${id}.webp`))) found.push('the card has no picture of the bird')
  await Promise.all([...backgrounds].map(url => {
    const picture = new Image()
    picture.src = url
    return picture.decode().catch(() => found.push(`broken background ${url}`))
  }))

  // Headings: each says something, and each part has something under its heading.
  for (const heading of document.querySelectorAll('mat-dialog-container :is(h1, h2, h3, h4)')) {
    const says = (el: Element) => (el.textContent + [...el.querySelectorAll('img')].map(img => img.alt).join('')).trim()
    if (!says(heading)) found.push(`an empty ${heading.tagName.toLowerCase()}`)
    // A heading that is a fold's line (the related rulings', on a phone) has its part in the fold.
    const part = heading.parentElement.tagName === 'SUMMARY' ? heading.parentElement.parentElement : heading.parentElement
    const line = heading.parentElement.tagName === 'SUMMARY' ? heading.parentElement : heading
    // The headings of the page's containers and of its other parts, and the headings of what the container "Card" holds.
    if (says(heading) && (heading.tagName === 'H2' || (heading.tagName === 'H3' && heading.closest('.card-box'))) && says(part).length <= says(line).length)
      found.push(`nothing under the heading "${heading.textContent.trim()}"`)
  }
  return found.map(problem => `${name} (${id}): ${problem}`)
}, {
  ...card, openFold, plate: card.id in PLATES, silhouettes, box: BOXES[card.id] ?? null, side: sideOf(card.id), seen: seenOn(card.id),
  fanArt: fanArtOf(card), fanArtRule: partRule(card, say), otherBeak: OTHER_BEAK.has(card.id),
  words: Object.fromEntries(WORDS.map(text => [text, say(text)])),
})

/** Opens the first card from its address, as a visitor with the banner answered, and waits for the page. */
async function start(page: Page, card: Card) {
  // The rule of the "Fan art" part is a function of the part as it is drawn, and is read in the page.
  await page.addInitScript(`window.partFaults = ${partFaults}`)
  await page.goto(`card/${card.id}`)
  await expect(page.locator('.card-page .sheet .card-content .title')).toBeVisible()
}

test.describe('every card\'s page, in English', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    // With the cookie question answered, so that the page is what a returning visitor sees.
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  })

  const chunks: [string, Card[]][] = []
  for (let from = 0; from < BIRDS.length; from += CHUNK)
    chunks.push([`birds ${from + 1} to ${Math.min(from + CHUNK, BIRDS.length)}`, BIRDS.slice(from, from + CHUNK)])
  chunks.push(['the hummingbird cards', HUMMINGBIRDS])

  test('there are 707 birds and 40 hummingbird cards to open', () => {
    expect([BIRDS.length, HUMMINGBIRDS.length]).toEqual([707, 40])
    // Some of them have a picture for the "Fan art" part and most have none, so both halves of its
    // rule are tried; and some have a card in the Fan Art Pack with another beak.
    const withArt = [...BIRDS, ...HUMMINGBIRDS].filter(card => fanArtOf(card).length).length
    expect(withArt).toBeGreaterThan(0)
    expect(withArt).toBeLessThan(BIRDS.length)
    expect(OTHER_BEAK.size).toBeGreaterThan(0)
    // And some have a historical plate and some have none, so a page with the plate and a page without are both looked at.
    expect(WITH_PLATE.length).toBeGreaterThan(0)
    expect(WITH_PLATE.length).toBeLessThan(BIRDS.length + HUMMINGBIRDS.length)
    test.info().annotations.push({ type: 'measured', description: `${withArt} of ${BIRDS.length + HUMMINGBIRDS.length} cards have a picture `
      + `for the "Fan art" part in this build, and ${OTHER_BEAK.size} birds a Fan Art Pack card with another beak` })
  })

  // The control of the part's rule, on a page as a browser draws it: the rule every page above is
  // read with, with the same words, has to name a credit that stands under no picture wherever it
  // is put. Each fault is planted in a copy of the part of a page that is right.
  test('the rule of the "Fan art" part finds a credit that is put beside the part\'s lines, and one that is put into them', async ({ page, isMobile }) => {
    const bird = BIRDS.find(card => card.name === 'White-Crested Laughingthrush')
    const drawn = BIRDS.find(card => card.name === 'American Redstart')
    await start(page, bird)
    const CREDIT = 'Illustrated by McKay Anderson (@geeksprout.gaming)'
    for (const card of [bird, drawn]) {
      expect(await visit(page, card, isMobile), `${card.name}, as the page is`).toEqual([])
      const found = await page.evaluate(({ rule, credit }) => {
        const faults = (window as unknown as { partFaults: (part: Element, rule: object) => string[] }).partFaults
        const part = document.querySelector('.card-page .sheet app-fan-art')
        const planted = (plant: (section: Element) => void) => {
          const copy = part.cloneNode(true) as Element
          plant(copy.querySelector('section'))
          return faults(copy, rule)
        }
        const small = () => Object.assign(document.createElement('small'), { className: 'credit', textContent: credit })
        const heading = () => Object.assign(document.createElement('h3'), { textContent: 'Fan Art Pack' })
        return {
          asItIs: planted(() => undefined),
          besideTheHeading: planted(section => section.querySelector('h2').after(heading(), small())),
          inTheHeading: planted(section => section.querySelector('h2').append(small())),
          inTheLinksLine: planted(section => section.querySelector('.submit').prepend(heading(), small())),
          inTheLink: planted(section => section.querySelector('.submit a').append(small())),
          inTheNote: planted(section => section.querySelector('.submit-note').append(small())),
          asTheNote: planted(section => { section.querySelector('.submit-note').textContent = `Fan Art Pack: ${credit}` }),
          // And in the part beside the section that holds its lines: the part is all that it draws.
          afterTheLines: planted(section => section.after(Object.assign(document.createElement('p'), { className: 'credit', textContent: credit }))),
          beforeTheLines: planted(section => section.before(heading(), small())),
        }
      }, { rule: partRule(card), credit: CREDIT })

      expect(found.asItIs, card.name).toEqual([])
      const said = (faults: string[]) => faults.join('; ')
      expect(said(found.besideTheHeading), card.name).toContain(`the credit "${CREDIT}" (small.credit) stands under no picture`)
      expect(said(found.inTheHeading), card.name).toContain(`the credit "${CREDIT}" (small.credit) stands in the part's heading, under no picture`)
      expect(said(found.inTheLinksLine), card.name)
        .toContain(`the credit "${CREDIT}" (small.credit) stands in the line of the link that sends a picture, under no picture`)
      expect(said(found.inTheLinksLine), card.name)
        .toContain('the heading "Fan Art Pack" (h3) stands in the line of the link that sends a picture, under no picture')
      expect(said(found.inTheLink), card.name)
        .toContain(`the credit "${CREDIT}" (small.credit) stands in the line of the link that sends a picture, under no picture`)
      expect(said(found.inTheNote), card.name).toContain(`the credit "${CREDIT}" (small.credit) stands in the note about sending a picture, under no picture`)
      expect(found.asTheNote, card.name).toEqual([`the note about sending a picture says "Fan Art Pack: ${CREDIT}" and not `
        + '"You need a GitHub account. The picture must be your own work and not made with AI."'])
      expect({ after: found.afterTheLines, before: found.beforeTheLines }, card.name).toEqual({
        after: [`the credit "${CREDIT}" (p.credit) stands beside the part's lines, under no picture`],
        before: [
          'the heading "Fan Art Pack" (h3) stands beside the part\'s lines, under no picture',
          `the credit "${CREDIT}" (small.credit) stands beside the part's lines, under no picture`,
        ],
      })
    }
  })

  for (const [which, cards] of chunks) {
    test(`${which}: nothing past its box, no broken picture, no empty heading`, async ({ page, isMobile }) => {
      test.setTimeout(10 * 60_000)
      await start(page, cards[0])
      const problems: string[] = []
      for (const card of cards) problems.push(...await visit(page, card, isMobile))
      expect(problems).toEqual([])
    })
  }
})

// In another language a card's name, its power and, where it is translated, its appendix entry
// are other strings, and the longest of them are the ones that could break the page. For each
// language the cards opened are: the bird with the longest translated name, the one whose name
// has the longest single word (which cannot be broken at a space), the one with the longest
// translated power, and the one with the longest translated appendix entry where the language
// has any. The rows are the birds': a hummingbird card has a name and no other text of its own,
// and its page is the page English covers.
test.describe('the cards with the longest strings, in each other language', () => {
  const longest = (rows: [string, Record<string, string>][], measure: (row: Record<string, string>) => number) =>
    rows.reduce((best, row) => measure(row[1]) > measure(best[1]) ? row : best)

  for (const language of LANGUAGES) {
    const file = data(`i18n/${language}.json`)
    const rows = Object.entries(file.birds as Record<string, Record<string, string>>)
      .filter(([id]) => BIRDS.some(bird => bird.id === Number(id)))
    const picks = new Map<string, string>()
    const pick = (why: string, measure: (row: Record<string, string>) => number) => {
      const [id, row] = longest(rows, measure)
      if (measure(row) > 0) picks.set(id, picks.has(id) ? `${picks.get(id)}, ${why}` : why)
    }
    pick('longest name', row => (row['Common name'] || '').length)
    pick('longest word in a name', row => Math.max(0, ...(row['Common name'] || '').split(/[\s-]+/).map(word => word.length)))
    pick('longest power', row => (row['Power text'] || '').length)
    pick('longest appendix entry', row => (row.Note || '').length)
    const cards = [...picks.keys()].map(id => ({
      id: Number(id),
      name: file.birds[id]['Common name'] || BIRDS.find(bird => bird.id === Number(id)).name,
    }))
    const line = file.other['The card in words'].Translated
    // The page's words in this language, as the app reads them: a row without a translation is said in English.
    const say: Say = text => file.other[text]?.Translated || text

    test(`${language}: ${cards.map(card => `${card.name} (${picks.get(String(card.id))})`).join('; ')}`, async ({ page, context, baseURL, isMobile }) => {
      await context.addCookies([
        { name: 'consent', value: 'denied', url: baseURL },
        { name: 'language', value: language, url: baseURL },
      ])
      await start(page, cards[0])
      // The language file has arrived once the card carries its translated name.
      await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(cards[0].name)
      const problems: string[] = []
      for (const card of cards) problems.push(...await visit(page, card, isMobile, say))
      expect(problems).toEqual([])
      // The heading over what the card says in words is in the reader's language, at both sizes.
      expect(line, `the ${language} file translates the heading "The card in words"`).toBeTruthy()
      await expect(page.locator('.card-page .in-words > h3')).toHaveText(line)
    })
  }
})

// The two sizes above are not the only ones a page is read at. A tile is a quarter of its row
// whatever the width, the page's containers are at their narrowest in a window of a phone's width or just
// above it, the card stands beside what it says from 860px, and a phone may be 320px wide. The cards opened are the ones with the most to fit: the widest food
// cost, three habitats, the longest wingspan, the most continents, the longest name and the longest
// word in a name, the most rulings, the longest power and the longest appendix entry.
test.describe('the cards with the widest values, at the widths where a page has least room', () => {
  const FOODS = ['Invertebrate', 'Seed', 'Fruit', 'Fish', 'Rodent', 'Nectar', 'Wild (food)']
  const CONTINENTS = ['North America', 'Central America', 'South America', 'Europe', 'Asia', 'Africa', 'Oceania', 'Antarctica']
  const most = (measure: (card: Row) => number) => MASTER.reduce((best, card) => measure(card) > measure(best) ? card : best)
  const text = (value: unknown) => String(value ?? '')
  const picks = new Map<number, Card>()
  for (const card of [
    most(card => FOODS.reduce((sum, food) => sum + Number(card[food] || 0), 0) + (card['* (food cost)'] ? 0.5 : 0)),
    most(card => ['Forest', 'Grassland', 'Wetland'].filter(habitat => card[habitat]).length),
    most(card => Number(card.Wingspan) || 0),
    most(card => CONTINENTS.filter(continent => card[continent]).length),
    most(card => text(card['Common name']).length),
    most(card => Math.max(...text(card['Common name']).split(/[\s-]+/).map(word => word.length))),
    most(card => ((card.rulings as unknown[])?.length || 0) + ((card.additionalRulings as unknown[])?.length || 0)),
    most(card => text(card['Power text']).length),
    most(card => text(card.Note).length),
  ]) picks.set(Number(card.id), named(card))
  const cards = [...picks.values()]

  for (const [width, height] of [[320, 640], [360, 740], [761, 800], [859, 800], [860, 800], [900, 800], [1024, 768], [1920, 1080]]) {
    test(`${width}px wide: ${cards.map(card => card.name).join(', ')}`, async ({ page, context, baseURL, isMobile }) => {
      test.skip(isMobile !== width <= 760, 'a phone\'s widths on the phone, the others on the desktop')
      await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
      await page.setViewportSize({ width, height })
      await start(page, cards[0])
      const problems: string[] = []
      for (const card of cards) problems.push(...await visit(page, card, isMobile))
      expect(problems).toEqual([])
    })
  }
})

// A visitor who has chosen the silhouettes in the "Bird display" list has the card on the page
// painted with the silhouette, beside the plate whole with its credit under it. The page of every
// card that has a plate is opened once more for that visitor, in English at both sizes.
test.describe('with the silhouettes chosen, the page of every card that has a plate', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([
      { name: 'consent', value: 'denied', url: baseURL },
      { name: 'assetPack', value: 'silhouette', url: baseURL },
    ])
  })

  test('more than 300 cards have a plate, birds and hummingbird cards', () => {
    expect(WITH_PLATE.length).toBeGreaterThan(300)
    expect(WITH_PLATE.some(card => card.id < 2000) && WITH_PLATE.some(card => card.id >= 2000)).toBe(true)
  })

  for (let from = 0; from < WITH_PLATE.length; from += CHUNK) {
    const cards = WITH_PLATE.slice(from, from + CHUNK)
    test(`plates ${from + 1} to ${from + cards.length}: nothing past its box, no broken picture, the credit in its room`,
      async ({ page, isMobile }) => {
        test.setTimeout(10 * 60_000)
        await start(page, cards[0])
        const problems: string[] = []
        for (const card of cards) problems.push(...await visit(page, card, isMobile, undefined, true))
        expect(problems).toEqual([])
      })
  }
})

// The plates with the longest credits at the other widths, for a visitor who has chosen nothing,
// whose card on the page is painted with the plate as well: a phone 320px wide, the widths around
// 860px where the plate gets a column of its own, and wider windows.
test.describe('the plates with the longest credits, at more widths', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }])
  })

  // The longest credits: the long name of a library, a second species, a library's citation, a hummingbird's,
  // two from a book with a long title whose credit has a sentence after its ground, both edited after the cut,
  // the second of them the longest of a bird's page,
  // and a bird's and a hummingbird's whose scan is under a licence that asks for credit.
  const LONGEST = [497, 593, 95, 110, 692, 2002, 2, 140, 269, 2017].map(id => WITH_PLATE.find(card => card.id === id))
  const WIDTHS = [[320, 640], [360, 740], [761, 800], [859, 800], [860, 800], [1024, 768], [1280, 800], [1424, 900], [1920, 1080]]
  for (const [width, height] of WIDTHS) {
    test(`${width}px wide: the plates with the longest credits`, async ({ page, isMobile }) => {
      test.skip(isMobile !== width <= 760, 'a phone\'s widths on the phone, the others on the desktop')
      expect(LONGEST.filter(card => !card), 'a card of the list has no plate any more').toEqual([])
      await page.setViewportSize({ width, height })
      await start(page, LONGEST[0])
      const problems: string[] = []
      for (const card of LONGEST) problems.push(...await visit(page, card, isMobile))
      expect(problems).toEqual([])
    })
  }
})
