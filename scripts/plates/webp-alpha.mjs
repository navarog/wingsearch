// Reads, from the bytes of a WebP file, how transparent each of its pixels is: the picture's
// alpha, one byte a pixel, 0 where the picture has nothing drawn.
//
// The repository has no library that reads a WebP, and scripts/plates/plate-boxes.mjs needs only
// this much of one: which pixels of a plate are drawn. A plate's file is what Pillow writes for a
// picture with transparency (a `VP8X` file: the colours as lossy `VP8 ` data, the alpha beside
// them in an `ALPH` chunk), and its alpha is stored without loss, as an image in WebP's lossless
// format. So this file is a reader of that format and of the few bytes around it, written from
// the format's two specifications (RFC 9649, "WebP Image Format": the container, section 2.7,
// and the lossless bitstream, section 3). It reads no colour of a lossy picture and writes
// nothing.
//
// What it reads: a `VP8X` file with an `ALPH` chunk (stored plainly or as a lossless image, with
// any of the four filters), a lossless file (`VP8L`), and a lossy file without alpha, every pixel
// of which is drawn. It refuses a moving picture. Every plate of the pack is of the first kind,
// compressed and without a filter; the other kinds were tried on pictures made for it when it was
// written (scripts/plates/README.md says which), and e2e/plate-frame.spec.ts holds what it reads
// from every plate of a build to what a browser reads from the same file.

const fail = message => {
  throw new Error(message)
}

/** Reads the next `count` bits (24 at most) of the bytes from `start` up to `end`, the lowest bit first. */
function bitsOf(bytes, start, end) {
  let at = start * 8
  const stop = end * 8
  return count => {
    if (at + count > stop) fail('its data ends in the middle of a value')
    const byte = at >> 3
    const four = (bytes[byte] | bytes[byte + 1] << 8 | bytes[byte + 2] << 16 | bytes[byte + 3] << 24) >>> (at & 7)
    at += count
    return four & (1 << count) - 1
  }
}

/**
 * A prefix code, from the length of each symbol's code, as a function that reads one symbol. The
 * codes are the canonical ones: shorter first, and among codes of one length in the order of the
 * symbols; a code is read from its first bit on.
 */
function prefixCode(lengths, read) {
  const count = new Array(16).fill(0)
  for (const length of lengths) count[length]++
  const symbols = []
  for (let length = 1; length < 16; length++) lengths.forEach((own, symbol) => own === length && symbols.push(symbol))
  if (!symbols.length) fail('one of its codes has no symbol')
  // A code of one symbol takes no bits.
  if (symbols.length === 1) return () => symbols[0]
  let free = 1
  for (let length = 1; length < 16; length++) free = free * 2 - count[length]
  if (free) fail('one of its codes is not complete')
  return () => {
    let code = 0
    let first = 0
    let index = 0
    for (let length = 1; length < 16; length++) {
      code |= read(1)
      if (code - count[length] < first) return symbols[index + code - first]
      index += count[length]
      first = first + count[length] << 1
      code <<= 1
    }
    return fail('one of its codes reads no symbol')
  }
}

// The order in which the lengths of the code of code lengths are written.
const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]

/** Reads a prefix code for an alphabet of `size` symbols as the file writes it. */
function readCode(size, read) {
  const lengths = new Array(size).fill(0)
  if (read(1)) {
    // A simple code: one symbol, or two.
    const two = read(1)
    lengths[read(read(1) ? 8 : 1)] = 1
    if (two) lengths[read(8)] = 1
    return prefixCode(lengths, read)
  }
  const ofLengths = new Array(ORDER.length).fill(0)
  const written = 4 + read(4)
  for (let i = 0; i < written; i++) ofLengths[ORDER[i]] = read(3)
  const next = prefixCode(ofLengths, read)
  let most = size
  if (read(1)) {
    const bits = 2 + 2 * read(3)
    most = 2 + read(bits)
    if (most > size) fail('one of its codes has more symbols than its alphabet')
  }
  let previous = 8
  for (let symbol = 0; symbol < size && most > 0; most--) {
    const code = next()
    if (code < 16) {
      lengths[symbol++] = code
      if (code) previous = code
      continue
    }
    // 16 repeats the last length that was not zero, 17 and 18 are runs of zero.
    const repeat = code === 16 ? 3 + read(2) : code === 17 ? 3 + read(3) : 11 + read(7)
    if (symbol + repeat > size) fail('one of its codes has more symbols than its alphabet')
    lengths.fill(code === 16 ? previous : 0, symbol, symbol + repeat)
    symbol += repeat
  }
  return prefixCode(lengths, read)
}

