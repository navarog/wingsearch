// The picture a stranger sent: what the file is, read from its bytes before anything decodes it,
// and the work on its pixels once it is decoded.
//
// Nothing here runs or follows anything in the file. The first half reads headers only, with
// every length checked against the file's own size, and refuses a file that is not a PNG or a
// JPEG, that is larger than the form allows, or whose header promises more pixels than the
// limit: a small file that would unpack to a huge picture never reaches the decoder. The second
// half works on plain arrays of pixels (`{ width, height, data }`, four bytes a pixel, red green
// blue alpha) and knows nothing of files.

import { lstatSync, readFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { inflateSync } from 'node:zlib'
import { Refusal, show } from './form.mjs'
import { ASKED_SHAPE, WINDOWS, artBox } from './card-window.mjs'

export const LIMITS = {
  /** GitHub takes a picture of at most 10 MB in an issue. */
  bytes: 10 * 1024 * 1024,
  /** What the form asks for: at least 900 x 1350, upright, 2 wide by 3 tall. */
  minWidth: 900,
  minHeight: 1350,
  /** How far the shape may be from 2:3: three percent takes the site's own 450 x 685 pictures. */
  shapeTolerance: 0.03,
  /** No picture is decoded above this. A scan of A4 paper at 600 dots an inch has 35 million. */
  pixels: 40_000_000,
  side: 12_000,
  /** A packed text in the file is unpacked up to this many bytes and no further. */
  text: 256 * 1024,
  /**
   * All the packed texts of one file together are unpacked up to this many bytes; the rest stay
   * packed. A text that does not unpack counts for all the room it was given.
   */
  unpacked: 1024 * 1024,
}

/** The size the pack stores: 2:3, as wide as the widest of the existing packs (440 to 683 px). */
export const STORED = { width: 680, height: 1020 }

/** Pixels are worked on at up to twice the stored size; a larger picture is scaled down first. */
export const WORK = { width: 2 * STORED.width, height: 2 * STORED.height }

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const EXTENSIONS = { '.png': 'PNG', '.jpg': 'JPEG', '.jpeg': 'JPEG' }
const number = value => value.toLocaleString('en-US')

/** What a file that is neither PNG nor JPEG begins like, for the sentence that refuses it. */
function looksLike(bytes) {
  const start = bytes.subarray(0, 16).toString('latin1')
  const text = bytes.subarray(0, 256).toString('latin1').trimStart().toLowerCase()
  if (start.startsWith('GIF8')) return 'a GIF'
  if (start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP') return 'a WebP'
  if (start.startsWith('BM')) return 'a BMP'
  if (start.startsWith('%PDF')) return 'a PDF'
  if (start.startsWith('II*\0') || start.startsWith('MM\0*')) return 'a TIFF'
  if (start.slice(4, 8) === 'ftyp') return 'a HEIC, AVIF or video file'
  if (text.startsWith('<svg') || text.startsWith('<?xml') || text.startsWith('<!doctype') || text.startsWith('<html')) {
    return 'an SVG or another text of markup'
  }
  return `neither (it begins with the bytes ${bytes.subarray(0, 8).toString('hex')})`
}

/** Reads the file, refusing one that is not a plain file or is larger than the form allows. */
export function readPicture(path) {
  let info
  try {
    info = lstatSync(path)
    if (info.isSymbolicLink()) info = null
  } catch {
    info = null
  }
  if (!info || !info.isFile()) throw new Refusal(`${path} is not a file.`)
  if (info.size > LIMITS.bytes) {
    throw new Refusal(`${basename(path)} is ${number(info.size)} bytes; the form takes at most ${number(LIMITS.bytes)} (10 MB). It was not read.`)
  }
  return readFileSync(path)
}

/**
 * A text without the zero bytes that pad its end. Counted from the end, not found with a pattern:
 * `/\0+$/` starts again at every zero, which took 17 seconds on 160 kB of them and four times as
 * long for every doubling.
 */
function printable(text) {
  let end = text.length
  while (end > 0 && text.charCodeAt(end - 1) === 0) end--
  return end === text.length ? text : text.slice(0, end)
}

/** How many different things a file carries are named; a file can be made to carry a million. */
const NAMED_MOST = 12

/** Walks the chunks of a PNG: its size, and every chunk that says something about the file. */
function readPng(bytes) {
  const broken = why => new Refusal(`The file is a broken PNG (${why}).`)
  const found = { kind: 'PNG', type: 'image/png', texts: [], others: new Set(), unread: false }
  let at = PNG.length
  let ended = false
  let unpacked = 0
  let leftPacked = 0
  for (let count = 0; at + 12 <= bytes.length; count++) {
    const length = bytes.readUInt32BE(at)
    const type = bytes.toString('latin1', at + 4, at + 8)
    if (length > bytes.length - at - 12) throw broken('a chunk runs past the end of the file')
    const data = bytes.subarray(at + 8, at + 8 + length)
    at += 12 + length
    if (count === 0) {
      if (type !== 'IHDR' || length !== 13) throw broken('it does not begin with its header')
      found.width = data.readUInt32BE(0)
      found.height = data.readUInt32BE(4)
      continue
    }
    if (type === 'IEND') {
      ended = true
      break
    }
    if (type === 'acTL') throw new Refusal('The file is an animated PNG; the form asks for one still picture.')
    if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt') {
      const end = data.indexOf(0)
      // The keyword is the sender's bytes like everything else: at most the 79 the format allows,
      // and printed in quotes with what is not plainly seen written out.
      const keyword = show(data.toString('latin1', 0, Math.min(Math.max(0, end), 79)), 79)
      let text = Buffer.alloc(0)
      let packed = false
      if (type === 'tEXt') text = data.subarray(end + 1)
      else if (type === 'zTXt') [packed, text] = [true, data.subarray(end + 2)]
      else {
        // keyword, 0, packed?, method, language, 0, translated keyword, 0, text
        packed = data[end + 1] === 1
        const language = data.indexOf(0, end + 3)
        const translated = language < 0 ? -1 : data.indexOf(0, language + 1)
        text = translated < 0 ? Buffer.alloc(0) : data.subarray(translated + 1)
      }
      if (packed) {
        // Two limits: one text, and all the packed texts of the file together. A few hundred
        // bytes unpack to the first, and a file has room for thousands of such texts.
        const room = Math.min(LIMITS.text, LIMITS.unpacked - unpacked)
        found.unread ||= room <= 0
        if (room <= 0) {
          leftPacked++
          continue
        }
        try {
          text = inflateSync(text, { maxOutputLength: room })
          unpacked += text.length
        } catch {
          // A text that does not unpack counts for all the room it was given, so a few of them
          // use up the file's total and no text after them is tried. Nothing says how far such a
          // text got, and a try that fails is not free: zlib keeps about 9 kB for a stream it
          // gave up on until memory is next collected, which is not while a file is being read.
          // A file the form takes has room for 600,000 broken texts of 17 bytes, and trying each
          // of them took 6 GB.
          unpacked += room
          found.unread = true
          if (room < LIMITS.text) leftPacked++
          else found.others.add(`a packed text ${keyword} that does not unpack within ${number(LIMITS.text)} bytes (left packed)`)
          continue
        }
      }
      found.texts.push({ where: `PNG text ${keyword}`, text: printable(text.toString(type === 'iTXt' ? 'utf8' : 'latin1')) })
    } else if (type === 'eXIf') found.texts.push({ where: 'Exif', text: data.toString('latin1') })
    // Content credentials name the tool a picture came from, a tool that signs its pictures among them: read like any text.
    else if (type === 'caBX') found.texts.push({ where: 'content credentials (C2PA)', text: data.toString('latin1') })
    // Chunks a program wrote for itself: the second letter is lower case.
    else if (/^[a-z][a-z]/.test(type)) found.others.add(`a private chunk ${show(type)}`)
  }
  if (!ended) throw broken('it has no end')
  if (leftPacked) {
    found.others.add(`${number(leftPacked)} more packed ${leftPacked === 1 ? 'text' : 'texts'} `
      + `(left packed: no more than ${number(LIMITS.unpacked)} bytes of a file's packed text are unpacked)`)
  }
  if (at < bytes.length) found.others.add(`${number(bytes.length - at)} bytes after the picture's end`)
  return found
}

/**
 * Walks the parts of a JPEG up to the picture's data, the way a decoder walks them, so that the
 * size read here is the size a decoder will find. A decoder steps over some markers without
 * reading a length (a restart, a padding marker) and over bytes that are no marker at all; a
 * reader that took a length there would be sent to another place than the decoder goes, and a
 * file could show the two of them two different sizes. None of that has a place before the
 * picture's data, so it is refused, and so is a second frame header.
 */
function readJpeg(bytes) {
  const broken = why => new Refusal(`The file is a broken JPEG (${why}).`)
  const found = { kind: 'JPEG', type: 'image/jpeg', texts: [], others: new Set(), unread: false }
  let at = 2
  let data = -1
  while (data < 0 && at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) throw broken('a part does not begin with its marker')
    const marker = bytes[at + 1]
    if (marker === 0xff) {
      at += 1
      continue
    }
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      throw broken('a marker that carries no length stands before the picture\'s data')
    }
    const length = bytes.readUInt16BE(at + 2)
    if (length < 2 || at + 2 + length > bytes.length) throw broken('a part runs past the end of the file')
    const part = bytes.subarray(at + 4, at + 2 + length)
    at += 2 + length
    // Start of frame: every marker from C0 to CF but the three that are tables.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (found.width !== undefined) throw broken('it says its size twice')
      if (part.length < 5) throw broken('its size cannot be read')
      found.height = part.readUInt16BE(1)
      found.width = part.readUInt16BE(3)
    } else if (marker === 0xfe) found.texts.push({ where: 'JPEG comment', text: printable(part.toString('latin1')) })
    else if (marker >= 0xe0 && marker <= 0xef) {
      const end = part.indexOf(0)
      const name = part.toString('latin1', 0, end < 0 ? Math.min(part.length, 32) : Math.min(end, 32))
      if (name === 'JFIF' || name === 'JFXX' || name === 'ICC_PROFILE' || name === 'Adobe' || name === 'MPF') continue
      const where = name === 'Exif' ? 'Exif' : name.startsWith('http://ns.adobe.com/x') ? 'XMP'
        : name.startsWith('Photoshop') ? 'Photoshop and IPTC data' : marker === 0xeb ? 'content credentials (C2PA)'
          : `application data ${show(name, 32)}`
      found.texts.push({ where, text: part.toString('latin1') })
    }
    // Start of scan: the picture's data follows, and nothing after it is a header.
    if (marker === 0xda) data = at
  }
  if (!found.width || !found.height) throw broken('it does not say its size before its data')
  const end = data < 0 ? -1 : jpegEnd(bytes, data)
  if (end >= 0 && end < bytes.length) found.others.add(`${number(bytes.length - end)} bytes after the picture's end`)
  return found
}

