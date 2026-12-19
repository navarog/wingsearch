import { type SpawnSyncReturns, execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Browser, BrowserContext, Page, chromium } from '@playwright/test'
import { PNG } from 'pngjs'
import { ZONE, answerOf, guess, openDaily, rows } from './daily'
import { test, expect, expectPath, birdTile, searchBox, PARTS_OF_A_PAGE } from './fixtures'
import { fromOwnServer } from './own-server'
import { goOnTo, resizeTo } from './open-page'
import { type PaintedText, paintedTexts } from './contrast'
import { type Shift, watchThePage } from './page-watch'
import { layoutFaults } from './part-layout'

// "The bird" at the end of a card's page: what Wikipedia, Wikidata and old books say about the bird
// itself, in ten parts, each statement with the place it rests on behind a small "i". Some birds
// have it: the list the site ships (src/assets/data/bird-side/index.json) says which. A part is a
// page that was made, read and passed where its sources are, and comes into the repository with
// its record (scripts/bird-side/take-in.py); test/bird-side.test.mjs holds the files to that
// record. These tests hold what a browser draws of it on the site:
//
// - the part on the site is the page that was passed, element for element: at the same place of the
//   part, of the same size, in the same style. The passed pages are put together again from the
//   repository's pieces for that (scripts/bird-side/check.py --pages), each by its SHA-256;
// - the site's frame around it: nothing reaches past the sheet and no text is cut, the boxes work
//   from the keyboard and under a finger, a picture and the lands of the map are asked for when
//   they come near, nothing moves when they arrive, and no other host is asked for anything.
//
// The birds are taken from the list the site ships, so a bird that is added is tested without a
// line here. What is held on every bird is held in a test a bird, so that no test grows with the
// list: the page whole against its record, every picture, every box, the fonts and the way out.
// The maps are held in a test for every five birds (for every four at the phone's size), and the
// late credit of a plate in a test a bird that has a plate. Three birds that differ stand for the
// others where a test is long: a long page of a bird of North America (Trumpeter Swan), a bird of
// another continent that has a historical plate (Red Junglefowl) and a short page (Sri Lanka Frogmouth).

const ROOT = join(__dirname, '..')
const repo = (file: string) => readFileSync(join(ROOT, file), 'utf8')
const table = (file: string) => {
  const [head, ...lines] = repo(file).split('\n').filter(Boolean)
  const columns = head.split('\t')
  return lines.map(line => Object.fromEntries(line.split('\t').map((cell, k) => [columns[k], cell])))
}
// A bird of the part is a bird card or a hummingbird card: the two kinds are two files of the card data.
const CARDS: { id: number, 'Common name': string, 'Scientific name': string, hummingbird: boolean }[] = ['master.json', 'hummingbirds.json']
  .flatMap(file => JSON.parse(repo(`src/assets/data/${file}`)).map((card: object) => ({ ...card, hummingbird: file === 'hummingbirds.json' })))