/** A length or a distance, from its prefix symbol and the bits that follow it. */
function measure(symbol, read) {
  if (symbol < 4) return symbol + 1
  const extra = symbol - 2 >> 1
  return (2 + (symbol & 1) << extra) + read(extra) + 1
}

// The 120 nearest places a run can be copied from, in the order of their codes: how many pixels
// to the left and how many lines up.
const NEAR = (
  '0,1 1,0 1,1 -1,1 0,2 2,0 1,2 -1,2 2,1 -2,1 2,2 -2,2 0,3 3,0 1,3 -1,3 3,1 -3,1 2,3 -2,3 3,2 -3,2 0,4 4,0 '
  + '1,4 -1,4 4,1 -4,1 3,3 -3,3 2,4 -2,4 4,2 -4,2 0,5 3,4 -3,4 4,3 -4,3 5,0 1,5 -1,5 5,1 -5,1 2,5 -2,5 5,2 -5,2 '
  + '4,4 -4,4 3,5 -3,5 5,3 -5,3 0,6 6,0 1,6 -1,6 6,1 -6,1 2,6 -2,6 6,2 -6,2 4,5 -4,5 5,4 -5,4 3,6 -3,6 6,3 -6,3 '
  + '0,7 7,0 1,7 -1,7 5,5 -5,5 7,1 -7,1 4,6 -4,6 6,4 -6,4 2,7 -2,7 7,2 -7,2 3,7 -3,7 7,3 -7,3 5,6 -5,6 6,5 -6,5 '
  + '8,0 4,7 -4,7 7,4 -7,4 8,1 8,2 6,6 -6,6 8,3 5,7 -5,7 7,5 -7,5 8,4 6,7 -6,7 7,6 -7,6 8,5 7,7 -7,7 8,6 8,7'
).split(' ').map(pair => pair.split(',').map(Number))

const PREDICTOR = 0
const COLOUR = 1
const GREEN = 2
const INDEXED = 3

/** How many blocks of `1 << bits` pixels a line of `size` pixels takes. */
const blocks = (size, bits) => size + (1 << bits) - 1 >> bits

// A pixel is one number: alpha, red, green and blue, eight bits each, in that order from the top.
const BLACK = 0xff000000
const CHANNELS = [24, 16, 8, 0]
const clamp = value => value < 0 ? 0 : value > 255 ? 255 : value
/** Makes of a rule for one channel a rule for whole pixels. */
const each = rule => (a, b, c) => {
  let pixel = 0
  for (const shift of CHANNELS) pixel |= (rule(a >>> shift & 255, b >>> shift & 255, c >>> shift & 255) & 255) << shift
  return pixel >>> 0
}
const add = each((a, b) => a + b)
const average = each((a, b) => a + b >> 1)
const gradient = each((left, top, corner) => clamp(left + top - corner))
const halfGradient = each((middle, corner) => clamp(middle + Math.trunc((middle - corner) / 2)))
/** The one of left and top that the gradient of the three is nearer to, over all four channels. */
function select(left, top, corner) {
  let toLeft = 0
  for (const shift of CHANNELS) {
    const of = pixel => pixel >>> shift & 255
    toLeft += Math.abs(of(top) - of(corner)) - Math.abs(of(left) - of(corner))
  }
  return toLeft < 0 ? left : top
}

// The fourteen ways a pixel is guessed from the pixels to its left (L), above it (T), above to
// the right (TR) and above to the left (TL). The two numbers after them are read as the first.
const GUESS = [
  () => BLACK,
  L => L,
  (L, T) => T,
  (L, T, TR) => TR,
  (L, T, TR, TL) => TL,
  (L, T, TR) => average(average(L, TR), T),
  (L, T, TR, TL) => average(L, TL),
  (L, T) => average(L, T),
  (L, T, TR, TL) => average(TL, T),
  (L, T, TR) => average(T, TR),
  (L, T, TR, TL) => average(average(L, TL), average(T, TR)),
  (L, T, TR, TL) => select(L, T, TL),
  (L, T, TR, TL) => gradient(L, T, TL),
  (L, T, TR, TL) => halfGradient(average(L, T), TL),
  () => BLACK,
  () => BLACK,
]

const signed = byte => byte << 24 >> 24
const lean = (weight, colour) => signed(weight) * signed(colour) >> 5

