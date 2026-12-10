#!/usr/bin/env node
// Makes every picture of the site's logo from the logo's drawing: the icons of the installed app
// and the tab's icon. The drawing is scripts/images/logo.svg, a square ground and a few flat shapes
// on it: a round bird sitting on a search field. It was drawn as code by an AI model for this site
// in December 2026 (README.md, "Special thanks", has the whole sentence).
//
//   node scripts/images/pwa-icons.mjs           writes the files into src/assets/icons/pwa/ and src/favicon.ico
//   node scripts/images/pwa-icons.mjs --check   writes nothing; fails on a file that is not what this makes
//
// The script reads the drawing's shapes and draws them itself: a ground of one opaque colour, the
// drawing's own, and on it the shapes as the file gives them, scaled as a whole about the middle.
// No shape is changed, left out or recoloured. A pixel is the plain average of what the shapes
// cover of it. The repository holds no other program that draws an SVG but a browser, and
// e2e/logo.spec.ts holds each file to what the tests' browser draws of the same file.
// The ground is also the manifest's `background_color`, so the icon and the splash have one ground.
//
// Why the icons are opaque, and why there are two kinds:
// - A browser lays a `maskable` icon that has transparent pixels "onto a solid fill (e.g., white)
//   of the user agent's choice" (W3C, Web Application Manifest, "Icon masks and safe zone",
//   https://www.w3.org/TR/appmanifest/), so a transparent icon's ground is the platform's choice.
// - A `maskable` icon may be cut down to its safe zone, a circle about its middle with a radius
//   of two fifths of its width (the same section). The drawing lies inside that circle as it
//   is, so there it has its own size.
//   An icon for `any` purpose is shown as it is, so there the shapes are a quarter larger.
// - iOS takes the page's `apple-touch-icon`, and "The background of the icon is not transparent"
//   is what it should be ("Does not provide a valid apple-touch-icon",
//   https://developer.chrome.com/docs/lighthouse/pwa/apple-touch-icon).
//
// It gives the same bytes on every machine: the drawing's numbers are whole, a pixel is tried at
// the middles of the sixteenths of a unit of the drawing (odd thirty-seconds, which a machine
// holds exactly), the sums are whole numbers, and the PNG is written here, with a compression of
// its own that does not depend on the zlib a Node is built with.
// test/pwa-icons.test.mjs holds the committed files to what this makes.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
export const FOLDER = 'src/assets/icons/pwa'
export const LOGO = 'scripts/images/logo.svg'
export const MANIFEST = 'src/manifest.webmanifest'
export const FAVICON = 'src/favicon.ico'

/**
 * What is made: the file, its width in pixels, and how large the drawing's shapes are in it.
 * A name has to begin with a digit, or angular.json does not copy the file into the build, and
 * a changed icon gets a new name: a browser may not look again at an address it knows.
 * The drawing is 512 units wide, and its farthest drawn point is 197 units from the middle.
 * As it is (1/1) that is 0.385 of the width, inside the safe zone of a maskable icon (a radius
 * of 0.40); a quarter larger (5/4) it is 0.481, inside the circle that touches the tile's edges.
 */
export const ICONS = [
  { name: '192-any-perch.png', size: 192, scale: [5, 4] },
  { name: '512-any-perch.png', size: 512, scale: [5, 4] },
  { name: '192-maskable-perch.png', size: 192, scale: [1, 1] },
  { name: '512-maskable-perch.png', size: 512, scale: [1, 1] },
  { name: '180-apple-touch-icon-perch.png', size: 180, scale: [5, 4] },
]

/**
 * The tab's icon: one file of three pictures, in the sizes it always had. Its address does not change.
 * A tab shows it 16 pixels wide and whole, so there the shapes are three eighths larger (11/8) and
 * reach to 0.46 of the width at either side: at 16 pixels the bird is then seven pixels wide, not five.
 */
export const TAB = { sizes: [16, 32, 48], scale: [11, 8] }

