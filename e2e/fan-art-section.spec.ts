import { readFileSync } from 'node:fs'
import { Browser, BrowserContext, Page } from '@playwright/test'
import { test, expect, expectPath, pressesMissed, searchBox, birdTile, openFilters } from './fixtures'
import { events, leave, visitor } from './analytics-stand-in'
import { flatPicture } from './made-up-plate.mjs'
import { type Shift, watchThePage } from './page-watch'

// The "Fan art" part of a bird's page (src/app/fan-art). Every bird's and every hummingbird's page
// has it, at one place, under one heading: Robbie's drawing where he has drawn the bird and the
// pictures players sent, each with its credit under it, or the sentence that there is nothing yet;
// and last, always, the way to send a picture. Nothing in it stands under no picture: the part says
// nothing of the publisher's Fan Art Pack, of whose cards the site has no picture (reported by the
// site's owner, 6 Dec 2026: such a bird's part was a small heading and a credit, and looked empty).
// Where that pack's card has another beak, the page says so with the card's facts, under the tiles of the card in words.
//
// What a player's credit says, and what the part does while the players' file is on its way, is
// tried with a players' file the test makes up: it answers the request for the file of records and
// for the picture itself, with a record of somebody who does not exist and a picture of one flat
// colour that is made when the test asks for it. Neither is a file.
// A test that reads the players' file the build has does not name its bird: it finds one by what
// the build has of it (`KINDS`, below), so that a player's picture of any bird can be taken in by
// one green commit.
// No test follows the link to the form: every request that leaves the site is refused (fixtures.ts).

interface Card { id: number, name: string }
// The birds the tests name, and what each is by the card data and the indexes of Robbie's drawings
// and of the plates. A test names a bird where it answers the request for the players' file
// itself, so that what the build has from players does not reach it, or where a player's picture
// of the bird would change nothing in what it holds (the card's own picture under each choice of
// "Bird display", the address of the form's link, Robbie's drawing as the part's first picture).
// Robbie has drawn it. The Fan Art Pack has no card of it; the historical plates have one.
const REDSTART: Card = { id: 10, name: 'American Redstart' }
// A card of the Fan Art Pack whose beak faces the other way, and no drawing by Robbie. An apostrophe in the name.
const BOOBY: Card = { id: 263, name: 'Abbott\'s Booby' }
// The bird that gets the made-up player's picture. A letter outside the plain Latin ones; a plate.
const KERERU: Card = { id: 300, name: 'Kererū' }
// No drawing by Robbie, no card in the pack, no plate.
const WIGEON: Card = { id: 618, name: 'Chiloé Wigeon' }
// Robbie's drawing, a card in the pack and a plate: with a made-up picture, every kind of picture at once.
// Its page goes on after the fan art, with the part about the bird itself. Whether a bird named here has that
// part is read from the part's index (`goesOn`), and never written: the part comes to more birds batch by batch.
const WOODPECKER: Card = { id: 2, name: 'Acorn Woodpecker' }
const WOODSTAR: Card = { id: 2000, name: 'Amethyst Woodstar' }
// A card of the Fan Art Pack with a ruling that links to the Common Moorhen's card, which has no
// drawing by Robbie and no card in the pack.
const KINGFISHER: Card = { id: 27, name: 'Belted Kingfisher' }
const MOORHEN: Card = { id: 88, name: 'Common Moorhen' }
const ANATOMIST: Card = { id: 1000, name: 'Anatomist' }

const FORM = 'https://github.com/navarog/wingsearch/issues/new'
const NOTE = 'You need a GitHub account. The picture must be your own work and not made with AI.'
const ROBBIE_CREDIT = 'Drawn by Robbie with the help from nightpool'

// ---- a made-up picture of a player ----

const FILE = /\/assets\/data\/community-art\.json$/
const PICTURE = /\/assets\/cards\/birds-community\/\d+\.webp$/
type Made = Record<string, string | number | undefined>
const record = (card: Card, more: Made = {}): Made => ({
  bird: card.name, scientific: 'Made up', name: 'Jane Example', link: 'https://example.org/jane', licence: 'CC-BY-4.0',
  date: '2026-12-01', issue: 12, changes: 'resized, WebP', sha256: '0'.repeat(64), ...more,
})
/** Answers the page's requests for the players' records and pictures with made-up ones, by card id. */
async function players(page: Page, pictures: Record<number, Made>) {
  await page.route(FILE, route => route.fulfill({ json: { about: 'made up for a test', pictures } }))
  // The size the import stores a player's picture at, in one colour.
  await page.route(PICTURE, route => route.fulfill({ contentType: 'image/webp', body: flatPicture(680, 1020, [91, 127, 154, 255]) }))
}

// ---- the birds of the build ----

// A test that leaves the players' file to the build is about a kind of bird: one with Robbie's
// drawing alone, one with a picture from a player, one with nothing. Which birds are of a kind
// changes with every picture that is taken in, and a test that named its bird without a picture
// failed in the commit that brought that bird's first picture. So such a test takes the first bird
// of its kind, by what the build has of it in the files the site reads: the card data, the indexes
// of Robbie's drawings and of the plates, and the players' records.
// Where the build has no bird of a kind, the test of that kind is not run and its line says which
// kind. Today that is a bird with a picture from a player.
const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))
type Row = Record<string, unknown> & { id: number }
const ROWS: Row[] = [...data('master.json'), ...data('hummingbirds.json')].sort((a: Row, b: Row) => a.id - b.id)
const ROBBIE: Record<string, unknown> = data('extra-assets.json').robbie
const PLATES: Record<string, unknown> = data('extra-assets.json').plates
const FROM_PLAYERS: Record<string, Made> = data('community-art.json').pictures
// The birds that have the part about the bird itself, by their scientific names, and the birds whose page goes on
// after the fan art: with that part, or, for a bird without it, with the map of the bird's recorded sightings,
// which the same element (`app-bird-side`) draws alone at the end of the page.
const WITH_THE_PART: Record<string, unknown> = data('bird-side/index.json').birds
const GOES_ON: Record<string, unknown> = { ...data('bird-sightings/index.json').birds, ...WITH_THE_PART }
const goesOn = (card: Card) => String(ROWS.find(row => row.id === card.id)['Scientific name']) in GOES_ON
// Which sides a beak's code names (`LL` and `L` are both the left alone), as the page's line about the pack's beak reads it.
const sides = (code: unknown) => ['L', 'R'].filter(side => String(code ?? '').includes(side)).join('')
const bare = (row: Row) => !ROBBIE[row.id] && !FROM_PLAYERS[row.id]
const inPack = (row: Row) => row.CardType === 'Bird' && !!row['Fan Art Pack?']
// The pack's card faces one way and the bird's own card the other: the page then draws one beak for each.
const turned = (row: Row) => inPack(row) && [sides(row['Beak direction']), sides(row['Fan art beak direction'])].sort().join() === 'L,R'
const nameOf = (row: Row) => String(row['Common name'])
const KINDS = {
  drawn: {
    is: 'bird with Robbie\'s drawing and no picture from a player',
    fits: (row: Row) => !!ROBBIE[row.id] && !FROM_PLAYERS[row.id],
  },
  sent: { is: 'bird with a picture from a player', fits: (row: Row) => !!FROM_PLAYERS[row.id] },
  turned: {
    is: 'bird without a picture whose card in the Fan Art Pack faces the other way',
    fits: (row: Row) => bare(row) && turned(row),
  },
  inPack: {
    is: 'bird without a picture whose card in the Fan Art Pack faces the same way',
    fits: (row: Row) => bare(row) && inPack(row) && sides(row['Beak direction']) === sides(row['Fan art beak direction']),
  },
  nothing: {
    is: 'bird without a picture and without a card in the Fan Art Pack',
    fits: (row: Row) => bare(row) && row.CardType === 'Bird' && !row['Fan Art Pack?'],
  },
  apostrophe: { is: 'bird without a picture whose name has an apostrophe', fits: (row: Row) => bare(row) && nameOf(row).includes('\'') },
  otherLetter: {
    is: 'bird without a picture whose name has a letter outside the plain Latin ones',
    fits: (row: Row) => bare(row) && /[^\x20-\x7e]/.test(nameOf(row)),
  },
  hummingbird: { is: 'hummingbird card without a picture', fits: (row: Row) => bare(row) && row.CardType === 'Hummingbird' },
  // More pages get the part about the bird itself with every batch, so a page without that part is looked up.
  // After the fan art such a page has the bird's historical plate, where the site has one, and nothing else.
  withoutTheBird: {
    is: 'bird with Robbie\'s drawing and a card in the Fan Art Pack whose page does not go on with the part about the bird',
    fits: (row: Row) => !!ROBBIE[row.id] && inPack(row) && !WITH_THE_PART[String(row['Scientific name'])],
  },
  // A page that ends with the fan art: nothing stands under the part, neither the bird's plate nor the part about
  // the bird itself. Such a page is looked up for the same reason.
  endsThere: {
    is: 'bird without a picture whose page ends with the fan art, with no plate and no part about the bird under it',
    fits: (row: Row) => bare(row) && row.CardType === 'Bird' && !PLATES[row.id] && !GOES_ON[String(row['Scientific name'])],
  },
}
type Kind = keyof typeof KINDS
/** The first bird of each kind, by card id; none where the build has no bird of the kind. */
const PICK = Object.fromEntries(Object.entries(KINDS).map(([kind, { fits }]) => {
  const row = ROWS.find(fits)
  return [kind, row && { id: row.id, name: nameOf(row) }]
})) as Record<Kind, Card | undefined>
/** The line of a test that is not run, because the build has no bird of the kind it is about. */
const noneOf = (kind: Kind) => `not tried: the build has no ${KINDS[kind].is}`
/** What a card is painted with under each choice of "Bird display": the pack's picture where the pack has one of the bird. */
const paintedWith = ({ id }: Card): Record<string, string> => ({
  silhouette: `assets/cards/birds/${id}.webp`,
  robbie: `assets/cards/${ROBBIE[id] ? 'birds-robbie' : 'birds'}/${id}.webp`,
  plates: `assets/cards/${PLATES[id] ? 'birds-plates' : 'birds'}/${id}.webp`,
})

