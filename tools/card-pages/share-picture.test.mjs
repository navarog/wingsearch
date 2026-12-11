// Checks, in a real production build, the picture that a shared link to the site shows and the
// lines of each page's head that a link's preview reads.
// Run after `npm run build-pages`, with the other tests on the build:
//
//   npm run test:pages
//   PAGES_DIR=.preview/wingsearch npm run test:pages
//
// test/share-picture.test.mjs holds, without a browser, what the file's bytes, the head of
// src/index.html and the page of scripts/images/share-picture.mjs show. Three things are in the
// build alone. The picture is copied only where a line of angular.json says so, and a link's
// preview asks for it at the address the page names. Every page of the build is a copy of the
// shell with lines of its own: a page has to say each line of a preview once, a card's page its
// own picture and the two pages without a picture the site's. And whether the file is the picture
// its script makes can only be said by drawing the picture anew, which takes the browser the
// build has: the Chromium that draws each card's link preview.

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SITE, DAILY_FILE, DAILY_TITLE, DAILY_URL, RULINGS_FILE, RULINGS_TITLE, RULINGS_URL, cardUrl, previewUrl, readRulesPage,
} from './card-pages.mjs'
import { LOGO, TAB, colour, compose, drawing, drawn, outlined, png } from '../../scripts/images/pwa-icons.mjs'
import { BOUND, HEIGHT, INK, LINES, MARK, MARK_BOUND, PICTURE, WIDTH, drawnBy, faults, jpegSize, launch, mark, page } from '../../scripts/images/share-picture.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dist = resolve(root, process.env.PAGES_DIR || join('dist', 'wingsearch'))

assert.ok(existsSync(join(dist, 'index.html')), `no build at ${dist}; run npm run build-pages first`)

const inBuild = PICTURE.replace(/^src\//, '')
const read = file => readFileSync(join(dist, file), 'utf8')
// Whether the site has the rules question page: one line of the app's source, which the generator
// reads too. Without the page the file of its address is the list's own page under that name.
const rulesPage = readRulesPage()

// The lines of a head that a link's preview reads, by name. A page says each once.
const PREVIEW = [
  'og:type', 'og:site_name', 'og:title', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:type', 'og:image:alt',
  'og:description', 'twitter:card', 'twitter:image', 'twitter:image:alt',
]
// Of those, what a page says of its picture.
const OF_THE_PICTURE = ['og:image', 'og:image:width', 'og:image:height', 'og:image:type', 'og:image:alt', 'twitter:image', 'twitter:image:alt']

/** What a page's head says for each name of PREVIEW: every value, in the page's order. */
function said(html) {
  const lines = Object.fromEntries(PREVIEW.map(name => [name, []]))
  for (const [, name, content] of html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"\s*\/?>/g)) lines[name]?.push(content)
  return lines
}
const unescape = text => text.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

test('the build has the picture as the source has it, at the address the home page names, and no worker fetches it by itself', () => {
  assert.ok(existsSync(join(dist, inBuild)), `the build has no ${inBuild}: angular.json copies it by name`)
  const kept = readFileSync(join(dist, inBuild))
  assert.ok(kept.equals(readFileSync(join(root, PICTURE))), `${inBuild} is not the source's file`)
  assert.deepEqual(jpegSize(kept), { width: WIDTH, height: HEIGHT })
  const shell = said(read('index.html'))
  assert.deepEqual(shell['og:image'], [SITE + inBuild])
  assert.deepEqual(shell['og:image:width'].concat(shell['og:image:height']), [String(WIDTH), String(HEIGHT)])
  // No page draws it: a preview's reader asks the server for it. So it is a file the worker knows and fetches for nobody.
  const worker = JSON.parse(read('ngsw.json'))
  const base = /<base href="([^"]*)">/.exec(read('index.html'))[1]
  const groups = worker.assetGroups.filter(group => group.urls.includes(base + inBuild))
  assert.deepEqual(groups.map(group => group.installMode), ['lazy'])
})

test('the home page says every line of its link preview once, as src/index.html says it', () => {
  const source = said(readFileSync(join(root, 'src', 'index.html'), 'utf8'))
  for (const name of PREVIEW) assert.equal(source[name].length, 1, `src/index.html: ${name}`)
  assert.deepEqual(said(read('index.html')), source)
  assert.deepEqual(said(read('404.html')), source, 'an address the site has no page for is answered with the shell')
  assert.equal(source['og:title'][0], /<title>([^<]*)<\/title>/.exec(read('index.html'))[1])
  assert.equal(source['og:url'][0], SITE)
  assert.equal(source['twitter:image'][0], source['og:image'][0])
  assert.equal(source['twitter:image:alt'][0], source['og:image:alt'][0])
  for (const line of LINES) assert.ok(source['og:image:alt'][0].includes(line.words), `og:image:alt says ${JSON.stringify(line.words)}`)
})

