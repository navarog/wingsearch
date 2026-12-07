#!/usr/bin/env node
// Draws the link-preview picture of every card page: preview/<id>.jpg, 1200x630.
//
//   node tools/card-pages/card-previews.mjs dist/wingsearch [card id ...]
//
// Runs after card-pages.mjs, which writes the og:image and twitter:image tags naming these files,
// so a card link pasted into a chat or a forum unfurls with that card instead of the site's
// general picture.
//
// The card in the picture is drawn by the app itself. The build is opened in headless Chromium,
// each card's dialog is opened at a fixed size, and the card component it shows is copied onto a
// 1200x630 frame that adds the site's name and "Unofficial fan site". A template of our own would
// be a second copy of the card layout to keep in step with the first; this way a change to a card
// component shows in its preview from the next build on.
//
// The browser is the Chromium @playwright/test installs for the smoke tests, so this adds no
// dependency. Every request is answered from the build directory, the card fonts included: they
// are files of the site's own (src/_fonts.scss). A request for anything else is refused, so the
// build needs no other host and no analytics hit can be sent.

import { chromium } from '@playwright/test'
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PREVIEW, SITE, previewFile, previewKind, loadCards, describeCard } from './card-pages.mjs'

// A card's height on the frame, and its width at the 1:1.56 shape of the detail dialogs. The app
// sizes everything in a card from its height (container queries in cqh), so any height works;
// this one leaves 30px above and below.
export const CARD_HEIGHT = 570
export const CARD_WIDTH = Math.round(CARD_HEIGHT / 1.56)

// The card name on the frame: as large as fits in two lines, between these sizes in px.
export const NAME_MAX = 76
export const NAME_MIN = 34

const unescape = text => text.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

// The frame's text column, as plain text (it is set with textContent).
export function frameText(card) {
  const info = describeCard(card)
  return {
    fan: 'Unofficial fan site',
    name: info.name,
    latin: info.subtitle || '',
    kind: `Wingspan ${previewKind(info)}`,
    set: unescape(info.facts.find(([key]) => key === 'From')?.[1] || ''),
    url: SITE.replace(/^https:\/\//, '').replace(/\/$/, ''),
  }
}

// The frame: the site's background colour (the average of assets/background.webp; the watercolour
// itself costs about 5% more bytes per picture), the card on the left, and on the right the site
// name in its title face, "Unofficial fan site", and the card's name, large enough to read when a
// chat app shows the picture at a third of its size. The text is dark: the site's white title on
// this teal is about 1.3:1, too faint for a thumbnail.
const FRAME_CSS = `
#og-frame {
  position: fixed; inset: 0; z-index: 2147483647; overflow: hidden;
  width: ${PREVIEW.width}px; height: ${PREVIEW.height}px;
  background: #b0e5df;
  display: flex; align-items: center; gap: 56px; padding: 0 60px; box-sizing: border-box;
  font-family: Jost, sans-serif; color: #1f4f52;
}
#og-frame .og-card {
  position: relative; flex: none; width: ${CARD_WIDTH}px; height: ${CARD_HEIGHT}px; overflow: hidden;
  border-radius: ${(CARD_HEIGHT * 0.025).toFixed(2)}px; background: #f5f6f1;
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.3);
}
#og-frame .og-text { flex: 1 1 0; min-width: 0; height: ${CARD_HEIGHT}px; display: flex; flex-direction: column; }
#og-frame .og-site { font-family: CardenioModernBold, sans-serif; font-size: 88px; line-height: 1; letter-spacing: 1px; }
#og-frame .og-fan { font-size: 28px; line-height: 1.2; margin-top: 6px; }
#og-frame .og-body { margin-top: auto; background: #f5f6f1; border-radius: 14px; padding: 22px 28px 24px; color: #253a3a; }
#og-frame .og-name {
  font-family: CardenioModernBold, AmaticSCBold, sans-serif; line-height: 1.05; color: #1e2b2b;
  max-height: 2.1em; overflow: hidden; overflow-wrap: anywhere;
}
#og-frame .og-latin { font-family: Yellowtail, serif; font-size: 34px; line-height: 1.15; margin-top: 4px; }
#og-frame .og-latin:empty { display: none; }
#og-frame .og-kind { font-size: 26px; line-height: 1.3; margin-top: 12px; }
#og-frame .og-set { font-size: 26px; line-height: 1.3; }
#og-frame .og-url { font-size: 24px; line-height: 1.2; margin-top: 18px; }
`

const FRAME_HTML = '<div class="og-card"></div><div class="og-text">'
  + '<div class="og-site">WINGSEARCH</div><div class="og-fan"></div>'
  + '<div class="og-body"><div class="og-name"></div><div class="og-latin"></div>'
  + '<div class="og-kind"></div><div class="og-set"></div></div>'
  + '<div class="og-url"></div></div>'

// The dialog itself is never seen (opacity, because it sits in the top layer, above any z-index),
// but its card is held at exactly the size it will have on the frame, so the app's own text
// fitting (FitTextDirective) has fitted it for that size before it is copied.
const DIALOG_CSS = `
.cdk-overlay-container, .cdk-overlay-popover { opacity: 0 !important; }
.card-detail-panel .card-wrapper { width: ${CARD_WIDTH}px !important; min-width: 0 !important; max-width: none !important; }
.card-detail-panel .card-content {
  width: ${CARD_WIDTH}px !important; height: ${CARD_HEIGHT}px !important; min-height: 0 !important; max-height: none !important;
}
`

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
}

