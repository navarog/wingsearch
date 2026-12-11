#!/usr/bin/env node
// Makes the picture that a shared link to the site shows: src/assets/ogimage.jpg, 1200 by 630
// pixels, which the page's head names as its og:image and twitter:image (src/index.html).
//
//   node scripts/images/share-picture.mjs           writes the file
//   node scripts/images/share-picture.mjs --check   writes nothing; fails on a file that is further from what this
//                                                   makes than BOUND and MARK_BOUND allow
//
// The picture holds four things on one ground and nothing else: the logo's mark, the site's name,
// one line that says what the site is, and a small line that says it is a fan's.
// - The mark is the logo's drawing, scripts/images/logo.svg, drawn by the functions of
//   pwa-icons.mjs, which draw the icons of the installed app and the tab's icon: the drawing's
//   shapes at the drawing's own size, a pixel a unit, with no square about them. The picture's
//   ground is the drawing's own ground. So the shapes have no outline here: the tab's icon has
//   one because a tab strip is not the drawing's ground, and on that ground it is a pale rim
//   that tells nothing.
// - The words are type, in the drawing's brown: the name in Cardenio Modern Bold, the face of the
//   site's title, and the two lines in Jost. Both are files of the site (src/assets/fonts).
// Nothing else is drawn, and nothing comes from outside the repository.
//
// The mark stands in the picture's middle square, because an app may show a link's picture as a
// small square cut from its middle; the name and the first line lie inside that square too.
//
// Type has to be set by something, and the one program here that sets type is the browser of the
// tests (@playwright/test), with which the build already draws each card's link preview. So this
// starts that browser, hands it one page that holds all it needs as data (the mark as a PNG, the
// two fonts), takes the page's picture, and fails if the page asked anybody for anything.
// A JPEG, because every app that shows a link's preview reads one.
//
// What a new run gives. The mark's pixels are this script's own, the same on every machine. The
// letters are the browser's. Two runs on one machine gave the same bytes, in one browser and in
// two. With another version of the browser the edges of the letters may differ, so a file is held
// to a new run by BOUND and its mark to this script's mark by MARK_BOUND, and each says where it
// stands what was measured for it. So the check does not hold a file to being this script's
// picture to the pixel: each bound also says what it does not see. No other machine was tried.
// test/share-picture.test.mjs holds what a file's bytes and this script's page show without a
// browser, and tools/card-pages/share-picture.test.mjs holds the build's file to a new run.
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LOGO, colour, compose, drawing, drawn, png } from './pwa-icons.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
export const PICTURE = 'src/assets/ogimage.jpg'
export const WIDTH = 1200
export const HEIGHT = 630
/** Some chat apps are reported to drop a preview's picture over about 300 kB (tools/card-pages/build-output.test.mjs). */
export const MOST_BYTES = 300_000
/** The JPEG's quality. At 90 the file is 41 kB, and 18 pixels of the mark are more than 48 of 255 from the drawn ones. */
export const QUALITY = 90

/** The drawing's side in its own units, as pwa-icons.mjs reads it. */
const SIDE = 512
/**
 * The mark: a square of `size` pixels of the drawing's ground at `left`, `top`, with the drawing
 * `logo` pixels wide about its middle. At 512 a pixel is a unit of the drawing, whose numbers are
 * whole, so every straight edge of the search field lies between two pixels. The shapes are 344
 * pixels wide and 258 high there, from 52 pixels under the picture's top, and the square ends
 * 4 pixels above the name's letters, so that it holds the mark and nothing of the words.
 */
export const MARK = { size: 348, logo: 512, left: 426, top: 0 }
/** The colour of the words: the drawing's brown. The script stops at a colour the drawing does not have. */
export const INK = '#62430f'
/** The faces the words are set in, each a file of the site with its row in src/assets/fonts/README.md. */
export const FONTS = {
  CardenioModernBold: { file: 'src/assets/fonts/CardenioModern-Bold.otf', type: 'font/otf', format: 'opentype', weight: '400' },
  Jost: { file: 'src/assets/fonts/jost-latin-wght-normal.woff2', type: 'font/woff2', format: 'woff2', weight: '100 900' },
}
/**
 * The words, each a line of its own across the picture's middle: the face, the weight, the size
 * in pixels, the top of the line's box (which is as high as the size) and the room between letters.
 * As drawn, the name's letters stand from 352 to 431 pixels down the picture, the line's from 465
 * to 505 and the small line's from 553 to 573, and the widest, the line, from 347 to 852 across:
 * all of it inside the picture's middle square, which is from 285 to 915 across.
 */
