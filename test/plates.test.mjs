// The historical-plates art pack: every picture has a record, and every record a picture or a reason.
//
// These have to agree, and nothing but this test makes them:
//   src/assets/cards/birds-plates/<id>.webp   the pictures
//   scripts/plates/records.json               the record of each plate: its credit (artist, work, date), the
//                                             source and its page, the scan's page, the two files it was fetched
//                                             as, the ground on which it is in the public domain, what that rests
//                                             on, the licence that asks for credit where the scan's page states
//                                             one, where each thing the site shows was read, and the picture's hash
//   scripts/plates/fetched.tsv                every file that was fetched: address, time, size and SHA-256
//   scripts/plates/decisions.json             "held": the plates that have a record and are held back, each with
//                                             the reason; and the hand review of the plates that came from the
//                                             plate survey: which were left out, and who each page's artists are
//   src/assets/data/plates.json               the credits the app shows, written from the records
//   src/assets/data/extra-assets.json         the index the cards read to decide whether to ask for a picture
//
// scripts/plates/import-plates.py is the rule: it reads the records, the held list and the pictures and
// refuses a plate whose record lacks what its ground or its licence needs. The tests further down run it, on
// the committed record, on records changed so that each rule in turn is broken, on a plate that is held back
// and brought back, on a made-up plate from another source and on a made-up plate that rests on a licence alone.
//
// The fetched files themselves are not in the repository. scripts/plates/check-fetched.py holds the table
// and every quoted word to them; with PLATES_FETCHED=<folder> set to where they are kept, this test runs it.
//
// A Node test because it lists a directory, hashes files and runs those scripts. Run it with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MADE_UP_CREDIT, MADE_UP_ID, MADE_UP_RECORD, flatPicture } from '../e2e/made-up-plate.mjs'
import { LICENSED_CREDIT, LICENSED_ID, LICENSED_RECORD } from '../e2e/made-up-licensed-plate.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const json = path => JSON.parse(readFileSync(join(root, path), 'utf8'))
const sha256 = data => createHash('sha256').update(data).digest('hex')

const packDir = join(root, 'src/assets/cards/birds-plates')
const manifest = json('src/assets/data/plates.json').plates
const record = json('scripts/plates/records.json')
const decisions = json('scripts/plates/decisions.json')
const index = json('src/assets/data/extra-assets.json').plates
// Every plate that has a record; those that are held back, with the reason; and the pack, which is the rest.
const everything = record.plates
const held = Object.fromEntries(Object.entries(decisions.held).filter(([id]) => id !== 'about'))
const plates = Object.fromEntries(Object.entries(everything).filter(([id]) => !(id in held)))

const onDisk = readdirSync(packDir)
const ids = onDisk.filter(name => name.endsWith('.webp')).map(name => name.slice(0, -'.webp'.length))
const numeric = (a, b) => Number(a) - Number(b)
const difference = (a, b) => a.filter(id => !b.includes(id)).sort(numeric)

test('the pack directory holds nothing but <id>.webp', () => {
    assert.deepEqual(onDisk.filter(name => !/^[1-9]\d*\.webp$/.test(name)), [])
})

test('every picture has a record, a credit and an index entry, and the other way round', () => {
    const lists = { records: Object.keys(plates), credits: Object.keys(manifest), index: Object.keys(index) }
    for (const [name, listed] of Object.entries(lists)) {
        assert.deepEqual(
            { pictureWithoutEntry: difference(ids, listed), entryWithoutPicture: difference(listed, ids) },
            { pictureWithoutEntry: [], entryWithoutPicture: [] },
            `pictures against the ${name}`,
        )
    }
    assert.ok(ids.length > 0, 'the pack is empty')
})

test('every picture is the file its record describes, cut to the card', () => {
    for (const id of ids) {
        const data = readFileSync(join(packDir, `${id}.webp`))
        assert.deepEqual({ bytes: data.length, sha256: sha256(data) }, plates[id].picture, `${id}: not the picture of the record`)
        // A WebP with alpha has the extended header, whose canvas size is two 24-bit numbers less one.
        assert.equal(data.toString('latin1', 0, 4) + data.toString('latin1', 8, 16), 'RIFFWEBPVP8X', `${id}: not a WebP with alpha`)
        assert.deepEqual([1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)], [446, 684], `${id}: canvas`)
    }
})

// What the site shows of a record. The import writes it; a credit changed by hand, or a record
// changed without running the import, fails here (and so does the import's own --check, below).
// "scan" is the institution that made the scan, or the citation it asks for.
// "licence" is the licence that asks for credit, where the scan's page states one: its name and
// version, the address of its text, whom it asks to be named, and "sameLicence" for a licence
// that asks that a changed picture is offered under the same licence.
const scanOf = plate => plate.scan.cite ?? plate.scan.by
const GROUNDS = ['artist', 'before-1870', 'us-before-1929', 'old-publication']
// The licences the site owner allowed, by version, with the address of each one's text. NC and ND
// are not among them and never will be; another version is listed once its text has been read.
const LICENCES = {
    'CC BY 2.0': { url: 'https://creativecommons.org/licenses/by/2.0/', states: /Attribution 2\.0|cc-by-2\.0/i },
    'CC BY-SA 4.0': { url: 'https://creativecommons.org/licenses/by-sa/4.0/', states: /Attribution-Share ?Alike 4\.0|cc-by-sa-4\.0/i, sameLicence: true },
}
const titleOf = licence => `${licence.name} ${licence.version}`
const licenceOf = plate => ({
    name: plate.licence.name,
    version: plate.licence.version,
    url: plate.licence.url,
    author: plate.licence.author,
    ...(LICENCES[titleOf(plate.licence)]?.sameLicence ? { sameLicence: true } : {}),
})
const creditOf = plate => ({
    artist: plate.artist,
    ...(plate.work === undefined ? {} : { work: plate.work }),
    year: plate.date,
    source: plate.source.name,
    ...(scanOf(plate) === undefined ? {} : { scan: scanOf(plate) }),
    page: plate.scan.page,
    ...(plate.ground === undefined ? {} : { ground: plate.ground }),
    ...(plate.ground === 'artist' ? { last: plate.evidence.last, died: plate.evidence.died } : {}),
    ...(plate.licence === undefined ? {} : { licence: licenceOf(plate) }),
    ...(plate.also === undefined ? {} : { also: plate.also }),
})

test('the credits the site shows are what the records give', () => {
    for (const [id, plate] of Object.entries(plates))
        assert.deepEqual(manifest[id], creditOf(plate), `${id}: src/assets/data/plates.json was changed without scripts/plates/import-plates.py`)
})

// The credit a visitor is shown: who, what, when, from where, and why it may be shown. A work and
// the institution that made the scan are the two things a record may lack; each is then left out,
// not guessed.
test('every credit names an artist, a date, the source, the scan\'s page and a ground or a licence', () => {
    for (const [id, plate] of Object.entries(manifest)) {
        assert.ok(plate.artist?.trim(), `${id}: no artist`)
        assert.ok(plate.year?.trim(), `${id}: no year`)
        assert.ok(plate.source?.trim(), `${id}: no source`)
        assert.match(plate.page, /^https:\/\/\S+$/, `${id}: page`)
        assert.ok(plate.work === undefined || plate.work.trim(), `${id}: empty work`)
        assert.ok(plate.scan === undefined || plate.scan.trim(), `${id}: empty scan`)
        assert.ok(plate.ground !== undefined || plate.licence !== undefined, `${id}: neither a ground nor a licence`)
        assert.ok(plate.ground === undefined || GROUNDS.includes(plate.ground), `${id}: ground ${plate.ground}`)
        assert.equal(plate.last !== undefined, plate.ground === 'artist', `${id}: a year of death goes with the artist ground, and only with it`)
    }
})

// A plate under a licence that asks for credit: the site owner allowed Creative Commons Attribution,
// with or without ShareAlike, and nothing with NC or ND. What the licence asks for is in the credit:
// its name and version, the address of its text, and whom it asks to be named.
test('a credit under a licence names one the site owner allowed, the address of its text and whom to name', () => {
    const licensed = Object.entries(manifest).filter(([, plate]) => plate.licence)
    assert.ok(licensed.length > 0, 'no plate of the pack is under a licence')
    for (const [id, { licence }] of licensed) {
        const allowed = LICENCES[titleOf(licence)]
        assert.ok(allowed, `${id}: ${titleOf(licence)} is not a licence the site owner allowed`)
        assert.doesNotMatch(titleOf(licence), /NC|ND/, `${id}: a licence with NC or ND`)
        assert.equal(licence.url, allowed.url, `${id}: not the address of the text of ${titleOf(licence)}`)
        assert.ok(licence.author?.trim(), `${id}: nobody to name`)
        assert.equal(licence.sameLicence, allowed.sameLicence, `${id}: sameLicence`)
        assert.deepEqual(Object.keys(licence).sort(), ['author', 'name', 'url', 'version', ...(allowed.sameLicence ? ['sameLicence'] : [])].sort(), id)
    }
})

// ---- The plates of the first import ---------------------------------------------------------------
//
// The first 403 plates were cut by the plate survey. On 4 Dec 2026 each file page and each rendition
// was fetched again, and every credit and every word of a page in the record was brought up to the
// page as fetched, so those are no longer the first import's. What is: which file each plate is, its
// picture, the survey's grade and its reading of the picture. They are kept here by one hash over all
// 403, written out of the records as the survey's import wrote them. A plate added later is not one of
// these and does not disturb them; changing one of these on purpose means taking it off this list.
const FIRST_IMPORT = `3 4 6 7 8 9 10 11 12 13 14 15 17 18 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 40 41 42 43 44 45 46 47 48 49 50
51 53 54 56 58 59 62 63 64 67 69 72 73 75 76 77 78 79 80 81 83 84 86 87 88 89 90 91 92 93 94 95 96 97 100 101 102 103
104 105 106 107 108 109 110 111 112 113 114 115 116 117 118 120 121 122 123 128 129 130 131 132 133 134 136 137 141
144 145 146 148 149 150 152 153 155 157 161 162 163 166 167 169 172 175 176 178 179 180 181 182 183 184 185 186 188
189 190 192 194 195 196 197 200 201 202 203 205 206 207 209 212 215 216 217 218 221 224 225 229 231 234 236 239 240
242 243 244 245 246 247 248 249 251 254 255 257 258 259 261 262 265 267 268 269 271 272 274 275 276 277 279 280 284
286 287 291 297 298 300 302 303 308 309 310 311 314 318 319 320 324 327 328 333 334 336 339 341 347 348 349 350 351
353 357 358 359 360 362 363 364 365 366 367 368 369 370 371 373 374 375 376 377 378 379 380 382 383 384 386 387 388
389 390 391 392 394 396 397 398 399 400 417 422 424 425 426 428 429 430 434 438 440 441 444 449 450 451 453 454 461
463 464 467 471 472 473 474 475 476 480 482 486 487 488 489 492 493 494 496 497 502 503 504 506 507 509 510 511 512
513 516 518 520 521 524 525 526 527 531 535 536 538 539 540 541 542 547 548 549 550 551 553 554 555 556 557 560 561
563 565 566 570 572 573 574 577 579 580 581 585 586 591 593 594 595 597 601 614 624 648 663 675 692 703 2000 2002 2003
2004 2006 2008 2009 2010 2011 2012 2013 2014 2015 2016 2017 2018 2019 2020 2021 2022 2023 2024 2025 2026 2027 2028
2029 2030 2031 2032 2033 2034 2035 2036 2037 2038 2039`.split(/\s+/)
const FIRST_IMPORT_KEPT_SHA256 = '6b587eac343e02573403fc651cfb85a9324e0a2f609c92b60a46b0b0c7428b7e'
const FIRST_IMPORT_COUNTS = { plates: 403, good: 164, usable: 239, bytes: 12656174 }