// Not a real host. Nothing is fetched from it: every request is answered from disk.
const ORIGIN = 'http://wingsearch.invalid'
const BASE = '/wingsearch/'

// The faces the cards are set in, all of them files in the build's media/. A preview drawn
// without them would quietly use a fallback.
const CARD_FONTS = ['16px Jost', '16px "Open Sans"', '16px Pangolin', '16px CardenioModernBold', '16px Yellowtail']

async function serveFromDisk(context, outDir) {
  const root = resolve(outDir)
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== ORIGIN || !url.pathname.startsWith(BASE)) return route.abort('blockedbyclient')
    const path = resolve(root, decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html')
    if (path !== root && !path.startsWith(root + sep)) return route.abort('blockedbyclient')
    // A file, else card/<id> as card/<id>.html the way Pages serves it, else 404.html.
    for (const [file, status] of [[path, 200], [path + '.html', 200], [join(root, '404.html'), 404]]) {
      try {
        return await route.fulfill({ status, body: await readFile(file), contentType: TYPES[extname(file)] })
      } catch { /* not this one */ }
    }
    return route.abort('failed')
  })
}

// Runs in the page: the largest size from `max` down to `min`, in steps of 2px, at which the
// element's text takes at most `lines` lines and no word overflows its width. Returns the size it
// set, or `min` if none fits. Lines are counted from the box's height, not from scrollHeight, which
// also counts the parts of a glyph that reach outside its line (a 76px line in one font measured
// 82px of scrollHeight).
export function fitName(el, max, min, lines = 2) {
  el.style.maxHeight = 'none'
  try {
    for (let size = max; size >= min; size -= 2) {
      el.style.fontSize = size + 'px'
      const lineHeight = parseFloat(getComputedStyle(el).lineHeight)
      if (el.offsetHeight <= lineHeight * lines + 1 && el.scrollWidth <= el.clientWidth + 1) return size
    }
    return min
  } finally {
    el.style.removeProperty('max-height')
  }
}

// Runs in the page: copies the card the dialog has drawn onto the frame, fills in the text, waits
// for every picture in it, and reports how the text fitted.
async function compose({ text, nameMax, nameMin, fitNameSource }) {
  const frame = document.getElementById('og-frame')
  const host = document.querySelector('.card-detail-panel .card-content > *')
  const slot = frame.querySelector('.og-card')
  slot.replaceChildren(host.cloneNode(true))
  // The card inherits its text colour and font from the dialog it was drawn in, not the frame.
  const from = getComputedStyle(host.parentElement)
  for (const prop of ['color', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height',
    'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'white-space']) {
    slot.style.setProperty(prop, from.getPropertyValue(prop))
  }
  for (const [key, value] of Object.entries(text)) frame.querySelector('.og-' + key).textContent = value
  const fit = new Function('return ' + fitNameSource)()
  const nameSize = fit(frame.querySelector('.og-name'), nameMax, nameMin)

  // The bird art is a CSS background, which img.decode() does not cover.
  const backgrounds = new Set()
  for (const el of slot.querySelectorAll('*')) {
    for (const m of getComputedStyle(el).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) backgrounds.add(m[1])
  }
  await Promise.all([
    ...[...slot.querySelectorAll('img')].map(img => img.decode().catch(() => null)),
    ...[...backgrounds].map(src => Object.assign(new Image(), { src }).decode().catch(() => null)),
  ])
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))

  // How the text fitted: the smallest font size of any text in the picture, every text box that
  // clips its own text, and every part of the card that reaches past the card's edge.
  const label = el => el.className || el.tagName.toLowerCase()
  const clipped = []
  let smallest = Infinity
  let smallestAt = null
  for (const el of [...slot.querySelectorAll('*'), ...frame.querySelectorAll('.og-text *')]) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    if (parseFloat(style.fontSize) < smallest) [smallest, smallestAt] = [parseFloat(style.fontSize), label(el)]
    if (style.overflowY !== 'visible' && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1) clipped.push(label(el))
  }
  const card = slot.getBoundingClientRect()
  const outside = [...slot.querySelectorAll('*')].filter(el => {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && (r.right > card.right + 1 || r.bottom > card.bottom + 1)
  }).map(label)
  // What the card in the picture is drawn with: its backgrounds, of which the bird is one, and its symbols.
  const pictures = [...backgrounds, ...[...slot.querySelectorAll('img')].map(img => img.currentSrc || img.src)]
  return { nameSize, smallest, smallestAt, clipped, outside, pictures }
}