test('every page says each line of a link preview once: a card\'s page its own, the rules question page (while the site has it) and Birdle the site\'s picture under their own title and address', () => {
  const shell = said(read('index.html'))
  const wrong = []
  const cards = readdirSync(join(dist, 'card')).filter(file => file.endsWith('.html'))
  assert.ok(cards.length > 800, `only ${cards.length} card pages found`)
  for (const file of cards) {
    const id = file.replace(/\.html$/, ''), html = read(`card/${file}`), lines = said(html)
    for (const name of PREVIEW) if (lines[name].length !== 1) wrong.push(`card/${file}: ${name} is said ${lines[name].length} times`)
    if (lines['og:image'][0] !== previewUrl(id) || lines['twitter:image'][0] !== previewUrl(id)) wrong.push(`card/${file}: its picture is ${lines['og:image']}`)
    if (lines['og:url'][0] !== cardUrl(id)) wrong.push(`card/${file}: its address is ${lines['og:url']}`)
    // Nothing of the home page's preview is left in it.
    for (const name of PREVIEW.filter(name => !['og:type', 'og:site_name', 'og:image:width', 'og:image:height', 'og:image:type', 'twitter:card'].includes(name))) {
      if (lines[name][0] === shell[name][0]) wrong.push(`card/${file}: ${name} is the home page's`)
    }
    if (html.includes(inBuild)) wrong.push(`card/${file} names ${inBuild}`)
  }
  for (const [file, title, url] of [...(rulesPage ? [[RULINGS_FILE, RULINGS_TITLE, RULINGS_URL]] : []), [DAILY_FILE, DAILY_TITLE, DAILY_URL]]) {
    const lines = said(read(file))
    for (const name of PREVIEW) if (lines[name].length !== 1) wrong.push(`${file}: ${name} is said ${lines[name].length} times`)
    for (const name of OF_THE_PICTURE) if (lines[name][0] !== shell[name][0]) wrong.push(`${file}: ${name} is ${lines[name]}, and the site's is ${shell[name]}`)
    if (unescape(lines['og:title'][0] ?? '') !== title) wrong.push(`${file}: og:title is ${lines['og:title']}`)
    if (lines['og:url'][0] !== url) wrong.push(`${file}: og:url is ${lines['og:url']}`)
    if (lines['og:description'][0] === shell['og:description'][0]) wrong.push(`${file}: og:description is the home page's`)
    if (lines['twitter:card'][0] !== 'summary_large_image') wrong.push(`${file}: twitter:card is ${lines['twitter:card']}`)
  }
  // While the site has no rules question page the file of its address is the list's page: a link
  // from before previews as the home page does, each line said once and the home page's own.
  if (!rulesPage) {
    const lines = said(read(RULINGS_FILE))
    for (const name of PREVIEW) {
      if (lines[name].length !== 1 || lines[name][0] !== shell[name][0]) wrong.push(`${RULINGS_FILE}: ${name} is ${lines[name]}, and the home page's is ${shell[name]}`)
    }
  }
  assert.deepEqual(wrong, [])
})

// ---- The picture, drawn anew ----

let browser
before(async () => { browser = await launch() })
after(async () => { await browser?.close() })

test('the build\'s picture is the picture its script makes: its mark is the script\'s mark, and a new run gives it again, each within its bound', async () => {
  assert.deepEqual(await faults(browser, readFileSync(join(dist, inBuild)), root), [])
})

/** Which of a comparison's two bounds a sentence of the check names: the count of pixels that are far off, the mean, or both. */
function named(sentence, lead, whose, pixels, bound) {
  const far = `\\d+ of ${whose} ${pixels} pixels differ by more than ${bound.step} \\(the most is ${bound.most}\\)`
  const mean = `${whose} pixels differ by \\d+\\.\\d\\d in the mean \\(the most is ${String(bound.mean).replace('.', '\\.')}\\)`
  const match = new RegExp(`^${lead}: (?:(${far})(?:, and (${mean}))?|(${mean}))$`).exec(sentence)
  assert.ok(match, sentence)
  return { far: Boolean(match[1]), mean: Boolean(match[2] || match[3]) }
}
const ofMark = sentence => named(sentence, 'its mark is not this script\'s mark', 'the mark\'s', MARK.size * MARK.size, MARK_BOUND)
const ofRun = sentence => named(sentence, 'it is not the picture a new run makes', 'its', WIDTH * HEIGHT, BOUND)
/** What the check says of the picture that `html` draws. */
const found = async (html, lines = LINES) => faults(browser, await drawnBy(browser, html, { lines }), root)
const changed = (at, change) => LINES.map((line, i) => i === at ? { ...line, ...change } : line)
/** A colour `by` of 255 lighter in each channel. */
const lighter = (hex, by) => '#' + [1, 3, 5].map(at => Math.min(255, parseInt(hex.slice(at, at + 2), 16) + by).toString(16).padStart(2, '0')).join('')

