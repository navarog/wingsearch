// The old books that the part about the bird quotes, and the two texts that name them.
//
// A page of the part names each book it quotes in its own Sources: the book's key (`data-source`),
// its writer, its title, the town and the years. Two texts of the repository speak of those books
// for all the pages together. The front README lists them, for a reader who wants to know whose
// words and pictures the site shows. The guide of scripts/bird-side says where the build keeps the
// ground on which each is in the public domain. Both are written by hand and neither follows a
// batch of pages by itself: a batch brought five books that its pages quote, and the front README
// went on listing the books it had.
//
// 1. Every book a served page quotes is in the front README's list. An item of the list (they are
//    divided by semicolons) has the writer, the town and the years as the pages give them, and the
//    title in italics: whole, or up to a comma or a colon of it (the list says "Argentine
//    Ornithology" for a title that goes on after a colon, and names a second edition by its year).
// 2. The list names no book that no page quotes.
// 3. Every book a page quotes has its record in the build, in `build/tools/works.json` or as a file
//    of `build/tools/in/works/`, with the writer and the title the pages give, and the guide names
//    both places.
// 4. The reading is tried on the README as it is without each of its titles in turn, with a book
//    more, and on a line of Sources that it cannot read.
//
// It reads files of the repository and nothing else: no script is run and no request is made.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const PAGES = 'src/assets/data/bird-side'
const FRONT = 'README.md'
const GUIDE = 'scripts/bird-side/README.md'
const WORKS = 'scripts/bird-side/build/tools/works.json'
const MORE = 'scripts/bird-side/build/tools/in/works'

/** The keys of the lines of a page's Sources that are no book's. */
const NOT_A_BOOK = ['wikipedia', 'wikidata']

/** A line of Sources with a key, and a book's line: writer, title in italics, town, years. */
const LINE = /<li><span data-source="([^"]+)">(.*?)<\/span>/gs
const BOOK = /^([^<]+), <i>([^<]+)<\/i>\. ([^,<]+), (\d{4}(?:–\d{2,4})?)[ .]/

/** Where the front README's list begins; it ends with the sentence. */
const LEAD = 'read in the scans of the [Internet Archive](https://archive.org/): '

/**
 * The books that the Sources of one page's markup name: key, writer, title, town and years.
 * A line with a key that is neither a book's line nor one of the others is a fault, by its key.
 */
function booksOf(part) {
  const sources = part.slice(part.indexOf('id="sources"'))
  const books = []
  const unread = []
  for (const [, key, line] of sources.matchAll(LINE)) {
    if (NOT_A_BOOK.includes(key)) continue
    const book = line.match(BOOK)
    if (book) books.push({ key, writer: book[1], title: book[2], town: book[3], years: book[4] })
    else unread.push(key)
  }
  return { books, unread }
}

/** Every book the served pages quote, once by its key, with the pages that quote it. */
function quoted() {
  const byKey = new Map()
  const unread = []
  const files = readdirSync(PAGES).filter(name => name.endsWith('.json') && name !== 'index.json')
  for (const name of files) {
    const found = booksOf(JSON.parse(readFileSync(`${PAGES}/${name}`, 'utf8')).part)
    unread.push(...found.unread.map(key => `${name}: ${key}`))
    for (const book of found.books) {
      const known = byKey.get(book.key)
      if (!known) byKey.set(book.key, { ...book, pages: [name] })
      else {
        for (const field of ['writer', 'title', 'town', 'years']) {
          if (known[field] !== book[field]) unread.push(`${name}: ${book.key} has another ${field} than on ${known.pages[0]}`)
        }
        known.pages.push(name)
      }
    }
  }
  return { books: [...byKey.values()], unread, pages: files.length }
}

/** The items of the front README's list, each with its titles in italics. */
function listOf(readme) {
  const from = readme.indexOf(LEAD)
  assert.ok(from >= 0, `${FRONT} must have the sentence that lists the books ("… ${LEAD.trim()}")`)
  const rest = readme.slice(from + LEAD.length)
  const end = rest.search(/\)\.(?= [A-Z]|\n|$)/)
  assert.ok(end >= 0, `the list of books in ${FRONT} must end with a bracket and a full stop`)
  return rest.slice(0, end + 1).split('; ').map(text => ({
    text,
    titles: [...text.matchAll(/\*([^*]+)\*/g)].map(found => found[1]),
  }))
}

/** Whether a title of the list is a book's title: whole, or up to a comma or a colon of it. */
const names = (listed, title) => title === listed || title.startsWith(`${listed},`) || title.startsWith(`${listed}:`)

/** Whether an item of the list names a book. */
const lists = (item, book) => item.text.includes(book.writer) && item.text.includes(book.town) &&
  item.text.includes(book.years) && item.titles.some(listed => names(listed, book.title))

/** What is wrong between the books the pages quote and the front README's list, in sentences. */
function faults(books, readme) {
  const list = listOf(readme)
  const said = []
  for (const book of books) {
    if (!list.some(item => lists(item, book))) {
      said.push(`${FRONT} does not list ${book.writer}, "${book.title}" (${book.town}, ${book.years}), ` +
        `which ${book.pages.length} of the pages quote (${book.key}; the first is ${book.pages[0]})`)
    }
  }
  for (const item of list) {
    if (!item.titles.length) said.push(`an item of the list in ${FRONT} names no title in italics: "${item.text}"`)
    for (const listed of item.titles) {
      if (!books.some(book => lists(item, book) && names(listed, book.title))) {
        said.push(`${FRONT} lists "${listed}", which no page quotes with the writer, the town and the years of its item`)
      }
    }
  }
  return said
}