/** Takes one transform back: the pixels as they were before the picture was written with it. */
function undo(transform, pixels, height) {
  const { kind, bits, wide, data } = transform
  if (kind === INDEXED) {
    // A pixel is a place in a table of colours, and several of them share one stored pixel.
    const out = new Uint32Array(wide * height)
    const packed = blocks(wide, bits)
    const size = 8 >> bits
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < wide; x++) {
        const stored = pixels[y * packed + (x >> bits)] >> 8 & 255
        out[y * wide + x] = data[stored >> (x & (1 << bits) - 1) * size & (1 << size) - 1] ?? 0
      }
    }
    return out
  }
  const across = blocks(wide, bits)
  for (let at = 0; at < pixels.length; at++) {
    const x = at % wide
    const y = (at - x) / wide
    const pixel = pixels[at]
    if (kind === PREDICTOR) {
      // The first line is guessed from the left and the first pixel of a line from above.
      const guess = !y ? (x ? pixels[at - 1] : BLACK) : !x ? pixels[at - wide]
        : GUESS[data[(y >> bits) * across + (x >> bits)] >> 8 & 15](pixels[at - 1], pixels[at - wide], pixels[at - wide + 1], pixels[at - wide - 1])
      pixels[at] = add(pixel, guess)
    } else if (kind === COLOUR) {
      const weights = data[(y >> bits) * across + (x >> bits)]
      const green = pixel >> 8 & 255
      const red = (pixel >> 16 & 255) + lean(weights & 255, green) & 255
      const blue = (pixel & 255) + lean(weights >> 8 & 255, green) + lean(weights >> 16 & 255, red) & 255
      pixels[at] = (pixel & 0xff00ff00 | red << 16 | blue) >>> 0
    } else {
      const green = pixel >> 8 & 255
      pixels[at] = (pixel & 0xff00ff00 | ((pixel >> 16 & 255) + green & 255) << 16 | (pixel & 255) + green & 255) >>> 0
    }
  }
  return pixels
}

/**
 * Reads an image of the lossless format: its pixels, `width` by `height`. `whole` is the picture
 * itself, which can be written with transforms and with several sets of codes; the images inside
 * it (a transform's data, the map of the code sets, a table of colours) have neither.
 */
function image(read, width, height, whole) {
  const transforms = []
  let wide = width
  while (whole && read(1)) {
    const kind = read(2)
    if (transforms.some(transform => transform.kind === kind)) fail('it is written with the same transform twice')
    if (kind === PREDICTOR || kind === COLOUR) {
      const bits = read(3) + 2
      transforms.push({ kind, bits, wide, data: image(read, blocks(wide, bits), blocks(height, bits), false) })
    } else if (kind === INDEXED) {
      const colours = read(8) + 1
      const bits = colours > 16 ? 0 : colours > 4 ? 1 : colours > 2 ? 2 : 3
      // Each colour of the table is written as its difference from the one before.
      const data = image(read, colours, 1, false)
      for (let i = 1; i < colours; i++) data[i] = add(data[i], data[i - 1])
      transforms.push({ kind, bits, wide, data })
      wide = blocks(wide, bits)
    } else {
      transforms.push({ kind })
    }
  }

  // The colours seen last, by a hash of the colour, where the picture is written with them.
  const cacheBits = read(1) ? read(4) : 0
  if (cacheBits > 11) fail('its colour cache is larger than the format has')
  const cache = cacheBits ? new Uint32Array(1 << cacheBits) : null

  // Which set of codes each block of the picture is written with.
  let map = null
  let mapBits = 0
  let mapWide = 0
  let sets = 1
  if (whole && read(1)) {
    mapBits = read(3) + 2
    mapWide = blocks(wide, mapBits)
    map = image(read, mapWide, blocks(height, mapBits), false).map(pixel => pixel >> 8 & 0xffff)
    for (const set of map) sets = Math.max(sets, set + 1)
  }
  const codes = []
  for (let set = 0; set < sets; set++) {
    const five = []
    for (const size of [256 + 24 + (cache ? cache.length : 0), 256, 256, 256, 40]) five.push(readCode(size, read))
    codes.push(five)
  }

  let pixels = new Uint32Array(wide * height)
  const end = pixels.length
  const seen = pixel => {
    if (cache) cache[Math.imul(pixel, 0x1e35a7bd) >>> 32 - cacheBits] = pixel
  }
  for (let at = 0; at < end;) {
    const x = at % wide
    const [green, red, blue, alpha, distance] = codes[map ? map[((at - x) / wide >> mapBits) * mapWide + (x >> mapBits)] : 0]
    const symbol = green()
    if (symbol < 256) {
      // A pixel written out: its green, then red, blue and alpha.
      const high = red() << 16
      const low = blue()
      seen(pixels[at++] = (alpha() << 24 | high | symbol << 8 | low) >>> 0)
    } else if (symbol < 256 + 24) {
      // A run of pixels that stand earlier in the picture.
      const length = measure(symbol - 256, read)
      const code = measure(distance(), read)
      const back = code > 120 ? code - 120 : Math.max(1, NEAR[code - 1][0] + NEAR[code - 1][1] * wide)
      if (back > at || length > end - at) fail('it copies pixels from outside the picture')
      for (let i = 0; i < length; i++, at++) seen(pixels[at] = pixels[at - back])
    } else {
      seen(pixels[at++] = cache[symbol - 256 - 24])
    }
  }

  for (const transform of transforms.reverse()) pixels = undo(transform, pixels, height)
  return pixels
}