// ---- the page ----

const dialog = (page: Page) => page.getByRole('dialog')
const sheet = (page: Page) => page.locator('.card-page .sheet')
/**
 * For a test that compares every element of a page that ends with the fan art: a visitor to a site whose list of
 * recorded sightings names no bird, so that the page ends as it did before the maps. Most birds have a map of
 * their sightings since the downloads of December 2026, and a bird without the part about the bird has it as the
 * last thing on its page, after the fan art: its lands arrive when the map comes near, and a picture of the fan
 * art that comes late pushes it down, as it pushes down whatever stands under the part. Those are the map's own
 * arrivals and moves (e2e/map-two-views.spec.ts and e2e/sightings-maps.spec.ts hold them), not this part's.
 */
const withoutSightings = (page: Page) =>
  page.route('**/assets/data/bird-sightings/index.json', route => route.fulfill({ json: { about: '', birds: {} } }))
const part = (page: Page) => page.locator('.card-page .sheet app-fan-art')
/** The picture the card at the top of the page is painted with, as the address in its style. */
const cardArt = (page: Page) => sheet(page).locator('.card-content .content-wrapper').first()
  .evaluate((el: HTMLElement) => /assets\/cards\/[^"')]+/.exec(el.style.backgroundImage)?.[0])

/** A visitor who has answered the cookie question, with whatever else they have stored. */
const returning = (context: BrowserContext, baseURL: string, more: Record<string, string> = {}) =>
  context.addCookies(Object.entries({ consent: 'denied', ...more }).map(([name, value]) => ({ name, value, url: baseURL })))

/**
 * Whether the page is drawn at its own size. A dialog scales in while it opens, and a page opened
 * from the list, whose files are all there, is shown before that is over: every box in it then
 * measures a little less than it is laid out. So: nothing between the page and its pane is
 * animating, and the page is drawn as wide as it is laid out.
 */
const atItsSize = (page: Page) => page.evaluate(() => {
  const scroller = document.querySelector<HTMLElement>('.card-page')
  const pane = scroller?.closest('.cdk-overlay-pane')
  if (!scroller || !pane) return 'there is no page'
  for (let el: Element = scroller; el && el !== pane.parentElement; el = el.parentElement) {
    if (el.getAnimations().some(animation => animation.playState === 'running')) return 'the dialog is still opening'
  }
  const wide = scroller.getBoundingClientRect().width
  return Math.abs(wide - scroller.offsetWidth) < 0.01 ? 'at its size' : `drawn ${wide}px wide, laid out ${scroller.offsetWidth}px wide`
})

/**
 * The card's page is open, shows what it holds and has stopped growing. A bird's page shows the bird's
 * historical plate to every visitor, where the site has one, and the plate's credit arrives after the page
 * is drawn: that is the plate's arrival and not the part's (e2e/display-and-plate.spec.ts holds that nothing
 * moves for it), so the page counts as shown once the credit is there.
 */
async function shown(page: Page, card: Card) {
  await expectPath(page, `card/${card.id}`)
  await expect(sheet(page).locator('.card-content .title')).toHaveText(card.name)
  await expect(sheet(page).locator('.rail.links-pending')).toHaveCount(0)
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => atItsSize(page), { message: 'the page is drawn at its own size' }).toBe('at its size')
  if (card.id in PLATES) await expect(sheet(page).locator('app-page-plate figcaption .credit'), 'the credit of the page\'s plate').toHaveCount(1)
}

async function open(page: Page, card: Card) {
  await page.goto(`card/${card.id}`)
  await shown(page, card)
}

/** Brings the part on screen, as a reader scrolls to it, and waits for its pictures: they are asked for when they come near. */
async function reach(page: Page) {
  await part(page).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(() => part(page).locator('img').evaluateAll((all: HTMLImageElement[]) =>
    all.every(picture => picture.complete && picture.naturalWidth > 0)), { message: 'the part\'s pictures have arrived' }).toBe(true)
}

/**
 * The part as it is drawn: what it holds, its pictures and its links, and where everything in it
 * stands, counted from the part's own corner. A box as wide as the part is written as that, because
 * the part is as wide as the sheet, and the sheet is wider on a page that has a plate beside it.
 */
const drawn = (page: Page) => part(page).evaluate(el => {
  const corner = el.getBoundingClientRect()
  const tenth = (n: number) => Math.round(n * 10) / 10
  return {
    html: el.innerHTML,
    text: (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
    pictures: Array.from(el.querySelectorAll('img:not(.icon-image)')).map((picture: HTMLImageElement) => ({
      src: picture.getAttribute('src'), alt: picture.alt, file: `${picture.naturalWidth}x${picture.naturalHeight}`,
      width: tenth(picture.getBoundingClientRect().width), height: tenth(picture.getBoundingClientRect().height),
    })),
    links: Array.from(el.querySelectorAll('a')).map(link => ({
      says: link.textContent.trim(), href: link.getAttribute('href'), target: link.target, rel: link.rel,
    })),
    places: Array.from(el.querySelectorAll('*')).map(inside => {
      const box = inside.getBoundingClientRect()
      const wide = Math.abs(box.width - corner.width) < 0.5 ? 'as wide as the part' : tenth(box.width)
      return `${inside.tagName.toLowerCase()}.${inside.getAttribute('class') ?? ''} `
        + `${tenth(box.left - corner.left)},${tenth(box.top - corner.top)} ${wide} x ${tenth(box.height)}`
    }),
  }
})

/** What the part's `<section>` holds, in order: the class of each thing under the heading. */
const order = (page: Page) => part(page).locator('section > *').evaluateAll(all => all.map(el => el.className || el.tagName))

/** The link to the form, taken apart: the page, the names of its parameters in their order, and each value as the form reads it. */
const submit = (page: Page) => part(page).locator('.submit a')
const formLink = async (page: Page) => {
  const href = await submit(page).getAttribute('href')
  const url = new URL(href)
  return { href, page: url.origin + url.pathname, names: [...url.searchParams.keys()], ...Object.fromEntries(url.searchParams), hash: url.hash }
}

// ---- a bird of each kind, with "Bird display" on the silhouettes and on another choice ----

// What a bird of each kind has. The part is the same under all three choices: the choice is about
// the cards. Four are birds of the build, found by their kind; the fifth is a named bird that gets
// a made-up picture from a player, so that a player's credit is tried while the build has none.
interface Shown { kind?: Kind, card?: Card, what: string, order: string[], expects: (page: Page, card: Card) => Promise<void> }
const EACH: Shown[] = [
  {
    kind: 'drawn', what: 'a bird Robbie has drawn',
    order: ['H2', 'pictures', 'submit', 'submit-note'],
    expects: async (page, card) => {
      const { pictures, links, text } = await drawn(page)
      expect(pictures).toEqual([expect.objectContaining({
        src: `assets/cards/birds-robbie/${card.id}.webp`, alt: `${card.name}, fan art by Robbie`, file: '671x1028' })])
      await expect(part(page).locator('figcaption')).toHaveText(ROBBIE_CREDIT)
      expect(links[0]).toEqual({ says: 'nightpool', href: 'https://github.com/nightpool', target: '_blank', rel: 'noopener noreferrer' })
      expect(text).not.toContain('No fan art')
    },
  },
  {
    kind: 'turned', what: 'a bird of the Fan Art Pack, of which the site has no picture',
    order: ['H2', 'none', 'submit', 'submit-note'],
    expects: async page => {
      const { pictures, text } = await drawn(page)
      // The site has no picture of the pack's card, so the part has none and says so: no heading
      // of the pack and no credit of its artist with nothing over them.
      expect(pictures).toEqual([])
      await expect(part(page).locator('.none')).toHaveText('No fan art for this bird yet.')
      expect(text).toBe(`Fan art No fan art for this bird yet. Submit your art ${NOTE}`)
      await expect(part(page).locator('h3, figcaption')).toHaveCount(0)
      // The pack's card has another beak, and that is said with the card's facts.
      const beak = sheet(page).locator('.in-words > app-pack-beak')
      await expect(beak.locator('.direction')).toHaveText([/^Fan Art card/, /^Regular card/])
      await expect(beak.locator('.direction img')).toHaveCount(2)
      await expect(beak.locator('.beak-note')).toHaveText('The beak filter uses the regular card.')
    },
  },
  {
    card: KERERU, what: 'a bird with a player\'s picture (made up)',
    order: ['H2', 'pictures', 'submit', 'submit-note'],
    expects: async page => {
      const { pictures, links, text } = await drawn(page)
      expect(pictures).toEqual([expect.objectContaining({
        src: 'assets/cards/birds-community/300.webp', alt: 'Kererū, fan art by Jane Example', file: '680x1020' })])
      await expect(part(page).locator('figcaption .by')).toHaveText('By Jane Example')
      await expect(part(page).locator('figcaption .terms')).toHaveText('CC BY 4.0 · adapted to fit the card')
      expect(links.slice(0, 2)).toEqual([
        { says: 'Jane Example', href: 'https://example.org/jane', target: '_blank', rel: 'noopener noreferrer nofollow ugc' },
        { says: 'CC BY 4.0', href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener noreferrer license' },
      ])
      expect(text).not.toContain('No fan art')
    },
  },
  {
    // The picture a player sent, as the build has it: its file, at the size the import stores, over
    // the name of its record, after Robbie's drawing where he has drawn the bird too.
    kind: 'sent', what: 'a bird with a player\'s picture that the build has',
    order: ['H2', 'pictures', 'submit', 'submit-note'],
    expects: async (page, card) => {
      const sender = String(FROM_PLAYERS[card.id].name)
      const { pictures, text } = await drawn(page)
      expect(pictures.map(picture => [picture.src, picture.file])).toEqual([
        ...(ROBBIE[card.id] ? [[`assets/cards/birds-robbie/${card.id}.webp`, '671x1028']] : []),
        [`assets/cards/birds-community/${card.id}.webp`, '680x1020'],
      ])
      expect(pictures.at(-1).alt).toBe(`${card.name}, fan art by ${sender}`)
      await expect(part(page).locator('figcaption')).toHaveCount(pictures.length)
      await expect(part(page).locator('figcaption .by').last()).toHaveText(`By ${sender}`)
      await expect(part(page).locator('figcaption .terms').last()).toContainText('adapted to fit the card')
      expect(text).not.toContain('No fan art')
    },
  },
  {
    kind: 'nothing', what: 'a bird with nothing',
    order: ['H2', 'none', 'submit', 'submit-note'],
    expects: async page => {
      expect((await drawn(page)).pictures).toEqual([])
      await expect(part(page).locator('.none')).toHaveText('No fan art for this bird yet.')
    },
  },
]

for (const { kind, what, order: parts, expects, ...named } of EACH) {
  const card = named.card ?? PICK[kind]
  test(`${what}${card ? `, ${card.name}` : ''}: the part holds what the bird has, and is the same whatever "Bird display" is set to`,
    async ({ page, context, baseURL }) => {
      test.skip(!card, kind && noneOf(kind))
      if (named.card) await players(page, { [card.id]: record(card) })
      const art = paintedWith(card)
      const under: Record<string, Awaited<ReturnType<typeof drawn>>> = {}
      for (const choice of ['silhouette', 'robbie', 'plates']) {
        await context.clearCookies()
        await returning(context, baseURL, { assetPack: choice })
        await open(page, card)
        // The choice is in force: the card at the top is painted with the chosen pack's picture where the pack has one.
        expect(await cardArt(page), `the card's picture with ${choice} chosen`).toBe(art[choice])
        // One part, under one heading that is a heading of the page's outline, with the way to send a picture last.
        await expect(part(page)).toHaveCount(1)
        await expect(part(page).getByRole('heading', { level: 2 })).toHaveText('Fan art')
        expect(await order(page)).toEqual(parts)
        await reach(page)
        await expects(page, card)
        await expect(submit(page)).toHaveText('Submit your art')
        await expect(part(page).locator('.submit-note')).toHaveText(NOTE)
        under[choice] = await drawn(page)
      }
      for (const choice of ['robbie', 'plates']) {
        expect(under[choice].html, `what the part holds with ${choice} chosen`).toBe(under.silhouette.html)
        expect(under[choice].pictures, `the part's pictures with ${choice} chosen`).toEqual(under.silhouette.pictures)
        expect(under[choice].links, `the part's links with ${choice} chosen`).toEqual(under.silhouette.links)
        expect(under[choice].places, `where everything in the part stands with ${choice} chosen`).toEqual(under.silhouette.places)
      }
    })
}

test('the part stays as it is when the choice is changed in the "Bird display" list during a visit', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  // From the list, by the card's tile, as a visitor opens a card.
  const visit = async () => {
    await searchBox(page).fill(REDSTART.name)
    await expect(birdTile(page, REDSTART.name)).toHaveCount(1)
    await birdTile(page, REDSTART.name).click()
    await shown(page, REDSTART)
    await reach(page)
    const seen = { art: await cardArt(page), part: await drawn(page) }
    await page.goBack()
    await expect(dialog(page)).toHaveCount(0)
    return seen
  }
  await page.goto('')
  const before = await visit()
  // Nothing is chosen yet: the card is painted with the bird's plate.
  expect(before.art).toBe(paintedWith(REDSTART).plates)
  expect(before.art).toBe('assets/cards/birds-plates/10.webp')

  await searchBox(page).fill('')
  await openFilters(page)
  await page.locator('.assetPack-select mat-select').click()
  await expect(page.getByRole('option', { name: 'Robbie\'s birds', exact: true })).toHaveCount(1)
  await page.getByRole('option', { name: 'Robbie\'s birds', exact: true }).click()
  const note = dialog(page).filter({ hasText: 'This fan art is drawn by Robbie' })
  await expect(note.getByRole('button', { name: 'Close' })).toHaveCount(1)
  await note.getByRole('button', { name: 'Close' }).click()
  await expect(note).toHaveCount(0)

  const after = await visit()
  expect(after.art, 'the card follows the choice').toBe('assets/cards/birds-robbie/10.webp')
  expect(after.part, 'the part does not').toEqual(before.part)
})

// ---- every kind of card ----

test('a bird with a drawing, a player\'s picture and a card in the pack has the two pictures in that order, in one row, and nothing of the pack',
  async ({ page, context, baseURL, isMobile }) => {
    await returning(context, baseURL)
    await players(page, { [WOODPECKER.id]: record(WOODPECKER) })
    await open(page, WOODPECKER)
    expect(await order(page)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    await reach(page)
    const { pictures } = await drawn(page)
    expect(pictures.map(picture => picture.src)).toEqual(['assets/cards/birds-robbie/2.webp', 'assets/cards/birds-community/2.webp'])
    await expect(part(page).locator('figcaption .by')).toHaveText([ROBBIE_CREDIT, 'By Jane Example'])
    // The site has no picture of the pack's card: the part has no heading and no credit for it.
    await expect(part(page).locator('h3')).toHaveCount(0)
    await expect(part(page)).not.toContainText('Fan Art Pack')
    await expect(part(page).locator('figcaption')).toHaveCount(2)
    // Each picture in a place of its own shape, no wider than 220px and no wider than the page's column.
    const column = (await part(page).boundingBox()).width
    const frames = await part(page).locator('.frame').evaluateAll(all => all.map(el => el.getBoundingClientRect().toJSON()))
    expect(frames).toHaveLength(2)
    for (const [i, frame] of frames.entries()) {
      expect(frame.width).toBeLessThanOrEqual(Math.min(220, column) + 0.5)
      expect(frame.height / frame.width, 'the place has the shape of the picture\'s file').toBeCloseTo([1028 / 671, 1020 / 680][i], 1)
    }
    // Side by side where the row has room for two, which a phone 390px wide does not have.
    if (!isMobile) expect(Math.abs(frames[0].top - frames[1].top)).toBeLessThan(1)
    expect(frames[1].left >= frames[0].right || frames[1].top >= frames[0].bottom, 'the two places do not lie on each other').toBe(true)
  })

test('a hummingbird card\'s page has the part too', async ({ page, context, baseURL }) => {
  const card = PICK.hummingbird
  test.skip(!card, noneOf('hummingbird'))
  await returning(context, baseURL)
  await open(page, card)
  await expect(part(page).getByRole('heading', { level: 2 })).toHaveText('Fan art')
  expect(await order(page)).toEqual(['H2', 'none', 'submit', 'submit-note'])
  expect(await formLink(page)).toMatchObject({ title: `Bird art: ${card.name}`, bird: card.name, card: String(card.id) })
})

test('a bonus card has no such part', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await page.goto(`card/${ANATOMIST.id}`)
  await expect(dialog(page)).toHaveAccessibleName(ANATOMIST.name)
  await expect(page.locator('app-fan-art')).toHaveCount(0)
  await expect(dialog(page)).not.toContainText('Submit your art')
})

test('a player\'s name is shown as the text it is, and without a link where the record has none', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  const name = '<b>Jane</b> [seed] <img src=x onerror=alert(1)> & {artist}'
  await players(page, { [WIGEON.id]: record(WIGEON, { name, link: undefined }) })
  await open(page, WIGEON)
  await reach(page)
  await expect(part(page).locator('figcaption .by')).toHaveText(`By ${name}`)
  await expect(part(page).locator('figcaption .by a, figcaption b, figcaption img')).toHaveCount(0)
  await expect(part(page).locator('figcaption .terms')).toHaveText('CC BY 4.0 · adapted to fit the card')
  expect((await drawn(page)).pictures[0].alt).toBe(`Chiloé Wigeon, fan art by ${name}`)
})

// The form's second choice is no licence: the artist allows this site to show the picture, and
// nobody anything else. Beside such a picture no name of a licence is printed and no link to one.
test('a picture that is shown by its artist\'s permission says whose it is, and names no licence', async ({ page, context, baseURL }) => {
  await returning(context, baseURL)
  await players(page, { [WIGEON.id]: record(WIGEON, { licence: 'Wingsearch-only' }) })
  await open(page, WIGEON)
  await reach(page)
  expect(await order(page)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
  expect((await drawn(page)).pictures).toMatchObject([{ src: 'assets/cards/birds-community/618.webp', file: '680x1020' }])
  await expect(part(page).locator('figcaption .by')).toHaveText('By Jane Example')
  await expect(part(page).locator('figcaption .terms'))
    .toHaveText('The picture is the artist\'s own and is used with permission · adapted to fit the card')
  // The one link of the credit is the artist's own.
  expect(await part(page).locator('figcaption a').evaluateAll((links: HTMLAnchorElement[]) => links.map(link => link.getAttribute('href'))))
    .toEqual(['https://example.org/jane'])
  expect(await part(page).locator('figcaption').innerText()).not.toMatch(/licen[cs]e|CC|Creative Commons|Wingsearch-only/i)
})

// ---- the way to send a picture ----

test('the link opens the site\'s issue form with the bird\'s English name and the card\'s id, and nothing of the visitor',
  async ({ page, context, baseURL }) => {
    await returning(context, baseURL)
    // The players' file is the test's own, with no picture in it. The test counts the links of the
    // part that say where they lead, and a player's name with a link is a link of the part too,
    // in the player's own words.
    await players(page, {})
    // A name with an apostrophe.
    await open(page, BOOBY)
    expect(await formLink(page)).toEqual({
      href: `${FORM}?template=bird-art.yml&title=Bird%20art%3A%20Abbott%27s%20Booby&bird=Abbott%27s%20Booby&card=263`,
      page: FORM, names: ['template', 'title', 'bird', 'card'],
      template: 'bird-art.yml', title: 'Bird art: Abbott\'s Booby', bird: 'Abbott\'s Booby', card: '263', hash: '',
    })
    expect(decodeURIComponent((await formLink(page)).href)).toBe(`${FORM}?template=bird-art.yml&title=Bird art: Abbott's Booby&bird=Abbott's Booby&card=263`)
    // It opens in a tab of its own, tells the form's site nothing of this page, and says to a screen reader where it leads.
    await expect(submit(page)).toHaveAttribute('target', '_blank')
    expect((await submit(page).getAttribute('rel')).split(' ')).toEqual(expect.arrayContaining(['noopener', 'noreferrer']))
    await expect(submit(page)).toHaveAccessibleName('Submit your art (opens GitHub in a new tab)')
    await expect(part(page).getByRole('link', { name: /GitHub/ })).toHaveCount(1)
    // Under it, the one small line.
    await expect(part(page).locator('.submit + .submit-note')).toHaveText(NOTE)

    // Names with a letter outside the plain Latin ones.
    await open(page, KERERU)
    expect(await formLink(page)).toMatchObject({
      href: `${FORM}?template=bird-art.yml&title=Bird%20art%3A%20Kerer%C5%AB&bird=Kerer%C5%AB&card=300`,
      title: 'Bird art: Kererū', bird: 'Kererū', card: '300',
    })
    await open(page, WIGEON)
    expect(decodeURIComponent((await formLink(page)).href)).toBe(`${FORM}?template=bird-art.yml&title=Bird art: Chiloé Wigeon&bird=Chiloé Wigeon&card=618`)
  })

test('the link is the same in another language, from a filtered list and with another pack chosen', async ({ page, context, baseURL }) => {
  await returning(context, baseURL, { language: 'de', assetPack: 'plates' })
  await page.goto(`card/${WOODPECKER.id}?find=specht&habitat=forest&lang=de`)
  // The page is in German once the language file is there: the card then carries its German name.
  await expect(sheet(page).locator('.card-content .title')).toHaveText('Eichelspecht')
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  expect(await formLink(page)).toEqual({
    href: `${FORM}?template=bird-art.yml&title=Bird%20art%3A%20Acorn%20Woodpecker&bird=Acorn%20Woodpecker&card=2`,
    page: FORM, names: ['template', 'title', 'bird', 'card'],
    template: 'bird-art.yml', title: 'Bird art: Acorn Woodpecker', bird: 'Acorn Woodpecker', card: '2', hash: '',
  })
  // The picture's text is for the reader, and names the bird as their card does.
  await reach(page)
  expect((await drawn(page)).pictures[0].alt).toBe('Eichelspecht, fan art by Robbie')
})

// The link leaves the site, and the site counts nothing for it: no event when it is pressed, and
// nothing new in what a page view says. Pressed here with the press kept from going anywhere.
test('pressing the links of the part tells Analytics nothing', async ({ browser, baseURL }) => {
  const told = await visitor(browser, baseURL, 'granted')
  const { page } = told
  await players(page, { [WOODPECKER.id]: record(WOODPECKER) })
  await open(page, WOODPECKER)
  await expect.poll(() => events(told)).toEqual(['page_view'])
  await reach(page)

  // Whatever listens on a link hears the press; the browser is kept from following it.
  await page.evaluate(() => addEventListener('click', event => {
    if ((event.target as Element).closest('app-fan-art a')) event.preventDefault()
  }))
  const links = part(page).locator('a')
  await expect(links).toHaveCount(4)
  for (const link of await links.all()) await link.click()
  // An event the site sends is with the stand-in in the same task as the press. This waits all the same.
  await page.waitForTimeout(500)
  expect(events(told), 'what Analytics was told of').toEqual(['page_view'])
  expect(told.hits.map(hit => [...hit.keys()].filter(key => key.startsWith('ep')).join()), 'parameters of the page view').toEqual([''])
  // Nothing of the part is in what was sent: not the form, not a player's name.
  expect(told.attempts.filter(url => /github|issues|Jane|bird-art/i.test(url))).toEqual([])
  expect(page.context().pages()).toHaveLength(1)
  await leave(told)
})

// ---- a first visit ----

// With the cookie question unanswered. The question stands in the list, behind the page of a card,
// and the part's links are controls like any other: each has to take a press at its middle and just
// inside both ends.
for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`on a first visit at ${width}x${height} every link of the part takes its own presses`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (width === 390), 'this size is the other project\'s')
    await page.setViewportSize({ width, height })
    await players(page, { [WOODPECKER.id]: record(WOODPECKER) })
    await open(page, WOODPECKER)
    // The question is unanswered: it stands in the list, which a screen reader is not shown while a page is open.
    await expect(page.getByRole('button', { name: 'Accept', includeHidden: true })).toHaveCount(1)
    await reach(page)
    await expect(part(page).locator('a')).toHaveCount(4)
    const { tried, missed } = await pressesMissed(page, '.card-page app-fan-art a')
    expect(missed).toEqual([])
    expect(tried).toBe(12)
    // Tall enough for a finger where a finger presses it.
    const link = await submit(page).boundingBox()
    expect(link.height).toBeGreaterThanOrEqual(44)
  })
}