/** `#rrggbb` as three numbers. */
export function colour(text) {
  const found = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text)
  if (!found) throw new Error(`pwa-icons: the ground has to be written as #rrggbb, not as ${JSON.stringify(text)}`)
  return found.slice(1).map(pair => parseInt(pair, 16))
}

// ---- The drawing, read ----

/** The drawing's side in its own units. A pixel is tried at the middle of each sixteenth of a unit, which this number makes exact. */
const SIDE = 512
/** What a shape of each kind may say. Anything else in the file stops the script: it draws no more than this. */
const MAY_SAY = {
  rect: ['x', 'y', 'width', 'height', 'rx', 'fill', 'stroke', 'stroke-width'],
  circle: ['cx', 'cy', 'r', 'fill', 'stroke', 'stroke-width'],
  path: ['d', 'fill', 'stroke', 'stroke-width', 'stroke-linecap'],
}
/** How many straight pieces a curve of a path is drawn as. */
const PIECES = 64

/**
 * The drawing as this script draws it: `ground`, the colour of the square it lies on, and `areas`,
 * what is painted on the ground in the file's order, each with its colour, the box it lies in and
 * `holds(x, y)`. A shape is filled first and then stroked, as a browser does it.
 * The file is a plain drawing or the script stops: a square ground, then rects, circles and paths
 * in flat colours. No picture, script, text, style, link or address has a place in it.
 */