// JSON as Python's json.dumps(value, ensure_ascii=False) writes it, which is how the survey's import wrote its files.
const dump = value => Array.isArray(value) ? `[${value.map(dump).join(', ')}]`
    : value !== null && typeof value === 'object'
        ? `{${Object.entries(value).map(([key, inner]) => `${JSON.stringify(key)}: ${dump(inner)}`).join(', ')}}`
        : JSON.stringify(value)
const onePerLine = entries => `{\n${entries.map(([key, value]) => ` ${JSON.stringify(key)}: ${dump(value)}`).join(',\n')}\n }`

test('the first 403 plates are the files and the pictures the first import had, in the pack or held back', () => {
    assert.deepEqual(difference(FIRST_IMPORT, Object.keys(everything)), [], 'a plate of the first import has no record')
    const first = FIRST_IMPORT.map(id => [id, everything[id]])
    const kept = first.map(([id, plate]) => [id, {
        bird: plate.bird,
        scientific: plate.scientific,
        file: plate.scan.file,
        page: plate.source.page,
        original: plate.scan.original,
        grade: plate.grade,
        speciesCheck: plate.speciesCheck,
        plateFaces: plate.plateFaces,
        printedFaces: plate.printedFaces,
        bytes: plate.picture.bytes,
        sha256: plate.picture.sha256,
    }])
    assert.equal(sha256(onePerLine(kept)), FIRST_IMPORT_KEPT_SHA256, 'the file, the picture, the grade or the reading of a plate of the first import')
    assert.deepEqual([...new Set(first.map(([, plate]) => plate.source.name))], ['Wikimedia Commons'])
    assert.deepEqual({
        plates: first.length,
        good: first.filter(([, plate]) => plate.grade === 'good').length,
        usable: first.filter(([, plate]) => plate.grade === 'usable').length,
        bytes: first.reduce((sum, [, plate]) => sum + plate.picture.bytes, 0),
    }, FIRST_IMPORT_COUNTS)
    // For a file on Wikimedia Commons the file page is both the source's page and the scan's.
    for (const [id, plate] of first) assert.equal(plate.scan.page, plate.source.page, id)
})

// ---- The fetch table ------------------------------------------------------------------------------
//
// Every file a plate rests on was fetched, and scripts/plates/fetched.tsv has a row for each: the card,
// what the file is, its address, the time of the request (UTC), its size and its SHA-256. The rule:
//   - a plate with a record, in the pack or held back, has one "page" row (its file page) and one
//     "rendition" row (the file its picture was cut from), and its record names both by address and hash;
//   - a row for a card that has no record is refused;
//   - a row without a card ("-") is a page about a person or a book, and is allowed only while a record or
//     the hand review quotes it (its address under "in"); every page quoted that way has its row;
//   - no row is a file of thumb.wikimedia.org, and no address is in the table twice.
const COLUMNS = ['card_id', 'what', 'address', 'log_time_utc', 'bytes', 'sha256']
const tableRows = text => {
    const [head, ...lines] = text.replace(/\n$/, '').split('\n')
    assert.deepEqual(head.split('\t'), COLUMNS, 'the first line of fetched.tsv')
    return lines.map(line => Object.fromEntries(line.split('\t').map((value, i) => [COLUMNS[i], value])))
}
const table = tableRows(readFileSync(join(root, 'scripts/plates/fetched.tsv'), 'utf8'))
/** The addresses of the other pages a record or the hand review quotes. */
const quotedPages = (records, review) => new Set([
    ...Object.values(records).flatMap(plate => Object.values(plate.read ?? {}).flat()),
    ...Object.entries(review.artists).filter(([field]) => field !== 'about').flatMap(([, entry]) => entry.read ?? []),
].map(entry => entry.in).filter(Boolean))

