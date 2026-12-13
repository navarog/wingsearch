#!/usr/bin/env node
// Makes the two pictures of the site that the front README shows, from a build of the site:
//
//   docs/readme/card-and-plate.png   the top of a bird's page: its head, its card, painted with the
//                                    bird's plate from an old book, and what the card says
//   docs/readme/sightings-map.png    the same page further down: the map of recorded sightings, with
//                                    its legend and its credit
//
//   npm run build-pages
//   node scripts/readme/pictures.mjs                  # the build in dist/wingsearch, port 4180
//   node scripts/readme/pictures.mjs <site> <port>    # another build, another port
//
// The script draws nothing. It opens the bird's page in the browser the tests use, as a visitor who
// has chosen nothing and has declined the cookie question, and saves two parts of the page as the
// browser paints them. The build is served by the tests' own server (e2e/pages-server.mjs), every
// request to another host is refused, and the script fails if the page tried one. It runs where the
// tests' browser runs; it is run by hand, when the site's look has changed, and by no build and no test.
//
// The bird is named here by its English name, never by its number, because a card's number is its
// place in the sorted list. README.md and docs/credits.md name the bird, the plate's artist and the
// map's own credit under the pictures: a change of BIRD is a change of those lines too.
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../../e2e/pages-server.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** The bird whose page is shown: one with a plate, the part "The bird" and a map of recorded sightings. */
export const BIRD = 'American Crow'
/**
 * The window the page is drawn in, in CSS pixels. From 860 pixels of width the card stands beside
 * what it says, and the page keeps 20 pixels of the ground at either side of its sheet.
 */
const WINDOW = { width: 1192, height: 1000 }
/**
 * Device pixels to a CSS pixel. The page's sheet is 1,152 CSS pixels wide in that window, so a picture
 * is 1,344 pixels wide, and the README shows it 672 wide. (At 1,440 pixels the first picture was 437,653
 * bytes on the page as it was before its new look; the README's pictures are kept under 400,000 each.)
 */
const SCALE = 7 / 6
/** No picture is wider than this, in pixels: the README shows each at half its width or less. */
export const WIDEST = 1600
/** Room left around what a picture shows, in CSS pixels. */
const MARGIN = 16

const fail = message => {
  console.error(`readme pictures: ${message}`)
  process.exit(1)
}

const [site = 'dist/wingsearch', port = '4180'] = process.argv.slice(2)
if (!existsSync(join(root, site, 'index.html'))) fail(`no build in ${site}: run \`npm run build-pages\` first`)
const card = JSON.parse(readFileSync(join(root, 'src/assets/data/master.json'), 'utf8')).find(bird => bird['Common name'] === BIRD)
if (!card) fail(`the card data has no bird named ${BIRD}`)