/**
 * Where a JPEG's picture ends: the place after its end-of-image marker, or -1 if it has none.
 * `at` is where the first scan's data begins. Every step moves forward, so the time is the
 * file's length.
 */
function jpegEnd(bytes, at) {
  for (;;) {
    at = bytes.indexOf(0xff, at)
    if (at < 0 || at + 1 >= bytes.length) return -1
    const marker = bytes[at + 1]
    if (marker === 0xd9) return at + 2
    // In the picture's data: a stuffed byte, a restart, a marker without a length.
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) at += 2
    else if (marker === 0xff) at += 1
    else {
      // A part between two scans (tables, the next scan's header): stepped over by its length.
      if (at + 4 > bytes.length) return -1
      const length = bytes.readUInt16BE(at + 2)
      if (length < 2) return -1
      at += 2 + length
    }
  }
}

// Marks of an AI image tool, as tools and standards write them into a file. Kept to words that
// name such a tool or say it outright; a mark is for a person to look at, and no mark settles nothing.
// The text they are tried on is the sender's and may be megabytes long, so each pattern is one
// that is tried once from every position and gives up at once: none looks ahead through the
// rest of the text. (One that did took 18 seconds on a file of 65 kB.)
const AI_MARKS = [
  [/trainedAlgorithmicMedia/i, 'the IPTC source type "trainedAlgorithmicMedia" (made or changed by an AI model)'],
  [/stable[ _-]?diffusion|\bsdxl\b|automatic1111|comfyui|invokeai|novelai|dreamstudio|\bksampler\b/i, 'a Stable Diffusion tool'],
  [[/negative prompt/i], 'the settings of an image generator (steps, sampler, seed)'],
  [[/\bsteps: ?\d/i, /\bsampler: /i, /\bseed: ?\d/i], 'the settings of an image generator (steps, sampler, seed)'],
  [/midjourney/i, 'Midjourney'],
  [/dall[-. ]?e\b|openai|chatgpt/i, 'an OpenAI tool'],
  [/firefly/i, 'Adobe Firefly'],
  [/made with google ai|bing image creator|leonardo\.ai|ideogram\.ai|black forest labs|nightcafe|craiyon/i, 'an AI image service'],
  [/ai[- ]generated|generated (by|with|using) (an? )?ai\b|generative (ai|fill)|text[- ]to[- ]image/i, 'the words "AI generated" or the like'],
]

