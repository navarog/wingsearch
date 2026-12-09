#!/usr/bin/env node
// Makes the installed app's icons from the site's logo file, by plain compositing:
// a ground of one opaque colour, and the logo, scaled as a whole, laid on its middle.
//
//   node scripts/images/pwa-icons.mjs           writes the files into src/assets/icons/pwa/
//   node scripts/images/pwa-icons.mjs --check   writes nothing; fails on a file that is not what this makes
//
// The logo is src/assets/icons/pwa/original.png: black on transparent, drawn to the picture's edges.
// The ground is the manifest's `background_color`, so the icon and the splash have one ground.
// No pixel of the logo is drawn anew, recoloured or cut: every pixel written is the plain average
// of the logo's pixels that it covers, laid over the ground by their alpha.
//
// Why the icons are opaque, and why there are two kinds:
// - A browser lays a `maskable` icon that has transparent pixels "onto a solid fill (e.g., white)
//   of the user agent's choice" (W3C, Web Application Manifest, "Icon masks and safe zone",
//   https://www.w3.org/TR/appmanifest/). The logo is black: on a fill that is black it is gone.
// - A `maskable` icon may be cut down to its safe zone, a circle about its middle with a radius
//   of two fifths of its width (the same section), so there the logo is made small enough to lie
//   inside that circle.
//   An icon for `any` purpose is shown as it is, so there the logo is larger.
// - iOS takes the page's `apple-touch-icon`, and "The background of the icon is not transparent"
//   is what it should be ("Does not provide a valid apple-touch-icon",
//   https://developer.chrome.com/docs/lighthouse/pwa/apple-touch-icon).
//
// It gives the same bytes on every machine: the sums are whole numbers, and the PNG is written
// here, with a compression of its own that does not depend on the zlib a Node is built with.
// test/pwa-icons.test.mjs holds the committed files to what this makes.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'
import { PNG } from 'pngjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
export const FOLDER = 'src/assets/icons/pwa'
export const LOGO = `${FOLDER}/original.png`
export const MANIFEST = 'src/manifest.webmanifest'

/**
 * What is made: the file, its width in pixels, and the width the logo's picture has in it.
 * A name has to begin with a digit, or angular.json does not copy the file into the build.
 * In the logo's picture the farthest drawn pixel is 0.638 of the width from the middle.
 * At three quarters it is 0.479 from the middle, inside the circle that touches the edges;
 * at 19/32 it is 0.379 from the middle, inside the safe zone of a maskable icon (a radius of 0.40).
 */
export const ICONS = [
  { name: '192-any.png', size: 192, logo: 144 },
  { name: '512-any.png', size: 512, logo: 384 },
  { name: '192-maskable.png', size: 192, logo: 114 },
  { name: '512-maskable.png', size: 512, logo: 304 },
  { name: '180-apple-touch-icon.png', size: 180, logo: 135 },
]

/** `#rrggbb` as three numbers. */
export function colour(text) {
  const found = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text)
  if (!found) throw new Error(`pwa-icons: the ground has to be written as #rrggbb, not as ${JSON.stringify(text)}`)
  return found.slice(1).map(pair => parseInt(pair, 16))
}

/** For one axis: which pixels of the logo each pixel of the icon covers, and how much of each. */
function shares(size, logo, source) {
  // Lengths in units of 1/(2 * logo) of a logo pixel, so that every edge falls on a whole number.
  const sourcePixel = 2 * logo, iconPixel = 2 * source
  return Array.from({ length: size }, (_, at) => {
    const from = (2 * at - (size - logo)) * source, to = from + iconPixel
    const covered = []
    for (let pixel = Math.max(0, Math.floor(from / sourcePixel)); pixel < source && pixel * sourcePixel < to; pixel++) {
      const share = Math.min(to, (pixel + 1) * sourcePixel) - Math.max(from, pixel * sourcePixel)
      if (share > 0) covered.push([pixel, share])
    }
    return covered
  })
}

/** The logo (RGBA, square), `logo` pixels wide, on the middle of a square of `size` pixels of the ground: RGB. */
export function compose(picture, size, logo, ground) {
  const source = picture.width
  if (picture.height !== source) throw new Error('pwa-icons: the logo file has to be square')
  if (logo > source) throw new Error('pwa-icons: the logo is only ever made smaller, never larger')
  const axis = shares(size, logo, source)
  const whole = 4 * source * source * 255 // every share of one pixel of the icon, times a full alpha
  const rgb = new Uint8Array(size * size * 3)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let alpha = 0, red = 0, green = 0, blue = 0
      for (const [sy, shareY] of axis[y]) {
        for (const [sx, shareX] of axis[x]) {
          const at = (sy * source + sx) * 4, weight = shareY * shareX * picture.data[at + 3]
          alpha += weight
          red += weight * picture.data[at]
          green += weight * picture.data[at + 1]
          blue += weight * picture.data[at + 2]
        }
      }
      const sums = [red, green, blue]
      for (let c = 0; c < 3; c++) rgb[(y * size + x) * 3 + c] = rounded(sums[c] + ground[c] * (whole - alpha), whole)
    }
  }
  return rgb
}