const BIRDS = Object.entries(JSON.parse(repo('src/assets/data/bird-side/index.json')).birds as Record<string, string>).map(([bird, slug]) => {
  const card = CARDS.find(c => c['Scientific name'] === bird)
  return { bird, slug, id: card.id, name: card['Common name'], hummingbird: card.hummingbird }
})
// The birds whose page draws a map: those that have a list for the map in the record. A page without a map shows a
// note in the map's place, in its Range (see the tests of the maps); no page was such a page on 12 Dec 2026.
const WITH_A_MAP = BIRDS.filter(({ bird }) => existsSync(join(ROOT, 'scripts/bird-side/record/map', `${bird}.json`)))
const the = (slug: string) => BIRDS.find(bird => bird.slug === slug)
/** The birds that have a map of their recorded sightings, as the repository lists them: scientific name to file. */
const SEEN: Record<string, string> = JSON.parse(repo('src/assets/data/bird-sightings/index.json')).birds
const THREE = [the('trumpeter-swan'), the('red-junglefowl'), the('sri-lanka-frogmouth')]
const PLATES: Record<string, unknown> = JSON.parse(repo('src/assets/data/plates.json')).plates
// Every bird that has the part and a historical plate, read from the two files the build ships: a plate that is
// added to the pack, or held back, changes this list and no line of this file.
const WITH_PLATE = BIRDS.filter(bird => bird.id in PLATES)
// The room a page that goes on under its plate holds for the plate's credit below 860px, as the page's stylesheet
// writes it: the room of the column a plate has on a bird's page from 860px.
const ROOM_UNDER_A_PLATE = Number(repo('src/app/bird-card/bird-card-detail/bird-card-detail.component.scss')
  .match(/\.with-plate \.bird-box:has\(> \.bird-side\) > \.hero \{\s*--caption-room: (\d+)px;/)[1])
// The narrowest a plate's credit is on a page: on a screen 320px wide, the narrowest the page is laid out for.
const NARROWEST_CREDIT = 288
const OTHER_LANGUAGES = readdirSync(join(ROOT, 'src/assets/data/i18n')).map(file => file.replace(/\.json$/, ''))
/**
 * The marks of a text that is a line of the record without being a statement: a passage and where it stands,
 * a figure behind a number, a picture's lines, what the map says of a place (`TEXT_MARKS` of the build's tests).
 */
const TEXT_MARKS = ['data-passage', 'data-source', 'data-credit', 'data-whose', 'data-conv', 'data-numlabel', 'data-area', 'data-frame',
  'data-mapnote', 'data-looked', 'data-wd', 'data-wikidata', 'data-licence']
/**
 * The fewest statements, other marked texts and boxes that a page has, the pages named in `THIN` left out: a page
 * with fewer is looked at when it comes. (The fewest are the Paradise Tanager's 26 statements and 26 boxes and
 * Moltoni's Warbler's 48 texts.)
 */
const FEWEST = { statements: 26, texts: 48, boxes: 26 }
/**
 * The pages that are thinner than every other, by name, each with why. Such a page is held to the fewest that
 * any of them has (the Peruvian Sierra-Finch's 6 statements and 7 boxes, the Grey-Headed Mannikin's 17 texts), and
 * to being under one of the numbers of `FEWEST`: a page that has grown past all three fails until its name is gone.
 */
const THIN: Record<string, string> = {
  'peruvian-sierra-finch': 'six of its ten parts are not written',
  'grey-headed-mannikin': 'five of its ten parts are not written, and it has no map',
  'verditer-flycatcher': 'two of its ten parts are not written, and two more are told with another part',
}
const FEWEST_OF_THE_THIN = { statements: 6, texts: 17, boxes: 7 }
/** The parts of a page, in their order, as every page marks them. */
const PARTS = ['lead', 'size', 'habitat', 'food', 'nesting', 'behaviour', 'range', 'conservation', 'fun', 'names']

const side = (page: Page) => page.locator('app-bird-side')
const twoFrames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

async function open(page: Page, id: number) {
  await page.goto(`card/${id}`)
  await expect(side(page).locator('#sources')).toBeAttached()
  // A page holds back what its sheet holds until its symbols and its fonts are here.
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  await rangeFirst(page)
}

/**
 * The part as it was passed: its range map shown. A bird that has a map of recorded sightings too shows the
 * two in one frame and opens with the sightings (e2e/map-two-views.spec.ts holds the frame). The tests of this
 * file are about the range map, so they go to it first, by the frame's own chip, whichever bird it is. A bird
 * without sightings has no frame, and nothing is pressed. The chip is pressed where it stands, without bringing
 * it into the window: a test that opens a page has it at its top, where nothing of the part has come near.
 */
async function rangeFirst(page: Page) {
  const toRange = side(page).locator('.map-frame .mf-chip').nth(1)
  if (!await toRange.count() || await toRange.getAttribute('aria-pressed') === 'true') return
  await toRange.dispatchEvent('click')
  await expect(toRange).toHaveAttribute('aria-pressed', 'true')
  // The view slides the last of its way: the map is measured where it stays.
  await expect(side(page).locator('.map-frame .from-left, .map-frame .from-right')).toHaveCount(0)
}

/** The page of a card opened over the list that is there, as a press on the card's tile opens it. */
async function openFromList(page: Page, path: string) {
  await expect(page.locator('.card-page')).toHaveCount(0)
  await page.evaluate(path => {
    history.pushState(null, '', path)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, path)
  await expect(side(page).locator('#sources')).toBeAttached()
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  await rangeFirst(page)
}

/** Every picture of the part and the lands of its map, where it draws one, without scrolling to them: as for paper. */
async function allArrives(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await page.waitForFunction(() => {
    const part = document.querySelector('app-bird-side')
    return Array.from(part.querySelectorAll<HTMLImageElement>('img[data-figure]')).every(picture => picture.complete && picture.naturalWidth > 0)
      && (!part.querySelector('svg.rangemap') || part.querySelectorAll('svg.rangemap g.rm-b path').length > 0)
  })
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
}

/** A visitor who has answered the cookie question with No, with the historical plates chosen or not. */
async function visitor(context: BrowserContext, baseURL: string, plates = false, language = '') {
  const { hostname } = new URL(baseURL)
  await context.clearCookies()
  await context.addCookies([['consent', 'denied'], ...(plates ? [['assetPack', 'plates']] : []), ...(language ? [['language', language]] : [])]
    .map(([name, value]) => ({ name, value, domain: hostname, path: '/wingsearch' })))
}

/** A context of a browser this file started itself asks no other host for anything either. */
async function alone(context: BrowserContext, baseURL: string) {
  const origin = new URL(baseURL).origin
  await context.route(url => /^(https?|wss?):/.test(url.href) && !url.href.startsWith(origin), route => route.abort('blockedbyclient'))
}

// ---- the pages as they were passed ----

/**
 * The pages of these birds as they were handed over, put together from the repository's pieces, into a folder.
 * Only the pages that are asked for: a page is some 0.9 MB, because each holds the lands of its map, and all of
 * them in a folder of every worker's would be as many megabytes as there are birds.
 */
const writePassed = (folder: string, slugs: string[]) => execFileSync(
  process.env.PYTHON || 'python3', ['-I', '-B', 'scripts/bird-side/check.py', '--pages', folder, ...slugs], { cwd: ROOT, stdio: 'pipe' })

let passedPages: string | null = null
/** The address of a bird's page as it was handed over. A worker keeps the pages its tests have asked for. */
function passed(slug: string) {
  passedPages ??= mkdtempSync(join(tmpdir(), 'bird-side-passed-'))
  const file = join(passedPages, `${slug}.html`)
  if (!existsSync(file)) writePassed(passedPages, [slug])
  return `file://${file}`
}
// The folder goes when the worker does. Not in an `afterAll`: a hook for all tests of a file makes the runner
// hand the file's tests to its workers, and to the workflow's shards, in a few large pieces and not one by one,
// and the tests of the birds would then run one after the other in a few workers.
process.on('exit', () => {
  if (passedPages) rmSync(passedPages, { recursive: true, force: true })
})

/**
 * How wide the window of a passed page has to be for its part to be as wide as the site's is in a
 * window `width` wide. A passed page stands in a sheet of its own, which takes 88px of the window
 * and none of a phone's; the site's sheet takes 116px between a phone and a wide screen. So the
 * part's rules for a width of the window are moved by the 28px between the two (`SHEET_TAKES_MORE`
 * in scripts/bird-side/pieces.py); just above a phone's width the site's part is as wide as a passed
 * page's on a phone 84px narrower. `text` is the reader's text size, which moves the rules with it.
 */
const passedWidth = (width: number, text = 16) => width <= 760 ? width : width <= 47.5 * text + 28 ? width - 84 : width - 28

/** What decides how an element looks, as the browser has worked it out. */
const STYLE = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'wordSpacing', 'color', 'backgroundColor',
  'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
  'borderTopWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderRightWidth', 'borderTopColor', 'borderTopStyle', 'borderRadius',
  'display', 'position', 'opacity', 'textTransform', 'textDecorationLine', 'textAlign', 'textIndent', 'whiteSpace', 'overflowWrap',
  'wordBreak', 'hyphens', 'verticalAlign', 'fontVariant', 'fontStretch', 'listStyleType', 'boxSizing', 'cursor', 'outlineStyle',
  'fill', 'stroke', 'strokeWidth', 'boxShadow', 'overflowX', 'overflowY', 'gridTemplateColumns', 'columnGap', 'rowGap', 'flexDirection']

type Drawn = { what: string, box: number[], style: string[], text: string }

/**
 * Every element under `root`, in the document's order: where it lies from the root's corner, how large
 * it is, and its style. The lands of a map are left out here (some hundreds of paths; the map has
 * tests of its own). `fonts`: with the names of the faces, which are other names on a passed page.
 */
const drawn = (page: Page, root: string, fonts = true, placed = true): Promise<Drawn[]> => page.evaluate(({ root, props, fonts, placed }) => {
  const top = document.querySelector(root)
  const corner = top.getBoundingClientRect()
  const round = (n: number) => Math.round(n * 100) / 100
  return [top, ...Array.from(top.querySelectorAll('*'))].filter(el => !el.closest('g.rm-b') || el.matches('g.rm-b')).map(el => {
    const box = el.getBoundingClientRect()
    const style = getComputedStyle(el) as unknown as Record<string, string>
    const classes = el.getAttribute('class')
    return {
      what: el.localName + (classes ? '.' + classes.trim().split(/\s+/).join('.') : '') + (el.id ? '#' + el.id : ''),
      // An element that takes no room has no place of its own to compare.
      box: box.width || box.height ? [box.x - corner.x, box.y - corner.y, box.width, box.height].map(round) : [0, 0, 0, 0],
      // The faces have other names on the site than on a passed page, which brings its own files.
      // (`placed`: a box is set in the middle of its window by margins the browser works out from the window's width.)
      style: props.filter(prop => (fonts || prop !== 'fontFamily') && (placed || el !== top || !/^margin/.test(prop)))
        .map(prop => `${prop}: ${style[prop]}`),
      text: el.children.length ? '' : el.textContent.slice(0, 40),
    }
  })
}, { root, props: STYLE, fonts, placed })

/** Where what the site draws is not what the passed page draws (or, of one page at two moments, what it drew `before`). */
function differences(site: Drawn[], page: Drawn[], than = 'on the passed page') {
  const out: string[] = []
  if (site.length !== page.length) out.push(`${site.length} elements on the site and ${page.length} ${than}`)
  for (let k = 0; k < Math.min(site.length, page.length) && out.length < 12; k++) {
    const [here, there] = [site[k], page[k]]
    if (here.what !== there.what) {
      out.push(`element ${k} is ${here.what} on the site and ${there.what} ${than}`)
      break
    }
    const name = `${here.what} “${here.text}”`
    if (here.text !== there.text) out.push(`${name} reads “${there.text}” ${than}`)
    if (here.box.some((n, i) => Math.abs(n - there.box[i]) > 0.5)) out.push(`${name} lies at ${here.box} and ${than} at ${there.box}`)
    const styled = here.style.filter((value, i) => value !== there.style[i])
    const other = there.style.filter((value, i) => value !== here.style[i])
    if (styled.length) out.push(`${name} has ${styled.join('; ')} and ${than} ${other.join('; ')}`)
  }
  return out
}

// ---- every bird ----

// What is held on every bird is held in a test a bird, so that a bird that gets the part adds a test and no test
// gets longer. The birds are read from the list the site ships when the tests are listed.
/** The tab's title at the list, which a page that closes puts back. */
const HOME = repo('src/index.html').match(/<title>([^<]*)<\/title>/)[1]

/**
 * The pictures of the part that did not arrive, once each of them has arrived or failed and the lands of the map
 * are there (of a part that draws a map). All of them are asked for, without scrolling to them: as for paper.
 */
async function picturesLost(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await page.waitForFunction(() => {
    const part = document.querySelector('app-bird-side')
    return Array.from(part.querySelectorAll('img')).every(picture => picture.complete)
      && (!part.querySelector('svg.rangemap') || part.querySelectorAll('svg.rangemap g.rm-b path').length > 0)
  })
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
  return side(page).evaluate(part => Array.from(part.querySelectorAll('img')).filter(picture => !picture.naturalWidth)
    .map(picture => picture.getAttribute('data-figure') ?? picture.getAttribute('src') ?? 'a picture without an address'))
}

/**
 * The boxes that are known to scroll sideways on a phone 390px wide, as their pages were passed: the box behind
 * the wingspan, which holds the address Wikidata names as its source (https://app.bto.org/birdfacts/results/…),
 * a word with no place to break that is wider than the box's line. On other pages it runs through the box's
 * padding to the box's edge; on these it is 2 or 3px wider than the box, which then scrolls sideways.
 * The Eurasian Wryneck's box and the Willow Tit's also hold the address of an archived copy of that page, a
 * longer word than any box is wide: they scroll sideways by 316 and 327px on the phone, and by 124 and 135px in
 * a window 1280px wide, where they are the boxes that do (`KNOWN_TO_SCROLL_IN_A_WIDE_WINDOW`).
 * The Crested Tit's box holds such an address too, and scrolls by 323px on the phone and by 131px in a wide
 * window; the Marsh Warbler's, the Lesser Whitethroat's and the White-Throated Dipper's are of the first kind
 * (2px each).
 * One box is behind another statement: the Pheasant Coucal's behind a habitat of Wikidata's, whose source is an
 * address of the IUCN Red List with a comma after it; it scrolls sideways by 47px on the phone.
 * The Twite's and the Parrot Crossbill's box behind the wingspan is of the first kind (3 and 2px). The Baird's
 * Sparrow's and the Neotropic Cormorant's box behind the conservation status is of the Pheasant Coucal's: an
 * address of the IUCN Red List, 49 and 51px wider than the box.
 * A third kind is the box of a passage of a book that runs over two pages of its scan: the line under the passage
 * that leads to the two pages is one run of text that does not break, and is 85px wider than the box on the
 * phone. One box of the Emu's page, two of the Twite's, one of the Green Pheasant's, one of the Common
 * Little Bittern's, one of the European Goldfinch's and two of the Goldcrest's are such. In a window 1280px wide
 * none of these scrolls.
 * The pages' own browser tests look at the width of a page and not of a box. Pinned and not mended here: a page
 * is changed where it is made. A pin whose box no longer scrolls fails, so it goes with the correction.
 */
const KNOWN_TO_SCROLL: Record<string, string[]> = {
  'red-crossbill': ['p-red-crossbill-span'],
  'bearded-reedling': ['p-bearded-reedling-span'],
  'eurasian-treecreeper': ['p-eurasian-treecreeper-span'],
  'dartford-warbler': ['p-dartford-warbler-span'],
  'garden-warbler': ['p-garden-warbler-span'],
  'eurasian-wryneck': ['p-eurasian-wryneck-span'],
  'willow-tit': ['p-willow-tit-span'],
  'pheasant-coucal': ['p-pheasant-coucal-hab4'],
  'twite': ['p-twite-span-wd', 'p-twite-nest1b', 'p-twite-ff2'],
  'parrot-crossbill': ['p-parrot-crossbill-span-wd'],
  'bairds-sparrow': ['p-bairds-sparrow-status'],
  'neotropic-cormorant': ['p-neotropic-cormorant-status'],
  'emu': ['p-emu-beh1b'],
  'green-pheasant': ['p-green-pheasant-beh1'],
  'crested-tit': ['p-crested-tit-span'],
  'marsh-warbler': ['p-marsh-warbler-span'],
  'lesser-whitethroat': ['p-lesser-whitethroat-span'],
  'common-little-bittern': ['p-common-little-bittern-ff2'],
  'european-goldfinch': ['p-european-goldfinch-hab1b'],
  'white-throated-dipper': ['p-white-throated-dipper-span'],
  'goldcrest': ['p-goldcrest-ff1', 'p-goldcrest-ff1b'],
}
const KNOWN_TO_SCROLL_IN_A_WIDE_WINDOW: Record<string, string[]> = {
  'eurasian-wryneck': ['p-eurasian-wryneck-span'],
  'willow-tit': ['p-willow-tit-span'],
  'crested-tit': ['p-crested-tit-span'],
}

/**
 * Every button of the part that opens a box, pressed as a click or a key presses it: what is wrong. One box
 * opens, and it is the button's own: a box is named as its button is (a small "i" after its statement, the
 * map's button by its words), which is what tells an "i" that was pointed at another's box. The box is whole
 * inside the window and holds words, and its "Close" closes it. And each such button is what lies at its own
 * middle, so that a press there is its own. The boxes that scroll sideways are named apart, by their ids.
 */
const boxFaults = (page: Page) => side(page).evaluate(part => {
  const wrong: string[] = []
  const sideways: string[] = []
  const open = () => Array.from(part.querySelectorAll<HTMLElement>(':popover-open'))
  const shut = (box: HTMLElement) => (box as HTMLElement & { hidePopover(): void }).hidePopover()
  const openers = Array.from(part.querySelectorAll<HTMLElement>('[popovertarget]:not([popovertargetaction="hide"])'))
  for (const button of openers) {
    const called = button.getAttribute('aria-label') ?? button.textContent.replace(/\s+/g, ' ').trim()
    const name = `“${called}”`
    button.scrollIntoView({ block: 'center', behavior: 'instant' })
    const at = button.getBoundingClientRect()
    const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
    if (button !== hit && !button.contains(hit)) wrong.push(`something else lies over the middle of ${name}`)
    button.click()
    const boxes = open()
    if (boxes.length !== 1) {
      wrong.push(`${name} opens ${boxes.length ? `the boxes ${boxes.map(box => box.id).join(', ')}` : 'no box'}`)
      boxes.forEach(shut)
      continue
    }
    if (boxes[0].getAttribute('aria-label') !== called) wrong.push(`${name} opens the box ${boxes[0].id}, which is named “${boxes[0].getAttribute('aria-label')}”`)
    const box = boxes[0].getBoundingClientRect()
    if (box.width < 100 || box.height < 40) wrong.push(`the box of ${name} is ${box.width} by ${box.height}px`)
    if (box.left < 0 || box.top < 0 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) wrong.push(`the box of ${name} reaches past the window`)
    if (boxes[0].scrollWidth > boxes[0].clientWidth + 1) sideways.push(boxes[0].id)
    if (boxes[0].textContent.trim().length < 20) wrong.push(`the box of ${name} holds no words`)
    const close = boxes[0].querySelector<HTMLElement>('button.shut')
    if (close) close.click()
    else wrong.push(`the box of ${name} has no “Close”`)
    if (open().length) {
      if (close) wrong.push(`“Close” leaves the box of ${name} open`)
      open().forEach(shut)
    }
  }
  return { openers: openers.length, wrong, sideways }
})

/**
 * The ways out of a card's page: each bird's page is left by one of them, in turn. "Back" is the button of the
 * page's bar that leaves the card. On a phone the sheet is as wide as the screen, and there is nothing beside
 * it to click.
 */
const WAYS_OUT = ['Escape', 'Back', 'a click beside the sheet'] as const
type WayOut = typeof WAYS_OUT[number]
const waysOut = (isMobile: boolean) => WAYS_OUT.slice(0, isMobile ? 2 : 3)
/** Two birds that follow each other in the list take the same way out, one from each of the two roads to a page (`road`). */
const wayOut = (index: number, isMobile: boolean): WayOut => waysOut(isMobile)[(index >> 1) % waysOut(isMobile).length]
/**
 * The two roads to a card's page, taken in turn from bird to bird: the card's own address, as a link opens it,
 * and a press on the card's tile in the list that is there.
 */
const road = (index: number) => index % 2 ? 'the list' : 'the card’s address'

/**
 * Leaves the open page of a card, as a page without the part is left, and says what is not so: with a box open
 * Escape closes the box and the page stays; then, by this way out, the page is gone and the list is there, at
 * the list's address and under the list's title.
 */
async function leaves(page: Page, way: WayOut, path: string) {
  const wrong: string[] = []
  const here = () => new URL(page.url()).pathname
  const home = path.slice(0, path.indexOf('card/'))
  await side(page).locator('button.i').first().evaluate((button: HTMLElement) => button.click())
  if (await openBoxes(page).count() !== 1) wrong.push('the first “i” opened no box')
  await page.keyboard.press('Escape')
  await twoFrames(page)
  if (await openBoxes(page).count()) wrong.push('Escape left the box open')
  if (await page.locator('.card-page article.sheet').count() !== 1 || here() !== path) wrong.push(`Escape, with a box open, left the page: the address is ${here()}`)

  const bar = page.locator('.card-page app-card-page-bar')
  if (way === 'Escape') await page.keyboard.press('Escape')
  else if (way === 'a click beside the sheet') {
    const ground = await page.evaluate(() => {
      const beside = [[4, innerHeight / 2], [12, innerHeight / 2], [innerWidth - 4, innerHeight / 2]]
      return beside.find(([x, y]) => document.elementFromPoint(x, y)?.matches('.card-page')) ?? null
    })
    if (ground) await page.mouse.click(ground[0], ground[1])
    else wrong.push('the page has no ground beside the sheet')
  } else {
    const button = bar.getByRole('button', { name: way, exact: true })
    if (await button.count() === 1) await button.click()
    else wrong.push(`the bar has ${await button.count()} buttons “${way}”`)
  }
  const gone = await page.locator('.card-page').waitFor({ state: 'detached', timeout: 5_000 }).then(() => true, () => false)
  if (!gone) wrong.push(`${way}: the page is still there`)
  const atHome = await page.waitForFunction(([home, title]) => location.pathname === home && document.title === title, [home, HOME], { timeout: 5_000 })
    .then(() => true, () => false)
  if (!atHome) wrong.push(`${way}: the address is ${here()} and the title “${await page.title()}”`)
  if (!await page.locator('.card-grid .card-tile').count()) wrong.push(`${way}: the list is not there`)
  return wrong
}

// One page is opened for a bird at each size, and everything that is held on every bird but its map is looked at
// on it. (The map is held by the tests of the maps further down, a test for every five birds or four: the measure
// of a map's pixels takes a second or two a picture.) A bird's page is opened at its card's
// own address, as a link opens it, or over the list that is there, as a press on a tile opens it: the birds take
// the two roads in turn.
//
// No limit of its own: on 7 and 8 Dec 2026 a bird took 2 to 4.5 s at the desktop's size and 2 to 3.6 s at the phone's,
// on a busy machine at four workers, of which the page's load is a second or two.
for (const [index, { slug, id, name }] of BIRDS.entries()) {
  test(`every bird that has the part: the page draws it whole, as its record has it, and is left as any card’s page (${name})`, async ({
    page, context, baseURL, isMobile,
  }) => {
    await visitor(context, baseURL)
    expect(BIRDS.length, 'the birds that have the part').toBeGreaterThanOrEqual(20)
    const plain = (text: string) => text.replace(/\s+/g, ' ').trim()
    const path = new URL(`card/${id}`, baseURL).pathname
    if (road(index) === 'the list') {
      await page.goto('')
      await expect(page.locator('.card-grid .card-tile').first()).toBeVisible()
      await openFromList(page, path)
    } else await open(page, id)
    const where = `${name} (card/${id}), opened from ${road(index)}`
    // No picture is broken: each has arrived, and the lands of the map with them.
    expect(await picturesLost(page), `${where}: pictures that did not arrive`).toEqual([])
    const on = await side(page).evaluate((part, marks) => {
      const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
      const texts: string[] = []
      // The map carries the mark of its frame too, as the frame's name: the frame's words stand in the box about the map.
      for (const mark of marks)
        for (const el of Array.from(part.querySelectorAll(`[${mark}]:not(svg)`))) texts.push(`${mark}\t${el.getAttribute(mark)}\t${text(el)}`)
      for (const picture of Array.from(part.querySelectorAll('img[data-figure]')))
        texts.push(`alt\t${picture.getAttribute('data-figure')}\t${picture.getAttribute('alt')}`)
      // (The map of recorded sightings, where a bird has one, is no text of the part's record: its words are its own record's.)
      for (const title of Array.from(part.querySelectorAll('svg.rangemap:not(.seenmap) > title'))) texts.push(`map-words\t${title.id.slice(0, -2)}\t${text(title)}`)
      return {
        facts: Array.from(part.querySelectorAll('[data-fact]')).map(el => `${el.getAttribute('data-fact')}\t${text(el)}`),
        texts,
        tops: Array.from(part.querySelectorAll('[data-top]')).map(el => el.getAttribute('data-top')),
        jumps: Array.from(part.querySelectorAll('.sx-jump a')).map(link => link.getAttribute('href').split('#')[1]),
        names: Array.from(part.querySelectorAll('button.i')).map(button => button.getAttribute('aria-label')),
        named: Array.from(part.querySelectorAll('button.i')).filter(button => {
          const box = Array.from(part.querySelectorAll('[popover]')).find(box => box.id === button.getAttribute('popovertarget'))
          return box?.getAttribute('aria-label') === button.getAttribute('aria-label')
        }).length,
        boxes: part.querySelectorAll('[popover]').length,
        opened: new Set(Array.from(part.querySelectorAll('[popovertarget]')).map(button => button.getAttribute('popovertarget'))).size,
        maps: part.querySelectorAll('svg.rangemap:not(.seenmap)').length,
        // The last thing of the page: the last part of the container "Bird", which is the sheet's last.
        last: part.parentElement.lastElementChild === part && part.parentElement.matches('.sheet > .bird-box:last-child'),
        language: part.getAttribute('lang'),
      }
    }, TEXT_MARKS)
    // Every statement the page shows has its line of the record, with these words, and every line is shown.
    const lines = table(`scripts/bird-side/record/facts/${slug}.tsv`)
    expect([...new Set(on.facts)].sort(), `${where}: the statements against the record`)
      .toEqual([...new Set(lines.map(row => `${row.fact}\t${plain(row.shown)}`))].sort())
    // No page is empty. The number is the fewest statements a page has, so a page with fewer is looked at when it
    // comes. Three pages are named as thin and held to their own numbers: the Peruvian Sierra-Finch's, which shows six
    // of its ten parts as not written and has six statements, the Grey-Headed Mannikin's, with five such parts
    // and nine, and the Verditer Flycatcher's, with two such parts and 24.
    expect(Object.keys(THIN).filter(thin => !BIRDS.some(bird => bird.slug === thin)), 'pages named as thin that are no page of the part').toEqual([])
    const fewest = THIN[slug] ? FEWEST_OF_THE_THIN : FEWEST
    expect(on.facts.length, `${where}: statements`).toBeGreaterThanOrEqual(fewest.statements)
    // Every other text that carries a mark of the record is a line of it: a passage and where it stands,
    // a figure behind a number, a picture's lines, what the map says of a place.
    // (A line of the kind `name` is a title or a name of the page, which stands under the mark of the site's own words.)
    const record = table(`scripts/bird-side/record/texts/${slug}.tsv`)
    const texts = record.filter(row => !['name', 'data-card'].includes(row.mark)).map(row => `${row.mark}\t${row.key}\t${plain(row.text)}`)
    expect([...new Set(on.texts)].sort(), `${where}: the other texts against the record`).toEqual([...new Set(texts)].sort())
    // (Two of the thin pages have 17, the Grey-Headed Mannikin's, and 20; every other page has 48 or more.)
    expect(on.texts.length, `${where}: texts`).toBeGreaterThanOrEqual(fewest.texts)
    // The two names of the card, which a passed page prints above its part, are the site's own card here.
    const card = (key: string) => record.find(row => row.mark === 'data-card' && row.key === key).text
    await expect(page.locator('.card-page .sheet .card-content .title'), where).toHaveText(card('common'))
    expect(card('scientific'), where).toBe(the(slug).bird)

    // The parts in their order, the row of their names at the top, the sources at the end; one range map. The parts
    // that stand are the parts the record has statements of, and no other: a part of which the bird's sources say
    // nothing is not written, and its section shows one fixed line without the mark of a part that stands (or the
    // part is told as one with another), so most pages have the ten, some nine, and a few seven or eight.
    const parts = PARTS.filter(part => lines.some(row => row.part === part))
    expect(on.tops, `${where}: the parts the record has statements of, in the page’s order`).toEqual(['bird', ...parts, 'sources'])
    expect(on.jumps, `${where}: the row of names leads to the parts`).toEqual(parts)
    expect(on.maps, `${where}: one map, or none on a page whose Range shows a note in the map’s place`).toBe(WITH_A_MAP.some(bird => bird.slug === slug) ? 1 : 0)
    expect(on.last, `${where}: the part is the last of the sheet`).toBe(true)
    expect(on.language, `${where}: the part says that it is English`).toBe('en')
    // Each small "i" is named after its statement, and so is the box it opens. (The names are the page's own,
    // and two statements of a page that begin with the same words share one.)
    expect(on.names.filter(name => !/^Where this is from: \S/.test(name)), `${where}: the names of the “i”`).toEqual([])
    expect(on.named, `${where}: the “i” whose box has its name`).toBe(on.names.length)
    expect(on.boxes, `${where}: boxes`).toBe(on.opened)
    // (The thin pages have 7, the Peruvian Sierra-Finch's, 9 and 23, the Verditer Flycatcher's; every other page has 26 or more.)
    expect(on.boxes, `${where}: boxes`).toBeGreaterThanOrEqual(fewest.boxes)
    // A page that is named as thin is under one of the others' numbers. When it has grown past all three, its name goes.
    if (THIN[slug]) {
      expect(on.facts.length < FEWEST.statements || on.texts.length < FEWEST.texts || on.boxes < FEWEST.boxes,
        `${where}: the page is named as thin (${THIN[slug]}) and has ${on.facts.length} statements, ${on.texts.length} texts and ${on.boxes} boxes`).toBe(true)
    }
    // Every "i", and the map's own button, opens its box, whole inside the window, and "Close" closes it.
    const pressed = await boxFaults(page)
    expect(pressed.wrong, `${where}: the boxes, each opened by its button`).toEqual([])
    expect(pressed.sideways, `${where}: boxes that scroll sideways`).toEqual((isMobile ? KNOWN_TO_SCROLL : KNOWN_TO_SCROLL_IN_A_WIDE_WINDOW)[slug] ?? [])
    expect(pressed.openers, `${where}: buttons that open a box`).toBeGreaterThanOrEqual(on.boxes)

    expect(await layoutFaults(page), `${where}: the part inside the site’s page`).toEqual([])
    // No text of the part or of its boxes is left to a font of the device: a name in another alphabet, or with
    // a sign over a letter, is set in a face the site serves. (The faces are the same on a phone.)
    if (!isMobile) expect(await deviceFonts(page, context), `${where}: signs of the part that a font of the device drew`).toEqual([])

    // The page is left as the page of any card is.
    expect(await leaves(page, wayOut(index, isMobile), path), `${where}: the way out`).toEqual([])
  })
}

/** The first bird of the list whose part has a picture. */
const withPicture = () => BIRDS.find(bird => /<img [^>]*data-figure=/.test(JSON.parse(repo(`src/assets/data/bird-side/${bird.slug}.json`)).part))

test('the looks at every bird find a picture that did not arrive, an “i” without its box and a box that is not whole', async ({
  page, context, baseURL, guard,
}) => {
  await visitor(context, baseURL)
  expect(withPicture(), 'a bird whose part has a picture').toBeTruthy()
  const { id } = withPicture()
  await open(page, id)
  expect(await picturesLost(page)).toEqual([])
  expect(await boxFaults(page)).toMatchObject({ wrong: [], sideways: [] })

  // An "i" that names the box of another, and one whose box is gone.
  const [first, second, third] = await side(page).locator('button.i').evaluateAll(all => all.slice(0, 3).map(button => button.getAttribute('popovertarget')))
  await side(page).locator('button.i').first().evaluate((button, other) => button.setAttribute('popovertarget', other), second)
  await side(page).locator(`[id="${third}"]`).evaluate(box => box.remove())
  let found = (await boxFaults(page)).wrong.join('\n')
  expect(found).toContain(`opens the box ${second}`)
  expect(found).toMatch(/opens no box/)
  await side(page).locator('button.i').first().evaluate((button, own) => button.setAttribute('popovertarget', own), first)
  // A box that is wider than the window, and one whose "Close" does nothing.
  await side(page).locator(`[id="${first}"]`).evaluate((box: HTMLElement) => { box.style.width = '3000px'; box.style.maxWidth = 'none' })
  await side(page).locator(`[id="${second}"] button.shut`).evaluate(close => close.removeAttribute('popovertarget'))
  found = (await boxFaults(page)).wrong.join('\n')
  expect(found).toMatch(/reaches past the window/)
  expect(found).toMatch(/“Close” leaves the box of /)
  // A box whose words are wider than it: a word with no place to break.
  await side(page).locator(`[id="${first}"]`).evaluate((box: HTMLElement) => { box.style.width = ''; box.style.maxWidth = '' })
  await side(page).locator(`[id="${second}"] p`).last().evaluate(words => { words.textContent = 'a'.repeat(240) })
  expect((await boxFaults(page)).sideways).toEqual([second])

  // A picture that does not arrive.
  guard.mayFail.push(/\/assets\/bird-side\/[^/]+\.webp$/)
  await page.route(/\/assets\/bird-side\/[^/]+\.webp$/, route => route.abort())
  await open(page, id)
  expect((await picturesLost(page)).length, 'pictures that did not arrive').toBeGreaterThan(0)
})

test('the look at the way out of every bird’s page finds a page that stays, and each way out there is closes the page', async ({
  page, context, baseURL, isMobile,
}) => {
  await visitor(context, baseURL)
  const { id } = withPicture()
  const path = new URL(`card/${id}`, baseURL).pathname
  // Each way out there is at this size closes the page, and the birds take each of them, from both roads.
  for (const way of waysOut(isMobile)) {
    expect(BIRDS.map((bird, index) => wayOut(index, isMobile) === way ? road(index) : '').filter(Boolean).slice(0, 2), `the roads of the first birds that leave by ${way}`)
      .toEqual(['the card’s address', 'the list'])
    await open(page, id)
    expect(await leaves(page, way, path), way).toEqual([])
  }
  // A page that Escape does not close: the key is taken away before the page hears it.
  await open(page, id)
  await page.evaluate(() => addEventListener('keydown', key => {
    if (key.key === 'Escape' && !document.querySelector('app-bird-side :popover-open')) key.stopImmediatePropagation()
  }, true))
  expect((await leaves(page, 'Escape', path)).join('\n')).toMatch(/Escape: the page is still there/)
})

// ---- the part on the site is the page that was passed ----

type Box = HTMLElement & { showPopover(): void, hidePopover(): void }
/** Opens the box with this id, as its "i" does, and closes it. */
const showBox = (page: Page, id: string) => page.evaluate(id => (document.getElementById(id) as Box).showPopover(), id)
const hideBox = (page: Page, id: string) => page.evaluate(id => (document.getElementById(id) as Box).hidePopover(), id)

/**
 * A visitor to a site whose list of recorded sightings names no bird. A bird that has a map of sightings shows it
 * in one frame with its range map, and a passed page has no frame, no chip and no second map. So the tests that lay
 * the part beside its passed page, element for element, lay it there as it is without the sightings: the frame is
 * held by e2e/map-two-views.spec.ts, and what the frame does to the part around it, on the build's own maps, by
 * e2e/sightings-maps.spec.ts.
 */
const NO_SIGHTINGS = new WeakSet<BrowserContext>()
async function withoutSightings(context: BrowserContext) {
  if (NO_SIGHTINGS.has(context)) return
  NO_SIGHTINGS.add(context)
  await context.route('**/assets/data/bird-sightings/index.json', route => route.fulfill({ json: { about: '', birds: {} } }))
}

/**
 * The site's page of a bird, without a map of recorded sightings, and the passed page beside it, in windows that
 * make the part equally wide.
 */
async function sideBySide(browser: Browser, page: Page, slug: string, id: number, options: { isMobile: boolean, text?: number, baseURL?: string }) {
  const { height } = page.viewportSize()
  const beside = await browser.newContext({
    viewport: { width: passedWidth(page.viewportSize().width, options.text), height }, isMobile: options.isMobile, hasTouch: options.isMobile,
  })
  // A passed page asks no host for anything: its fonts and pictures are written into it.
  await beside.route(url => /^(https?|wss?):/.test(url.href), route => route.abort('blockedbyclient'))
  const other = await beside.newPage()
  await other.goto(passed(slug))
  await other.evaluate(() => document.fonts.ready)
  await withoutSightings(page.context())
  await open(page, id)
  await expect(side(page).locator('.map-frame')).toHaveCount(0)
  await allArrives(page)
  // The way to propose a part that is not written is the frame's own line under the page's, and no element of the
  // passed page: it is taken out for this comparison, and e2e/part-proposals.spec.ts holds it where it stands.
  await page.evaluate(() => document.querySelectorAll('app-bird-side .part-proposal').forEach(line => line.remove()))
  return {
    other,
    at: async (width: number) => {
      await page.setViewportSize({ width, height })
      await other.setViewportSize({ width: passedWidth(width, options.text), height })
      await twoFrames(page)
      await twoFrames(other)
      return differences(await drawn(page, 'app-bird-side main.bird', false), await drawn(other, 'main.bird', false))
    },
    close: () => beside.close(),
  }
}

// A test for each of the three birds, and one more for the bird that has a plate, with the historical plates
// chosen: at each width the site's page and the passed page are both laid out anew and every element of the
// part is read on both, which is a second a width on the desktop.
for (const { slug, id, name } of THREE) {
  for (const plates of id in PLATES ? [false, true] : [false]) {
    const which = `${name}${plates ? ', with the historical plates chosen' : ''}`
    test(`the part on the site is the page that was read and passed, element for element, from 320 to 1920px (${which})`, async ({
      page, browser, context, baseURL, isMobile,
    }) => {
      // 20 s for the two pages and the boxes, and 3 s a width. On 7 and 8 Dec 2026 a bird took 8 to 14 s at the
      // desktop's size and 5 to 8 s at the phone's, on a busy machine at four workers.
      // The widths at which the part's layout changes, on both sides of each, and the ends.
      const widths = isMobile ? [320, 344, 360, 390, 430, 600, 760] : [761, 788, 789, 859, 860, 928, 929, 1000, 1028, 1029, 1280, 1440, 1920]
      test.setTimeout(20_000 + widths.length * 3_000)
      await visitor(context, baseURL, plates)
      const two = await sideBySide(browser, page, slug, id, { isMobile })
      for (const width of widths) {
        const at = `${which} at ${width}px`
        expect(await two.at(width), `${at}: against the passed page at ${passedWidth(width)}px`).toEqual([])
        expect(await layoutFaults(page), `${at}: the part inside the site’s page`).toEqual([])
      }
      // The boxes: the first, the map's own and the last, each as large and laid out as on the passed page.
      const { width, height } = test.info().project.use.viewport
      await page.setViewportSize({ width, height })
      await two.other.setViewportSize({ width: passedWidth(width), height })
      const boxes = await side(page).locator('[popover]').evaluateAll(all => all.map(box => box.id))
      for (const box of [boxes[0], boxes.find(id => id === `p-${slug}-map`), boxes.at(-1)]) {
        for (const tab of [page, two.other]) await showBox(tab, box)
        const [here, there] = [await drawn(page, `[id="${box}"]`, false, false), await drawn(two.other, `[id="${box}"]`, false, false)]
        expect(here.length, `${which}: the elements of the box ${box}`).toBeGreaterThan(3)
        expect(differences(here, there), `${which}: the box ${box}`).toEqual([])
        for (const tab of [page, two.other]) await hideBox(tab, box)
      }
      await two.close()
    })
  }
}

test('the comparison with the passed page finds a statement that is set another way, and the look at the sheet one that reaches out of it', async ({
  page, browser, context, baseURL, isMobile,
}) => {
  await visitor(context, baseURL)
  const { slug, id } = THREE[2]
  const two = await sideBySide(browser, page, slug, id, { isMobile })
  const { width } = page.viewportSize()
  expect(await two.at(width)).toEqual([])
  const statement = side(page).locator('[data-fact]').first()
  await statement.evaluate((el: HTMLElement) => { el.style.letterSpacing = '0.4px' })
  expect((await two.at(width)).join('\n')).toMatch(/letterSpacing: 0\.4px/)
  await two.close()

  // And the look at the part inside the site's page finds a line that does not break and a box that is cut.
  expect(await layoutFaults(page)).toEqual([])
  await statement.evaluate((el: HTMLElement) => { el.style.whiteSpace = 'nowrap'; el.style.display = 'inline-block'; el.style.width = '2000px' })
  expect((await layoutFaults(page)).join('\n')).toMatch(/reaches past the sheet/)
  await statement.evaluate((el: HTMLElement) => { el.style.width = '40px'; el.style.overflow = 'hidden' })
  expect((await layoutFaults(page)).join('\n')).toMatch(/is cut at its side/)
})

// A test for each of the three birds, each in a browser of its own: one test for the three took 23 to 29 s on a
// busy machine at four workers (10 and 11 Dec 2026), which is too near the half minute a test may take there.
// A bird's test took 6 to 8 s on that machine.
for (const { slug, id, name } of THREE) test(`with the reader’s text at 20px the part is still the passed page, and nothing reaches past the sheet (${name})`, async ({ baseURL, isMobile }) => {
  test.setTimeout(300_000)
  const size = 20
  const { height } = test.info().project.use.viewport
  const widths = isMobile ? [320, 390, 760] : [761, 978, 979, 1280, 1920]
  // The text size a reader sets in the browser. A page cannot set it, so the browser is started with it.
  const browser = await chromium.launch({ args: [`--blink-settings=defaultFontSize=${size}`] })
  try {
    const context = await browser.newContext({
      baseURL, viewport: { width: widths[0], height }, isMobile, hasTouch: isMobile, serviceWorkers: 'block',
    })
    await alone(context, baseURL)
    await visitor(context, baseURL)
    const page = await context.newPage()
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const two = await sideBySide(browser, page, slug, id, { isMobile, text: size })
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), 'the text size took').toBe(`${size}px`)
    for (const width of widths) {
      const at = `${name} at ${width}px, text ${size}px`
      expect(await two.at(width), `${at}: against the passed page at ${passedWidth(width, size)}px`).toEqual([])
      expect(await layoutFaults(page), `${at}: the part inside the site’s page`).toEqual([])
    }
    // A box at that size is whole inside the window.
    await page.setViewportSize({ width: widths[0], height })
    const button = side(page).locator('button.i').first()
    await button.evaluate((el: HTMLElement) => el.click())
    expect(await openBoxFaults(page), `${name}: a box at ${widths[0]}px, text ${size}px`).toEqual([])
    await page.keyboard.press('Escape')
    await two.close()
    expect(errors).toEqual([])
  } finally {
    await browser.close()
  }
})