const COMPONENTS = { Bird: 'app-bird-card', Hummingbird: 'app-hummingbird-card', Bonus: 'app-bonus-card' }

// The value of the app's `assetPack` cookie that means the silhouettes (SILHOUETTES in
// src/app/store/asset-packs.ts), and what a card drawn with any other pack is drawn with.
export const PREVIEW_ASSET_PACK = 'silhouette'
const OTHER_ART = /\/assets\/cards\/birds-[^/]+\//

// The pictures of an art pack among the ones a card in a preview is drawn with. It is the card that
// is looked at, and not what the page around it asks for: a bird's page shows the fan art the site
// has of the bird in a part of its own, whatever pictures are chosen for the cards, and that part
// is not in the preview.
export const otherArt = pictures => pictures.filter(picture => OTHER_ART.test(picture))

// Opens one page on the build and returns a function that draws a card on it. `warmup` cards are
// drawn once first and thrown away: a face loads when text first uses it (Jost 300 italic, Open
// Sans italic), and a card drawn while one was loading would be fitted in the fallback.
async function openRenderer(browser, outDir, warmup = []) {
  const context = await browser.newContext({
    viewport: { width: PREVIEW.width, height: PREVIEW.height },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    locale: 'en-US',
  })
  await serveFromDisk(context, outDir)
  // A preview shows the printed card's silhouette, whichever bird pictures the site shows a visitor
  // by default: the choice is a cookie, and this one says silhouettes.
  await context.addCookies([{ name: 'assetPack', value: PREVIEW_ASSET_PACK, url: ORIGIN + BASE }])
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  // The route refuses everything else; this is the proof that nothing else got past it.
  context.on('requestfinished', request => {
    const url = request.url()
    if (!url.startsWith(ORIGIN + '/') && !url.startsWith('data:')) errors.push(`request left the build: ${url}`)
  })
  await page.goto(`${ORIGIN}${BASE}`)
  await page.addStyleTag({ content: DIALOG_CSS + FRAME_CSS })
  const missing = await page.evaluate(async ({ html, fonts }) => {
    const frame = Object.assign(document.createElement('div'), { id: 'og-frame', innerHTML: html })
    document.body.appendChild(frame)
    await Promise.all(fonts.map(font => document.fonts.load(font).catch(() => null)))
    await document.fonts.ready
    return fonts.filter(font => !document.fonts.check(font) || ![...document.fonts].some(f =>
      f.status === 'loaded' && font.includes(f.family.replace(/"/g, ''))))
  }, { html: FRAME_HTML, fonts: CARD_FONTS })
  if (missing.length) {
    await context.close()
    throw new Error(`card-previews: the card fonts did not load (${missing.join(', ')}); `
      + 'they are files of the build, named by the @font-face rules in its stylesheet')
  }

  // The router follows the address bar on popstate, as it does for the browser's back button.
  const navigate = path => page.evaluate(path => {
    history.pushState(null, '', path)
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }, path)

  async function draw(card) {
    const tag = COMPONENTS[card.CardType]
    if (!tag) throw new Error(`card-previews: card ${card.id} has unknown type ${card.CardType}`)
    // Every card by way of the home page, so that each gets a dialog of its own. Going straight
    // from one bird to the next reuses the open dialog, and that OnPush dialog is not redrawn when
    // its data is replaced from outside its own template.
    await navigate(BASE)
    await page.waitForFunction(() => !document.querySelector('.card-detail-panel'))
    await navigate(`${BASE}card/${card.id}`)
    await page.waitForFunction(({ tag, id, bird }) => {
      const host = document.querySelector(`.card-detail-panel .card-content > ${tag}`)
      // A bird's art is named by its id, which tells this bird's dialog from any other's.
      return !!host && (!bird || /\/(\d+)\.webp/.exec(host.querySelector('.content-wrapper')?.style.backgroundImage)?.[1] === String(id))
    }, { tag, id: card.id, bird: card.CardType === 'Bird' }, { timeout: 15000 })
      .catch(e => { throw new Error(`card-previews: the dialog for card ${card.id} did not open: ${e.message}`) })
    // FitTextDirective fits on the next animation frame; give it two.
    await page.evaluate(() => document.fonts.ready.then(() =>
      new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))))
    const metrics = await page.evaluate(compose, {
      text: frameText(card), nameMax: NAME_MAX, nameMin: NAME_MIN, fitNameSource: fitName.toString(),
    })
    const image = await page.screenshot({
      type: 'jpeg', quality: PREVIEW.quality, clip: { x: 0, y: 0, width: PREVIEW.width, height: PREVIEW.height },
    })
    const art = otherArt(metrics.pictures)
    if (art.length) errors.push(`a preview was drawn with an art pack: ${art.join(', ')}`)
    if (errors.length) throw new Error(`card-previews: while drawing card ${card.id}: ${errors.join('; ')}`)
    return { image, metrics }
  }
  for (const card of warmup) await draw(card)
  return { draw, close: () => context.close() }
}

export async function launch() {
  try {
    return await chromium.launch()
  } catch (e) {
    throw new Error(`card-previews: cannot start Chromium (${e.message.split('\n')[0]}). `
      + 'It is the browser the smoke tests use: npx playwright install chromium')
  }
}

// Draws `cards` with `workers` pages in parallel, calling `onCard(card, { image, metrics })` for
// each as it is done.
export async function renderPreviews(outDir, cards, { workers = 4, onCard } = {}) {
  const browser = await launch()
  try {
    const queue = [...cards]
    const warmup = Object.keys(COMPONENTS).map(type => cards.find(c => c.CardType === type)).filter(Boolean)
    await Promise.all(Array.from({ length: Math.max(1, Math.min(workers, cards.length)) }, async () => {
      const renderer = await openRenderer(browser, outDir, warmup)
      try {
        for (let card = queue.shift(); card; card = queue.shift()) await onCard(card, await renderer.draw(card))
      } finally {
        await renderer.close()
      }
    }))
  } finally {
    await browser.close()
  }
}

// Writes preview/<id>.jpg for every card the build ships (or only `ids`). Returns the count, the
// total and largest size, and each card's fit metrics.
export async function generatePreviews(outDir, { ids = [], workers } = {}) {
  let cards = loadCards(join(outDir, 'assets', 'data'))
  if (ids.length) cards = cards.filter(c => ids.includes(c.id))
  const dir = join(outDir, PREVIEW.dir)
  if (!ids.length) await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  const result = { count: cards.length, bytes: 0, largest: { id: null, size: 0 }, metrics: [] }
  await renderPreviews(outDir, cards, {
    workers,
    onCard: async (card, { image, metrics }) => {
      await writeFile(join(outDir, previewFile(card.id)), image)
      result.bytes += image.length
      if (image.length > result.largest.size) result.largest = { id: card.id, size: image.length }
      result.metrics.push({ id: card.id, size: image.length, ...metrics })
    },
  })
  result.metrics.sort((a, b) => a.id - b.id)
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [outDir, ...ids] = process.argv.slice(2)
  if (!outDir || !existsSync(join(outDir, 'index.html'))) {
    console.error('usage: node tools/card-pages/card-previews.mjs <build output dir> [card id ...]')
    process.exit(2)
  }
  const started = Date.now()
  // Four pages keep the four cores of a GitHub runner busy; more only queue for them.
  const workers = Number(process.env.PREVIEW_WORKERS) || Math.min(4, availableParallelism())
  const result = await generatePreviews(outDir, { ids: ids.map(Number), workers })
  console.log(`card-previews: drew ${result.count} previews in ${((Date.now() - started) / 1000).toFixed(1)} s `
    + `with ${workers} pages, ${(result.bytes / 1e6).toFixed(1)} MB in all, `
    + `largest ${previewFile(result.largest.id)} at ${(result.largest.size / 1e3).toFixed(1)} kB`)
  // For finding the worst fits: PREVIEW_METRICS=metrics.json npm run build-pages
  if (process.env.PREVIEW_METRICS) await writeFile(process.env.PREVIEW_METRICS, JSON.stringify(result.metrics, null, 1))
  const misfits = result.metrics.filter(m => m.clipped.length || m.outside.length)
  if (misfits.length) {
    console.log(`card-previews: on ${misfits.length} card(s) some text does not fit the card, `
      + `as it does not in the app either: ${misfits.map(m => `${m.id} (${[...m.clipped, ...m.outside].join(', ')})`).join('; ')}`)
  }
}