// Programs a picture is drawn or edited in. Not a finding: it names where the file came from. Each
// is looked for once: a list of every place a name stands would be as long as the text allows.
const EDITORS = ['photoshop', 'gimp', 'krita', 'procreate', 'clip studio', 'paint tool sai', 'medibang', 'ibis paint', 'affinity',
  'inkscape', 'illustrator', 'lightroom', 'paint.net', 'pixelmator', 'aseprite', 'corel', 'rebelle', 'artrage', 'sketchbook',
  'adobe fresco', 'photopea', 'firealpaca', 'canva'].map(name => [name, name === 'ibis paint' ? /ibis ?paint/i
  : name === 'canva' ? /canva\b/i : new RegExp(name.replace('.', '\\.'), 'i')])

/**
 * What the file is, from its bytes alone: PNG or JPEG by content, its size in pixels, and what
 * else it carries. Refuses anything that is not a still PNG or JPEG named as one, and anything
 * whose header asks for more pixels than LIMITS allows.
 */
export function inspect(bytes, fileName) {
  const kind = bytes.subarray(0, 8).equals(PNG) ? 'PNG' : bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'JPEG' : null
  if (!kind) throw new Refusal(`${show(basename(fileName))} is not a PNG or a JPEG by its content: it is ${looksLike(bytes)}.`)
  const named = EXTENSIONS[extname(fileName).toLowerCase()]
  if (!named) throw new Refusal(`${show(basename(fileName))} is not named .png, .jpg or .jpeg (its content is ${kind}).`)
  if (named !== kind) throw new Refusal(`${show(basename(fileName))} is named as a ${named}, but its content is ${kind}: the file is not what its name says.`)
  const found = kind === 'PNG' ? readPng(bytes) : readJpeg(bytes)
  const { width, height } = found
  if (!width || !height) throw new Refusal('The file says it has no pixels.')
  if (width > LIMITS.side || height > LIMITS.side || width * height > LIMITS.pixels) {
    throw new Refusal(`The file is ${number(bytes.length)} bytes and would unpack to ${number(width)} x ${number(height)} pixels; `
      + `nothing above ${number(LIMITS.pixels)} pixels or ${number(LIMITS.side)} on a side is decoded.`)
  }
  // The same text with its zero bytes taken out reads two-byte text (Exif comments) as well.
  const all = found.texts.map(part => part.text + '\n' + part.text.replace(/\0/g, '')).join('\n')
  found.bytes = bytes.length
  // A mark is one pattern, or several that must all be in the text.
  found.aiMarks = [...new Set(AI_MARKS.filter(([patterns]) => [patterns].flat().every(pattern => pattern.test(all))).map(([, what]) => what))]
  found.editors = EDITORS.filter(([, pattern]) => pattern.test(all)).map(([name]) => name)
  const kinds = [...new Set([...found.texts.map(part => part.where), ...found.others])]
  found.carries = kinds.length > NAMED_MOST ? [...kinds.slice(0, NAMED_MOST), `${number(kinds.length - NAMED_MOST)} more kinds of part`] : kinds
  return found
}