// ---- nothing lies over anything, and the page's parts keep their order ----

/**
 * What is wrong with where things stand on the open page: the parts of the sheet out of their
 * order or on each other, anything of the "Fan art" part on anything else of it or reaching out of
 * it, a picture's place that is not the picture's shape, a text cut off, the page scrolling sideways.
 */
const misplaced = (page: Page, expected: string[]) => page.evaluate(expected => {
  const found: string[] = []
  const paper = document.querySelector('.card-page .sheet')
  const scroller = document.querySelector('.card-page')
  const box = (el: Element) => el.getBoundingClientRect()
  const name = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`
  const overlap = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5

  if (scroller.scrollWidth > scroller.clientWidth) found.push(`the page is ${scroller.scrollWidth}px wide in ${scroller.clientWidth}px`)
  if (document.documentElement.scrollWidth > innerWidth) found.push('the window scrolls sideways')

  // The parts of the sheet: the head, each container's heading and what the containers hold, in
  // the page's order, none on another.
  const parts = Array.from(paper.querySelectorAll(
    ':scope > .head, :scope > .box > :not(.cols), :scope > .box > .cols > .rail, :scope > .box > .cols > .rest > *',
  )).filter(el => box(el).height > 0)
  const names = parts.map(el => el.tagName === 'APP-FAN-ART' ? 'fan art' : el.classList[0])
  if (names.join() !== expected.join()) found.push(`the parts are ${names.join(', ')}; expected ${expected.join(', ')}`)
  parts.forEach((a, i) => parts.slice(i + 1).forEach(b => {
    if (overlap(box(a), box(b))) found.push(`${name(a)} lies on ${name(b)}`)
  }))
  // A part that is as wide as the sheet begins where the one before it ends, or lower.
  const full = parts.filter(el => box(el).width > box(paper).width * 0.8)
  full.forEach((el, i) => {
    if (i && box(el).top < box(full[i - 1]).bottom - 0.5) found.push(`${name(el)} begins above the end of ${name(full[i - 1])}`)
  })

  const art = paper.querySelector('app-fan-art')
  if (!art) return [...found, 'the page has no "Fan art" part']
  const frame = box(art)
  if (frame.left < box(paper).left - 0.5 || frame.right > box(paper).right + 0.5) found.push('the part reaches out of the sheet')
  // Everything in the part is inside it.
  for (const el of art.querySelectorAll('*')) {
    const at = box(el)
    if (!at.width && !at.height) continue
    if (at.left < frame.left - 1 || at.right > frame.right + 1 || at.top < frame.top - 1 || at.bottom > frame.bottom + 1)
      found.push(`${name(el)} reaches out of the part`)
    // A box that holds text shows all of it.
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') found.push(`${name(el)} cuts its text off`)
  }
  // The things of the part, one under the other; the pictures of a row beside or under each other.
  const things = Array.from(art.querySelectorAll('section > h2, .pictures > li, section > .none, section > .submit, section > .submit-note'))
  // And nothing else: whatever else stood in the part would stand under no picture.
  if (art.querySelectorAll('section > *:not(.pictures), .pictures > *').length !== things.length) found.push('the part holds something else')
  things.forEach((a, i) => things.slice(i + 1).forEach(b => {
    if (overlap(box(a), box(b))) found.push(`${name(a)} lies on ${name(b)}`)
    if (!(a.tagName === 'LI' && b.tagName === 'LI') && box(b).top < box(a).bottom - 0.5) found.push(`${name(b)} begins above the end of ${name(a)}`)
  }))
  // A picture: in a place of its own shape, with its credit under it and nothing of the credit on anything else of it.
  for (const piece of art.querySelectorAll('.piece')) {
    const place = box(piece.querySelector('.frame'))
    const picture = piece.querySelector('img')
    const credit = piece.querySelector('figcaption')
    if (place.width > 220.5) found.push(`a picture's place is ${place.width}px wide`)
    if (picture && Math.abs(place.height / place.width - picture.naturalHeight / picture.naturalWidth) > 0.02)
      found.push('a picture\'s place is not the picture\'s shape')
    if (box(credit).top < place.bottom - 0.5) found.push('a credit lies on its picture')
    const lines = Array.from(credit.children)
    lines.forEach((a, i) => lines.slice(i + 1).forEach(b => { if (overlap(box(a), box(b))) found.push('two lines of a credit lie on each other') }))
    if (!credit.textContent.trim()) found.push('a picture without a credit')
  }
  return found
}, expected)