// ---- the boxes ----

/** What is wrong with the open box: none is open, it reaches past the window, or its text cannot be reached. */
const openBoxFaults = (page: Page) => page.evaluate(async () => {
  await new Promise(resolve => requestAnimationFrame(resolve))
  const open = Array.from(document.querySelectorAll<HTMLElement>('app-bird-side :popover-open'))
  if (open.length !== 1) return [`${open.length} boxes are open`]
  const wrong: string[] = []
  const box = open[0].getBoundingClientRect()
  if (box.left < 0 || box.top < 0 || box.right > window.innerWidth + 0.5 || box.bottom > window.innerHeight + 0.5)
    wrong.push('the box reaches past the window')
  if (open[0].scrollWidth > open[0].clientWidth + 1) wrong.push('the box scrolls sideways')
  if (open[0].scrollHeight > open[0].clientHeight + 1 && !['auto', 'scroll'].includes(getComputedStyle(open[0]).overflowY))
    wrong.push('the text of the box is cut')
  const close = open[0].querySelector('button.shut').getBoundingClientRect()
  if (close.left < box.left || close.right > box.right + 0.5 || close.top < box.top - 0.5) wrong.push('“Close” is not whole in the box')
  return wrong
})

const openBoxes = (page: Page) => side(page).locator(':popover-open')