test('the check finds a mark a pixel aside, a mark with the outline of the tab\'s icon, a word left out, a word changed, a line a pixel lower and another picture', async () => {
  const made = mark(root)
  // Each of these puts more pixels far off than a bound allows; some are past the mean as well.
  const both = sentences => { assert.equal(sentences.length, 2, sentences.join('; ')); assert.ok(ofMark(sentences[0]).far); assert.ok(ofRun(sentences[1]).far) }
  const run = sentences => { assert.equal(sentences.length, 1, sentences.join('; ')); assert.ok(ofRun(sentences[0]).far) }

  // The picture as the script makes it, drawn here once more, has no fault: the faults below are the changes' own.
  assert.deepEqual(await found(page(made, { root })), [])
  both(await found(page(made, { root, at: { ...MARK, left: MARK.left + 1 } })))
  // The mark as the tab's icon has it, with its pale outline, which the picture leaves out.
  const logo = drawing(readFileSync(join(root, LOGO), 'utf8'))
  const rgb = compose(drawn(outlined(logo.areas, TAB.outline.width, colour(TAB.outline.colour))), MARK.size, MARK.logo, colour(logo.ground))
  both(await found(page({ ...made, rgb, png: png(MARK.size, rgb) }, { root })))
  // The words: these leave the mark as it is.
  for (const lines of [changed(2, { words: 'An unofficial fan' }), changed(1, { words: 'Search every Wingspan cards' }), changed(2, { top: LINES[2].top + 1 })]) {
    run(await found(page(made, { root, lines }), lines))
  }
  // Another picture of the same size and kind, a card's link preview, is neither.
  both(await faults(browser, readFileSync(join(dist, 'preview', '2.jpg')), root))
  // And a file that is no JPEG of this size is not compared at all.
  assert.deepEqual(await faults(browser, readFileSync(join(root, 'src', 'favicon.ico')), root), [`it is not a JPEG of ${WIDTH} by ${HEIGHT} pixels`])
})

test('the check goes by the mean as well: it finds a ground a shade off and words a shade lighter, which put too few pixels far off, and it does not see a small thing', async () => {
  const made = mark(root), html = page(made, { root })
  const text = readFileSync(join(root, LOGO), 'utf8')
  const ground = `<rect width="512" height="512" fill="${made.ground}"/>`
  assert.equal(text.split(ground).length, 2, `${LOGO} has its ground once`)
  // The drawing's ground and the picture's 8 of 255 apart, which is a file left as it was after a
  // colour of the drawing was changed a little. No pixel of the picture is 32 off, and of the
  // mark's too few are 48 off, so no count of far pixels finds it: the mark and the picture are
  // each past their mean, and past nothing else.
  const paler = await found(page(mark(root, text.replace(ground, ground.replace(made.ground, lighter(made.ground, 8)))), { root }))
  assert.equal(paler.length, 2, paler.join('; '))
  assert.deepEqual([ofMark(paler[0]), ofRun(paler[1])], [{ far: false, mean: true }, { far: false, mean: true }])
  // The words 24 of 255 lighter: 198 pixels were far off where this was measured, and the most is 300.
  assert.ok(html.includes(`color: ${INK};`))
  const faint = await found(html.replace(`color: ${INK};`, `color: ${lighter(INK, 24)};`))
  assert.equal(faint.length, 1, faint.join('; '))
  assert.ok(ofRun(faint[0]).mean)
  // What neither bound sees, pinned so that it is known: a thing of fewer pixels than the count
  // allows, whatever its colour. Here a dark square of 12 by 12 pixels in a corner.
  assert.ok(12 * 12 < BOUND.most)
  const square = '<div style="position: absolute; left: 60px; top: 60px; width: 12px; height: 12px; background: ' + INK + '"></div>\n</body>'
  assert.deepEqual(await found(html.replace('</body>', square)), [])
})

test('the script stops at a line of words that is too wide for the picture\'s margins or reaches past its lower edge, and draws nothing', async () => {
  const made = mark(root)
  const wide = changed(1, { size: 100 }), low = changed(2, { top: HEIGHT - 10 })
  await assert.rejects(drawnBy(browser, page(made, { root, lines: wide }), { lines: wide }), /"Search every Wingspan card" does not fit the picture with its margins/)
  await assert.rejects(drawnBy(browser, page(made, { root, lines: low }), { lines: low }), /"An unofficial fan site" does not fit the picture with its margins/)
})