/**
 * What a press on each link of the part would hit instead of it, line by line: a long name runs
 * over several lines, and the box around all of them holds room that is not the link's. Tried at
 * the middle of each line of the link and just inside both of its ends.
 */
const linePressesMissed = (page: Page): Promise<{ tried: number, missed: string[] }> => page.evaluate(() => {
  const missed: string[] = []
  let tried = 0
  for (const link of Array.from(document.querySelectorAll('.card-page app-fan-art a'))) {
    link.scrollIntoView({ block: 'center', behavior: 'instant' })
    for (const line of Array.from(link.getClientRects()).filter(rect => rect.width > 8 && rect.height > 0)) {
      const y = line.top + line.height / 2
      for (const x of [line.left + line.width / 2, line.left + 4, line.right - 4]) {
        tried++
        const hit = document.elementFromPoint(x, y)
        if (!hit || !link.contains(hit))
          missed.push(`"${link.textContent.trim().slice(0, 30)}" at ${Math.round(x)}, ${Math.round(y)} would hit `
            + (hit ? `<${hit.tagName.toLowerCase()} class="${hit.className}">` : 'nothing'))
      }
    }
  }
  return { tried, missed }
})

// The parts a bird's page has, in the page's order, and a hummingbird's: the head, then the
// container "Card" under its heading (`box-title`) with the card and its links (`rail`), the card
// in words, the appendix entry (`how`), which the Acorn Woodpecker and Abbott's Booby have and the
// other birds here do not, the bonus cards and the rulings, then the container "Bird" under its
// heading with the fan art. On the page of a card the site has a historical plate for, the plate
// (`hero`) is one part more, after the fan art, whatever the visitor chose as "Bird display". A
// page that goes on with the part about the bird itself has `bird-side` as its last part:
// `partsOf` adds it for a bird of the part's index. (The way to propose a page about the bird
// draws no box of its own and is not among them; e2e/bird-page-forms.spec.ts holds its place.)
const BIRD_PARTS = ['head', 'box-title', 'rail', 'in-words', 'bonus', 'rulings', 'box-title', 'fan art']
const WITH_ENTRY = ['head', 'box-title', 'rail', 'in-words', 'how', 'bonus', 'rulings', 'box-title', 'fan art']
const HUMMINGBIRD_PARTS = ['head', 'box-title', 'rail', 'bonus', 'box-title', 'fan art']
const BIRD_SIDE = 'bird-side'
/**
 * Those parts with the plate after them where the build has one for the card, and with the part about the
 * bird itself last where the part's index has the bird (`goesOn`): no test says of a bird that it has the part.
 */