test('the small “i” opens its box from the keyboard, Escape closes the box and not the page, and the focus comes back', async ({
  page, context, baseURL,
}) => {
  await visitor(context, baseURL)
  const { id, name } = THREE[0]
  await open(page, id)
  const button = side(page).locator('button.i').first()
  const label = await button.getAttribute('aria-label')
  expect(label).toMatch(/^Where this is from: /)
  await button.focus()
  await page.keyboard.press('Enter')

  // The box is named after its statement, and stands in the keyboard's way right after its "i".
  const box = openBoxes(page)
  await expect(box).toHaveCount(1)
  await expect(box).toHaveAttribute('aria-label', label)
  expect(await openBoxFaults(page)).toEqual([])
  await page.keyboard.press('Tab')
  await expect(box.locator('button.shut')).toBeFocused()
  await expect(box.locator('button.shut')).toHaveText('Close')
  const links = await box.locator('a').count()
  expect(links).toBeGreaterThan(0)
  for (let k = 0; k < links; k++) {
    await page.keyboard.press('Tab')
    await expect(box.locator('a').nth(k)).toBeFocused()
  }
  // A link out of the site opens a tab of its own and tells the other site nothing of this one.
  await expect(box.locator('a').first()).toHaveAttribute('target', '_blank')
  await expect(box.locator('a').first()).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(box.locator('a').first())
    .toHaveAttribute('href', /^https:\/\/(en\.wikipedia\.org|archive\.org|www\.wikidata\.org|creativecommons\.org)\//)

  // Escape closes the box and not the page behind it, and the keyboard is back on the "i".
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  await expect(button).toBeFocused()
  await expectPath(page, `card/${id}`)
  await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(name)

  // Space opens it too, and "Close" closes it.
  await page.keyboard.press('Space')
  await expect(box).toHaveCount(1)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(box).toHaveCount(0)
  await expect(button).toBeFocused()

  // The longest box in a low window: it is whole inside the window and its text scrolls.
  const longest = await side(page).locator('[popover]').evaluateAll((boxes: HTMLElement[]) => {
    let best = { id: '', length: 0 }
    for (const box of boxes) if (box.textContent.length > best.length) best = { id: box.id, length: box.textContent.length }
    return best.id
  })
  await page.setViewportSize({ width: page.viewportSize().width, height: 420 })
  await side(page).locator(`[popovertarget="${longest}"]`).first().focus()
  await page.keyboard.press('Enter')
  await expect(box).toHaveCount(1)
  expect(await openBoxFaults(page)).toEqual([])
  expect(await box.evaluate(open => open.scrollHeight > open.clientHeight), 'the longest box is longer than the window').toBe(true)
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)

  // With no box open, Escape is the page's own again: it leads back to the list.
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-page')).toHaveCount(0)
  await expectPath(page, '')
})

test('on a first visit every control of the part takes its own press', async ({ page, guard, isMobile }) => {
  test.setTimeout(180_000)
  const press = (x: number, y: number) => isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
  // The widths at which the page behind is laid out another way.
  for (const width of isMobile ? [390] : [1280, 1000]) {
    await page.setViewportSize({ width, height: page.viewportSize().height })
    for (const { id, name } of THREE) {
      await open(page, id)
      expect(await page.evaluate(() => document.cookie), 'a first visit: nothing is kept').toBe('')
      // Every "i", every name of the row at the top, the map's button and every link out of the site: each
      // is what lies at its own middle, also at the foot of the screen.
      const pressed = await side(page).evaluate(root => {
        // (On a bird that has a map of recorded sightings too, the frame of its two maps has arrows from 761px and
        // none on a narrower screen: an arrow that is not drawn is no control there, and takes no press.)
        const controls = Array.from(root.querySelectorAll<HTMLElement>('button, a')).filter(el => !el.closest('app-bird-side [popover]'))
          .filter(el => !(el.matches('.map-frame .mf-arrow') && !el.getClientRects().length))
        const under: string[] = []
        for (const el of controls) {
          el.scrollIntoView({ block: 'end', behavior: 'instant' })
          const box = el.getBoundingClientRect()
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          if (el !== hit && !el.contains(hit)) under.push(el.getAttribute('aria-label') ?? el.textContent.trim())
        }
        // The ring of an "i" is small; the area that takes the press is the ring and the room the button keeps around it.
        const small = controls.filter(el => el.matches('button.i')).filter(el => {
          const area = getComputedStyle(el, '::after')
          const reach = -parseFloat(area.top) - parseFloat(area.bottom)
          return area.position !== 'absolute' || el.getBoundingClientRect().height + reach < 44
        }).map(el => el.getAttribute('aria-label'))
        return { controls: controls.length, under, small }
      })
      expect(pressed.controls, `${name} at ${width}px: the controls of the part`).toBeGreaterThan(40)
      expect(pressed.small, `${name} at ${width}px: an “i” whose area is smaller than a finger`).toEqual([])
      expect(pressed.under, `${name} at ${width}px: controls that something else lies over at their middle`).toEqual([])

      // A press on an "i" opens its box, and a press on "Close" closes it.
      const button = side(page).locator('button.i').first()
      await button.scrollIntoViewIfNeeded()
      const middle = async (control: typeof button) => {
        const box = await control.boundingBox()
        return [box.x + box.width / 2, box.y + box.height / 2] as const
      }
      await press(...await middle(button))
      const box = openBoxes(page)
      await expect(box).toHaveCount(1)
      await expect(box).toHaveAttribute('aria-label', await button.getAttribute('aria-label'))
      expect(await openBoxFaults(page), `${name} at ${width}px`).toEqual([])
      const close = box.locator('button.shut')
      await press(...await middle(close))
      await expect(box).toHaveCount(0)
      // A press beside the box closes the box, and the page stays: also where the press lands on the page's own
      // ground beside the sheet, which closes the page when no box is open.
      await press(...await middle(button))
      await expect(box).toHaveCount(1)
      const ground = await page.evaluate(() => {
        const beside = [[4, innerHeight / 2], [12, innerHeight / 2], [innerWidth - 4, innerHeight / 2]]
        return beside.find(([x, y]) => document.elementFromPoint(x, y)?.matches('.card-page')) ?? null
      })
      if (!isMobile) expect(ground, `${name} at ${width}px: the page’s ground beside the sheet`).not.toBeNull()
      // (On a phone the sheet is as wide as the screen: the press lands on the page's bar.)
      await press(...(ground ?? [5, 5]) as [number, number])
      await expect(box).toHaveCount(0)
      await twoFrames(page)
      await expect(page.locator('.card-page article.sheet')).toBeVisible()
      await expectPath(page, `card/${id}`)
    }
  }
  // Nothing was asked of another host: the fixture fails the test on any such request, and none was even attempted.
  const origin = new URL(page.url()).origin
  expect(guard.requests.filter(url => !url.startsWith(origin))).toEqual([])
})

test('a name of the row at the top leads to its part, under the page’s bar, and adds no step to the history', async ({ page, context, baseURL }) => {
  await visitor(context, baseURL)
  const { id } = THREE[0]
  await open(page, id)
  const steps = await page.evaluate(() => history.length)
  for (const part of ['range', 'names', 'lead']) {
    const link = side(page).locator(`.sx-jump a[href$="#${part}"]`)
    // The card's own address, from the site's base, for a reader who opens the name in a tab of its own.
    expect(await link.evaluate((a: HTMLAnchorElement) => a.href)).toBe(new URL(`card/${id}#${part}`, baseURL).href)
    await link.focus()
    await page.keyboard.press('Enter')
    const place = side(page).locator(`[id="${part}"]`)
    await expect(place).toBeFocused()
    await expect.poll(() => page.evaluate(id => {
      const bar = document.querySelector('.card-page .page-bar').getBoundingClientRect().bottom
      return Math.round(document.getElementById(id).getBoundingClientRect().top - bar)
    }, part), `the part “${part}” begins under the bar`).toBe(8)
    await expectPath(page, `card/${id}`)
    expect(new URL(page.url()).hash).toBe('')
  }
  expect(await page.evaluate(() => history.length), 'steps of the history').toBe(steps)
  // Tab goes on from the part, not from the row at the top.
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement.closest('#lead'))).toBe(true)
})

// A guessed bird's card opens over the daily puzzle, at the puzzle's address (e2e/daily-card.spec.ts
// holds that). It is the page the list opens, so a bird that has the part has it there too. The row
// of names carried the address bar's address, which is the puzzle's there: a name opened in a tab
// of its own opened the puzzle and not the bird. It carries the card's.
test.describe('over the daily puzzle', () => {
  test.use(ZONE)

  test('a guessed bird’s card ends with the part, whose row of names carries the card’s address and scrolls the card', async ({
    page, baseURL, isMobile,
  }) => {
    // A bird that has the part and is not the day's: guessed, it is a row with a button.
    const { id, name, slug } = BIRDS.find(bird => bird.name !== answerOf()['Common name'])
    await openDaily(page)
    await guess(page, name)
    const opener = rows(page).getByRole('button', { name: `Open the card of ${name}`, exact: true })
    if (isMobile) await opener.tap()
    else await opener.click()
    await expect(side(page).locator('#sources')).toBeAttached()
    await expect(page.locator('.card-page.arriving')).toHaveCount(0)
    await expect(page.locator('.mat-mdc-dialog-surface')).toHaveCSS('transform', 'none')
    await expectPath(page, 'birdle')
    await expect(side(page).locator(`[id^="p-${slug}-"]`).first()).toBeAttached()

    // Every name of the row: a place of this bird's page, by the card's address and not the puzzle's.
    const names = side(page).locator('.sx-jump a')
    const places = await side(page).locator('section[data-top]').evaluateAll(all => all.map(part => part.id).filter(part => part !== 'sources'))
    expect(places).toEqual(PARTS.filter(part => places.includes(part)))
    expect(places.length).toBeGreaterThanOrEqual(PARTS.length - 1)
    expect(await names.evaluateAll(all => all.map((a: HTMLAnchorElement) => a.href)))
      .toEqual(places.map(part => new URL(`card/${id}#${part}`, baseURL).href))

    // A press scrolls the card under its bar and adds no step to the history.
    const steps = await page.evaluate(() => history.length)
    const link = side(page).locator('.sx-jump a[href$="#range"]')
    await link.scrollIntoViewIfNeeded()
    if (isMobile) await link.tap()
    else await link.click()
    await expect(side(page).locator('[id="range"]')).toBeFocused()
    await expect.poll(() => page.evaluate(() => {
      const bar = document.querySelector('.card-page .page-bar').getBoundingClientRect().bottom
      return Math.round(document.getElementById('range').getBoundingClientRect().top - bar)
    }), 'the part “range” begins under the bar').toBe(8)
    await expectPath(page, 'birdle')
    expect(new URL(page.url()).hash).toBe('')
    expect(await page.evaluate(() => history.length), 'steps of the history').toBe(steps)

    // Back closes the card, and the puzzle is as it was left.
    await page.goBack()
    await expect(page.locator('.card-page-panel')).toHaveCount(0)
    await expect(rows(page)).toHaveCount(1)
    await expectPath(page, 'birdle')
  })
})

// ---- what is asked for, and when ----

test('a picture and the lands of the map are asked for when their place comes near, each once, and nothing moves when they arrive', async ({
  page, context, baseURL, guard,
}) => {
  test.setTimeout(180_000)
  await visitor(context, baseURL)
  const asked = () => guard.requests.filter(url => /\/assets\/bird-side\//.test(url)).map(url => url.split('/').pop())
  const size = (el: Element) => { const box = el.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)] }
  for (const { id, name } of THREE) {
    guard.requests.length = 0
    await open(page, id)
    await page.waitForLoadState('networkidle')
    // The page is at its top, where the card is: of the part only its style sheet has been asked for.
    expect(asked().filter(file => file !== 'part.css'), `${name}: asked for before the page was scrolled`).toEqual([])

    const places = side(page).locator('img[data-figure], svg.rangemap:not(.seenmap)')
    const count = await places.count()
    expect(count, `${name}: pictures and the map`).toBeGreaterThan(0)
    for (let k = 0; k < count; k++) {
      const place = places.nth(k)
      const figure = await place.getAttribute('data-figure')
      const before = await place.evaluate(size)
      expect(before[0] * before[1], `${name}: the place has its size before its file is there`).toBeGreaterThan(10_000)
      await place.scrollIntoViewIfNeeded()
      if (figure) {
        await expect.poll(() => place.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), `${name}: ${figure} is drawn`)
          .toBe(true)
        expect(asked()).toContain(`${figure}.webp`)
        expect((await place.getAttribute('alt')).length, `${name}: ${figure} says what it shows`).toBeGreaterThan(30)
      } else {
        await expect.poll(() => place.locator('g.rm-b path').count(), `${name}: the lands of the map`).toBeGreaterThan(100)
        expect(asked()).toContain('map-base.svg')
      }
      expect(await place.evaluate(size), `${name}: ${figure ?? 'the map'} is as large as its place was`).toEqual(before)
    }
    expect(asked().filter((file, k, all) => all.indexOf(file) !== k), `${name}: files asked for twice`).toEqual([])
  }

  // The lands are one file for every bird, and so is the part's style sheet: the next bird of the same visit
  // asks for neither again. From the last bird's page to the list, and from the list to another bird.
  const [next] = THREE
  guard.requests.length = 0
  await page.keyboard.press('Escape')
  await expect(page.locator('.card-page')).toHaveCount(0)
  await searchBox(page).fill(next.name)
  await expect(birdTile(page, next.name)).toHaveCount(1)
  await birdTile(page, next.name).click()
  await expect(side(page).locator('#sources')).toBeAttached()
  await rangeFirst(page)
  const map = side(page).locator('svg.rangemap:not(.seenmap)')
  await map.scrollIntoViewIfNeeded()
  await expect.poll(() => map.locator('g.rm-b path').count(), `${next.name}: the lands of the map`).toBeGreaterThan(100)
  expect(guard.requests.filter(url => /\/assets\/data\/bird-side\//.test(url)).map(url => url.split('/').pop()), 'the bird’s own file')
    .toEqual([`${next.slug}.json`])
  expect(asked().filter(file => !file.endsWith('.webp')), 'files of every bird that were asked for a second time').toEqual([])
})