/** Row 1 of the review, on the size the picture has once decoded (a camera's rotation applied). */
export function sizeAndShape(width, height) {
  const shape = width / height
  const wanted = 1 / ASKED_SHAPE
  const problems = []
  if (width >= height) problems.push('it is not upright')
  else if (Math.abs(shape / wanted - 1) > LIMITS.shapeTolerance) {
    problems.push(`it is not 2 wide by 3 tall (it is ${(shape * 3).toFixed(2)} wide by 3 tall)`)
  }
  if (width < LIMITS.minWidth || height < LIMITS.minHeight) {
    problems.push(`it is smaller than ${LIMITS.minWidth} x ${LIMITS.minHeight}`)
  }
  return problems
}

// ---------------------------------------------------------------------------------------------
// Pixels

/** A pixel counts as drawn when it is at least half opaque. */
const DRAWN = 128

/** Corners further apart than this, in levels of 255, are not one colour. */
export const CORNER_SPREAD = 6

/** How far from the background's colour a pixel may be, per channel, and still be background. */
export const TOLERANCE = 10

/**
 * The background, read from the four corners: `transparent` (all four clear), `plain` (all four
 * painted in one colour), `uneven` (painted in different colours: a gradient, a scan of paper, a
 * scene) or `mixed` (some clear, some painted or half clear: the file has transparency of its own).
 */