/** One channel of an image's pixels: the eight bits from `shift` up. */
function channel(pixels, shift) {
  const bytes = new Uint8Array(pixels.length)
  for (let at = 0; at < pixels.length; at++) bytes[at] = pixels[at] >>> shift
  return bytes
}

/** Takes back the filter an `ALPH` chunk was written with: each byte is its difference from a guess. */
function unfilter(alpha, width, height, filter) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x
      const left = x ? alpha[at - 1] : y ? alpha[at - width] : 0
      const top = y ? alpha[at - width] : left
      // Sideways, upwards, or the gradient of the three; the first line is always guessed sideways.
      const guess = filter === 1 || !y ? left : filter === 2 ? top : !x ? top : clamp(left + top - alpha[at - width - 1])
      alpha[at] = alpha[at] + guess & 255
    }
  }
}

/**
 * The size of a WebP picture and the alpha of each of its pixels, line by line from the top left:
 * 0 for a pixel that is fully transparent, 255 for one that is fully drawn.
 */
export function alphaOf(bytes) {
  const text = (from, to) => String.fromCharCode(...bytes.subarray(from, to))
  const number = (at, size) => {
    let value = 0
    for (let i = size - 1; i >= 0; i--) value = value * 256 + bytes[at + i]
    return value
  }
  if (bytes.length < 20 || text(0, 4) !== 'RIFF' || text(8, 12) !== 'WEBP') fail('it is not a WebP file')
  const chunks = {}
  for (let at = 12; at + 8 <= bytes.length;) {
    const size = number(at + 4, 4)
    if (at + 8 + size > bytes.length) fail('it ends in the middle of a chunk')
    chunks[text(at, at + 4)] ??= { from: at + 8, to: at + 8 + size }
    at += 8 + size + (size & 1)
  }
  if (chunks.ANIM || chunks.ANMF) fail('it is a moving picture')

  const lossless = ({ from, to }) => {
    if (bytes[from] !== 0x2f) fail('its lossless data does not begin as such data does')
    const read = bitsOf(bytes, from + 1, to)
    const width = read(14) + 1
    const height = read(14) + 1
    read(1)
    if (read(3)) fail('its lossless data is of a version this script does not know')
    return { width, height, alpha: channel(image(read, width, height, true), 24) }
  }
  if (chunks.VP8L) return lossless(chunks.VP8L)

  let width
  let height
  if (chunks.VP8X) {
    width = number(chunks.VP8X.from + 4, 3) + 1
    height = number(chunks.VP8X.from + 7, 3) + 1
  } else if (chunks['VP8 ']) {
    // A lossy picture by itself: its size is in the first frame's header.
    const { from } = chunks['VP8 ']
    if (number(from + 3, 3) !== 0x2a019d) fail('its lossy data does not begin with a picture')
    width = number(from + 6, 2) & 0x3fff
    height = number(from + 8, 2) & 0x3fff
  } else {
    fail('it holds no picture')
  }
  if (!chunks.ALPH) return { width, height, alpha: new Uint8Array(width * height).fill(255) }

  const { from, to } = chunks.ALPH
  const [filter, compression] = [bytes[from] >> 2 & 3, bytes[from] & 3]
  let alpha
  if (compression === 0) {
    if (to - from - 1 < width * height) fail('its alpha is shorter than the picture')
    alpha = new Uint8Array(bytes.subarray(from + 1, from + 1 + width * height))
  } else if (compression === 1) {
    // The alpha is the green of a lossless image of the picture's size, which has no header of its own.
    alpha = channel(image(bitsOf(bytes, from + 1, to), width, height, true), 8)
  } else {
    fail('its alpha is compressed in a way the format does not have')
  }
  if (filter) unfilter(alpha, width, height, filter)
  return { width, height, alpha }
}

/**
 * The box around the drawn pixels of a WebP picture, which are those that are not fully
 * transparent: its size, and left, top, width and height of the box, or `null` for a picture with
 * nothing drawn.
 */
export function drawnBox(bytes) {
  const { width, height, alpha } = alphaOf(bytes)
  let left = width
  let top = height
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!alpha[y * width + x]) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      bottom = y
    }
  }
  return { width, height, box: right < 0 ? null : [left, top, right - left + 1, bottom - top + 1] }
}