test('a map whose lands come late shows its places meanwhile, and nothing moves when the lands arrive', async ({ page, context, baseURL }) => {
  await visitor(context, baseURL)
  await page.addInitScript(watchThePage)
  let arrive = () => {}
  let held = false
  await page.route('**/assets/bird-side/map-base.svg', async route => {
    await new Promise<void>(done => { arrive = done; held = true })
    await route.continue()
  })
  const { id } = THREE[1]
  await open(page, id)
  const map = side(page).locator('svg.rangemap:not(.seenmap)')
  await map.scrollIntoViewIfNeeded()
  await expect.poll(() => held, 'the lands were asked for').toBe(true)
  await twoFrames(page)
  // The map's place is there in the sea's colour, and beside it every place the map is filled for.
  expect(await map.locator('g.rm-b path').count()).toBe(0)
  await expect(side(page).locator('.legend .places li').first()).toBeVisible()
  expect(await map.evaluate(svg => getComputedStyle(svg).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')
  // The group the lands are put into is the one thing that is another size once they are there.
  const butTheLands = async () => (await drawn(page, 'app-bird-side main.bird')).filter(element => !element.what.startsWith('g.rm-b'))
  const before = await butTheLands()
  expect(before.length).toBeGreaterThan(300)

  arrive()
  await expect.poll(() => map.locator('g.rm-b path').count()).toBeGreaterThan(100)
  await twoFrames(page)
  expect(differences(await butTheLands(), before, 'before'), 'what is at another place since the lands came').toEqual([])
  const shifts = await page.evaluate(() => (window as unknown as { shifts: Shift[] }).shifts)
  expect(shifts.filter(shift => shift.inPage), 'layout shifts inside the page').toEqual([])
})

// ---- the map ----

// A map of these pages draws no border: the coast is its only line, and a filled area meets the next
// without one. The build holds that on the pages as they are made: by the markup and the rules
// (scripts/bird-side/build/tools, run by test/bird-side.test.mjs) and, where the pages are made, on pictures
// taken with a browser of the build's own. The site puts the same markup and the same lands into its
// page, where a rule of the site's could reach a path, and where the map stands at another place. So the
// two things the build asks a browser are asked here of the site's page, for every bird: the browser draws
// a stroke on the coast's paths and on no other and smooths no fill; and on a picture of the map where it
// stands in the page no pixel has another colour than it must have: along every edge two areas filled
// alike share, along every edge between two countries on bare land, where two colours meet, and away from
// the edges. The count is the build's own (build/tools/page_maps.py says what is compared and what is
// skipped); scripts/bird-side/site-maps.py hands it the pictures taken here.

/**
 * A picture of the map where it stands in the page: what lies inside the map's border, from the map's first
 * pixel as the browser paints it.
 *
 * The browser lays the page out in parts of a CSS pixel and paints a box from a whole one, the one nearest to
 * where the box is laid out. On the tests' phone a CSS pixel is three of the device's, so a box is painted from
 * a device row that is a multiple of three, and that is not always the device row nearest to where the box is
 * laid out: a box laid out a third of a CSS pixel under a whole one is painted from the whole one, a device row
 * above the nearest, and a box laid out two thirds under it from the next whole one, a row below the nearest.
 * This picture was cut from the nearest device row until 11 Dec 2026. At two of three places a map can stand it
 * then began a row after the map's first or a row before it, and the measure, which reckons every edge from the
 * picture's first row, had the coast a row from where the picture has it. The measure passes over what lies
 * within 2.55 device pixels of the coast, and one pixel of Kea's map, on the border of Otago, lies 2.58 from it:
 * the coast's line reached that pixel in every picture that began a row late, which Kea's did once its page had
 * an appendix entry above the part. (Read on pictures of the whole window, with the map moved through a CSS
 * pixel by sixty-fourths.) So the picture is cut from the whole CSS pixel, and the rows above it are held to
 * being the box's border: a browser that paints a box elsewhere is then seen here, and not as a wrong pixel on
 * some map.
 */
async function mapPicture(page: Page, folder: string, name: string) {
  const scale = await page.evaluate(() => devicePixelRatio)
  const map = await side(page).locator('svg.rangemap:not(.seenmap)').evaluate((svg, scale) => {
    svg.scrollIntoView({ block: 'center', behavior: 'instant' })
    const box = svg.getBoundingClientRect()
    const style = getComputedStyle(svg) as unknown as Record<string, string>
    const [left, top] = [parseFloat(style.borderLeftWidth) || 0, parseFloat(style.borderTopWidth) || 0]
    // Where the box is painted from: the whole CSS pixel nearest to where it is laid out.
    const painted = { x: Math.floor(box.x + 0.5), y: Math.floor(box.y + 0.5) }
    const inner = { x: painted.x + left, y: painted.y + top, width: box.width - 2 * left, height: box.height - 2 * top }
    const bar = document.querySelector('.card-page .page-bar').getBoundingClientRect().bottom
    return {
      width: inner.width,
      radius: Math.max(...['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].map(corner => parseFloat(style[`border${corner}Radius`]) || 0)),
      cut: {
        x: Math.floor(inner.x * scale + 0.5) / scale, y: Math.floor(inner.y * scale + 0.5) / scale,
        width: Math.floor(inner.width * scale + 0.5) / scale, height: Math.floor(inner.height * scale) / scale,
      },
      // The box's upper border at the box's middle: one CSS pixel wide, from a CSS pixel above the border to the border's end.
      border: {
        colour: style.borderTopColor, rows: Math.round(top * scale),
        above: { x: Math.floor(box.x + box.width / 2), y: painted.y - 1, width: 1, height: top + 1 },
      },
      whole: box.top >= bar && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth,
    }
  }, scale)
  expect(map.whole, `${name}: the map is whole in the window`).toBe(true)
  await twoFrames(page)
  // The picture begins where the map does: the device rows above it are the border's, as many as the border has, and
  // the row above those is not the border's.
  const strip = PNG.sync.read(await page.screenshot({ clip: map.border.above, scale: 'device' }))
  const colourOf = (row: number) => `rgb(${[0, 1, 2].map(k => strip.data[row * strip.width * 4 + k]).join(', ')})`
  const above = Array.from({ length: strip.height }, (_, row) => colourOf(row))
  expect({ border: above.slice(-map.border.rows), before: above.at(-map.border.rows - 1) === map.border.colour },
    `${name}: the rows above the picture are the border of the map's box, and the row above them is not`)
    .toEqual({ border: Array.from({ length: map.border.rows }, () => map.border.colour), before: false })
  // In the device's own pixels: three to a CSS pixel on the phone these tests have.
  const shot = await page.screenshot({ clip: map.cut, scale: 'device' })
  expect(shot.readUInt32BE(16), `${name}: the picture is as wide as the map, in the device’s pixels`).toBe(Math.round(map.cut.width * scale))
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, `${name}.png`), shot)
  writeFileSync(join(folder, `${name}.json`), JSON.stringify({ width: map.width, scale, radius: map.radius }))
  return name
}

type Measured = { picture: string, along_edges: number, within: number, wrong: number, words?: string }
type MeasuredSum = { pictures: number, along_edges: number, within: number, wrong: number, too_few: boolean }

/** The build's count on the pictures of a folder: a line for each picture, their sums, and whether the measure passes. */
function measure(folder: string) {
  // The measure reads from a bird's passed page which areas its map fills: the pages of the birds whose pictures
  // are in the folder, in a folder that goes when the measure has run.
  const slugs = [...new Set(readdirSync(folder).filter(name => name.endsWith('.png')).map(name => name.split('.')[0]))]
  const pages = mkdtempSync(join(tmpdir(), 'bird-side-passed-'))
  let run: SpawnSyncReturns<string>
  try {
    writePassed(pages, slugs)
    run = spawnSync(process.env.PYTHON || 'python3', ['-I', '-B', 'scripts/bird-side/site-maps.py', folder, pages], {
      cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    })
  } finally {
    rmSync(pages, { recursive: true, force: true })
  }
  const said = run.stdout.split('\n').filter(line => line.startsWith('{')).map(line => JSON.parse(line))
  const sum: MeasuredSum | undefined = said.find(line => line.sum)?.sum
  expect(sum, `the measure ran: ${run.stderr.slice(-600)}${run.stdout.slice(-300)}`).toBeTruthy()
  return { lines: said.filter(line => line.picture) as Measured[], sum, passed: run.status === 0 }
}

/** How many paths the lands have: the coast's, and the areas'. */
function landsOf() {
  const base = repo('src/assets/bird-side/map-base.svg')
  const pathsOf = (group: string) => (base.split(`<g class="${group}"`)[1].split('</g>')[0].match(/<path /g) ?? []).length
  const [coast, land, over] = ['coast', 'land', 'over'].map(pathsOf)
  expect(coast, 'the paths of the coast').toBeGreaterThan(100)
  expect(land + over, 'the areas').toBeGreaterThan(400)
  return { coast, areas: land + over }
}

/** A window tall enough to hold the tallest map whole, under the page's bar. */
async function tallWindow(page: Page) {
  const { width } = page.viewportSize()
  await page.setViewportSize({ width, height: 1400 })
  return width
}

/** What the map of the open page draws with a line, as the browser has worked it out. */
const mapLines = (page: Page) => side(page).locator('svg.rangemap:not(.seenmap)').evaluate(svg => {
  const stroked = (el: Element) => { const style = getComputedStyle(el); return style.stroke !== 'none' && parseFloat(style.strokeWidth) > 0 }
  const paths = Array.from(svg.querySelectorAll('g.rm-b path'))
  const areas = paths.filter(path => !path.closest('.coast'))
  return {
    coast: paths.filter(path => path.closest('.coast') && stroked(path)).length,
    paths: paths.length,
    others: areas.filter(stroked).map(path => path.id),
    smoothed: areas.filter(path => getComputedStyle(path).shapeRendering !== 'crispedges').map(path => path.id),
    outlined: [svg, ...Array.from(svg.querySelectorAll('g, use'))].filter(el => {
      const style = getComputedStyle(el)
      return style.outlineStyle !== 'none' || style.filter !== 'none' || parseFloat(style.borderTopWidth) > 0 && el !== svg
    }).length,
  }
})

// A test for every five birds at the desktop's size and for every four at the phone's, in the order of
// the part's index, with the maps dealt evenly over the tests of a size: four or five maps a test at the
// desktop's size from sixteen birds on, and three or four at the phone's. A bird that gets the part adds
// a map to a test or a test, and no test grows with the list. The measure is most of the time: it
// takes a second or two a picture, most for a map of the whole world, where a bird's page and the
// picture of its map take a second. (What is to be compared on a map is worked out by the build's
// tool from the page's own rules. scripts/bird-side/site-maps.py answers the one question that was
// nearly all of that work sooner, and the same: as the build asks it, a map of the whole world took
// 12 to 16 s, and the longest tests of five of today's maps would take 43 to 55 s.)
//
// The two sizes have a number of their own because they pull apart. At the phone's size a picture has
// about five times the pixels, and the measure takes that much longer: with five maps a test, the
// phone's tests took 15 to 29 s in one run and 18 to 32 s in the next, three of them half a minute
// and more (10 and 11 Dec 2026, a busy machine at four workers), where the desktop's took 10 to 23 s.
// With four maps a test the phone's tests took 13 to 27 s, 18 in the middle where five took 21 and
// 24 (11 Dec 2026, the same machine). The floors below are the desktop's matter, where a map has a
// fifth of the pixels, and there fewer maps a test would cost more than they save: of the orders the
// birds could stand in, one in ten has a test under a floor with five maps a test and one in three with
// four. At the phone's size it is one order in a thousand with four maps a test.
// Both sizes' tests are in the list of either screen, and a test is skipped on the screen it is not for.
//
// Each test hands the measure its own pictures, so the measure's floors (so many pixels compared
// for each picture, on the sum) hold for the maps of each test together, where they held for the
// maps of all the birds together: that asks more. A test whose maps are all of small islands could
// fall under the floor where the whole list would not, and the fewer maps a test has the sooner
// that happens. So no test is what the fives leave over. Cut into plain fives, the last test held the
// last one, two or three maps of the index, and the last of the index is the Silvereye's, which has a
// third of a floor alone at the desktop's size: with 193 birds that test had 1.10 times what its floor
// asks, and with any one bird but the Silvereye taken out it was two maps, the Silvereye's and the
// one before it, under a floor with no pixel wrong (8 Dec 2026). Of the 392 maps the list had that day,
// twenty-five were under a floor alone at the desktop's size (a map of a coast and a few islands has
// next to nothing to compare), and of the tests the one that came nearest had 1.28 times what its
// floor asks. Of the 568 maps of 10 Dec 2026 forty are under a floor alone there, and the nearest test
// (Black Noddy to Jamaican Mango) has 1.01 times what its floor asks; with any one bird taken out no
// test is under a floor. The tests follow the index, so a bird that gets the part moves the birds after
// it from test to test: of the orders those birds could stand in, about one in ten has a test under a
// floor at the desktop's size, and one in a thousand at the phone's, where a map has five times the
// pixels and the nearest test, of four maps, has 4.7 times what its floor asks. A test that falls under
// a floor with no pixel wrong has small maps that came to stand together; it says nothing against a map.
//
// A test loads its first bird from the card's address, and the page then goes on to each next bird
// (e2e/open-page.ts). The pictures of all the maps were the same, byte for byte, taken either way
// (7 Dec 2026, at both sizes of the window).
//
// A bird whose page draws no map is in none of these tests. Where no sentence of a bird's article names
// a land that the map has, the Range shows a note in the map's place, and no list for the map lies
// beside the page in the record (scripts/bird-side/take-in.py takes a page and its list only together,
// and check.py holds such a page to its note). So the tests go by the birds of the index that have a
// list (WITH_A_MAP): there is no map of the others to hold, and a test that waited for one would wait
// its time out. Every bird of the index had its map on 12 Dec 2026, so the rule was tried on a made-up
// entry: a bird's file with the note in its map's place, and its list taken away.
const MAPS_A_TEST = { desktop: 5, phone: 4 }
// A test whose own maps, together, are under one of the measure's floors and have no pixel wrong takes the maps that
// follow its own in the index into its measure, one at a time and no more than this many, until the floors are met for
// all of them together: small maps that came to stand together say nothing against a map, and nothing for one either,
// because too little was compared. The floors are asked of every picture the measure was handed, and none is lowered.
// (With 742 maps, on 18 Dec 2026, the Ivory Gull's, the Osprey's, the Fiery-Throated Hummingbird's, the Bearded
// Reedling's and Abbott's Booby's maps came to stand in one test at the desktop's size: 88,991 pixels compared away
// from the edges, where five maps ask for more than 100,000.)
const MORE_MAPS_AT_MOST = 3
const MAPS_TESTS = Object.entries(MAPS_A_TEST).flatMap(([screen, aTest]) => {
  const tests = Math.ceil(WITH_A_MAP.length / aTest)
  return Array.from({ length: tests }, (_, k) => ({
    onPhone: screen === 'phone',
    birds: WITH_A_MAP.slice(Math.floor(k * WITH_A_MAP.length / tests), Math.floor((k + 1) * WITH_A_MAP.length / tests)),
  }))
})
for (const { onPhone, birds } of MAPS_TESTS) {
  const which = birds.length > 1 ? `${birds[0].name} to ${birds.at(-1).name}` : birds[0].name
  const title = `the map on the site draws the coast and no other line, and leaves no seam between two areas (${onPhone ? 'on a phone: ' : ''}${which})`
  test(title, async ({ page, context, baseURL, isMobile }) => {
    test.skip(!!isMobile !== onPhone, onPhone ? 'a phone’s test: four maps a test there' : 'a wide window’s test: five maps a test there')
    // 40 s for the first page and for the measure to begin, and 20 s a map, the maps that a test may take beside its
    // own among them. On 7 and 8 Dec 2026 a test of five took
    // 9 to 20 s at the desktop's size and 13 to 23 s at the phone's, on a busy machine at four workers; in the
    // workflow the one test of all the maps took 0.8 to 1.3 times what it took on that machine, when twenty birds
    // had the part.
    test.setTimeout(40_000 + (birds.length + MORE_MAPS_AT_MOST) * 20_000)
    await visitor(context, baseURL)
    const { coast, areas } = landsOf()
    const width = await tallWindow(page)
    const shots = mkdtempSync(join(tmpdir(), 'bird-side-maps-'))
    const picture = async ({ id, name, slug }: typeof birds[number], first: boolean) => {
      if (!first) {
        await goOnTo(page, id)
        await expect(side(page).locator(`svg[id="map-${slug}"]`), `${name}: the part is this bird's`).toBeAttached()
        await expect(side(page).locator('#sources')).toBeAttached()
        await rangeFirst(page)
      } else await open(page, id)
      await allArrives(page)
      await side(page).locator('svg.rangemap:not(.seenmap)').scrollIntoViewIfNeeded()
      const lines = await mapLines(page)
      expect(lines.paths, `${name}: the paths of the map`).toBe(coast + areas)
      expect(lines.coast, `${name}: the coast is drawn with its line`).toBe(coast)
      expect(lines.others, `${name}: paths that are not the coast and have a stroke`).toEqual([])
      expect(lines.smoothed, `${name}: fills that are smoothed, so that a seam can show`).toEqual([])
      expect(lines.outlined, `${name}: a line around a group of the map`).toBe(0)

      await mapPicture(page, shots, `${slug}.${width}`)
    }
    for (const [n, bird] of birds.entries()) await picture(bird, !n)

    // No pixel of another colour than it must have, by the build's own measure.
    let measured = measure(shots)
    // Under a floor with no pixel wrong: the maps that follow the test's own in the index (after the last, the first)
    // are taken into the measure, one at a time, until the floors are met for all of them together.
    const taken = [...birds]
    const short = () => measured.sum.along_edges <= 300 * taken.length || measured.sum.within <= 20_000 * taken.length
    while (short() && !measured.lines.some(line => line.wrong) && taken.length < birds.length + MORE_MAPS_AT_MOST) {
      const next = WITH_A_MAP[(WITH_A_MAP.indexOf(taken.at(-1)) + 1) % WITH_A_MAP.length]
      if (taken.includes(next)) break
      await picture(next, false)
      taken.push(next)
      measured = measure(shots)
    }
    rmSync(shots, { recursive: true, force: true })
    const together = taken.length > birds.length ? `${which}, with ${taken.slice(birds.length).map(bird => bird.name).join(' and ')} after them,` : which
    expect(measured.lines.filter(line => line.wrong).map(line => line.words), 'maps with a pixel of another colour').toEqual([])
    expect(measured.sum.pictures, `the pictures the measure read, of ${together}`).toBe(taken.length)
    expect(measured.sum.along_edges, `pixels compared along the edges, in the maps of ${together} together`)
      .toBeGreaterThan(300 * taken.length)
    expect(measured.sum.within, `pixels compared away from the edges, in the maps of ${together} together`)
      .toBeGreaterThan(20_000 * taken.length)
    expect(measured.passed, 'the measure passes').toBe(true)
  })
}

// The measure sees what the site draws: with the land of one map a shade off its colour, it says so. (A shade
// of the land, and no line: a map with a border is drawn nowhere, not for a test either.)
test('the measure of the map’s seams says so when the land of a map is a shade off its colour', async ({ page, context, baseURL }) => {
  // On 7 Dec 2026 the test took 3 to 5 s on a busy machine.
  test.setTimeout(60_000)
  await visitor(context, baseURL)
  await tallWindow(page)
  // A bird that is named, and not the last of the index: a batch gives the index another last bird, and on a map
  // that is mostly sea a land a shade off is fewer pixels than this test asks for (the Silvereye's: 676).
  const { id, slug } = THREE[0]
  await open(page, id)
  await allArrives(page)
  await side(page).locator('svg.rangemap:not(.seenmap)').evaluate((svg: SVGElement) => svg.style.setProperty('--map-land', '#e4e1d4'))
  await twoFrames(page)
  const shots = mkdtempSync(join(tmpdir(), 'bird-side-maps-'))
  await mapPicture(page, shots, `${slug}.off`)
  const off = measure(shots)
  rmSync(shots, { recursive: true, force: true })
  expect(off.passed).toBe(false)
  expect(off.sum.wrong, 'pixels of another colour, with the land a shade off').toBeGreaterThan(1000)
})

// The look at a map's lines sees what the site draws too: an area that is given a stroke is found. It is asked
// of the styles alone, with nothing drawn: the stroke is as clear as glass.
test('the look at the map’s lines finds an area that is given a stroke', async ({ page, context, baseURL }) => {
  await visitor(context, baseURL)
  await open(page, THREE[0].id)
  await allArrives(page)
  expect((await mapLines(page)).others).toEqual([])
  await side(page).locator('svg.rangemap:not(.seenmap) g.rm-b path:not(.coast path)').first()
    .evaluate((area: SVGElement) => { area.style.stroke = 'transparent'; area.style.strokeWidth = '1px' })
  expect((await mapLines(page)).others.length, 'areas with a stroke').toBe(1)
})

// ---- another language ----

// A language can have texts of the part (a pages memory, built into a file a bird: bird-texts.spec.ts shows a part
// in such a language, a made-up one). This test is about a language that has none, which today is every language of
// the site. So that it stays about that on the day German gets its texts, the language's file is answered here without
// the list of the birds whose part has a file: to the site, German then has texts of no bird.
test('in a language of the site that has no texts of the part, the part stays English, marked so for a screen reader, and its fixed words follow a translation', async ({
  page, context, baseURL, guard,
}) => {
  await visitor(context, baseURL, false, 'de')
  // A translator's row for two of the part's fixed words, and for a title of the bird's own page, which is no
  // fixed word. The language's file is held back until the part is drawn: on a card's own address it can come last.
  let arrive = () => {}
  const held = new Promise<void>(done => { arrive = done })
  await page.route('**/assets/data/i18n/de.json', async route => {
    const answer = await fromOwnServer(route)
    if (!answer) return
    const file = await answer.json()
    const title = await side(page).locator('#lead h2').textContent()
    Object.assign(file.other, { Close: { Translated: 'Schließen' }, Range: { Translated: 'Verbreitung' }, [title]: { Translated: 'NICHT' } })
    delete file.parameters?.['Translated bird pages']
    await held
    await route.fulfill({ response: answer, json: file })
  })
  const { id, slug } = THREE[0]
  await page.goto(`card/${id}`, { waitUntil: 'commit' })
  await expect(side(page).locator('#sources')).toBeAttached()
  await expect(side(page).locator('#range h2')).toHaveText('Range')
  await expect(side(page).locator('[popover] button.shut').first()).toHaveText('Close')
  const title = await side(page).locator('#lead h2').textContent()
  expect(title.length).toBeGreaterThan(10)
  arrive()
  // Above the part the page speaks German.
  await expect(page.locator('.card-page .sheet .head .name')).toHaveText('Trompeterschwan')
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(side(page)).toHaveAttribute('lang', 'en')
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('de')
  // The fixed words follow the language's file, also when it arrived after the part was drawn.
  await expect(side(page).locator('#range h2')).toHaveText('Verbreitung')
  await expect(side(page).locator('.sx-jump a[href$="#range"]')).toHaveText('Verbreitung')
  await expect(side(page).locator('[popover] button.shut').first()).toHaveText('Schließen')
  // The statements and the titles are the page's own and stay as they were passed.
  const statements = await side(page).locator('[data-fact]').evaluateAll(all => all.map(el => el.textContent.replace(/\s+/g, ' ').trim()))
  const lines = new Set(table(`scripts/bird-side/record/facts/${slug}.tsv`).map(row => row.shown.replace(/\s+/g, ' ').trim()))
  expect(statements.filter(text => !lines.has(text))).toEqual([])
  await expect(side(page).locator('#lead h2')).toHaveText(title)
  // Nothing of the part says another language but a fixed word the language has, the part has no mark of a
  // translation at its head, and no file of texts was asked for.
  // (The line the site puts after the part is no text of the part: it says its own language once the language has its words.)
  const marked = await side(page).locator('[lang]').evaluateAll(all => all
    .filter(el => !el.hasAttribute('data-label') && !el.closest('app-correct-page'))
    .map(el => el.outerHTML.slice(0, 80)))
  expect(marked).toEqual([])
  await expect(side(page).locator('app-bird-texts-note')).toHaveCount(0)
  await page.waitForLoadState('networkidle')
  expect(guard.requests.filter(url => /\/bird-texts\//.test(url))).toEqual([])
  expect(await layoutFaults(page)).toEqual([])
})

// ---- the theme ----

// The site has one theme, a light one. The pages were made with a dark one as well; its rules are not
// in the style sheet the site serves (test/bird-side.test.mjs plants them and the check refuses them).
// So a visitor whose device asks for dark gets the part as light as the page around it.
test('on a device that asks for a dark page the part is as light as the page around it', async ({ page, context, baseURL }) => {
  await visitor(context, baseURL)
  const { id } = THREE[2]
  await open(page, id)
  await allArrives(page)
  const colours = () => page.evaluate(() => {
    const of = (selector: string) => getComputedStyle(document.querySelector(selector))
    return {
      // The paper the part stands on is its container's: the sheet around the containers has no ground of its own.
      paper: of('.card-page #page-bird').backgroundColor, text: of('app-bird-side [data-fact]').color,
      sea: of('app-bird-side svg.rangemap:not(.seenmap)').backgroundColor, land: of('app-bird-side svg.rangemap:not(.seenmap) .coast path').fill,
    }
  })
  const light = await drawn(page, 'app-bird-side main.bird')
  const lightColours = await colours()
  const boxes = await side(page).locator('[popover]').evaluateAll(all => all.map(box => box.id))
  await showBox(page, boxes[0])
  const lightBox = await drawn(page, `[id="${boxes[0]}"]`)
  await hideBox(page, boxes[0])

  await page.emulateMedia({ colorScheme: 'dark' })
  await twoFrames(page)
  expect(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), 'the device asks for dark').toBe(true)
  expect(differences(await drawn(page, 'app-bird-side main.bird'), light, 'in the light')).toEqual([])
  expect(await colours()).toEqual(lightColours)
  await showBox(page, boxes[0])
  expect(differences(await drawn(page, `[id="${boxes[0]}"]`), lightBox, 'in the light')).toEqual([])
  await hideBox(page, boxes[0])
  // Light: the text is darker than the paper it stands on.
  const sum = (css: string) => css.match(/[\d.]+/g).slice(0, 3).reduce((all, n) => all + Number(n), 0)
  expect(sum(lightColours.paper)).toBeGreaterThan(600)
  expect(sum(lightColours.text)).toBeLessThan(300)
})

// ---- the markup ----

// A bird's part reaches the page as markup. The app reads it into a document of its own and holds it
// to its lists before anything is moved into the page (bird-side-markup.ts; the lists are the check's).
// Three things that run a script, planted in the file a page is given: the page is the page without
// the part, and nothing ran.
test('a file with a script, a handler or a link that runs one is refused whole, and nothing of it runs', async ({
  page, context, baseURL, guard,
}) => {
  await visitor(context, baseURL)
  guard.maySay.push(/The part about the bird was not drawn/)
  const { id, name } = THREE[2]
  const planted = [
    ['<script>window.ran = 1</script>', /an element the pages are not made of: <script>/],
    ['<p onclick="window.ran = 1">It sings.</p><img onerror="window.ran = 1" data-figure="none">', /a handler: on(click|error)/],
    ['<a href="javascript:window.ran = 1">Read more</a>', /a link that is neither a place of the page nor an https address/],
  ] as const
  for (const [markup, why] of planted) {
    await page.unroute('**/assets/data/bird-side/*.json')
    await page.route('**/assets/data/bird-side/*.json', async route => {
      const answer = await fromOwnServer(route)
      if (!answer) return
      const file = await answer.json()
      file.part = file.part.replace('</h2>', `</h2>${markup}`)
      await route.fulfill({ response: answer, json: file })
    })
    const said: string[] = []
    page.on('console', message => { if (message.type() === 'error') said.push(message.text()) })
    await page.goto(`card/${id}`)
    await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(name)
    await expect.poll(() => said.join('\n')).toMatch(why)
    await expect(page.locator('.card-page.arriving')).toHaveCount(0)
    expect(await side(page).evaluate(part => part.childNodes.length), 'nothing of the part is in the page').toBe(0)
    expect(await page.evaluate(() => (window as unknown as { ran?: number }).ran)).toBeUndefined()
    // The page is the page of the card, whole.
    await expect(page.locator('.card-page .sheet .rulings, .card-page .sheet .how').first()).toBeVisible()
  }
})

// ---- the fonts ----

// The fonts are files of the site, and a visitor pays for each. The part is set in the faces the page
// has loaded already, and a sign that those lack is in one of three small files of the pages' own
// (src/assets/fonts/README.md). No text of the part is left to a font of the visitor's device.
const SIGNS = /^bird-side-signs-[abc]\.otf$/

/**
 * The signs of the part that a font of the visitor's device draws, which is none: a font of the site's is
 * found for every one. The browser is asked which fonts drew a text. A part has some thousands of texts, so
 * it is asked for one text for each way the part sets text (a list of faces, a weight, a slope, capitals),
 * which holds every sign the part sets that way, the space that does not break among them.
 */
async function deviceFonts(page: Page, context: BrowserContext) {
  const ways = await side(page).evaluate(part => {
    const SET = ['fontFamily', 'fontWeight', 'fontStyle', 'fontStretch', 'fontVariantCaps', 'fontFeatureSettings', 'textTransform'] as const
    const ways = new Map<string, { set: string[], signs: Set<string> }>()
    const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      // The words of a map are for a screen reader: they are drawn nowhere.
      if (!node.textContent.trim() || node.parentElement.closest('svg, [data-font-probes]')) continue
      const style = getComputedStyle(node.parentElement)
      const set = SET.map(property => style[property])
      const way = ways.get(set.join('|')) ?? { set, signs: new Set<string>() }
      ways.set(set.join('|'), way)
      for (const sign of node.textContent) if (sign.trim() || sign === '\u00a0') way.signs.add(sign)
    }
    part.querySelector('[data-font-probes]')?.remove()
    const probes = part.appendChild(document.createElement('div'))
    probes.setAttribute('data-font-probes', '')
    for (const { set, signs } of ways.values()) {
      const probe = probes.appendChild(document.createElement('p'))
      SET.forEach((property, k) => { probe.style[property] = set[k] })
      probe.setAttribute('data-font-probe', set.join(' | '))
      probe.textContent = [...signs].sort().join('')
    }
    return ways.size
  })
  // Five ways are on every page: the small capitals over a part, the plain text, a heading, the small "i" and a
  // statement. A page with a figure, a word set apart, a book's title or a book's words has more, and most do.
  expect(ways, 'the ways the part sets text').toBeGreaterThanOrEqual(5)
  // A probe can ask for a file of signs that nothing laid out has asked for yet: a box that was never opened holds such a sign.
  await twoFrames(page)
  await page.evaluate(() => document.fonts.ready)
  await twoFrames(page)
  const cdp = await context.newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const ask = async (selector: string) => {
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
    return Promise.all(nodeIds.map(async nodeId => {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
      const { attributes } = await cdp.send('DOM.getAttributes', { nodeId })
      return { way: attributes[attributes.indexOf('data-font-probe') + 1], device: fonts.filter(font => !font.isCustomFont), drawn: fonts.length }
    }))
  }
  const probes = await ask('app-bird-side [data-font-probe]')
  expect(probes.length).toBe(ways)
  expect(probes.filter(probe => !probe.drawn).map(probe => probe.way), 'probes that no font drew').toEqual([])
  const left: string[] = []
  if (probes.some(probe => probe.device.length)) {
    // Which signs: each sign of such a probe by itself.
    await side(page).evaluate(part => {
      for (const probe of Array.from(part.querySelectorAll<HTMLElement>('[data-font-probe]'))) {
        const signs = [...probe.textContent]
        probe.textContent = ''
        for (const sign of signs) {
          const one = probe.appendChild(document.createElement('span'))
          const code = sign.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')
          one.setAttribute('data-font-probe', `U+${code} “${sign}” set in ${probe.style.fontFamily}`)
          one.textContent = sign
        }
      }
    })
    for (const sign of await ask('app-bird-side [data-font-probe] > [data-font-probe]'))
      if (sign.device.length) left.push(`${sign.way}: drawn by ${sign.device.map(font => font.familyName).join(', ')}`)
  }
  await cdp.detach()
  await side(page).evaluate(part => part.querySelector('[data-font-probes]')?.remove())
  return left
}

test('the part asks for no font but its signs’, and no text of it is drawn by a font of the device', async ({
  page, context, baseURL, guard, isMobile,
}) => {
  test.skip(isMobile, 'the faces are the same on a phone')
  test.setTimeout(300_000)
  await visitor(context, baseURL)
  const fonts = () => [...new Set(guard.requests.filter(url => /\.(woff2?|otf|ttf)$/.test(url)).map(url => url.split('/').pop()))].sort()
  // The same page when the part's file cannot be had is the page without the part. A bird that has a map of
  // recorded sightings would then end its page with that map alone, in the part's own element, so for that load
  // the list of sightings names no bird: what the part asks for is counted from a page that has nothing of it,
  // and the frame of the two maps is counted with the part.
  let held = false
  guard.mayFail.push(/\/assets\/data\/bird-side\//)
  await page.route('**/assets/data/bird-side/*.json', route => held ? route.abort() : route.continue())
  await page.route('**/assets/data/bird-sightings/index.json', route => held ? route.fulfill({ json: { about: '', birds: {} } }) : route.continue())

  const asked: string[] = []
  // The falcon's page has signs of old books that the three others have not.
  for (const { id, name } of [...THREE, the('peregrine-falcon')]) {
    held = true
    guard.requests.length = 0
    await page.goto(`card/${id}`)
    await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(name)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await expect(side(page)).toHaveCount(0)
    const without = fonts()

    held = false
    guard.requests.length = 0
    await open(page, id)
    await allArrives(page)
    // Every box is laid out, as if all were open one under the other: a text that is not laid out asks for no font.
    await page.addStyleTag({ content: 'app-bird-side [popover] { display: block !important; position: static !important }' })
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    const withIt = fonts()
    expect(without.length, `${name}: the page loads fonts`).toBeGreaterThan(3)
    const own = withIt.filter(font => !without.includes(font))
    expect(own.filter(font => !SIGNS.test(font)), `${name}: fonts asked for by the part alone`).toEqual([])
    asked.push(...own)

    expect(await deviceFonts(page, context), `${name}: signs of the part that a font of the device drew`).toEqual([])
  }
  expect(asked.length, 'a page that has such signs asks for their font').toBeGreaterThan(0)
  // The look finds a sign that no font of the site has: a snowman, in a statement.
  await side(page).locator('[data-fact]').first().evaluate(statement => statement.append('\u2603'))
  expect((await deviceFonts(page, context)).join('\n')).toMatch(/^U\+2603 “\u2603” set in [^\n]+: drawn by [^\n]+$/)
})

// A bird without the part that has a map of its recorded sightings ends its page with that map, in the part's
// element, and asks for the part's style sheet and the lands (e2e/sightings-maps.spec.ts holds that page). So the
// card here is one that has neither: the first, by the card data, that is on neither list. Where every card without
// the part has a map of its sightings, it is the first card without the part, opened for a visitor to a site whose
// list of sightings names no bird (`withoutSightings()`): its page then has neither. Where no card of the build is
// without the part, the test skips itself and says so.
test('a bird without the part and without a map of its sightings has the page it always had, and asks for nothing of the part', async ({
  page, context, baseURL, guard,
}) => {
  await visitor(context, baseURL)
  const withoutThePart = CARDS.filter(card => !BIRDS.some(bird => bird.id === card.id) && card.id > 2)
  const other = withoutThePart.find(card => !(card['Scientific name'] in SEEN)) ?? withoutThePart[0]
  test.skip(!other, 'not tried: no card of this build is without the part "The bird"')
  expect(other, 'a card that has not the part').toBeDefined()
  if (other['Scientific name'] in SEEN) await withoutSightings(context)
  await page.goto(`card/${other.id}`)
  await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(other['Common name'])
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await page.waitForLoadState('networkidle')
  // To the end of the page, where the part would be.
  await page.locator('.card-page').evaluate(scroller => scroller.scrollTo(0, scroller.scrollHeight))
  await page.waitForLoadState('networkidle')

  await expect(side(page)).toHaveCount(0)
  const parts = await page.locator('.card-page .sheet > *, .card-page .sheet > .box > *').evaluateAll(parts => parts.map(part => part.localName))
  expect(parts.length).toBeGreaterThan(2)
  expect(parts.filter(name => /bird-side/.test(name))).toEqual([])
  expect(guard.requests.filter(url => /bird-side|map-base|part\.css/.test(url)), 'nothing of the part is asked for').toEqual([])
  const sheets = await page.evaluate(() => Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map(link => link.getAttribute('href')))
  expect(sheets.filter(address => /bird-side/.test(address))).toEqual([])
})

// ---- on paper ----

test('on paper a page with the part runs over as many sheets as it needs, with every picture and the map’s lands', async ({
  page, context, baseURL, isMobile,
}) => {
  test.skip(isMobile, 'paper has one width')
  await visitor(context, baseURL)
  const { id } = THREE[0]
  await open(page, id)
  const tall = () => page.evaluate(() => {
    const scroller = document.querySelector('.card-page')
    return {
      whole: scroller.scrollHeight, shown: scroller.clientHeight, scrolls: getComputedStyle(scroller).overflowY,
      pinned: getComputedStyle(document.documentElement).position,
    }
  })
  // On a screen the page is a window's height and scrolls, with the list pinned behind it.
  const screen = await tall()
  expect(screen.whole).toBeGreaterThan(screen.shown)
  expect(screen.pinned).toBe('fixed')

  // For paper everything is asked for at once, when the browser says that the page is about to be printed:
  // the pictures and the lands of the map, which are far down the page and were not asked for yet.
  const pictures = side(page).locator('img[data-figure]')
  expect(await pictures.evaluateAll((all: HTMLImageElement[]) => all.filter(picture => picture.hasAttribute('src')).length)).toBe(0)
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  const arrived = (all: HTMLImageElement[]) => all.every(picture => picture.complete && picture.naturalWidth > 0)
  await expect.poll(() => pictures.evaluateAll(arrived)).toBe(true)
  await expect.poll(() => side(page).locator('svg.rangemap:not(.seenmap) g.rm-b path').count()).toBeGreaterThan(100)
  expect(await page.locator('.card-page').evaluate(scroller => scroller.scrollTop), 'the page was not scrolled for it').toBe(0)

  // And nothing is left to scroll: the page is as tall as all of it, so a printer has all of it.
  await page.emulateMedia({ media: 'print' })
  const paper = await tall()
  expect(paper.whole).toBe(paper.shown)
  // A box that scrolls is not cut at the end of a sheet, so the page must not be one on paper.
  expect(paper.scrolls).toBe('visible')
  expect(paper.pinned).toBe('static')
  await expect(page.locator('.card-page .page-bar')).toBeHidden()
  // What paper cannot do is left out: the small "i" and the row of names that lead to the parts.
  await expect(side(page).locator('button.i').first()).toBeHidden()
  await expect(side(page).locator('.sx-jump')).toBeHidden()
  // What must stay whole on one sheet says so.
  const whole = side(page).locator('main figure, main li, main p')
  expect(await whole.count()).toBeGreaterThan(50)
  expect(await whole.evaluateAll(all => all.filter(el => getComputedStyle(el).breakInside !== 'avoid').length)).toBe(0)
})

// ---- under a historical plate ----

// The historical plates are a choice of "Bird display" (e2e/plates.spec.ts holds them). Whatever a
// visitor has chosen there, a bird's plate is on its page, in the container "Bird": from 860px in a column of its
// own beside the fan art, and below that after the fan art, where the part then stands under it. The plate's credit
// is in a file that is fetched with the first plate a visitor is shown, so on a card's own address it
// arrives after the page is drawn. A page waits for it before it shows itself, for as long as it waits for
// anything, and a page that is shown with its credit holds no room for it (e2e/credits-gap.spec.ts). These tests
// hold the page that had to be shown without its credit: where something stands under the plate, the room of
// the credit has to be there before the credit is, or everything under it moves down as far as the credit is
// tall. Such a page holds that room from 860px in the plate's column. Below 860px it holds it where it
// goes on with the part: the room of a bird's plate in its column,
// which is enough for a credit that is nowhere narrower than on a screen 320px wide. Some of a credit's
// words follow the language and take more lines in one than in another, so the narrowest credit
// there is, on a screen 320px wide, is also held to its room in every language of the site.

/**
 * A visitor who has chosen the plates, and the file of credits held back until `arrive()` lets it go: past the
 * three seconds a page waits for it, so that the page is shown without its credit.
 */
async function plateWithLateCredit(page: Page, context: BrowserContext, baseURL: string) {
  const { hostname } = new URL(baseURL)
  const cookie = (name: string, value: string) => context.addCookies([{ name, value, domain: hostname, path: '/wingsearch' }])
  await cookie('consent', 'denied')
  await cookie('assetPack', 'plates')
  const file = { held: false, arrive: () => {} }
  await page.route(/\/assets\/data\/plates\.json$/, async route => {
    await new Promise<void>(done => { file.arrive = done; file.held = true })
    file.held = false
    await route.continue()
  })
  const plate = page.locator('.card-page .sheet app-page-plate')
  /** Where every part of the sheet begins, from the sheet's own top, and the plate's credit: its room, its lines, its width. */
    const sheet = () => page.locator('.card-page article.sheet').evaluate((paper, partsOfAPage) => {
    const top = paper.getBoundingClientRect().top
    const tenth = (n: number) => Math.round(n * 10) / 10
    const caption = paper.querySelector('app-page-plate figcaption')
    const box = caption.getBoundingClientRect()
    const frame = paper.querySelector('app-page-plate .frame').getBoundingClientRect()
    const part = paper.querySelector('app-bird-side').getBoundingClientRect()
    return {
      // The head, the two containers, and what each container holds.
      parts: Array.from(paper.querySelectorAll(partsOfAPage)).map(el => `${el.tagName.toLowerCase()} at ${tenth(el.getBoundingClientRect().top - top)}`),
      room: parseFloat(getComputedStyle(caption).minHeight) || 0,
      lines: tenth(Math.max(box.top, ...Array.from(caption.children).map(line => line.getBoundingClientRect().bottom)) - box.top),
      tall: tenth(box.height),
      wide: tenth(box.width),
      // The plate's place, the credit's place and the part, one under the other.
      apart: frame.bottom <= box.top + 0.5 && (box.bottom <= part.top + 0.5 || part.left >= box.right || part.bottom <= frame.top),
      // The part is no wider than it was made for, also where the sheet is wider.
      partWide: tenth(part.width),
    }
  }, PARTS_OF_A_PAGE)
  /** Loads the page of a bird and waits until it is complete but for the credit, which is still to come. */
  const without = async (id: number, width: number, height: number, language = 'en') => {
    await page.setViewportSize({ width, height })
    // The species links are asked for in the language the page is in, so their file having come
    // says that the page has its language: a language's own file arrives after the page is drawn.
    const links = page.waitForResponse(answer => answer.url().endsWith(`/assets/data/species/${language}.json`))
    await page.goto(`card/${id}`)
    await (await links).finished()
    // The page is complete but for the credit: the plate's place is there with no picture in it.
    await expect(side(page).locator('#sources')).toBeAttached()
    await expect(page.locator('.card-page .rail.links-pending')).toHaveCount(0)
    await expect(plate.locator('.frame')).toHaveCount(1)
    await expect(plate.locator('figcaption')).toBeEmpty()
    await expect(plate.locator('img')).toHaveCount(0)
    await expect.poll(() => file.held, 'the page has asked for the file of credits').toBe(true)
    // A page waits for its credit as long as it waits for anything, and then shows what it has: from there on it
    // holds the credit's room, and what the test reads is what a visitor sees before the credit comes.
    await expect(page.locator('.card-page.arriving'), 'the page shows itself without its credit once its limit has run out')
      .toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('.card-page.credit-late'), 'and says that its credit was late').toHaveCount(1)
    await page.evaluate(() => document.fonts.ready)
    await twoFrames(page)
  }
  /** Lets the file of credits go and waits for the credit under the plate. */
  const arrives = async () => {
    file.arrive()
    await expect(plate.locator('figcaption .credit')).not.toBeEmpty()
    await page.evaluate(() => document.fonts.ready)
    await twoFrames(page)
  }
  /** The page of a bird as it is while the credit is still to come, then with the credit. */
  const withAndWithout = async (id: number, width: number, height: number, language = 'en') => {
    await without(id, width, height, language)
    const before = await sheet()
    await arrives()
    return { before, after: await sheet() }
  }
  return { sheet, without, arrives, withAndWithout, inLanguage: (language: string) => cookie('language', language) }
}

// A test a bird: the birds are read from the files the site ships, so a bird that gets the part and has
// a plate adds a test, and no test gets longer.
//
// A bird's page is loaded once, with the file of credits held back, and is looked at at every width
// before the credit and after it: the window is made each size in turn (e2e/open-page.ts says what
// was measured of a page whose window changes against a page that is loaded at that size). The
// credit itself arrives once, at one of the widths, which is another from bird to bird, so every
// width has birds whose credit arrives there.
const WIDTHS = {
  desktop: [[761, 800], [859, 800], [860, 800], [1000, 800], [1280, 800], [1440, 800]],
  phone: [[320, 640], [390, 844], [760, 900]],
}
for (const [n, { id, name, hummingbird }] of WITH_PLATE.entries()) {
  const moves = `nothing under the plate of a bird’s page moves when the plate’s credit arrives (${name})`
  test(`with the historical plates chosen, ${moves}`, async ({ page, context, baseURL, isMobile }) => {
    const widths = isMobile ? WIDTHS.phone : WIDTHS.desktop
    // The plate's own column is there from 860px, which a phone's widths do not have.
    const looks = isMobile ? [[860, 800], ...widths] : widths
    // 20 s for the one load and the credit's arrival, and a second a look, of which each width has two. On
    // 7 Dec 2026 a bird took 3 to 5 s on a busy machine; a load took 1.5 s there and a window made another size
    // 0.1 s. In the workflow the test of all the birds took 0.9 to 1.6 times what it took on that machine.
    // Since 13 Dec 2026 a bird takes three seconds more: the page waits that long for its credit before it shows itself.
    test.setTimeout(25_000 + looks.length * 2 * 1_000)
    expect(WITH_PLATE.length, 'birds that have a plate and the part').toBeGreaterThanOrEqual(2)
    const { sheet, without, arrives } = await plateWithLateCredit(page, context, baseURL)
    type Sheet = Awaited<ReturnType<typeof sheet>>
    const [arrivesAt, tall] = widths[n % widths.length]
    await without(id, arrivesAt, tall)
    const before = new Map<number, Sheet>([[arrivesAt, await sheet()]])
    for (const [width, height] of looks.filter(([width]) => width !== arrivesAt)) {
      await resizeTo(page, width, height)
      before.set(width, await sheet())
    }
    // Back at the width the page was loaded at, it is the page that was loaded.
    await resizeTo(page, arrivesAt, tall)
    expect(await sheet(), `${name} at ${arrivesAt}px: the page before the credit, with its window made other sizes and this size again`)
      .toEqual(before.get(arrivesAt))
    await arrives()
    const after = new Map<number, Sheet>([[arrivesAt, await sheet()]])
    for (const [width, height] of looks.filter(([width]) => width !== arrivesAt)) {
      await resizeTo(page, width, height)
      after.set(width, await sheet())
    }
    // The plate's own column, from 860px: the room the page holds there, and how wide the credit is.
    const column = after.get(860)
    expect(column.room, `${name}: the room held for the credit in the plate's narrowest column`).toBeGreaterThan(100)
    for (const [width] of widths) {
      const at = `${name} at ${width}px${width === arrivesAt ? ', where the credit arrived' : ''}`
      expect(after.get(width).parts, `${at}: where the parts of the page begin once the credit is there`).toEqual(before.get(width).parts)
      expect(before.get(width).apart && after.get(width).apart, `${at}: the plate, its credit and the part stand clear of each other`)
        .toBe(true)
      expect(after.get(width).lines, `${at}: the credit is no taller than the room held for it`)
        .toBeLessThanOrEqual(after.get(width).room + 0.5)
      expect(after.get(width).partWide, `${at}: the part is no wider than a passed page’s`).toBeLessThanOrEqual(1064)
      if (width < 860) {
        // What makes that room enough for every credit: the credit is no narrower here than on a screen 320px wide,
        // where the test of every language holds every credit to this room.
        // A hummingbird's page holds less in the plate's column than a bird's, its credit having no sentence about a beak, and
        // under 860px the one rule for a page that goes on under its plate holds the bird's room on it too.
        if (hummingbird) {
          expect(after.get(width).room, `${at}: the room held is the room of the narrowest column of a bird’s plate`).toBe(ROOM_UNDER_A_PLATE)
          expect(column.room, `${at}: which is no less than the room of the plate’s own narrowest column`).toBeLessThanOrEqual(ROOM_UNDER_A_PLATE)
        } else expect(after.get(width).room, `${at}: the room held is the room of the plate's narrowest column`).toBe(column.room)
        expect(after.get(width).wide, `${at}: the credit is at least as wide as on the narrowest screen`).toBeGreaterThanOrEqual(NARROWEST_CREDIT)
      }
    }
  })
}

// The same in every other language of the site, where the credit is narrowest of all: on a screen
// 320px wide. From 761px a credit under a plate is 330px wide, wider than there and wider than in
// the plate's own column, where e2e/plates.spec.ts holds the longest credits in every language.
// A test for a language and every twenty birds that have a plate, so a language more or twenty birds
// more are tests more, and no test gets longer.
//
// The file of credits is fetched once a visit, so a visit has one credit that arrives late: that of
// the bird whose page it loads. A test loads one of its birds, another from language to language,
// and looks at its page before the credit and after it. The page then goes on to every other bird of
// the test (e2e/open-page.ts), where the credit is there with the page, so that the page holds no room
// for it. Of those the test holds what decides whether anything would move on a page that is shown
// without its credit: the credit's lines are no taller than the room the loaded page held while its
// credit was still to come. And it holds what such a page is: no room held, and the credit's box as
// tall as its lines.
const PLATES_A_TEST = 20
for (const [n, language] of OTHER_LANGUAGES.entries()) {
  for (let first = 0; first < WITH_PLATE.length; first += PLATES_A_TEST) {
    const birds = WITH_PLATE.slice(first, first + PLATES_A_TEST)
    const which = birds.length > 1 ? `${birds[0].name} to ${birds.at(-1).name}` : birds[0].name
    const inside = 'the credit of a plate that the part follows is inside the room held for it, and nothing moves'
    test(`in another language, ${inside} (${language}, ${which})`, async ({ page, context, baseURL, isMobile }) => {
      test.skip(!isMobile, 'a phone: the narrowest credit is on its narrowest screen')
      // 20 s for the one load and the credit's arrival, and 2 s a bird. On 7 and 8 Dec 2026 a test of twenty birds
      // took 7 to 12 s on a busy machine; a load took 1.5 s there and a page that goes on to the next bird half a second
      // with what is waited for. In the workflow the test of every language took 0.9 to 1.4 times what it took on
      // that machine, while it was one test. Since 13 Dec 2026 the loaded page takes three seconds more: it waits
      // that long for its credit before it shows itself.
      test.setTimeout(25_000 + birds.length * 2_000)
      // The tests of the widths are a test a bird, and would be none without a bird.
      expect(WITH_PLATE.length, 'birds that have a plate and the part').toBeGreaterThanOrEqual(2)
      const { sheet, withAndWithout, inLanguage } = await plateWithLateCredit(page, context, baseURL)
      await inLanguage(language)
      const loaded = birds[n % birds.length]
      const { before, after } = await withAndWithout(loaded.id, 320, 640, language)
      const late = `${loaded.name} at 320px in ${language}, where the credit arrived`
      expect(before.room, `${late}: the room held while the credit is still to come`).toBeGreaterThan(100)
      expect(before.tall, `${late}: the empty place of the credit is as tall as the room held for it`).toBe(before.room)
      // Every bird of the test is looked at before the test says what it found, so that it names them all.
      expect.soft(after.parts, `${late}: where the parts of the page begin once the credit is there`).toEqual(before.parts)
      const found: string[] = []
      const inRoom = (at: string, credit: typeof after, shownWithout = false) => {
        // The page that was shown without its credit holds the room; a page that is shown with it holds none.
        const room = shownWithout ? before.room : 0
        if (credit.room !== room)
          found.push(`${at}: a room of ${credit.room}px, where a page holds ${before.room}px before its credit comes and none under a credit it is shown with`)
        else if (credit.lines > before.room + 0.5 || Math.abs(credit.tall - Math.max(credit.lines, room)) > 0.5)
          found.push(`${at}: a credit ${credit.lines}px tall, in a box ${credit.tall}px tall, in a room of ${credit.room}px, where a page holds ${before.room}px before its credit comes`)
        if (!credit.apart) found.push(`${at}: the plate, its credit and the part do not stand clear of each other`)
      }
      inRoom(late, after, true)
      for (const { id, name, slug } of birds.filter(bird => bird !== loaded)) {
        await goOnTo(page, id, { plate: true })
        await expect(side(page).locator(`[id^="p-${slug}-"]`).first(), `${name}: the part is this bird’s`).toBeAttached()
        await expect(side(page).locator('#sources')).toBeAttached()
        await page.evaluate(() => document.fonts.ready)
        await twoFrames(page)
        inRoom(`${name} at 320px in ${language}`, await sheet())
      }
      expect(found, 'credits that are taller than the room a page holds for them before they come, or pages that hold another room').toEqual([])
    })
  }
}

// ---- the page is shown once, whole ----

// A card's page holds back what its sheet holds until the card's symbols and the page's fonts are
// here, and then shows it as it will stay (`holdUntilWhole()` in bird-card-detail.component.ts). The
// page's own tests of that (e2e/card-page.spec.ts) open no bird that has this part. The part is
// a part of the sheet whose file is asked for when the page opens, so it comes at one of two
// moments, and each is held here, with the historical plates chosen and not.
//
// - While the page is still held back. Then nothing of the part may be drawn before the rest of
//   the sheet is: the page writes down, frame by frame, whether it is held back, whether the part
//   is in the document and how many of the part's elements are drawn.
// - After the page is shown. The part's place cannot be held for it, as the place of the species
//   links is: how tall the part is, is in the file. It is the last part of the sheet, so nothing
//   has to move for it. Every element that was drawn before the part came is compared with itself
//   after: none may be at another place or of another width, and none shorter. What may be taller
//   is the sheet with its container "Bird", which end later, and under 860px the plate with its credit on a page that
//   had to be shown before the credit came, whose room the page holds once the part is under it (the last rules of
//   bird-card-detail.component.scss). What may be shorter is the plate with its credit from 860px, on a page
//   that was shown with its credit: the plate's column held the credit's room while nothing stood under the
//   plate, and gives it up once the part does. And the browser may report no layout shift inside the page.
//
// The third moment, a plate's credit that arrives after the page is shown with the part, is the
// test above this section.

/** Answers the requests for an address only when let go, and all that were waiting then together. */
async function holdBack(page: Page, address: string | RegExp) {
  let waiting: (() => void)[] | null = null
  await page.route(address, async route => {
    if (waiting) await new Promise<void>(done => waiting.push(done))
    await route.continue()
  })
  return {
    hold: () => { waiting = [] },
    letGo: () => {
      waiting?.forEach(done => done())
      waiting = null
    },
  }
}

/** One frame of a card's page: whether the page is held back, whether the part is in it, how many of its elements are drawn. */
type SideFrame = { held: boolean, side: boolean, drawn: number }
const sideFrames = (page: Page) => page.evaluate(() => (window as unknown as { sideFrames: SideFrame[] }).sideFrames)

/** Runs in the page before anything of it does, and writes every frame of a card's page down as `window.sideFrames`. */
const watchTheSide = () => {
  const frames: SideFrame[] = []
  Object.assign(window, { sideFrames: frames })
  const look = () => {
    const page = document.querySelector('.card-page')
    if (page) {
      const part = page.querySelector('app-bird-side')
      const filled = !!part?.firstElementChild
      frames.push({
        held: page.classList.contains('arriving'),
        side: filled,
        drawn: !filled ? 0
          : [part, ...Array.from(part.querySelectorAll('main *'))].filter(el => el.checkVisibility({ visibilityProperty: true })).length,
      })
    }
    if (frames.length < 900) requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

/** The three birds, and the one of them that has a plate once more with the historical plates chosen. */
const VISITS = [...THREE.map(bird => ({ ...bird, plates: false })), { ...THREE[1], plates: true }]

test('while a page is held back for its symbols and its fonts, nothing of the part is drawn', async ({ page, context, baseURL }) => {
  test.setTimeout(180_000)
  await page.addInitScript(watchTheSide)
  const symbols = await holdBack(page, '**/assets/icons/png/**')
  const fonts = await holdBack(page, /\/media\/[^/]+\.(woff2?|otf|ttf)$/)
  for (const { id, name, plates } of VISITS) {
    await visitor(context, baseURL, plates)
    const at = `${name}${plates ? ', with the historical plates chosen' : ''}`
    const together = (frames: SideFrame[]) => frames.filter(frame => frame.held && frame.side)
    let frames: SideFrame[] = []
    // A page gives up waiting after three seconds and shows what it has. On a machine that is busy
    // enough the part's file can come later than that, and then the page is opened once more.
    for (let again = 0; again < 3 && !together(frames).length; again++) {
      symbols.hold()
      fonts.hold()
      // Not until `load`, which waits for the symbols.
      await page.goto(`card/${id}`, { waitUntil: 'commit' })
      await expect(side(page).locator('#sources')).toBeAttached()
      // Four frames with the part in the document, in which a part that did not wait would show itself.
      await page.waitForFunction(() => {
        const frames = (window as unknown as { sideFrames: { side: boolean }[] }).sideFrames
        const here = frames.findIndex(frame => frame.side)
        return here >= 0 && frames.length > here + 4
      })
      symbols.letGo()
      fonts.letGo()
      await expect(page.locator('.card-page.arriving')).toHaveCount(0)
      await twoFrames(page)
      frames = await sideFrames(page)
    }
    expect(together(frames).length, `${at}: frames in which the page was held back with the part in it`).toBeGreaterThan(0)
    expect(frames.filter(frame => frame.held && frame.drawn > 0).length,
      `${at}: frames in which something of the part was drawn while the page was held back`).toBe(0)
    // And the first frame that shows the page shows the part with it.
    expect(frames.find(frame => !frame.held && frame.side)?.drawn, `${at}: elements of the part drawn once the page is shown`).toBeGreaterThan(100)
  }
})

type Place = { element: number, what: string, kind: 'sheet' | 'box' | 'plate' | 'part' | '', x: number, y: number, width: number, height: number }

/** Every element of the open page that is drawn, with its place. An element keeps its number from one call to the next. */
const places = (page: Page): Promise<Place[]> => page.evaluate(() => {
  const kept = window as unknown as { sidePlaces?: Map<Element, number> }
  const numbers = kept.sidePlaces ??= new Map<Element, number>()
  return Array.from(document.querySelectorAll('.cdk-overlay-container *'))
    .filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.closest('svg.rangemap g'))
    .map(el => {
      if (!numbers.has(el)) numbers.set(el, numbers.size)
      const { x, y, width, height } = el.getBoundingClientRect()
      const kind = el.matches('.card-page > .sheet') ? 'sheet' as const
        : el.matches('.card-page > .sheet > .bird-box') ? 'box' as const
        : el.matches('app-page-plate, app-page-plate > figure, app-page-plate figcaption') ? 'plate' as const
          : el.closest('app-bird-side') ? 'part' as const : '' as const
      const classes = el.getAttribute('class') ?? ''
      return { element: numbers.get(el), what: `${el.tagName.toLowerCase()}.${classes}`, kind, x, y, width, height }
    })
    .filter(place => place.width > 0 || place.height > 0)
})

/** The places once they have stopped changing: two readings in a row that are the same. */
async function placesAtRest(page: Page) {
  await expect(page.locator('.card-page.arriving')).toHaveCount(0)
  await expect(page.locator('.card-page .rail.links-pending')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  // The dialog opens with an animation that scales it, and every place in it with it.
  await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => null))))
  let last = ''
  let found: Place[] = []
  await expect.poll(async () => {
    found = await places(page)
    const now = JSON.stringify(found)
    const same = now === last
    last = now
    return same
  }, 'the page comes to rest').toBe(true)
  return found
}