export function drawing(text) {
  const stop = why => { throw new Error(`pwa-icons: ${LOGO} ${why}`) }
  const whole = new RegExp(`^<svg xmlns="http://www\\.w3\\.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}">\\n([\\s\\S]*)</svg>\\n$`).exec(text)
  if (!whole) stop(`has to begin with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}"> and end with </svg>`)
  const shapes = []
  const rest = whole[1].replace(/<!--(?:(?!--)[\s\S])*-->/g, '')
    .replace(/<(rect|circle|path)((?:\s+[a-z-]+="[^"<>&]*")*)\s*\/>/g, (all, kind, said) => {
      const shape = { kind }
      for (const [, name, value] of said.matchAll(/\s+([a-z-]+)="([^"]*)"/g)) {
        if (!MAY_SAY[kind].includes(name)) stop(`says ${name} on a ${kind}, which this script does not draw`)
        if (name in shape) stop(`says ${name} twice on one ${kind}`)
        shape[name] = value
      }
      shapes.push(shape)
      return ''
    })
  if (rest.trim()) stop(`holds something that is not a comment, a rect, a circle or a path: ${rest.trim().slice(0, 60)}`)
  const number = (shape, name, least = -Infinity) => {
    const value = shape[name] ?? (name === 'x' || name === 'y' || name === 'rx' ? '0' : undefined)
    if (!/^-?\d+(?:\.\d+)?$/.test(value ?? '') || Number(value) < least) stop(`has a ${shape.kind} whose ${name} is ${JSON.stringify(value)}`)
    return Number(value)
  }
  /** A paint of a shape: a colour as three numbers, or null for "none". A shape says its fill itself. */
  const paint = (shape, name) => {
    const value = shape[name] ?? (name === 'stroke' ? 'none' : undefined)
    if (value === 'none') return null
    if (!/^#[0-9a-f]{6}$/.test(value ?? '')) stop(`has a ${shape.kind} whose ${name} is ${JSON.stringify(value)}, not none or a colour written #rrggbb in small letters`)
    return colour(value)
  }

  const [first, ...others] = shapes
  const isGround = first && first.kind === 'rect' && Object.keys(first).sort().join() === 'fill,height,kind,width'
    && number(first, 'width') === SIDE && number(first, 'height') === SIDE && paint(first, 'fill')
  if (!isGround) stop(`has to begin with its ground: <rect width="${SIDE}" height="${SIDE}" fill="#rrggbb"/>`)

  const areas = []
  const area = (rgb, [left, top, right, bottom], holds) => areas.push({ colour: rgb, box: [left, top, right, bottom], holds })
  for (const shape of others) {
    const fill = paint(shape, 'fill'), stroke = paint(shape, 'stroke')
    const pen = stroke ? number(shape, 'stroke-width', 0) / 2 : 0
    if (!stroke && 'stroke-width' in shape) stop(`has a ${shape.kind} with a stroke-width and no stroke`)
    if (shape.kind === 'rect') {
      const x = number(shape, 'x'), y = number(shape, 'y'), width = number(shape, 'width', 0), height = number(shape, 'height', 0)
      const corner = Math.min(number(shape, 'rx', 0), width / 2, height / 2)
      if (fill) area(fill, [x, y, x + width, y + height], cornered(x, y, width, height, corner))
      if (stroke) {
        // Along a rounded rect, a line of even width ends at two rounded rects: one outside it, one inside.
        const outer = cornered(x - pen, y - pen, width + 2 * pen, height + 2 * pen, corner ? corner + pen : 0)
        const inner = width > 2 * pen && height > 2 * pen
          ? cornered(x + pen, y + pen, width - 2 * pen, height - 2 * pen, Math.max(0, corner - pen)) : () => false
        area(stroke, [x - pen, y - pen, x + width + pen, y + height + pen], (px, py) => outer(px, py) && !inner(px, py))
      }
    } else if (shape.kind === 'circle') {
      const cx = number(shape, 'cx'), cy = number(shape, 'cy'), r = number(shape, 'r', 0)
      const within = (radius, px, py) => (px - cx) * (px - cx) + (py - cy) * (py - cy) <= radius * radius
      if (fill) area(fill, [cx - r, cy - r, cx + r, cy + r], (px, py) => within(r, px, py))
      if (stroke) {
        area(stroke, [cx - r - pen, cy - r - pen, cx + r + pen, cy + r + pen],
          (px, py) => within(r + pen, px, py) && !(r > pen && within(r - pen, px, py)))
      }
    } else {
      const { lines, straight, closed } = outline(shape.d ?? '', why => stop(`has a path that ${why}`))
      if (fill) {
        if (stroke || !closed) stop('has a filled path that is stroked as well or is not closed with Z: this script draws neither')
        const xs = lines.flat().map(point => point[0]), ys = lines.flat().map(point => point[1])
        area(fill, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], wound(lines))
      }
      if (stroke) {
        // The one stroked path this script draws: a single straight line with round ends.
        if (fill || !straight || closed || shape['stroke-linecap'] !== 'round') {
          stop('has a stroked path that is not one straight line with stroke-linecap="round" and fill="none"')
        }
        const [[x1, y1], [x2, y2]] = lines[0]
        area(stroke, [Math.min(x1, x2) - pen, Math.min(y1, y2) - pen, Math.max(x1, x2) + pen, Math.max(y1, y2) + pen],
          (px, py) => {
            const along = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / ((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1))
            const at = along < 0 ? 0 : along > 1 ? 1 : along
            const dx = px - (x1 + at * (x2 - x1)), dy = py - (y1 + at * (y2 - y1))
            return dx * dx + dy * dy <= pen * pen
          })
      } else if ('stroke-linecap' in shape) stop('has a path with a stroke-linecap and no stroke')
      if (!fill && !stroke) stop('has a path that paints nothing')
    }
  }
  return { ground: first.fill, areas }
}

/** Whether a point lies in a rect with rounded corners. */
function cornered(x, y, width, height, corner) {
  return (px, py) => {
    if (px < x || px > x + width || py < y || py > y + height) return false
    const dx = px < x + corner ? x + corner - px : px > x + width - corner ? px - (x + width - corner) : 0
    const dy = py < y + corner ? y + corner - py : py > y + height - corner ? py - (y + height - corner) : 0
    return dx * dx + dy * dy <= corner * corner
  }
}

/**
 * The `d` of a path as lines of points, one line for each part that begins with M.
 * It reads M, L, H, V, C and Z in capitals, which is every command the drawing has; a curve
 * becomes PIECES straight pieces. `straight`: the path is one line from one point to another.
 */