export const LINES = [
  { words: 'Wingsearch', family: 'CardenioModernBold', weight: 400, size: 96, top: 345, spacing: 2 },
  { words: 'Search every Wingspan card', family: 'Jost', weight: 500, size: 40, top: 462, spacing: 0 },
  { words: 'An unofficial fan site', family: 'Jost', weight: 400, size: 25, top: 552, spacing: 0 },
]
/**
 * No line of words may be nearer to the left or the right edge of the picture than this many
 * pixels: drawnBy() stops at one that is. In the picture as it is, nothing is nearer to any edge:
 * the shapes begin 52 pixels under the top and the small line ends 53 above the lower edge. Those
 * two are the tables' (MARK, LINES), and test/share-picture.test.mjs holds them there.
 */
export const MARGIN = 48

/**
 * How far a file may be from a new run of this script, as the browser decodes the two. It is two
 * bounds, because each finds what the other does not.
 * A pixel is far off when a channel of it differs by more than `step` of 255, and at most `most`
 * pixels may be far off: that finds a thing that is somewhere else or not there. Measured on
 * 10 Dec 2026: two runs differ nowhere. The small line a pixel lower puts 793 pixels far off, and
 * its last word left out 1,943. The browser's hinting, which launch() switches off, puts 607
 * (slight) to 4,056 (full) far off. So a browser that does not take that switch fails the check
 * as a changed word does: the picture is then made again, and looked at.
 * And the channels of all the pixels may differ by `mean` of 255 at the most, taken together:
 * that finds colours that are a little off over a wide area, which put no pixel far off. Two
 * runs differ by 0. The drawing's ground 1 of 255 lighter than the picture's is 0.95 in the mean
 * and 8 lighter 7.31, with no pixel far off; the words 24 lighter are 0.59, with 198 far off,
 * and 12 lighter 0.32. A run at another JPEG quality, 88 or 92 for 90, is 0.39 to 0.40 with no
 * pixel far off: so an encoder that differs by as much fails the check as well.
 * What neither sees: a thing of fewer than `most` pixels, whatever its colour (a dark square of
 * 16 by 16 pixels in a corner puts 256 far off and is 0.04 in the mean; one of 17 by 17 is
 * found), and the words up to about 8 of 255 lighter (0.23 in the mean).
 */
export const BOUND = { step: 32, most: 300, mean: 0.3 }
/**
 * How far the mark in a file may be from this script's own mark, by the same two bounds. The file
 * is a JPEG, which keeps colour at half the sharpness, so along an edge between two colours a
 * pixel can be well off, and nowhere else. At most `most` of the mark's 121,104 pixels may differ
 * by more than `step`. Measured on 10 Dec 2026: in the file as made 18 do, and the largest
 * difference is 67. The mark a pixel to the side puts 1,698 over, without its beak 1,030 and with
 * its eye a unit to the side 106.
 * In the mean the file as made is 1.44 from the mark, which is the JPEG's own doing (1.90 at
 * quality 80), and `mean` is the most. The drawing's ground 8 lighter than the picture's is 5.68,
 * with 29 pixels over; the first brown shape 8 lighter is 2.17, with 18 over.
 * What neither sees: the eye a quarter of a unit to the side (38 pixels over), and one shape a
 * few shades off where it is small (the wing 8 lighter is 1.65 in the mean, with 29 pixels over).
 */
export const MARK_BOUND = { step: 48, most: 60, mean: 2 }

/** Width and height from a JPEG's start-of-frame segment, or null for anything else. */
export function jpegSize(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  for (let at = 2; at + 9 < bytes.length;) {
    if (bytes[at] !== 0xff) return null
    const marker = bytes[at + 1]
    if (marker >= 0xc0 && marker <= 0xc2) return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) }
    at += 2 + bytes.readUInt16BE(at + 2)
  }
  return null
}

/** The mark, kept for each text of the drawing it was drawn from: drawing the shapes takes the longest. */
const marks = new Map()

/**
 * The mark as this script draws it: the drawing's `ground`, and a square of MARK.size pixels of
 * that ground with the drawing's shapes on it, as `rgb` (three bytes a pixel) and as a `png` file.
 * `text` is the drawing, where it is not to be read from its file.
 */
export function mark(root = ROOT, text = readFileSync(join(root, LOGO), 'utf8')) {
  if (marks.has(text)) return marks.get(text)
  const logo = drawing(text)
  if (!logo.areas.some(area => area.colour.join() === colour(INK).join())) {
    throw new Error(`share-picture: the words are ${INK}, and no shape of ${LOGO} has that colour: the picture brings no colour of its own`)
  }
  const reach = Math.max(...logo.areas.flatMap(area => area.box).map(edge => Math.abs(edge - SIDE / 2))) * MARK.logo / SIDE
  if (reach > MARK.size / 2) throw new Error(`share-picture: the shapes reach ${reach} pixels from the mark's middle, and its square ends at ${MARK.size / 2}`)
  const rgb = compose(drawn(logo.areas), MARK.size, MARK.logo, colour(logo.ground))
  const made = { ground: logo.ground, size: MARK.size, rgb, png: png(MARK.size, rgb) }
  marks.set(text, made)
  return made
}

