// Which pictures a PDF draws, and where on its sheets. For the tests of a page on paper: a browser
// prints a page into a PDF, and what lies where on the sheet is in that file and nowhere else (a
// screenshot is of the screen, and the page is laid out anew for paper).
//
// It reads the PDFs a browser writes, not every PDF: objects written out one after the other
// (`12 0 obj … endobj`, none packed into an object stream), streams deflated or plain, pictures as
// image XObjects that a page's content draws with `Do` under the transformation in force. A file it
// cannot read is refused with the reason, never read as a file without pictures.
//
//   import { linksOf, picturesOf } from './pdf-pictures.mjs'
//   picturesOf(await page.pdf())   // [{ sheet, paper: [width, height], width, height, box: [left, top, right, bottom] }, …]
//   linksOf(await page.pdf())      // [{ sheet, to, box: [left, top, right, bottom] }, …]
//
// `width` and `height` are the picture's own, in its pixels; `box` is where the whole picture lies on
// its sheet, in points from the sheet's top left corner, whatever the page then cuts off it; `paper`
// is the sheet's own size in points. A picture that lies across the end of a sheet is drawn on both
// sheets, and is in the list twice. A link is a place of a sheet that leads to an address (`to`): a
// browser writes one for every line box of an `<a>`, so where a link stands tells where its text stands.
import { inflateSync } from 'node:zlib'

const text = bytes => bytes.toString('latin1')

/** The file's objects by number: each with its dictionary's text and, where it has one, its stream's bytes. */
function objectsOf(pdf) {
  const whole = text(pdf)
  if (!whole.startsWith('%PDF-')) throw new Error('not a PDF')
  if (/\/Type\s*\/ObjStm\b/.test(whole)) throw new Error('a PDF with object streams, which this reader does not read')
  const objects = new Map()
  const start = /(\d+) 0 obj\b/g
  for (let found = start.exec(whole); found; found = start.exec(whole)) {
    const from = found.index + found[0].length
    const stream = whole.indexOf('stream', from)
    const end = whole.indexOf('endobj', from)
    if (end < 0) throw new Error(`object ${found[1]} does not end`)
    if (stream < 0 || stream > end) {
      objects.set(Number(found[1]), { dictionary: whole.slice(from, end) })
      continue
    }
    const dictionary = whole.slice(from, stream)
    const length = /\/Length (\d+)(?! 0 R)/.exec(dictionary)
    if (!length) throw new Error(`object ${found[1]}: a stream whose length is not written with it`)
    // The data begins after the line end that follows the keyword.
    const data = stream + 'stream'.length + (whole[stream + 'stream'.length] === '\r' ? 2 : 1)
    const bytes = pdf.subarray(data, data + Number(length[1]))
    if (!/^\s*endstream/.test(whole.slice(data + Number(length[1]), data + Number(length[1]) + 12)))
      throw new Error(`object ${found[1]}: its stream does not end where its length says`)
    objects.set(Number(found[1]), { dictionary, bytes })
    start.lastIndex = data + Number(length[1])
  }
  return objects
}

/** A stream's bytes as they were before they were packed. */
function unpacked(object, number) {
  const filter = /\/Filter\s*(\[[^\]]*\]|\/\w+)/.exec(object.dictionary)?.[1].replace(/[[\]\s]/g, '')
  if (!filter) return object.bytes
  if (filter === '/FlateDecode') return inflateSync(object.bytes)
  throw new Error(`object ${number}: a stream packed with ${filter}, which this reader does not unpack`)
}

/** The text of a dictionary that stands at a key: written there, or in the object the key names. */
function dictionaryAt(source, key, objects) {
  const at = new RegExp(`/${key}\\s*(?:(\\d+) 0 R|<<)`).exec(source)
  if (!at) return null
  if (at[1]) return objects.get(Number(at[1]))?.dictionary ?? null
  // Written there: up to the `>>` that closes it.
  let depth = 0
  for (let i = at.index + at[0].length - 2; i < source.length - 1; i++) {
    const two = source.slice(i, i + 2)
    if (two === '<<') { depth++; i++ } else if (two === '>>') { depth--; i++ }
    if (!depth) return source.slice(at.index + at[0].length, i - 1)
  }
  throw new Error(`a dictionary at /${key} that does not close`)
}