test('when the part arrives after its page is shown, nothing that was drawn is at another place', async ({ page, context, baseURL }) => {
  test.setTimeout(180_000)
  await page.addInitScript(watchThePage)
  const file = await holdBack(page, '**/assets/data/bird-side/*.json')
  const { width } = page.viewportSize()
  for (const { id, name, plates } of VISITS) {
    await visitor(context, baseURL, plates)
    const at = `${name}${plates ? ', with the historical plates chosen' : ''}`
    file.hold()
    await page.goto(`card/${id}`, { waitUntil: 'commit' })
    // The page is shown and complete, but for the part: its file has been asked for and has not come.
    await expect(page.locator('.card-page .sheet .card-content .title')).toHaveText(name)
    // A bird that has a plate has it on its page whatever is chosen, and its credit has come before the look.
    const plate = id in PLATES
    if (plate) await expect(page.locator('.card-page app-page-plate figcaption .credit')).not.toBeEmpty()
    const before = await placesAtRest(page)
    const there = await side(page).evaluateAll(parts => parts.reduce((n, part) => n + part.childNodes.length, 0))
    expect(there, `${at}: the part is not there yet`).toBe(0)
    expect(before.length, `${at}: elements drawn before the part came`).toBeGreaterThan(200)

    file.letGo()
    await expect(side(page).locator('#sources')).toBeAttached()
    const after = await placesAtRest(page)
    expect(after.filter(place => place.kind === 'part').length, `${at}: elements of the part drawn`).toBeGreaterThan(100)

    const now = new Map(after.map(place => [place.element, place]))
    const say = (was: Place, is: Place) => `${was.what}: ${was.x},${was.y} ${was.width}x${was.height} -> ${is.x},${is.y} ${is.width}x${is.height}`
    const changed = before.filter(was => now.has(was.element)).map(was => ({ was, is: now.get(was.element) }))
    // From 860px the plate with its credit may end sooner: its column held the room of the longest credit while nothing
    // stood under the plate, and a page that was shown with its credit gives that room up once the part stands there.
    const givesRoomUp = (kind: Place['kind']) => kind === 'plate' && plate && width >= 860
    const elsewhere = changed.filter(({ was, is }) => was.x !== is.x || was.y !== is.y || was.width !== is.width
      || (is.height < was.height && !givesRoomUp(was.kind)))
    expect(elsewhere.map(({ was, is }) => say(was, is)), `${at}: what is at another place, or smaller, since the part came`).toEqual([])
    // What ends later: the sheet and its container "Bird", which the part is the last thing of, and under 860px the
    // plate with its credit on a page that had to be shown before its credit came, for the room held under it.
    const taller = changed.filter(({ was, is }) => is.height > was.height)
    const may = (kind: Place['kind']) => kind === 'sheet' || kind === 'box' || (kind === 'plate' && plate && width < 860)
    expect(taller.filter(({ was }) => !may(was.kind)).map(({ was, is }) => say(was, is)), `${at}: what is taller since the part came`).toEqual([])
    expect(taller.filter(({ was }) => was.kind === 'sheet'), `${at}: the sheet ends later`).toHaveLength(1)

    const shifts = await page.evaluate(() => (window as unknown as { shifts: Shift[] }).shifts)
    expect(shifts.filter(shift => shift.inPage), `${at}: layout shifts inside the page`).toEqual([])
  }
})