const partsOf = (card: Card, parts: string[]) =>
  [...parts, ...(card.id in PLATES ? ['hero'] : []), ...(goesOn(card) ? [BIRD_SIDE] : [])]
// A name of the longest kind the import takes, in one word: it has to break inside the picture's width.
const LONG = { name: `${'Wilhelmina'.repeat(4)} ${'Featherstonehaugh'.repeat(3)}`.slice(0, 80), link: 'https://example.org/a-long-name' }

for (const width of [320, 390, 768, 1280, 1920]) {
  test(`at ${width}px nothing of the part lies on anything, and the page's parts keep their order`, async ({ page, context, baseURL, isMobile }) => {
    test.skip(isMobile !== width < 760, 'this width is the other project\'s')
    test.setTimeout(120_000)
    await page.setViewportSize({ width, height: width < 760 ? 844 : width === 1920 ? 1080 : 800 })
    expect(LONG.name.length, 'the longest name the import takes').toBe(80)
    // The Kererū's picture is shown by its artist's permission, whose credit is a sentence and the longest there is.
    await players(page, {
      [WOODPECKER.id]: record(WOODPECKER, LONG), [KERERU.id]: record(KERERU, { licence: 'Wingsearch-only' }),
      [WOODSTAR.id]: record(WOODSTAR, LONG),
    })
    // A page with a plate and a page without one are both among them.
    expect([WOODPECKER, WOODSTAR, BOOBY].map(card => card.id in PLATES)).toEqual([true, true, false])
    const cases: [Card, string, string[]][] = [
      [WOODPECKER, 'silhouette', partsOf(WOODPECKER, WITH_ENTRY)], [REDSTART, 'silhouette', partsOf(REDSTART, BIRD_PARTS)],
      [BOOBY, 'silhouette', partsOf(BOOBY, WITH_ENTRY)], [KERERU, 'silhouette', partsOf(KERERU, BIRD_PARTS)],
      [WIGEON, 'silhouette', partsOf(WIGEON, BIRD_PARTS)], [WOODSTAR, 'silhouette', partsOf(WOODSTAR, HUMMINGBIRD_PARTS)],
      // With the plates chosen, and with Robbie's birds: the cards are painted another way, and the pages have the same parts.
      [WOODPECKER, 'plates', partsOf(WOODPECKER, WITH_ENTRY)], [WOODSTAR, 'plates', partsOf(WOODSTAR, HUMMINGBIRD_PARTS)],
      [REDSTART, 'robbie', partsOf(REDSTART, BIRD_PARTS)],
    ]
    for (const [card, choice, parts] of cases) {
      await context.clearCookies()
      await returning(context, baseURL, { assetPack: choice })
      await open(page, card)
      // The part about the bird itself is put in when its file has come, which can be after the page is shown.
      if (parts.includes(BIRD_SIDE)) await expect(sheet(page).locator('app-bird-side')).toHaveCount(1)
      // On a phone the related rulings are folded; they are looked at open, which is when the page is longest.
      await sheet(page).locator('details').evaluateAll((folds: HTMLDetailsElement[]) => folds.forEach(fold => fold.open = true))
      await reach(page)
      expect(await misplaced(page, parts), `${card.name} with ${choice} chosen`).toEqual([])
      const { tried, missed } = await linePressesMissed(page)
      expect(missed, `${card.name}: presses on the part's links`).toEqual([])
      expect(tried).toBeGreaterThanOrEqual(3)
    }
  })
}

// ---- nothing moves ----

/**
 * Where every element of the sheet stands, counted from the sheet's own corner, so that scrolling
 * changes nothing. Only what is drawn: an element without a size, or one kept for screen readers
 * in a box of one pixel, has no place of its own. `without` leaves the "Fan art" part out, and with
 * it the container that holds the part, which is as tall as what it holds.
 * The picture of the page's plate is left out as well: it is put in when the plate's place comes into view,
 * into a frame that has its size from the start and is compared here like every other box.
 */
const places = (page: Page, without = false) => page.evaluate(without => {
  const paper = document.querySelector('.card-page .sheet')
  const corner = paper.getBoundingClientRect()
  const tenth = (n: number) => Math.round(n * 10) / 10
  const art = paper.querySelector('app-fan-art')
  const drawn = Array.from(paper.querySelectorAll('*'))
    .filter(el => !(without && (el.closest('app-fan-art') || el.contains(art))) && !el.closest('.visually-hidden')
      && !el.matches('app-page-plate img'))
    .map(el => [el, el.getBoundingClientRect()] as const)
    .filter(([, at]) => at.width > 1 && at.height > 1)
  return Object.fromEntries(drawn.map(([el, at], i) => [`${i} ${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`,
    `${tenth(at.left - corner.left)},${tenth(at.top - corner.top)} ${tenth(at.width)}x${tenth(at.height)}`]))
}, without)
const cardPlace = (page: Page) => sheet(page).locator('.card-content').evaluate(el => {
  const corner = document.querySelector('.card-page .sheet').getBoundingClientRect()
  const at = el.getBoundingClientRect()
  return [at.left - corner.left, at.top - corner.top, at.width, at.height].map(n => Math.round(n * 10) / 10).join(' ')
})
const shifts = (page: Page) => page.evaluate(() => (window as unknown as { shifts: Shift[] }).shifts.filter(shift => shift.inPage))