const numbers = (source, key) => new RegExp(`/${key}\\s*\\[([^\\]]*)\\]`).exec(source)?.[1].trim().split(/\s+/).map(Number)

/** What a content stream says, word by word: numbers, names, operators. Strings and arrays are passed over. */
function wordsOf(content) {
  const words = []
  let i = 0
  const space = /[\s\0]/
  const ends = /[\s\0()<>[\]{}/%]/
  while (i < content.length) {
    const c = content[i]
    if (space.test(c)) { i++; continue }
    if (c === '%') { while (i < content.length && content[i] !== '\n' && content[i] !== '\r') i++; continue }
    if (c === '(') {
      // A string: to the bracket that closes it, with brackets inside it and escapes.
      for (let depth = 0; i < content.length; i++) {
        if (content[i] === '\\') i++
        else if (content[i] === '(') depth++
        else if (content[i] === ')' && !--depth) break
      }
      i++
      continue
    }
    if (c === '<' && content[i + 1] !== '<') { i = content.indexOf('>', i) + 1 || content.length; continue }
    if (c === '<' || c === '>') { i += 2; continue }
    if (c === '[' || c === ']' || c === '{' || c === '}') { i++; continue }
    let end = i + 1
    while (end < content.length && !ends.test(content[end])) end++
    const word = content.slice(i, end)
    if (word === 'BI') throw new Error('a picture written into the page\'s own content, which this reader does not read')
    words.push(word)
    i = end
  }
  return words
}

/** `first` and then `then`: the transformation of both, as PDF writes one (a b c d e f). */
const both = (first, then) => [
  first[0] * then[0] + first[1] * then[2], first[0] * then[1] + first[1] * then[3],
  first[2] * then[0] + first[3] * then[2], first[2] * then[1] + first[3] * then[3],
  first[4] * then[0] + first[5] * then[2] + then[4], first[4] * then[1] + first[5] * then[3] + then[5],
]

/** The file's sheets in their order, as the numbers of their objects: the tree of pages, from its root. */
function sheetsOf(objects) {
  const sheets = []
  const walk = number => {
    const { dictionary } = objects.get(number) ?? {}
    if (!dictionary) throw new Error(`the tree of pages names object ${number}, which the file does not have`)
    if (/\/Type\s*\/Pages\b/.test(dictionary)) {
      const kids = /\/Kids\s*\[([^\]]*)\]/.exec(dictionary)?.[1] ?? ''
      for (const kid of kids.matchAll(/(\d+) 0 R/g)) walk(Number(kid[1]))
    } else if (/\/Type\s*\/Page\b/.test(dictionary)) sheets.push(number)
    else throw new Error(`object ${number} of the tree of pages is neither pages nor a page`)
  }
  const catalog = [...objects.values()].find(object => /\/Type\s*\/Catalog\b/.test(object.dictionary))
  const root = /\/Pages\s*(\d+) 0 R/.exec(catalog?.dictionary ?? '')
  if (!root) throw new Error('a PDF without a tree of pages')
  walk(Number(root[1]))
  return sheets
}

/** A sheet's size as its dictionary writes it: left, bottom, right, top. */
function paperOf(dictionary, index) {
  const box = numbers(dictionary, 'MediaBox')
  if (!box) throw new Error(`sheet ${index + 1}: no size written with it`)
  return box
}

