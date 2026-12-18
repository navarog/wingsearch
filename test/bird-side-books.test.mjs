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
//    divided by semicolons) has the writer as the pages give him, and the title in italics: whole,
//    or up to a comma, a colon or a semicolon of it (the list says "Argentine Ornithology" for a
//    title that goes on after a colon, and "American Ornithology" for one that goes on after a
//    semicolon: the items are divided by semicolons, so a title's own semicolon cannot stand in the
//    list). The bracket that follows a title is that title's own town and years, as the
//    pages give them: an item that names two books holds each to its own, so that the years of one
//    do not pass for the other's. A later edition is named after its title, by its words and its
//    years ("and its second edition (1888)"), and is the book whose title goes on with those words.
// 2. The list names no book, and no edition of one, that no page quotes.
// 3. Every book a page quotes has its record in the build, in `build/tools/works.json` or as a file
//    of `build/tools/in/works/`, with the writer and the title the pages give, and the guide names
//    both places.
// 4. The reading is tried on the README as it is without each of its titles in turn, with a book
//    more, with the years of two books of one item exchanged, on a made-up item of two books, and
//    on a line of Sources that it cannot read.
// 5. The open data set. While a served page has a line of its Sources under the data set's key, every
//    text that goes through the pages' sources one by one names the data set: the page of credits and
//    the guide's list of licences in a sentence with its licence, the front README's paragraph on what
//    of the pages is under another licence in a sentence with its licence, and the front README's
//    sentence on what the page of credits names. A batch brought the first such lines, and the front
//    README went on listing the sources it had. The reading is tried on each text without the name,
//    on a sentence that names the data set without its licence, and on pages without such a line.
// 6. A line of Sources can name, after the book's writer, who signed an account that the page cites
//    of the book: an account within a work can bear the signature of another hand than the writer's,
//    and the build then says so in the credit ("(the account signed by …)", or "(with accounts signed
//    by …, …)" where not every account the page cites is signed by one hand). Those words are the
//    page's own and not the book's: the book is read by its writer, so two pages can cite one book
//    with them and without. Each name there is the name the build's people have for somebody whom a
//    record of a leaf of that book names as the signer of the account on it, and the front README's
//    item that lists the book names each of them, by that name. The reading is tried on a line with
//    one signer, on a line with two, on a bracket of other words after the writer, which stays part
//    of what the line gives for the writer, on a signer that no record names, and on the list
//    without a signer's name.
//
// It reads files of the repository and nothing else: no script is run and no request is made.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const PAGES = 'src/assets/data/bird-side'
// The list stands on the page of credits, which the front README links to.
const FRONT = 'docs/credits.md'
const GUIDE = 'scripts/bird-side/README.md'
const README = 'README.md'
const WORKS = 'scripts/bird-side/build/tools/works.json'
const MORE = 'scripts/bird-side/build/tools/in/works'
// The build's volumes with the work each is of, the records of its books' leaves, and its people.
const VOLUMES = 'scripts/bird-side/build/tools/books.json'
const MORE_VOLUMES = 'scripts/bird-side/build/tools/in/volumes'
const LEAVES = 'scripts/bird-side/build/tools/in/scans'
const PEOPLE = 'scripts/bird-side/build/tools/in/people'

/** The keys of the lines of a page's Sources that are no book's: Wikipedia's, Wikidata's and the open data set's. */
const NOT_A_BOOK = ['wikipedia', 'wikidata', 'anage']

/** The open data set a page's line can rest on: the key of its line of Sources, its name and its licence. */
const DATA_SET = { key: 'anage', name: 'AnAge', licence: 'CC BY 3.0' }
/** How the front README's paragraph on the pages' licences begins, and its words for what the page of credits names. */
const LICENCES_LEAD = 'The pages about the birds themselves, in '
const CREDITS_NAMES = 'names the sources of these pages and maps'

/** A line of Sources with a key, and a book's line: writer, title in italics, town, years. */
const LINE = /<li><span data-source="([^"]+)">(.*?)<\/span>/gs
const BOOK = /^([^<]+), <i>([^<]+)<\/i>\. ([^,<]+), (\d{4}(?:–\d{2,4})?)[ .]/
/**
 * What a book's line says after the writer where another hand than the writer's signed an account that the
 * page cites of the book, as the build writes it: the one signer of every such account, or the signers of some.
 */