export function background({ width, height, data }) {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map(index => [...data.subarray(index * 4, index * 4 + 4)])
  const clear = corners.filter(corner => corner[3] === 0).length
  if (clear === 4) return { kind: 'transparent' }
  if (corners.some(corner => corner[3] < 255)) return { kind: 'mixed', clear }
  const spread = Math.max(...[0, 1, 2].map(i => Math.max(...corners.map(c => c[i])) - Math.min(...corners.map(c => c[i]))))
  const colour = [0, 1, 2].map(i => Math.round(corners.reduce((sum, c) => sum + c[i], 0) / 4))
  return spread > CORNER_SPREAD ? { kind: 'uneven', spread } : { kind: 'plain', colour, spread }
}

/**
 * Takes a plain background out: every pixel of the background's colour (within `tolerance`) that
 * is joined to the picture's edge becomes transparent. A patch of the same colour inside the
 * drawing stays, because nothing joins it to the edge. Returns a new picture and the count.
 */
export function takeOutBackground({ width, height, data }, colour, tolerance = TOLERANCE) {
  const out = new Uint8ClampedArray(data)
  const queued = new Uint8Array(width * height)
  const stack = new Int32Array(width * height)
  let top = 0
  const [red, green, blue] = colour
  const like = index => {
    const at = index * 4
    return data[at + 3] === 0 || (data[at + 3] === 255 && Math.abs(data[at] - red) <= tolerance
      && Math.abs(data[at + 1] - green) <= tolerance && Math.abs(data[at + 2] - blue) <= tolerance)
  }
  const push = index => {
    if (!queued[index] && like(index)) {
      queued[index] = 1
      stack[top++] = index
    }
  }
  for (let x = 0; x < width; x++) {
    push(x)
    push((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    push(y * width)
    push(y * width + width - 1)
  }
  let removed = 0
  while (top > 0) {
    const index = stack[--top]
    out[index * 4 + 3] = 0
    removed++
    const x = index % width
    if (x > 0) push(index - 1)
    if (x < width - 1) push(index + 1)
    if (index >= width) push(index - width)
    if (index < (height - 1) * width) push(index + width)
  }
  return { image: { width, height, data: out }, removed }
}

/** What is drawn: how many pixels, the box around them, and how many lie on the picture's edge. */
export function drawn({ width, height, data }) {
  let count = 0
  let edge = 0
  const box = { left: width, top: height, right: 0, bottom: 0 }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < DRAWN) continue
      count++
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) edge++
      if (x < box.left) box.left = x
      if (x >= box.right) box.right = x + 1
      if (y < box.top) box.top = y
      if (y >= box.bottom) box.bottom = y + 1
    }
  }
  return { count, edge, share: count / (width * height), box: count ? box : null }
}

/**
 * The 2:3 frame a picture is fitted into, in the picture's own pixels: the picture sits in the
 * middle, and the frame is as much wider or taller as its shape is off 2:3.
 */
export function frame({ width, height }) {
  const frameWidth = Math.max(width, height / ASKED_SHAPE)
  const frameHeight = frameWidth * ASKED_SHAPE
  return { width: frameWidth, height: frameHeight, left: (frameWidth - width) / 2, top: (frameHeight - height) / 2 }
}

/**
 * Where the drawing lies under what the card prints, for a picture fitted to the card's shape.
 * Returns, per box of the card, the share of the drawn pixels inside it; `cut` is the share the
 * card's own edge cuts off. `paintedPower` is false for a bird whose power has no painted band:
 * the drawing then shows through under the text, which is a matter for the eye.
 */
