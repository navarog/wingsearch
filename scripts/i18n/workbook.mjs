// A translators' workbook (i18n/<code>.xlsx) as the cells it holds, read with Node alone.
//
// A workbook is a zip of XML files. This reads what the language tools need of it and nothing else:
// the sheets by name and, of each sheet, the rows with the value of every cell. A cell's value is a
// text, a number, a truth value or nothing (`null`); a formula is read as the value the workbook kept
// for it. No style, no width, no comment.
//
//     const book = readWorkbook(fs.readFileSync('i18n/de.xlsx'))
//     const { columns, rows } = table(book, 'Birds')     // rows: [{ id: 2, 'English name': …, … }]
//
// Nothing here writes a workbook. The translators' sheets are changed in a spreadsheet program, or by
// scripts/transform/sync-i18n-sheets.py and the scripts that add rows through it.
import { inflateRawSync } from 'node:zlib'

/** The files inside a zip, by name, read from the directory at its end. */
export const unzip = bytes => {
  let end = bytes.length - 22
  while (end >= 0 && bytes.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0) throw new Error('the file has no zip directory: it is no workbook')
  const files = new Map()
  let at = bytes.readUInt32LE(end + 16)
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left--) {
    if (bytes.readUInt32LE(at) !== 0x02014b50) throw new Error('the zip directory is broken')
    const method = bytes.readUInt16LE(at + 10)
    const name = bytes.toString('utf8', at + 46, at + 46 + bytes.readUInt16LE(at + 28))
    const local = bytes.readUInt32LE(at + 42)
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28)
    const data = bytes.subarray(start, start + bytes.readUInt32LE(at + 20))
    if (method !== 0 && method !== 8) throw new Error(`${name} is packed in a way this reader does not know (${method})`)
    files.set(name, method === 0 ? Buffer.from(data) : inflateRawSync(data))
    at += 46 + bytes.readUInt16LE(at + 28) + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32)
  }
  return files
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }

/** The characters a piece of XML stands for: a line end is one line feed, and `&amp;` is `&`. */
const plain = text => text.replace(/\r\n?/g, '\n').replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity) =>
  entity[0] !== '#' ? NAMED[entity] : String.fromCodePoint(entity[1] === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1))))

/** The text of a string: its runs one after the other, without the reading aids a Japanese sheet can carry. */
const textOf = xml => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)]
  .map(([, text]) => plain(text || '')).join('')

const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, name, value]) => [name, plain(value)]))

/** The number of a column, from 0: A is 0, Z is 25, AA is 26. */
const columnOf = letters => [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1

const cellsOf = (xml, strings) => [...xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map(([, row]) => {
  const cells = []
  let next = 0
  for (const [, tag, inside = ''] of (row || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const { r, t } = attributes(tag)
    const column = r ? columnOf(r.replace(/\d+$/, '')) : next
    next = column + 1
    const kept = (inside.match(/<v\b[^>]*?(?:\/>|>([\s\S]*?)<\/v>)/) || [])[1]
    let value = null
    if (t === 'inlineStr') value = textOf(inside)
    else if (kept === undefined) value = null
    else if (t === 's') value = strings[Number(kept)]
    else if (t === 'str') value = plain(kept)
    else if (t === 'b') value = kept.trim() === '1'
    else if (t === 'e') throw new Error(`a cell holds an error (${plain(kept)}): ${r}`)
    else value = Number(kept)
    // An empty text is an empty cell: nobody typed anything there.
    cells[column] = value === '' ? null : value
  }
  return Array.from(cells, cell => cell ?? null)
})

/** The part of a workbook's zip that holds each sheet, by the sheet's name. */
export const sheetParts = files => {
  const xml = name => {
    if (!files.has(name)) throw new Error(`the workbook has no ${name}`)
    return files.get(name).toString('utf8')
  }
  const targets = Object.fromEntries([...xml('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)]
    .map(([tag]) => attributes(tag)).map(({ Id, Target }) => [Id, Target.startsWith('/') ? Target.slice(1) : `xl/${Target}`]))
  return new Map([...xml('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map(([tag]) => attributes(tag))
    .map(({ name, 'r:id': id }) => [name, targets[id]]))
}

/**
 * The sheets of a workbook, by name, each as its rows of cells. `bytes` is the file's content.
 */
export const readWorkbook = bytes => {
  const files = unzip(bytes)
  const strings = files.has('xl/sharedStrings.xml')
    ? [...files.get('xl/sharedStrings.xml').toString('utf8').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(([, item]) => textOf(item || ''))
    : []
  const sheets = new Map()
  for (const [name, part] of sheetParts(files)) {
    if (!files.has(part)) throw new Error(`the workbook has no ${part}`)
    sheets.set(name, cellsOf(files.get(part).toString('utf8'), strings))
  }
  return sheets
}

/**
 * A sheet as a table: the first row names the columns, and every later row that has anything in it is
 * a record by those names. `columns` are the names in the sheet's order.
 */
export const table = (book, sheet) => {
  if (!book.has(sheet)) throw new Error(`the workbook has no sheet named ${sheet}`)
  const [head = [], ...rest] = book.get(sheet)
  const columns = head.map(name => name === null ? null : String(name))
  const rows = rest.filter(cells => cells.some(cell => cell !== null))
    .map(cells => Object.fromEntries(columns.flatMap((name, at) => name === null ? [] : [[name, cells[at] ?? null]])))
  return { columns: columns.filter(name => name !== null), rows }
}