// The bird has Robbie's drawing, a made-up player's picture and a card in the pack, on a page without the
// part about the bird itself (`KINDS.withoutTheBird` finds it): after the fan art it has the bird's plate,
// where the site has one, and nothing else. The Acorn Woodpecker has the same, and its page goes on with
// the part about the bird itself, which puts a picture of its own in when its place comes into
// view: every element of the sheet is compared here, and that part's arrivals are not this test's
// (e2e/bird-side.spec.ts holds them). That nothing under the fan art moves is held by the part's own
// box, which is compared like every other.
test('nothing on the page moves when the part\'s pictures arrive', async ({ page, context, baseURL }, testInfo) => {
  const card = PICK.withoutTheBird
  test.skip(!card, noneOf('withoutTheBird'))
  await returning(context, baseURL, { assetPack: 'silhouette' })
  await withoutSightings(page)
  await page.addInitScript(watchThePage)
  await page.route(FILE, route => route.fulfill({ json: { pictures: { [card.id]: record(card) } } }))
  // Both pictures are held back until the test lets them go: Robbie's drawing, which is a file of
  // the site, and the player's, which is made up. The visitor chose the silhouettes, so the card
  // at the top is painted with neither.
  let release: () => void
  const released = new Promise<void>(done => release = done)
  const asked: string[] = []
  await page.route(new RegExp(`/assets/cards/birds-(robbie|community)/${card.id}\\.webp$`), async route => {
    asked.push(route.request().url().replace(/^.*\/assets\//, 'assets/'))
    await released
    if (/community/.test(route.request().url())) await route.fulfill({ contentType: 'image/webp', body: flatPicture(680, 1020, [91, 127, 154, 255]) })
    else await route.continue()
  })

  // The card is opened from the list. The page a card's address is served with has Robbie's drawing
  // as a plain picture and asks for it before the app is there, and the part then draws it without
  // asking again (the last test of this file holds that): on a card's own address the drawing is
  // not late. From the list the part asks for both pictures itself.
  await page.goto('')
  await searchBox(page).fill(card.name)
  await expect(birdTile(page, card.name)).toHaveCount(1)
  await birdTile(page, card.name).click()
  await shown(page, card)
  expect(await cardArt(page)).toBe(`assets/cards/birds/${card.id}.webp`)
  await expect(sheet(page).locator('app-bird-side'), 'a page without the part about the bird and without a map of sightings').toHaveCount(0)
  // The page is shown without waiting for them: their places are there, empty, at the pictures' shape.
  const before = { card: await cardPlace(page), all: await places(page) }
  await part(page).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(() => asked.length, { message: 'both pictures are asked for once the part is on screen' }).toBe(2)
  expect(await part(page).locator('img').evaluateAll((all: HTMLImageElement[]) => all.map(picture => picture.complete))).toEqual([false, false])
  expect(await places(page), 'with the part on screen and its pictures on their way').toEqual(before.all)

  release()
  await reach(page)
  const after = { card: await cardPlace(page), all: await places(page) }
  expect(after.all, 'once the pictures have arrived').toEqual(before.all)
  expect(after.card, 'the card at the top').toBe(before.card)
  expect(await shifts(page), 'layout shifts inside the page').toEqual([])
  // Each picture was asked for once.
  expect(asked.sort()).toEqual([`assets/cards/birds-community/${card.id}.webp`, `assets/cards/birds-robbie/${card.id}.webp`])
  testInfo.annotations.push({ type: 'measured', description: `the card stands at ${before.card} of the sheet before the pictures and at ${after.card} after; `
    + `${Object.keys(before.all).length} elements compared` })
})

// How long a card's page keeps itself back for a file at most (`WHOLE_WITHIN` in the page's component).
const WHOLE_WITHIN = 3000

test('the page waits for the file of the players\' pictures, so that the part is drawn once', async ({ page, context, baseURL }) => {
  test.setTimeout(120_000)
  await returning(context, baseURL)
  await withoutSightings(page)
  await page.addInitScript(watchThePage)
  let release: () => void
  let released: Promise<void>
  let asked = 0
  await page.route(FILE, async route => {
    asked++
    await released
    await route.fulfill({ json: { pictures: { [WIGEON.id]: record(WIGEON) } } })
  })
  await page.route(PICTURE, route => route.fulfill({ contentType: 'image/webp', body: flatPicture(680, 1020, [91, 127, 154, 255]) }))

  // The file is held until everything else the page waits for, the fonts and the symbols of the sheet,
  // has been there for half a second, and what the page shows then is read in the page, from the
  // frames it wrote down. Nothing here goes by this test's own clock: the page gives a file three
  // seconds, and a machine that is slow enough takes longer than that for the steps of a test. On a
  // load where the three seconds were over before the file was let go, the page showed itself
  // without the file, as it should, and the load says nothing: it is done again, three times at most.
  let held: { after: number, shown: boolean, none: number }
  let first: number
  for (let load = 1; load <= 3; load++) {
    asked = 0
    released = new Promise<void>(done => release = done)
    await page.goto(`card/${WIGEON.id}`)
    const whole = await page.waitForFunction(() => {
      const watch = window as unknown as { frames: { after: number, shown: boolean }[], whole?: number }
      const paper = document.querySelector('.card-page .sheet')
      const here = !!paper?.querySelector('.card-content .title')?.textContent.trim() && document.fonts.status === 'loaded'
        && Array.from(paper.querySelectorAll('img')).every(picture => picture.complete) && watch.frames?.length > 0
      if (!here) {
        watch.whole = undefined
        return null
      }
      watch.whole ??= performance.now()
      if (performance.now() - watch.whole < 500) return null
      const frame = watch.frames.at(-1)
      // The part has no picture to show yet and says so, in a sheet that is held back: what counts is what is in sight.
      const inSight = Array.from(paper.querySelectorAll('app-fan-art .none')).filter(el => getComputedStyle(el).visibility !== 'hidden')
      return { after: frame.after, shown: frame.shown, none: inSight.length }
    }, null, { polling: 'raf', timeout: 60_000 })
    held = await whole.jsonValue()
    release()
    await shown(page, WIGEON)
    // The page writes a frame down in the frame's own callback, which can come after the page was seen to be shown.
    await page.waitForFunction(() => (window as unknown as { frames: { shown: boolean }[] }).frames.some(frame => frame.shown))
    first = await page.evaluate(() => (window as unknown as { frames: { after: number, shown: boolean }[] }).frames.find(frame => frame.shown).after)
    // Shown before its three seconds were over: it was the file's answer that showed the page.
    if (first < WHOLE_WITHIN - 100) break
  }
  expect(first, 'three loads, and on each the page\'s three seconds were over before the file could be let go').toBeLessThan(WHOLE_WITHIN - 100)
  expect(asked, 'the file is asked for once').toBe(1)
  expect(held.shown, `the page shows what it holds ${Math.round(held.after)} ms after it came, with the players' file still on its way`).toBe(false)
  expect(held.none, 'the page does not show "nothing yet" before it knows').toBe(0)
  expect(first, 'the page is shown once the file has answered').toBeGreaterThanOrEqual(held.after)

  // The part is shown as it stays: with the picture's place, and without ever having shown that there is nothing.
  expect(await order(page)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
  const before = await places(page)
  await reach(page)
  expect(await places(page), 'once the picture has arrived').toEqual(before)
  expect(await shifts(page), 'layout shifts inside the page').toEqual([])
  expect(asked, 'the file is asked for once').toBe(1)
  test.info().annotations.push({ type: 'measured', description: `everything but the players' file had been there for half a second ${Math.round(held.after)} ms `
    + `after the page came, and the page was still held back; it was shown ${Math.round(first)} ms after it came, once the file had answered` })
})

// A page that is shown before the file has answered has no picture of the bird to show, and says
// so: a heading with nothing under it but the link looked like a part that had failed to load. When
// the file comes, a bird it has nothing of keeps its page as it is, to the pixel, and a bird it has
// a picture of gets the picture in the sentence's place, with nothing above the part moving.
// The bird's page ends with the fan art (`KINDS.endsThere` finds it), so everything outside the part stands above
// it. What stands under the fan art goes down with a picture that comes late, as it has to: the plate of a page
// that has one, and the part about the bird itself, which the page of this test's first bird, the Chiloé Wigeon,
// has since.
for (const brings of ['nothing of the bird', 'a picture of the bird']) {
  test(`when the file of the players' pictures does not answer, the page is shown without it; it comes with ${brings}, and nothing above the part moves`,
    async ({ page, context, baseURL }) => {
      const card = PICK.endsThere
      test.skip(!card, noneOf('endsThere'))
      const pictures: Record<number, Made> = brings === 'nothing of the bird' ? {} : { [card.id]: record(card) }
      await returning(context, baseURL)
      // The picture that comes late pushes down what stands under the part: on this page that is the part's own link alone.
      if (brings === 'a picture of the bird') await withoutSightings(page)
      let release: () => void
      const released = new Promise<void>(done => release = done)
      await page.route(FILE, async route => {
        await released
        await route.fulfill({ json: { pictures } })
      })
      await page.route(PICTURE, route => route.fulfill({ contentType: 'image/webp', body: flatPicture(680, 1020, [91, 127, 154, 255]) }))
      await page.goto(`card/${card.id}`)
      // The page's own limit is three seconds; then it shows what it has.
      await expect(page.locator('.card-page.arriving')).toHaveCount(0, { timeout: 15_000 })
      await shown(page, card)
      // The site has no picture of the bird to show, and the part says so, with the way to send one.
      expect(await order(page)).toEqual(['H2', 'none', 'submit', 'submit-note'])
      await expect(part(page).locator('.none')).toHaveText('No fan art for this bird yet.')
      const before = { above: await places(page, true), all: await places(page) }
      expect(Object.keys(before.above).length).toBeGreaterThan(100)

      release()
      if (brings === 'nothing of the bird') {
        // What the part said was so. Nothing changes; the file is given the time a late answer takes to be drawn.
        await page.waitForResponse(FILE)
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
        expect(await order(page)).toEqual(['H2', 'none', 'submit', 'submit-note'])
        expect(await places(page), 'the whole sheet, the part too').toEqual(before.all)
      } else {
        // The sentence gives its place to the picture. The part is the last of this page, so what
        // the picture pushes down is the part's own link and nothing else.
        await expect(part(page).locator('.piece')).toHaveCount(1)
        expect(await order(page)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
        await expect(part(page).locator('.none')).toHaveCount(0)
        await reach(page)
        await expect(part(page).locator('figcaption .by')).toHaveText('By Jane Example')
        expect(await places(page, true)).toEqual(before.above)
      }
    })
}

// One request for the file serves a whole visit. A request that did not answer used to hold every
// card's page of the visit for the page's three seconds, because each page waited for the same request.
test('a players\' file that does not answer holds the first page of a visit and none after it', async ({ page, context, baseURL }) => {
  test.setTimeout(120_000)
  await returning(context, baseURL)
  let release: () => void
  const released = new Promise<void>(done => release = done)
  let asked = 0
  await page.route(FILE, async route => {
    asked++
    await released
    await route.fulfill({ json: { pictures: {} } })
  })
  // How long a card's page keeps what it holds back, by the page's own clock and by its own mark:
  // from the press on the card's tile to the change of the document at which the page, having been
  // marked as held back, is so no longer.
  //
  // Not to the first frame in which the page is there without the mark, which is what was read
  // here before. A page is in the document a moment before it is marked: the mark comes with the
  // page's first pass of change detection, which runs in a timer or in a frame callback. A frame
  // callback of the test's that was asked for before the one of that pass ran before it, and read
  // a page that was not marked yet as a page that was shown: 48 ms after the press, once in a
  // check of a pull request. Which of the two is asked for first follows from how long the press
  // is held: a pass is planned when the button goes down, and it marks the page if it has not run
  // by the time the button is let go (measured: always with a press that is not held, on a
  // machine that is not busy, and never with a press held for 60 ms). The pass runs in that same
  // frame, so nothing is drawn of a page that is not marked.
  const heldFor = async (card: Card) => {
    await searchBox(page).fill(card.name)
    await expect(birdTile(page, card.name)).toHaveCount(1)
    await page.evaluate(() => {
      const watch = window as unknown as { heldFor?: number }
      watch.heldFor = undefined
      document.addEventListener('click', () => {
        const pressed = performance.now()
        let marked = false
        const changes = new MutationObserver(() => {
          const scroller = document.querySelector('.card-page')
          if (scroller?.classList.contains('arriving')) marked = true
          else if (scroller && marked) {
            watch.heldFor = performance.now() - pressed
            changes.disconnect()
          }
        })
        changes.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
      }, { capture: true, once: true })
    })
    await birdTile(page, card.name).click()
    // The page shows what it holds, so whatever mark it had is gone, and the change that took it was seen.
    await shown(page, card)
    // A page that was never marked was held back for no time at all.
    return Math.round(await page.evaluate(() => (window as unknown as { heldFor?: number }).heldFor ?? 0))
  }
  const toTheList = async () => {
    await page.goBack()
    await expect(dialog(page)).toHaveCount(0)
  }

  await page.goto('')
  // The first page of the visit asks for the file and gives it the page's three seconds.
  const first = await heldFor(WIGEON)
  expect(first, 'the first page waits for the file as long as a page waits for anything').toBeGreaterThanOrEqual(WHOLE_WITHIN - 100)
  expect(await order(page)).toEqual(['H2', 'none', 'submit', 'submit-note'])
  await toTheList()

  // The request is still out. It has had its time: the pages after it are not held for it.
  const later: number[] = []
  for (const card of [BOOBY, REDSTART, KERERU]) {
    later.push(await heldFor(card))
    expect(asked, 'one request for the visit').toBe(1)
    // Each page shows what the site has without the file: Robbie's drawing, or the sentence that there is no picture.
    expect(await order(page), card.name).toEqual(['H2', card === REDSTART ? 'pictures' : 'none', 'submit', 'submit-note'])
    if (card !== KERERU) await toTheList()
  }
  for (const held of later)
    expect(held, `the pages after the first were held for ${later.join(', ')} ms`).toBeLessThan(WHOLE_WITHIN / 2)

  // The request went on, and brought nothing of the bird whose page is open: the page stays as it is.
  release()
  await page.waitForResponse(FILE)
  await expect(part(page).locator('.none')).toHaveText('No fan art for this bird yet.')
  expect(await order(page)).toEqual(['H2', 'none', 'submit', 'submit-note'])
  expect(asked, 'one request for the visit').toBe(1)
  test.info().annotations.push({ type: 'measured', description: `with the players' file not answering, the first page of the visit was held for ${first} ms `
    + `and the three after it for ${later.join(', ')} ms` })
})

// A page goes from card to card without being made again (a ruling's link, Back and Forward), and
// so does its "Fan art" part. The part used to keep the answer it was made with: after a file that
// could not be fetched, the next card asked again and got the file, and the part still showed nothing of it.
test('after a players\' file that could not be fetched, the cards an open page goes on to say what the file holds once it has come',
  async ({ page, context, baseURL, guard }) => {
    await returning(context, baseURL)
    guard.mayFail.push(FILE)
    let asked = 0
    await page.route(FILE, route => ++asked === 1
      ? route.fulfill({ status: 503, body: '' })
      : route.fulfill({ json: { pictures: { [KINGFISHER.id]: record(KINGFISHER) } } }))
    await page.route(PICTURE, route => route.fulfill({ contentType: 'image/webp', body: flatPicture(680, 1020, [91, 127, 154, 255]) }))

    await open(page, KINGFISHER)
    // What the site has without the file is shown: no picture of this bird, which the part says.
    // (The bird has a card in the Fan Art Pack, of which the part says nothing.)
    expect(await order(page)).toEqual(['H2', 'none', 'submit', 'submit-note'])
    expect(asked).toBe(1)
    // A mark on the part, to see that the cards that follow are shown by the same one.
    await part(page).evaluate(el => el.setAttribute('data-made-for', 'the first card'))

    const link = dialog(page).locator(`[applink="/card/${MOORHEN.id}"]`)
    expect(await link.count(), 'a ruling of the card links to the other card').toBeGreaterThan(0)
    await link.first().click()
    await shown(page, MOORHEN)
    await expect(part(page)).toHaveAttribute('data-made-for', 'the first card')
    expect(asked, 'the next card asks for the file again').toBe(2)
    await expect(part(page).locator('.none')).toHaveText('No fan art for this bird yet.')
    expect(await order(page)).toEqual(['H2', 'none', 'submit', 'submit-note'])

    // Back, on the card the file could not be fetched for: it has its player's picture now.
    await page.goBack()
    await shown(page, KINGFISHER)
    await expect(part(page)).toHaveAttribute('data-made-for', 'the first card')
    expect(await order(page)).toEqual(['H2', 'pictures', 'submit', 'submit-note'])
    await reach(page)
    await expect(part(page).locator('figcaption .by')).toHaveText('By Jane Example')
    expect((await drawn(page)).pictures.map(picture => [picture.src, picture.file])).toEqual([['assets/cards/birds-community/27.webp', '680x1020']])
    expect(asked, 'the file that came is not asked for again').toBe(2)
  })

test('a picture that does not arrive leaves its place and its credit, and no broken picture', async ({ page, context, baseURL, guard }) => {
  // A bird whose one picture is Robbie's drawing: the place that is left is the part's only one.
  const card = PICK.drawn
  test.skip(!card, noneOf('drawn'))
  await returning(context, baseURL)
  const drawing = new RegExp(`/assets/cards/birds-robbie/${card.id}\\.webp$`)
  guard.mayFail.push(drawing)
  await page.route(drawing, route => route.fulfill({ status: 404, body: '' }))
  await open(page, card)
  await part(page).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(part(page).locator('.piece img')).toHaveCount(0)
  const frame = await part(page).locator('.frame').boundingBox()
  expect(frame.height / frame.width).toBeCloseTo(1028 / 671, 1)
  await expect(part(page).locator('figcaption')).toHaveText(ROBBIE_CREDIT)
  await expect(submit(page)).toHaveText('Submit your art')
})

// ---- the pictures are left to the browser ----

// The pictures are `loading="lazy"`, so when one is asked for is the browser's own matter: Chromium
// asks for a picture that is within a screen or two of what is shown, which on this page is before
// any scrolling (the place begins some 800px below a phone's first screen). So this does not hold
// that the picture is asked for late. It holds what the site says: the picture is lazy, its place
// has the file's size from the start, the page is shown without it, and it is asked for once.
// On a card's own address that one request is the served page's: that page has the drawing as a
// plain picture and asks for it while it is read, and the part draws what the browser then holds
// (the last test of this file holds that page). The test that holds the pictures back, above,
// opens a card from the list, where the part asks for its pictures itself, once each.
test('a picture of the part is left to the browser, with its size written on it, and is asked for once', async ({ page, context, baseURL, guard, isMobile }) => {
  // A bird whose one picture is Robbie's drawing.
  const card = PICK.drawn
  test.skip(!card, noneOf('drawn'))
  await returning(context, baseURL)
  await open(page, card)
  const drawing = () => guard.requests.filter(url => url.endsWith(`/assets/cards/birds-robbie/${card.id}.webp`)).length
  const picture = part(page).locator('.piece img')
  await expect(picture).toHaveAttribute('loading', 'lazy')
  await expect(picture).toHaveAttribute('width', '671')
  await expect(picture).toHaveAttribute('height', '1028')
  // How far below the screen the picture's place begins, with the page at its top.
  const below = (await part(page).locator('.frame').boundingBox()).y - (isMobile ? 844 : 800)
  test.info().annotations.push({ type: 'measured', description: `the picture's place begins ${Math.round(below)}px below the first screen, `
    + `and with the page at its top the drawing had been asked for ${drawing()} times` })
  await reach(page)
  // Scrolled away and back, it is not asked for again.
  await page.locator('.card-page').evaluate(el => el.scrollTo({ top: 0, behavior: 'instant' }))
  await reach(page)
  expect(drawing(), 'requests for the drawing').toBe(1)
})

// ---- the page as it is written at build time ----

// The page a card's address is served with is what a reader without scripts gets, and a crawler. Its
// part follows the same rule as the app's: a credit stands under its picture, and a bird without a
// picture gets the sentence. The picture is a plain one, so this browser, which runs no script,
// draws it, and so does a browser that runs the app, until the app starts (the test after these).
// The page is written when the site is built, from the players' file the build has, so no test
// can hand it another: each of these is tried on a bird of the build, found by its kind.
/** A browser that runs no script and asks no other host for anything, and the summary of the page it is shown. */
async function withoutScripts(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
  await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
  const plain = await context.newPage()
  return { context, plain, summary: plain.locator('.card-summary') }
}
const AFTER_THE_PICTURES = `Submit your art (opens GitHub in a new tab) ${NOTE} Search all Wingspan cards`

for (const kind of ['drawn', 'sent', 'turned', 'inPack', 'nothing', 'apostrophe', 'otherLetter', 'hummingbird'] as Kind[]) {
  const card = PICK[kind]
  test(`a browser that runs no script is shown the part by the address of a ${KINDS[kind].is}: `
    + 'each credit under its picture, or the sentence, and the same link', async ({ browser, baseURL, page }) => {
    test.skip(!card, noneOf(kind))
    const { context, plain, summary } = await withoutScripts(browser, baseURL)
    await returning(page.context(), baseURL)

    // The pictures the build has of the bird, in the part's order, and how the credit of each begins.
    // A player's name is kept as it was typed. A picture's own text has it so, letter for letter;
    // the words of the page are read here with each run of white space as one space, as a browser
    // draws them, so that is how the name is looked for among them.
    const stored = FROM_PLAYERS[card.id] && String(FROM_PLAYERS[card.id].name)
    const sender = stored?.replace(/\s+/g, ' ').trim()
    const piece = (pack: string, by: string, credit: string) =>
      ({ src: `assets/cards/birds-${pack}/${card.id}.webp`, alt: `${card.name}, fan art by ${by}`, credit })
    const has = [
      ...(ROBBIE[card.id] ? [piece('robbie', 'Robbie', ROBBIE_CREDIT)] : []),
      ...(stored ? [piece('community', stored, `By ${sender} · `)] : []),
    ]

    expect((await plain.goto(`card/${card.id}`)).status()).toBe(200)
    await expect(summary.getByRole('heading', { level: 2 })).toHaveText('Fan art')
    const text = (await summary.innerText()).replace(/\s+/g, ' ')
    if (!has.length) expect(text).toContain(`Fan art No fan art for this bird yet. ${AFTER_THE_PICTURES}`)
    else if (!sender) expect(text).toContain(`Fan art ${ROBBIE_CREDIT} ${AFTER_THE_PICTURES}`)
    else {
      expect(text).toContain(`Fan art ${ROBBIE[card.id] ? `${ROBBIE_CREDIT} ` : ''}By ${sender} · `)
      expect(text).toContain(` · adapted to fit the card ${AFTER_THE_PICTURES}`)
      expect(text).not.toContain('No fan art')
    }
    // A card in the Fan Art Pack, of which the site has no picture: nothing of the pack.
    expect(text, card.name).not.toContain('Fan Art Pack')
    expect(text, card.name).not.toContain('Illustrated by')
    // The link is the one the app's page has for the card.
    const link = summary.getByRole('link', { name: 'Submit your art' })
    await expect(link).toHaveCount(1)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await open(page, card)
    expect(await link.getAttribute('href'), card.name).toBe((await formLink(page)).href)
    // A credit has its picture over it, drawn, and a page without a credit has no picture.
    const pictures = await summary.locator('img').evaluateAll((all: HTMLImageElement[]) => all.map(one => ({
      src: one.getAttribute('src'), drawn: one.complete && one.naturalWidth > 0, alt: one.alt,
      endsAt: one.getBoundingClientRect().bottom, wide: one.getBoundingClientRect().width,
      // Where the words of the credit begin: what the picture's own list item holds after the picture.
      creditAt: (() => {
        const item = one.closest('li')
        const words = document.createRange()
        words.setStartAfter(one)
        words.setEndAfter(item.lastChild)
        return Math.min(...Array.from(words.getClientRects()).filter(rect => rect.width > 0).map(rect => rect.top))
      })(),
      credit: one.closest('li').textContent.replace(/\s+/g, ' ').trim(),
    })))
    expect(pictures.map(one => one.src), card.name).toEqual(has.map(one => one.src))
    for (const [i, one] of pictures.entries()) {
      expect(one.drawn, `${one.src} is drawn`).toBe(true)
      expect(one.alt).toBe(has[i].alt)
      expect(one.wide).toBeGreaterThan(100)
      // Robbie's credit is all of its line; a player's begins with the name and ends with what was done to the picture.
      if (has[i].credit === ROBBIE_CREDIT) expect(one.credit).toBe(ROBBIE_CREDIT)
      else expect(one.credit.startsWith(has[i].credit) && one.credit.endsWith(' · adapted to fit the card'), one.credit).toBe(true)
      expect(one.creditAt, 'the credit begins under its picture').toBeGreaterThanOrEqual(one.endsAt - 0.5)
      expect(one.creditAt - one.endsAt, 'and right under it').toBeLessThan(12)
    }

    // The beak of the pack's card is told with the card's facts, before the part, in the app's words.
    if (kind === 'turned') {
      const row = ROWS.find(one => one.id === card.id)
      const way = (code: unknown) => sides(code) === 'L' ? 'left' : 'right'
      const beak = `Beak direction: Fan Art card ${way(row['Fan art beak direction'])}, regular card ${way(row['Beak direction'])}. `
        + 'The beak filter uses the regular card.'
      expect(text.split(beak), 'said once').toHaveLength(2)
      expect(text.indexOf(beak)).toBeLessThan(text.indexOf('Fan art No fan art'))
    }
    await context.close()
  })
}

test('a browser that runs no script is shown no such part by a bonus card\'s address', async ({ browser, baseURL }) => {
  const { context, plain, summary } = await withoutScripts(browser, baseURL)
  expect((await plain.goto(`card/${ANATOMIST.id}`)).status()).toBe(200)
  await expect(summary).not.toContainText('Fan art')
  await context.close()
})

// The same page in a browser that runs the app is what a visitor is shown until the app has started.
// The app's scripts are held back here so that the moment lasts, and at first the stylesheet with
// them, because the page is drawn before that has come. The drawing is there, asked for by the page
// itself, in the row of its credit and no wider than it is drawn anywhere, so the page is not wider
// than the window; with the stylesheet it stands over its credit. Then the app starts, takes the
// page away and draws its own part, with the drawing the browser holds: it is not asked for again,
// in a browser that keeps no file from one request to the next either (the test browser is one).
test('until the app starts, a bird\'s address shows the drawing with its credit, no wider than it is drawn', async ({ page, context, baseURL, guard }) => {
  // A bird whose one picture is Robbie's drawing.
  const card = PICK.drawn
  test.skip(!card, noneOf('drawn'))
  await returning(context, baseURL)
  let start: () => void
  const started = new Promise<void>(done => start = done)
  await page.route(/\.js$/, async route => { await started; await route.continue() })
  let style: () => void
  const styled = new Promise<void>(done => style = done)
  await page.route(/\/styles[^/]*\.css$/, async route => { await styled; await route.continue() })
  const drawing = () => guard.requests.filter(url => url.endsWith(`/assets/cards/birds-robbie/${card.id}.webp`)).length

  // An address whose scripts are held has not loaded, so the test goes on once the page is there.
  await page.goto(`card/${card.id}`, { waitUntil: 'commit' })
  const summary = page.locator('app-root .card-summary')
  const seen = () => summary.evaluate(el => {
    const picture = el.querySelector('img')
    const item = picture.closest('li')
    const words = document.createRange()
    words.setStartAfter(picture)
    words.setEndAfter(item.lastChild)
    const at = picture.getBoundingClientRect()
    return {
      pictures: el.querySelectorAll('img').length,
      drawn: picture.complete && picture.naturalWidth > 0,
      block: getComputedStyle(picture).display === 'block',
      wide: at.width, tall: Math.round(at.height), endsAt: at.bottom,
      creditAt: Math.min(...Array.from(words.getClientRects()).filter(rect => rect.width > 0).map(rect => rect.top)),
      credit: item.textContent.replace(/\s+/g, ' ').trim(),
      sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })
  await expect(summary.locator('img')).toHaveCount(1)
  await expect.poll(async () => (await seen()).drawn, { message: 'the drawing has arrived, with no script run' }).toBe(true)

  // Before the stylesheet: the picture at the size that is written on it, with its credit in its row.
  const bare = await seen()
  expect(bare.block, 'the stylesheet is still held back').toBe(false)
  expect([bare.wide, bare.tall]).toEqual([220, 337])
  expect(bare.credit).toBe(ROBBIE_CREDIT)
  expect(bare.sideways, 'the page is no wider than the window').toBe(0)

  // With the stylesheet: the picture over its credit, as a reader without scripts has it.
  style()
  await expect.poll(async () => (await seen()).block, { message: 'the stylesheet has come' }).toBe(true)
  const dressed = await seen()
  expect([dressed.wide, dressed.tall]).toEqual([220, 337])
  expect(dressed.creditAt, 'the credit begins under its picture').toBeGreaterThanOrEqual(dressed.endsAt - 0.5)
  expect(dressed.creditAt - dressed.endsAt, 'and right under it').toBeLessThan(12)
  expect(dressed.sideways).toBe(0)
  expect((await summary.innerText()).replace(/\s+/g, ' ')).toContain(`Fan art ${ROBBIE_CREDIT} Submit your art (opens GitHub in a new tab) ${NOTE}`)
  expect(drawing(), 'requests for the drawing, by the page the address is served with').toBe(1)

  // The app starts: the served page is gone, and the part has the drawing over the same credit.
  start()
  await shown(page, card)
  await expect(page.locator('.card-summary')).toHaveCount(0)
  await reach(page)
  await expect(part(page).locator('figcaption')).toHaveText(ROBBIE_CREDIT)
  await expect.poll(() => part(page).locator('.piece img').evaluate((one: HTMLImageElement) => one.complete && one.naturalWidth), {
    message: 'the part\'s drawing is drawn' }).toBe(671)
  expect(drawing(), 'requests for the drawing, the served page\'s and the part\'s together').toBe(1)
})