export function underPrint(image, kind, { paintedPower = true } = {}) {
  const { width, height, data } = image
  const fitted = frame(image)
  const art = artBox(kind)
  // A box of the card, in the picture's pixels.
  const pixels = box => ({
    left: Math.round((box.left - art.left) / art.width * fitted.width - fitted.left),
    right: Math.round((box.right - art.left) / art.width * fitted.width - fitted.left),
    top: Math.round((box.top - art.top) / art.height * fitted.height - fitted.top),
    bottom: Math.round((box.bottom - art.top) / art.height * fitted.height - fitted.top),
  })
  const count = box => {
    let inside = 0
    for (let y = Math.max(0, box.top); y < Math.min(height, box.bottom); y++) {
      for (let x = Math.max(0, box.left); x < Math.min(width, box.right); x++) {
        if (data[(y * width + x) * 4 + 3] >= DRAWN) inside++
      }
    }
    return inside
  }
  const total = drawn(image).count || 1
  const share = box => ({ what: box.what, share: count(pixels(box)) / total })
  const unpainted = box => kind === 'Bird' && !paintedPower && box.what === 'the power'
  const { hidden, marks } = WINDOWS[kind]
  return {
    hidden: hidden.filter(box => !unpainted(box)).map(share),
    marks: [...marks, ...hidden.filter(unpainted).map(box => ({ ...box, what: 'the power\'s text (this card has no painted band)' }))].map(share),
    cut: 1 - count(pixels({ left: 0, right: 1, top: 0, bottom: 1 })) / total,
  }
}

/** The weights of an area average along one side: which source cells each target cell covers, and how much of each. */
function spans(source, target) {
  const scale = source / target
  const first = new Int32Array(target)
  const count = new Int32Array(target)
  const weights = []
  for (let index = 0; index < target; index++) {
    const from = index * scale
    const to = Math.min(source, (index + 1) * scale)
    first[index] = Math.floor(from)
    const row = []
    for (let cell = first[index]; cell < Math.ceil(to); cell++) row.push((Math.min(to, cell + 1) - Math.max(from, cell)) / scale)
    count[index] = row.length
    weights.push(Float32Array.from(row))
  }
  return { first, count, weights }
}

/**
 * Scales a picture down to `width` x `height` by averaging the area each new pixel covers, with
 * colour weighted by opacity so that a transparent pixel's colour does not bleed into its
 * neighbours. For making a picture smaller only.
 */
export function scaleDown(image, width, height) {
  const across = spans(image.width, width)
  const down = spans(image.height, height)
  const source = image.data
  // Across first, into rows of floats with the colour already multiplied by the opacity.
  const rows = new Float32Array(image.height * width * 4)
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < width; x++) {
      const weights = across.weights[x]
      let red = 0, green = 0, blue = 0, alpha = 0
      for (let step = 0; step < across.count[x]; step++) {
        const at = (y * image.width + across.first[x] + step) * 4
        const opacity = source[at + 3] * weights[step]
        red += source[at] * opacity
        green += source[at + 1] * opacity
        blue += source[at + 2] * opacity
        alpha += opacity
      }
      const at = (y * width + x) * 4
      rows[at] = red
      rows[at + 1] = green
      rows[at + 2] = blue
      rows[at + 3] = alpha
    }
  }
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const weights = down.weights[y]
    for (let x = 0; x < width; x++) {
      let red = 0, green = 0, blue = 0, alpha = 0
      for (let step = 0; step < down.count[y]; step++) {
        const at = ((down.first[y] + step) * width + x) * 4
        red += rows[at] * weights[step]
        green += rows[at + 1] * weights[step]
        blue += rows[at + 2] * weights[step]
        alpha += rows[at + 3] * weights[step]
      }
      if (alpha <= 0) continue
      const at = (y * width + x) * 4
      data[at] = red / alpha
      data[at + 1] = green / alpha
      data[at + 2] = blue / alpha
      data[at + 3] = alpha
    }
  }
  return { width, height, data }
}

/**
 * The picture as the pack stores it: fitted into the 2:3 frame, with clear margins where its own
 * shape is off, and scaled down to STORED. A picture smaller than that is not scaled up; it keeps
 * its size inside a frame of its own scale (the card scales whatever it is given).
 */
