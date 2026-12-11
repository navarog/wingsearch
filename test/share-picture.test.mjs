// Holds the picture that a shared link to the site shows, src/assets/ogimage.jpg, and the lines of
// the page's head that name it, as far as files show them. No browser is started here: what a
// browser has to draw to be held, the picture against a new run of its script, is held on the
// build by tools/card-pages/share-picture.test.mjs.
//
// The picture is the logo's mark, the site's name and two lines of type on the logo's own ground,
// made by scripts/images/share-picture.mjs. Until December 2026 it was a screenshot of the list.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LOGO, TAB, colour, compose, drawing, drawn, outlined } from '../scripts/images/pwa-icons.mjs'
import { FONTS, HEIGHT, INK, LINES, MARGIN, MARK, MOST_BYTES, PICTURE, WIDTH, jpegSize, mark, page } from '../scripts/images/share-picture.mjs'
import { SITE } from '../tools/card-pages/card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path))
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

// The screenshot of the list that a shared link showed until December 2026, by its SHA-256.
const BEFORE = 'c4bfc73c2cb6c0932aa796e9de687238440347e6a4df1e195cc3d554ebf823ce'

/** What is wrong with a file that is to be the picture, as far as its bytes say. */
function fileFaults(bytes) {
  const found = [], size = jpegSize(bytes)
  if (!size) return ['it is not a JPEG']
  if (size.width !== WIDTH || size.height !== HEIGHT) found.push(`it is ${size.width} by ${size.height} pixels`)
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) found.push('it does not end as a JPEG ends')
  if (bytes.length > MOST_BYTES) found.push(`it is ${bytes.length} bytes, over ${MOST_BYTES}`)
  // A picture of one flat colour of this size is under 10,000 bytes: such a file holds no mark and no words.
  if (bytes.length < 20_000) found.push(`it is only ${bytes.length} bytes`)
  if (sha256(bytes) === BEFORE) found.push('it is the screenshot of the list that the site showed before')
  return found
}

test('the picture is a JPEG of 1200 by 630 pixels, under 300,000 bytes, and not the screenshot it was', () => {
  assert.deepEqual([WIDTH, HEIGHT, MOST_BYTES], [1200, 630, 300_000])
  assert.equal(PICTURE, 'src/assets/ogimage.jpg', 'the file keeps its name: its address is in links that are already shared')
  const bytes = read(PICTURE)
  assert.deepEqual(fileFaults(bytes), [])
  // The check on copies with one fault each.
  const at = bytes.indexOf(Buffer.from([0xff, 0xc0]))
  assert.ok(at > 0, 'a baseline JPEG, as every reader of a link\'s picture takes')
  const taller = Buffer.from(bytes)
  taller.writeUInt16BE(631, at + 5)
  assert.deepEqual(fileFaults(taller), ['it is 1200 by 631 pixels'])
  assert.deepEqual(fileFaults(Buffer.concat([bytes, Buffer.alloc(MOST_BYTES), Buffer.from([0xff, 0xd9])])), [`it is ${bytes.length + MOST_BYTES + 2} bytes, over ${MOST_BYTES}`])
  assert.deepEqual(fileFaults(bytes.subarray(0, 15_000)), ['it does not end as a JPEG ends', 'it is only 15000 bytes'])
  assert.deepEqual(fileFaults(read('src/assets/icons/pwa/192-any-perch.png')), ['it is not a JPEG'])
})

// The lines of a page's head that say what a shared link to it shows, each by its name.
const LINES_OF_A_PREVIEW = [
  'og:type', 'og:site_name', 'og:title', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:type', 'og:image:alt',
  'og:description', 'twitter:card', 'twitter:image', 'twitter:image:alt',
]