/** Every picture the PDF draws, in the order it draws them. */
export function picturesOf(pdf) {
  const objects = objectsOf(Buffer.from(pdf))
  const sheets = sheetsOf(objects)

  const pictures = []
  const draw = (content, resources, matrix, sheet, paper, depth) => {
    const height = paper[1]
    if (depth > 8) throw new Error('forms inside forms, more than eight deep')
    const named = dictionaryAt(resources ?? '', 'XObject', objects) ?? ''
    const stack = []
    let operands = []
    for (const word of wordsOf(content)) {
      if (/^[-+.\d]/.test(word) || word.startsWith('/')) { operands.push(word); continue }
      if (word === 'q') stack.push(matrix)
      else if (word === 'Q') matrix = stack.pop() ?? matrix
      else if (word === 'cm') matrix = both(operands.slice(-6).map(Number), matrix)
      else if (word === 'Do') {
        const name = operands[operands.length - 1]
        const number = new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+(\\d+) 0 R`).exec(named)?.[1]
        const object = objects.get(Number(number))
        if (!object) throw new Error(`sheet ${sheet}: draws ${name}, which its resources do not name`)
        if (/\/Subtype\s*\/Image\b/.test(object.dictionary)) {
          const corners = [[0, 0], [1, 0], [0, 1], [1, 1]]
            .map(([x, y]) => [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]])
          const xs = corners.map(corner => corner[0])
          const ys = corners.map(corner => height - corner[1])
          pictures.push({
            sheet,
            paper,
            width: Number(/\/Width (\d+)/.exec(object.dictionary)[1]),
            height: Number(/\/Height (\d+)/.exec(object.dictionary)[1]),
            box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
          })
        } else if (/\/Subtype\s*\/Form\b/.test(object.dictionary)) {
          const own = numbers(object.dictionary, 'Matrix') ?? [1, 0, 0, 1, 0, 0]
          draw(text(unpacked(object, number)), dictionaryAt(object.dictionary, 'Resources', objects) ?? resources,
            both(own, matrix), sheet, paper, depth + 1)
        }
      }
      operands = []
    }
  }
  sheets.forEach((number, index) => {
    const { dictionary } = objects.get(number)
    const box = paperOf(dictionary, index)
    const contents = /\/Contents\s*(?:\[([^\]]*)\]|(\d+) 0 R)/.exec(dictionary)
    const streams = contents?.[2] ? [Number(contents[2])] : [...(contents?.[1] ?? '').matchAll(/(\d+) 0 R/g)].map(found => Number(found[1]))
    const content = streams.map(stream => text(unpacked(objects.get(stream), stream))).join('\n')
    draw(content, dictionaryAt(dictionary, 'Resources', objects), [1, 0, 0, 1, -box[0], -box[1]], index + 1,
      [box[2] - box[0], box[3] - box[1]], 0)
  })
  return pictures
}

/** A string as a PDF writes one in brackets, from the bracket that opens it: its text, with the escapes read. */
function stringAt(source, from) {
  let read = ''
  for (let i = from + 1, depth = 1; i < source.length; i++) {
    const c = source[i]
    if (c === '\\') {
      const next = source[++i]
      const octal = /^[0-7]{1,3}/.exec(source.slice(i))
      if (octal) { read += String.fromCharCode(parseInt(octal[0], 8)); i += octal[0].length - 1 }
      else read += { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[next] ?? (next === '\n' || next === '\r' ? '' : next)
      continue
    }
    if (c === '(') depth++
    else if (c === ')' && !--depth) return read
    read += c
  }
  throw new Error('a string that does not close')
}

/** Every link of the PDF that leads to an address, sheet by sheet: where it lies on its sheet, and where it leads. */
export function linksOf(pdf) {
  const objects = objectsOf(Buffer.from(pdf))
  const links = []
  sheetsOf(objects).forEach((number, index) => {
    const { dictionary } = objects.get(number)
    const box = paperOf(dictionary, index)
    const listed = /\/Annots\s*(?:\[([^\]]*)\]|(\d+) 0 R)/.exec(dictionary)
    const list = listed?.[2] ? objects.get(Number(listed[2]))?.dictionary ?? '' : listed?.[1] ?? ''
    for (const found of list.matchAll(/(\d+) 0 R/g)) {
      const note = objects.get(Number(found[1]))?.dictionary
      if (!note) throw new Error(`sheet ${index + 1}: names object ${found[1]}, which the file does not have`)
      const address = /\/URI\s*\(/.exec(note)
      if (!/\/Subtype\s*\/Link\b/.test(note) || !address) continue
      const rect = numbers(note, 'Rect')
      if (rect?.length !== 4) throw new Error(`sheet ${index + 1}: a link without its place`)
      const xs = [rect[0] - box[0], rect[2] - box[0]]
      const ys = [box[3] - rect[1], box[3] - rect[3]]
      links.push({
        sheet: index + 1,
        to: stringAt(note, address.index + address[0].length - 1),
        box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
      })
    }
  })
  return links
}