export function fitToCard(image) {
  const fitted = frame(image)
  const scale = Math.min(1, STORED.width / fitted.width)
  const width = Math.round(fitted.width * scale)
  const height = Math.round(width * ASKED_SHAPE)
  const innerWidth = Math.min(width, Math.round(image.width * scale))
  const innerHeight = Math.min(height, Math.round(image.height * scale))
  const inner = scale < 1 ? scaleDown(image, innerWidth, innerHeight) : image
  const data = new Uint8ClampedArray(width * height * 4)
  const left = Math.floor((width - innerWidth) / 2)
  const top = Math.floor((height - innerHeight) / 2)
  for (let y = 0; y < innerHeight; y++) {
    data.set(inner.data.subarray(y * innerWidth * 4, (y + 1) * innerWidth * 4), ((top + y) * width + left) * 4)
  }
  return { width, height, data }
}

// ---------------------------------------------------------------------------------------------
// The same picture again

/** A picture is compared as a grey thumbnail of this size, taken from the fitted picture on white. */
export const THUMB = { width: 24, height: 36 }

/** The size at which a picture is prepared for the thumbnail: enough to tell its background. */
export const COMPARE = { width: 4 * THUMB.width, height: 4 * THUMB.height }

/**
 * A picture's thumbnail for the comparison: scaled to COMPARE, a plain background taken out, put
 * into the 2:3 frame on white, turned grey and averaged down to THUMB. Two files of one picture
 * (resized, saved again, on white or transparent) come out nearly the same; two different
 * drawings do not. It does not know a redrawn copy from a new drawing.
 */
export function thumbnail(image) {
  const scale = Math.min(1, COMPARE.width / image.width, COMPARE.height / image.height)
  let small = scale < 1
    ? scaleDown(image, Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale))) : image
  const ground = background(small)
  if (ground.kind === 'plain') small = takeOutBackground(small, ground.colour).image
  const fitted = frame(small)
  const width = Math.max(1, Math.round(fitted.width))
  const height = Math.max(1, Math.round(fitted.height))
  const left = Math.floor((width - small.width) / 2)
  const top = Math.floor((height - small.height) / 2)
  // Grey on white, as an opaque picture, so that scaleDown averages it plainly.
  const grey = new Uint8ClampedArray(width * height * 4).fill(255)
  for (let y = 0; y < small.height; y++) {
    for (let x = 0; x < small.width; x++) {
      const from = (y * small.width + x) * 4
      const opacity = small.data[from + 3] / 255
      const level = 0.299 * small.data[from] + 0.587 * small.data[from + 1] + 0.114 * small.data[from + 2]
      grey[((top + y) * width + left + x) * 4] = level * opacity + 255 * (1 - opacity)
    }
  }
  const tiny = width >= THUMB.width && height >= THUMB.height
    ? scaleDown({ width, height, data: grey }, THUMB.width, THUMB.height) : { data: grey }
  return Uint8Array.from({ length: THUMB.width * THUMB.height }, (_, index) => tiny.data[index * 4] ?? 255)
}

/**
 * How far two thumbnails are apart: the root of the mean squared difference per cell, in levels
 * of 255. Squared, because two files of one picture differ a little everywhere and two drawings
 * differ a lot along their outlines.
 */
export function distance(first, second) {
  let sum = 0
  for (let index = 0; index < first.length; index++) sum += (first[index] - second[index]) ** 2
  return Math.sqrt(sum / first.length)
}

/** The thumbnail of the same picture flipped left to right. */
export function mirrored(thumb) {
  const out = new Uint8Array(thumb.length)
  for (let y = 0; y < THUMB.height; y++) {
    for (let x = 0; x < THUMB.width; x++) out[y * THUMB.width + x] = thumb[y * THUMB.width + THUMB.width - 1 - x]
  }
  return out
}

/**
 * Below SAME a picture is the same picture again; up to NEAR it is shown for the eye. Measured on
 * the site's 1,204 pictures: a picture and its own master, or a copy resized to 60% and saved as a
 * JPEG of low quality, were at most 3.1 apart (911 pairs); the two closest different pictures were
 * 6.6 apart.
 */
export const SAME = 4.5
export const NEAR = 6.5