const origin = `http://127.0.0.1:${port}`
const server = await serve(join(root, site), Number(port))
const browser = await chromium.launch().catch(error => fail(`the browser did not start (${String(error.message).split('\n')[0]})`))
const outside = []
try {
  const context = await browser.newContext({ viewport: WINDOW, deviceScaleFactor: SCALE, serviceWorkers: 'block', reducedMotion: 'reduce' })
  await context.route(url => /^https?:/.test(url.href) && url.origin !== origin, route => {
    outside.push(route.request().url())
    return route.abort('blockedbyclient')
  })
  await context.addCookies([{ name: 'consent', value: 'denied', url: origin }])
  const page = await context.newPage()

  /** The box of the first element a selector finds, in CSS pixels of the window; the script stops where there is none. */
  const boxOf = async selector => {
    const box = await page.locator(selector).first().boundingBox().catch(() => null)
    if (!box) fail(`the page of ${BIRD} has nothing for \`${selector}\`: the site's markup has changed, and this script with it`)
    return box
  }
  /** Fonts and pictures in, and two frames drawn after them. */
  const settled = async () => {
    await page.waitForLoadState('networkidle')
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].filter(image => image.getBoundingClientRect().top < innerHeight).map(image => image.decode().catch(() => undefined)))
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    })
  }
  /** Saves the part of the window from `top` to `bottom`, as wide as the page's sheet. */
  const save = async (name, top, bottom) => {
    const sheet = await boxOf('.card-page .sheet')
    const clip = { x: sheet.x, y: Math.max(0, top - MARGIN), width: sheet.width, height: 0 }
    clip.height = Math.min(WINDOW.height, bottom + MARGIN) - clip.y
    if (clip.width * SCALE > WIDEST) fail(`${name} would be ${Math.round(clip.width * SCALE)} pixels wide, and ${WIDEST} is the most`)
    const path = join(root, 'docs/readme', name)
    mkdirSync(dirname(path), { recursive: true })
    const png = await page.screenshot({ path, clip })
    // A PNG says its size in its first chunk: the width in bytes 16 to 19, the height in bytes 20 to 23.
    console.log(`${join('docs/readme', name)}: ${png.readUInt32BE(16)} by ${png.readUInt32BE(20)} pixels, ${statSync(path).size} bytes`)
  }

  await page.goto(`${origin}/wingsearch/card/${card.id}`)
  // The page shows what it holds once it is whole.
  await page.locator('.card-page:not(.arriving)').waitFor()
  await settled()
  const name = (await page.locator('.card-page h1').first().innerText()).trim()
  if (name.toLowerCase() !== BIRD.toLowerCase()) fail(`card ${card.id} opened the page of "${name}", not of ${BIRD}`)
  // The card of a visitor who has chosen nothing is painted with the bird's plate, cut to the card.
  // (The plate whole, with its credit under it, stands further down the page, in its part about the bird.)
  const painted = await page.locator('.card-page .card-content').first().evaluate(holder =>
    [holder, ...holder.querySelectorAll('*')].map(element => getComputedStyle(element).backgroundImage).filter(image => image.includes('/birds-plates/')))
  if (!painted.some(image => image.includes(`/birds-plates/${card.id}.webp`))) fail(`the card on the page of ${BIRD} is not painted with the bird's plate`)
  // From the top of the page's head to the end of the card with the links under it, or of what the
  // card says beside it, whichever ends lower.
  const head = await boxOf('.card-page app-card-page-head')
  const rail = await boxOf('.card-page .rail')
  const rest = await boxOf('.card-page .rest')
  await save('card-and-plate.png', head.y, Math.max(rail.y + rail.height, rest.y + rest.height))

  // Further down: the frame of the bird's two maps, with the sightings shown first. The lands of
  // the map are asked for when the frame comes near.
  const frame = page.locator('app-bird-side .map-frame')
  await frame.waitFor()
  const lands = page.waitForResponse(response => response.url().endsWith('/assets/bird-side/map-base.svg'))
  await page.evaluate(() => {
    const scroller = document.querySelector('.card-page')
    const heading = document.querySelector('app-bird-side .map-frame').closest('section')?.querySelector('h2, h3')
    if (heading) scroller.scrollTop += heading.getBoundingClientRect().top - scroller.querySelector('app-card-page-bar').getBoundingClientRect().bottom - 24
  })
  await lands
  await settled()
  const shown = (await page.locator('.map-frame .mf-chip[aria-pressed="true"]').innerText()).trim()
  if (shown !== 'Sightings') fail(`the frame of the two maps opened with "${shown}", not with the sightings`)
  const heading = await boxOf('app-bird-side section:has(.map-frame) :is(h2, h3)')
  // The picture ends under the map's own credit, the last line of the view of sightings: what
  // follows the frame on the page, the section's tiles of text, begins with a rule a few pixels on.
  const mapCredit = await boxOf('app-bird-side .map-frame .seen-credit')
  await save('sightings-map.png', heading.y, mapCredit.y + mapCredit.height)
} finally {
  await browser.close()
  await new Promise(done => server.close(done))
}
if (outside.length) fail(`the page asked another host for something, which was refused: ${[...new Set(outside)].join(', ')}`)