function outline(d, stop) {
  const words = d.match(/[A-Za-z]|-?\d+(?:\.\d+)?|[^\s,]/g) || []
  const lines = []
  let at = 0, closed = words.length > 0, curved = false, line = null, x = 0, y = 0
  const next = () => {
    if (!/^-?\d/.test(words[at] ?? '')) stop(`has ${JSON.stringify(words[at])} where a number has to stand`)
    return Number(words[at++])
  }
  while (at < words.length) {
    const command = words[at++]
    if (command === 'M') {
      if (line) closed = false // the part before was left open
      line = [[x = next(), y = next()]]
      lines.push(line)
    } else if (!line) stop('does not begin with M')
    else if (command === 'L') line.push([x = next(), y = next()])
    else if (command === 'H') line.push([x = next(), y])
    else if (command === 'V') line.push([x, y = next()])
    else if (command === 'C') {
      const [x1, y1, x2, y2, x3, y3] = [next(), next(), next(), next(), next(), next()]
      for (let piece = 1; piece <= PIECES; piece++) {
        const t = piece / PIECES, s = 1 - t
        line.push([
          s * s * s * x + 3 * s * s * t * x1 + 3 * s * t * t * x2 + t * t * t * x3,
          s * s * s * y + 3 * s * s * t * y1 + 3 * s * t * t * y2 + t * t * t * y3,
        ])
      }
      x = x3
      y = y3
      curved = true
    } else if (command === 'Z') {
      [x, y] = line[0]
      line = null
    } else stop(`has the command ${JSON.stringify(command)}, which this script does not draw`)
  }
  if (line) closed = false
  if (!lines.length) stop('draws nothing')
  return { lines, closed, straight: lines.length === 1 && lines[0].length === 2 && !curved }
}

/** Whether a point lies inside closed lines, by how often they wind round it (a browser's rule for a fill). */
function wound(lines) {
  const pieces = lines.flatMap(line => line.map((point, i) => [...point, ...line[i + 1 < line.length ? i + 1 : 0]]))
  // The points are asked for row by row, so the pieces that cross a row are found once for it.
  let row = NaN, crossing = []
  return (px, py) => {
    if (py !== row) {
      row = py
      crossing = pieces.filter(([, y1, , y2]) => (y1 <= py) !== (y2 <= py))
    }
    let turns = 0
    for (const [x1, y1, x2, y2] of crossing) {
      const side = (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1)
      if (y1 <= py) { if (side > 0) turns++ } else if (side < 0) turns--
    }
    return turns !== 0
  }
}

// ---- The drawing, drawn ----

/** The shapes are first drawn MASTER pixels wide, and each of those pixels is tried at TRIES by TRIES points. */
const MASTER = 2048, TRIES = 4

/**
 * The drawing's shapes without their ground, MASTER pixels wide: RGBA, as a PNG reader would give it.
 * A pixel's alpha is the share of its points that a shape holds, and its colour the average of
 * the colours at those points: at each point, the colour of the last shape that holds it.
 */