// ---- the texts can be read ----

// The page's own text is held to 4.5 to 1 against its ground, and to 3 to 1 for large type
// (e2e/contrast.ts has the measure, and says what it cannot see). e2e/readable-text.spec.ts holds
// the views it opens to that, and the bird's page it opens has no part about the bird. So the part is
// held to the same line here: every text of it, and every text of every box behind a small "i".
// None of them stands on a picture, where the measure would have nothing to say.
// A test for each of the three birds: one test for the three took 22 to 29 s on a busy machine at four workers
// (10 and 11 Dec 2026), which is too near the half minute a test may take there. A bird's test took 6 to 10 s.
for (const { id, name } of THREE) test(`every text of the part stands out from its ground as the page’s own text has to (${name})`, async ({ page, context, baseURL }) => {
  test.setTimeout(300_000)
  await visitor(context, baseURL)
  const say = (text: PaintedText) => `${text.where} "${text.text}": ${text.color} on ${text.ground} is `
    + `${text.ratio?.toFixed(2)} to 1, and ${text.size}px needs ${text.line}`
  await open(page, id)
  await allArrives(page)
  // A text half-way through a fade measures fainter than it is.
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)).toBe(0)
  const texts = await paintedTexts(page, { root: 'app-bird-side main.bird' })
  expect(texts.length, `${name}: texts of the part`).toBeGreaterThan(100)

  const ids = await side(page).locator('[popover]').evaluateAll(all => all.map(box => box.id))
  const boxes: PaintedText[] = []
  for (const id of ids) {
    await showBox(page, id)
    boxes.push(...await paintedTexts(page, { root: `[id="${id}"]` }))
    await hideBox(page, id)
  }
  expect(boxes.length, `${name}: texts of the boxes`).toBeGreaterThan(ids.length * 3)

  for (const [what, read] of [['the part', texts], ['the boxes', boxes]] as const) {
    expect(read.filter(text => text.ratio === null).map(say), `${name}: texts of ${what} that stand on a picture`).toEqual([])
    expect(read.filter(text => text.ratio < text.line).map(say), `${name}: texts of ${what} that are under their line`).toEqual([])
  }
})