const { books, unread, pages } = quoted()
const front = readFileSync(FRONT, 'utf8')

test('every line of the pages’ Sources that has a key is one this test can read', () => {
  assert.ok(pages > 0, `${PAGES} must hold the pages`)
  assert.ok(books.length > 0, 'the pages must quote a book')
  assert.deepEqual(unread, [])
})

test('the front README lists every book a page quotes, and no other', () => {
  assert.deepEqual(faults(books, front), [])
})

test('every book a page quotes has its record in the build, and the guide names where', () => {
  const works = JSON.parse(readFileSync(WORKS, 'utf8')).works
  const missing = []
  for (const book of books) {
    const file = `${MORE}/${book.key}.json`
    const record = works[book.key] ?? (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null)
    if (!record) missing.push(`${book.key} has no record in ${WORKS} and none as ${file}`)
    else if (record.author !== book.writer || record.title !== book.title) {
      missing.push(`${book.key}: the record says ${record.author}, "${record.title}", and the pages ${book.writer}, "${book.title}"`)
    }
  }
  assert.deepEqual(missing, [])
  const guide = readFileSync(GUIDE, 'utf8')
  for (const place of [WORKS, `${MORE}/`]) {
    const short = place.replace('scripts/bird-side/', '')
    assert.ok(guide.includes(`\`${short}\``), `${GUIDE} must name \`${short}\` where it says what gives the ground for a book`)
  }
})

test('the reading finds a book that is left out of the list, a book too many and a line it cannot read', () => {
  const list = listOf(front)
  assert.ok(list.length > 1, 'the list must have items')
  // Without each title in turn: the book or books that title names are missed, and nothing else is.
  for (const item of list) {
    for (const listed of item.titles) {
      const without = front.replace(`*${listed}*`, '*A Book That Is Not Here*')
      const said = faults(books, without)
      const gone = books.filter(book => lists(item, book) && names(listed, book.title))
      assert.ok(gone.length > 0, `"${listed}" must be a book of the pages`)
      for (const book of gone) {
        assert.ok(said.some(line => line.includes(`"${book.title}"`) && line.includes('does not list')),
          `a list without "${listed}" must be told that ${book.key} is missing`)
      }
      assert.equal(said.filter(line => line.includes('does not list')).length, gone.length,
        `a list without "${listed}" must miss the books of that title and no other`)
      assert.ok(said.some(line => line.includes('"A Book That Is Not Here"') && line.includes('which no page quotes')),
        'a title that no page quotes must be named')
    }
  }
  // A book more, whole, at the head of the list.
  const more = front.replace(LEAD, `${LEAD}Nobody Atall, *A Book of No Bird* (Nowhere, 1801); `)
  assert.deepEqual(faults(books, more),
    [`${FRONT} lists "A Book of No Bird", which no page quotes with the writer, the town and the years of its item`])
  // The right title under another writer, in another town or in other years is not the book.
  const one = books.find(book => book.pages.length === Math.max(...books.map(each => each.pages.length)))
  for (const field of ['writer', 'town', 'years']) {
    const item = list.find(each => lists(each, one))
    const changed = front.replace(item.text, item.text.replaceAll(one[field], 'Xxxx'))
    assert.ok(faults(books, changed).some(line => line.includes(`"${one.title}"`) && line.includes('does not list')),
      `a list that gives ${one.key} another ${field} must be told that the book is missing`)
  }
  // A title that only begins like a book's is not that book.
  assert.equal(names('The Birds of Australia', 'Handbook to the Birds of Australia'), false)
  assert.equal(names('The Birds', 'The Birds of Australia'), false)
  assert.equal(names('Argentine Ornithology', 'Argentine Ornithology: a descriptive catalogue'), true)
  // A page's line of Sources: a book's, one of the others, and one that is neither.
  const page = lines => `<section id="sources"><ul>${lines.map(line => `<li>${line}</li>`).join('')}</ul></section>`
  const read = booksOf(page([
    '<span data-source="wikipedia">Wikipedia, “A bird”, the revision of 1 May 2026.</span>',
    '<span data-source="nobody1801">Nobody Atall, <i>A Book of No Bird, vol. 2</i>. Nowhere, 1801–03 (the copy scanned is dated 1803). Page 4. Public domain.</span>',
    '<span data-source="a-new-kind">A source of a kind that came later.</span>',
    '<span data-label>Picture:</span> <span data-source="nobody1801">From Atall, 1801.</span>',
  ]))
  assert.deepEqual(read.books, [{ key: 'nobody1801', writer: 'Nobody Atall', title: 'A Book of No Bird, vol. 2', town: 'Nowhere', years: '1801–03' }])
  assert.deepEqual(read.unread, ['a-new-kind'])
  assert.deepEqual(faults([{ ...read.books[0], pages: ['made-up.json'] }], front).filter(line => line.includes('does not list')),
    [`${FRONT} does not list Nobody Atall, "A Book of No Bird, vol. 2" (Nowhere, 1801–03), which 1 of the pages quote (nobody1801; the first is made-up.json)`])
})