const SIGNED = / \((?:the account signed by|with accounts signed by) ([^()]+)\)$/

/** Where the front README's list begins; it ends with the sentence. */
const LEAD = 'read in the scans of the [Internet Archive](https://archive.org/): '

/**
 * The books that the Sources of one page's markup name: key, writer, title, town and years, and where
 * the line names who signed an account, those names (`signed`), which are no part of the writer.
 * A line with a key that is neither a book's line nor one of the others is a fault, by its key.
 */
function booksOf(part) {
  const sources = part.slice(part.indexOf('id="sources"'))
  const books = []
  const unread = []
  for (const [, key, line] of sources.matchAll(LINE)) {
    if (NOT_A_BOOK.includes(key)) continue
    const book = line.match(BOOK)
    const signed = book?.[1].match(SIGNED)
    if (book) {
      books.push({ key, writer: signed ? book[1].slice(0, signed.index) : book[1], title: book[2], town: book[3], years: book[4],
        ...(signed && { signed: signed[1].split(', ') }) })
    } else unread.push(key)
  }
  return { books, unread }
}

/**
 * Every book the served pages quote, once by its key, with the pages that quote it; and the signers
 * of accounts that the pages name, by page and book.
 */
function quoted() {
  const byKey = new Map()
  const unread = []
  const signed = []
  const files = readdirSync(PAGES).filter(name => name.endsWith('.json') && name !== 'index.json')
  for (const name of files) {
    const found = booksOf(JSON.parse(readFileSync(`${PAGES}/${name}`, 'utf8')).part)
    unread.push(...found.unread.map(key => `${name}: ${key}`))
    for (const { signed: names, ...book } of found.books) {
      if (names) signed.push({ page: name, key: book.key, names })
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
  return { books: [...byKey.values()], unread, pages: files.length, signed }
}

/** The key of the work that a volume of the build is of: by the shared list of volumes, or by the record of a volume that was added. */
function workOf(volume) {
  const added = `${MORE_VOLUMES}/${volume}.json`
  const shared = JSON.parse(readFileSync(VOLUMES, 'utf8')).books[volume]
  return (shared ?? (existsSync(added) ? JSON.parse(readFileSync(added, 'utf8')).book : null))?.work ?? null
}

/** The name the build's people have for a person, by the person's id: in the shared list, or in a file of the people that were added. */
function nameOf(id) {
  const added = `${PEOPLE}/${id}.json`
  const shared = JSON.parse(readFileSync(`${PEOPLE}.json`, 'utf8')).people[id]
  return (shared ?? (existsSync(added) ? JSON.parse(readFileSync(added, 'utf8')) : null))?.name ?? null
}

/** The names of those whom the records of a book's leaves name as the signer of the account on the leaf, by the book's key. */
function signersOf(key) {
  const names = new Set()
  for (const volume of readdirSync(LEAVES).filter(each => workOf(each) === key)) {
    for (const leaf of readdirSync(`${LEAVES}/${volume}`).filter(name => name.endsWith('.json'))) {
      const id = JSON.parse(readFileSync(`${LEAVES}/${volume}/${leaf}`, 'utf8')).account_signed_by
      if (id) names.add(nameOf(id) ?? `somebody the build’s people do not have (“${id}”)`)
    }
  }
  return [...names]
}

/** What is wrong with the signers of accounts that the pages name: a name that no record of a leaf of the book gives, in sentences. */
function signerFaults(signed, recorded) {
  const said = []
  for (const { page, key, names } of signed) {
    const known = recorded(key)
    for (const name of names.filter(each => !known.includes(each))) {
      said.push(`${page}: ${key} is cited with an account signed by ${name}, and no record of a leaf of that book in ${LEAVES} names that signer ` +
        `(the records name ${known.length ? known.join(', ') : 'nobody'})`)
    }
  }
  return said
}

/** Years as a line of Sources and the list write them: one year, or a span of years. */
const YEARS = /^\d{4}(?:–\d{2,4})?$/

/**
 * What an item of the list says of its books, title by title. After a title in italics, and before
 * the next one, the first bracket is that title's own: its town and its years ("(London, 1848)";
 * more may follow after a second comma). A later bracket is a later edition of the same title,
 * which the words before it name ("and its second edition (1888)"), in the title's town unless it
 * names one. A title without a bracket, and a bracket that is neither, are given back as unread.
 */
function placesOf(text) {
  const places = []
  const unread = []
  for (const [, title, tail] of text.matchAll(/\*([^*]+)\*([^*]*)/g)) {
    let own = null
    let from = 0
    for (const bracket of tail.matchAll(/\(([^()]*)\)/g)) {
      const parts = bracket[1].split(', ')
      const town = YEARS.test(parts[0]) ? null : parts[0]
      const years = (town === null ? parts[0] : parts[1]) ?? ''
      const edition = tail.slice(from, bracket.index).match(/\b([a-z]+ edition) $/)?.[1] ?? null
      from = bracket.index + bracket[0].length
      if (!YEARS.test(years) || (own ? !edition : town === null)) unread.push(bracket[0])
      else if (!own) places.push(own = { title, edition: null, town, years })
      else places.push({ title, edition, town: town ?? own.town, years })
    }
    if (!own) unread.push(`*${title}*, which no bracket with a town and years follows`)
  }
  return { places, unread }
}

/** The items of the front README's list, each with what it says of its books. */
function listOf(readme) {
  const from = readme.indexOf(LEAD)
  assert.ok(from >= 0, `${FRONT} must have the sentence that lists the books ("… ${LEAD.trim()}")`)
  const rest = readme.slice(from + LEAD.length)
  const end = rest.search(/\)\.(?= [A-Z]|\n|$)/)
  assert.ok(end >= 0, `the list of books in ${FRONT} must end with a bracket and a full stop`)
  return rest.slice(0, end + 1).split('; ').map(text => ({ text, ...placesOf(text) }))
}

/** Whether a title of the list is a book's title: whole, or up to a comma, a colon or a semicolon of it. */
const names = (listed, title) => title === listed || [',', ':', ';'].some(mark => title.startsWith(`${listed}${mark}`))

/**
 * Whether a place of an item names a book: the item has the book's writer, and the place the book's
 * title with that title's own town and years. A place that names an edition is the book whose title
 * goes on with the edition's words, and a place that names none is no book whose title names one.
 */
const lists = (item, place, book) => item.text.includes(book.writer) && place.town === book.town && place.years === book.years &&
  (place.edition
    ? book.title === `${place.title}, ${place.edition}` || book.title.startsWith(`${place.title}, ${place.edition},`)
    : names(place.title, book.title) && !/\bedition\b/.test(book.title.slice(place.title.length)))

/** Whether an item of the list names a book in one of its places. */
const listsIt = (item, book) => item.places.some(place => lists(item, place, book))

/** A place as a fault names it. */
const placed = place => `"${place.title}"${place.edition ? `, ${place.edition}` : ''} (${place.town}, ${place.years})`

/** What is wrong between the books the pages quote and the front README's list, in sentences. */
function faults(books, readme) {
  const list = listOf(readme)
  const said = []
  for (const book of books) {
    if (!list.some(item => listsIt(item, book))) {
      said.push(`${FRONT} does not list ${book.writer}, "${book.title}" (${book.town}, ${book.years}), ` +
        `which ${book.pages.length} of the pages quote (${book.key}; the first is ${book.pages[0]})`)
    }
  }
  for (const item of list) {
    if (!item.places.length && !item.unread.length) said.push(`an item of the list in ${FRONT} names no title in italics: "${item.text}"`)
    for (const what of item.unread) said.push(`an item of the list in ${FRONT} has a place this test cannot read: ${what} in "${item.text}"`)
    for (const place of item.places) {
      if (!books.some(book => lists(item, place, book))) {
        said.push(`${FRONT} lists ${placed(place)}, which no page quotes under the writer of its item, in that town and in those years`)
      }
    }
  }
  return said
}

/** The served pages whose Sources have a line under a key. */
function pagesWith(key) {
  return readdirSync(PAGES).filter(name => name.endsWith('.json') && name !== 'index.json').filter(name => {
    const part = JSON.parse(readFileSync(`${PAGES}/${name}`, 'utf8')).part
    return [...part.slice(part.indexOf('id="sources"')).matchAll(LINE)].some(([, found]) => found === key)
  })
}

/** The sentences of a text that hold a word, read without the addresses of its links and with its lines joined. */
const sentencesWith = (text, word) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ')
  .split(/(?<=[.:;]) /).filter(sentence => sentence.includes(word))

/**
 * What the texts that go through the pages' sources lack of the open data set, while `pages` served pages
 * have a line of it in their Sources: the page of credits, the front README and the guide.
 */
function dataSetFaults(pages, { credits, readme, guide }) {
  if (!pages) return []
  const { name, licence } = DATA_SET
  const credited = text => sentencesWith(text, name).some(sentence => sentence.includes(licence))
  const said = []
  const which = `${pages} of the pages have a line of ${name} in their Sources`
  if (!credited(credits)) said.push(`${FRONT} has no sentence that names ${name} with its licence, ${licence} (${which})`)
  if (!credited(guide)) said.push(`${GUIDE} has no sentence that names ${name} with its licence, ${licence} (${which})`)
  const licences = readme.split('\n').find(line => line.startsWith(LICENCES_LEAD))
  if (!licences) said.push(`${README} has no paragraph that begins "${LICENCES_LEAD}", where it says what of the pages is under another licence`)
  else if (!credited(licences)) {
    said.push(`${README}, the paragraph that begins "${LICENCES_LEAD}", has no sentence that names ${name} with its licence, ${licence} (${which})`)
  }
  const names = sentencesWith(readme, CREDITS_NAMES)
  if (!names.length) said.push(`${README} has no sentence that says "${CREDITS_NAMES}"`)
  else if (!names.some(sentence => sentence.includes(name))) {
    said.push(`${README}, the sentence that says "${CREDITS_NAMES}", does not name ${name} (${which})`)
  }
  return said
}

/**
 * What the front README's list lacks of the signers of accounts that the pages name: the item that lists
 * the book names each signer, by the name the pages give. (A book that the list lacks is named by `faults`.)
 */
function unlistedSigners(signed, books, readme) {
  const list = listOf(readme)
  const said = []
  for (const { page, key, names } of signed) {
    const book = books.find(each => each.key === key)
    const item = list.find(each => listsIt(each, book))
    for (const name of names.filter(each => item && !item.text.includes(each))) {
      said.push(`${FRONT} lists ${book.writer}, "${book.title}", and does not name ${name} in that item, who signed an account that ${page} quotes of the book`)
    }
  }
  return said
}

const { books, unread, pages, signed } = quoted()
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

test('a page that names who signed an account of a book names somebody whom a record of a leaf of that book names as its signer', () => {
  assert.deepEqual(signerFaults(signed, signersOf), [])
})

test('the front README names, in the item of the book, who signed an account that a page quotes of it', () => {
  assert.deepEqual(unlistedSigners(signed, books, front), [])
})

test('the reading takes the signers of accounts apart from the book’s writer, and finds a signer that no record of a leaf names', () => {
  const page = lines => `<section id="sources"><ul>${lines.map(line => `<li>${line}</li>`).join('')}</ul></section>`
  // One signer of every account the page cites, the signers of some, and a bracket of other words, which stays with the writer.
  const line = (key, writer, rest) => `<span data-source="${key}">${writer}, ${rest} Public domain.</span>`
  const read = booksOf(page([
    line('nobody1801', 'Nobody Atall (the account signed by Some Body)', '<i>A Book of No Bird</i>. Nowhere, 1801. Page 4.'),
    line('nobody1802', 'Nobody Atall (with accounts signed by Some Body, Any Body)', '<i>More Birds of Nowhere</i>. Elsewhere, 1802–03. Pages 4 and 9.'),
    line('nobody1810', 'Nobody Atall (whose brother drew the plates)', '<i>Birds Again</i>. Elsewhere, 1810. Page 2.'),
  ]))
  assert.deepEqual(read.unread, [])
  assert.deepEqual(read.books, [
    { key: 'nobody1801', writer: 'Nobody Atall', title: 'A Book of No Bird', town: 'Nowhere', years: '1801', signed: ['Some Body'] },
    { key: 'nobody1802', writer: 'Nobody Atall', title: 'More Birds of Nowhere', town: 'Elsewhere', years: '1802–03', signed: ['Some Body', 'Any Body'] },
    { key: 'nobody1810', writer: 'Nobody Atall (whose brother drew the plates)', title: 'Birds Again', town: 'Elsewhere', years: '1810' },
  ])
  // A name that the records of the book's leaves give is no fault, and a name that they do not give is one, with the names they give.
  const made = [{ page: 'made-up.json', key: 'nobody1802', names: ['Some Body', 'Any Body'] }]
  assert.deepEqual(signerFaults(made, () => ['Any Body', 'Some Body']), [])
  assert.deepEqual(signerFaults(made, () => ['Some Body']),
    [`made-up.json: nobody1802 is cited with an account signed by Any Body, and no record of a leaf of that book in ${LEAVES} names that signer ` +
      '(the records name Some Body)'])
  assert.deepEqual(signerFaults(made, () => []).map(line => line.slice(line.lastIndexOf('('))), ['(the records name nobody)', '(the records name nobody)'])
  // The pages as they are, held to records that name no signer, and to a book that is no book of the build: every name a page gives is a fault.
  const given = signed.reduce((sum, each) => sum + each.names.length, 0)
  assert.equal(signerFaults(signed, () => []).length, given)
  assert.equal(signerFaults(signed.map(each => ({ ...each, key: 'nobody1801' })), signersOf).length, given)
  // The list: an item that names the signer with the book, and the same item without the name.
  const book = { key: 'nobody1801', writer: 'Nobody Atall', title: 'A Book of No Bird', town: 'Nowhere', years: '1801', pages: ['made-up.json'] }
  const listed = more => `Words before the list, ${LEAD}Any Body, *Another Book* (Elsewhere, 1790), with an account signed by Some Body; ` +
    `Nobody Atall, *A Book of No Bird* (Nowhere, 1801)${more}; and Any Body, *A Third Book* (Elsewhere, 1791). Words after it.`
  const one = [{ page: 'made-up.json', key: 'nobody1801', names: ['Some Body'] }]
  assert.deepEqual(unlistedSigners(one, [book], listed(', with an account signed by Some Body')), [])
  assert.deepEqual(unlistedSigners(one, [book], listed('')),
    [`${FRONT} lists Nobody Atall, "A Book of No Bird", and does not name Some Body in that item, who signed an account that made-up.json quotes of the book`])
  // The list as it is, without each signer's name that the pages give: every such name is missed.
  const named = [...new Set(signed.flatMap(each => each.names))]
  assert.equal(unlistedSigners(signed, books, named.reduce((text, name) => text.replaceAll(name, 'Somebody'), front)).length, given)
})

test('while a page has a line of the open data set, the page of credits, the front README and the guide name it, with its licence', () => {
  const texts = { credits: front, readme: readFileSync(README, 'utf8'), guide: readFileSync(GUIDE, 'utf8') }
  assert.deepEqual(dataSetFaults(pagesWith(DATA_SET.key).length, texts), [])
})

test('the reading finds a text that does not name the open data set, or names it without its licence, and asks nothing while no page has such a line', () => {
  const { name, licence } = DATA_SET
  const texts = { credits: front, readme: readFileSync(README, 'utf8'), guide: readFileSync(GUIDE, 'utf8') }
  const without = text => text.replaceAll(name, 'a data set')
  const which = '3 of the pages have a line of AnAge in their Sources'
  // Each text without the name, in turn: one fault, which names the text (the front README has two places).
  assert.deepEqual(dataSetFaults(3, { ...texts, credits: without(texts.credits) }),
    [`${FRONT} has no sentence that names ${name} with its licence, ${licence} (${which})`])
  assert.deepEqual(dataSetFaults(3, { ...texts, guide: without(texts.guide) }),
    [`${GUIDE} has no sentence that names ${name} with its licence, ${licence} (${which})`])
  assert.deepEqual(dataSetFaults(3, { ...texts, readme: without(texts.readme) }), [
    `${README}, the paragraph that begins "${LICENCES_LEAD}", has no sentence that names ${name} with its licence, ${licence} (${which})`,
    `${README}, the sentence that says "${CREDITS_NAMES}", does not name ${name} (${which})`,
  ])
  // The name in the brackets of what the page of credits names, and not in the paragraph on the licences.
  const licences = texts.readme.split('\n').find(line => line.startsWith(LICENCES_LEAD))
  assert.deepEqual(dataSetFaults(3, { ...texts, readme: texts.readme.replace(licences, without(licences)) }),
    [`${README}, the paragraph that begins "${LICENCES_LEAD}", has no sentence that names ${name} with its licence, ${licence} (${which})`])
  // A sentence that names the data set and another sentence that names the licence: the licence is the food icons' there.
  const apart = `${LICENCES_LEAD}two folders, are not all under it. The food icons are under ${licence}. A few figures are from ${name}, each credited where it stands.`
  assert.deepEqual(dataSetFaults(3, { ...texts, readme: texts.readme.replace(licences, apart) }),
    [`${README}, the paragraph that begins "${LICENCES_LEAD}", has no sentence that names ${name} with its licence, ${licence} (${which})`])
  // A README whose paragraph on the licences begins another way cannot be read, and the test says so.
  assert.deepEqual(dataSetFaults(3, { ...texts, readme: texts.readme.replace(LICENCES_LEAD, 'Of the pages about the birds, in ') }),
    [`${README} has no paragraph that begins "${LICENCES_LEAD}", where it says what of the pages is under another licence`])
  // While no page has such a line, nothing is asked of any text.
  assert.deepEqual(dataSetFaults(0, { credits: '', readme: '', guide: '' }), [])
})

test('the reading finds a book that is left out of the list, a book too many, two books of one item with each other’s years, and a line it cannot read', () => {
  const list = listOf(front)
  assert.ok(list.length > 1, 'the list must have items')
  // Without each title in turn: the book or books that title names are missed, and nothing else is.
  for (const item of list) {
    for (const listed of new Set(item.places.map(place => place.title))) {
      const without = front.replace(`*${listed}*`, '*A Book That Is Not Here*')
      const said = faults(books, without)
      const gone = books.filter(book => item.places.some(place => place.title === listed && lists(item, place, book)))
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
    [`${FRONT} lists "A Book of No Bird" (Nowhere, 1801), which no page quotes under the writer of its item, in that town and in those years`])
  // The right title under another writer, in another town or in other years is not the book.
  const one = books.find(book => book.pages.length === Math.max(...books.map(each => each.pages.length)))
  for (const field of ['writer', 'town', 'years']) {
    const item = list.find(each => listsIt(each, one))
    const changed = front.replace(item.text, item.text.replaceAll(one[field], 'Xxxx'))
    assert.ok(faults(books, changed).some(line => line.includes(`"${one.title}"`) && line.includes('does not list')),
      `a list that gives ${one.key} another ${field} must be told that the book is missing`)
  }
  // An item that names two books holds each to its own years: with the two exchanged, in the list as
  // it is, every book of the two places is missed, and the places are named as books no page quotes.
  for (const item of list.filter(each => each.places.length > 1)) {
    const [first, second] = item.places
    assert.notEqual(first.years, second.years, `the two places of "${item.text}" must differ in their years for this to be tried`)
    const exchanged = item.text.replace(first.years, '\u0000').replace(second.years, first.years).replace('\u0000', second.years)
    const said = faults(books, front.replace(item.text, exchanged))
    const theirs = books.filter(book => lists(item, first, book) || lists(item, second, book))
    assert.ok(theirs.length > 1, `"${item.text}" must name two books of the pages`)
    for (const book of theirs) {
      assert.ok(said.some(line => line.includes(`"${book.title}"`) && line.includes('does not list')),
        `with the years of the two books of "${item.text}" exchanged, ${book.key} must be missed`)
    }
    assert.equal(said.filter(line => line.includes('which no page quotes')).length, 2,
      `with the years of the two books of "${item.text}" exchanged, both places must be named`)
  }
  // The same on a list of one made-up item: two titles, and a later edition of the second.
  const two = [
    { key: 'nobody1801', writer: 'Nobody Atall', title: 'A Book of No Bird', town: 'Nowhere', years: '1801', pages: ['made-up.json'] },
    { key: 'nobody1802', writer: 'Nobody Atall', title: 'More Birds of Nowhere: with plates', town: 'Elsewhere', years: '1802–03', pages: ['made-up.json'] },
    { key: 'nobody1810', writer: 'Nobody Atall', title: 'More Birds of Nowhere, third edition, vol. 1', town: 'Elsewhere', years: '1810', pages: ['made-up.json'] },
  ]
  const madeUp = brackets => `Words before the list, ${LEAD}Nobody Atall, *A Book of No Bird* (${brackets[0]}), with a plate by nobody, and ` +
    `*More Birds of Nowhere* (${brackets[1]}) and its third edition (${brackets[2]}). Words after it.`
  const missed = said => two.filter(book => said.some(line => line.includes(`(${book.key};`))).map(book => book.key)
  assert.deepEqual(faults(two, madeUp(['Nowhere, 1801', 'Elsewhere, 1802–03', '1810'])), [])
  assert.deepEqual(missed(faults(two, madeUp(['Nowhere, 1802–03', 'Elsewhere, 1801', '1810']))), ['nobody1801', 'nobody1802'], 'the years exchanged')
  assert.deepEqual(missed(faults(two, madeUp(['Elsewhere, 1801', 'Nowhere, 1802–03', '1810']))), ['nobody1801', 'nobody1802', 'nobody1810'],
    'the towns exchanged: the edition is in its title’s town')
  assert.deepEqual(missed(faults(two, madeUp(['Nowhere, 1801', 'Elsewhere, 1810', '1802–03']))), ['nobody1802', 'nobody1810'],
    'the years of a title and of its later edition exchanged')
  assert.deepEqual(missed(faults(two, madeUp(['Nowhere, 1801', 'Elsewhere, 1802–03', 'Nowhere, 1810']))), ['nobody1810'], 'an edition in another town')
  assert.deepEqual(faults(two, madeUp(['Nowhere, 1801', 'Elsewhere, 1802–03', 'the year 1810'])).filter(line => line.includes('cannot read')).length, 1,
    'a bracket that holds no years is named')
  assert.deepEqual(faults(two.slice(0, 2), madeUp(['Nowhere, 1801', 'Elsewhere, 1802–03', '1810'])),
    [`${FRONT} lists "More Birds of Nowhere", third edition (Elsewhere, 1810), which no page quotes under the writer of its item, in that town and in those years`])
  // A title that only begins like a book's is not that book.
  assert.equal(names('The Birds of Australia', 'Handbook to the Birds of Australia'), false)
  assert.equal(names('The Birds', 'The Birds of Australia'), false)
  assert.equal(names('Argentine Ornithology', 'Argentine Ornithology: a descriptive catalogue'), true)
  // A title that goes on after a semicolon is named up to it, and a title that goes on with a word is not.
  assert.equal(names('A Book of No Bird', 'A Book of No Bird; or, the Birds of Nowhere, vol. I'), true)
  assert.equal(names('A Book of No Bird', 'A Book of No Birds; or, the Birds of Nowhere'), false)
  const long = { key: 'nobody1801', writer: 'Nobody Atall', title: 'A Book of No Bird; or, the Birds of Nowhere, vol. I', town: 'Nowhere', years: '1801', pages: ['made-up.json'] }
  const short = `Words before the list, ${LEAD}Any Body, *Another Book* (Elsewhere, 1790); Nobody Atall, *A Book of No Bird* (Nowhere, 1801). Words after it.`
  assert.deepEqual(faults([long], short).filter(line => line.includes('does not list')), [])
  assert.deepEqual(faults([long], short.replace('*A Book of No Bird*', '*A Book of No*')).filter(line => line.includes('does not list')),
    [`${FRONT} does not list Nobody Atall, "A Book of No Bird; or, the Birds of Nowhere, vol. I" (Nowhere, 1801), which 1 of the pages quote (nobody1801; the first is made-up.json)`])
  // A page's line of Sources: a book's, one of the others, and one that is neither.
  const page = lines => `<section id="sources"><ul>${lines.map(line => `<li>${line}</li>`).join('')}</ul></section>`
  const read = booksOf(page([
    '<span data-source="wikipedia">Wikipedia, “A bird”, the revision of 1 May 2026.</span>',
    '<span data-source="anage">AnAge, Build 15 (3 July 2023), a database of the Human Ageing Genomic Resources (HAGR). Data under CC BY 3.0.</span>',
    '<span data-source="nobody1801">Nobody Atall, <i>A Book of No Bird, vol. 2</i>. Nowhere, 1801–03 (the copy scanned is dated 1803). Page 4. Public domain.</span>',
    '<span data-source="a-new-kind">A source of a kind that came later.</span>',
    '<span data-label>Picture:</span> <span data-source="nobody1801">From Atall, 1801.</span>',
  ]))
  assert.deepEqual(read.books, [{ key: 'nobody1801', writer: 'Nobody Atall', title: 'A Book of No Bird, vol. 2', town: 'Nowhere', years: '1801–03' }])
  assert.deepEqual(read.unread, ['a-new-kind'])
  assert.deepEqual(faults([{ ...read.books[0], pages: ['made-up.json'] }], front).filter(line => line.includes('does not list')),
    [`${FRONT} does not list Nobody Atall, "A Book of No Bird, vol. 2" (Nowhere, 1801–03), which 1 of the pages quote (nobody1801; the first is made-up.json)`])
})