export function drawn(areas) {
  const perUnit = MASTER * TRIES / SIDE // points along one unit of the drawing: a whole number
  const data = new Uint8Array(MASTER * MASTER * 4)
  // Each area's box in pixels of the picture, a pixel wider than it is and no wider than the picture.
  const boxes = areas.map(({ box }) => [
    Math.max(0, Math.floor(box[0] * MASTER / SIDE) - 1), Math.max(0, Math.floor(box[1] * MASTER / SIDE) - 1),
    Math.min(MASTER - 1, Math.ceil(box[2] * MASTER / SIDE) + 1), Math.min(MASTER - 1, Math.ceil(box[3] * MASTER / SIDE) + 1),
  ])
  const held = new Uint32Array(MASTER), red = new Uint32Array(MASTER), green = new Uint32Array(MASTER), blue = new Uint32Array(MASTER)
  for (let y = 0; y < MASTER; y++) {
    const inRow = areas.map((_, i) => i).filter(i => y >= boxes[i][1] && y <= boxes[i][3])
    if (!inRow.length) continue
    const from = Math.min(...inRow.map(i => boxes[i][0])), to = Math.max(...inRow.map(i => boxes[i][2]))
    held.fill(0, from, to + 1)
    red.fill(0, from, to + 1)
    green.fill(0, from, to + 1)
    blue.fill(0, from, to + 1)
    for (let ty = 0; ty < TRIES; ty++) {
      const py = (2 * (y * TRIES + ty) + 1) / (2 * perUnit)
      for (let x = from; x <= to; x++) {
        for (let tx = 0; tx < TRIES; tx++) {
          const px = (2 * (x * TRIES + tx) + 1) / (2 * perUnit)
          // The colour at a point is the colour of the last area that holds it.
          for (let k = inRow.length - 1; k >= 0; k--) {
            const i = inRow[k]
            if (x < boxes[i][0] || x > boxes[i][2] || !areas[i].holds(px, py)) continue
            held[x]++
            red[x] += areas[i].colour[0]
            green[x] += areas[i].colour[1]
            blue[x] += areas[i].colour[2]
            break
          }
        }
      }
    }
    for (let x = from; x <= to; x++) {
      if (!held[x]) continue
      const at = (y * MASTER + x) * 4
      data[at] = rounded(red[x], held[x])
      data[at + 1] = rounded(green[x], held[x])
      data[at + 2] = rounded(blue[x], held[x])
      data[at + 3] = rounded(255 * held[x], TRIES * TRIES)
    }
  }
  return { width: MASTER, height: MASTER, data }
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

/** A picture of the logo (RGBA, square) made `logo` pixels wide, on the middle of a square of `size` pixels of the ground: RGB. */
export function compose(picture, size, logo, ground) {
  const source = picture.width
  if (picture.height !== source) throw new Error('pwa-icons: the logo\'s picture has to be square')
  if (logo > source) throw new Error('pwa-icons: the logo\'s picture is only ever made smaller, never larger')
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

/**
 * Pictures (RGB, square, each with its width) as one .ico file. Each is a bitmap of 32 bits a pixel
 * with nothing see-through, the form the tab's icon always had, which every reader of such a file knows.
 */
export function ico(pictures) {
  const images = pictures.map(([size, rgb]) => {
    const header = Buffer.alloc(40)
    header.writeUInt32LE(40, 0)
    header.writeInt32LE(size, 4)
    header.writeInt32LE(size * 2, 8) // the colours and, after them, the mask
    header.writeUInt16LE(1, 12)
    header.writeUInt16LE(32, 14)
    header.writeUInt32LE(size * size * 4, 20)
    const colours = Buffer.alloc(size * size * 4)
    for (let y = 0; y < size; y++) { // the lowest line first, and blue before red
      for (let x = 0; x < size; x++) {
        const from = ((size - 1 - y) * size + x) * 3, to = (y * size + x) * 4
        colours.set([rgb[from + 2], rgb[from + 1], rgb[from], 255], to)
      }
    }
    const mask = Buffer.alloc(size * Math.ceil(size / 32) * 4) // one bit a pixel, all 0: every pixel shows
    return Buffer.concat([header, colours, mask])
  })
  const head = Buffer.alloc(6 + 16 * images.length)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(images.length, 4)
  let at = head.length
  images.forEach((image, i) => {
    const entry = 6 + 16 * i, size = pictures[i][0]
    if (size > 255) throw new Error('pwa-icons: a picture of the tab\'s icon is at most 255 pixels wide')
    head.set([size, size], entry)
    head.writeUInt16LE(1, entry + 4)
    head.writeUInt16LE(32, entry + 6)
    head.writeUInt32LE(image.length, entry + 8)
    head.writeUInt32LE(at, entry + 12)
    at += image.length
  })
  return Buffer.concat([head, ...images])
}

/**
 * The pictures of an .ico file whose pictures are bitmaps of 32 bits a pixel, as this script and
 * the file before it wrote them: each with its `size` and its pixels as RGBA from the top line down.
 * Any other .ico is refused with a sentence.
 */
export function tabPictures(bytes) {
  const no = why => { throw new Error(`not an .ico file this script reads: ${why}`) }
  if (bytes.length < 6 || bytes.readUInt16LE(0) !== 0 || bytes.readUInt16LE(2) !== 1) no('it does not begin as one')
  return Array.from({ length: bytes.readUInt16LE(4) }, (_, i) => {
    const entry = 6 + 16 * i
    if (entry + 16 > bytes.length) no('its list of pictures is cut short')
    const size = bytes[entry], length = bytes.readUInt32LE(entry + 8), at = bytes.readUInt32LE(entry + 12)
    if (!size || bytes[entry + 1] !== size) no(`picture ${i + 1} is not a square of at most 255 pixels`)
    if (at + length > bytes.length || length < 40 + size * size * 4) no(`picture ${i + 1} is cut short`)
    if (bytes.readUInt32LE(at) !== 40 || bytes.readInt32LE(at + 4) !== size || bytes.readInt32LE(at + 8) !== 2 * size
      || bytes.readUInt16LE(at + 14) !== 32 || bytes.readUInt32LE(at + 16) !== 0) no(`picture ${i + 1} is not a plain bitmap of 32 bits a pixel`)
    const data = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const from = at + 40 + ((size - 1 - y) * size + x) * 4, to = (y * size + x) * 4
        data.set([bytes[from + 2], bytes[from + 1], bytes[from], bytes[from + 3]], to)
      }
    }
    return { size, data }
  })
}