/** `above / below` to the nearest whole number, in whole numbers only. */
function rounded(above, below) {
  let result = Math.floor((2 * above + below) / (2 * below))
  while (result * 2 * below > 2 * above + below) result--
  while ((result + 1) * 2 * below <= 2 * above + below) result++
  return result
}

/** An RGB picture as a PNG file. */
export function png(size, rgb) {
  const row = size * 3
  const lines = Buffer.alloc((row + 1) * size)
  for (let y = 0; y < size; y++) {
    const at = y * (row + 1)
    // Each line says how it differs from the line above it (the first: from the pixel before).
    lines[at] = y ? 2 : 1
    for (let i = 0; i < row; i++) {
      const before = y ? rgb[(y - 1) * row + i] : i >= 3 ? rgb[i - 3] : 0
      lines[at + 1 + i] = (rgb[y * row + i] - before) & 255
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 2, 0, 0, 0], 8) // eight bits a channel, RGB, no alpha channel
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), ends = Buffer.alloc(8)
    ends.writeUInt32BE(data.length, 0)
    ends.writeUInt32BE(crc32(body), 4)
    return Buffer.concat([ends.subarray(0, 4), body, ends.subarray(4)])
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', packed(lines)), chunk('IEND', Buffer.alloc(0)),
  ])
}

const LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
const EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]

/**
 * The bytes as a zlib stream (RFC 1950, RFC 1951): one block with the fixed codes, in which a run
 * of one byte is written as "the byte before, so many times". Most of an icon is such runs.
 */
function packed(bytes) {
  const out = [0x78, 0x01]
  let held = 0, count = 0
  const put = (value, length) => {
    held |= value << count
    count += length
    while (count >= 8) { out.push(held & 255); held >>>= 8; count -= 8 }
  }
  const code = (value, length) => { // a code goes in from its highest bit
    for (let bit = length - 1; bit >= 0; bit--) put((value >> bit) & 1, 1)
  }
  const symbol = s => s < 144 ? code(0x30 + s, 8) : s < 256 ? code(0x190 + s - 144, 9) : s < 280 ? code(s - 256, 7) : code(0xc0 + s - 280, 8)
  put(1, 1) // the last block
  put(1, 2) // with the fixed codes
  for (let at = 0; at < bytes.length;) {
    let run = 0
    if (at > 0) while (run < 258 && at + run < bytes.length && bytes[at + run] === bytes[at - 1]) run++
    if (run < 3) { symbol(bytes[at]); at++; continue }
    let step = LENGTHS.length - 1
    while (LENGTHS[step] > run) step--
    symbol(257 + step)
    if (EXTRA[step]) put(run - LENGTHS[step], EXTRA[step])
    code(0, 5) // one byte back
    at += run
  }
  symbol(256)
  if (count) out.push(held & 255)
  let a = 1, b = 0
  for (const byte of bytes) { a = (a + byte) % 65521; b = (b + a) % 65521 }
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(((b << 16) | a) >>> 0)
  return Buffer.concat([Buffer.from(out), sum])
}

/** Every icon as the bytes of its file, by name. `root` is the repository. */
export function make(root = ROOT) {
  const picture = PNG.sync.read(readFileSync(join(root, LOGO)))
  const ground = colour(JSON.parse(readFileSync(join(root, MANIFEST), 'utf8')).background_color)
  return new Map(ICONS.map(({ name, size, logo }) => [name, png(size, compose(picture, size, logo, ground))]))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  let wrong = 0
  for (const [name, bytes] of make()) {
    const file = join(ROOT, FOLDER, name)
    if (check) {
      let there = null
      try { there = readFileSync(file) } catch { /* no such file */ }
      const same = there !== null && there.equals(bytes)
      if (!same) wrong++
      console.log(`${same ? 'as made   ' : there ? 'NOT AS MADE' : 'MISSING   '} ${FOLDER}/${name}`)
    } else {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, bytes)
      console.log(`${FOLDER}/${name}  ${bytes.length} bytes`)
    }
  }
  if (wrong) {
    console.error(`pwa-icons: ${wrong} file(s) are not what this script makes of ${LOGO} and the manifest's background_color. Run it without --check and commit the files.`)
    process.exit(1)
  }
}
