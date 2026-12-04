// The pack's file format, read and written as bytes: a WebP is a list of named chunks.

/** The chunks of a WebP that are the picture: the header, the transparency and the pixels. */
export const PICTURE_PARTS = ['VP8X', 'ALPH', 'VP8 ', 'VP8L']

/**
 * Takes everything but the picture out of a WebP: the browser writes a colour profile into the
 * files it encodes, and the pack's files carry nothing but pixels. Keeps the chunks that are the
 * picture (VP8X, ALPH, VP8, VP8L), clears the header's flags for the rest, and sets the size.
 */
export function bareWebp(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') throw new Error('not a WebP')
  const kept = []
  for (let at = 12; at + 8 <= bytes.length;) {
    const type = bytes.toString('latin1', at, at + 4)
    const size = bytes.readUInt32LE(at + 4)
    const end = at + 8 + size + (size & 1)
    if (PICTURE_PARTS.includes(type)) {
      const chunk = Buffer.from(bytes.subarray(at, Math.min(end, bytes.length)))
      // Flags of the extended header: 0x20 colour profile, 0x08 Exif, 0x04 XMP, 0x02 animation.
      if (type === 'VP8X') chunk[8] &= ~(0x20 | 0x08 | 0x04)
      kept.push(chunk)
    }
    at = end
  }
  const body = Buffer.concat(kept)
  const head = Buffer.alloc(12)
  head.write('RIFF', 0, 'latin1')
  head.writeUInt32LE(body.length + 4, 4)
  head.write('WEBP', 8, 'latin1')
  return Buffer.concat([head, body])
}

/** What a WebP is, from its chunks: their names in order, and the picture's size. */
export function webpInfo(bytes) {
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return null
  const chunks = []
  let width = 0
  let height = 0
  for (let at = 12; at + 8 <= bytes.length;) {
    const type = bytes.toString('latin1', at, at + 4)
    const size = bytes.readUInt32LE(at + 4)
    const data = bytes.subarray(at + 8, at + 8 + size)
    chunks.push(type)
    if (type === 'VP8X' && data.length >= 10) [width, height] = [data.readUIntLE(4, 3) + 1, data.readUIntLE(7, 3) + 1]
    else if (type === 'VP8 ' && !width && data.length >= 10) [width, height] = [data.readUInt16LE(6) & 0x3fff, data.readUInt16LE(8) & 0x3fff]
    else if (type === 'VP8L' && !width && data.length >= 5) {
      const bits = data.readUInt32LE(1)
      ;[width, height] = [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
    }
    at += 8 + size + (size & 1)
  }
  return { chunks, width, height }
}