/** What is wrong with what a page's head says of the home page's preview. `size` is the picture's. */
function headFaults(html, size, words) {
  const found = []
  const said = name => [...html.matchAll(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"\\s*/?>`, 'g'))].map(match => match[1])
  const one = name => {
    const all = said(name)
    if (all.length !== 1) found.push(`${name} is said ${all.length} times`)
    return all[0] ?? ''
  }
  const is = (name, wanted) => { const value = one(name); if (value !== wanted) found.push(`${name} is ${JSON.stringify(value)}, not ${JSON.stringify(wanted)}`) }
  is('og:type', 'website')
  is('og:site_name', 'Wingsearch')
  is('og:title', /<title>([^<]*)<\/title>/.exec(html)?.[1])
  is('og:url', SITE)
  is('og:image', SITE + PICTURE.replace(/^src\//, ''))
  is('og:image:width', String(size.width))
  is('og:image:height', String(size.height))
  is('og:image:type', 'image/jpeg')
  const alt = one('og:image:alt')
  for (const line of words) if (!alt.includes(line)) found.push(`og:image:alt does not say ${JSON.stringify(line)}, which the picture does`)
  if (!/logo/.test(alt)) found.push('og:image:alt does not say that the picture shows the logo')
  if (one('og:description').length < 40) found.push('og:description says next to nothing')
  is('twitter:card', 'summary_large_image')
  is('twitter:image', one('og:image'))
  is('twitter:image:alt', alt)
  // The first-party form of a property is `property`, and Twitter's is `name`.
  for (const name of LINES_OF_A_PREVIEW) {
    const kind = name.startsWith('og:') ? 'property' : 'name'
    if (!html.includes(`<meta ${kind}="${name}" `)) found.push(`${name} is not written as <meta ${kind}=...>`)
  }
  return found
}

test('the page\'s head says all that a link\'s preview reads, once each, of the picture as it is', () => {
  const html = read('src/index.html').toString('utf8')
  const size = jpegSize(read(PICTURE)), words = LINES.map(line => line.words)
  assert.deepEqual(headFaults(html, size, words), [])
  // The check on the page with one fault each: a line less, a line twice, and a line that says something else.
  for (const name of LINES_OF_A_PREVIEW) {
    const line = new RegExp(`^ *<meta (?:property|name)="${name}" [^\\n]*\\n`, 'm')
    assert.match(html, line, name)
    assert.notDeepEqual(headFaults(html.replace(line, ''), size, words), [], `without ${name}`)
    assert.notDeepEqual(headFaults(html.replace(line, found => found + found), size, words), [], `with ${name} twice`)
  }
  assert.deepEqual(headFaults(html, { width: 1200, height: 600 }, words), ['og:image:height is "630", not "600"'])
  assert.deepEqual(headFaults(html.replace('<title>Wingsearch - ', '<title>Wingsearch: '), size, words),
    ['og:title is "Wingsearch - Wingspan cards search", not "Wingsearch: Wingspan cards search"'])
  assert.deepEqual(headFaults(html, size, [...words, 'Another line']), ['og:image:alt does not say "Another line", which the picture does'])
  const elsewhere = html.replace(`name="twitter:image" content="${SITE}assets/`, `name="twitter:image" content="${SITE}`)
  assert.deepEqual(headFaults(elsewhere, size, words), [`twitter:image is "${SITE}ogimage.jpg", not "${SITE}assets/ogimage.jpg"`])
})

test('the picture holds the logo\'s mark, the name and two lines, in the site\'s own faces, and nothing from outside', () => {
  assert.deepEqual(LINES.map(line => line.words), ['Wingsearch', 'Search every Wingspan card', 'An unofficial fan site'])
  // Each face is a file of the site, with its row in the folder's README, where its licence is.
  const fonts = read('src/assets/fonts/README.md').toString('utf8')
  for (const line of LINES) assert.ok(FONTS[line.family], `${line.words}: ${line.family} is one of the script's faces`)
  for (const [family, { file }] of Object.entries(FONTS)) {
    assert.match(file, /^src\/assets\/fonts\/[^/]+$/, family)
    assert.ok(existsSync(join(root, file)), `${file} is a file of the site`)
    assert.ok(fonts.includes(`| \`${file.replace('src/assets/fonts/', '')}\` |`), `${file} has a row in src/assets/fonts/README.md`)
  }
  // The lines stand one under the other, the largest first, inside the picture's margins.
  LINES.forEach((line, i) => {
    assert.ok(Number.isInteger(line.top) && Number.isInteger(line.size), line.words)
    if (i) assert.ok(line.top >= LINES[i - 1].top + LINES[i - 1].size && line.size < LINES[i - 1].size, `${line.words} under the line before it, and smaller`)
  })
  assert.ok(LINES.at(-1).top + LINES.at(-1).size <= HEIGHT - MARGIN, 'the last line ends above the lower margin')

  // The page the browser is shown: one picture, three lines, two faces and two colours, all of it written into the page.
  const made = mark()
  const html = page(made)
  const body = /<body>\n([\s\S]*)<\/body>/.exec(html)[1]
  assert.deepEqual(body.trim().split('\n').map(line => /^<([a-z]+)/.exec(line)?.[1]), ['img', 'p', 'p', 'p'])
  assert.deepEqual([...body.matchAll(/<p [^>]*>([^<]*)<\/p>/g)].map(match => match[1]), LINES.map(line => line.words))
  const addresses = [...html.matchAll(/(?:url\(|src=")([a-z]+:)/g)].map(match => match[1])
  assert.deepEqual(addresses, ['data:', 'data:', 'data:'], 'the two faces and the mark, each as data')
  assert.equal((html.match(/url\(|src=|href=/g) || []).length, 3, 'and nothing else that has an address')
  assert.doesNotMatch(html, /https?:|<script|<link|<svg|<canvas|@import|gradient|shadow|border/i)
  assert.deepEqual([...new Set(html.replace(/base64,[A-Za-z0-9+/=]+/g, '').match(/#[0-9a-f]{6}\b/g))].sort(), [made.ground, INK].sort())
  assert.ok(html.includes(`data:image/png;base64,${made.png.toString('base64')}`), 'the picture in the page is the script\'s mark')
})

test('the mark is the drawing\'s shapes at their own size on the drawing\'s ground, with no square and no outline about them', () => {
  const text = read(LOGO).toString('utf8')
  const logo = drawing(text)
  const made = mark()
  assert.equal(made.ground, logo.ground)
  assert.equal(made.ground, /<rect width="512" height="512" fill="(#[0-9a-f]{6})"\/>/.exec(text)[1])
  assert.ok(logo.areas.some(area => '#' + area.colour.map(c => c.toString(16).padStart(2, '0')).join('') === INK), 'the words have a colour of the drawing')
  assert.deepEqual([made.size, made.rgb.length], [MARK.size, MARK.size * MARK.size * 3])
  // A pixel is a unit of the drawing, and the square is the drawing's middle.
  assert.equal(MARK.logo, 512)
  const edge = (512 - MARK.size) / 2
  const at = (rgb, x, y) => {
    assert.ok(x >= edge && y >= edge && x < 512 - edge && y < 512 - edge, `${x}, ${y} is a place of the square`)
    return '#' + [0, 1, 2].map(c => rgb[((y - edge) * MARK.size + x - edge) * 3 + c].toString(16).padStart(2, '0')).join('')
  }
  const hex = (x, y) => at(made.rgb, x, y)
  // The drawing's colours at its places, by the drawing's own numbers.
  const places = {
    'the bird\'s body': [300, 180, '#62430f'], 'its eye': [346, 190, '#f5f6f1'], 'its beak': [395, 205, '#ff9439'], 'its wing': [310, 235, '#26a69a'],
    'its tail': [240, 164, '#62430f'], 'the search field': [360, 336, '#f5f6f1'], 'the field\'s rim': [256, 290, '#62430f'],
    'the word typed into it': [256, 336, '#26a69a'], 'the magnifying glass': [150, 314, '#62430f'], 'the glass\'s middle': [150, 334, '#f5f6f1'],
  }
  for (const [what, [x, y, colour]] of Object.entries(places)) assert.equal(hex(x, y), colour, what)
  // Where the tab's icon has its outline, 20 units about every shape, the picture has its ground.
  const beside = { 'above the body': [318, 136], 'left of the field': [83, 336], 'under the field': [256, 402], 'before the beak': [429, 204], 'the square\'s corner': [edge, edge] }
  for (const [what, [x, y]] of Object.entries(beside)) assert.equal(hex(x, y), made.ground, what)
  // The check on the mark drawn as the tab's icon draws it: each of those places but the corner is then the outline's.
  const rimmed = compose(drawn(outlined(logo.areas, TAB.outline.width, colour(TAB.outline.colour))), MARK.size, MARK.logo, colour(logo.ground))
  for (const [what, [x, y]] of Object.entries(beside).slice(0, -1)) assert.equal(at(rimmed, x, y), TAB.outline.colour, `${what}, with the outline`)
  assert.equal(at(rimmed, edge, edge), made.ground)
  // The shapes' box in the square is the box of the drawing's shapes: 344 by 258 pixels.
  let left = Infinity, top = Infinity, right = -1, bottom = -1
  for (let y = 0; y < MARK.size; y++) {
    for (let x = 0; x < MARK.size; x++) {
      if (hex(x + edge, y + edge) === made.ground) continue
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
  }
  const boxes = logo.areas.map(area => area.box)
  const ofShapes = [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])), Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))]
  assert.deepEqual([left + edge, top + edge, right + 1 + edge, bottom + 1 + edge], ofShapes)
  assert.deepEqual([right + 1 - left, bottom + 1 - top], [344, 258])
  // It stands in the picture's middle square, which is what an app may cut a small picture to, under the upper margin.
  assert.ok(MARK.left >= (WIDTH - HEIGHT) / 2 && MARK.left + MARK.size <= (WIDTH + HEIGHT) / 2, 'inside the middle square')
  assert.equal(MARK.left + MARK.size / 2, WIDTH / 2, 'in the middle, across')
  assert.ok(MARK.top + top >= MARGIN, `the shapes begin ${MARK.top + top} pixels down`)
  assert.ok(MARK.top + bottom + 1 <= LINES[0].top, 'and end above the name')
})