/** What is wrong with a fetch table, held against the records and the hand review; nothing for a table that is whole. */
function tableProblems(rows, records, review) {
    const problems = []
    const quoted = quotedPages(records, review)
    const seen = new Set()
    for (const row of rows) {
        const where = `${row.card_id} ${row.what} ${row.address}`
        if (Object.keys(row).length !== COLUMNS.length || !/^https:\/\/[^\s?#]+$/.test(row.address)
            || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(row.log_time_utc) || !/^[1-9]\d*$/.test(row.bytes) || !/^[0-9a-f]{64}$/.test(row.sha256))
            problems.push(`${where}: not a row of an address, a time, a size and a SHA-256`)
        if (/\/\/thumb\.wikimedia\.org\//.test(row.address)) problems.push(`${where}: a file of thumb.wikimedia.org`)
        if (seen.has(row.address)) problems.push(`${where}: the address is in the table twice`)
        seen.add(row.address)
        if (row.card_id === '-') {
            if (!['person', 'book'].includes(row.what)) problems.push(`${where}: a row without a card is a person's page or a book's`)
            else if (!quoted.has(row.address)) problems.push(`${where}: a page that nothing reads`)
        } else if (!(row.card_id in records)) {
            problems.push(`${where}: a row for card ${row.card_id}, which has no record`)
        } else if (!['page', 'rendition'].includes(row.what)) {
            problems.push(`${where}: a plate's row is its page or its rendition`)
        }
    }
    for (const [id, plate] of Object.entries(records)) {
        for (const what of ['page', 'rendition']) {
            const mine = rows.filter(row => row.card_id === id && row.what === what)
            if (mine.length !== 1) problems.push(`${id}: ${mine.length} ${what} rows`)
            else if (mine[0].address !== plate.fetched?.[what]?.address || mine[0].sha256 !== plate.fetched?.[what]?.sha256)
                problems.push(`${id}: the record's fetched.${what} is not the row`)
        }
    }
    for (const address of quoted)
        if (!rows.some(row => row.address === address && row.what !== 'rendition')) problems.push(`${address}: quoted, and not in the table`)
    return problems
}

test('every plate has its two rows in the fetch table, and the table has no row it should not have', () => {
    assert.deepEqual(tableProblems(table, everything, decisions), [])
    // Every picture of the pack, by the file on disk and not by the record's word.
    for (const id of ids) {
        for (const what of ['page', 'rendition']) {
            const rows = table.filter(row => row.card_id === id && row.what === what)
            assert.equal(rows.length, 1, `${id}: ${what} rows`)
            assert.deepEqual({ address: rows[0].address, sha256: rows[0].sha256 }, everything[id].fetched[what], `${id}: ${what}`)
        }
        const [page, rendition] = ['page', 'rendition'].map(what => new URL(everything[id].fetched[what].address))
        assert.equal(page.href, everything[id].scan.page, `${id}: the page that was fetched is the scan's page`)
        assert.equal(page.host, 'commons.wikimedia.org', id)
        assert.equal(rendition.host, 'upload.wikimedia.org', id)
    }
    assert.deepEqual(table.filter(row => row.address.includes('thumb.wikimedia.org')), [])
    assert.ok(table.some(row => row.card_id in held), 'the table has no row of a plate that is held back')
})

test('a fetch table that breaks the rule is told apart', () => {
    const anyone = ids[0]
    const row = what => table.find(entry => entry.card_id === anyone && entry.what === what)
    const dropped = Object.keys(decisions.drop)[0]
    const broken = [
        ['a row for a card that has no record', [...table, { ...row('page'), card_id: dropped, address: 'https://commons.wikimedia.org/wiki/File:Another.jpg' }],
            new RegExp(`a row for card ${dropped}, which has no record`)],
        ['a page that nothing reads', [...table, { ...row('page'), card_id: '-', what: 'person', address: 'https://commons.wikimedia.org/wiki/Creator:Nobody' }],
            /a page that nothing reads/],
        ['a file of thumb.wikimedia.org', table.map(entry => entry === row('rendition') ? { ...entry, address: 'https://thumb.wikimedia.org/a.jpg' } : entry),
            /a file of thumb\.wikimedia\.org/],
        ['a plate without its rendition row', table.filter(entry => entry !== row('rendition')), new RegExp(`^${anyone}: 0 rendition rows$`, 'm')],
        ['a plate without its page row', table.filter(entry => entry !== row('page')), new RegExp(`^${anyone}: 0 page rows$`, 'm')],
        ['a hash that is not the record\'s', table.map(entry => entry === row('page') ? { ...entry, sha256: '0'.repeat(64) } : entry),
            new RegExp(`^${anyone}: the record's fetched\\.page is not the row$`, 'm')],
        ['an address with a query', table.map(entry => entry === row('page') ? { ...entry, address: `${entry.address}?action=raw` } : entry),
            /not a row of an address/],
        ['a person\'s page taken out while a record quotes it', table.filter(entry => entry.what !== 'person'), /quoted, and not in the table/],
        ['the same address twice', [...table, row('page')], /the address is in the table twice/],
    ]
    for (const [what, rows, message] of broken)
        assert.match(tableProblems(rows, everything, decisions).join('\n'), message, what)
})

// ---- Where each thing the site shows was read ------------------------------------------------------
//
// "read" in a record quotes, for each thing the site shows, the words of a fetched page that state it.
// check-fetched.py finds each quote on its page. This holds what is shown to the quote: the artist's
// name, the title, the years, the year of death and the institution are in the words quoted for them.
const plain = text => text.toLowerCase().replaceAll('æ', 'ae').replace(/['"“”‘’]/g, '').replace(/\s+/g, ' ')
const wordsOf = (plate, name) => (plate.read[name] ?? []).map(entry => entry.words)
const WORDED_BY_THE_REVIEW = ['358', '367', '369']

test('what a credit shows is in the words its record quotes', () => {
    for (const [id, plate] of Object.entries(everything)) {
        for (const entry of Object.values(plate.read).flat()) {
            assert.ok(entry.words?.trim(), `${id}: a quote without words`)
            assert.ok(entry.in === undefined || /^https:\/\/commons\.wikimedia\.org\/wiki\/[^?#]+$/.test(entry.in), `${id}: ${entry.in}`)
        }
        // Each name of the credit: its last word is in the words quoted for the artist.
        const artistWords = plain(wordsOf(plate, 'artist').join(' | '))
        const names = plate.artist.split(/, | and /).map(name => name.trim().split(' ').pop())
            .filter(name => !['artist', 'others'].includes(name))
        for (const name of names) assert.ok(artistWords.includes(plain(name)), `${id}: "${name}" is not in ${JSON.stringify(wordsOf(plate, 'artist'))}`)

        if (plate.work !== undefined) {
            const [entry] = plate.read.work
            assert.equal(entry.wording !== undefined, WORDED_BY_THE_REVIEW.includes(id), `${id}: a work in other words than the page's`)
            if (!entry.wording) assert.ok(plain(entry.words).includes(plain(plate.work)), `${id}: "${plate.work}" is not in "${entry.words}"`)
        }

        // Every year of the printed date; "before 1851" is the artist's death, quoted with the date.
        const dateWords = wordsOf(plate, 'date').join(' | ')
        // The end of a span may be written short on the page ("1849-87").
        const years = plate.date.match(/\d{4}/g) ?? []
        const short = year => new RegExp(`${years[0]}\\D{1,3}${year.slice(2)}(?!\\d)`).test(dateWords)
        assert.ok(years.length ? years.every((year, i) => dateWords.includes(year) || (i > 0 && short(year))) : dateWords.includes(plate.date),
            `${id}: "${plate.date}" is not in "${dateWords}"`)

        if (plate.ground === 'artist') {
            const last = plate.read.died.filter(entry => entry.who === plate.evidence.last)
            assert.equal(last.length, 1, `${id}: ${plate.evidence.last}`)
            assert.ok(last[0].died === plate.evidence.died && last[0].words.includes(String(plate.evidence.died)), `${id}: the year of death`)
            for (const entry of plate.read.died) {
                assert.ok(entry.who?.trim() && Number.isInteger(entry.died) && entry.words.includes(String(entry.died)), `${id}: ${entry.who}`)
                assert.ok(entry.died <= plate.evidence.died, `${id}: ${entry.who} died after ${plate.evidence.last}`)
            }
            // Where the page links the names to life dates, those are the people, one quote each.
            if (plate.evidence.names === 'linked')
                assert.deepEqual(plate.read.died.map(entry => [entry.who, entry.died]), plate.pageSays.people, id)
        }
        if (plate.scan.by !== undefined) {
            assert.ok(wordsOf(plate, 'scanBy').some(words => words.includes(plate.scan.by)), `${id}: "${plate.scan.by}" is not in the words quoted`)
            if (plate.scan.cite !== undefined)
                assert.ok(wordsOf(plate, 'scanBy').some(words => words.includes(plate.scan.cite)), `${id}: the citation`)
        }
        for (const species of plate.also ?? [])
            assert.ok(wordsOf(plate, 'also').some(words => plain(words).includes(plain(species))), `${id}: ${species}`)
        // The licence, and whom it asks to be named: both in the page's words.
        if (plate.licence !== undefined) {
            assert.ok(wordsOf(plate, 'licence').some(words => LICENCES[titleOf(plate.licence)].states.test(words)),
                `${id}: ${titleOf(plate.licence)} is not in ${JSON.stringify(wordsOf(plate, 'licence'))}`)
            assert.ok(wordsOf(plate, 'licenceAuthor').some(words => words.includes(plate.licence.author)),
                `${id}: "${plate.licence.author}" is not in the words quoted`)
        } else {
            assert.deepEqual([plate.read.licence, plate.read.licenceAuthor], [undefined, undefined], `${id}: words for a licence the record does not have`)
        }
    }
})

// One institution has one spelling in the whole pack, and what is not an institution is not named as one.
test('the institutions that made the scans are named in one spelling each', () => {
    const names = [...new Set(Object.values(everything).map(plate => plate.scan.by).filter(Boolean))]
    assert.ok(names.length > 5)
    const key = name => plain(name).replace(/^the /, '').replace(/[^a-z]/g, '')
    assert.equal(new Set(names.map(key)).size, names.length, 'two spellings of one name')
    for (const name of names) assert.doesNotMatch(name, /https?:|www\.|flickr|scanner|omniscan|photoshop|^user\b|bot\b/i, name)
    assert.ok(Object.values(manifest).some(plate => plate.scan) && Object.values(manifest).some(plate => !plate.scan),
        'the pack has plates with an institution and plates without')
})

// What is carried into the repository of the pages: their words about the plates. Not an e-mail
// address, and not the account name of someone who uploaded a file.
test('the records, the hand review and the fetch table hold no e-mail address and no uploader\'s account', () => {
    for (const path of ['scripts/plates/records.json', 'scripts/plates/decisions.json', 'scripts/plates/fetched.tsv', 'src/assets/data/plates.json']) {
        const text = readFileSync(join(root, path), 'utf8')
        assert.doesNotMatch(text, /@/, `${path}: an @`)
        assert.doesNotMatch(text, /User:|uploaded by|upload bot|\bcontribs\b/i, `${path}: an account`)
    }
})

// With the folder that holds the fetched files at hand, every row is held to its file and every quote
// to its page. The files are not in the repository, so without the folder this is skipped.
test('the fetched files have the sizes and hashes of the table, and say what the records quote', {
    skip: !process.env.PLATES_FETCHED && 'set PLATES_FETCHED to the folder that holds the fetched files',
}, () => {
    const run = spawnSync(process.env.PYTHON || 'python3', ['scripts/plates/check-fetched.py', process.env.PLATES_FETCHED], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.match(run.stdout, new RegExp(`^${table.length} files are there`))
})

// ---- The plates that are held back -----------------------------------------------------------------
test('a plate that is held back has a record and a reason, and no picture, credit or place in the index', () => {
    assert.deepEqual(difference(Object.keys(held), Object.keys(everything)), [], 'held back without a record')
    for (const [id, entry] of Object.entries(held)) {
        assert.equal(entry.bird, everything[id].bird, id)
        assert.ok(entry.why?.trim().length > 20, `${id} ${entry.bird}: no reason`)
        assert.ok(!existsSync(join(packDir, `${id}.webp`)), `${id} ${entry.bird}: held back, and its picture is in the pack`)
        assert.equal(manifest[id], undefined, `${id} ${entry.bird}: held back, and in the credits`)
        assert.equal(index[id], undefined, `${id} ${entry.bird}: held back, and in the index`)
        // The reason rests on the page's own words, or on the licence the page states.
        assert.ok(entry.words?.trim() || entry.licence?.trim(), `${id}: neither the page's words nor its licence`)
        if (entry.licence) assert.ok(everything[id].pageSays.licence.split(' | ').includes(entry.licence), `${id}: ${entry.licence} is not a tag of the page`)
    }
    // The pack is what is left: counted, not typed.
    assert.equal(ids.length, Object.keys(everything).length - Object.keys(held).length)
    // A page that states a licence that asks for credit: that licence, and no other, is in the record
    // and in the credit. No page of the pack states one with NC or ND.
    for (const [id, plate] of Object.entries(plates)) {
        const stated = plate.pageSays.licence.match(/CC-BY[\w.-]*/g) ?? []
        assert.deepEqual(stated, plate.licence ? [titleOf(plate.licence).replaceAll(' ', '-')] : [], `${id}: the licence its page states`)
        assert.equal(manifest[id].licence !== undefined, stated.length > 0, `${id}: the credit and the page`)
        assert.doesNotMatch(plate.pageSays.licence, /\b(?:NC|ND)\b|NonCommercial|NoDeriv/i, `${id}: NC or ND`)
    }
})

// "The artist died more than 100 years ago" has to hold for everyone the source names as an artist,
// not only for the artist the credit prints: a page may also name an engraver, a lithographer or
// the book's author. The import holds a record to that by what the record says of itself ("one",
// "linked", "review"). Where the record says the hand review accounts for the names, the review has
// to say so too, and where the review has an entry for a plate, the record has to follow it: the
// same people, with the same years.
test('on the artist ground, a record that rests on the hand review agrees with it', () => {
    let reviewed = 0
    for (const [id, plate] of Object.entries(everything)) {
        if (plate.ground !== 'artist') continue
        const entry = decisions.credit[id]?.last ? decisions.credit[id] : decisions.artists[plate.pageSays.artist]
        const cites = plate.evidence.read.includes('scripts/plates/decisions.json')
        assert.equal(cites, Boolean(entry) && plate.source.name === 'Wikimedia Commons',
            `${id}: the record ${cites ? 'cites the hand review, which has no entry for it' : 'does not rest on the hand review\'s entry for it'}`)
        if (!entry) continue
        reviewed++
        assert.equal(plate.evidence.names, 'review', id)
        assert.deepEqual([plate.evidence.last, plate.evidence.died], [entry.last, entry.died], `${id}: not the person decisions.json names`)
        if (entry.read)
            assert.deepEqual(plate.read.died.map(person => [person.who, person.died]), entry.read.map(person => [person.who, person.died]), `${id}: not the people decisions.json names`)
    }
    assert.ok(reviewed > 100, 'no plate rests on the hand review')
    // The entries the rule rests on have to be whole: everyone the field names, with the year and where it was read.
    for (const [field, entry] of Object.entries(decisions.artists)) {
        if (field === 'about') continue
        assert.ok(entry.artist?.trim() && entry.last?.trim() && Number.isInteger(entry.died) && entry.died <= 1925, field)
        assert.ok(entry.read?.length > 0, `${field}: nothing on where the years were read`)
        for (const person of entry.read) {
            assert.ok(person.who?.trim() && Number.isInteger(person.died) && person.words.includes(String(person.died)), `${field}: ${person.who}`)
            // Read in the field's own words, or on a page of the fetch table.
            assert.ok(person.in ? table.some(row => row.address === person.in) : field.includes(person.words), `${field}: ${person.who}`)
        }
        const last = entry.read.reduce((a, b) => b.died > a.died ? b : a)
        assert.deepEqual([last.who, last.died], [entry.last, entry.died], field)
    }
})

// Card ids are positional: a regenerated master.json that shifts them would put every later
// plate on the wrong bird, silently. The record keeps the bird each plate was picked for.
test('every plate sits on the bird it was picked for', () => {
    const cards = new Map([...json('src/assets/data/master.json'), ...json('src/assets/data/hummingbirds.json')]
        .map(card => [String(card.id), card]))
    for (const [id, plate] of Object.entries(everything)) {
        assert.equal(cards.get(id)?.['Scientific name'], plate.scientific, `card ${id}`)
        assert.equal(cards.get(id)?.['Common name'], plate.bird, `card ${id}`)
    }
})

// A record quotes the page's words for what it shows, and those words can say who made the
// picture: "a color illustration by Edward Lear (1812-1888)". A person a record's own quotes name
// that way, with life dates, is an artist of the plate by the page's own words, so the record has
// to count them among the people whose year of death the ground rests on ("read.died"). Card 692
// was credited to the author of its book for want of this: its record quoted that sentence for the
// book's title and counted John Gould alone. What the check cannot see: a maker the page names in
// words the record does not quote, or without life dates.
const MADE_BY = /\b(?:illustrat(?:ion|ed)|drawn|drawing|painted|painting|lithograph(?:ed)?|engrav(?:ed|ing)|artwork)\s+(?:\p{L}+\s+){0,3}?by\s+([^()]{3,60}?)\s*\(\s*(\d{4})\s*[-\u2013]+\s*(\d{4})\s*\)/giu
const surname = name => name.trim().split(/\s+/).pop().replace(/[^\p{L}]/gu, '').toLowerCase()
const madeByAndNotCounted = plate => {
    const counted = (plate.read?.died ?? []).map(person => [surname(person.who), person.died])
    const found = []
    for (const entries of Object.values(plate.read ?? {}))
        for (const { words = '' } of entries)
            for (const [, name, , died] of words.matchAll(MADE_BY))
                if (!counted.some(([who, year]) => who === surname(name) && year === Number(died)))
                    found.push(`${name.trim()} (died ${died})`)
    return [...new Set(found)]
}

test('a person a record quotes as the maker of the picture, with life dates, is counted', () => {
    const open = Object.entries(everything).map(([id, plate]) => [id, madeByAndNotCounted(plate)]).filter(([, people]) => people.length)
    assert.deepEqual(open, [], 'quoted as the maker of the picture and not in "read.died"')
    // The check reads the records: some of them do quote a maker that way.
    const quoted = Object.values(everything).filter(plate =>
        Object.values(plate.read ?? {}).some(entries => entries.some(({ words = '' }) => words.match(MADE_BY))))
    assert.ok(quoted.length > 0, 'no record quotes a maker with life dates: the check reads nothing')
    // And it can fail: the record of card 692 as it was, with the illustrator quoted and not counted.
    const toucan = structuredClone(everything['692'])
    assert.deepEqual(madeByAndNotCounted(toucan), [])
    toucan.read.died = toucan.read.died.filter(person => person.who !== 'Edward Lear')
    assert.deepEqual(madeByAndNotCounted(toucan), ['Edward Lear (died 1888)'])
    // The credit of that plate names the illustrator, and the ground the one of the two who died last.
    assert.equal(manifest['692'].artist, 'Edward Lear')
    assert.deepEqual([manifest['692'].last, manifest['692'].died], ['Edward Lear', 1888])
})

test('no plate the review left out is shipped, and every one left out says why', () => {
    for (const [id, entry] of Object.entries(decisions.drop)) {
        assert.equal(everything[id], undefined, `${id} ${entry.bird} is in decisions.json's drop list and has a record`)
        assert.equal(manifest[id], undefined, `${id} ${entry.bird} is in decisions.json's drop list and in the credits`)
        assert.ok(entry.why?.trim().length > 20, `${id} ${entry.bird}: no reason`)
    }
})

test('no scan is used for two birds', () => {
    const pages = Object.values(everything).map(plate => plate.scan.page)
    assert.deepEqual(pages.filter((page, i) => pages.indexOf(page) !== i), [])
})

test('the record names the survey commit the first plates were copied from', () => {
    assert.match(record.survey.commit, /^[0-9a-f]{40}$/)
})

// ---- The import, which is the rule -----------------------------------------------------------------
const script = 'scripts/plates/import-plates.py'
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
// Where there is no Python these are skipped, as the other test that runs a script of scripts/ is.
// In CI they are not: there a missing Python is a failure, not a reason to skip the rule.
const needsPython = { skip: !hasPython && !process.env.CI && `needs ${python}` }

const run = args => new Promise(resolve => execFile(python, [script, ...args], { cwd: root, timeout: 120000 },
    (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr })))
const writtenIn = folder => ({
    credits: JSON.parse(readFileSync(join(folder, 'out/data/plates.json'), 'utf8')).plates,
    pictures: Object.fromEntries(readdirSync(join(folder, 'out/cards/birds-plates'))
        .map(name => [name, readFileSync(join(folder, 'out/cards/birds-plates', name))])),
})

/**
 * Runs the import on these records in a folder of their own; `pictures` is where their pictures are,
 * and `heldBack` the plates its list of plates that are held back names.
 */
async function runImport(records, { pictures = packDir, mode = ['--list'], heldBack = {} } = {}) {
    const folder = mkdtempSync(join(tmpdir(), 'plates-'))
    try {
        writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: records }))
        writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: heldBack }))
        const result = await run([...mode, '--records', join(folder, 'records.json'), '--decisions', join(folder, 'decisions.json'),
            '--pictures', pictures, '--out', join(folder, 'out')])
        return { ...result, written: result.code === 0 && mode.length === 0 ? writtenIn(folder) : undefined }
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
}

test('the import passes the committed record and pictures, and would write the committed credits', needsPython, () => {
    const check = spawnSync(python, [script, '--check'], { cwd: root, encoding: 'utf8' })
    assert.equal(check.status, 0, check.stderr)
    assert.match(check.stderr, new RegExp(`^${ids.length} plates pass: .*; ${Object.keys(held).length} held back$`, 'm'))
})

// "The import reads the records, the list of plates that are held back and the pictures, and nothing
// else": it has no way to ask a server, and the only files it names are those, the card data and what
// it writes.
test('the import can ask no server for anything, and names no file but the records, the held list, the card data and what it writes', () => {
    const source = readFileSync(join(root, script), 'utf8')
    const modules = [...source.matchAll(/^(?:import|from)\s+([\w.]+)/gm)].map(match => match[1]).sort()
    assert.deepEqual(modules, ['argparse', 'hashlib', 'json', 'pathlib', 're', 'subprocess', 'sys'])
    assert.doesNotMatch(source, /__import__|importlib|urlopen|curl|wget/)
    // subprocess is there for one thing: the script that lists the pack in extra-assets.json.
    assert.deepEqual([...source.matchAll(/subprocess\.\w+\(([^\n]*)/g)].map(match => match[1]),
        ['[str(REPO / \'scripts/images/index-extra-assets.sh\')], check=True)'])
    const files = [...new Set(source.match(/[\w/.-]*\w\.(?:json|sh|py|xlsx|csv|tsv|txt|html)\b/g))].sort()
    assert.deepEqual(files, [
        'data/plates.json', 'decisions.json', 'extra-assets.json', 'hummingbirds.json', 'master.json', 'plates.json', 'records.json',
        'scripts/images/index-extra-assets.sh', 'scripts/plates/decisions.json', 'scripts/plates/import-plates.py',
        'scripts/plates/records.json', 'src/assets/data/plates.json',
    ].sort())
})

// One real record for each ground, to break one rule at a time.
const some = wanted => {
    const id = Object.keys(plates).find(key => wanted(plates[key]))
    assert.ok(id, 'no such plate in the pack')
    return id
}
const ONE = some(plate => plate.ground === 'artist' && plate.evidence.names === 'one')
const LINKED = some(plate => plate.ground === 'artist' && plate.evidence.names === 'linked' && plate.pageSays.people.length > 1)
const REVIEWED = some(plate => plate.ground === 'artist' && plate.evidence.names === 'review')
const BEFORE_1870 = some(plate => plate.ground === 'before-1870')
const IN_THE_US = some(plate => plate.ground === 'us-before-1929')
const OLD_PUBLICATION = some(plate => plate.ground === 'old-publication')
const WITH_WORK = some(plate => plate.work !== undefined)
const WITH_INSTITUTION = some(plate => plate.scan.by !== undefined)
// A plate whose page states CC BY 2.0 beside its public-domain mark, and that is credited for it.
const LICENSED = some(plate => plate.licence !== undefined && plate.ground !== undefined)
const underLicence = change => changed(LICENSED, plate => change(plate.licence, plate))
const changed = (id, change) => {
    const plate = structuredClone(everything[id])
    change(plate)
    return { [id]: plate }
}
const onTheArtist = (last, died, names, more = {}) => plate => {
    plate.ground = 'artist'
    plate.evidence = { last, died, names, read: 'a test', ...more }
}

// [what is wrong, the records, what the import has to say]. The message names the field.
const REFUSED = [
    // The credit and where the plate is from.
    ['no artist', changed(ONE, plate => delete plate.artist), /"artist": who made the plate/],
    ['no date', changed(ONE, plate => delete plate.date), /"date": when/],
    ['a work that is an empty text', changed(ONE, plate => { plate.work = ' ' }), /"work": empty/],
    ['no name of the source', changed(ONE, plate => delete plate.source.name), /"source\.name"/],
    ['no page of the source', changed(ONE, plate => delete plate.source.page), /"source\.page"/],
    ['no page of the scan', changed(ONE, plate => delete plate.scan.page), /"scan\.page": the address of the scan's page/],
    ['a page of the scan that is no address', changed(ONE, plate => { plate.scan.page = 'plate 12' }), /"scan\.page"/],
    ['a Commons plate whose scan is not a file page', changed(ONE, plate => { plate.scan.page = 'https://commons.wikimedia.org/wiki/Category:Birds' }),
        /"scan\.page": not a file page of Wikimedia Commons/],
    ['a Commons plate without the file\'s address', changed(ONE, plate => delete plate.scan.original), /"scan\.original"/],
    ['no statement of the source that the plate is in the public domain', changed(ONE, plate => { plate.pageSays.licence = 'CC-BY-SA-4.0' }),
        /"pageSays\.licence": the source's own statement that the plate is in the public domain/],
    ['no ground', changed(ONE, plate => delete plate.ground), /"ground": None is none of artist, before-1870, us-before-1929, old-publication/],
    ['a ground nobody decided', changed(ONE, plate => { plate.ground = 'old' }), /"ground": 'old' is none of/],
    ['no word on where the evidence was read', changed(ONE, plate => delete plate.evidence.read), /"evidence\.read"/],

    // 'artist': everyone the source names died more than 100 years ago.
    ['artist: no year of death', changed(ONE, plate => delete plate.evidence.died), /"evidence\.last" and "evidence\.died": who of the artists died last, and the year/],
    ['artist: nobody named as the last to die', changed(ONE, plate => delete plate.evidence.last), /"evidence\.last" and "evidence\.died"/],
    ['artist: died in 1926', changed(ONE, plate => { plate.evidence.died = 1926 }), /"evidence\.died": .+ died in 1926, less than 100 years ago/],
    ['artist: nothing on how the names are accounted for', changed(ONE, plate => delete plate.evidence.names), /"evidence\.names": how every name the source gives is accounted for/],
    ['artist: the source names nobody', changed(REVIEWED, plate => { plate.pageSays.artist = '' }), /"pageSays\.artist": who the source names as the artist/],
    ['artist: "one", but the source names someone else as well',
        changed(ONE, plate => { plate.pageSays.artist += '; Engraver, A. N.' }), /"evidence\.names": the source names '.+; Engraver, A\. N\.' as the artist, which is not simply/],
    ['artist: "one", but the credit prints another name than the source', changed(ONE, plate => { plate.artist = 'Somebody Else' }), /"evidence\.names"/],
    ['artist: "linked", but the life dates are not in the record', changed(LINKED, plate => delete plate.pageSays.people),
        /"pageSays\.people": the life dates of everyone in/],
    ['artist: "linked", but one of the names has no life dates', changed(LINKED, plate => plate.pageSays.people.pop()), /"pageSays\.people"/],
    ['artist: "linked", but the one counted is not the one who died last',
        changed(LINKED, plate => { plate.pageSays.people[0][1] = 1700; plate.pageSays.people[1][1] = 1800; plate.evidence.died = 1700; plate.evidence.last = plate.pageSays.people[0][0] }),
        /"evidence\.last" and "evidence\.died": not the person in "pageSays\.people" who died last/],
    ['artist: "linked", and one of the people died in 1930', changed(LINKED, plate => {
        plate.pageSays.people[0][1] = 1930
        plate.evidence.last = plate.pageSays.people[0][0]
        plate.evidence.died = 1930
    }), /died in 1930, less than 100 years ago/],

    // 'before-1870': made before 1870, and the source says its author died more than 100 years ago.
    ['before-1870: made in 1870', changed(BEFORE_1870, plate => { plate.date = '1870'; plate.evidence.latest = 1870 }), /"evidence\.latest": made in 1870, not before 1870/],
    ['before-1870: "1860s" can be 1869, "1870s" cannot', changed(BEFORE_1870, plate => { plate.date = '1870s'; plate.evidence.latest = 1879 }), /made in 1879, not before 1870/],
    ['before-1870: the year of the evidence is not the year of the date', changed(BEFORE_1870, plate => { plate.evidence.latest -= 1 }),
        /"evidence\.latest": \d+ is not the latest year of/],
    ['before-1870: a date that names no year', changed(BEFORE_1870, plate => { plate.date = 'long ago' }), /"date": 'long ago' names no year/],
    ['before-1870: the source does not say the author died more than 100 years ago',
        changed(BEFORE_1870, plate => { plate.pageSays.licence = 'PD-old-70-expired' }), /"pageSays\.licence": the source's statement that the author died more than 100 years ago/],

    // 'us-before-1929': published in the United States before 1929.
    ['us-before-1929: published in 1929', changed(IN_THE_US, plate => { plate.date = '1929'; plate.evidence.latest = 1929 }), /published in 1929, not before 1929/],
    ['us-before-1929: nothing on where it was published', changed(IN_THE_US, plate => delete plate.evidence.publishedIn), /"evidence\.publishedIn": "United States"/],
    ['us-before-1929: published elsewhere', changed(IN_THE_US, plate => { plate.evidence.publishedIn = 'Germany' }), /"evidence\.publishedIn": "United States"/],

    // 'old-publication': published more than 140 years ago, and the source says the author died more than 70 years ago.
    ['old-publication: published in 1886', changed(OLD_PUBLICATION, plate => { plate.date = '1886'; plate.evidence.latest = 1886 }),
        /"evidence\.latest": published in 1886, which is not more than 140 years ago \(1885 or earlier\)/],
    ['old-publication: a date that is neither a year nor a span', changed(OLD_PUBLICATION, plate => { plate.date = 'c. 1880'; plate.evidence.latest = 1880 }),
        /"date": a year, or a span of years, of publication/],
    ['old-publication: the source does not say the author died more than 70 years ago',
        changed(OLD_PUBLICATION, plate => { plate.pageSays.licence = 'PD-US-expired' }), /"pageSays\.licence": the source's statement that the author died more than 70 years ago/],

    // A licence that asks for credit: its name, its version, the address of its text and whom it asks
    // to be named, with the page's words for the licence and for that name.
    ['licence: no name', underLicence(licence => delete licence.name), /"licence\.name": the licence's short name/],
    ['licence: no version', underLicence(licence => delete licence.version), /"licence\.version": the licence's version/],
    ['licence: no address of its text', underLicence(licence => delete licence.url), /"licence\.url": the address of the licence's text/],
    ['licence: nobody to name', underLicence(licence => { licence.author = ' ' }), /"licence\.author": whom the licence asks to be named, in the words of the scan's page/],
    ['licence: a name and nothing else', changed(LICENSED, plate => { plate.licence = 'CC BY 2.0' }),
        /"licence": "name", the licence's short name, as ALLOWED_LICENCES lists it; "version", .*; "url", .*; "author", whom the licence asks to be named/],
    ['licence: the name and the version in one', underLicence(licence => { licence.name = 'CC BY 2.0'; delete licence.version }), /"licence\.version": the licence's version/],
    ['licence: another address than that of its text', underLicence(licence => { licence.url = 'https://creativecommons.org/licenses/by/4.0/' }),
        /"licence\.url": the text of CC BY 2\.0 is at https:\/\/creativecommons\.org\/licenses\/by\/2\.0\//],
    ['licence: no words of the page for the licence', changed(LICENSED, plate => delete plate.read.licence), /"read\.licence": the words of a fetched page that state it/],
    ['licence: no words of the page for whom to name', changed(LICENSED, plate => { plate.read.licenceAuthor = [] }), /"read\.licenceAuthor": the words of a fetched page that state it/],
    ['licence: the one to name is not in the words quoted', underLicence(licence => { licence.author = 'Somebody Else' }),
        /"read\.licenceAuthor": the words of the page that name Somebody Else, whom the record says the licence asks to be named/],
    ['words for a licence the record does not have', changed(ONE, plate => { plate.read.licence = [{ field: 'Licensing', words: 'CC BY 2.0' }] }),
        /"read\.licence": words for something the record does not show/],

    // Only the licences the site owner allowed, by version. NC and ND never.
    ['licence: a version that is not listed', underLicence((licence, plate) => {
        licence.version = '4.0'
        licence.url = 'https://creativecommons.org/licenses/by/4.0/'
        plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-4.0')
    }), /"licence": CC BY 4\.0 is not a licence the site owner has allowed, which are CC BY 2\.0, CC BY-SA 4\.0\. A licence is allowed by version/],
    ['licence: one that asks for no credit and is not listed', changed(ONE, plate => {
        plate.licence = { name: 'CC0', version: '1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', author: 'Somebody' }
    }), /"licence": CC0 1\.0 is not a licence the site owner has allowed/],
    ['licence: NC', underLicence(licence => { licence.name = 'CC BY-NC' }),
        /"licence": CC BY-NC 2\.0 keeps commercial use back \(NC\) or allows no changed picture \(ND\)\. Such a licence stays out of the pack/],
    ['licence: ND', underLicence(licence => { licence.name = 'CC BY-ND' }), /"licence": CC BY-ND 2\.0 keeps commercial use back \(NC\) or allows no changed picture \(ND\)/],
    ['licence: NC and SA', underLicence(licence => { licence.name = 'CC BY-NC-SA'; licence.version = '4.0' }), /"licence": CC BY-NC-SA 4\.0 keeps commercial use back/],
    ['a page that states an NC licence, whatever the record says', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-NC-2.0') }),
        /"pageSays\.licence": the page states CC BY-NC 2\.0\. A licence that keeps commercial use back \(NC\) or allows no changed picture \(ND\) stays out of the pack; hold the plate back/],
    ['a page that states an ND licence beside its public-domain mark', changed(ONE, plate => { plate.pageSays.licence += ' | CC-BY-ND-4.0' }),
        /"pageSays\.licence": the page states CC BY-ND 4\.0\. A licence that keeps commercial use back/],
    ['a page that states an NC licence in words', changed(ONE, plate => { plate.pageSays.licence += ' | Creative Commons Attribution-NonCommercial-ShareAlike 3.0 Unported' }),
        /"pageSays\.licence": the page states CC BY-NC-SA 3\.0\. A licence that keeps commercial use back/],

    // A page whose licence statement is not clear, or contradicts itself, keeps its plate out.
    ['unclear: the page names a licence without a version', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY') }),
        /"pageSays\.licence": the page states CC BY and gives no version\. Which licence the plate is under is not clear, and such a plate stays out of the pack/],
    ['unclear: the words quoted name no licence', changed(LICENSED, plate => { plate.read.licence = [{ field: 'Licensing', words: 'This file is licensed under a Creative Commons license.' }] }),
        /"read\.licence": the words of the page that name CC BY 2\.0, with its version/],
    ['unclear: the words quoted name a licence without its version',
        changed(LICENSED, plate => { plate.read.licence = [{ field: 'Licensing', words: 'This file is licensed under the Creative Commons Attribution license.' }] }),
        /"read\.licence": the quoted words name CC BY, and the record says CC BY 2\.0\. Words that name another licence, or none with its version/],
    ['contradiction: the page states two licences', changed(LICENSED, plate => { plate.pageSays.licence += ' | CC-BY-SA-4.0' }),
        /"pageSays\.licence": the page states CC BY 2\.0, CC BY-SA 4\.0, and the record says CC BY 2\.0\. A page that states another licence, or more than one, does not say clearly/],
    ['contradiction: the page states another licence than the record', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-SA-4.0') }),
        /"pageSays\.licence": the page states CC BY-SA 4\.0, and the record says CC BY 2\.0\./],
    ['contradiction: the words quoted name a second licence', changed(LICENSED, plate => {
        plate.read.licence.push({ field: 'Permission', words: 'Licensed under the Creative Commons Attribution-Share Alike 4.0 International license.' })
    }), /"read\.licence": the quoted words name CC BY-SA 4\.0, and the record says CC BY 2\.0\./],
    ['a licence the page does not state', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0 | ', '') }),
        /"pageSays\.licence": the source's own statement of CC BY 2\.0/],

    // The picture and the card.
    ['a picture that is not the one of the record', changed(ONE, plate => { plate.picture.sha256 = plate.picture.sha256.replace(/^./, c => c === '0' ? '1' : '0') }),
        /"picture": the size and SHA-256 are not those of the picture file/],
    ['a record under another card\'s id', { [BEFORE_1870]: structuredClone(plates[ONE]) }, /"bird" and "scientific": card \d+ is .+ in the card data and .+ in the record; the ids have moved/],
    ['a record without a picture', { 1: { ...structuredClone(plates[ONE]), bird: 'Abbott\'s Booby', scientific: 'Papasula abbotti' } }, /the picture 1\.webp is not there/],
    ['one scan for two birds', { ...changed(ONE, () => {}), ...changed(LINKED, plate => { plate.scan.page = plates[ONE].scan.page }) },
        /one scan is used for more than one bird/],

    // The two files the plate was fetched as, and where each thing the site shows was read.
    ['nothing on the files the plate was fetched as', changed(ONE, plate => delete plate.fetched), /"fetched\.page": the address the scan's page was fetched from and the SHA-256 of what came back/],
    ['no hash of the rendition', changed(ONE, plate => delete plate.fetched.rendition.sha256), /"fetched\.rendition": the address the file the picture was cut from was fetched from and the SHA-256/],
    ['a rendition of thumb.wikimedia.org', changed(ONE, plate => { plate.fetched.rendition.address = 'https://thumb.wikimedia.org/a.jpg' }),
        /"fetched\.rendition\.address": a file of thumb\.wikimedia\.org is not taken/],
    ['a Commons plate whose fetched page is not the scan\'s page', changed(ONE, plate => { plate.fetched.page.address = plates[LINKED].fetched.page.address }),
        /"fetched\.page\.address": not the scan's page/],
    ['nothing on where the artist was read', changed(ONE, plate => delete plate.read.artist), /"read\.artist": the words of a fetched page that state it/],
    ['nothing on where the date was read', changed(ONE, plate => { plate.read.date = [] }), /"read\.date": the words of a fetched page that state it/],
    ['a quote without words', changed(ONE, plate => { plate.read.date = [{ field: 'Date' }] }), /"read\.date": the words of a fetched page that state it/],
    ['a work no page was quoted for', changed(WITH_WORK, plate => delete plate.read.work), /"read\.work": the words of a fetched page that state it/],
    ['words for a work the record does not show', changed(WITH_WORK, plate => delete plate.work), /"read\.work": words for something the record does not show/],
    ['artist: nothing on where the years of death were read', changed(ONE, plate => delete plate.read.died), /"read\.died": the words of a fetched page that state it/],
    ['artist: the words quoted do not give the year the ground rests on', changed(ONE, plate => { plate.evidence.died -= 1 }),
        /"read\.died": the words that give the year in "evidence\.died" for the person in "evidence\.last"/],
    ['artist: someone quoted died after the one the ground names', changed(LINKED, plate => { plate.read.died.find(person => person.who !== plate.evidence.last).died = 1924 }),
        /"evidence\.last" and "evidence\.died": not the person in "read\.died" who died last/],
    ['an institution no page was quoted for', changed(WITH_INSTITUTION, plate => delete plate.read.scanBy), /"read\.scanBy": the words of a fetched page that state it/],
    ['words for an institution the record does not name', changed(WITH_INSTITUTION, plate => delete plate.scan.by), /"read\.scanBy": words for something the record does not show/],
    ['an institution that is an empty text', changed(WITH_INSTITUTION, plate => { plate.scan.by = ' ' }), /"scan\.by": empty/],
    ['a citation without the institution that asks for it', changed(ONE, plate => { plate.scan.cite = 'Shelf 12' }), /"scan\.cite": the citation the institution in "scan\.by" asks for/],

    // A page that states a licence that asks for credit beside its public-domain mark, and a record
    // that does not have it: a plate is not shown without the credit its page asks for.
    ['a page that states CC-BY-2.0 beside the public-domain mark, and a record without the licence', changed(ONE, plate => { plate.pageSays.licence += ' | CC-BY-2.0' }),
        /"pageSays\.licence": the page states CC BY 2\.0, a licence that asks for credit, and the record has no "licence"\. Give it the licence's name, version, address and whom it asks to be named, or hold the plate back/],
    ['a page that states CC-BY-SA-4.0, and a record without the licence', changed(LINKED, plate => { plate.pageSays.licence = 'CC-BY-SA-4.0 | ' + plate.pageSays.licence }),
        /"pageSays\.licence": the page states CC BY-SA 4\.0, a licence that asks for credit, and the record has no "licence"/],
    ['a licensed plate whose record lost the licence', changed(LICENSED, plate => { delete plate.licence; delete plate.read.licence; delete plate.read.licenceAuthor }),
        /"pageSays\.licence": the page states CC BY 2\.0, a licence that asks for credit, and the record has no "licence"/],

    // What the first import refused, each as the hand review recorded it (scripts/plates/decisions.json,
    // "credit" and "drop"): the reason those plates stand on another ground, or are left out.
    ['card 58: Audubon died in 1851, but the page names the lithographer Bowen beside him, with no certain year of death',
        changed('58', onTheArtist('John James Audubon', 1851, 'one')), /"evidence\.names": the source names 'Audubon, John James; Bowen, John T\.' as the artist/],
    ['card 58: nor does the page link Bowen to a person with life dates',
        changed('58', onTheArtist('John James Audubon', 1851, 'linked')), /"pageSays\.people": the life dates of everyone in 'Audubon, John James; Bowen, John T\.'/],
    ['card 376: the page names the monograph\'s two authors beside Keulemans',
        changed('376', onTheArtist('John Gerrard Keulemans', 1912, 'one')), /"evidence\.names": the source names/],
    ['card 376: and no year of death was read for them', changed('376', onTheArtist('Charles Henry Tilson Marshall', undefined, 'review')), /"evidence\.last" and "evidence\.died"/],
    ['card 27: Fuertes died in 1927', changed('27', onTheArtist('Louis Agassiz Fuertes', 1927, 'one')), /"evidence\.died": Louis Agassiz Fuertes died in 1927, less than 100 years ago/],
    ['card 281, left out: a book the page dates between 1875 and 1888',
        changed('376', plate => { plate.date = '1875–1888'; plate.evidence.latest = 1888 }), /published in 1888, which is not more than 140 years ago/],
    ['card 281, left out: and whose page names no artist', changed('376', plate => {
        onTheArtist('John Gould', 1881, 'review')(plate)
        plate.pageSays.artist = ''
    }), /"pageSays\.artist": who the source names as the artist/],
    ['card 55, left out: tagged PD-Japan / PD-1996 and from an edition of 1905',
        changed('376', plate => { plate.date = '1905'; plate.evidence.latest = 1905; plate.pageSays.licence = 'PD-Japan | PD-1996' }),
        /published in 1905, which is not more than 140 years ago[^]*the source's statement that the author died more than 70 years ago/],
]

test('the import refuses a record that lacks what its ground or its licence needs, and names the field', needsPython, async () => {
    // The records that are changed below pass as they are.
    const unchanged = Object.fromEntries([...new Set(REFUSED.flatMap(([, records]) => Object.keys(records)))]
        .filter(id => id in plates).map(id => [id, plates[id]]))
    assert.deepEqual(Object.keys(unchanged).filter(id => id in held), [], 'a plate that is held back does not pass as it is')
    const control = await runImport(unchanged)
    assert.equal(control.code, 0, control.stderr)

    const runs = []
    for (let i = 0; i < REFUSED.length; i += 8)
        runs.push(...await Promise.all(REFUSED.slice(i, i + 8).map(([, records]) => runImport(records))))
    REFUSED.forEach(([what, , message], i) => {
        assert.notEqual(runs[i].code, 0, `${what}: the import took it`)
        assert.match(runs[i].stderr, message, what)
        assert.match(runs[i].stderr, /nothing written\.\n$/, what)
        assert.equal(runs[i].stdout, '', what)
    })
})

// Leaving a plate out and bringing it back is one line in decisions.json ("held") and one run of the
// import. Shown here on two plates of the pack, in a folder of the test's own: with nothing held
// both are written; with one held, its picture is taken out of the pack and its credit is gone,
// and the other is untouched; with the line taken out again, it is back as it was.
test('one line holds a plate back, the picture and the credit go, and taking the line out brings them back', needsPython, async () => {
    const folder = mkdtempSync(join(tmpdir(), 'plates-held-'))
    try {
        const [stays, moves] = [ONE, WITH_INSTITUTION]
        assert.notEqual(stays, moves)
        writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [stays]: plates[stays], [moves]: plates[moves] } }))
        const importWith = async (heldBack, mode = []) => {
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: heldBack }))
            return run([...mode, '--records', join(folder, 'records.json'), '--decisions', join(folder, 'decisions.json'),
                '--pictures', packDir, '--out', join(folder, 'out')])
        }
        const both = [`${stays}.webp`, `${moves}.webp`].sort()

        const first = await importWith({})
        assert.equal(first.code, 0, first.stderr)
        assert.deepEqual(Object.keys(writtenIn(folder).pictures).sort(), both)
        const before = writtenIn(folder)

        const line = { [moves]: { bird: plates[moves].bird, why: 'a reason, for this test' } }
        const out = await importWith(line)
        assert.equal(out.code, 0, out.stderr)
        assert.match(out.stderr, new RegExp(`^${moves} .*: held back, its picture is taken out of the pack$`, 'm'))
        assert.match(out.stderr, /^1 plates pass: .*; 1 held back$/m)
        assert.deepEqual(Object.keys(writtenIn(folder).pictures), [`${stays}.webp`])
        assert.deepEqual(writtenIn(folder).credits, { [stays]: before.credits[stays] })

        // A picture of a plate that is held back, put into the pack by hand, does not pass the check.
        writeFileSync(join(folder, 'out/cards/birds-plates', `${moves}.webp`), before.pictures[`${moves}.webp`])
        const check = await importWith(line, ['--check'])
        assert.notEqual(check.code, 0)
        assert.match(check.stderr, new RegExp(`^${moves}\\.webp: the picture of a plate that is held back is in the pack\\.`, 'm'))
        rmSync(join(folder, 'out/cards/birds-plates', `${moves}.webp`))

        // A line without a reason, or for a plate that has no record, is not taken.
        const noReason = await importWith({ [moves]: { bird: plates[moves].bird } })
        assert.match(noReason.stderr, /held back without a reason/)
        const noRecord = await importWith({ 1: { bird: 'Abbott\'s Booby', why: 'a reason, for this test' } })
        assert.match(noRecord.stderr, /^1: held back in decisions\.json, and there is no such record$/m)

        const back = await importWith({})
        assert.equal(back.code, 0, back.stderr)
        assert.deepEqual(Object.keys(writtenIn(folder).pictures).sort(), both)
        assert.deepEqual(writtenIn(folder).credits, before.credits)
        assert.ok(writtenIn(folder).pictures[`${moves}.webp`].equals(readFileSync(join(packDir, `${moves}.webp`))), 'not the picture as it was')
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// The plates that are held back today. Without its line, a plate whose file was changed after the
// scan lacks nothing but its picture, which is no longer in the tree: the record still pins it. A
// plate that is held for the licence its page states has no licence in its record, because its page
// does not say clearly whom to name, and is refused for that with or without its line.
test('without its line a plate that is held back lacks only its picture, or is refused for the licence its page states', needsPython, async () => {
    const withLicence = Object.keys(held).filter(id => held[id].licence)
    const withWords = Object.keys(held).filter(id => held[id].words && !held[id].licence)
    assert.ok(withWords.length > 0 && withLicence.length > 0)
    assert.equal(withWords.length + withLicence.length, Object.keys(held).length)
    for (const id of withLicence) assert.equal(everything[id].licence, undefined, `${id}: held for its licence, with a licence in its record`)
    const runs = await Promise.all([withWords[0], withLicence[0]].map(id => runImport({ [id]: everything[id] })))
    assert.match(runs[0].stderr, new RegExp(`^${withWords[0]} .*: the picture ${withWords[0]}\\.webp is not there\\n1 problem\\(s\\); nothing written\\.\\n$`))
    assert.match(runs[1].stderr, /"pageSays\.licence": the page states CC BY[\w.-]* [\d.]+, a licence that asks for credit, and the record has no "licence"/)
    // Held back, each passes: its record is whole.
    const all = await runImport(Object.fromEntries(Object.keys(held).map(id => [id, everything[id]])), { heldBack: held })
    assert.equal(all.code, 0, all.stderr)
    assert.match(all.stderr, new RegExp(`^0 plates pass: .*; ${Object.keys(held).length} held back$`, 'm'))
})

// The pack is not "Wikimedia Commons only": a plate from any source passes if its record is whole.
// This one is made up (e2e/made-up-plate.mjs): a plate from a book in a library, with the book's
// record and the leaf, the artist and her year of death, and the year read from the title page.
// Its picture is one flat colour, made here.
test('a plate from another source passes: a book in a library, and a picture made by the test', needsPython, async () => {
    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), picture)
        const madeUp = { ...structuredClone(MADE_UP_RECORD), picture: { bytes: picture.length, sha256: sha256(picture) } }
        assert.notEqual(madeUp.source.name, 'Wikimedia Commons')
        assert.notEqual(madeUp.scan.page, madeUp.source.page, 'a book\'s record and the leaf are two addresses')

        const run = await runImport({ [MADE_UP_ID]: madeUp }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [MADE_UP_ID]: MADE_UP_CREDIT })
        assert.deepEqual(Object.keys(run.written.pictures), [`${MADE_UP_ID}.webp`])
        assert.ok(run.written.pictures[`${MADE_UP_ID}.webp`].equals(picture), 'the picture was not copied as it is')

        // It is held to the same rule as every other plate.
        const lacking = structuredClone(madeUp)
        delete lacking.evidence.died
        const refused = await runImport({ [MADE_UP_ID]: lacking }, { pictures, mode: [] })
        assert.match(refused.stderr, /"evidence\.last" and "evidence\.died"/)
        assert.equal(refused.written, undefined)

        // And a picture that is not cut to the card is not taken.
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), flatPicture(300, 300))
        const small = flatPicture(300, 300)
        const uncut = await runImport({ [MADE_UP_ID]: { ...madeUp, picture: { bytes: small.length, sha256: sha256(small) } } }, { pictures })
        assert.match(uncut.stderr, /the picture is \(300, 300\), not a WebP with transparency of \(446, 684\): it is not cut to the card/)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A plate can rest on a licence alone: no public-domain ground, and a licence that asks for credit.
// No plate of the pack does today, so this one is made up as well (e2e/made-up-licensed-plate.mjs):
// a museum's photograph of a plate, under CC BY-SA 4.0. That licence also asks that a changed
// picture is offered under the same licence, which the credit carries as "sameLicence" so that
// the site says so. A plate under CC BY 2.0 has no such mark.
test('a plate that rests on a licence alone passes, and a ShareAlike licence is marked in its credit', needsPython, async () => {
    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${LICENSED_ID}.webp`), picture)
        const licensed = { ...structuredClone(LICENSED_RECORD), picture: { bytes: picture.length, sha256: sha256(picture) } }
        assert.equal(licensed.ground, undefined)
        assert.doesNotMatch(licensed.pageSays.licence, /PD|[Pp]ublic domain/, 'the made-up page says nothing about the public domain')

        const run = await runImport({ [LICENSED_ID]: licensed }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [LICENSED_ID]: LICENSED_CREDIT })
        assert.match(run.stderr, /^1 plates pass: 0 artist, 0 before-1870, 0 us-before-1929, 0 old-publication; 1 under a licence that asks for credit, 1 CC BY-SA 4\.0; /m)
        assert.equal(manifest[LICENSED].licence.sameLicence, undefined, 'CC BY 2.0 does not ask for the same licence')

        // It is held to the rule for licences: without whom to name, or under NC, it is refused.
        const nobody = structuredClone(licensed)
        delete nobody.licence.author
        const refused = await runImport({ [LICENSED_ID]: nobody }, { pictures, mode: [] })
        assert.match(refused.stderr, /"licence\.author": whom the licence asks to be named/)
        assert.equal(refused.written, undefined)
        const nonCommercial = structuredClone(licensed)
        nonCommercial.licence.name = 'CC BY-NC-SA'
        assert.match((await runImport({ [LICENSED_ID]: nonCommercial }, { pictures })).stderr, /"licence": CC BY-NC-SA 4\.0 keeps commercial use back/)
        // And with neither a ground nor a licence there is nothing it could rest on.
        const neither = structuredClone(licensed)
        delete neither.licence
        delete neither.read.licence
        delete neither.read.licenceAuthor
        neither.pageSays.licence = 'All rights reserved.'
        const bare = await runImport({ [LICENSED_ID]: neither }, { pictures })
        assert.match(bare.stderr, /"pageSays\.licence": the source's own statement that the plate is in the public domain/)
        assert.match(bare.stderr, /"ground": None is none of artist, before-1870, us-before-1929, old-publication/)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// The interface strings. A missing row in a workbook breaks nothing on screen -- the English shows --
// but no translator is ever offered the string, so the rows are held to the app here.
const listed = json('scripts/plates/strings.json')
const strings = Object.keys(listed.strings)
const languages = readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json'))
const other = Object.fromEntries(languages.map(language => [language, json(`src/assets/data/i18n/${language}`).other]))
const platesDir = join(root, 'src/app/plates')
const read = path => readFileSync(join(root, path), 'utf8')
// Where the pack's strings are shown: its own components, the plate on a card's page, and the
// "Bird display" select with the dialog that opens when a pack is chosen there.
const platesSources = [
    ...readdirSync(platesDir).filter(name => !name.endsWith('.spec.ts')).map(name => read(`src/app/plates/${name}`)),
    read('src/app/page-plate/page-plate.component.html'),
    read('src/app/page-plate/page-plate.component.ts'),
    read('src/app/search/asset-pack-dialog/asset-pack-dialog.component.html'),
    read('src/app/search/asset-pack-dialog/asset-pack-dialog.component.ts'),
]
const appSource = [
    ...platesSources,
    read('src/app/search/search.component.html'),
    read('src/app/search/search.component.ts'),
].join('\n').replace(/'\s*\+\s*'/g, '')   // a long string split over two lines in TypeScript

test('every plates string is used by the app, and every string the plates templates translate is listed', () => {
    assert.deepEqual(strings.filter(string => !appSource.includes(`'${string}'`)), [], 'listed but not used')
    // A template translates a string with the pipe, or, where the words have to follow a language
    // file that arrives after they are drawn, through the component's `words()`.
    const translated = platesSources.flatMap(source =>
        [...source.matchAll(/'([^'\n]+)'\s*\|\s*translate|\bwords\('([^'\n]+)'\)/g)].map(m => m[1] ?? m[2]))
    assert.ok(translated.length > 0)
    // The credit under the plate of a card's page is on screen when a card's own address is opened,
    // before the language file is there, so all its words go through `words()`. If those calls
    // were not read here, or the template went back to the pipe, this fails.
    const credit = read('src/app/page-plate/page-plate.component.html')
    const creditWords = [...credit.matchAll(/\bwords\('([^'\n]+)'\)/g)].map(m => m[1])
    for (const word of ['Scan', 'Source', 'Also on the plate', 'Plate credits'])
        assert.ok(creditWords.includes(word) && translated.includes(word), `the credit of a card's plate: "${word}" was not read`)
    assert.doesNotMatch(credit, /\|\s*translate\b/, 'the credit of a card\'s plate uses the pure pipe')
    assert.deepEqual(translated.filter(string => !strings.includes(string)), [], 'used but not listed')
})

test('every language file knows every plates string', () => {
    assert.ok(languages.length >= 11)
    for (const language of languages)
        assert.deepEqual(strings.filter(string => !(string in other[language])), [], language)
})

// The plates were first offered by a switch of their own in the filter panel. They are an option
// of the "Bird display" select now, and the switch's label and tooltip went with it. The credit
// was behind an info button under the card until a card got a page of its own, where the credit
// stands under the plate; the button's name and the sentence that pointed to it went with it.
test('the strings of the switch and of the info button the plates once had are in no language file', () => {
    const retired = [
        'Bird pictures: historical plates', 'Show a plate from an old bird book on every bird that has one', 'Plate credit',
        'These pictures are plates from old bird books, all in the public domain. Open a bird and use the info button under its picture to see the credit of its plate.',
    ]
    assert.deepEqual(retired.filter(string => strings.includes(string)), [], 'still listed in strings.json')
    for (const language of languages)
        assert.deepEqual(retired.filter(string => string in other[language]), [], language)
})

// `{plates}` and `{birds}` in a string are where the site puts a number, `{institution}` and
// `{source}` where it puts a name, `{licence}` and `{author}` where it puts a licence's name and
// whom the licence asks to be named. A translation that loses one, or misspells it, shows a sentence
// without its number and nothing else notices; the lines with names fall back to English.
const places = text => (text.match(/\{[^{}]*\}/g) ?? []).sort()

test('a translation keeps the places for the numbers and the names', () => {
    const withPlaces = strings.filter(string => places(string).length > 0)
    assert.deepEqual(withPlaces.map(places), [['{birds}', '{plates}'], ['{institution}', '{source}'], ['{author}', '{licence}']], 'the strings with places')
    for (const string of withPlaces) {
        for (const language of languages) {
            const translated = other[language][string]?.Translated
            if (translated) assert.deepEqual(places(translated), places(string), `${language}: ${translated}`)
        }
        for (const [language, texts] of Object.entries(listed.translations)) {
            if (language !== 'about' && texts[string]) assert.deepEqual(places(texts[string]), places(string), `strings.json, ${language}`)
        }
    }
})

// Some strings came with translations (strings.json, `translations`), which add-strings.py writes
// into the workbooks' empty cells. A translator may word one better in the workbook afterwards, so
// this asks only that each is translated in the language file, not that it still reads the same.
test('the translations that came with the strings are in the language files', () => {
    const translations = Object.entries(listed.translations).filter(([language]) => language !== 'about')
    assert.ok(translations.length > 0, 'strings.json brings no translation')
    for (const [language, texts] of translations) {
        assert.ok(languages.includes(`${language}.json`), `no language file for ${language}`)
        assert.deepEqual(Object.keys(texts).filter(string => !strings.includes(string)), [], `${language}: translates a string that is not listed`)
        for (const string of Object.keys(texts)) {
            const translated = other[`${language}.json`][string]?.Translated
            assert.ok(typeof translated === 'string' && translated.trim(), `${language}: "${string}" is not translated in the language file`)
            assert.notEqual(translated.trim(), string, `${language}: "${string}" is its own translation`)
        }
    }
})

// The list of all credits says where the scans are from, when the listed files were fetched and
// why a plate is held back. Each of those is a sentence about the pack, so the pack is held to it
// here: a plate from another source, a file fetched on another day or a new reason for holding a
// plate back fails until the sentence says so.
test('what the list of all credits says about the pack is true of it', () => {
    const says = words => assert.ok(strings.some(string => string.includes(words)), `no string says "${words}"`)

    says('The scans are files of Wikimedia Commons.')
    assert.deepEqual(Object.keys(plates).filter(id => plates[id].source.name !== 'Wikimedia Commons'
        || !plates[id].fetched.page.address.startsWith('https://commons.wikimedia.org/wiki/File:')), [])

    says('The repository of this site lists every file with its address and its checksum, as it was fetched on 4 December 2026')
    assert.deepEqual(table.filter(row => !row.log_time_utc.startsWith('2026-12-04T')).map(row => row.address), [])
    assert.equal(new Set(table.map(row => row.address)).size, table.length, 'an address is in the table twice')

    says('where the file was changed after the scan was made, where the file carries a copyright notice, '
        + 'where its page states a licence that this site cannot credit yet, '
        + 'or where its page says that the plate shows another bird.')
    const reasons = [
        /^The file is not the scan as it was made\./,
        /^The file's embedded data names .* copyright/,
        /^The page states a licence that the pack cannot credit yet\./,
        /^The plate shows another bird than the card's\./,
    ]
    assert.deepEqual(Object.keys(held).filter(id => !reasons.some(reason => reason.test(held[id].why))), [])
    for (const reason of reasons)
        assert.ok(Object.values(held).some(entry => reason.test(entry.why)), `no plate is held back for ${reason}`)

    // "All in the public domain", in the pack's note and at the head of the list: every plate of the
    // pack has a public-domain ground, the ones whose scan is under a licence too. A plate that
    // rests on a licence alone passes the import, and the day one is added these two sentences are
    // no longer true of the pack: reword them (scripts/plates/strings.json) with that plate.
    says('These pictures are plates from old bird books, all in the public domain.')
    says('The bird pictures are plates from old bird books, all in the public domain.')
    assert.deepEqual(Object.keys(plates).filter(id => !GROUNDS.includes(plates[id].ground)), [], 'plates without a public-domain ground')

    // What a licence asks for, and what was done to the picture. Every licensed credit has the three
    // things the sentence names (the test of the credits above holds them), and every picture is
    // the survey's cut of the scan and nothing else (the first import's hash above holds that).
    says('the credit names the licence, with a link to its text, and whom the licence asks to be named.')
    says('it was cut to the card from the scan, and nothing in it was redrawn, recoloured, flipped or retouched.')
    assert.ok(Object.values(manifest).some(credit => credit.licence), 'the list speaks of a licence, and no plate has one')
})

// The READMEs and the project notes say how many plates the pack holds and how many are held
// back, and for which reason. Those numbers are typed there, so they are held to the records
// here: a plate added, held back or brought back fails until the texts say so.
test('the numbers the READMEs and the project notes give for the pack are the records\' numbers', () => {
    const hummingbirds = Object.keys(plates).filter(id => Number(id) >= 2000).length
    const total = Object.keys(plates).length
    const why = pattern => Object.values(held).filter(entry => pattern.test(entry.why)).length
    const readme = read('scripts/plates/README.md').replace(/\s+/g, ' ')
    const licensed = Object.values(manifest).filter(credit => credit.licence)
    const under = title => licensed.filter(credit => titleOf(credit.licence) === title).length
    const said = readme.match(/The pack holds (\d+) plates: (\d+) birds and (\d+) hummingbirds\. The scans of (\d+) of them are under a licence that asks for credit, (\d+) under CC BY 2\.0 and (\d+) under CC BY-SA 4\.0, and their credits name it\. (\d+) more have a record and are held back: (\d+) whose file was changed after the scan was made, (\d+) whose file carries a copyright notice, (\d+) whose page states a licence without saying clearly whom it asks to be named, and (\d+) whose page says that the plate shows another bird\. (\d+) credits name who the scan comes from\./)
    assert.ok(said, 'scripts/plates/README.md no longer has the paragraph with the pack\'s numbers')
    assert.deepEqual(said.slice(1).map(Number), [
        total, total - hummingbirds, hummingbirds, licensed.length, under('CC BY 2.0'), under('CC BY-SA 4.0'), Object.keys(held).length,
        why(/^The file is not the scan as it was made\./), why(/^The file's embedded data names .* copyright/),
        why(/^The page states a licence that the pack cannot credit yet\./), why(/^The plate shows another bird than the card's\./),
        Object.values(manifest).filter(credit => credit.scan).length,
    ], 'scripts/plates/README.md')
    assert.equal(licensed.length, under('CC BY 2.0') + under('CC BY-SA 4.0'), 'a licence the paragraph does not count')

    const front = read('README.md').match(/The (\d+) plates are in the public domain; the scans of (\d+) of them are also under a Creative Commons licence.* A further (\d+) plates have a record and are held back,/)
    assert.ok(front, 'README.md no longer has the sentences with the pack\'s numbers')
    assert.deepEqual(front.slice(1).map(Number), [total, licensed.length, Object.keys(held).length], 'README.md')

    const megabytes = (ids.reduce((sum, id) => sum + plates[id].picture.bytes, 0) / 1e6).toFixed(1)
    const notes = read('CLAUDE.md').replace(/\s+/g, ' ')
    const noted = notes.match(/(\d+) public-domain plates from old bird books \((\d+) birds, (\d+) hummingbirds\) in `assets\/cards\/birds-plates\/<id>\.webp`, ([\d.]+) MB/)
    assert.ok(noted, 'CLAUDE.md no longer has the sentence with the pack\'s numbers')
    assert.deepEqual(noted.slice(1), [total, total - hummingbirds, hummingbirds].map(String).concat(megabytes), 'CLAUDE.md')
    const more = notes.match(/The scans of (\d+) of them are under a licence that asks for credit, which their credits name .*? Another (\d+) plates have a record and are held back/)
    assert.ok(more, 'CLAUDE.md no longer has the sentences with the numbers of licensed and of held plates')
    assert.deepEqual(more.slice(1).map(Number), [licensed.length, Object.keys(held).length], 'CLAUDE.md')
})

// The offline cache. Listing the plates in the service worker's asset group would put a hash line
// for each of them into ngsw.json, which every visitor downloads whether or not they ever switch
// the plates on. They are in a data group instead: cached when seen, fetched fresh when online.
test('the service worker caches plates as they are seen, and does not list them for everyone', () => {
    const config = json('ngsw-config.json')
    const assets = config.assetGroups.find(group => group.name === 'assets').resources.files
    assert.ok(assets.includes('!/assets/cards/birds-plates/**'), 'the asset group still lists the plates')
    const group = config.dataGroups.find(data => data.urls.includes('/assets/cards/birds-plates/**'))
    assert.equal(group?.cacheConfig.strategy, 'freshness')
    assert.ok(group.cacheConfig.maxSize >= ids.length, 'the data group holds fewer entries than there are plates')
})

// The link previews (preview/<id>.jpg) show the printed card. They are drawn by the app itself in a
// browser with no cookies, which would follow whatever bird pictures the site shows by default, so
// the renderer says which it wants. The default is the silhouettes today and this passes either
// way in the build; it is here so that changing the default cannot quietly redraw 808 pictures.
test('the link previews ask for the silhouettes by name', async () => {
    const { PREVIEW_ASSET_PACK } = await import('../tools/card-pages/card-previews.mjs')
    const packs = readFileSync(join(root, 'src/app/store/asset-packs.ts'), 'utf8')
    assert.equal(PREVIEW_ASSET_PACK, /export const SILHOUETTES = '([^']+)'/.exec(packs)?.[1])
    const renderer = readFileSync(join(root, 'tools/card-pages/card-previews.mjs'), 'utf8')
    assert.match(renderer, /addCookies\(\[\{ name: 'assetPack', value: PREVIEW_ASSET_PACK\b/)
})