/** The drawing's shapes as a picture, kept for each text they were read from: drawing them takes the longest. */
const pictures = new Map()

/**
 * Every file as its bytes, by its path in the repository: the icons and the tab's icon.
 * `root` is the repository; `text` is the drawing, where it is not to be read from its file.
 */
export function make(root = ROOT, text = readFileSync(join(root, LOGO), 'utf8')) {
  const logo = drawing(text)
  if (!pictures.has(text)) pictures.set(text, drawn(logo.areas))
  const ground = colour(logo.ground)
  const tile = (size, [above, below]) => {
    if (size * above % below) throw new Error(`pwa-icons: ${size} pixels times ${above}/${below} is no whole number of pixels`)
    return compose(pictures.get(text), size, size * above / below, ground)
  }
  const made = new Map(ICONS.map(({ name, size, scale }) => [`${FOLDER}/${name}`, png(size, tile(size, scale))]))
  made.set(FAVICON, ico(TAB.sizes.map(size => [size, tile(size, TAB.scale)])))
  return made
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  const background = JSON.parse(readFileSync(join(ROOT, MANIFEST), 'utf8')).background_color
  const ground = drawing(readFileSync(join(ROOT, LOGO), 'utf8')).ground
  let wrong = 0
  for (const [path, bytes] of make()) {
    const file = join(ROOT, path)
    if (check) {
      let there = null
      try { there = readFileSync(file) } catch { /* no such file */ }
      const same = there !== null && there.equals(bytes)
      if (!same) wrong++
      console.log(`${same ? 'as made   ' : there ? 'NOT AS MADE' : 'MISSING   '} ${path}`)
    } else {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, bytes)
      console.log(`${path}  ${bytes.length} bytes`)
    }
  }
  if (wrong) {
    console.error(`pwa-icons: ${wrong} file(s) are not what this script makes of ${LOGO}. Run it without --check and commit the files.`)
    process.exit(1)
  }
  if (String(background).toLowerCase() !== ground) {
    console.error(`pwa-icons: the manifest's background_color is ${background} and the drawing's ground is ${ground}. `
      + 'They are one colour: the icons stand on the drawing\'s ground, and the splash on the manifest\'s.')
    process.exit(1)
  }
}