/**
 * The page the browser is shown: the ground, the mark and the words, with the mark and the two
 * fonts written into it as data, so that it asks nobody for anything.
 * `lines` and `at` are the words and the mark's place, where a test tries another picture.
 */
export function page(made, { root = ROOT, lines = LINES, at = MARK } = {}) {
  const faces = Object.entries(FONTS).map(([family, { file, type, format, weight }]) =>
    `@font-face { font-family: ${family}; font-style: normal; font-weight: ${weight}; `
    + `src: url(data:${type};base64,${readFileSync(join(root, file)).toString('base64')}) format("${format}"); }`)
  const escaped = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
${faces.join('\n')}
html, body { margin: 0; padding: 0; }
body { position: relative; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; background: ${made.ground}; color: ${INK}; }
img { position: absolute; left: ${at.left}px; top: ${at.top}px; width: ${made.size}px; height: ${made.size}px; }
p { position: absolute; left: 0; width: ${WIDTH}px; margin: 0; text-align: center; white-space: nowrap; line-height: 1; font-kerning: normal; }
</style>
</head>
<body>
<img alt="" src="data:image/png;base64,${made.png.toString('base64')}">
${lines.map(line => `<p style="top: ${line.top}px; font-family: ${line.family}; font-weight: ${line.weight}; font-size: ${line.size}px; `
    + `letter-spacing: ${line.spacing}px">${escaped(line.words)}</p>`).join('\n')}
</body>
</html>
`
}

/**
 * The tests' browser, set so that it smooths the letters in one way wherever it runs: with no
 * hinting, which moves a letter's edges onto the pixels in a way of each machine's own setting,
 * and with no smoothing for an LCD, which colours them.
 */
export async function launch() {
  try {
    return await chromium.launch({ args: ['--font-render-hinting=none', '--disable-lcd-text'] })
  } catch (error) {
    throw new Error(`share-picture: cannot start Chromium (${error.message.split('\n')[0]}). `
      + 'It is the browser the smoke tests and the build use: npx playwright install chromium')
  }
}

/** A page of the browser the size of the picture, which may ask nobody for anything: `asked` lists what it tried. */
async function opened(browser) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'reduce',
    serviceWorkers: 'block', locale: 'en-US',
  })
  const asked = []
  await context.route('**/*', route => {
    asked.push(route.request().url())
    return route.abort('blockedbyclient')
  })
  return { context, sheet: await context.newPage(), asked }
}

/**
 * The picture as a JPEG file, drawn by `browser` from `html` (this script's page, or a test's).
 * It fails where a face did not load, where the page asked for anything, and where a line of
 * words is nearer to the left or the right edge of the picture than MARGIN or reaches past the
 * picture's top or its lower edge. It does not look at where the mark stands, at how near a line
 * is to the top or the lower edge, or at whether one thing lies on another: MARK and LINES say
 * where each stands, and test/share-picture.test.mjs holds those tables.
 */
export async function drawnBy(browser, html, { lines = LINES } = {}) {
  const { context, sheet, asked } = await opened(browser)
  try {
    await sheet.setContent(html)
    const seen = await sheet.evaluate(async lines => {
      const font = line => `${line.weight} ${line.size}px ${line.family}`
      await Promise.all(lines.map(line => document.fonts.load(font(line), line.words)))
      await document.fonts.ready
      await Promise.all([...document.images].map(image => image.decode()))
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const missing = lines.filter(line => !document.fonts.check(font(line), line.words)
        || ![...document.fonts].some(face => face.status === 'loaded' && face.family.replace(/"/g, '') === line.family)).map(font)
      const box = rect => [rect.left, rect.top, rect.right, rect.bottom]
      const boxes = [...document.querySelectorAll('p')].map(line => {
        const range = document.createRange()
        range.selectNodeContents(line)
        return box(range.getBoundingClientRect())
      })
      return { missing, boxes }
    }, lines)
    if (seen.missing.length) throw new Error(`share-picture: a face of the words did not load (${seen.missing.join(', ')}); each is a file under src/assets/fonts`)
    const stop = why => { throw new Error(`share-picture: ${why}`) }
    seen.boxes.forEach(([left, top, right, bottom], i) => {
      if (left < MARGIN || right > WIDTH - MARGIN || top < 0 || bottom > HEIGHT) {
        stop(`${JSON.stringify(lines[i].words)} does not fit the picture with its margins: it lies from ${left} to ${right} across and from ${top} to ${bottom} down`)
      }
    })
    const jpeg = await sheet.screenshot({
      type: 'jpeg', quality: QUALITY, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT }, animations: 'disabled', caret: 'hide', scale: 'css',
    })
    if (asked.length) stop(`the page asked for ${asked.join(', ')}: it has all it needs as data, and nothing comes from outside`)
    return jpeg
  } finally {
    await context.close()
  }
}

/** In the page: where two pictures differ, as the browser decodes them. `ours` lies in `theirs` at `left`, `top`. */
async function differences({ theirs, ours, left, top, step }) {
  const decoded = async src => {
    const image = new Image()
    image.src = src
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0)
    return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data }
  }
  const [a, b] = [await decoded(theirs), await decoded(ours)]
  if (left + b.width > a.width || top + b.height > a.height) return { width: a.width, height: a.height, fits: false }
  let far = 0, largest = 0, sum = 0
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      const at = ((y + top) * a.width + x + left) * 4, to = (y * b.width + x) * 4
      let off = 0
      for (let c = 0; c < 3; c++) {
        const by = Math.abs(a.data[at + c] - b.data[to + c])
        sum += by
        if (by > off) off = by
      }
      if (off > step) far++
      if (off > largest) largest = off
    }
  }
  return { width: a.width, height: a.height, fits: true, pixels: b.width * b.height, far, largest, mean: sum / (b.width * b.height * 3) }
}

/**
 * How a file differs from another picture, as `browser` decodes the two: `ours` (a file's bytes
 * and its type) lies in `kept` (a JPEG's bytes) at `left`, `top`. It gives the size of `kept`,
 * how many `pixels` were compared, how many of them are `far` off (a channel by more than
 * `step`), the `largest` difference of a channel and the `mean` one.
 */
export async function differ(browser, kept, { bytes, type }, { left = 0, top = 0, step }) {
  const { context, sheet } = await opened(browser)
  try {
    const data = (mime, file) => `data:${mime};base64,${file.toString('base64')}`
    return await sheet.evaluate(differences, { theirs: data('image/jpeg', kept), ours: data(type, bytes), left, top, step })
  } finally {
    await context.close()
  }
}

/** What of a comparison is past its `bound`, in words: the count of pixels that are far off, the mean, or both; nothing where it is within. */
function past(of, bound, whose) {
  const said = []
  if (of.far > bound.most) said.push(`${of.far} of ${whose} ${of.pixels} pixels differ by more than ${bound.step} (the most is ${bound.most})`)
  if (of.mean > bound.mean) said.push(`${whose} pixels differ by ${of.mean.toFixed(2)} in the mean (the most is ${bound.mean})`)
  return said.join(', and ')
}

/**
 * What is wrong with a file that is to be the picture, as sentences; none where it is, within
 * BOUND and MARK_BOUND, the picture this script makes. `kept` is the file's bytes. It draws the
 * picture anew, with `browser`.
 */
export async function faults(browser, kept, root = ROOT) {
  const size = jpegSize(kept)
  if (!size || size.width !== WIDTH || size.height !== HEIGHT) return [`it is not a JPEG of ${WIDTH} by ${HEIGHT} pixels`]
  const found = []
  if (kept.length > MOST_BYTES) found.push(`it is ${kept.length} bytes, and the most is ${MOST_BYTES}`)
  const made = mark(root)
  const ofMark = await differ(browser, kept, { bytes: made.png, type: 'image/png' }, { left: MARK.left, top: MARK.top, step: MARK_BOUND.step })
  const markPast = past(ofMark, MARK_BOUND, 'the mark\'s')
  if (markPast) found.push(`its mark is not this script's mark: ${markPast}`)
  const anew = await drawnBy(browser, page(made, { root }))
  const ofRun = await differ(browser, kept, { bytes: anew, type: 'image/jpeg' }, { step: BOUND.step })
  const runPast = past(ofRun, BOUND, 'its')
  if (runPast) found.push(`it is not the picture a new run makes: ${runPast}`)
  return found
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  const file = join(ROOT, PICTURE)
  const browser = await launch()
  try {
    if (check) {
      let kept = null
      try { kept = readFileSync(file) } catch { /* no such file */ }
      const found = kept ? await faults(browser, kept) : ['there is no such file']
      if (found.length) {
        console.error(`share-picture: ${PICTURE} is not what this script makes: ${found.join('; ')}. Run it without --check and commit the file.`)
        process.exitCode = 1
      } else {
        console.log(`as made    ${PICTURE}  ${kept.length} bytes`)
      }
    } else {
      const jpeg = await drawnBy(browser, page(mark()))
      if (jpeg.length > MOST_BYTES) throw new Error(`share-picture: the picture is ${jpeg.length} bytes, and the most is ${MOST_BYTES}`)
      writeFileSync(file, jpeg)
      console.log(`${PICTURE}  ${jpeg.length} bytes`)
    }
  } finally {
    await browser.close()
  }
}
