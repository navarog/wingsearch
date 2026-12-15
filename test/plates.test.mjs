// The historical-plates art pack: every picture has a record, and every record a picture or a reason.
// The plates come from two sources: files on Wikimedia Commons, and leaves of books at the Internet Archive.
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
// and brought back, on two made-up plates from a book at the Internet Archive and on a made-up plate that
// rests on a licence alone.
//
// The fetched files themselves are not in the repository. scripts/plates/check-fetched.py holds the table
// and every quoted word to them; with PLATES_FETCHED=<folder> set to where they are kept, this test runs it,
// and scripts/plates/cut-plate.py, which cuts every picture again from the fetched file it was cut from.
//
// A Node test because it lists a directory, hashes files and runs those scripts. Run it with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
    MADE_UP_1955_CREDIT, MADE_UP_1955_RECORD, MADE_UP_CREDIT, MADE_UP_FACTS_CREDIT, MADE_UP_FACTS_RECORD, MADE_UP_ID, MADE_UP_RECORD, flatPicture,
} from '../e2e/made-up-plate.mjs'
import {
    ATTRIBUTION_CREDIT, ATTRIBUTION_RECORD, BY_ACCOUNT_CREDIT, BY_ACCOUNT_RECORD, EDITED_CREDIT, LICENSED_CREDIT, LICENSED_ID, LICENSED_RECORD,
    OWN_WORK_CREDIT, OWN_WORK_RECORD, SPEAKS_AS_HOLDER_CREDIT, SPEAKS_AS_HOLDER_RECORD, WAIVED_CREDIT, WAIVED_RECORD, editedRecord,
} from '../e2e/made-up-licensed-plate.mjs'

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

// And one folder, `large`: the larger pictures a card's page draws on a screen with more device
// pixels, which test/plates-large.test.mjs holds to their records.
// And one text, `share-alike.txt`: the list of the picture files that are offered under a ShareAlike
// licence, which the import writes (further down).
const SHARE_ALIKE_LIST = 'share-alike.txt'
test('the pack directory holds nothing but <id>.webp', () => {
    assert.deepEqual(onDisk.filter(name => !/^[1-9]\d*\.webp$/.test(name) && name !== 'large' && name !== SHARE_ALIKE_LIST), [])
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

// A plate that was edited after the cut (scripts/plates/style) has an "edit" in its record: "picture" is
// still what the cutter makes from the scan, and the pack's file is "edit.picture", the edited picture.
// test/plate-style.test.mjs holds the edit itself.
const fileOf = plate => plate.edit?.picture ?? plate.picture

test('every picture is the file its record describes, cut to the card', () => {
    for (const id of ids) {
        const data = readFileSync(join(packDir, `${id}.webp`))
        assert.deepEqual({ bytes: data.length, sha256: sha256(data) }, fileOf(plates[id]),
            `${id}: not the picture of the record${plates[id].edit ? ' ("edit.picture": the plate was edited after the cut)' : ''}`)
        // A WebP with alpha has the extended header, whose canvas size is two 24-bit numbers less one.
        assert.equal(data.toString('latin1', 0, 4) + data.toString('latin1', 8, 16), 'RIFFWEBPVP8X', `${id}: not a WebP with alpha`)
        assert.deepEqual([1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)], [446, 684], `${id}: canvas`)
    }
})

// What the site shows of a record. The import writes it; a credit changed by hand, or a record
// changed without running the import, fails here (and so does the import's own --check, below).
// "scan" is the institution that made the scan, or the citation it asks for.
// "licence" is the licence that asks for credit, where the page of the scan or of the picture
// states one: its name and version, the address of its text, whom it asks to be named, whose work
// it is of where that is a person's own picture, the title and the copyright notice where the page
// gives them, and "offered" for a ShareAlike licence: the licence this site's picture goes out under.
const scanOf = plate => plate.scan.cite ?? plate.scan.by
const COMMONS = 'Wikimedia Commons'
const ARCHIVE = 'Internet Archive'
// Beside a ground that rests on a year, a painter who is known to have died less than 100 years ago.
const painterOf = plate => plate.ground === 'artist' ? undefined : plate.evidence?.painter
// On the artist ground the credit has a line, "The artist died more than 100 years ago (name, year)". Where a
// record says who drew the plate, the line counts those who drew it: the names of the credit's first line. A
// record can have a year of death for someone else as well (the author of the plate's book, where the scan's
// page names him as its author), and he is counted only where the record names no one who drew the plate:
// where the credit ends "and others". The line names the one who died last of those it counts.
const ARTIST_DIED_BY = 1925
// The ground of the two years (died-by-1955): who painted the plate died by the first, and it was published before the second.
const PAINTER_DIED_BY = 1955
const PUBLISHED_BEFORE = 1929
const drewThePlate = artist => {
    const names = (artist ?? '').split(/, | and /).map(name => name.trim())
    return !artist?.trim() || artist === 'artist not named' || names.at(-1) === 'others' ? undefined : names
}
/** Whom the line names, of `people` (each a name and a year of death), as the import reckons it. */
const lineNames = (artist, people) => {
    const names = drewThePlate(artist)
    const counted = people.filter(([who]) => !names || names.includes(who))
    return counted.reduce((last, person) => person[1] > last[1] ? person : last, counted[0])
}
// The licences the site owner allowed, by version, with the address of each one's text. NC and ND
// are not among them and never will be; another version is listed once its text has been read.
// "states" is how a page's words name each. What stands after the version is part of the licence:
// a port (cc-by-2.0-de, "Attribution 2.0 Germany") is the licence as one country's law has it,
// which is another text, and "Generic", "Unported" and "International" name the text that is none.
// A port's code can also stand after a space in small letters, which is how Wikimedia Commons writes
// a port's short name ("CC BY-SA 3.0 de"), or in brackets ("CC BY 2.0 (DE)"); two small letters are
// a code where the statement ends with them or "license", "licence" or "deed" follows.
const NO_PORT = String.raw`(?![\w,-])(?!\s+(?!Generic\b|Unported\b|International\b)[A-Z])`
    + String.raw`(?!\s*\((?!(?:Generic|Unported|International)\))[A-Za-z][\w-]*\))`
    + String.raw`(?!\s+[a-z]{2}(?![\w-])\s*(?:$|[|,;.)\]"]|licen[cs]e\b|deed\b))`
// A ShareAlike licence asks that a changed picture goes out under ShareAlike too, and every picture
// of the pack is cut to the card. "offered" is the licence this site's picture goes out under: the
// newest version, because the text of each older listed version lets a changed work go out under a
// later one (section 4(b) of 2.0, 2.5 and 3.0; the folder's README quotes each).
const LISTED = [['CC BY', '2.0'], ['CC BY', '2.5'], ['CC BY', '3.0'], ['CC BY', '4.0'],
    ['CC BY-SA', '2.0'], ['CC BY-SA', '2.5'], ['CC BY-SA', '3.0'], ['CC BY-SA', '4.0']]
const NEWEST_SHARE_ALIKE = { name: 'CC BY-SA', version: '4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' }
const LICENCES = Object.fromEntries(LISTED.map(([name, version]) => {
    const shareAlike = name === 'CC BY-SA', number = version.replace('.', String.raw`\.`)
    const named = shareAlike ? String.raw`(?:[Aa]ttribution-[Ss]hare ?[Aa]like ${number}|[Cc][Cc]-[Bb][Yy]-[Ss][Aa]-${number})`
        : String.raw`(?:[Aa]ttribution ${number}|[Cc][Cc]-[Bb][Yy]-${number})`
    return [`${name} ${version}`, {
        name,
        version,
        url: `https://creativecommons.org/licenses/${shareAlike ? 'by-sa' : 'by'}/${version}/`,
        states: new RegExp(named + NO_PORT),
        ...(shareAlike ? { offered: NEWEST_SHARE_ALIKE } : {}),
    }]
}))
// What the credit of an edited plate says was done, from the edit's operations, in the tool's fixed words
// and order. A background that is taken away with a ground patch kept has that patch's rim softened.
const EDITED_WORDS = [['recut', 'recut'], ['frame removed', 'remove-frame'], ['background removed', 'remove-background'], ['edges softened', 'fade']]
const editedWords = ops => {
    const done = new Set(ops.flatMap(op => op.op === 'remove-background' && op.ground ? [op.op, 'fade'] : [op.op]))
    return EDITED_WORDS.filter(([, op]) => done.has(op)).map(([words]) => words)
}
const titleOf = licence => `${licence.name} ${licence.version}`
const licenceOf = plate => ({
    name: plate.licence.name,
    version: plate.licence.version,
    url: plate.licence.url,
    author: plate.licence.author,
    ...(plate.licence.of === 'picture' ? { of: 'picture' } : {}),
    ...(plate.licence.title === undefined ? {} : { title: plate.licence.title }),
    ...(plate.licence.notice === undefined ? {} : { notice: plate.licence.notice }),
    ...(LICENCES[titleOf(plate.licence)]?.offered ? { offered: LICENCES[titleOf(plate.licence)].offered } : {}),
})
// The two grounds that rest on a year of death: the line about the ground then names who died last of those who
// drew the plate, with the year.
const DIED_BY_A_YEAR = ['artist', 'died-by-1955']
// The words a sheet letters for the female, as the import compares them (FEMALE_PRINTED there), and whether the words
// a record quotes for what its plate shows have one that is lettered on the sheet. Where they have, the name the plate
// prints carries it; where they have not, the credit says in a sentence of its own that the plate shows the female.
const FEMALE_LETTERED = /\bfemale\b|\bfem\b|\bfemina\b|\bfoemina\b|\bfemelle\b|\bweibchen\b|\bwijfje\b|\bhen\b|♀/
const letteredFemale = plate => (plate.read?.shows ?? []).some(entry => entry.on === 'plate' && FEMALE_LETTERED.test(entry.words.toLowerCase()))
// What a record says is not known of its plate, or is so of it and has to be said (answered on 12 December 2026):
// its notes, each with its kind and what the kind rests on. The credit has each, with the one thing of the note that
// the site's sentence gives: the other bird in the page's words, the part of the bird beyond the scan's edge, what the
// page says the named person is. The kinds are the import's (NOTE_KINDS there), and a test below holds the two lists
// to each other.
// The kinds that say how a name is tied where the plate letters another name than the card's, or none (answered on
// 12 December 2026): what the tie rests on is in the kind's name, and each gives the credit the name.
const NAME_TIES = ['name-tie-list', 'name-tie-page', 'name-tie-category', 'name-tie-book', 'name-tie-unlettered']
// Three more kinds (answered on 13 December 2026): a sheet that letters a male and a female where nothing says which of
// the two the picture shows; a line of the print, where such a print names its maker, of which no piece could be read; and
// a name tied in two steps, through the older name the file's own page gives, which the page of Wikispecies for the card's
// bird lists. The last gives the credit the older name and, where the note has one, the other bird that name was used for.
// The kinds of 14 December 2026, each after the kinds before it. Who made the picture, where the print says nothing: a
// picture on which no signature and no maker's line was found, so that the credit names the one its page names (it gives
// the credit what the page says that one is, where the page says so), and a picture of a painting that was taken from a
// later publication. A year that is not shown to be the plate's own: the date in the credit is that of the volume, of
// the edition or of the whole work the plate is from (it gives the credit which of the three, and that the plate's
// ground rests on that date, where it does), and a page that gives two years (it gives the credit the other one). A name
// that one other page ties, for a file whose own page does not give the card's scientific name: the name the page
// gives a plate that letters none (it gives the credit that name and what ties it, Wikispecies or categories), and a
// name written by hand that the page of another file ties (it gives the credit that name and the names the file's own
// page gives). And a maker whom the print letters and the credit does not name (it gives the credit the line as it was
// read and what its word says that one did). And the card of a race whose print letters the species alone (answered on 13
// December 2026: the credit is given the name of the species, which is the first two words of the card's scientific name).
// And an older name on a print from a book that only the page of another file ties (answered on 14 December 2026: the
// credit is given the name the print letters, the name its own book gives the bird and, where that page spells the
// book's name with a last "i" against "ii", the page's spelling).
// And a title that was read only in pieces, on a file whose own page names no bird (answered on 14 December 2026: the
// credit is given the pieces that both readings give letter for letter, as one text, and what the page of the one other
// file, which gives the name in full, gives as its source).
// And a maker whom the page of another file names (answered on 14 December 2026: the credit is given what that page
// gives as its source; the note holds what two readers made of the print's line, of which neither read a letter).
const NOTE_KINDS = ['another-bird', 'scan-cuts-figure', 'sex-from-plumage', 'sex-not-told', 'maker-unsure', 'maker-line-unread', 'year-not-known', ...NAME_TIES, 'name-tie-older',
    'maker-not-lettered', 'picture-of-a-painting', 'year-of-the-work', 'two-years-on-page', 'name-tie-page-name', 'name-tie-other-file',
    'maker-lettered-not-named', 'race-not-told', 'name-tie-book-other-file', 'age-from-plumage', 'name-word-unsure', 'name-tie-other-book', 'name-tie-pieces', 'maker-from-other-file', 'name-tie-book-list', 'maker-years-by-name', 'drawer-not-lettered', 'name-tie-inferred', 'initials-not-read', 'name-tie-other-file-category']
const NOTE_GIVES = { 'another-bird': 'bird', 'scan-cuts-figure': 'part', 'maker-unsure': 'role', 'maker-line-unread': 'role',
    ...Object.fromEntries(NAME_TIES.map(kind => [kind, 'name'])), 'name-tie-older': 'older', 'maker-not-lettered': 'role',
    'year-of-the-work': 'of', 'two-years-on-page': 'other', 'name-tie-page-name': 'name', 'name-tie-other-file': 'name',
    'maker-lettered-not-named': 'line', 'race-not-told': 'name', 'name-tie-book-other-file': 'name', 'name-word-unsure': 'word',
    'name-tie-other-book': 'name',
    'name-tie-pieces': 'pieces',
    'maker-from-other-file': 'source',
    'name-tie-book-list': 'name',
    'maker-years-by-name': 'name',
    'drawer-not-lettered': 'did',
    'name-tie-inferred': 'name',
    'initials-not-read': 'where',
    'name-tie-other-file-category': 'name' }
// The kinds of a name that one other page ties, each with what the pages it quotes besides the file's own are, as
// their rows of the fetch table say: the page Wikispecies has for the card's scientific name or pages of categories of
// Wikimedia Commons, and the page of another file. A title that was read only in pieces, on a file whose own page
// names no bird, is tied by the page of another file too.
const TIES_BY_ANOTHER_PAGE = { 'name-tie-page-name': ['species', 'category'], 'name-tie-other-file': ['file'], 'name-tie-pieces': ['file'] }
const tiedByAnotherPage = plate => notesOf(plate).find(note => note.kind in TIES_BY_ANOTHER_PAGE)
const notesOf = plate => Array.isArray(plate.notes) ? plate.notes : []
// The card of a race whose print letters an older name of its species (answered on 14 December 2026): the record's
// note for the card of a race, in its second form, gives that name ("older") and quotes the page Wikispecies has for
// the SPECIES, which lists it. No fetched page gives the race. So for a record that carries that note the tests that
// ask for the card's scientific name read the species' two-word name, and the tests that ask for the page of the
// card's bird read the species' page; for every other record they ask what they always asked.
const raceByAnOlderName = plate => notesOf(plate).find(note => note.kind === 'race-not-told' && note.older !== undefined)
const nameAsked = plate => raceByAnOlderName(plate) ? plate.scientific.split(' ').slice(0, 2).join(' ') : plate.scientific
const speciesPageAsked = plate => `https://species.wikimedia.org/wiki/${nameAsked(plate).replaceAll(' ', '_')}`
// The note of a record that says how its plate's name is tied to the card's bird, where it has one.
const tieOf = plate => notesOf(plate).find(note => NAME_TIES.includes(note.kind))
const noteOf = (plate, kind) => notesOf(plate).find(note => note.kind === kind)
// What a credit has of a note, read from the record: its kind; the one thing its sentence gives, where the note has it (a
// maker whom the print does not letter may be without a role); the other bird of a name tied in two steps; and, for a date
// that is the volume's, the edition's or the whole work's, that the plate's ground rests on it, where the record stands on
// a ground that rests on the year (every ground but the artist's and the maker's waiver).
const GROUNDS_WITHOUT_THE_YEAR = ['artist', 'cc0']
const noteCredit = (note, plate) => ({ kind: note.kind,
    ...(NOTE_GIVES[note.kind] && note[NOTE_GIVES[note.kind]] !== undefined ? { [NOTE_GIVES[note.kind]]: note[NOTE_GIVES[note.kind]] } : {}),
    ...(note.kind === 'name-tie-older' && note.another ? { another: note.another } : {}),
    // the list's spelling of the lettered name, where the list has it with a last "i" against "ii"
    ...(note.kind === 'name-tie-list' && note.listed ? { listed: note.listed } : {}),
    // whose line of the print could not be read, beside a line that was read (the form of 14 December 2026 of the kind
    // for a maker's line of which nothing could be read)
    ...(note.kind === 'maker-line-unread' && note.craft !== undefined ? { craft: note.craft } : {}),
    // that the plate letters a year of its own which two readings do not give alike (the kind's form of 14 December 2026)
    ...(note.kind === 'year-of-the-work' && note.readings !== undefined ? { lettered: true } : {}),
    ...(note.kind === 'year-of-the-work' && plate?.ground !== undefined && !GROUNDS_WITHOUT_THE_YEAR.includes(plate.ground) ? { rests: true } : {}),
    // what ties the name the file's own page gives: Wikispecies, where the note quotes it, or categories of Wikimedia Commons
    ...(note.kind === 'name-tie-page-name' ? { by: (note.quotes ?? []).some(quote => /^https:\/\/species\.wikimedia\.org\//.test(quote.in ?? '')) ? 'wikispecies' : 'categories' } : {}),
    ...(note.kind === 'name-tie-other-file' ? { gives: note.gives } : {}),
    // the print's line on a maker whom the credit does not name, as the first reading has it, and what its word says that one did
    ...(note.kind === 'maker-lettered-not-named' ? { line: note.readings[0], did: note.did } : {}),
    // the name of the species on the card of a race: the first two words of the card's scientific name, which the note does not hold
    ...(note.kind === 'race-not-told' ? { name: plate.scientific.split(' ').slice(0, 2).join(' ') } : {}),
    // the older name of the species that the print letters (the kind's form of 14 December 2026)
    ...(note.kind === 'race-not-told' && note.older !== undefined ? { older: note.older } : {}),
    // the name the plate's own book gives the bird, and the other page's spelling of it where the two differ by a last "i"
    // (a leaf that letters no name of a bird gives its number in the place of a lettered name)
    ...(note.kind === 'name-tie-book-other-file' ? { ...(note.number !== undefined ? { number: note.number } : {}), book: note.book, ...(note.older ? { older: note.older } : {}) } : {}),
    // the age that the plumage shows, where neither the print nor its page says it
    ...(note.kind === 'age-from-plumage' ? { age: note.age } : {}),
    // the name of the second book whose species word is the card's, beside the lettered name that this book ties
    ...(note.kind === 'name-tie-other-book' ? { older: note.older } : {}),
    // the pieces of a title that both readings give letter for letter, as one text, and the source the other file's page gives
    ...(note.kind === 'name-tie-pieces' ? { pieces: note.pieces.join(' … '), source: note.quotes.find(quote => quote.field === 'Source').words } : {}),
    // the source that the page of the other file gives, where that page names the credit's maker
    ...(note.kind === 'maker-from-other-file' ? { source: note.quotes.find(quote => quote.in !== undefined && quote.field === 'Source').words } : {}),
    // the earlier name that the plate's own book gives the bird, beside the lettered name
    ...(note.kind === 'name-tie-book-list' ? { earlier: note.earlier } : {}),
    // what the line's word says the lettered one did, beside the lettered name
    ...(note.kind === 'maker-years-by-name' ? { did: note.did } : {}),
    // that the print was coloured, where words quoted with the note say so
    ...(note.kind === 'drawer-not-lettered' && (note.quotes ?? []).some(quote => /\bcolou?red\b|\bcolou?ring\b|\bcolori[ée]e?s?\b|\bkoloriert\b/i.test(quote.words)) ? { coloured: true } : {}),
    // the other bird that the same structured data names under the lettered name, where the note has one
    ...(note.kind === 'name-tie-inferred' && note.another ? { another: note.another } : {}) })
// A name tied in two steps stands on a record whose line under "species" says that the tie rests on Wikispecies (answered on
// 13 December 2026). The import reads no such line, so the test of the notes' form holds the pack's records to it.
const olderTieProblems = (records, species) => Object.entries(records)
    .filter(([id, plate]) => noteOf(plate, 'name-tie-older') && !/rests on Wikispecies/.test(species[id]?.why ?? ''))
    .map(([id, plate]) => `${id} ${plate.bird}: the note "name-tie-older" is for a record whose line under "species" says that the tie rests on Wikispecies`)
const creditOf = plate => ({
    artist: plate.artist,
    ...(plate.work === undefined ? {} : { work: plate.work }),
    year: plate.date,
    source: plate.source.name,
    ...(scanOf(plate) === undefined ? {} : { scan: scanOf(plate) }),
    page: plate.scan.page,
    ...(plate.ground === undefined ? {} : { ground: plate.ground }),
    ...(DIED_BY_A_YEAR.includes(plate.ground) ? { last: plate.evidence.last, died: plate.evidence.died } : {}),
    ...(painterOf(plate) ? { last: painterOf(plate).who, died: painterOf(plate).died } : {}),
    ...(plate.pageSays.rights === undefined ? {} : { rights: plate.pageSays.rights }),
    ...(plate.pageSays.copyrightNotice === undefined ? {} : { noticeYear: plate.pageSays.copyrightNotice.year }),
    ...(plate.nameOfAnother === undefined ? {} : { nameOfAnother: plate.nameOfAnother }),
    ...(plate.printedName === undefined ? {} : { printedName: plate.printedName }),
    // Where the female was told by her plumage, the note's sentence says that the plate shows her and how that was read.
    ...(plate.shows === undefined || letteredFemale(plate) || noteOf(plate, 'sex-from-plumage') ? {} : { shows: plate.shows }),
    ...(notesOf(plate).length === 0 ? {} : { notes: notesOf(plate).map(note => noteCredit(note, plate)) }),
    ...(plate.licence === undefined ? {} : { licence: licenceOf(plate) }),
    ...(plate.also === undefined ? {} : { also: plate.also }),
    ...(plate.scene === undefined ? {} : { scene: plate.scene }),
    ...(plate.edit === undefined ? {} : { edited: editedWords(plate.edit.ops) }),
    // Whether the plate has a larger picture for a card's page, and whether an upscaler enlarged it.
    ...(plate.large === undefined ? {} : { large: plate.large.upscaled ? 'upscaled' : 'scan' }),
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
        // A year of death goes with the artist ground; beside another ground it is the fact the credit
        // adds, that the painter is known to have died less than 100 years ago.
        if (plate.ground === 'artist') assert.ok(plate.last?.trim() && plate.died <= 1925, `${id}: the artist ground without its year of death`)
        assert.equal(plate.last !== undefined, plate.died !== undefined, `${id}: a name without a year, or a year without a name`)
        if (plate.ground !== 'artist' && plate.last !== undefined) assert.ok(plate.died > 1925, `${id}: ${plate.last} died in ${plate.died}: the artist ground`)
        // What the record of a book says of rights where it gives no statement of them: nothing, or a
        // copyright notice of long ago, and then the credit has the year to print.
        assert.ok(plate.rights === undefined || ['none', 'notice'].includes(plate.rights), `${id}: rights ${plate.rights}`)
        assert.equal(plate.rights === 'notice', plate.noticeYear !== undefined, `${id}: a notice without its year, or a year without a notice`)
        if (plate.noticeYear !== undefined) assert.ok(Number.isInteger(plate.noticeYear) && plate.noticeYear < 1929, `${id}: a notice of ${plate.noticeYear}`)
    }
})

// The pack is of two sources, and a credit names one of them.
test('every plate is a file on Wikimedia Commons or a leaf of a book at the Internet Archive', () => {
    const sources = Object.values(everything).map(plate => plate.source.name)
    assert.deepEqual([...new Set(sources)].sort(), [ARCHIVE, COMMONS])
    for (const [id, plate] of Object.entries(everything)) {
        if (plate.source.name !== ARCHIVE) continue
        const item = /^https:\/\/archive\.org\/details\/([\w.-]+)$/.exec(plate.source.page)?.[1]
        assert.ok(item, `${id}: ${plate.source.page}`)
        assert.match(plate.scan.page, new RegExp(`^https://archive\\.org/details/${item}/page/n\\d+/mode/1up$`), `${id}: the leaf`)
        assert.equal(plate.fetched.page.address, `https://archive.org/metadata/${item}`, `${id}: the record of the book`)
        // The library the scan comes from is the record's contributor, and the name printed on the plate ties it to the bird.
        assert.deepEqual(plate.read.scanBy, [{ field: 'contributor', words: plate.scan.by }], `${id}: who the scan comes from`)
        assert.ok(plate.read.name?.some(entry => entry.on === 'plate') || tieOf(plate)?.kind === 'name-tie-unlettered',
            `${id}: the name the plate prints for its bird, or the note of a leaf that letters no name`)
        // What the record of the book states about rights: a statement, with the field it stands in, or that it states
        // none, or that all it holds is a copyright notice, and then the notice in the record's own words.
        assert.equal(plate.pageSays.licence !== undefined, plate.pageSays.rights === undefined, `${id}: a statement of rights, or that there is none`)
        if (plate.pageSays.licence !== undefined) assert.ok(plate.pageSays.licenceField?.trim(), `${id}: the field the statement stands in`)
        assert.ok(plate.pageSays.rights === undefined || ['none', 'notice'].includes(plate.pageSays.rights), `${id}: rights ${plate.pageSays.rights}`)
        assert.equal(plate.pageSays.rights === 'notice', plate.pageSays.copyrightNotice !== undefined, `${id}: a notice and its words go together`)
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
        assert.deepEqual(licence.offered, allowed.offered, `${id}: the licence this site's picture is offered under`)
        const besides = ['of', 'title', 'notice'].filter(field => field in licence)
        assert.deepEqual(Object.keys(licence).sort(), ['author', 'name', 'url', 'version', ...besides, ...(allowed.offered ? ['offered'] : [])].sort(), id)
    }
})

// ---- The plates of the first import ---------------------------------------------------------------
//
// The first 403 plates were cut by the plate survey. On 4 Dec 2026 each file page and each rendition
// was fetched again, and every credit and every word of a page in the record was brought up to the
// page as fetched, so those are no longer the first import's. What is: which file each plate is, its
// picture, the survey's grade and its reading of the picture. They are kept here by one hash over
// them, written out of the records as the survey's import wrote them. A plate added later is not one of
// these and does not disturb them; changing one of these on purpose means taking it off this list.
//
// One was taken off, on 6 Dec 2026: the American Bittern (card 4). The file the survey picked is a scan of
// Audubon's plate that cuts through the tip of one of the bird's claws, and the survey's cut of it lost the
// legs. The plate now comes from a wider scan of the same plate, another file of Wikimedia Commons, so its
// file, its page and its picture are no longer the first import's, and it is held as a file found later
// (the next section). The hash was renewed for that card alone: with the line the first import had for
// card 4 put back in its place, the 403 lines still give the hash this test had before.
//
// Another was taken off on 10 Dec 2026: the Black Vulture (card 32), whose plate of the first import was held
// back for its page, which offers the scan under a ShareAlike licence as the uploader's own work. The card's plate
// is now another print of the same engraving, a file of Wikimedia Commons that states the public domain and no
// licence; the file of the first import is under "drop" in decisions.json, and "again" says which print is the
// card's.
//
// A third was taken off on the same day: the Crimson Topaz (card 2032), whose file of the first import was held back
// because it was changed after the scan was made ("colours and contrasts", in its file history). The card's plate is
// now another print, a file of Wikimedia Commons whose history lists one version; the file of the first import is
// under "drop", and "again" says which print is the card's.
//
// A fourth was taken off on 13 Dec 2026: the Laughing Kookaburra (card 303), whose file of the first import was held back
// because it was changed after the scan was made ("Cropped and colour-corrected from BHL original", in the field "Other
// versions" of its page). The card's plate is now another print, plate 663 of the Planches enluminées, a file of Wikimedia
// Commons whose history lists one version; the file of the first import is under "drop", and "again" says which print is
// the card's.
//
// The hash was renewed in the same way for each: with the former line of each card that left put back in its place,
// the 403 lines still give the first hash.
//
// A plate of this list that was edited after the cut (the Asian Koel's frame, a painted background) is
// still the survey's file and the survey's cut: "picture" is that cut, and the edit is beside it.
const GROUNDS = ['artist', 'before-1870', 'us-before-1929', 'old-publication', 'printed-by-1849', 'cc0', 'died-by-1955']
const FIRST_IMPORT = `3 6 7 8 9 10 11 12 13 14 15 17 18 21 22 23 24 25 26 27 28 29 30 31 33 34 35 36 40 41 42 43 44 45 46 47 48 49 50
51 53 54 56 58 59 62 63 64 67 69 72 73 75 76 77 78 79 80 81 83 84 86 87 88 89 90 91 92 93 94 95 96 97 100 101 102 103
104 105 106 107 108 109 110 111 112 113 114 115 116 117 118 120 121 122 123 128 129 130 131 132 133 134 136 137 141
144 145 146 148 149 150 152 153 155 157 161 162 163 166 167 169 172 175 176 178 179 180 181 182 183 184 185 186 188
189 190 192 194 195 196 197 200 201 202 203 205 206 207 209 212 215 216 217 218 221 224 225 229 231 234 236 239 240
242 243 244 245 246 247 248 249 251 254 255 257 258 259 261 262 265 267 268 269 271 272 274 275 276 277 279 280 284
286 287 291 297 298 300 302 308 309 310 311 314 318 319 320 324 327 328 333 334 336 339 341 347 348 349 350 351
353 357 358 359 360 362 363 364 365 366 367 368 369 370 371 373 374 375 376 377 378 379 380 382 383 384 386 387 388
389 390 391 392 394 396 397 398 399 400 417 422 424 425 426 428 429 430 434 438 440 441 444 449 450 451 453 454 461
463 464 467 471 472 473 474 475 476 480 482 486 487 488 489 492 493 494 496 497 502 503 504 506 507 509 510 511 512
513 516 518 520 521 524 525 526 527 531 535 536 538 539 540 541 542 547 548 549 550 551 553 554 555 556 557 560 561
563 565 566 570 572 573 574 577 579 580 581 585 586 591 593 594 595 597 601 614 624 648 663 675 692 703 2000 2002 2003
2004 2006 2008 2009 2010 2011 2012 2013 2014 2015 2016 2017 2018 2019 2020 2021 2022 2023 2024 2025 2026 2027 2028
2029 2030 2031 2033 2034 2035 2036 2037 2038 2039`.split(/\s+/)
const FIRST_IMPORT_KEPT_SHA256 = '5210e43eb6c9778774517f1b321a45ba77d80072e0e0ee6cb4762e4fec1a59ca'
const FIRST_IMPORT_COUNTS = { plates: 399, good: 162, usable: 237, bytes: 12539794 }
// The plates that left the list, each as the first import had it and with the plate it stood after, and the hash and
// the numbers of the list with them.
const LEFT_THE_FIRST_IMPORT = [{
    id: '4',
    after: '3',
    kept: {
        bird: 'American Bittern',
        scientific: 'Botaurus lentiginosus',
        file: 'Botaurus lentiginosus (Audubon).jpg',
        page: 'https://commons.wikimedia.org/wiki/File:Botaurus_lentiginosus_(Audubon).jpg',
        original: 'https://upload.wikimedia.org/wikipedia/commons/a/a7/Botaurus_lentiginosus_%28Audubon%29.jpg',
        grade: 'usable',
        speciesCheck: 'yes',
        plateFaces: 'R',
        printedFaces: 'R',
        bytes: 22670,
        sha256: '21fcb4b3c8bab2893b287f3e7f32981581fb1627c966d7806cb87acc8e698805',
    },
}, {
    id: '32',
    after: '31',
    kept: {
        bird: 'Black Vulture',
        scientific: 'Coragyps atratus',
        file: 'François-Nicolas Martinet - Histoire des oiseaux - Vautour du Brésil.jpg',
        page: 'https://commons.wikimedia.org/wiki/File:Fran%C3%A7ois-Nicolas_Martinet_-_Histoire_des_oiseaux_-_Vautour_du_Br%C3%A9sil.jpg',
        original: 'https://upload.wikimedia.org/wikipedia/commons/8/8f/Fran%C3%A7ois-Nicolas_Martinet_-_Histoire_des_oiseaux_-_Vautour_du_Br%C3%A9sil.jpg',
        grade: 'good',
        speciesCheck: 'yes',
        plateFaces: 'L',
        printedFaces: 'R',
        bytes: 32096,
        sha256: '14dc536cd6293c2fa9e89f0945613eedc3efb0dc5a1c35c6455a2c3969cfc152',
    },
}, {
    id: '303',
    after: '302',
    kept: {
        bird: 'Laughing Kookaburra',
        scientific: 'Dacelo novaeguineae',
        file: 'Dacelo gigantea (D. novaeguineae), Leach, 1815.jpg',
        page: 'https://commons.wikimedia.org/wiki/File:Dacelo_gigantea_(D._novaeguineae),_Leach,_1815.jpg',
        original: 'https://upload.wikimedia.org/wikipedia/commons/1/12/Dacelo_gigantea_%28D._novaeguineae%29%2C_Leach%2C_1815.jpg',
        grade: 'good',
        speciesCheck: 'yes',
        plateFaces: 'L',
        printedFaces: 'L',
        bytes: 28112,
        sha256: '6fcf44a95272c85523aee6e675748fba77b3d84493e53ab5afc38e361e503800',
    },
}, {
    id: '2032',
    after: '2031',
    kept: {
        bird: 'Crimson Topaz',
        scientific: 'Topaza pella',
        file: 'Topaza pella.jpg',
        page: 'https://commons.wikimedia.org/wiki/File:Topaza_pella.jpg',
        original: 'https://upload.wikimedia.org/wikipedia/commons/6/6b/Topaza_pella.jpg',
        grade: 'usable',
        speciesCheck: 'yes',
        plateFaces: 'U',
        printedFaces: 'L',
        bytes: 33502,
        sha256: '846f809d8c65bb3cd2420e6ce0303a25c781904e94d37f875f82bd39b8e943c0',
    },
}]
// The one of them whose bird had a plate in the pack all along: its record is of a wider scan of the same plate.
const WIDER_SCAN = '4'
const FIRST_IMPORT_WAS = { sha256: '6b587eac343e02573403fc651cfb85a9324e0a2f609c92b60a46b0b0c7428b7e', plates: 403, good: 164, usable: 239, bytes: 12656174 }

// JSON as Python's json.dumps(value, ensure_ascii=False) writes it, which is how the survey's import wrote its files.
const dump = value => Array.isArray(value) ? `[${value.map(dump).join(', ')}]`
    : value !== null && typeof value === 'object'
        ? `{${Object.entries(value).map(([key, inner]) => `${JSON.stringify(key)}: ${dump(inner)}`).join(', ')}}`
        : JSON.stringify(value)
const onePerLine = entries => `{\n${entries.map(([key, value]) => ` ${JSON.stringify(key)}: ${dump(value)}`).join(',\n')}\n }`

test('the plates of the first import are the files and the pictures the first import had, in the pack or held back', () => {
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

    // The hash was renewed for the plates that left alone: with the former line of each back in its place, the list
    // is the first import's 403 again, hash and numbers. Another plate changed along with them would fail here.
    const left = LEFT_THE_FIRST_IMPORT
    for (const { id } of left) assert.ok(!FIRST_IMPORT.includes(id) && id in everything, `${id}: a plate that left the list still has a record`)
    const before = kept.flatMap(line => [line, ...left.filter(plate => plate.after === line[0]).map(plate => [plate.id, plate.kept])])
    assert.equal(sha256(onePerLine(before)), FIRST_IMPORT_WAS.sha256, `another plate of the first import than ${left.map(plate => `card ${plate.id}`).join(', ')} was changed`)
    const was = grade => left.filter(plate => plate.kept.grade === grade).length
    assert.deepEqual({
        plates: before.length,
        good: FIRST_IMPORT_COUNTS.good + was('good'),
        usable: FIRST_IMPORT_COUNTS.usable + was('usable'),
        bytes: FIRST_IMPORT_COUNTS.bytes + left.reduce((sum, plate) => sum + plate.kept.bytes, 0),
    }, { plates: FIRST_IMPORT_WAS.plates, good: FIRST_IMPORT_WAS.good, usable: FIRST_IMPORT_WAS.usable, bytes: FIRST_IMPORT_WAS.bytes })
    // And each left for the reason given: its record is of another file now.
    for (const { id, kept: had } of left) {
        assert.notEqual(everything[id].scan.file, had.file, id)
        assert.notEqual(everything[id].picture.sha256, had.sha256, id)
    }
})

// ---- The plates found by the bird's name ----------------------------------------------------------
//
// A file of Wikimedia Commons that is not of the first import was found later, by the bird's name, and
// the survey made no check of its species and no reading of its picture. What ties such a plate to its
// card is its own page: the record quotes, under "read.name", words of the file page that give the
// card's scientific name, and check-fetched.py finds them on the page as it was fetched. A file can be
// named after an older name of the bird (Conurus monachus for the Monk Parakeet); the quote is of the
// page's words for today's name.
//
// A page can give the bird an older name and nothing else (Pipra erythrocephala for the Golden-Headed Manakin, whose
// card is Ceratopipra erythrocephala). Such a file is tied in two steps, written down in a line under "species" in
// decisions.json, as a plate from a book is: the page's words, quoted, give the species word of the card's name
// under another genus; and a name the print itself is lettered with, quoted as read on the plate, is a title that
// the entry of scripts/species/wikidata.json for the card's species has. That file is the repository's, so both
// steps are held here. That the older name is the card's bird is still a judgement, written down in the line.
//
// An entry without a title of an article can never be met that way. The second step may then rest on the page
// Wikispecies has for the card's scientific name (answered on 13 December 2026): the record quotes, under "read.name"
// with that page's address under "in", words of the page that hold the older name the file's page gives, and the line
// under "species" says that the tie rests on Wikispecies. The line still names the older name the page gives, the
// card's scientific name and the species' entry, and it names what the print is lettered with. The page is a "species"
// row of the fetch table, where check-fetched.py finds the words, and the test of the fetch table holds every quote of
// Wikispecies to the page of the card's species and to such a line. A quote of the page of another species, words that
// do not hold the older name, and a line that does not say what the tie rests on are no tie.
//
// A page can also give the card's scientific name nowhere, and no older name of its form either. Such a file is tied
// through one other page (answered on 14 December 2026), by a note of one of two kinds, every step of which is quoted
// from a fetched page that is a row of the fetch table. "name-tie-page-name": the print letters no name of a bird; the
// file's own page names the bird in other words; and one other source gives that name and the card's scientific name
// for one bird: the page Wikispecies has for the card's scientific name, or pages of categories of Wikimedia Commons
// that begin with a category the file's own page is filed under. "name-tie-other-file": a name written by hand on the
// print's mount, read alike by two readers, is set equal to the card's scientific name by the page of another file of
// Wikimedia Commons, and the file's own page gives other names. The import holds the note's form and that its quoted
// words hold the names; check-fetched.py finds the words on the fetched pages and holds each quoted category to the
// page it is quoted from; and this holds that every page the note quotes besides the file's own is a row of the fetch
// table, of the kind the note's kind asks. Without the note the file is refused as before. That the page's name is the
// card's bird stays a judgement of the pages quoted, written down in the note.
const foundByName = Object.keys(everything).filter(id => everything[id].source.name === COMMONS && !FIRST_IMPORT.includes(id))
const speciesEntries = json('scripts/species/wikidata.json').items
const olderNameProblems = (id, plate, ofThePage, line, entries) => {
    const speciesWord = plate.scientific.split(' ').pop()
    const older = ofThePage.map(entry => entry.words.trim()).filter(words => new RegExp(`^[A-Z][a-z]+ ${speciesWord}$`).test(words))
    if (older.length === 0 || line === undefined)
        return [`${id} ${plate.bird}: "read.name" quotes no words of the file page that give ${plate.scientific}`]
    const found = []
    if (line.bird !== plate.bird) found.push(`${id}: the line under "species" is for ${line.bird}`)
    if (!line.why?.includes(plate.scientific) || !older.some(name => line.why.includes(name)))
        found.push(`${id}: the line under "species" names the older name the page gives and the card's scientific name`)
    const entry = entries[line.why?.match(/\bQ\d+\b/)?.[0]]
    if (!entry?.taxa.includes(plate.scientific)) found.push(`${id}: the line under "species" names the entry scripts/species/wikidata.json has for ${plate.scientific}`)
    const lettered = (plate.read.name ?? []).filter(quote => quote.on === 'plate').map(quote => quote.words)
    const titles = Object.values(entry?.wiki ?? {}).filter(title => title !== plate.scientific)
    const printed = titles.filter(title => lettered.some(words => words.includes(title)))
    // The second step by the page of Wikispecies for the card's scientific name, where the line says that the tie rests on it.
    const ofWikispecies = (plate.read.name ?? []).filter(quote => /^https:\/\/species\.wikimedia\.org\//.test(quote.in ?? ''))
    const speciesPage = `https://species.wikimedia.org/wiki/${plate.scientific.replaceAll(' ', '_')}`
    const listed = ofWikispecies.some(quote => quote.in === speciesPage && older.some(name => quote.words.includes(name)))
    const restsOnWikispecies = /rests on Wikispecies/.test(line.why ?? '')
    // A name as the print letters it, without the number of its figure and the full stop that ends its caption.
    const asLettered = lettered.map(words => words.replace(/^\d+\.\s*/, '').replace(/[.,;:]+$/, ''))
    if (printed.length > 0) {
        if (!printed.some(title => line.why.includes(title))) found.push(`${id}: the line under "species" names the name lettered on the plate`)
    } else if (restsOnWikispecies && listed) {
        if (!asLettered.some(name => name !== '' && line.why.includes(name))) found.push(`${id}: the line under "species" names the name lettered on the plate`)
    } else if (restsOnWikispecies && ofWikispecies.length > 0)
        found.push(`${id}: the line under "species" says that the tie rests on Wikispecies, and no words quoted from the page Wikispecies has for ${plate.scientific} hold the older name the file's page gives`)
    else found.push(`${id}: no name lettered on the plate is a title that the entry of the card's species has`)
    return found
}
// The files found by the bird's name whose pictures were cut on 7 Dec 2026 (the others were cut on 5 Dec, and the
// American Bittern's wider scan on 6 Dec): the test of the typed numbers holds the project notes to it.
const CUT_ON_7_DECEMBER = ['173', '326', '413', '418', '443', '445', '528', '546', '564', '599', '615', '634', '639', '642', '681', '690']
// And those whose pictures were cut on 9 Dec 2026, the day their plates came into the pack.
const CUT_ON_9_DECEMBER = ['323', '381', '405', '410', '419', '447', '452', '459', '515', '616', '630', '633', '638', '658', '689', '702']
// And the files whose pictures were cut on 10 Dec 2026 and whose rows name a fault that stays in the folder's README: they are held with the
// files found by the bird's name, their file pages are of 9 Dec 2026, and the rows the fetch table has of them are held one by
// one in the test of the typed numbers.
const CUT_ON_10_DECEMBER_WITH_A_NAMED_FAULT = ['313', '361', '432', '618', '671']
// The files that came on 10 Dec 2026, with the ground of the two years and with the page that speaks as the holder of
// its file: their pictures were cut on that day, and what the table has of them that is not of 4 Dec is of 9 and 10 Dec.
// After them, in the list's second line: nine more files found by the bird's name, whose plain cut could not enter the
// pack as it was. Their pictures were cut on that day too, and what the table has of them that is not of 4 Dec is
// their file pages, of 9 Dec, and two renditions, of 10 Dec.
const CUT_ON_10_DECEMBER = ['32', '256', '273', '448', '514', '603', '641', '706', '2032',
    '219', '332', '470', '606', '623', '626', '635', '651', '682']
// And the files whose pictures were cut on 11 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_11_DECEMBER = ['646']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_FROM_CARD_465 = ['465', '612']
// And the files whose pictures were cut on 10 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 9 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_10_DECEMBER_CARDS_354_562_649 = ['354', '562', '649']
// And the file whose picture was made on 12 Dec 2026, a file found by the bird's name: its file page
// and its rendition are of 12 Dec 2026, and the rows the fetch table has of it are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARD_37 = ['37']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026 or of the day their list in that test gives, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_FROM_CARD_60 = ['60', '187']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 9 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_455 = ['455']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_610_677 = ['610', '677']
// And the files whose pictures were cut on 12 Dec 2026 (one of them is a file the survey of the first import had picked and graded below what the pack takes): they are held with the files found by the bird's name, their
// file pages are of 12 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_230_499 = ['230', '499']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 12 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_38 = ['38']
// And the files whose pictures were cut on 12 Dec 2026 (one of them is a file the survey of the first import had picked and graded below what the pack takes): they are held with the files found by the bird's name, their
// file pages are of 12 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_250 = ['250']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 9 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_420_421_469 = ['420', '421', '469']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 4, 11 and 12 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_403_407_414_427 = ['403', '407', '414', '427']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 9 and 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_285_329_342 = ['285', '329', '342']
// And the files that came into the pack on 13 Dec 2026, whose pictures were cut on 10 and 12 Dec 2026: they are held with the files found by the
// bird's name, their file pages are of 9 and 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
// One of them, the Laughing Kookaburra's (card 303), is the print that took the place of the card's file of the first import on that day.
const CAME_ON_13_DECEMBER = ['303', '457', '571', '662']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 12 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_222 = ['222']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 and 12 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_299_523 = ['299', '523']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 12 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_406_674 = ['406', '674']
// And the files whose pictures were cut on 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026 or of another day, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_ON_12_DECEMBER_CARDS_372_433_628_637_640_643_661_676_686_705_2001_2007 = ['372', '433', '628', '637', '640', '643', '661', '676', '686', '705', '2001', '2007']
// And the files whose pictures were cut by 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_BY_12_DECEMBER_CARDS_39 = ['39']
// And the files whose pictures were cut by 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_BY_12_DECEMBER_CARDS_208 = ['208']
// And the files whose pictures were cut by 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_BY_12_DECEMBER_CARDS_210 = ['210']
// And the files whose pictures were cut by 12 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_BY_12_DECEMBER_CARDS_61 = ['61']
// And the files whose pictures were cut by 13 Dec 2026, each for a bird whose first file the hand review dropped: they are held with the files found by the
// bird's name, their file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_BY_13_DECEMBER_CARDS_301_307_537 = ['301', '307', '537']
// And the files whose pictures were cut by 14 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 11 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_BY_14_DECEMBER_CARDS_699 = ['699']
// And the files whose pictures were cut by 14 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 9 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_BY_14_DECEMBER_CARDS_404 = ['404']
// And the files whose pictures were made by 14 Dec 2026: they are held with the files found by the bird's name, their
// file pages are of 10 Dec 2026, and the rows the fetch table has of them are held one by one in the test of the typed numbers.
const CUT_BY_14_DECEMBER_CARDS_647 = ['647']
// And one more file whose picture was made by 14 Dec 2026: it is held with the files found by the bird's name, its file
// page is of 11 Dec 2026 and its rendition of 4 Dec 2026, and its two rows are held one by one in the test of the typed numbers.
const CUT_BY_14_DECEMBER_CARDS_620 = ['620']
// And one more file whose picture was made by 14 Dec 2026: it is held with the files found by the bird's name, its file
// page and its rendition are of 12 Dec 2026, and its two rows are held one by one in the test of the typed numbers.
const CUT_BY_14_DECEMBER_CARDS_481 = ['481']
// The files told under "The plates that were edited on 11 and 12 December 2026" in the folder's README:
// their pictures were cut on 11 December, and what the table has of them that is not of 4 Dec is of 5 and 11 December.
const EDITED_ON_11_AND_12_DECEMBER = ['296', '436', '631', '668', '680', '684', '687', '695']
// The files told under "The plate that was edited on 12 December 2026: card 321" in the folder's README:
// their pictures were cut on 11 December, and what the table has of them that is not of 4 Dec is of 11 December.
const EDITED_ON_12_DECEMBER = ['321']
const otherPageProblems = (id, plate, note, rows) => {
    const others = (note.quotes ?? []).filter(quote => quote.in !== undefined)
    if (others.length === 0) return [`${id} ${plate.bird}: the note "${note.kind}" quotes no other page, and "read.name" quotes no words of the file page that give ${plate.scientific}`]
    return others.flatMap(quote => {
        const row = rows.find(entry => entry.address === quote.in)
        if (row === undefined) return [`${id} ${plate.bird}: the note "${note.kind}" quotes ${quote.in}, which is no row of the fetch table: every step of such a tie is quoted from a fetched page`]
        return TIES_BY_ANOTHER_PAGE[note.kind].includes(row.what) ? []
            : [`${id} ${plate.bird}: the note "${note.kind}" quotes ${quote.in}, which the fetch table has as "${row.what}": such a note quotes ${TIES_BY_ANOTHER_PAGE[note.kind].map(what => `"${what}"`).join(' or ')} rows`]
    })
}
const nameProblems = (records, lines = decisions.species, entries = speciesEntries, rows = table) => foundByName.flatMap(id => {
    const [plate, found] = [records[id], []]
    const ofThePage = (plate.read.name ?? []).filter(entry => entry.on === undefined && entry.in === undefined)
    // A page that gives the bird another name and nothing else: tied in the two steps above, or by a note that quotes
    // the page of Wikispecies for the card's bird, which lists the name the plate letters ("name-tie-list"; the import
    // holds the note to that page and to the lettering, and check-fetched.py finds its words on the fetched page).
    // Or a page that does not give the card's scientific name at all, tied through one other page by a note of one of
    // two kinds: every page the note quotes besides the file's own is a row of the fetch table.
    // Or the card of a race whose print letters an older name of its species: the note quotes the page Wikispecies has
    // for the species, which lists the lettered name (the import holds the note to that page and to the lettering, as
    // it holds "name-tie-list"), and where the file's page gives a name it is the species' that is asked for.
    if (!ofThePage.some(entry => entry.words.includes(nameAsked(plate))) && tieOf(plate)?.kind !== 'name-tie-list' && !raceByAnOlderName(plate))
        found.push(...(tiedByAnotherPage(plate) ? otherPageProblems(id, plate, tiedByAnotherPage(plate), rows) : olderNameProblems(id, plate, ofThePage, lines[id], entries)))
    if (plate.scan.page !== plate.source.page) found.push(`${id}: the file page is both the source's page and the scan's`)
    if (!['good', 'usable'].includes(plate.grade)) found.push(`${id}: the note made when the plate was found, good or usable`)
    for (const field of ['speciesCheck', 'plateFaces', 'printedFaces'])
        if (field in plate) found.push(`${id}: ${field} is a note of the survey, which did not read this plate`)
    return found
})

test('a plate found by the bird\'s name quotes its own page for the name of the card\'s bird', () => {
    assert.ok(foundByName.length > 0)
    // In the pack or held back, the rule is the same: the problems are looked for in every record.
    assert.deepEqual(nameProblems(everything), [])
    assert.ok(foundByName.some(id => id in plates), 'no plate found by the bird\'s name is in the pack')

    // And the rule can fail: the quote taken out, a quote that gives another name, and words that are
    // said to be printed on the plate, which no script can find on a page.
    const [id] = foundByName
    const changed = change => { const records = structuredClone(everything); change(records[id]); return nameProblems(records).join('\n') }
    assert.match(changed(plate => { delete plate.read.name }), new RegExp(`^${id} .*quotes no words of the file page`))
    assert.match(changed(plate => { plate.read.name = [{ field: 'Description', words: 'Passer domesticus' }] }), /quotes no words of the file page/)
    assert.match(changed(plate => { plate.read.name = plate.read.name.map(entry => ({ ...entry, on: 'plate' })) }), /quotes no words of the file page/)
    assert.match(changed(plate => { plate.plateFaces = 'L' }), /plateFaces is a note of the survey/)

    // A file whose own page does not give the card's scientific name, tied through one other page (answered on
    // 14 December 2026): with a note of one of the two kinds whose other pages are rows of the fetch table it passes.
    // And the rule can fail: without the note today's message comes back; a page that is no row of the table; and a
    // page whose row says that it is something else than the note's kind quotes.
    {
    const scientific = everything[id].scientific
    const speciesPage = `https://species.wikimedia.org/wiki/${scientific.replaceAll(' ', '_')}`, categoryPage = 'https://commons.wikimedia.org/wiki/Category:Ardea_minor_(illustrations)'
    const otherFile = 'https://commons.wikimedia.org/wiki/File:A_made-up_file_of_another_print.jpg'
    const rowOf = (what, address) => ({ ...table.find(row => row.what === 'person'), what, address })
    const through = (note, rows) => {
        const records = structuredClone(everything)
        records[id].read.name = [{ field: 'category', words: 'Ardea minor (illustrations)' }]
        records[id].notes = note === undefined ? undefined : [note]
        if (note === undefined) delete records[id].notes
        return nameProblems(records, decisions.species, speciesEntries, rows).join('\n')
    }
    const NO_WORDS = new RegExp(`^${id} .*: "read\\.name" quotes no words of the file page that give ${scientific}$`)
    const listedSo = { kind: 'name-tie-page-name', name: 'Ardea minor', quotes: [{ field: 'category', words: 'Ardea minor (illustrations)' }, { in: speciesPage, words: 'Ardea minor' }, { in: speciesPage, words: scientific }] }
    const filedSo = { kind: 'name-tie-page-name', name: 'Ardea minor', quotes: [{ field: 'category', words: 'Ardea minor (illustrations)' }, { in: categoryPage, words: `Ardea minor is ${scientific}` }] }
    const otherSo = { kind: 'name-tie-other-file', name: 'Ardea minor', readings: ['Ardea minor Wils.', 'Ardea minor Wils.'], gives: ['Ardea stellaris'],
        quotes: [{ in: otherFile, words: `Ardea minor = ${scientific}` }, { field: 'category', words: 'Ardea stellaris' }] }
    const withRows = [...table.filter(row => ![speciesPage, categoryPage, otherFile].includes(row.address)), rowOf('species', speciesPage), rowOf('category', categoryPage), rowOf('file', otherFile)]
    for (const note of [listedSo, filedSo, otherSo]) assert.equal(through(note, withRows), '', note.kind)
    // A title that was read only in pieces, on a file whose own page names no bird (answered on 14 December 2026): the
    // record quotes the pieces as read on the plate and nothing of its own page, and the note quotes the page of one
    // other file, which is a row of the table. And the rule can fail: without the note today's message comes back; the
    // other page no row; and a row that says the page is something else.
    {
    const [genus, species] = scientific.toUpperCase().split(' ')
    const piecesSo = { kind: 'name-tie-pieces', readings: [`${genus.slice(0, 2)}[${genus[2]}]${genus.slice(3)} ${species}.`, `${genus.slice(0, 2)}[${genus[2]}]${genus.slice(3)} ${species}`],
        pieces: [genus.slice(0, 2), `${genus.slice(3)} ${species}`],
        quotes: [{ in: otherFile, field: 'Description', words: `« ${scientific} » = ${scientific}` }, { in: otherFile, field: 'Source', words: 'A Made-Up Journal, vol. 1' }] }
    const inPieces = (note, rows) => {
        const records = structuredClone(everything)
        records[id].read.name = [{ on: 'plate', words: piecesSo.pieces.join(' / ') }]
        if (note === undefined) delete records[id].notes
        else records[id].notes = [note]
        return nameProblems(records, decisions.species, speciesEntries, rows).join('\n')
    }
    assert.equal(inPieces(piecesSo, withRows), '', 'a title read in pieces, tied by the page of another file')
    assert.match(inPieces(undefined, withRows), NO_WORDS)
    assert.match(inPieces(piecesSo, withRows.filter(row => row.address !== otherFile)), /the note "name-tie-pieces" quotes https:\/\/commons\.wikimedia\.org\/wiki\/File:A_made-up_file_of_another_print\.jpg, which is no row of the fetch table: every step of such a tie is quoted from a fetched page/)
    assert.match(inPieces(piecesSo, withRows.map(row => row.address === otherFile ? { ...row, what: 'person' } : row)), /the note "name-tie-pieces" quotes .*, which the fetch table has as "person": such a note quotes "file" rows/)
    }
    assert.match(through(undefined, withRows), NO_WORDS)
    assert.match(through({ ...listedSo, quotes: listedSo.quotes.filter(quote => quote.in === undefined) }, withRows), /the note "name-tie-page-name" quotes no other page, and "read\.name" quotes no words of the file page that give/)
    for (const [note, address] of [[listedSo, speciesPage], [filedSo, categoryPage], [otherSo, otherFile]])
        assert.match(through(note, withRows.filter(row => row.address !== address)), new RegExp(`the note "${note.kind}" quotes ${address.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, which is no row of the fetch table: every step of such a tie is quoted from a fetched page`))
    assert.match(through(filedSo, withRows.map(row => row.address === categoryPage ? { ...row, what: 'person' } : row)), /which the fetch table has as "person": such a note quotes "species" or "category" rows/)
    assert.match(through(otherSo, withRows.map(row => row.address === otherFile ? { ...row, what: 'category' } : row)), /which the fetch table has as "category": such a note quotes "file" rows/)
    }

    // The card of a race whose print letters an older name of its species (answered on 14 December 2026): the file's
    // page gives neither name, the record quotes the lettering and the species' page of Wikispecies, and the note for
    // the card of a race, in its second form, ties the lettered name to the species. With the note it passes. And the
    // rule can fail: with the note taken out, and with the note in its first form, today's message comes back, with
    // the race's three-word name in it.
    {
    const race = { bird: 'Greater Snow Goose', scientific: 'Anser caerulescens atlanticus' }
    const racePage = 'https://species.wikimedia.org/wiki/Anser_caerulescens'
    const olderSo = { kind: 'race-not-told', readings: ['Anser hyperboreus', 'Anser hyperboreus'], older: 'Anser hyperboreus', quotes: [{ in: racePage, words: 'Anser hyperboreus Pallas, 1769' }] }
    const ofARace = note => {
        const records = structuredClone(everything)
        Object.assign(records[id], race)
        records[id].read.name = [{ on: 'plate', words: 'SNOW GOOSE. / Anser hyperboreus' }, { in: racePage, words: 'Anser hyperboreus Pallas, 1769', note: 'among the synonyms of the species' }]
        if (note === undefined) delete records[id].notes
        else records[id].notes = [note]
        return nameProblems(records).join('\n')
    }
    assert.equal(ofARace(olderSo), '', 'the card of a race whose print letters an older name of its species')
    const NO_RACE = new RegExp(`^${id} Greater Snow Goose: "read\\.name" quotes no words of the file page that give Anser caerulescens atlanticus$`)
    assert.match(ofARace(undefined), NO_RACE)
    assert.match(ofARace({ kind: 'race-not-told', readings: olderSo.readings }), NO_RACE)
    }
    // A file whose page gives only an older name: the tie's two steps, and each can fail. (A file that a note ties,
    // by the list of names of Wikispecies, is not held to the two steps, so the trial does not pick one; neither is the
    // card of a race that its note ties to the list of its species.)
    const tied = foundByName.filter(key => !everything[key].read.name.some(entry => entry.on === undefined && entry.in === undefined
        && entry.words.includes(everything[key].scientific)) && tieOf(everything[key])?.kind !== 'name-tie-list' && !tiedByAnotherPage(everything[key])
        && !raceByAnOlderName(everything[key]))
    assert.ok(tied.length > 0 && tied.length < foundByName.length, 'some pages give the card\'s name, some an older one')
    const older = tied.find(key => key in decisions.species)
    assert.ok(older, 'no plate whose page gives only an older name is tied in two steps, by a line under "species"')
    const lines = decisions.species
    const broken = (change, changedLines = lines, entries = speciesEntries) => {
        const records = structuredClone(everything)
        change(records[older])
        return nameProblems(records, changedLines, entries).join('\n')
    }
    const lineOf = change => ({ ...lines, [older]: change({ ...lines[older] }) })
    assert.equal(broken(() => {}), '')
    assert.match(broken(() => {}, Object.fromEntries(Object.entries(lines).filter(([key]) => key !== older))), /quotes no words of the file page that give/)
    assert.match(broken(plate => { plate.read.name = plate.read.name.filter(entry => entry.on === 'plate') }), /quotes no words of the file page that give/)
    assert.match(broken(plate => { plate.read.name.find(entry => entry.on === undefined).words = 'Pipra aureola' }), /quotes no words of the file page that give/)
    assert.match(broken(plate => { plate.read.name = plate.read.name.filter(entry => entry.on !== 'plate') }),
        /no name lettered on the plate is a title that the entry of the card's species has/)
    assert.match(broken(plate => { plate.read.name.find(entry => entry.on === 'plate').words = 'Le Manakin rouge' }),
        /no name lettered on the plate is a title that the entry of the card's species has/)
    assert.match(broken(() => {}, lineOf(line => ({ ...line, bird: 'Another Bird' }))), /the line under "species" is for Another Bird/)
    assert.match(broken(() => {}, lineOf(line => ({ ...line, why: line.why.replaceAll(everything[older].scientific, 'the card\'s name') }))),
        /names the older name the page gives and the card's scientific name/)
    assert.match(broken(() => {}, lineOf(line => ({ ...line, why: line.why.replace(/\bQ\d+\b/, 'Q1') }))),
        new RegExp(`names the entry scripts/species/wikidata\\.json has for ${everything[older].scientific}`))
    assert.match(broken(() => {}, lineOf(line => ({ ...line, why: line.why.replace(/\bQ\d+\b/, 'its entry') }))), /names the entry scripts\/species\/wikidata\.json has for/)
    // The same lettering under an entry that does not have it as a title is no tie.
    const item = lines[older].why.match(/\bQ\d+\b/)[0]
    const untitled = { ...speciesEntries, [item]: { ...speciesEntries[item], wiki: { en: speciesEntries[item].wiki.en } } }
    assert.match(broken(() => {}, lines, untitled), /no name lettered on the plate is a title that the entry of the card's species has/)
    // The second step by Wikispecies (answered on 13 December 2026), where the entry has no such title: words quoted
    // from the page Wikispecies has for the card's scientific name that hold the older name the file's page gives,
    // under a line that says that the tie rests on Wikispecies. And it can fail: words of that page that do not hold
    // the older name, a quote from the page Wikispecies has for another species, the quote taken out (the message of
    // before comes back), a line that does not say what the tie rests on, and a line that does not name what the
    // print is lettered with.
    const speciesPage = `https://species.wikimedia.org/wiki/${everything[older].scientific.replaceAll(' ', '_')}`
    const pageName = everything[older].read.name.map(entry => entry.words.trim())
        .find(words => new RegExp(`^[A-Z][a-z]+ ${everything[older].scientific.split(' ').pop()}$`).test(words))
    const quoting = (words, page = speciesPage) => plate => { plate.read.name.push({ in: page, words }) }
    const resting = lineOf(line => ({ ...line, why: `${line.why} That the page's name is an earlier name of the card's bird rests on Wikispecies.` }))
    const NOT_LISTED = new RegExp(`^${older}: the line under "species" says that the tie rests on Wikispecies, and no words quoted from the page Wikispecies has for `
        + `${everything[older].scientific} hold the older name the file's page gives$`)
    const NO_TITLE = new RegExp(`^${older}: no name lettered on the plate is a title that the entry of the card's species has$`)
    assert.equal(broken(quoting(`${pageName} (Linnaeus, 1766)`), resting, untitled), '')
    assert.match(broken(quoting('Pipra aureola Linnaeus, 1758'), resting, untitled), NOT_LISTED)
    assert.match(broken(quoting(`${pageName} (Linnaeus, 1766)`, 'https://species.wikimedia.org/wiki/Passer_domesticus'), resting, untitled), NOT_LISTED)
    assert.match(broken(() => {}, resting, untitled), NO_TITLE)
    assert.match(broken(quoting(`${pageName} (Linnaeus, 1766)`), lines, untitled), NO_TITLE)
    assert.match(broken(quoting(`${pageName} (Linnaeus, 1766)`, 'https://commons.wikimedia.org/wiki/Category:Pipra'), resting, untitled), NO_TITLE)
    assert.match(broken(plate => { quoting(`${pageName} (Linnaeus, 1766)`)(plate); plate.read.name.find(entry => entry.on === 'plate').words = 'Le Manakin rouge' }, resting, untitled),
        new RegExp(`^${older}: the line under "species" names the name lettered on the plate$`))
    assert.match(broken(plate => { quoting(`${pageName} (Linnaeus, 1766)`)(plate); plate.read.name = plate.read.name.filter(entry => entry.on !== 'plate') }, resting, untitled),
        new RegExp(`^${older}: the line under "species" names the name lettered on the plate$`))
    // The first step stands beside it: a line that rests on Wikispecies and does not name the older name is refused as before.
    assert.match(broken(quoting(`${pageName} (Linnaeus, 1766)`), lineOf(line => ({ ...resting[older], why: resting[older].why.replaceAll(everything[older].scientific, 'the card\'s name') })), untitled),
        /names the older name the page gives and the card's scientific name/)
    // Such a file can be tied by a list of names instead (answered on 12 December 2026): a note that quotes the page
    // of Wikispecies for the card's bird, where the name the plate letters is listed. Then the entry's titles and the
    // line under "species" are not asked for. A note of another kind is no such tie, and neither is a line alone.
    const listed = kind => plate => {
        plate.notes = [{ kind, name: 'Pipra aureola', readings: ['Pipra aureola.', 'PIPRA AUREOLA'],
            quotes: [{ in: `https://species.wikimedia.org/wiki/${plate.scientific.replaceAll(' ', '_')}`, words: 'Pipra aureola Linnaeus, 1758' }] }]
    }
    const noLine = Object.fromEntries(Object.entries(lines).filter(([key]) => key !== older))
    assert.equal(broken(listed('name-tie-list'), lines, untitled), '')
    assert.equal(broken(listed('name-tie-list'), noLine, untitled), '')
    assert.match(broken(listed('name-tie-category'), lines, untitled), /no name lettered on the plate is a title that the entry of the card's species has/)
    assert.match(broken(listed('name-tie-category'), noLine), /quotes no words of the file page that give/)
    assert.match(broken(() => {}, noLine), /quotes no words of the file page that give/)
})

// Some of the files found by the bird's name were not taken when they were found, because their plain cut
// lost the bird or kept a painted scene, and came into the pack later with an edit. The folder's README has
// a section on them that names each by its bird and its card. The American Bittern's file is not one of
// them: it is a wider scan of a plate of the first import, and the README has a section of its own on it.
const cutLater = records => foundByName.filter(id => id !== WIDER_SCAN && !(id in held) && records[id].edit !== undefined)
const cutLaterProblems = (readme, records) => {
    const section = readme.replace(/\s+/g, ' ').match(/\*\*The files that were cut later, for an edit\.\*\*(.*?)What this section says of the nineteen/)?.[1]
    if (section === undefined) return ['the section "The files that were cut later, for an edit" is not in the folder\'s README']
    const named = [...section.matchAll(/the ([A-Z][^,():]*?)'s \(card (\d+)\)/g)].map(([, bird, id]) => `${id} ${bird}`)
    const are = cutLater(records).map(id => `${id} ${records[id].bird}`)
    return [...are.filter(plate => !named.includes(plate)).map(plate => `${plate}: cut later, for an edit, and the section does not name it`),
        ...named.filter(plate => !are.includes(plate)).map(plate => `${plate}: named in the section, and no file found by the bird's name that is in the pack with an edit`)]
}

test('the folder\'s README names every file found by the bird\'s name that was cut later, for an edit', () => {
    const readme = readFileSync(join(root, 'scripts/plates/README.md'), 'utf8')
    assert.deepEqual(cutLaterProblems(readme, everything), [])
    const [id] = cutLater(everything)
    assert.ok(id, 'no file found by the bird\'s name was cut later, for an edit')

    // And it can fail: a plate's line taken out of the section, a plate named there that has no edit, and the section gone.
    const line = new RegExp(`the ${everything[id].bird}'s \\(card ${id}\\)[, ]*`)
    assert.match(readme.replace(/\s+/g, ' '), line)
    assert.match(cutLaterProblems(readme.replace(/\s+/g, ' ').replace(line, ''), everything).join('\n'), new RegExp(`^${id} ${everything[id].bird}: cut later, for an edit, and the section does not name it$`))
    const records = structuredClone(everything)
    delete records[id].edit
    assert.match(cutLaterProblems(readme, records).join('\n'), new RegExp(`^${id} ${everything[id].bird}: named in the section, and no file`))
    assert.match(cutLaterProblems(readme.replace('The files that were cut later, for an edit', 'The files that were cut later'), everything).join('\n'), /is not in the folder's README/)
})

// A file of Wikimedia Commons can be uploaded again under its name, and its page then lists more than one
// version, each with the uploader's words for it. The hand review read those entries for the first import
// and held back the plates whose current version is not the scan as it was made. Nobody reviewed the plates
// found by the bird's name by hand. So one of them whose file has more than one version ("pageSays.versions",
// which check-fetched.py counts on the fetched page) is held back, by a line that quotes what the entry of
// the current version says. Pesquet's Parrot (card 322) is such a plate: "higher resolution, color,
// brightness". To show a plate of this kind, this rule had to be changed first, on purpose.
//
// It was changed once, on purpose, for one kind of second version that changes nothing of the picture: a
// bot's turn of the file by a quarter or a half, which the file history enters in fixed words ("Bot: Image
// rotated by 90°"). A record may quote the words of every entry after the first ("pageSays.turned", which
// check-fetched.py reads on the fetched page and the import holds to being such words), and its plate is
// then shown. Any other words are no turn: "Uncrop" is none.
//
// And it was changed a second time, on purpose (answered on 11 December 2026): a file that was changed after
// the scan was made may be shown, where the record quotes what the page says was changed. For a file with more
// than one version those are words of the file history's entry for the current version ("pageSays.changed",
// with "where": "file history"). check-fetched.py finds them in that entry of the fetched page, and the import
// holds the entry to its form. A record with more than one version and neither such words nor a bot's turn is
// refused as before, unless its plate is held back by a line that quotes the entry.
const TURNED_BY_A_BOT = /^Bot: Image rotated by (?:90|180|270)°$/
const CHANGED_IN_THE_HISTORY = 'file history'
const versionProblems = (records, heldBack) => foundByName.flatMap(id => {
    const versions = records[id].pageSays.versions ?? 1
    if (versions === 1) return []
    const turned = records[id].pageSays.turned
    if (Array.isArray(turned) && turned.length === versions - 1 && turned.every(words => TURNED_BY_A_BOT.test(words))) return []
    const changed = records[id].pageSays.changed
    if (turned === undefined && changed?.where === CHANGED_IN_THE_HISTORY && typeof changed.words === 'string' && changed.words.trim() !== ''
        && !TURNED_BY_A_BOT.test(changed.words.trim())) return []
    const line = heldBack[id]
    if (line?.words && /^The file is not the scan as it was made\. The page says so in the file history's entry for the current version/.test(line.why)
        && line.why.includes(`"${line.words}"`)) return []
    return [`${id} ${records[id].bird}: the file has ${versions} versions, and the plate is not held back with the words of the current version's entry, `
        + 'nor does its record quote what that entry says was changed ("pageSays.changed")']
})

test('a plate found by the bird\'s name whose file was uploaded again quotes what the page says was changed, or is held back with the words of the newer version', () => {
    assert.deepEqual(versionProblems(everything, held), [])
    for (const id of foundByName)
        assert.ok(everything[id].pageSays.versions === undefined || everything[id].pageSays.versions > 1, `${id}: "pageSays.versions" is for more than one`)

    // And the rule can fail: a second version on a plate of the pack, a held line taken out, a held line
    // for another reason, and one that does not quote the entry.
    const shown = foundByName.find(id => id in plates)
    const twice = structuredClone(everything)
    twice[shown].pageSays.versions = 2
    assert.match(versionProblems(twice, held).join('\n'), new RegExp(`^${shown} .*the file has 2 versions, and the plate is not held back`))
    const line = { why: 'The file is not the scan as it was made. The page says so in the file history\'s entry for the current version, '
        + 'of 12:00, 9 May 2013: "colour and contrast". Held back until a file that was not changed is found.', words: 'colour and contrast' }
    assert.deepEqual(versionProblems(twice, { ...held, [shown]: line }), [])
    assert.match(versionProblems(twice, { ...held, [shown]: { why: 'The page states a licence that the pack cannot credit yet.', licence: 'CC-BY-2.0' } }).join('\n'), /is not held back with the words/)
    assert.match(versionProblems(twice, { ...held, [shown]: { ...line, words: 'another entry' } }).join('\n'), /is not held back with the words/)
    assert.match(versionProblems(twice, { ...held, [shown]: { why: line.why } }).join('\n'), /is not held back with the words/)

    // A record that quotes what the entry of the current version says was changed is shown. The quote has
    // words and says that they stand in the file history; a bot's turn is no change and is not quoted as one.
    const quoting = change => { const records = structuredClone(twice); records[shown].pageSays.changed = change; return versionProblems(records, held).join('\n') }
    assert.equal(quoting({ words: 'colour and contrast', where: 'file history' }), '')
    for (const change of [{ words: ' ', where: 'file history' }, { words: 'colour and contrast' }, { where: 'file history' },
        { words: 'colour and contrast', where: 'Other versions' }, { words: 'Bot: Image rotated by 90°', where: 'file history' }, 'colour and contrast'])
        assert.match(quoting(change), /is not held back with the words of the current version's entry, nor does its record quote/, JSON.stringify(change))
    // Every such quote of the records is of a file with more than one version.
    for (const id of foundByName) {
        const says = everything[id].pageSays
        assert.ok(says.changed?.where !== 'file history' || says.versions > 1, `${id}: a change quoted from the file history of a file with one version`)
    }

    // A second version that is a bot's turn of the file is no change of the picture, and the record says so
    // by the entry's words; other words, or fewer entries than versions after the first, are none.
    const turned = words => { const records = structuredClone(twice); records[shown].pageSays.turned = words; return versionProblems(records, held).join('\n') }
    assert.equal(turned(['Bot: Image rotated by 90°']), '')
    assert.equal(turned(['Bot: Image rotated by 270°']), '')
    for (const words of [['Uncrop'], ['Bot: Image rotated by 90°, colour'], ['higher resolution'], [], ['Bot: Image rotated by 90°', 'Bot: Image rotated by 90°']])
        assert.match(turned(words), /is not held back with the words/, JSON.stringify(words))
    for (const id of foundByName) {
        const says = everything[id].pageSays
        assert.ok(says.turned === undefined || says.versions > 1, `${id}: "pageSays.turned" is for a file with more than one version`)
    }
})

// The project notes tell the rule above in two places, and told it without the bot's turn while two plates were in
// the pack by it: they said that a file that was uploaded again is held back, and nothing more. So where the notes
// tell the rule they tell the turn, and one sentence names each plate of the pack whose file a bot turned, by its
// bird and its card. This holds the names to the records, in both directions: the next such plate is named where
// a reader is told that a turn is taken for no change of the scan, which is a reading and not a ruling.
const NAMED_AS_TURNED = /A bot turned the files of these plates of the pack: ([^.]+)\./
const toldAsTheRule = flat => [...flat.matchAll(/[^.]*(?:held back(?:, or quotes what its page says was changed,)? where its file was uploaded again|file has more than one version and that is not held back)[^.]*\./g)]
    .map(([sentence]) => sentence)
const turnedProblems = (notes, records = plates) => {
    const flat = notes.replace(/\s+/g, ' ')
    const said = flat.match(NAMED_AS_TURNED)
    if (!said) return ['CLAUDE.md no longer has the sentence that names the plates of the pack whose file a bot turned']
    const turned = Object.keys(records).filter(id => records[id].pageSays?.turned !== undefined)
    const named = [...said[1].matchAll(/\(card (\d+)\)/g)].map(match => match[1])
    return [...turned.filter(id => !said[1].includes(`the ${records[id].bird}'s (card ${id})`))
        .map(id => `CLAUDE.md does not name the ${records[id].bird}'s (card ${id}) among the plates whose file a bot turned`),
    ...named.filter(id => !turned.includes(id))
        .map(id => `CLAUDE.md names card ${id} among the plates whose file a bot turned, and the record of that plate quotes no such entry`),
    // Each sentence that says such a file is held back says what a newer version may be.
    ...toldAsTheRule(flat).filter(sentence => !/a bot's turn of the file|but for one kind of newer version/.test(sentence))
        .map(sentence => `CLAUDE.md tells the rule without the bot's turn: ${sentence.trim()}`),
    // And, since 11 December 2026, what else lets such a plate be shown: its record quotes what its page says was changed.
    ...toldAsTheRule(flat).filter(sentence => !/quotes what its page says was changed|does not quote them in its record/.test(sentence))
        .map(sentence => `CLAUDE.md tells the rule without the quote of what the page says was changed: ${sentence.trim()}`)]
}

test('the project notes name every plate of the pack whose file a bot turned, and tell the turn wherever they tell the rule', () => {
    const notes = read('CLAUDE.md')
    assert.deepEqual(turnedProblems(notes), [])
    assert.ok(Object.keys(plates).some(id => plates[id].pageSays?.turned), 'no plate of the pack has a file that a bot turned')

    // The sentence taken out; a name left out; a card that is none; a plate that comes later; the rule as it was told.
    const flat = notes.replace(/\s+/g, ' ')
    const sentence = flat.match(NAMED_AS_TURNED)[0]
    const [first] = Object.keys(plates).filter(id => plates[id].pageSays?.turned)
    const name = `the ${plates[first].bird}'s (card ${first})`
    assert.ok(sentence.includes(name), name)
    assert.match(turnedProblems(flat.replace(sentence, 'A bot turned the files of two plates of the pack.')).join('\n'),
        /^CLAUDE\.md no longer has the sentence that names the plates of the pack whose file a bot turned$/)
    assert.match(turnedProblems(flat.replace(sentence, sentence.replace(name, 'the Toco Toucan\'s (card 692)'))).join('\n'),
        new RegExp(`^CLAUDE\\.md does not name ${name.replace(/[()]/g, '\\$&')} among the plates whose file a bot turned\n`
            + 'CLAUDE\\.md names card 692 among the plates whose file a bot turned, and the record of that plate quotes no such entry$'))
    const [later] = Object.keys(plates).filter(id => !plates[id].pageSays?.turned)
    const more = structuredClone(plates)
    more[later].pageSays = { ...more[later].pageSays, versions: 2, turned: ['Bot: Image rotated by 90°'] }
    assert.match(turnedProblems(notes, more).join('\n'), new RegExp(`^CLAUDE\\.md does not name the .* \\(card ${later}\\) among the plates whose file a bot turned$`))
    const told = 'and is held back, or quotes what its page says was changed, where its file was uploaded again and a newer version is anything but a bot\'s turn of the file,'
    assert.ok(flat.includes(told), 'CLAUDE.md no longer tells the rule in the words this test changes')
    assert.match(turnedProblems(flat.replace(told, 'and is held back, or quotes what its page says was changed, where its file was uploaded again,')).join('\n'),
        /^CLAUDE\.md tells the rule without the bot's turn: .*held back, or quotes what its page says was changed, where its file was uploaded again,/)
    assert.match(turnedProblems(flat.replace(', but for one kind of newer version.', '.')).join('\n'),
        /^CLAUDE\.md tells the rule without the bot's turn: .*whose file has more than one version and that is not held back with the words of the current version's entry and does not quote them in its record\.$/)
    // The rule as it was told until 11 December 2026, when such a file was held back and nothing else.
    assert.match(turnedProblems(flat.replace(told, 'and is held back where its file was uploaded again and a newer version is anything but a bot\'s turn of the file,')).join('\n'),
        /^CLAUDE\.md tells the rule without the quote of what the page says was changed: .*held back where its file was uploaded again and a newer version/)
    const quoted = ' and does not quote them in its record, but for one kind of newer version.'
    assert.ok(flat.includes(quoted))
    assert.match(turnedProblems(flat.replace(quoted, ', but for one kind of newer version.')).join('\n'),
        /^CLAUDE\.md tells the rule without the quote of what the page says was changed: .*whose file has more than one version and that is not held back with the words of the current version's entry, but for one kind of newer version\.$/)
})

// The files whose page says that the file was changed after the scan was made, as the hand review of the first
// import and the look at the files found by the bird's name found them: each with the page's own words and where
// they stand, in the file history's entry for the current version or in the page's field "Other versions". Until
// 11 December 2026 such a plate was held back, and its line under "held" quoted the words. It may be shown since
// the answer of that day, and then its record quotes the same words in the same place ("pageSays.changed"), which
// check-fetched.py finds there on the fetched page. So each plate of this list is held back with its words or
// quotes them, a plate that is held back for such a file or quotes such words is on this list, and a line that is
// taken out without the quote fails here, as does a quote of other words. A file that comes later joins the list.
// The site changed nothing in such a file beyond what the plate's credit says: the cut, and an edit after it.
const SAID_TO_BE_CHANGED = {
    113: ['light levels, colour balance', 'file history'],
    186: ['clean edges', 'file history'],
    302: ['I\'ve retouched the image a little.', 'file history'],
    309: ['Vlek verwijderd', 'file history'],
    318: ['colors and contrasts', 'file history'],
    322: ['higher resolution, color, brightness', 'file history'],
    326: ['lightened', 'file history'],
    374: ['Clean, rectify, crop', 'file history'],
}
const HELD_AS_CHANGED = /^The file is not the scan as it was made\./
const changedProblems = (records, heldBack, said = SAID_TO_BE_CHANGED) => [
    ...Object.entries(said).flatMap(([id, [words, where]]) => {
        if (records[id] === undefined) return [`${id}: on the list of the files that were changed after the scan was made, and no record`]
        const line = heldBack[id], changed = records[id].pageSays.changed
        const quoted = changed?.words === words && changed?.where === where
        if (changed !== undefined && !quoted)
            return [`${id} ${records[id].bird}: "pageSays.changed" is not what the page says of the change, ${JSON.stringify(words)} in its ${where}`]
        const heldForIt = line !== undefined && HELD_AS_CHANGED.test(line.why ?? '') && line.words === words && line.why.includes(`"${words}"`)
        return quoted || heldForIt ? [] : [`${id} ${records[id].bird}: the page says that the file was changed after the scan was made (${JSON.stringify(words)}), `
            + 'and the plate is neither held back with those words nor does its record quote them ("pageSays.changed")']
    }),
    ...Object.keys(heldBack).filter(id => HELD_AS_CHANGED.test(heldBack[id].why ?? '') && !(id in said))
        .map(id => `${id}: held back for a file that was changed after the scan was made, and not on the list of such files`),
    ...Object.keys(records).filter(id => records[id].pageSays?.changed !== undefined && !(id in said))
        .map(id => `${id} ${records[id].bird}: the record quotes a change of the file ("pageSays.changed"), and the plate is not on the list of such files`),
]

test('a file whose page says that it was changed after the scan was made is held back with the page\'s words, or its record quotes them', () => {
    assert.deepEqual(changedProblems(everything, held), [])
    // Where the words stand goes with the number of versions: an entry of the file history is of a file with more than one.
    for (const [id, [, where]] of Object.entries(SAID_TO_BE_CHANGED))
        assert.equal(where === 'file history', (everything[id].pageSays.versions ?? 1) > 1, `${id}: ${where}, and ${everything[id].pageSays.versions ?? 1} version(s)`)

    // And the rule can fail. The examples stand on the first plate of the list as it was while it was held back,
    // whatever it is today: its record without the quote, and a line under "held" with the page's words.
    const [first, second] = Object.keys(SAID_TO_BE_CHANGED)
    const unquoted = structuredClone(everything)
    delete unquoted[first].pageSays.changed
    const asHeld = { bird: everything[first].bird, why: `The file is not the scan as it was made. Its page says "${SAID_TO_BE_CHANGED[first][0]}".`, words: SAID_TO_BE_CHANGED[first][0] }
    const heldThen = { ...held, [first]: held[first] ?? asHeld }
    assert.deepEqual(changedProblems(unquoted, heldThen), [])
    // A held line taken out with nothing quoted: the plate would be shown, and nothing says what was changed.
    const without = id => Object.fromEntries(Object.entries(heldThen).filter(([key]) => key !== id))
    assert.match(changedProblems(unquoted, without(first)).join('\n'),
        new RegExp(`^${first} .*is neither held back with those words nor does its record quote them \\("pageSays\\.changed"\\)$`))
    // The same with the words quoted where they stand: it passes, held back or not.
    const quoting = (id, words, where) => { const records = structuredClone(unquoted); records[id].pageSays.changed = { words, where }; return records }
    assert.deepEqual(changedProblems(quoting(first, ...SAID_TO_BE_CHANGED[first]), without(first)), [])
    assert.deepEqual(changedProblems(quoting(first, ...SAID_TO_BE_CHANGED[first]), heldThen), [])
    // The words of one card in the record of another, other words than the page's, and the right words in the wrong place.
    assert.match(changedProblems(quoting(first, ...SAID_TO_BE_CHANGED[second]), without(first)).join('\n'), new RegExp(`^${first} .*"pageSays\\.changed" is not what the page says of the change`))
    assert.match(changedProblems(quoting(first, 'sharpened', 'file history'), without(first)).join('\n'), /"pageSays\.changed" is not what the page says of the change/)
    assert.match(changedProblems(quoting(second, SAID_TO_BE_CHANGED[second][0], 'Other versions'), without(second)).join('\n'), new RegExp(`^${second} .*"pageSays\\.changed" is not what the page says of the change`))
    // A held line that quotes other words than the page's, and one for another reason, with nothing quoted.
    assert.match(changedProblems(unquoted, { ...heldThen, [first]: { ...heldThen[first], words: 'sharpened' } }).join('\n'), /is neither held back with those words nor does its record quote them/)
    assert.match(changedProblems(unquoted, { ...without(first), [first]: { bird: everything[first].bird, why: 'The cut loses the bird. For this test.', seen: 'for this test' } }).join('\n'),
        /is neither held back with those words nor does its record quote them/)
    // A plate that is held back for such a file, or whose record quotes a change, and that the list does not have.
    const shown = Object.keys(plates).find(id => !(id in SAID_TO_BE_CHANGED))
    assert.match(changedProblems(everything, { ...held, [shown]: { bird: plates[shown].bird, why: 'The file is not the scan as it was made. For this test: "sharpened".', words: 'sharpened' } }).join('\n'),
        new RegExp(`^${shown}: held back for a file that was changed after the scan was made, and not on the list of such files$`))
    assert.match(changedProblems(quoting(shown, 'sharpened', 'Other versions'), heldThen).join('\n'),
        new RegExp(`^${shown} .*the record quotes a change of the file \\("pageSays\\.changed"\\), and the plate is not on the list of such files$`))
})

// ---- The fetch table ------------------------------------------------------------------------------
//
// Every file a plate rests on was fetched, and scripts/plates/fetched.tsv has a row for each: the card,
// what the file is, its address, the time of the request (UTC), its size and its SHA-256. The rule:
//   - a plate with a record, in the pack or held back, has one "rendition" row (the file its picture was
//     cut from), and its record names it by address and hash;
//   - a plate from a file on Wikimedia Commons has one "page" row besides (its file page), named by its
//     record the same way; a plate from a book at the Internet Archive has none, because its page is the
//     record of the book, which the plates of the book share: a "book" row without a card;
//   - a row for a card that has no record is refused;
//   - a row without a card ("-") is a page about a person, a book or a species, and is allowed only while a
//     record or the hand review quotes it (its address under "in") or a record names it as its page; every page
//     quoted or named that way has its row;
//   - a page about a species is a page of Wikispecies, where the last step of a name's tie can rest (the site
//     owner's ruling), and Wikispecies is in the table for nothing else;
//   - no address has a query, but for the picture of a leaf in the Internet Archive's book reader, which
//     has no other address;
//   - no row is a file of thumb.wikimedia.org, and no address is in the table twice.
const COLUMNS = ['card_id', 'what', 'address', 'log_time_utc', 'bytes', 'sha256']
const tableRows = text => {
    const [head, ...lines] = text.replace(/\n$/, '').split('\n')
    assert.deepEqual(head.split('\t'), COLUMNS, 'the first line of fetched.tsv')
    return lines.map(line => Object.fromEntries(line.split('\t').map((value, i) => [COLUMNS[i], value])))
}
const table = tableRows(readFileSync(join(root, 'scripts/plates/fetched.tsv'), 'utf8'))
const fromABook = plate => plate.source?.name === ARCHIVE
/**
 * The addresses of the other pages a record or the hand review quotes, and of the books' records the plates rest on.
 * A note of a record quotes a fetched page as an entry under "read" does (its "quotes", each with "in"): the page of
 * a book that describes the two sexes, for a plate whose female was told by her plumage, is read by that note alone.
 */
const quotedPages = (records, review) => new Set([
    ...[
        ...Object.values(records).flatMap(plate => Object.values(plate.read ?? {}).flat()),
        ...Object.values(records).flatMap(plate => (plate.notes ?? []).flatMap(note => note.quotes ?? [])),
        ...Object.entries(review.artists).filter(([field]) => field !== 'about').flatMap(([, entry]) => entry.read ?? []),
    ].map(entry => entry.in),
    ...Object.values(records).filter(fromABook).map(plate => plate.fetched?.page?.address),
].filter(Boolean))
// Who quotes a page: "read" for a record's own quotes, and the kind of each note that quotes it.
const quotedBy = (records, address) => Object.values(records).flatMap(plate => [
    ...Object.values(plate.read ?? {}).flat().filter(entry => entry.in === address).map(() => 'read'),
    ...notesOf(plate).flatMap(note => (note.quotes ?? []).filter(quote => quote.in === address).map(() => note.kind)),
])
const COMMONS_CATEGORY_PAGE = /^https:\/\/commons\.wikimedia\.org\/wiki\/Category:[^\s?#]+$/
const COMMONS_FILE_PAGE = /^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^\s?#]+$/
const PLAIN_ADDRESS = /^https:\/\/[^\s?#]+$/
const ARCHIVE_MACHINE = /^(?:ia|dn)\d+\.(?:us|ca)\./
const LEAF_PICTURE = /^https:\/\/[\w.-]+\.archive\.org\/BookReader\/BookReaderImages\.php\?id=[\w.-]+&[^\s#]+$/
const WIKISPECIES_PAGE = /^https:\/\/species\.wikimedia\.org\/wiki\/[^\s?#]+$/
// The Internet Archive's own page of a book, at the address under which the file page of a scan at Wikimedia Commons
// links the book (the Archive answers it with its page of the item), and the text of the book's scan as that page links it.
const BOOK_PAGE = /^https:\/\/archive\.org\/stream\/([\w.-]+)(?:\/\1_djvu\.txt)?$/
// The Internet Archive's record of a book (the page of a plate from that book, and a page another record may quote).
const BOOK_RECORD = /^https:\/\/archive\.org\/metadata\/[\w.-]+$/

// The kinds of note that quote the page of another file of Wikimedia Commons: a name written by hand on a file's mount,
// the name a plate's own book gives, a title that was read only in pieces on a file whose own page names no bird, and
// a maker whom the page of another file names. A record with a note of that kind quotes that page under "read"
// as well, for its artist and the year of the artist's death: the note says in the credit where both are from.
// And a name that one category of the page of another file of the same leaf ties (answered on 15 December 2026).
const OTHER_FILE_KINDS = ['name-tie-other-file', 'name-tie-book-other-file', 'name-tie-pieces', 'maker-from-other-file',
    'name-tie-other-file-category']
const readThroughItsNote = (records, address) => Object.values(records)
    .filter(plate => Object.values(plate.read ?? {}).flat().some(entry => entry.in === address))
    .every(plate => (noteOf(plate, 'maker-from-other-file')?.quotes ?? []).some(quote => quote.in === address))
/** What is wrong with a fetch table, held against the records and the hand review; nothing for a table that is whole. */
function tableProblems(rows, records, review) {
    const problems = []
    const quoted = quotedPages(records, review)
    const seen = new Set()
    for (const row of rows) {
        const where = `${row.card_id} ${row.what} ${row.address}`
        if (Object.keys(row).length !== COLUMNS.length || !(PLAIN_ADDRESS.test(row.address) || (row.what === 'rendition' && LEAF_PICTURE.test(row.address)))
            || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(row.log_time_utc) || !/^[1-9]\d*$/.test(row.bytes) || !/^[0-9a-f]{64}$/.test(row.sha256))
            problems.push(`${where}: not a row of an address, a time, a size and a SHA-256`)
        if (/\/\/thumb\.wikimedia\.org\//.test(row.address)) problems.push(`${where}: a file of thumb.wikimedia.org`)
        if (seen.has(row.address)) problems.push(`${where}: the address is in the table twice`)
        seen.add(row.address)
        if ((row.what === 'species') !== WIKISPECIES_PAGE.test(row.address) || (row.what !== 'species' && /\/\/species\.wikimedia\.org\//.test(row.address)))
            problems.push(`${where}: a page about a species is a page of Wikispecies, and Wikispecies is in the table for nothing else`)
        if (row.card_id === '-') {
            if (!['person', 'book', 'species', 'category', 'file'].includes(row.what)) problems.push(`${where}: a row without a card is a person's page, a book's or a species', a category's or another file's`)
            else if (!quoted.has(row.address)) problems.push(`${where}: a page that nothing reads`)
            // The page of a category of Wikimedia Commons and the page of another file are in the table for one thing each: a
            // note on a name that one other page ties quotes them (answered on 14 December 2026). The page of another file is
            // quoted by the kinds of OTHER_FILE_KINDS.
            else if (row.what === 'category' && !(COMMONS_CATEGORY_PAGE.test(row.address) && quotedBy(records, row.address).every(by => by === 'name-tie-page-name')))
                problems.push(`${where}: a category's page is the page of a category of Wikimedia Commons, quoted by a note "name-tie-page-name" and by nothing else`)
            else if (row.what === 'file' && !(COMMONS_FILE_PAGE.test(row.address) && Object.values(records).every(plate => plate.scan?.page !== row.address)
                && quotedBy(records, row.address).every(by => OTHER_FILE_KINDS.includes(by) || (by === 'read' && readThroughItsNote(records, row.address)))))
                problems.push(`${where}: another file's page is a file page of Wikimedia Commons that is no plate's own, quoted by a note ${OTHER_FILE_KINDS.map(kind => `"${kind}"`).join(' or ')} and by nothing else but the record of a plate whose note "maker-from-other-file" quotes it`)
        } else if (!(row.card_id in records)) {
            problems.push(`${where}: a row for card ${row.card_id}, which has no record`)
        } else if (!['page', 'rendition'].includes(row.what)) {
            problems.push(`${where}: a plate's row is its page or its rendition`)
        }
    }
    for (const [id, plate] of Object.entries(records)) {
        for (const what of ['page', 'rendition']) {
            const mine = rows.filter(row => row.card_id === id && row.what === what)
            if (what === 'page' && fromABook(plate)) {
                // The record of the book: one row for all its plates, with the hash this record names.
                const book = rows.filter(row => row.card_id === '-' && row.what === 'book' && row.address === plate.fetched?.page?.address)
                if (mine.length !== 0) problems.push(`${id}: a page row for a plate from a book, whose page is the book's record`)
                if (book.length !== 1) problems.push(`${id}: ${book.length} rows for the record of its book`)
                else if (book[0].sha256 !== plate.fetched.page.sha256) problems.push(`${id}: the record's fetched.page is not the row of its book`)
            } else if (mine.length !== 1) problems.push(`${id}: ${mine.length} ${what} rows`)
            else if (mine[0].address !== plate.fetched?.[what]?.address || mine[0].sha256 !== plate.fetched?.[what]?.sha256)
                problems.push(`${id}: the record's fetched.${what} is not the row`)
        }
    }
    for (const address of quoted)
        if (!rows.some(row => row.address === address && row.what !== 'rendition')) problems.push(`${address}: quoted, and not in the table`)
    // A name that a second book ties (answered on 14 December 2026): the words its note quotes are of a text of that
    // book's scan, which is a row of a book in the table, and of no page of another kind. The import reads no table.
    for (const [id, plate] of Object.entries(records))
        for (const address of new Set((noteOf(plate, 'name-tie-other-book')?.quotes ?? []).map(quote => quote.in)))
            if (rows.some(row => row.address === address) && !rows.some(row => row.address === address && row.card_id === '-' && row.what === 'book'))
                problems.push(`${id}: its note "name-tie-other-book" quotes ${address}, which is no row of a book in the table: the note quotes a text of a second book`)
    // A maker's years that rest on a name (answered on 14 December 2026): the page its note quotes for the heading and
    // the other names is a person's page, which is a row of a person in the table. The import reads no table.
    for (const [id, plate] of Object.entries(records))
        for (const address of new Set((noteOf(plate, 'maker-years-by-name')?.quotes ?? []).filter(quote => /^(?:heading|Alternative names)$/.test(quote.field ?? '')).map(quote => quote.in)))
            if (rows.some(row => row.address === address) && !rows.some(row => row.address === address && row.card_id === '-' && row.what === 'person'))
                problems.push(`${id}: its note "maker-years-by-name" quotes ${address}, which is no row of a person in the table: the note quotes the page of one person`)
    return problems
}

test('every plate has its two rows in the fetch table, and the table has no row it should not have', () => {
    assert.deepEqual(tableProblems(table, everything, decisions), [])
    // Every picture of the pack, by the file on disk and not by the record's word.
    const rowOf = (id, what) => table.filter(row => row.what === what && (what === 'book' ? row.address === everything[id].fetched.page.address : row.card_id === id))
    for (const id of ids) {
        const book = fromABook(everything[id])
        for (const [what, kind] of [['page', book ? 'book' : 'page'], ['rendition', 'rendition']]) {
            const rows = rowOf(id, kind)
            assert.equal(rows.length, 1, `${id}: ${kind} rows`)
            assert.deepEqual({ address: rows[0].address, sha256: rows[0].sha256 }, everything[id].fetched[what], `${id}: ${what}`)
        }
        const [page, rendition] = ['page', 'rendition'].map(what => new URL(everything[id].fetched[what].address))
        if (book) {
            assert.equal(page.host, 'archive.org', id)
            assert.match(rendition.host, /^ia\d+\.us\.archive\.org$/, id)
            // The picture is of the leaf the credit links to.
            const leaf = /\/page\/(n\d+)\/mode\/1up$/.exec(everything[id].scan.page)[1]
            assert.equal(rendition.searchParams.get('page'), `${leaf}_w960.jpg`, `${id}: the picture is not of the leaf the credit links to`)
            assert.equal(`https://archive.org/details/${rendition.searchParams.get('id')}`, everything[id].source.page, id)
        } else {
            assert.equal(page.href, everything[id].scan.page, `${id}: the page that was fetched is the scan's page`)
            assert.equal(page.host, 'commons.wikimedia.org', id)
            assert.equal(rendition.host, 'upload.wikimedia.org', id)
        }
    }
    assert.deepEqual(table.filter(row => row.address.includes('thumb.wikimedia.org')), [])
    // A plate that is held back keeps its rows: the table has rows of held plates exactly while a plate is held back.
    assert.equal(table.some(row => row.card_id in held), Object.keys(held).length > 0, 'the table has no row of a plate that is held back')
    // Every host in the table is one of the two sources', but for one: Wikispecies, for the page of a species that the
    // last step of a name's tie rests on. The Internet Archive serves a book's files from machines of its own, which it
    // names by a number (ia800605.us.archive.org, dn790002.ca.archive.org).
    assert.deepEqual([...new Set(table.map(row => new URL(row.address).host.replace(ARCHIVE_MACHINE, '')))].sort(),
        ['archive.org', 'commons.wikimedia.org', 'species.wikimedia.org', 'upload.wikimedia.org'])
    // A page of Wikispecies is quoted for a bird's name and for nothing else, with a note that says how its words are
    // read, by a plate whose line under "species" says that its tie rests on Wikispecies; the page is the page of the
    // card's scientific name.
    const ofWikispecies = table.filter(row => row.what === 'species')
    assert.ok(ofWikispecies.length > 0, 'no page of Wikispecies is in the table')
    for (const [id, plate] of Object.entries(everything))
        for (const [what, entries] of Object.entries(plate.read))
            for (const entry of entries.filter(quote => /species\.wikimedia\.org/.test(quote.in ?? ''))) {
                assert.equal(what, 'name', `${id}: Wikispecies is quoted for a name, not for read.${what}`)
                assert.ok(entry.note?.trim(), `${id}: a quote of Wikispecies says how its words are read`)
                assert.equal(entry.in, speciesPageAsked(plate), `${id}: the page of the card's species`)
                assert.match(decisions.species[id]?.why ?? '', /rests on Wikispecies/, `${id}: the line under "species" says that the tie rests on Wikispecies`)
                assert.ok(ofWikispecies.some(row => row.address === entry.in), `${id}: ${entry.in} is no row of the table`)
            }
    // A note of a record quotes Wikispecies for one thing: how a name is tied, by the list of names on the page of the
    // card's own species (the import holds the note to that page; this holds the page to being a row).
    for (const [id, plate] of Object.entries(everything))
        for (const note of notesOf(plate))
            for (const quote of (note.quotes ?? []).filter(entry => /species\.wikimedia\.org/.test(entry.in ?? ''))) {
                assert.ok(['name-tie-list', 'name-tie-unlettered', 'name-tie-older', 'name-tie-page-name', 'name-tie-book-list'].includes(note.kind) || note === raceByAnOlderName(plate),
                    `${id}: Wikispecies is quoted by a note on how a name is tied, not by the note ${note.kind}`)
                assert.equal(quote.in, speciesPageAsked(plate), `${id}: the page of the card's species`)
                assert.ok(ofWikispecies.some(row => row.address === quote.in), `${id}: ${quote.in} is no row of the table`)
            }
    for (const [id, line] of Object.entries(decisions.species))
        if (/rests on Wikispecies/.test(line.why ?? ''))
            assert.ok(everything[id].read.name.some(entry => WIKISPECIES_PAGE.test(entry.in ?? '')), `${id}: the line rests on Wikispecies, and the record quotes no page of it`)
})

test('a fetch table that breaks the rule is told apart', () => {
    const anyone = ids.find(id => !fromABook(everything[id]))
    const FROM_A_BOOK = ids.find(id => fromABook(everything[id]))
    const row = what => table.find(entry => entry.card_id === anyone && entry.what === what)
    const dropped = Object.keys(decisions.drop).find(id => !(id in everything))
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
        // A page of Wikispecies: the page of a species, quoted, and nothing else of that host.
        ['a page of Wikispecies that nothing reads', [...table, { ...table.find(entry => entry.what === 'species'), address: 'https://species.wikimedia.org/wiki/Passer_domesticus' }],
            /species https:\/\/species\.wikimedia\.org\/wiki\/Passer_domesticus: a page that nothing reads/],
        ['a page of Wikispecies as a person\'s page', table.map(entry => entry.what === 'species' ? { ...entry, what: 'person' } : entry),
            /a page about a species is a page of Wikispecies, and Wikispecies is in the table for nothing else/],
        ['a page of another host as the page of a species', table.map(entry => entry.what === 'species' ? { ...entry, address: 'https://en.wikipedia.org/wiki/New_Holland_honeyeater' } : entry),
            /a page about a species is a page of Wikispecies, and Wikispecies is in the table for nothing else/],
        ['the page of Wikispecies taken out while a record quotes it', table.filter(entry => entry.what !== 'species'), /species\.wikimedia\.org\/wiki\/\w+: quoted, and not in the table/],
        // A plate from a book at the Internet Archive.
        ['a book\'s record taken out while a plate rests on it', table.filter(entry => entry.address !== everything[FROM_A_BOOK].fetched.page.address),
            new RegExp(`^${FROM_A_BOOK}: 0 rows for the record of its book$`, 'm')],
        ['a book\'s record with another hash than the plate\'s record names',
            table.map(entry => entry.address === everything[FROM_A_BOOK].fetched.page.address ? { ...entry, sha256: '0'.repeat(64) } : entry),
            new RegExp(`^${FROM_A_BOOK}: the record's fetched\\.page is not the row of its book$`, 'm')],
        ['a page row of its own for a plate from a book', [...table, { ...row('page'), card_id: FROM_A_BOOK, address: everything[FROM_A_BOOK].scan.page }],
            new RegExp(`^${FROM_A_BOOK}: a page row for a plate from a book`, 'm')],
        ['a plate from a book without the picture of its leaf', table.filter(entry => !(entry.card_id === FROM_A_BOOK && entry.what === 'rendition')),
            new RegExp(`^${FROM_A_BOOK}: 0 rendition rows$`, 'm')],
        ['a query on an address that is not the picture of a leaf',
            table.map(entry => entry.address === everything[FROM_A_BOOK].fetched.page.address ? { ...entry, address: `${entry.address}?callback=x` } : entry),
            /not a row of an address/],
    ]
    for (const [what, rows, message] of broken)
        assert.match(tableProblems(rows, everything, decisions).join('\n'), message, what)
    // A page that a note alone quotes (a book's description of the two sexes, for a plate whose female was told by
    // her plumage): the note reads its row, without the note nothing does, and without the row the note quotes a
    // page the table lacks.
    const bookText = { ...row('page'), card_id: '-', what: 'book', address: 'https://archive.org/stream/abookofbirds00made/abookofbirds00made_djvu.txt' }
    const noted = { ...everything, [anyone]: { ...everything[anyone], notes: [{ kind: 'sex-from-plumage', figure: 'a brown bird', quotes: [{ in: bookText.address, words: 'The female is brown.' }] }] } }
    assert.deepEqual(tableProblems(table, everything, decisions), [], 'the table as it is')
    assert.deepEqual(tableProblems([...table, bookText], noted, decisions), [], 'a page that a note quotes')
    assert.match(tableProblems([...table, bookText], everything, decisions).join('\n'), /abookofbirds00made_djvu\.txt: a page that nothing reads/, 'the same page without the note')
    assert.match(tableProblems(table, noted, decisions).join('\n'), /abookofbirds00made_djvu\.txt: quoted, and not in the table/, 'the note without the page\'s row')
    // The page of a category of Wikimedia Commons and the page of another file (answered on 14 December 2026): each is
    // a row without a card that a note on a name that one other page ties quotes, and is in the table for nothing else.
    const category = { ...row('page'), card_id: '-', what: 'category', address: 'https://commons.wikimedia.org/wiki/Category:Ardea_minor_(illustrations)' }
    const file = { ...row('page'), card_id: '-', what: 'file', address: 'https://commons.wikimedia.org/wiki/File:A_made-up_file_of_another_print.jpg' }
    const withNotes = (...notes) => ({ ...everything, [anyone]: { ...everything[anyone], notes } })
    const byCategories = { kind: 'name-tie-page-name', name: 'Ardea minor', quotes: [{ field: 'category', words: 'Ardea minor (illustrations)' }, { in: category.address, words: 'Ardea minor' }] }
    const byAnotherFile = { kind: 'name-tie-other-file', name: 'Ardea minor', quotes: [{ in: file.address, words: 'Ardea minor' }] }
    assert.deepEqual(tableProblems([...table, category, file], withNotes(byCategories, byAnotherFile), decisions), [], 'the two pages, each quoted by its note')
    for (const [what, rows, records, message] of [
        ['a category\'s page that nothing reads', [...table, category], everything, /Category:Ardea_minor_\(illustrations\): a page that nothing reads/],
        ['another file\'s page that nothing reads', [...table, file], everything, /File:A_made-up_file_of_another_print\.jpg: a page that nothing reads/],
        ['a category\'s page that another note quotes', [...table, category], withNotes({ kind: 'sex-from-plumage', figure: 'a brown bird', quotes: [{ in: category.address, words: 'brown' }] }),
            /a category's page is the page of a category of Wikimedia Commons, quoted by a note "name-tie-page-name" and by nothing else/],
        ['a page of another kind as a category\'s page', [...table, { ...category, address: file.address }], withNotes({ ...byCategories, quotes: [{ in: file.address, words: 'Ardea minor' }] }),
            /a category's page is the page of a category of Wikimedia Commons, quoted by a note "name-tie-page-name" and by nothing else/],
        ['another file\'s page that the other kind of note quotes', [...table, file], withNotes({ ...byCategories, quotes: [{ in: file.address, words: 'Ardea minor' }] }),
            /another file's page is a file page of Wikimedia Commons that is no plate's own, quoted by a note "name-tie-other-file" or "name-tie-book-other-file" or "name-tie-pieces" or "maker-from-other-file" or "name-tie-other-file-category" and by nothing else but the record of a plate whose note "maker-from-other-file" quotes it/],
        ['another file\'s page that a record quotes for its artist without the note that says so', [...table, file], (() => {
            const records = structuredClone(everything)
            records[anyone].read.artist = [...(records[anyone].read.artist ?? []), { in: file.address, words: 'Ann Example (1815–1890)' }]
            return records
        })(), /another file's page is a file page of Wikimedia Commons that is no plate's own, quoted by a note .* and by nothing else but the record of a plate whose note "maker-from-other-file" quotes it/],
        ['a plate\'s own page as another file\'s page', table.map(entry => entry === row('page') ? { ...entry, card_id: '-', what: 'file' } : entry),
            withNotes({ ...byAnotherFile, quotes: [{ in: row('page').address, words: 'Ardea minor' }] }), /another file's page is a file page of Wikimedia Commons that is no plate's own/],
        ['the category\'s page taken out while the note quotes it', [...table, file], withNotes(byCategories, byAnotherFile), /Category:Ardea_minor_\(illustrations\): quoted, and not in the table/],
        ['a row without a card that is none of the five', [...table, { ...category, what: 'tie' }], withNotes(byCategories), /a row without a card is a person's page, a book's or a species', a category's or another file's/],
    ])
        assert.match(tableProblems(rows, records, decisions).join('\n'), message, what)
    // An older name on a print from a book (answered on 14 December 2026): its note quotes the page of another file too,
    // and without the page's row the note quotes a page the table lacks.
    const byTheBookAndAnotherFile = { kind: 'name-tie-book-other-file', name: 'Wilsons Bittern', book: 'Ardea minor', quotes: [{ in: file.address, field: 'Old Latin name', words: 'Ardea minor' }] }
    assert.deepEqual(tableProblems([...table, file], withNotes(byTheBookAndAnotherFile), decisions), [], 'the page of another file, quoted by a note on the name a book gives')
    assert.match(tableProblems(table, withNotes(byTheBookAndAnotherFile), decisions).join('\n'), /File:A_made-up_file_of_another_print\.jpg: quoted, and not in the table/,
        'a note on the name a book gives that quotes a page that is no row of the table')
    // A title that was read only in pieces (answered on 14 December 2026): its note quotes the page of another file too,
    // and without the page's row the note quotes a page the table lacks.
    const inPieces = { kind: 'name-tie-pieces', readings: ['AR[D]EA MINOR', 'AR[D]EA MINOR'], pieces: ['AR', 'EA MINOR'],
        quotes: [{ in: file.address, field: 'Description', words: 'Ardea minor' }, { in: file.address, field: 'Source', words: 'A Made-Up Journal, vol. 1' }] }
    assert.deepEqual(tableProblems([...table, file], withNotes(inPieces), decisions), [], 'the page of another file, quoted by a note on a title that was read only in pieces')
    assert.match(tableProblems(table, withNotes(inPieces), decisions).join('\n'), /File:A_made-up_file_of_another_print\.jpg: quoted, and not in the table/,
        'a note on a title read in pieces that quotes a page that is no row of the table')
    // A maker whom the page of another file names (answered on 14 December 2026): its note quotes that page, and the
    // record quotes it under "read" for its artist too. Without the page's row both quote a page the table lacks.
    const byAnotherFilesAuthor = { kind: 'maker-from-other-file', readings: ['[?]', '[?][?] [?].'],
        quotes: [{ in: file.address, field: 'Author', words: 'Ann Example (1815–1890)' }, { in: file.address, field: 'Source', words: 'A Made-Up Journal, vol. 1' }] }
    const namedThere = structuredClone(withNotes(byAnotherFilesAuthor))
    namedThere[anyone].read.artist = [...(namedThere[anyone].read.artist ?? []), { in: file.address, words: 'Ann Example (1815–1890)' }]
    assert.deepEqual(tableProblems([...table, file], namedThere, decisions), [], 'the page of another file, quoted by a note on the maker it names and by the record for its artist')
    assert.match(tableProblems(table, namedThere, decisions).join('\n'), /File:A_made-up_file_of_another_print\.jpg: quoted, and not in the table/,
        'a note on a maker whom another file\'s page names that quotes a page that is no row of the table')
    // A name that one category of the page of another file of the same leaf ties (answered on 15 December 2026): its note
    // quotes that page, and without the page's row the note quotes a page the table lacks.
    const byACategoryOfAnotherFile = { kind: 'name-tie-other-file-category', name: 'Wilsons Bittern', readings: ['WILSONS BITTERN.', 'WILSONS BITTERN.'],
        quotes: [{ in: file.address, field: 'Source', words: 'Source book page: https://archive.org/stream/abookofbirds00made/abookofbirds00made#page/n12/mode/1up' },
            { in: file.address, field: 'category', words: 'Ardea minor' }] }
    assert.deepEqual(tableProblems([...table, file], withNotes(byACategoryOfAnotherFile), decisions), [], 'the page of another file, quoted by a note on a name that one of its categories ties')
    assert.match(tableProblems(table, withNotes(byACategoryOfAnotherFile), decisions).join('\n'), /File:A_made-up_file_of_another_print\.jpg: quoted, and not in the table/,
        'a note on a name that a category of another file\'s page ties that quotes a page that is no row of the table')
    // A name that a second book ties (answered on 14 December 2026): its note quotes a text of that book, a row of a
    // book; without the row the note quotes a page the table lacks, and a row of another kind is no text of a book.
    const byASecondBook = { kind: 'name-tie-other-book', name: 'Ardea minor', older: 'Ardea lentiginosus', quotes: [{ in: bookText.address, words: 'ARDEA MINOR, Wils.' }] }
    assert.deepEqual(tableProblems([...table, bookText], withNotes(byASecondBook), decisions), [], 'the text of a second book, quoted by a note on a name that it ties')
    assert.match(tableProblems(table, withNotes(byASecondBook), decisions).join('\n'), /abookofbirds00made_djvu\.txt: quoted, and not in the table/,
        'a note on a name that a second book ties that quotes a text that is no row of the table')
    assert.match(tableProblems([...table, { ...bookText, what: 'person' }], withNotes(byASecondBook), decisions).join('\n'),
        new RegExp(`^${anyone}: its note "name-tie-other-book" quotes https://archive\\.org/stream/abookofbirds00made/abookofbirds00made_djvu\\.txt, which is no row of a book in the table`, 'm'),
        'a note on a name that a second book ties that quotes a row of another kind')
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
            // Another fetched page: one of Wikimedia Commons, the text of the scan of a book at the Internet Archive, the
            // Archive's own page of a book with the text of its scan as that page links it (BOOK_PAGE), the Archive's record
            // of a book (BOOK_RECORD: a file of Wikimedia Commons that is a leaf of that book quotes its year from it), or
            // the page that Wikispecies has for a species (which the test of the fetch table holds to a bird's name).
            assert.ok(entry.in === undefined || /^https:\/\/commons\.wikimedia\.org\/wiki\/[^?#]+$/.test(entry.in)
                || /^https:\/\/(?:ia|dn)\d+\.(?:us|ca)\.archive\.org\/\d+\/items\/([\w.-]+)\/\1_[\w.]+$/.test(entry.in)
                || BOOK_PAGE.test(entry.in) || BOOK_RECORD.test(entry.in) || WIKISPECIES_PAGE.test(entry.in), `${id}: ${entry.in}`)
            // Words printed on the plate itself are read on its picture, so they name no page.
            assert.ok(entry.on === undefined || (entry.on === 'plate' && entry.in === undefined), `${id}: "on"`)
        }
        // What a record stands on: a ground, with what the ground rests on ("evidence"), or, where it claims no ground,
        // its licence alone. Such a record is read here as the import reads it: no evidence and no year of death is
        // asked of it, and its licence is held to the record's quoted words below, as every licence is. A record with
        // neither stands on nothing, and a ground without its evidence rests on nothing that was read.
        const onALicenceAlone = plate.ground === undefined && plate.licence !== undefined
        assert.ok(plate.ground !== undefined || plate.licence !== undefined, `${id}: a record with neither a ground nor a licence stands on nothing`)
        assert.ok(onALicenceAlone || (plate.evidence !== null && typeof plate.evidence === 'object'),
            `${id}: a record with a ground has its "evidence", what the ground rests on`)
        // They are quoted for a plate from a book, which the survey did not read. A file of Wikimedia Commons has them
        // only where it was found later by the bird's name, for the lettering that says who drew the print, or that
        // nobody is named, and for the name the print is lettered with; and, on the ground that rests on the year of
        // publication as it was read (died-by-1955), for the year the plate itself prints.
        const lettered = Object.entries(plate.read).filter(([, entries]) => entries.some(entry => entry.on === 'plate')).map(([what]) => what)
        const mayBeLettered = ['artist', 'name', ...(plate.ground === 'died-by-1955' ? ['date'] : [])]
        if (!fromABook(plate))
            assert.ok(lettered.length === 0 || (foundByName.includes(id) && lettered.every(what => mayBeLettered.includes(what))),
                `${id}: words read on the plate, for ${lettered.join(' and ')}`)
        // Each name of the credit: its last word is in the words quoted for the artist.
        const artistWords = plain(wordsOf(plate, 'artist').join(' | '))
        // A plate whose own lettering names nobody says so in these words (the site owner's ruling of 5 December 2026): its record
        // quotes the lettering that was read on the plate, and stands on a ground that asks for no artist.
        const notNamed = plate.artist === 'artist not named'
        if (notNamed) assert.ok(plate.ground !== 'artist' && plate.read.artist.some(entry => entry.on === 'plate' && entry.words),
            `${id}: a credit that names no artist quotes the plate's lettering and does not stand on the artist ground`)
        const names = notNamed ? [] : plate.artist.split(/, | and /).map(name => name.trim().split(' ').pop())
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

        if (DIED_BY_A_YEAR.includes(plate.ground)) {
            const last = plate.read.died.filter(entry => entry.who === plate.evidence.last)
            assert.equal(last.length, 1, `${id}: ${plate.evidence.last}`)
            assert.ok(last[0].died === plate.evidence.died && last[0].words.includes(String(plate.evidence.died)), `${id}: the year of death`)
            // Whom of them the credit's line names is the next test's. Nobody a record has a year for died less
            // than 100 years ago, whether that line counts them or not; on the ground of the two years, later than 1955.
            const diedBy = plate.ground === 'artist' ? ARTIST_DIED_BY : PAINTER_DIED_BY
            for (const entry of plate.read.died) {
                assert.ok(entry.who?.trim() && Number.isInteger(entry.died) && entry.words.includes(String(entry.died)), `${id}: ${entry.who}`)
                assert.ok(entry.died <= diedBy, `${id}: ${entry.who} died in ${entry.died}, later than ${diedBy}`)
            }
            // Where the page links the names to life dates, those are the people, one quote each.
            if (['linked', 'printed'].includes(plate.evidence.names))
                assert.deepEqual(plate.read.died.map(entry => [entry.who, entry.died]), plate.pageSays.people, id)
            // Where the names are those the plate prints, its line is quoted: for a plate from a book it is the line the
            // record keeps as the source's, and a file of Wikimedia Commons keeps its page's artist field there.
            if (plate.evidence.names === 'printed')
                assert.ok(plate.read.artist.some(entry => entry.on === 'plate' && (!fromABook(plate) || entry.words === plate.pageSays.artist)), `${id}: the plate's line`)
            // The ground of the two years: the year of publication is a year or a span that ends before 1929, each of
            // the two years says where it was read, and who else the plate prints is named with no year made up.
            if (plate.ground === 'died-by-1955') {
                assert.match(plate.date, /^(?:\d{4}–)?\d{4}$/, `${id}: the year of publication`)
                assert.ok(plate.evidence.latest === Number(plate.date.slice(-4)) && plate.evidence.latest < PUBLISHED_BEFORE, `${id}: published before ${PUBLISHED_BEFORE}`)
                for (const entry of [...plate.read.died, ...plate.read.date])
                    assert.ok(entry.field?.trim() || entry.in?.trim() || entry.on === 'plate', `${id}: where "${entry.words}" was read`)
                for (const other of plate.evidence.others ?? [])
                    assert.ok(other.who?.trim() && other.what?.trim() && other.died === 'year not read'
                        && plate.read.artist.some(entry => entry.on === 'plate' && plain(entry.words).includes(plain(other.who.split(' ').pop()))), `${id}: ${other.who}`)
            } else assert.equal(plate.evidence.others, undefined, `${id}: "evidence.others" is for the ground died-by-1955`)
        } else if (plate.evidence?.painter) {
            const { who, died } = plate.evidence.painter
            assert.ok(plate.read.died.some(entry => entry.who === who && entry.died === died && entry.words.includes(String(died))), `${id}: ${who}`)
        } else {
            assert.equal(plate.read.died, undefined, `${id}: a year of death that the credit does not show`)
        }
        if (plate.ground === 'us-before-1929' && fromABook(plate))
            assert.match(wordsOf(plate, 'publishedIn').join(' | '), /New York|Philadelphia|Washington|Boston/, `${id}: where the book was published`)
        if (plate.scan.by !== undefined) {
            assert.ok(wordsOf(plate, 'scanBy').some(words => words.includes(plate.scan.by)), `${id}: "${plate.scan.by}" is not in the words quoted`)
            if (plate.scan.cite !== undefined)
                assert.ok(wordsOf(plate, 'scanBy').some(words => words.includes(plate.scan.cite)), `${id}: the citation`)
        }
        for (const species of plate.also ?? [])
            assert.ok(wordsOf(plate, 'also').some(words => plain(words).includes(plain(species))), `${id}: ${species}`)
        // The licence, and whom it asks to be named: both in the page's words.
        if (plate.licence !== undefined) {
            // A record that rests on its licence alone: the licence is a listed one, with the address of its text, and
            // names whom it asks to be named, each of which the words quoted are then held to.
            if (onALicenceAlone) {
                const listed = LICENCES[titleOf(plate.licence)]
                assert.ok(listed !== undefined && plate.licence.url === listed.url, `${id}: a record that rests on a licence alone names a listed licence with the address of its text`)
                assert.ok(plate.licence.author?.trim(), `${id}: a record that rests on a licence alone names whom its licence asks to be named`)
            }
            // Every passage quoted for the licence states it: one that named a port would be another licence.
            assert.ok(wordsOf(plate, 'licence').length > 0 && wordsOf(plate, 'licence').every(words => LICENCES[titleOf(plate.licence)].states.test(words)),
                `${id}: ${titleOf(plate.licence)} is not what each of ${JSON.stringify(wordsOf(plate, 'licence'))} states`)
            assert.ok(wordsOf(plate, 'licenceAuthor').some(words => words.includes(plate.licence.author)),
                `${id}: "${plate.licence.author}" is not in the words quoted`)
        } else {
            assert.deepEqual([plate.read.licence, plate.read.licenceAuthor], [undefined, undefined], `${id}: words for a licence the record does not have`)
        }
    }
})

// The line about the artist ground names the one who drew the plate. It named the author of the Southern
// Rough-Winged Swallow's book, Richard Bowdler Sharpe, who died in 1909, under a plate that its credit says Claude
// W. Wyatt drew, who died in 1900: the line then counted everyone a record had a year of death for.
test('the line about the artist ground names who died last of those the credit says drew the plate', () => {
    const anotherThanTheLastOfAll = [], countsEveryone = []
    for (const [id, plate] of Object.entries(everything)) {
        if (plate.ground !== 'artist') continue
        const people = plate.read.died.map(entry => [entry.who, entry.died])
        const names = drewThePlate(plate.artist)
        // Everyone the credit names as having drawn the plate has a year of death that was read.
        for (const name of names ?? [])
            assert.ok(people.some(([who]) => who === name), `${id}: no year of death was read for ${name}, whom the credit names`)
        if (!names) countsEveryone.push(id)
        const named = lineNames(plate.artist, people)
        assert.deepEqual([plate.evidence.last, plate.evidence.died], named,
            `${id}: the line names ${plate.evidence.last} (${plate.evidence.died}), and the one who died last of those who drew the plate is ${named?.join(', ')}`)
        // The ground holds for the one the line names, by the record's own year.
        assert.ok(named[1] <= ARTIST_DIED_BY, `${id}: ${named[0]} died in ${named[1]}, less than 100 years ago`)
        // And the site's file says the same.
        if (id in manifest) assert.deepEqual([manifest[id].last, manifest[id].died], named, `${id}: the line of the credit the site shows`)
        const ofAll = people.reduce((last, person) => person[1] > last[1] ? person : last)
        if (ofAll[0] !== named[0]) anotherThanTheLastOfAll.push(id)
    }
    // One plate's record has a year for someone who died later than the one who drew the plate: the author of its book.
    // A second such plate fails here, so that its line is looked at, and is then named here with why.
    assert.deepEqual(anotherThanTheLastOfAll, ['681'], 'the plates whose line names another than the last to die of everyone their record has a year for')
    assert.deepEqual([manifest['681'].artist, manifest['681'].last, manifest['681'].died], ['Claude W. Wyatt', 'Claude W. Wyatt', 1900])
    // His year is still in the record, as it was read.
    assert.deepEqual(everything['681'].read.died.map(entry => [entry.who, entry.died]), [['Claude W. Wyatt', 1900], ['Richard Bowdler Sharpe', 1909]])
    // Only a credit that ends "and others" does not say who drew its plate, on this ground: the six plates of Nederlandsche Vogelen.
    assert.deepEqual(countsEveryone.map(id => everything[id].artist), Array(6).fill('Cornelius Nozeman, Christiaan Andreas Sepp and others'))

    // The rule itself, on made-up people.
    const people = [['A. Painter', 1850], ['B. Engraver', 1880], ['C. Author', 1901]]
    assert.deepEqual(lineNames('A. Painter', people), ['A. Painter', 1850])
    assert.deepEqual(lineNames('A. Painter and B. Engraver', people), ['B. Engraver', 1880])
    assert.deepEqual(lineNames('A. Painter, B. Engraver and C. Author', people), ['C. Author', 1901])
    assert.deepEqual(lineNames('A. Painter, B. Engraver and others', people), ['C. Author', 1901])
    assert.deepEqual(lineNames('artist not named', people), ['C. Author', 1901])
    assert.equal(lineNames('D. Nobody', people), undefined)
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
        // The reason rests on the page's own words, on the licence the page states, or on what a look at the cut showed.
        // A plate held for the licence its page states may quote the page for it as well.
        assert.equal([entry.licence ?? entry.words, entry.seen].filter(basis => basis?.trim()).length, 1,
            `${id}: the page's words or its licence, or what was seen on the cut, and not both`)
        // What was seen stands in the reason. It is a look at a cut, so the plate is from a book, or it is what is to be
        // looked at again on a plate that the pack's files hold, whatever its source.
        if (entry.seen) assert.ok(entry.why.includes(entry.seen) && (fromABook(everything[id]) || LOOKED_AT_AGAIN.test(entry.why)), `${id}: what was seen is not in the reason`)
        if (LOOKED_AT_AGAIN.test(entry.why)) assert.ok(entry.seen?.trim(), `${id}: a plate that is to be looked at again says what is to be looked at ("seen")`)
        if (entry.licence) assert.ok(everything[id].pageSays.licence.split(' | ').includes(entry.licence), `${id}: ${entry.licence} is not a tag of the page`)
    }
    // The pack is what is left: counted, not typed.
    assert.equal(ids.length, Object.keys(everything).length - Object.keys(held).length)
    // A page that states a licence that asks for credit: that licence, and no other, is in the record
    // and in the credit. No page of the pack states one with NC or ND.
    for (const [id, plate] of Object.entries(plates)) {
        const statement = plate.pageSays.licence ?? ''
        const stated = statement.match(/CC-BY[\w.-]*/g) ?? []
        assert.deepEqual(stated, plate.licence ? [titleOf(plate.licence).replaceAll(' ', '-')] : [], `${id}: the licence its page states`)
        assert.equal(manifest[id].licence !== undefined, stated.length > 0, `${id}: the credit and the page`)
        assert.doesNotMatch(statement, /\b(?:NC|ND)\b|NonCommercial|NoDeriv/i, `${id}: NC or ND`)
    }
})

// A page may name more people than the one who drew the plate: an engraver, a lithographer or the
// book's author. Every name has to be accounted for, and the import holds a record to that by what
// the record says of itself ("one", "linked", "review"). Where the record says the hand review
// accounts for the names, the review has to say so too, and where the review has an entry for a
// plate, the record has to follow it: the same people, with the same years, and the same one of
// them in the credit's line (lineNames(), above).
test('on the artist ground, a record that rests on the hand review agrees with it', () => {
    let reviewed = 0
    for (const [id, plate] of Object.entries(everything)) {
        if (plate.ground !== 'artist') continue
        const entry = decisions.credit[id]?.last ? decisions.credit[id] : decisions.artists[plate.pageSays.artist]
        const cites = plate.evidence.read.includes('scripts/plates/decisions.json')
        assert.equal(cites, Boolean(entry) && plate.source.name === COMMONS,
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
        assert.deepEqual(lineNames(entry.artist, entry.read.map(person => [person.who, person.died])), [entry.last, entry.died], field)
        for (const person of entry.read) assert.ok(person.died <= ARTIST_DIED_BY, `${field}: ${person.who} died in ${person.died}`)
    }
})

// The page of a scan can name more people than made the plate: a library's list of everyone who worked on
// the book, the book's author beside its illustrator. Where the hand review words the first line of a credit
// or its work, with the reason, the record shows that line and that work, and not the page's whole list.
const wordedProblems = records => Object.entries(decisions.credit).flatMap(([id, entry]) => {
    const plate = records[id]
    if (!plate) return [`${id}: the hand review words the credit of a plate that has no record`]
    return [plate.bird === entry.bird ? [] : [`${id}: the hand review's entry is for ${entry.bird}`],
        entry.why?.trim() ? [] : [`${id}: the hand review's entry gives no reason`],
        ...['artist', 'work'].map(name => entry[name] === undefined || plate[name] === entry[name] ? []
            : [`${id} ${plate.bird}: the record shows ${JSON.stringify(plate[name])} as its ${name}, and the hand review words it ${JSON.stringify(entry[name])}`])].flat()
})

test('where the hand review words a credit, the record shows those words', () => {
    assert.deepEqual(wordedProblems(everything), [])
    const worded = Object.values(decisions.credit).filter(entry => entry.artist !== undefined)
    assert.ok(worded.length > 10, 'the hand review words no credit')

    // The Boat-Billed Heron's page lists six people of the book in its Author field, and the plate prints who
    // drew it: the credit names that one. With the field's six names back in the record, this fails.
    const HERON = '615'
    assert.equal(decisions.credit[HERON].artist, 'Charles Reuben Ryley')
    assert.match(everything[HERON].pageSays.artist, /^Edwards, Sydenham; .*Ryley, Charles Reuben; .*Stone, Sarah$/)
    const changed = change => { const records = structuredClone(everything); change(records); return wordedProblems(records).join('\n') }
    assert.match(changed(records => { records[HERON].artist = 'Sydenham Edwards, Philip Reinagle, Charles Reuben Ryley, George Shaw, William Skelton and Sarah Stone' }),
        /^615 Boat-Billed Heron: the record shows "Sydenham Edwards, .* and Sarah Stone" as its artist, and the hand review words it "Charles Reuben Ryley"$/)
    assert.match(changed(records => { delete records[HERON] }), /^615: the hand review words the credit of a plate that has no record$/)
})

// The project notes say which corrected credits are of files that were found by the bird's name. They gave a number
// that was one short, twice, because nothing held it. The sentence has no number now: it names each such plate by its
// bird and its card, and this holds the names to the hand review, in both directions.
const NAMED_AS_CORRECTED = /Some of the corrected credits are of files that were found by the bird's name: ([^.]+)\./
const correctedProblems = (notes, credit = decisions.credit) => {
    const said = notes.replace(/\s+/g, ' ').match(NAMED_AS_CORRECTED)
    if (!said) return ['CLAUDE.md no longer has the sentence that names the corrected credits of files found by the bird\'s name']
    const corrected = Object.keys(credit).filter(id => foundByName.includes(id))
    const named = [...said[1].matchAll(/\(card (\d+)\)/g)].map(match => match[1])
    return [...corrected.filter(id => !said[1].includes(`the ${everything[id].bird}'s (card ${id})`))
        .map(id => `CLAUDE.md does not name the ${everything[id].bird}'s (card ${id}) among the corrected credits of files found by the bird's name`),
    ...named.filter(id => !corrected.includes(id))
        .map(id => `CLAUDE.md names card ${id} among the corrected credits of files found by the bird's name, and the hand review corrects no such credit`)]
}

test('the project notes name every corrected credit of a file found by the bird\'s name, and no other', () => {
    const notes = read('CLAUDE.md')
    assert.deepEqual(correctedProblems(notes), [])
    assert.ok(Object.keys(decisions.credit).some(id => foundByName.includes(id)), 'the hand review corrects no credit of a file found by the bird\'s name')

    // The sentence as it was, with a number and without the names; a name left out; a card that is none.
    const sentence = notes.replace(/\s+/g, ' ').match(NAMED_AS_CORRECTED)[0]
    const withSentence = other => notes.replace(/\s+/g, ' ').replace(sentence, other)
    assert.match(correctedProblems(withSentence('Two corrected credits are of files that were found by the bird\'s name.')).join('\n'),
        /^CLAUDE\.md no longer has the sentence that names the corrected credits/)
    assert.match(correctedProblems(withSentence(sentence.replace('the Moltoni\'s Warbler\'s (card 168), ', ''))).join('\n'),
        /^CLAUDE\.md does not name the Moltoni's Warbler's \(card 168\) among the corrected credits of files found by the bird's name$/)
    assert.match(correctedProblems(withSentence(sentence.replace('(card 168)', '(card 168) and the Toco Toucan\'s (card 692)'))).join('\n'),
        /^CLAUDE\.md names card 692 among the corrected credits of files found by the bird's name, and the hand review corrects no such credit$/)
    // A credit that the review corrects later is asked for by the same sentence.
    const [later] = foundByName.filter(id => !(id in decisions.credit))
    assert.match(correctedProblems(notes, { ...decisions.credit, [later]: { bird: everything[later].bird } }).join('\n'),
        new RegExp(`^CLAUDE\\.md does not name the .* \\(card ${later}\\) among the corrected credits`))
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

// Which bird a plate shows is the first thing it shows. A plate from a book is tied to its card by the name it
// prints, quoted under "read.name". Old books print old names, so for some plates those words hold neither the
// card's English name nor its scientific name. Each of those has a line under "species" in decisions.json that says
// which name ties it to the bird and where that name stands, and the line is held to the record here: where it says
// that a name is quoted, the record quotes words of a text that is in the fetch table (check-fetched.py finds them
// there); where it names an entry of Wikidata, that is the entry scripts/species/wikidata.json has for the card's
// scientific name. Whether the old name is a name of the bird is for a reader; that the tie is written down, and
// where, is what this holds.
const speciesLines = Object.fromEntries(Object.entries(decisions.species).filter(([id]) => id !== 'about'))
const printsItsCard = plate => {
    const printed = plain((plate.read.name ?? []).filter(entry => entry.on === 'plate').map(entry => entry.words).join(' | '))
    const hyphenless = text => plain(text).replaceAll('-', ' ')
    return [plate.bird, plate.scientific].some(name => printed.includes(plain(name)) || hyphenless(printed).includes(hyphenless(name)))
}
const speciesProblems = (records, lines, rows) => {
    const found = []
    const needs = Object.keys(records).filter(id => fromABook(records[id]) && !printsItsCard(records[id]))
    // What ties such a plate is written down in a line under "species", or quoted piece by piece in a note of the
    // record that says how the name is tied (the import holds the note to its form); a plate can have both. A note
    // on an older name that the page of another file ties is such a note (answered on 14 December 2026): no text of
    // a book or of Wikispecies has both names of such a plate, so no line could quote one. A note on a name that a
    // second book ties (answered on 14 December 2026) is none: such a plate keeps its line under "species", which
    // says what the tie rests on as the note does, and the note says it in the plate's credit.
    for (const id of needs)
        if (!(id in lines) && !tieOf(records[id]) && !noteOf(records[id], 'name-tie-book-other-file')) found.push(`${id}: the plate prints neither name of its card, and "species" has no line for it and the record no note on how its name is tied`)
    for (const id of Object.keys(lines).filter(id => fromABook(records[id] ?? {}))) {
        const [plate, line] = [records[id], lines[id]]
        if (!needs.includes(id)) found.push(`${id}: a line for a plate that prints a name of its card`)
        if (line.bird !== plate.bird) found.push(`${id}: the line is for ${line.bird}`)
        if (!line.why?.includes(plate.scientific)) found.push(`${id}: the line does not name the card's scientific name`)
        const fromAText = (plate.read.name ?? []).filter(entry => entry.in !== undefined)
        if (/quoted under read\.name/.test(line.why) !== fromAText.length > 0)
            found.push(`${id}: the line says that a name is quoted under read.name exactly where the record quotes one from a text`)
        for (const entry of fromAText)
            if (!rows.some(row => row.address === entry.in && ['book', 'species'].includes(row.what))) found.push(`${id}: ${entry.in} is not a text of the fetch table`)
        // The words a record gives as the plate's own are the plate's, and a remark about them stands beside them.
        for (const entry of plate.read.name ?? [])
            if (entry.on === 'plate' && /[()]/.test(entry.words) && /\b(gutter|scan|page)\b/.test(entry.words)) found.push(`${id}: a remark inside the plate's words`)
    }
    return found
}

test('a plate from a book that prints neither name of its card has a line that says what ties it to the bird', () => {
    assert.deepEqual(speciesProblems(everything, speciesLines, table), [])
    const lines = Object.keys(speciesLines).filter(id => fromABook(everything[id]))
    assert.ok(lines.length > 0 && lines.length < Object.values(everything).filter(fromABook).length, 'some plates print their card\'s name, some do not')
    assert.ok(lines.some(id => everything[id].read.name.some(entry => entry.in !== undefined)), 'no line rests on a quote from a text')

    // A line that names an entry of Wikidata names the entry of the card's species.
    const wikidata = json('scripts/species/wikidata.json').items
    const named = Object.entries(speciesLines).flatMap(([id, line]) => [...line.why.matchAll(/Wikidata \((Q\d+)\)/g)].map(([, item]) => [id, item]))
    assert.ok(named.length > 0)
    for (const [id, item] of named)
        assert.ok(wikidata[item]?.taxa.includes(everything[id].scientific), `${id}: ${item} is not Wikidata's entry for ${everything[id].scientific}`)

    // The numbers the folder's README gives for these lines are counted here.
    const said = read('scripts/plates/README.md').replace(/\s+/g, ' ')
        .match(/Where they hold neither \((\d+) of the plates from books that have a record: .*? For (\d+) of them the name is not on the plate, .*? Of the lines, (\d+) also say that Wikidata/)
    assert.ok(said, 'scripts/plates/README.md no longer has the paragraph about the names the plates print')
    assert.deepEqual(said.slice(1).map(Number), [lines.length,
        lines.filter(id => everything[id].read.name.some(entry => entry.in !== undefined)).length, new Set(named.map(([id]) => id)).size])
    // The project notes give the first two of them too.
    const noted = read('CLAUDE.md').replace(/\s+/g, ' ')
        .match(/scientific name \((\d+) of the plates from books that have a record\), .*? for (\d+) of them the record quotes that name under `read\.name`/)
    assert.ok(noted, 'CLAUDE.md no longer has the sentences about the names the plates print')
    assert.deepEqual(noted.slice(1).map(Number), said.slice(1, 3).map(Number), 'CLAUDE.md')

    // And the rule can fail: a line taken out, a quote taken out, a quote from a file that is not in the table, a
    // line for a plate that needs none, and a remark put into the plate's words.
    const withQuote = lines.find(id => everything[id].read.name.some(entry => entry.in !== undefined))
    const without = id => Object.fromEntries(Object.entries(speciesLines).filter(([key]) => key !== id))
    assert.match(speciesProblems(everything, without(withQuote), table).join('\n'), new RegExp(`^${withQuote}: the plate prints neither name of its card`))
    // A note on how the name is tied stands where the line stood: without the line and with the note nothing is
    // missing, and a note of another kind is no such note.
    const withANote = kind => { const records = structuredClone(everything); records[withQuote].notes = [{ kind }]; return records }
    assert.deepEqual(speciesProblems(withANote('name-tie-list'), without(withQuote), table), [])
    assert.deepEqual(speciesProblems(withANote('name-tie-book'), speciesLines, table), [])
    assert.deepEqual(speciesProblems(withANote('name-tie-book-other-file'), without(withQuote), table), [])
    assert.match(speciesProblems(withANote('scan-cuts-figure'), without(withQuote), table).join('\n'), new RegExp(`^${withQuote}: the plate prints neither name of its card`))
    const unquoted = structuredClone(everything)
    unquoted[withQuote].read.name = unquoted[withQuote].read.name.filter(entry => entry.in === undefined)
    assert.match(speciesProblems(unquoted, speciesLines, table).join('\n'), new RegExp(`^${withQuote}: the line says that a name is quoted under read\\.name exactly where`))
    const elsewhere = structuredClone(everything)
    elsewhere[withQuote].read.name.find(entry => entry.in !== undefined).in = 'https://archive.org/stream/another/another_djvu.txt'
    assert.match(speciesProblems(elsewhere, speciesLines, table).join('\n'), /another_djvu\.txt is not a text of the fetch table/)
    const named_ = Object.keys(everything).find(id => fromABook(everything[id]) && printsItsCard(everything[id]))
    assert.match(speciesProblems(everything, { ...speciesLines, [named_]: { bird: everything[named_].bird, why: everything[named_].scientific } }, table).join('\n'),
        new RegExp(`^${named_}: a line for a plate that prints a name of its card`))
    const remarked = structuredClone(everything)
    remarked[withQuote].read.name.find(entry => entry.on === 'plate').words += ' (the Latin line is in the gutter)'
    assert.match(speciesProblems(remarked, speciesLines, table).join('\n'), new RegExp(`^${withQuote}: a remark inside the plate's words`))
})

// A record quotes the page's words for what it shows, and those words can say who made the
// picture: "a color illustration by Edward Lear (1812-1888)". A person a record's own quotes name
// that way, with life dates, is an artist of the plate by the page's own words, so the record has
// to have their year of death ("read.died"), which the ground then holds to its 100 years. Card 692
// was credited to the author of its book for want of this: its record quoted that sentence for the
// book's title and had a year for John Gould alone. What the check cannot see: a maker the page names in
// words the record does not quote, or without life dates.
const MADE_BY = /\b(?:illustrat(?:ion|ed)|drawn|drawing|painted|painting|lithograph(?:ed)?|engrav(?:ed|ing)|artwork)\s+(?:\p{L}+\s+){0,3}?by\s+([^()]{3,60}?)\s*\(\s*(\d{4})\s*[-\u2013]+\s*(\d{4})\s*\)/giu
const surname = name => name.trim().split(/\s+/).pop().replace(/[^\p{L}]/gu, '').toLowerCase()
const madeByWithoutAYear = plate => {
    const withAYear = (plate.read?.died ?? []).map(person => [surname(person.who), person.died])
    const found = []
    for (const entries of Object.values(plate.read ?? {}))
        for (const { words = '' } of entries)
            for (const [, name, , died] of words.matchAll(MADE_BY))
                if (!withAYear.some(([who, year]) => who === surname(name) && year === Number(died)))
                    found.push(`${name.trim()} (died ${died})`)
    return [...new Set(found)]
}

test('a person a record quotes as the maker of the picture, with life dates, has a year of death in that record', () => {
    const open = Object.entries(everything).map(([id, plate]) => [id, madeByWithoutAYear(plate)]).filter(([, people]) => people.length)
    assert.deepEqual(open, [], 'quoted as the maker of the picture and not in "read.died"')
    // The check reads the records: some of them do quote a maker that way.
    const quoted = Object.values(everything).filter(plate =>
        Object.values(plate.read ?? {}).some(entries => entries.some(({ words = '' }) => words.match(MADE_BY))))
    assert.ok(quoted.length > 0, 'no record quotes a maker with life dates: the check reads nothing')
    // And it can fail: the record of card 692 as it was, with the illustrator quoted and not counted.
    const toucan = structuredClone(everything['692'])
    assert.deepEqual(madeByWithoutAYear(toucan), [])
    toucan.read.died = toucan.read.died.filter(person => person.who !== 'Edward Lear')
    assert.deepEqual(madeByWithoutAYear(toucan), ['Edward Lear (died 1888)'])
    // The credit of that plate names the illustrator, and so does the line about its ground: he drew it.
    assert.equal(manifest['692'].artist, 'Edward Lear')
    assert.deepEqual([manifest['692'].last, manifest['692'].died], ['Edward Lear', 1888])
})

// The review dropped files of Wikimedia Commons. A bird it dropped can still get a plate from another
// scan or another book, and then the hand review says, under "again", why the reason for the drop
// does not hold for it, or that it holds again and the plate is held back.
const again = Object.fromEntries(Object.entries(decisions.again).filter(([id]) => id !== 'about'))

test('no plate the review left out is shipped, and every one left out says why', () => {
    for (const [id, entry] of Object.entries(decisions.drop)) {
        assert.ok(entry.why?.trim().length > 20, `${id} ${entry.bird}: no reason`)
        if (id in again) continue
        assert.equal(everything[id], undefined, `${id} ${entry.bird} is in decisions.json's drop list and has a record`)
        assert.equal(manifest[id], undefined, `${id} ${entry.bird} is in decisions.json's drop list and in the credits`)
    }
})

/** Whether a plate is held back for the reason the review dropped its bird's first file for: held back, and not to be looked at again. */
const heldForTheDrop = (id, lines = held) => id in lines && !/^The plate is to be looked at again\./.test(lines[id].why)

// Every file the review dropped was one of Wikimedia Commons, and the record of a bird it dropped is not of that file.
// It is of a leaf of a book at the Internet Archive, or of another file of Wikimedia Commons than the dropped one.
// Which file was dropped is known in one of two ways. For a card whose record was the dropped file until another
// print took its place, the first import's list has the file (LEFT_THE_FIRST_IMPORT), and the card's line under
// "drop" names it in brackets. For a card whose dropped file was never the card's record, the card's line under
// "drop" has the file's name under `file`: the review's words name no file, and three of its lines name another
// file in brackets than the one that was dropped (an untouched scan that exists). Such a card is none of the first
// import's. The file was dropped for this card: where another bird leads on it, it can be that bird's plate, as
// the file that was dropped for the New Zealand Scaup (card 533) is the Blue Duck's (card 524).
const PICTURE_FILE = /\.(?:jpe?g|png|tiff?|gif)$/i
const anotherScanProblems = (id, bird, plate, dropLine, left = LEFT_THE_FIRST_IMPORT, firstImport = FIRST_IMPORT) => {
    if (plate.source.name === ARCHIVE) return []
    const was = left.find(entry => entry.id === id)
    if (was) {
        return [
            ...(plate.scan.file === was.kept.file ? [`${id} ${bird}: the record is of the file that was dropped`] : []),
            ...(dropLine.why.includes(`(${was.kept.file})`) ? [] : [`${id} ${bird}: the line under "drop" does not name the file that was dropped`]),
        ]
    }
    if (firstImport.includes(id)) return [`${id} ${bird}: not another scan: the card is one of the first import, whose record was the file that was dropped`]
    const file = dropLine.file
    if (typeof file !== 'string' || !PICTURE_FILE.test(file)) return [`${id} ${bird}: not another scan: the line under "drop" does not name the file that was dropped, under \`file\``]
    return plate.scan.file === file ? [`${id} ${bird}: the record is of the file that was dropped`] : []
}

test('a bird the review dropped has a record only for another scan, and the hand review says why that one is taken', () => {
    assert.ok(Object.keys(again).length > 0)
    for (const [id, entry] of Object.entries(again)) {
        assert.ok(id in decisions.drop, `${id}: under "again" and not under "drop"`)
        assert.equal(entry.bird, decisions.drop[id].bird, id)
        assert.ok(entry.why?.trim().length > 20, `${id} ${entry.bird}: no reason`)
        assert.ok(everything[id], `${id} ${entry.bird}: under "again" and without a record`)
        // The record is not of the file that the review dropped (above).
        assert.deepEqual(anotherScanProblems(id, entry.bird, everything[id], decisions.drop[id]), [])
        // "Held back for that" is said of the plates that are, and of no other.
        assert.equal(/held back for that/.test(entry.why), heldForTheDrop(id), `${id} ${entry.bird}: held back, or not`)
    }
    // A plate of the pack that is held back to be looked at again, by its one line, is not held back for what the
    // review dropped the bird's first file for: its line under "again" stays as it reads while the plate is in the
    // pack. A plate that is held back for any other reason has to say so there.
    const inPack = Object.keys(again).find(id => !(id in held))
    assert.ok(inPack, 'no bird the review dropped has a plate in the pack')
    assert.equal(heldForTheDrop(inPack), false)
    assert.equal(heldForTheDrop(inPack, { ...held, [inPack]: { why: 'The plate is to be looked at again. Its cut at the wing.', seen: 'Its cut at the wing.' } }), false)
    assert.equal(heldForTheDrop(inPack, { ...held, [inPack]: { why: 'The cut loses the bird.' } }), true)
    assert.equal(heldForTheDrop(inPack, { ...held, [inPack]: { why: 'It was said once that the plate is to be looked at again.' } }), true)
    // A file that a line under "drop" names as the dropped one is not the file of that card's record, with a line
    // under "again" or without one.
    for (const [id, entry] of Object.entries(decisions.drop)) {
        if (!('file' in entry)) continue
        assert.match(entry.file, PICTURE_FILE, `${id} ${entry.bird}: the line under "drop" names no picture file under \`file\``)
        assert.notEqual(everything[id]?.scan.file, entry.file, `${id} ${entry.bird}: the record is of the file that the review dropped`)
    }
    // The rule is tried on a made-up record of a card whose dropped file was never a record of the pack: the
    // Black-Necked Stilt's (card 39), whose line names the survey's file of the bird.
    const stilt = decisions.drop['39']
    assert.match(stilt.file ?? '', PICTURE_FILE, 'the line of card 39 under "drop" names the file that was dropped')
    assert.ok(!FIRST_IMPORT.includes('39') && !LEFT_THE_FIRST_IMPORT.some(entry => entry.id === '39'), 'card 39 was no card of the first import')
    const commons = file => ({ source: { name: 'Wikimedia Commons' }, scan: { file } })
    // another file of Wikimedia Commons than the dropped one passes, and so does a leaf of a book
    assert.deepEqual(anotherScanProblems('39', stilt.bird, commons('Another print of the bird.tif'), stilt), [])
    assert.deepEqual(anotherScanProblems('39', stilt.bird, { source: { name: ARCHIVE }, scan: {} }, { why: stilt.why }), [])
    // a record of the dropped file itself
    assert.deepEqual(anotherScanProblems('39', stilt.bird, commons(stilt.file), stilt), ['39 Black-Necked Stilt: the record is of the file that was dropped'])
    // a line under "drop" that names no file, or something that is no picture file
    assert.deepEqual(anotherScanProblems('39', stilt.bird, commons('Another print of the bird.tif'), { bird: stilt.bird, why: stilt.why }),
        ['39 Black-Necked Stilt: not another scan: the line under "drop" does not name the file that was dropped, under `file`'])
    assert.match(anotherScanProblems('39', stilt.bird, commons('Another print of the bird.tif'), { ...stilt, file: 'the plate the stilt shares with an avocet' }).join('\n'),
        /does not name the file that was dropped, under `file`$/)
    // a card of the first import cannot come in this way: its record was the dropped file, and the list of the plates that left says so
    assert.match(anotherScanProblems('39', stilt.bird, commons('Another print of the bird.tif'), stilt, LEFT_THE_FIRST_IMPORT, [...FIRST_IMPORT, '39']).join('\n'),
        /not another scan: the card is one of the first import/)
    // and a card that left the first import is held as before: by the file the first import had, named in brackets
    const vulture = LEFT_THE_FIRST_IMPORT.find(entry => entry.id === '32')
    assert.deepEqual(anotherScanProblems('32', 'Black Vulture', commons(vulture.kept.file), decisions.drop['32']), ['32 Black Vulture: the record is of the file that was dropped'])
    assert.deepEqual(anotherScanProblems('32', 'Black Vulture', commons('Another print.tif'), { why: 'Not the card\'s plate.' }),
        ['32 Black Vulture: the line under "drop" does not name the file that was dropped'])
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
    // The list of the picture files that are offered under a ShareAlike licence, as the import wrote it.
    shareAlike: readFileSync(join(folder, 'out/cards/birds-plates', SHARE_ALIKE_LIST), 'utf8'),
    // The cards' pictures: the folder also holds the folder of the larger pictures.
    pictures: Object.fromEntries(readdirSync(join(folder, 'out/cards/birds-plates')).filter(name => name.endsWith('.webp'))
        .map(name => [name, readFileSync(join(folder, 'out/cards/birds-plates', name))])),
})

// The painted scenes that were brought in, as decisions.json lists them: a record of the pack that says
// it was edited passes the import only beside its row there.
const scenesOf = records => ({ plates: decisions.scenes.plates.filter(row => row.state === 'in' && String(row.card) in records) })

/**
 * Runs the import on these records in a folder of their own; `pictures` is where their pictures are,
 * `heldBack` the plates its list of plates that are held back names, and `scenes` its list of painted
 * scenes (the rows the committed list has for these records, where nothing else is given).
 */
async function runImport(records, { pictures = packDir, mode = ['--list'], heldBack = {}, scenes = scenesOf(records) } = {}) {
    const folder = mkdtempSync(join(tmpdir(), 'plates-'))
    try {
        writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: records }))
        writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: heldBack, scenes }))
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
        // The list of the picture files that are offered under a ShareAlike licence, which it writes beside the pictures.
        'share-alike.txt', 'src/assets/cards/birds-plates/share-alike.txt',
        // Named in its own notes as what cuts a picture, and as what edits one after the cut. The import runs
        // neither: the one thing it runs is above.
        'scripts/plates/cut-plate.py', 'scripts/plates/style/plate_style.py',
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
// And of the plates from books at the Internet Archive: one whose artists are those the plate prints (two of them),
// one of the ground that rests on the year of printing alone, one published in the United States whose book's
// record states that it is in the public domain, and one whose book's record holds nothing about rights but a
// copyright notice of long ago.
const PRINTED = some(plate => plate.ground === 'artist' && plate.evidence.names === 'printed' && plate.pageSays.people.length > 1)
const BY_1849 = some(plate => plate.ground === 'printed-by-1849')
const US_BOOK = some(plate => plate.ground === 'us-before-1929' && fromABook(plate) && plate.pageSays.licence !== undefined)
const NOTICE = some(plate => plate.pageSays.rights === 'notice')
// One plate of the pack rests on a record that says nothing about rights at all (the Orange-Breasted Bunting's, on
// the ground that it was in print by 1849). The rule for such a record is shown on a plate that was published in the
// United States, the plate with a notice, made into one. (That its record does hold words about rights is what
// check-fetched.py finds, in the fetched file; the import reads no fetched file.)
const noRightsAtAll = plate => {
    plate.pageSays.rights = 'none'
    delete plate.pageSays.copyrightNotice
}
const NO_RIGHTS = NOTICE
// A plate from a book whose record says that the library knows of no copyright issue, which is no statement that the
// plate is in the public domain, and one whose book gives the bird a name that was first given to another bird.
const KNOWS_OF_NO_ISSUE = 'No Known Copyright Issues'
const NO_ISSUE = some(plate => fromABook(plate) && plate.pageSays.licence === KNOWS_OF_NO_ISSUE)
const OTHERS_NAME = some(plate => plate.nameOfAnother !== undefined)
// The quotes of that name: where the plate or its own book gives it, and where another text says whose it was first.
const ownBook = plate => entry => entry.on === 'plate' || entry.in === undefined || entry.in.includes(`/items/${plate.source.page.split('/').pop()}/`)
const givesTheName = plate => entry => entry.words.toLowerCase().includes(plate.nameOfAnother.toLowerCase())
const withNoRights = change => changed(NOTICE, plate => {
    noRightsAtAll(plate)
    change(plate)
})
// The plate whose record has a year of death for the author of its book as well as for the one who drew it, and
// whose author died later (the Southern Rough-Winged Swallow's).
const SWALLOW = '681'
const TURNED = some(plate => plate.cut?.turn)
// A file of Wikimedia Commons with one version whose record quotes no row of the file's embedded data, to say of it that
// the file was changed after the scan was made; and one whose record quotes a row that names a holder of a copyright.
const ONE_VERSION = some(plate => plate.source.name === COMMONS && plate.pageSays.versions === undefined && plate.pageSays.embedded === undefined
    && plate.licence === undefined)
const COPYRIGHT_ROW = /copyright|\(c\)|©|rights reserved|usage terms/i
const WITH_A_COPYRIGHT_ROW = some(plate => Object.entries(plate.pageSays.embedded ?? {}).some(([name, value]) => COPYRIGHT_ROW.test(name) || COPYRIGHT_ROW.test(value)))
const twoVersions = change => changed(ONE_VERSION, plate => { plate.pageSays.versions = 2; change(plate.pageSays) })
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
    ['no ground', changed(ONE, plate => delete plate.ground), /"ground": None is none of artist, before-1870, us-before-1929, old-publication, printed-by-1849, cc0, died-by-1955/],
    ['a ground nobody decided', changed(ONE, plate => { plate.ground = 'old' }), /"ground": 'old' is none of/],
    ['no word on where the evidence was read', changed(ONE, plate => delete plate.evidence.read), /"evidence\.read"/],

    // 'artist': the one the credit's line names died more than 100 years ago, and the line names who died last of those who drew the plate.
    ['artist: no year of death', changed(ONE, plate => delete plate.evidence.died), /"evidence\.last" and "evidence\.died": who of the artists died last, and the year/],
    ['artist: nobody named as the last to die', changed(ONE, plate => delete plate.evidence.last), /"evidence\.last" and "evidence\.died"/],
    ['artist: died in 1926', changed(ONE, plate => { plate.evidence.died = 1926 }), /"evidence\.died": .+ died in 1926, less than 100 years ago/],
    ['artist: nothing on how the names are accounted for', changed(ONE, plate => delete plate.evidence.names), /"evidence\.names": how every name the source gives is accounted for/],
    ['artist: the source names nobody', changed(REVIEWED, plate => { plate.pageSays.artist = '' }), /"pageSays\.artist": who the source names as the artist/],
    ['artist: "one", but the source names someone else as well',
        changed(ONE, plate => { plate.pageSays.artist += '; Engraver, A. N.' }), /"evidence\.names": the source names '.+; Engraver, A\. N\.' as the artist, which is not simply/],
    ['artist: "one", but the credit prints another name than the source', changed(ONE, plate => { plate.artist = 'Somebody Else' }), /"evidence\.names"/],
    ['artist: "one", but the record has the life dates of a second person',
        changed(ONE, plate => { plate.pageSays.people = [[plate.evidence.last, plate.evidence.died], ['Engraver, A. N.', 1836]] }),
        /"pageSays\.people": the record has life dates of more than .+, and "evidence\.names" says that the source names one artist/],
    ['artist: "one", but the life dates in the record are someone else\'s',
        changed(ONE, plate => { plate.pageSays.people = [['Engraver, A. N.', 1836]] }), /"pageSays\.people": the record has life dates of more than/],
    ['artist: "linked", but the life dates are not in the record', changed(LINKED, plate => delete plate.pageSays.people),
        /"pageSays\.people": the life dates of everyone in/],
    ['artist: "linked", but one of the names has no life dates', changed(LINKED, plate => plate.pageSays.people.pop()), /"pageSays\.people"/],
    ['artist: "linked", but the one counted is not the one who died last',
        changed(LINKED, plate => { plate.pageSays.people[0][1] = 1700; plate.pageSays.people[1][1] = 1800; plate.evidence.died = 1700; plate.evidence.last = plate.pageSays.people[0][0] }),
        /"evidence\.last" and "evidence\.died": not the one who died last of those the line counts in "pageSays\.people"/],
    // The credit of the Black Skimmer's plate ends "and others": it does not say who drew the plate, so the line counts
    // everyone the page names, and the last of the two the credit does name is not enough.
    ['artist: a credit that ends "and others", and the line names the last to die of the two it names',
        changed('30', plate => { plate.evidence.last = 'Cornelius Nozeman'; plate.evidence.died = 1786 }),
        /30 Black Skimmer: "evidence\.last" and "evidence\.died": not the one who died last of those the line counts in "pageSays\.people"/],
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

    // 'printed-by-1849': in print by 1849, so the artist cannot have died after 1955. It rests on one year, read from the volume.
    ['printed-by-1849: printed in 1850', changed(BY_1849, plate => { plate.date = '1850'; plate.evidence.latest = 1850 }), /"evidence\.latest": printed in 1850, not by 1849/],
    ['printed-by-1849: a span of years', changed(BY_1849, plate => { plate.date = '1838–1849'; plate.evidence.latest = 1849 }),
        /"date": the one year the plate was in print, from the volume's title page/],
    ['printed-by-1849: "c. 1840" is not a year that was read', changed(BY_1849, plate => { plate.date = 'c. 1840'; plate.evidence.latest = 1840 }),
        /"date": the one year the plate was in print/],
    ['printed-by-1849: the year of the evidence is not the year of the date', changed(BY_1849, plate => { plate.evidence.latest -= 1 }),
        /"evidence\.latest": \d+ is not the latest year of/],
    ['printed-by-1849: nothing on where the year was read', changed(BY_1849, plate => delete plate.read.date), /"read\.date": the words of a fetched page that state it/],

    // 'artist', where the names are those the plate itself prints.
    ['artist, printed: nobody with a year of death', changed(PRINTED, plate => delete plate.pageSays.people),
        /"pageSays\.people": everyone the plate prints as its artist, each with the year of death/],
    ['artist, printed: one of the two has no year of death quoted',
        changed(PRINTED, plate => { plate.read.died = plate.read.died.filter(person => person.who === plate.evidence.last) }),
        /"read\.died": one entry for each person in "pageSays\.people", and for nobody else/],
    ['artist, printed: the plate\'s line is not quoted from the plate', changed(PRINTED, plate => { for (const entry of plate.read.artist) delete entry.on }),
        /"read\.artist": the line the plate prints, marked "on": "plate"/],
    ['artist, printed: the one counted is not the one who died last', changed(PRINTED, plate => {
        const first = plate.pageSays.people.find(person => person[0] !== plate.evidence.last)
        plate.evidence.last = first[0]
        plate.evidence.died = first[1]
    }), /"evidence\.last" and "evidence\.died": not the one who died last of those the line counts in "pageSays\.people"/],
    ['artist, printed: one of the two died in 1926', changed(PRINTED, plate => {
        plate.pageSays.people.find(person => person[0] === plate.evidence.last)[1] = 1926
        plate.read.died.find(person => person.who === plate.evidence.last).died = 1926
        plate.evidence.died = 1926
    }), /died in 1926, less than 100 years ago/],
    ['words "on" something that is not the plate', changed(PRINTED, plate => { plate.read.name[0].on = 'the page before' }),
        /"read\.name": "on" says that the words are printed on the plate, and is "plate" or left out/],

    // A book whose record states no rights: the plate stands on the years that were read.
    ['no rights, and a statement of rights beside it', withNoRights(plate => { plate.pageSays.licence = 'NOT_IN_COPYRIGHT' }),
        /"pageSays\.rights": "none" where the source's record states no rights, "notice" where all it says of rights is a copyright notice, and then no "pageSays\.licence"/],
    ['a notice, and a statement of rights beside it', changed(NOTICE, plate => { plate.pageSays.licence = 'NOT_IN_COPYRIGHT' }),
        /"pageSays\.rights": "none" where the source's record states no rights, "notice" where/],
    ['rights that are something else than none or a notice', withNoRights(plate => { plate.pageSays.rights = 'unknown' }), /"pageSays\.rights": "none" where/],
    ['no rights, on a ground that rests on the source\'s word', withNoRights(plate => {
        plate.ground = 'before-1870'
        delete plate.evidence.publishedIn
    }), /"pageSays\.rights": the source states no rights, and the ground before-1870 rests on what the source says/],
    ['neither a statement of rights nor the word that there is none', withNoRights(plate => delete plate.pageSays.rights),
        /"pageSays\.licence": the source's own statement that the plate is in the public domain \(or "pageSays\.rights": "none" where its record states no rights at all, "notice" where it holds a copyright notice and nothing else about rights\)/],
    ['a page of Wikimedia Commons said to state no rights', changed(ONE, plate => {
        delete plate.pageSays.licence
        plate.pageSays.rights = 'none'
    }), /"pageSays\.rights": for the record of a book; a page of Wikimedia Commons states the plate's rights in "pageSays\.licence"/],

    // A book whose record says "No Known Copyright Issues": the library that scanned the book knows of no issue. That
    // neither opens nor shuts a plate (the site owner's ruling). The words are recorded as what the record says, and
    // no ground rests on them: a plate stands on a year that was read, as this one does on the year of its printing,
    // and a record whose only ground would be those words is refused, on either ground that rests on the source's
    // word and with no ground at all. Words that are nearly those are no statement the import knows.
    ['the words that no copyright issue is known, on the ground of an old publication', changed(NO_ISSUE, plate => { plate.ground = 'old-publication' }),
        /"pageSays\.licence": "No Known Copyright Issues" is not the source's own statement that the plate is in the public domain, and no ground rests on it: the ground old-publication rests on what the source says/],
    ['the words that no copyright issue is known, on the ground of a plate made before 1870', changed(NO_ISSUE, plate => { plate.ground = 'before-1870' }),
        /"pageSays\.licence": "No Known Copyright Issues" is not the source's own statement that the plate is in the public domain, and no ground rests on it: the ground before-1870 rests on what the source says/],
    ['the words that no copyright issue is known, and no ground', changed(NO_ISSUE, plate => delete plate.ground),
        /"pageSays\.licence": the source's own statement that the plate is in the public domain[^\n]*\n[^\n]*"ground": None is none of artist, before-1870/],
    ['words that are nearly those', changed(NO_ISSUE, plate => { plate.pageSays.licence = 'No known copyright restrictions' }),
        /"pageSays\.licence": the source's own statement that the plate is in the public domain/],
    ['those words on a page of Wikimedia Commons', changed(ONE, plate => { plate.pageSays.licence = KNOWS_OF_NO_ISSUE }),
        /"pageSays\.licence": the source's own statement that the plate is in the public domain/],

    // A name that the plate's book gives the bird and that was first given to another bird ("nameOfAnother"): the
    // credit says so, so the record quotes the name twice, where the plate or its own book gives it and where
    // another fetched text says whose it was first, with a note that says how those words are read.
    ['a name of another bird that is empty', changed(OTHERS_NAME, plate => { plate.nameOfAnother = ' ' }),
        /"nameOfAnother": the name the plate or its book gives the bird and that was first given to another bird/],
    ['a name of another bird that the plate and its book do not give', changed(OTHERS_NAME, plate => {
        plate.read.name = plate.read.name.filter(entry => !(ownBook(plate)(entry) && givesTheName(plate)(entry)))
    }), /"read\.name": the words of the plate or of its own book that give the name in "nameOfAnother"/],
    ['a name of another bird that no other text is quoted for', changed(OTHERS_NAME, plate => {
        plate.read.name = plate.read.name.filter(entry => ownBook(plate)(entry) || !givesTheName(plate)(entry))
    }), /"read\.name": the words of another fetched text that say the name in "nameOfAnother" was first given to another bird, with a "note" that says how they are read/],
    ['a name of another bird whose other text has no note', changed(OTHERS_NAME, plate => {
        for (const entry of plate.read.name) if (!ownBook(plate)(entry)) delete entry.note
    }), /"read\.name": the words of another fetched text that say the name in "nameOfAnother" was first given to another bird, with a "note" that says how they are read/],
    ['another name than the quoted one', changed(OTHERS_NAME, plate => { plate.nameOfAnother = 'Phalacrocorax madeupensis' }),
        /"read\.name": the words of the plate or of its own book that give the name in "nameOfAnother"[^\n]*\n[^\n]*"read\.name": the words of another fetched text/],

    // A book whose record holds a copyright notice and nothing else about rights: the notice is quoted, with its
    // year, and it is taken only where it cannot matter, beside publication in the United States before 1929.
    ['a notice that is not quoted', changed(NOTICE, plate => delete plate.pageSays.copyrightNotice),
        /"pageSays\.copyrightNotice": the copyright notice the record of the book holds, as \{"field": \.\.\., "words": \.\.\., "year": \.\.\.\}/],
    ['a notice quoted without its field', changed(NOTICE, plate => delete plate.pageSays.copyrightNotice.field), /"pageSays\.copyrightNotice": the copyright notice the record of the book holds/],
    ['a notice quoted beside the word that the record states no rights', changed(NOTICE, plate => { plate.pageSays.rights = 'none' }),
        /"pageSays\.copyrightNotice": a copyright notice goes with "pageSays\.rights": "notice"/],
    ['words that are no copyright notice', changed(NOTICE, plate => { plate.pageSays.copyrightNotice.words = 'Includes index, 1855' }),
        /"pageSays\.copyrightNotice": the words quoted are a copyright notice and give the year in "year"/],
    ['a notice whose words give another year', changed(NOTICE, plate => { plate.pageSays.copyrightNotice.year -= 1 }),
        /"pageSays\.copyrightNotice": the words quoted are a copyright notice and give the year in "year"/],
    ['a notice of 1930', changed(NOTICE, plate => { plate.pageSays.copyrightNotice = { field: 'description', words: 'Copyright 1930 by Ben Example', year: 1930 } }),
        /"pageSays\.copyrightNotice": a copyright of 1930, which is not before 1929/],
    ['a notice beside a ground that does not rest on publication in the United States', changed(BY_1849, plate => {
        delete plate.pageSays.licence
        delete plate.pageSays.licenceField
        plate.pageSays.rights = 'notice'
        plate.pageSays.copyrightNotice = { field: 'description', words: 'Copyright 1838 by Ben Example', year: 1838 }
    }), /"pageSays\.copyrightNotice": a copyright notice is taken beside the ground us-before-1929 only, where a copyright of a year before 1929 has run out; beside printed-by-1849 it is for the site owner to rule on/],

    // What a credit shows is in the words its record quotes for it, and a plate from a book quotes the name the
    // plate prints and, on the ground of publication in the United States, the place the record of the book names.
    ['a book published in the United States, with nothing quoted for the place', changed(US_BOOK, plate => delete plate.read.publishedIn),
        /"read\.publishedIn": the words of the record of the book that name where it was published, a place in the United States/],
    ['a book said to be published in the United States, whose quoted words say London',
        changed(US_BOOK, plate => { for (const entry of plate.read.publishedIn) entry.words = 'London : Published by the author' }),
        /"read\.publishedIn": the words of the record of the book that name where it was published, a place in the United States/],
    ['a book without the name its plate prints', changed(US_BOOK, plate => delete plate.read.name), /"read\.name": the name the plate prints for its bird, marked "on": "plate"/],
    ['a book whose name is quoted from a text only', changed(US_BOOK, plate => { for (const entry of plate.read.name) delete entry.on }),
        /"read\.name": the name the plate prints for its bird, marked "on": "plate"/],
    ['an artist\'s line that names nobody of the credit', changed(PRINTED, plate => { for (const entry of plate.read.artist) entry.words = 'Drawn from nature and on stone by nobody the credit names' }),
        /"read\.artist": the words quoted do not name .+, whom the credit names/],
    ['a date whose quoted words hold no year', changed(BY_1849, plate => { for (const entry of plate.read.date) entry.words = 'Paris, chez Levrault' }),
        /"read\.date": the words quoted do not give \d{4}, which the credit shows/],
    ['a date whose quoted words hold no year, on the ground of publication in the United States',
        changed(US_BOOK, plate => { for (const entry of plate.read.date) entry.words = 'New York : published by the author' }),
        /"read\.date": the words quoted do not give \d{4}, which the credit shows/],
    ['a title that the quoted words do not hold', changed(US_BOOK, plate => { plate.work = 'Another Book of Birds' }), /"read\.work": the words quoted do not hold the title the credit shows/],
    ['a library that the quoted words do not name', changed(US_BOOK, plate => { plate.scan.by = 'Another Library' }), /"read\.scanBy": the words quoted do not hold "scan\.by", which the credit shows/],
    // A credit that says "artist not named" (the site owner's ruling of 5 December 2026): only where the record quotes the lettering
    // that was read on the plate, and not on the ground that rests on the artist.
    ['artist not named, on a record that quotes no lettering of its plate', changed(BEFORE_1870, plate => { plate.artist = 'artist not named' }),
        /"read\.artist": a credit that says "artist not named" quotes the lettering that was read on the plate, marked "on": "plate"/],
    ['artist not named, on a plate from a book whose quote is not marked as read on the plate',
        changed(BY_1849, plate => { plate.artist = 'artist not named'; for (const entry of plate.read.artist) delete entry.on }),
        /"read\.artist": a credit that says "artist not named" quotes the lettering that was read on the plate, marked "on": "plate"/],
    ['artist not named, beside the ground that rests on the artist', changed(PRINTED, plate => { plate.artist = 'artist not named' }),
        /"ground": a plate whose credit says "artist not named" cannot stand on the artist ground/],

    // A painter who is known to have died less than 100 years ago, beside a ground that rests on a year.
    ['a painter without a year of death', changed(NO_RIGHTS, plate => { plate.evidence.painter = { who: 'Louis Agassiz Fuertes' } }),
        /"evidence\.painter": who painted the plate and the year of death, as \{"who": \.\.\., "died": \.\.\.\}/],
    ['a painter whose year of death nothing is quoted for', changed(NO_RIGHTS, plate => { plate.evidence.painter = { who: 'Louis Agassiz Fuertes', died: 1927 } }),
        /"read\.died": the words of a fetched page that state it/],
    ['a painter whose quoted words give another year', changed(NO_RIGHTS, plate => {
        plate.evidence.painter = { who: 'Louis Agassiz Fuertes', died: 1927 }
        plate.read.died = [{ who: 'Louis Agassiz Fuertes', died: 1927, field: 'creator', words: 'Fuertes, Louis Agassiz, 1874-1926' }]
    }), /"read\.died": the words that give the year in "evidence\.painter" for that person/],
    ['a painter beside the artist ground', changed(PRINTED, plate => { plate.evidence.painter = { who: plate.evidence.last, died: plate.evidence.died } }),
        /"evidence\.painter": the artist ground has "evidence\.last" and "evidence\.died" for this/],
    ['a year of death quoted beside a year ground that names no painter', changed(NO_RIGHTS, plate => {
        plate.read.died = [{ who: 'Louis Agassiz Fuertes', died: 1927, field: 'creator', words: 'Fuertes, Louis Agassiz, 1874-1927' }]
    }), /"read\.died": words for something the record does not show/],

    // A plate from a book at the Internet Archive: the book's page, the leaf, the library, the two fetched files.
    ['a book whose page is not an item of the Archive', changed(PRINTED, plate => { plate.source.page = 'https://archive.org/search?query=birds' }),
        /"source\.page": not the page of a book at the Internet Archive/],
    ['a leaf of another book', changed(PRINTED, plate => { plate.scan.page = plates[NO_RIGHTS].scan.page.replace(/n\d+/, 'n9999') }),
        /"scan\.page": not a leaf of the book in "source\.page"/],
    ['a book without the library its scan comes from', changed(PRINTED, plate => { delete plate.scan.by; delete plate.read.scanBy }),
        /"scan\.by": the library the record names as the contributor of the scan/],
    ['a book whose fetched page is not its record', changed(PRINTED, plate => { plate.fetched.page.address = plate.source.page }),
        /"fetched\.page\.address": not the record of the book at the Internet Archive/],
    ['a book whose picture is not of one of its leaves', changed(PRINTED, plate => { plate.fetched.rendition.address = plates[NO_RIGHTS].fetched.rendition.address }),
        /"fetched\.rendition\.address": not a picture of a leaf of that book/],

    // The settings of the cut: a quarter turn, a box of the page, the cutter's three numbers, the places of a wash that is
    // left out and of a pale part that is kept, rectangles whose drawing is left out, and nothing else.
    ['a cut turned by an eighth', changed(TURNED, plate => { plate.cut.turn = 45 }),
        /"cut": the settings the picture was cut with \(turn, box, threshold, minArea, holeArea, wash, washTolerance, white, leaveOut\)/],
    ['a cut with a setting the cutter does not have', changed(TURNED, plate => { plate.cut.flip = true }), /"cut": the settings the picture was cut with/],
    ['a box that is no box', changed(TURNED, plate => { plate.cut.box = [10, 10, 5, 400] }), /"cut": the settings the picture was cut with/],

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
        licence.version = '1.0'
        licence.url = 'https://creativecommons.org/licenses/by/1.0/'
        plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-1.0')
    }), new RegExp(`"licence": CC BY 1\\.0 is not a licence the site owner has allowed, which are ${Object.keys(LICENCES).join(', ').replaceAll('.', '\\.')}\\. A licence is allowed by version`)],
    ['licence: ShareAlike in a version that is not listed', underLicence((licence, plate) => {
        Object.assign(licence, { name: 'CC BY-SA', version: '1.0', url: 'https://creativecommons.org/licenses/by-sa/1.0/', offered: 'CC BY-SA 1.0', freer: 'none was found' })
        plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-SA-1.0')
    }), /"licence": CC BY-SA 1\.0 is not a licence the site owner has allowed/],
    ['licence: a field that a licence does not hold', underLicence(licence => { licence.sameLicence = true }),
        /"licence\.sameLicence": not something a licence's entry holds, which are name, version, url, author, of, holder, title, notice, offered, freer/],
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
        /"pageSays\.licence": the page states CC BY 2\.0, CC BY-SA 4\.0, and the record says CC BY 2\.0\. A page that states another licence, or a second one beside it, does not say clearly/],
    ['contradiction: the page states another licence than the record', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-SA-4.0') }),
        /"pageSays\.licence": the page states CC BY-SA 4\.0, and the record says CC BY 2\.0\./],
    ['contradiction: the words quoted name a second licence', changed(LICENSED, plate => {
        plate.read.licence.push({ field: 'Permission', words: 'Licensed under the Creative Commons Attribution-Share Alike 4.0 International license.' })
    }), /"read\.licence": the quoted words name CC BY-SA 4\.0, and the record says CC BY 2\.0\./],
    ['a licence the page does not state', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0 | ', '') }),
        /"pageSays\.licence": the source's own statement of CC BY 2\.0/],
    // What stands after the version is part of the licence. A port is the licence as one country's law
    // has it: another text at another address, and none is listed. The credit would link the wrong text.
    ['a port: the tag of the page names CC BY 2.0 as Germany has it', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-2.0-DE') }),
        /"pageSays\.licence": the page states CC BY 2\.0 DE, and the record says CC BY 2\.0\. .* stays out of the pack\. A ported licence is the licence as the law of one country has it: another text at another address, and ALLOWED_LICENCES lists none/],
    ['a port: the words quoted name it', changed(LICENSED, plate => {
        plate.read.licence = [{ field: 'Licensing', words: 'This file is licensed under the Creative Commons Attribution 2.0 Germany license.' }]
    }), /"read\.licence": the quoted words name CC BY 2\.0 Germany, and the record says CC BY 2\.0\. .*\. A ported licence is the licence as the law of one country has it/],
    ['a port: the record names it too', underLicence((licence, plate) => {
        licence.version = '2.0 DE'
        licence.url = 'https://creativecommons.org/licenses/by/2.0/de/'
        plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-2.0-DE')
    }), /"licence": CC BY 2\.0 DE is not a licence the site owner has allowed, which are CC BY 2\.0, CC BY 2\.5, CC BY 3\.0, CC BY 4\.0, CC BY-SA 2\.0, /],
    ['a port: the page states it by the address of its text', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'https://creativecommons.org/licenses/by/2.0/fr/') }),
        /"pageSays\.licence": the page states CC BY 2\.0 FR, and the record says CC BY 2\.0\./],
    // Wikimedia Commons writes the short name of a port with a space and small letters ("CC BY-SA 3.0 de"),
    // and a code can stand in brackets.
    ['a port: the words quoted are the short name Wikimedia Commons gives one', changed(LICENSED, plate => { plate.read.licence = [{ field: 'Licensing', words: 'CC BY 2.0 de' }] }),
        /"read\.licence": the quoted words name CC BY 2\.0 DE, and the record says CC BY 2\.0\. .*\. A ported licence is the licence as the law of one country has it/],
    ['a port: the page states it by that short name', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC BY 2.0 de') }),
        /"pageSays\.licence": the page states CC BY 2\.0 DE, and the record says CC BY 2\.0\./],
    ['a port: its code stands in brackets', changed(LICENSED, plate => { plate.read.licence = [{ field: 'Licensing', words: 'This file is licensed under CC BY 2.0 (DE).' }] }),
        /"read\.licence": the quoted words name CC BY 2\.0 DE, and the record says CC BY 2\.0\./],
    // One tag that offers several versions states one of them by a rule, 4.0 where it is among them and
    // the newest otherwise (the test after this list shows one that passes), and no other.
    ['a tag that offers several versions, and the record\'s is not among them', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-2.5,1.0') }),
        /"pageSays\.licence": the page states CC BY 2\.5, and the record says CC BY 2\.0\./],
    ['a tag that offers several versions, and the record takes an older one than the rule gives', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-2.5,2.0,1.0') }),
        /"licence\.version": the page offers CC BY under 2\.5, 2\.0, 1\.0\. Such a picture is taken under 4\.0 where that is among them and under the newest of them otherwise, which is 2\.5; the record says 2\.0/],
    ['two tags of one licence, and the record takes the older version', changed(LICENSED, plate => { plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', 'CC-BY-3.0 | CC-BY-2.0') }),
        /"licence\.version": the page offers CC BY under 3\.0, 2\.0\. .* which is 3\.0; the record says 2\.0/],
    // What a ShareAlike licence adds, and only such a licence.
    ['a licence without ShareAlike that says what the picture is offered under', underLicence(licence => { licence.offered = 'CC BY 2.0' }),
        /"licence\.offered": for a picture under a ShareAlike licence only\. CC BY 2\.0 asks for credit, and for no licence on a changed picture/],
    ['a line about freer pictures that says nothing', underLicence(licence => { licence.freer = ' ' }), /"licence\.freer": empty; leave the field out/],
    // Whose work the licence is of, the title and the notice.
    ['licence: of something the site has no words for', underLicence(licence => { licence.of = 'photograph' }), /"licence\.of": whose work the licence is of: "picture" for a person's own picture/],
    // A library's scan that is said to be an account's: the page's words for the licence are not the holder's. (The
    // plate stands on a ground, so its public-domain mark and the library it names do not speak against the record.)
    ['licence: an account as the holder, on a page whose licence does not stand in the holder\'s own words', underLicence(licence => { licence.holder = 'account' }),
        /"read\.licence": the page's words "I, the copyright holder of this work", in which the licence stands where the page names the holder only as the account that put the file there/],
    ['licence: a holder that is no account', underLicence(licence => { licence.holder = 'library' }), /"licence\.holder": "account", where the page names the holder of the copyright only as the account that put the file there; left out otherwise/],
    ['licence: a title without the page\'s words for it', underLicence(licence => { licence.title = 'Plate 353' }), /"read\.licenceTitle": the words of a fetched page that state it/],
    ['licence: a title that is not in the words quoted', underLicence((licence, plate) => {
        licence.title = 'Plate 353'
        plate.read.licenceTitle = [{ field: 'Title', words: 'Plate 35' }]
    }), /"read\.licenceTitle": the words of the page that hold the title the page gives the picture, "Plate 353", as the record writes it/],
    ['licence: words for a title the record does not have', changed(LICENSED, plate => { plate.read.licenceTitle = [{ field: 'Title', words: 'Plate 353' }] }),
        /"read\.licenceTitle": words for something the record does not show/],
    ['licence: a notice that is no copyright notice', underLicence((licence, plate) => {
        licence.notice = 'All rights reserved'
        plate.read.licenceNotice = [{ field: 'Description', words: 'All rights reserved' }]
    }), /"licence\.notice": the copyright notice the page carries, as it is written there; leave the field out where the page has none/],
    ['licence: the one to name is a part of the name the page gives', underLicence(licence => { licence.author = 'Library' }),
        /"read\.licenceAuthor": the words of the page that name Library, whom the record says the licence asks to be named: the name whole, and not a part of a longer name/],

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
        /"evidence\.last" and "evidence\.died": not the one who died last of those the line counts in "read\.died"/],
    // The Southern Rough-Winged Swallow's record says who drew its plate, Claude W. Wyatt, and has a year for the author
    // of its book as well, who died nine years after him. The line counts the one who drew the plate.
    ['artist: card 681 as it was, with the author of the plate\'s book in the line and not the one who drew the plate',
        changed(SWALLOW, plate => { plate.evidence.last = 'Richard Bowdler Sharpe'; plate.evidence.died = 1909 }),
        /681 Southern Rough-Winged Swallow: "evidence\.last" and "evidence\.died": not the one who died last of those the line counts in "read\.died": those the credit names as having drawn the plate/],
    ['artist: the credit names someone as the one who drew the plate, and no year of death was read for him', changed(SWALLOW, plate => {
        plate.read.died = plate.read.died.filter(person => person.who !== plate.artist)
        plate.evidence.last = 'Richard Bowdler Sharpe'
        plate.evidence.died = 1909
    }), /"read\.died": the year of death of Claude W\. Wyatt, whom the credit names as the one who drew the plate/],
    // Nothing comes onto the ground by being left out of the line: a year that is too late keeps the plate out whoever's it is.
    ['artist: someone the line does not count died in 1926', changed(SWALLOW, plate => {
        const author = plate.read.died.find(person => person.who !== plate.artist)
        author.died = 1926
        author.words = 'Richard Bowdler Sharpe (1847–1926)'
    }), /"read\.died": Richard Bowdler Sharpe died in 1926, less than 100 years ago/],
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
    ['a page that states a ported licence, and a record without the licence', changed(ONE, plate => { plate.pageSays.licence += ' | CC-BY-SA-3.0-DE' }),
        /"pageSays\.licence": the page states CC BY-SA 3\.0 DE, a licence that asks for credit, and the record has no "licence"/],
    // A licence can be stated by the address of its text and nothing else, as a library's record does.
    ['a page that states a licence by its address, and a record without the licence', changed(ONE, plate => { plate.pageSays.licence += ' | https://creativecommons.org/licenses/by/2.0/' }),
        /"pageSays\.licence": the page states CC BY 2\.0, a licence that asks for credit, and the record has no "licence"/],
    ['a page that states an NC licence by its address', changed(ONE, plate => { plate.pageSays.licence += ' | http://creativecommons.org/licenses/by-nc/2.0/' }),
        /"pageSays\.licence": the page states CC BY-NC 2\.0\. A licence that keeps commercial use back/],

    // A file that was changed after the scan was made (answered on 11 December 2026): the record quotes what the
    // page says was changed, and says where the page says it. (That the words are there is for check-fetched.py.)
    ['a change of the file, quoted without where the page says it', changed(ONE_VERSION, plate => { plate.pageSays.changed = { words: 'lightened' } }),
        /"pageSays\.changed": what the page says was changed in the file after the scan was made, in the page's own words, and where the page says it: \{"words": \.\.\., "where": 'file history' or 'Other versions'\}/],
    ['a change of the file, said and not quoted', changed(ONE_VERSION, plate => { plate.pageSays.changed = { words: ' ', where: 'Other versions' } }),
        /"pageSays\.changed": what the page says was changed in the file after the scan was made, in the page's own words/],
    ['a change of the file as plain words', changed(ONE_VERSION, plate => { plate.pageSays.changed = 'lightened' }), /"pageSays\.changed": what the page says was changed/],
    ['a change of the file with more than the words and their place', changed(ONE_VERSION, plate => { plate.pageSays.changed = { words: 'lightened', where: 'Other versions', by: 'this site' } }),
        /"pageSays\.changed": what the page says was changed/],
    ['a change of the file in a place of the page that is not read', changed(ONE_VERSION, plate => { plate.pageSays.changed = { words: 'lightened', where: 'Description' } }),
        /"pageSays\.changed": what the page says was changed/],
    ['a change quoted from the file history of a file with one version', changed(ONE_VERSION, plate => { plate.pageSays.changed = { words: 'lightened', where: 'file history' } }),
        /"pageSays\.changed": the words of the file history's entry for the current version, and the record says of no second version \("pageSays\.versions"\)/],
    ['a bot\'s turn of the file quoted as a change', twoVersions(says => { says.changed = { words: 'Bot: Image rotated by 90°', where: 'file history' } }),
        /"pageSays\.changed": a bot's turn of the file is no change of the picture: its words stand under "pageSays\.turned"/],
    ['a file that is said to be turned by a bot and changed', twoVersions(says => { says.turned = ['Bot: Image rotated by 90°']; says.changed = { words: 'lightened', where: 'file history' } }),
        /"pageSays\.changed": the record says that every version after the first is a bot's turn \("pageSays\.turned"\) and that the file was changed: one or the other/],
    ['a change of the file in the record of a leaf of a book', changed(BY_1849, plate => { plate.pageSays.changed = { words: 'lightened', where: 'Other versions' } }),
        /"pageSays\.changed": for a file of Wikimedia Commons, whose page says what was changed in the file/],
    ['a second version that is no bot\'s turn, quoted as one', twoVersions(says => { says.turned = ['lightened'] }),
        /"pageSays\.turned": 'lightened' is not a bot's turn of the file \("Bot: Image rotated by 90°"\)\. A file that was changed in any other way after the scan was made is shown only where its record quotes what the page says was changed \("pageSays\.changed"\)/],
    // A row of the file's embedded data that names a holder of a copyright (answered on 11 December 2026): it holds no
    // plate back where the plate stands on a ground of its own. The rows are quoted by their names, each with its value.
    ['rows of embedded data that are no rows', changed(WITH_A_COPYRIGHT_ROW, plate => { plate.pageSays.embedded = ['Copyright holder'] }),
        /"pageSays\.embedded": rows of the table of the file's embedded data, each by its name with its value as the page shows it/],
    ['a row of embedded data without its value', changed(WITH_A_COPYRIGHT_ROW, plate => { plate.pageSays.embedded = { 'Copyright holder': '' } }),
        /"pageSays\.embedded": rows of the table of the file's embedded data, each by its name with its value as the page shows it/],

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

// A plate whose own lettering names nobody is credited "artist not named" (the site owner's ruling of 5 December 2026). The list above
// shows the two refusals; here the import takes the words, on a plate from a book that stands on the year of its
// printing and quotes its plate's lettering, made into one. Whether the quoted lettering names somebody is read by
// a person, as every quote marked "on": "plate" is: no script can tell.
test('the import takes the credit "artist not named" where the record quotes the lettering of its plate and the ground asks for no artist', needsPython, async () => {
    const notNamed = changed(BY_1849, plate => { plate.artist = 'artist not named' })
    assert.ok(notNamed[BY_1849].read.artist.some(entry => entry.on === 'plate' && entry.words), 'the plate quotes its lettering')
    const control = await runImport({ [BY_1849]: everything[BY_1849] })
    assert.equal(control.code, 0, control.stderr)
    const run = await runImport(notNamed)
    assert.equal(run.code, 0, run.stderr)
    assert.match(run.stderr, /^1 plates pass: /m)
})

// A print that is signed names somebody. The Masked Lapwing's sheet (card 313) has one line that does: a small printed
// signature in the lower border of the print's frame, which the record first left unquoted, beside the credit "artist
// not named". The record quotes it by itself, as read on the plate, and the credit names the one it names, in the
// signature's own word: no fetched page says which Martinet he is. The import refuses the record without the quoted
// signature. No script can read a signature, so this holds the one plate where one was passed over, by name.
test('the Masked Lapwing\'s credit names the one its print is signed by, and its record quotes the signature', needsPython, async () => {
    const [id, signed] = ['313', 'Martinet']
    const plate = everything[id]
    assert.equal(plate.artist, signed, 'the credit names the one the print is signed by')
    // The site shows the credit while the plate is in the pack: a plate that is held back has none.
    if (id in plates) assert.equal(manifest[id].artist, signed, 'and so does the credit the site shows')
    const signature = plate.read.artist.filter(entry => entry.on === 'plate' && entry.words === `${signed}.`)
    assert.equal(signature.length, 1, 'the record quotes the signature by itself, as read on the plate')
    assert.match(signature[0].note, /signature/, 'and says what the quoted word is')
    // A plate of the pack that is held back has no picture in the pack: the import is then told of its line, and
    // holds the record to its quotes all the same.
    const heldBack = id in held ? { [id]: held[id] } : {}
    const control = await runImport({ [id]: plate }, { heldBack })
    assert.equal(control.code, 0, control.stderr)
    const unquoted = changed(id, copy => { copy.read.artist = copy.read.artist.filter(entry => entry.words !== `${signed}.`) })
    const run = await runImport(unquoted, { heldBack })
    assert.notEqual(run.code, 0, 'a credit that names him without the quoted signature is refused')
    assert.match(run.stderr, /"read\.artist": the words quoted do not name Martinet, whom the credit names/)
})

// A ground that rests on the artist's year needs someone who drew the plate. The Great Potoo's file (card 631) names
// two men in its page's Author field, Alfred Brehm and Thomas Rymer Jones, the page's title of the book says that the
// book is from the text of Dr. Brehm, and the print letters nobody as its maker. Nothing that was read says who drew
// the plate, so the line under it would say of a writer that he is the artist who died more than 100 years ago. The
// import reads the record and no print and takes it. So this holds the one plate, by name: for as long as its record
// names the people of the page's Author field, and nobody the print letters, on that ground, the plate is held back to
// be looked at again and the site shows nothing of it. A record that names who drew the plate, or that stands on
// another ground, is no longer held here. So is the plate on the site owner's answer that a page's author field is
// enough for this ground where a print letters nobody: this test then goes with the plate's line under `held`.
test('the Great Potoo\'s plate is held back while its record names the people of its page\'s author field on the ground that rests on the artist', () => {
    const id = '631'
    const plate = everything[id]
    assert.ok(plate, 'the record is kept')
    const fromTheAuthorField = plate.read.artist.filter(entry => entry.field === 'Author')
    const stands = plate.ground === 'artist' && plate.read.artist.length > 0
        && fromTheAuthorField.length === plate.read.artist.length && !plate.read.artist.some(entry => entry.on === 'plate')
    if (!stands) return
    assert.ok(id in held, 'the plate is held back')
    assert.match(held[id].why, /^The plate is to be looked at again\. /, 'to be looked at again')
    assert.match(held[id].why, /Author field/, 'and its line says what is to be looked at: whom the credit names')
    assert.equal(id in manifest, false, 'the site shows no credit of it')
    assert.equal(existsSync(join(packDir, `${id}.webp`)), false, 'and no picture')
    assert.equal(existsSync(join(packDir, 'large', `${id}.webp`)), false, 'and no larger picture')
})

// The same ground counts everyone a plate prints as its maker. The Emu's print (card 286) letters two at its lower
// left, the one who drew it and the one who put it on stone ("J.G Keulemans, del" and "H. Grönvold, lith.", read on
// the fetched rendition), and its record quotes neither line: it names the one whom the page's Author field gives,
// with his year, and stands on the ground that rests on the artist. The import reads the record and no print and
// takes it. So this holds the one plate, by name: for as long as its record stands on that ground and quotes nobody
// as read on the plate, the plate is held back, its line says what the print letters, and the site shows nothing of
// it. A record that quotes the print's lines for its makers, or that stands on another ground, is no longer held here.
const emuMakersProblems = (plate, lines, credits, hasFile) => {
    const stands = plate.ground === 'artist' && !plate.read.artist.some(entry => entry.on === 'plate')
    if (!stands) return []
    if (!('286' in lines)) return ['the Emu\'s plate is not held back, and its record stands on the artist\'s ground with no line of the print quoted for its makers']
    return [
        ...(/J\.G Keulemans, del/.test(lines['286'].why) && /H\. Grönvold, lith\./.test(lines['286'].why) ? [] : ['the Emu\'s line of the held list does not say which two makers the print letters']),
        ...('286' in credits ? ['the site shows a credit of the Emu\'s plate'] : []),
        ...(hasFile('286.webp') ? ['the pack has a picture of the Emu\'s plate'] : []),
        ...(hasFile(join('large', '286.webp')) ? ['the pack has a larger picture of the Emu\'s plate'] : []),
    ]
}
test('the Emu\'s plate is held back while its record stands on the ground that rests on the artist and quotes no line of the print for its makers', () => {
    const plate = everything['286']
    assert.ok(plate, 'the record is kept')
    const inThePack = name => existsSync(join(packDir, name))
    assert.deepEqual(emuMakersProblems(plate, held, manifest, inThePack), [])
    // And it can fail, on records and lines of the test's own: the record as the page's Author field gives it, in the
    // pack; held back by a line that does not say what the print letters; held back with a credit and a picture left.
    const fromThePage = { ground: 'artist', read: { artist: [{ field: 'Author', words: 'artwork by John Gerrard Keulemans (1842-1912)' }] } }
    const line = { bird: 'Emu', why: 'The print letters two makers (J.G Keulemans, del; H. Grönvold, lith.).' }
    const nothing = () => false
    assert.deepEqual(emuMakersProblems(fromThePage, { 286: line }, {}, nothing), [])
    assert.match(emuMakersProblems(fromThePage, {}, { 286: {} }, () => true).join('\n'), /^the Emu's plate is not held back, and its record stands on the artist's ground with no line of the print quoted for its makers$/)
    assert.match(emuMakersProblems(fromThePage, { 286: { bird: 'Emu', why: 'Its page names another bird.' } }, {}, nothing).join('\n'),
        /^the Emu's line of the held list does not say which two makers the print letters$/)
    assert.deepEqual(emuMakersProblems(fromThePage, { 286: line }, { 286: {} }, name => name === '286.webp'),
        ['the site shows a credit of the Emu\'s plate', 'the pack has a picture of the Emu\'s plate'])
    // A record that quotes the print's own lines for its makers, or that stands on another ground, is not held here.
    const fromThePrint = { ground: 'artist', read: { artist: [{ on: 'plate', words: 'J.G Keulemans, del' }, { on: 'plate', words: 'H. Grönvold, lith.' }] } }
    assert.deepEqual(emuMakersProblems(fromThePrint, {}, { 286: {} }, () => true), [])
    assert.deepEqual(emuMakersProblems({ ...fromThePage, ground: 'died-by-1955' }, {}, { 286: {} }, () => true), [])
})

// The guide's lists of the plates that were looked at with a batch and not taken say what was so then. A plate of
// such a list that came into the pack since is named in the list's first sentence as one that came in later, and no
// other plate is: it is in the pack, or it is a plate of the pack that is held back to be looked at again. That
// reason is the one by which a plate of the pack is held back by one line, and the sentence that it came in stands
// while it is out. A plate of such a list whose bird has a record since that did not come in is named there as one
// whose bird got a record later that is held back: a record that is held back for another reason, and a record that
// was held back to be looked at again before the site ever showed its plate. No file says of a record which of the
// two it is, so such a record is named here, with why.
const HELD_BEFORE_IT_WAS_SHOWN = {
}
const IN_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen']
const notTakenProblems = (guide, records = everything, lines = held, neverShown = HELD_BEFORE_IT_WAS_SHOWN) => {
    const outForALook = id => id in lines && /^The plate is to be looked at again\./.test(lines[id].why) && !(id in neverShown)
    const cameIn = id => id in records && (!(id in lines) || outForALook(id))
    const heldSince = id => id in records && id in lines && !outForALook(id)
    const lists = [...guide.matchAll(/\*\*What was not taken\.\*\*((?:[^\n]+\n)+)\n((?:- the [^\n]+\n)+)/g)]
    return lists.flatMap(([, head, list]) => {
        const birds = [...list.matchAll(/^- the ([^(\n]+?) \(card (\d+)\)/gm)]
        const later = birds.filter(([, , id]) => cameIn(id)).map(([, bird]) => bird).sort()
        const kept = birds.filter(([, , id]) => heldSince(id)).map(([, bird]) => bird).sort()
        const flat = head.replace(/\s+/g, ' ')
        const said = flat.match(/\((\w+) of them, ([^()]*?), came into the pack later/)
        const named = said ? [...said[2].matchAll(/the (.+?)'s(?:,| and|$)/g)].map(([, bird]) => bird).sort() : []
        const saidHeld = flat.match(/the birds? of (\w+) of them, ([^()]*?), got a record later, [^()]*?held back/)
        const namedHeld = saidHeld ? [...saidHeld[2].matchAll(/the (.+?)(?:,| and|$)/g)].map(([, bird]) => bird).sort() : []
        const start = flat.trim().slice(0, 50)
        return [
            ...difference(later, named).map(bird => `"${start} …": the ${bird}'s plate is in the list and came into the pack later, and the sentence does not say so`),
            ...difference(named, later).map(bird => `"${start} …": the sentence says that the ${bird}'s plate came into the pack later, and it did not`),
            ...(said && said[1] !== IN_WORDS[later.length] ? [`"${start} …": "${said[1]} of them" came into the pack later, and ${later.length} did`] : []),
            ...difference(kept, namedHeld).map(bird => `"${start} …": the ${bird}'s plate is in the list and its bird got a record later that is held back, and the sentence does not say so`),
            ...difference(namedHeld, kept).map(bird => `"${start} …": the sentence says that the ${bird} got a record later that is held back, and it did not`),
            ...(saidHeld && saidHeld[1] !== IN_WORDS[kept.length] ? [`"${start} …": the birds of "${saidHeld[1]} of them" got a record that is held back, and those of ${kept.length} did`] : []),
        ]
    }).concat(lists.length >= 2 ? [] : [`the guide has ${lists.length} lists of plates that were not taken with their batch, and it had two`])
}
test('the guide says of every plate that was not taken with its batch and came in later that it did', () => {
    const guide = readFileSync(join(root, 'scripts/plates/README.md'), 'utf8')
    assert.deepEqual(notTakenProblems(guide), [])
    // The check is tried on the guide as it was: with the sentence that said of all fifteen that they are not in the
    // pack, with a bird less in a sentence, with a bird that did not come in, and with another count.
    const stale = guide.replace(/were not taken then \(fourteen of them, [^()]*, came into the pack later, [^()]*\)\. None of them gets a record or a picture with this batch\./,
        'are not in the pack; none of them gets a record or a picture.')
    assert.notEqual(stale, guide)
    assert.equal(notTakenProblems(stale).length, 14)
    assert.match(notTakenProblems(stale).join('\n'), /the Masked Lapwing's plate is in the list and came into the pack later, and the sentence does not say so/)
    assert.match(notTakenProblems(guide.replace("the Plains-Wanderer's, the Purple Heron's and the Blue-Winged Teal's, came", "the Purple Heron's and the Blue-Winged Teal's, came")).join('\n'),
        /the Plains-Wanderer's plate is in the list and came into the pack later, and the sentence does not say so$/)
    assert.match(notTakenProblems(guide.replace("the Plains-Wanderer's, the Purple Heron's and the Blue-Winged Teal's, came", "the Plains-Wanderer's, the Greylag Goose's, the Purple Heron's and the Blue-Winged Teal's, came")).join('\n'),
        /the sentence says that the Greylag Goose's plate came into the pack later, and it did not/)
    assert.match(notTakenProblems(guide.replace('(six of them, the California Scrub-Jay', '(seven of them, the California Scrub-Jay')).join('\n'), /"seven of them" came into the pack later, and 6 did/)
    // A plate of the pack that is held back to be looked at again came in all the same; one that is held back for
    // another reason did not, and the sentence then has to say that its bird got a record that is held back.
    const again = { ...held, 325: { bird: 'Plains-Wanderer', why: 'The plate is to be looked at again. Its ground.' } }
    assert.deepEqual(notTakenProblems(guide, everything, again), [])
    const other = { ...held, 325: { bird: 'Plains-Wanderer', why: 'The cut loses the bird. Its ground.' } }
    const told = notTakenProblems(guide, everything, other).join('\n')
    assert.match(told, /the sentence says that the Plains-Wanderer's plate came into the pack later, and it did not/)
    assert.match(told, /the Plains-Wanderer's plate is in the list and its bird got a record later that is held back, and the sentence does not say so/)
    assert.match(told, /"six of them" came into the pack later, and 5 did/)
    // The same for the first plate that each sentence names as one that came in, whichever plates those are: the
    // trial reads them from the guide and types no card, so it holds while one of them is itself out for a look.
    const firstNamed = [...guide.matchAll(/\*\*What was not taken\.\*\*((?:[^\n]+\n)+)\n((?:- the [^\n]+\n)+)/g)].flatMap(([, head, list]) => {
        const said = head.replace(/\s+/g, ' ').match(/\((\w+) of them, the (.+?)'s(?=,| and)[^()]*?, came into the pack later/)
        const item = said && [...list.matchAll(/^- the ([^(\n]+?) \(card (\d+)\)/gm)].find(([, bird]) => bird === said[2])
        return item ? [{ id: item[2], bird: said[2], count: said[1] }] : []
    })
    assert.ok(firstNamed.length >= 2, 'at least two of the guide\'s lists name plates that came into the pack later')
    for (const { id, bird, count } of firstNamed) {
        assert.ok(id in everything, `card ${id} has a record`)
        assert.deepEqual(notTakenProblems(guide, everything, { ...held, [id]: { bird, why: 'The plate is to be looked at again. Its edit.' } }), [])
        const out = notTakenProblems(guide, everything, { ...held, [id]: { bird, why: 'The cut loses the bird.' } }).join('\n')
        assert.match(out, new RegExp(`the sentence says that the ${bird}'s plate came into the pack later, and it did not`))
        assert.match(out, new RegExp(`"${count} of them" came into the pack later, and ${IN_WORDS.indexOf(count) - 1} did`))
    }
    // The Black-Crowned Night-Heron's record (card 37) is of another print than the one its list names. It was held
    // back to be looked at again before the site ever showed its plate, and the sentence as it once stood said that
    // the plate came into the pack. The plate is in the pack since, so this part is tried on what stood while the
    // record was held back: the card's line under "held" and its line in the list of the records that were held
    // back before the site showed their plate, both copied here from the files as they were then.
    // Two more plates of that list have a record since (the Canada Goose's, card 60, and the Daurian Jackdaw's, card
    // 455), and two more came into the pack on 13 Dec 2026 (the Giant Fish Owl's, card 457, and the Whooper Swan's,
    // card 571), which other lists name too, and one more on 14 Dec 2026 (the Steppe Eagle's, card 469); the list's
    // sentence speaks of all six. So what follows is tried on the list with the Night-Heron's clause beside the
    // clause of the two plates of 13 Dec alone, and on the records without the three that got a record between
    // or after them. The guide as it is, with all six, is held by the test's first line.
    // One more plate of that list came into the pack later still, the Indian Vulture's (card 404): the records this part is tried on
    // are without it too, and the guide as it is, with that plate, is held by the test's first line.
    const heldThen = { ...held, 37: { "bird": "Black-Crowned Night-Heron", "why": "The plate is to be looked at again. On the edited picture the mask of the bird ends short of the black outline of the bill: the upper of the two black lines of the bill is partly gone and the lower one has a scalloped edge, where the scan has two clean black lines. The credit names all four people of the book, where the pack's four other plates of that book name the first two and others.", "seen": "On the edited picture the mask of the bird ends short of the black outline of the bill: the upper of the two black lines of the bill is partly gone and the lower one has a scalloped edge, where the scan has two clean black lines. The credit names all four people of the book, where the pack's four other plates of that book name the first two and others" } }
    const neverShownThen = { ...HELD_BEFORE_IT_WAS_SHOWN, 37: 'the Black-Crowned Night-Heron: the edit of the print its record is of was faulted in the change that brought the record' }
    assert.ok('37' in everything && '37' in heldThen, 'this part of the test is about a record that is held back: card 37')
    const alone = guide.replace(/(Ten more plates were looked at with it and were not taken then )\([^()]*\)/,
        "$1(two of them, the Giant Fish Owl's and the Whooper Swan's, came into the pack later, and the bird of one of them, the Black-Crowned Night-Heron, "
        + 'got a record later, of another print, which is held back to be looked at again, as its line says)')
    assert.notEqual(alone, guide)
    const before = Object.fromEntries(Object.entries(everything).filter(([id]) => id !== '60' && id !== '455' && id !== '469' && id !== '404'))
    assert.deepEqual(notTakenProblems(alone, before, heldThen, neverShownThen), [])
    const cameInWords = alone.replace(/\(two of them, the Giant Fish Owl's and the Whooper Swan's, came into the pack later, and the bird of one of them, the Black-Crowned Night-Heron, got a record later, [^()]*\)/,
        "(three of them, the Giant Fish Owl's, the Whooper Swan's and the Black-Crowned Night-Heron's, came into the pack later, the last by another print of the bird, as their lines say)")
    assert.notEqual(cameInWords, alone)
    assert.deepEqual(notTakenProblems(cameInWords, before, heldThen, neverShownThen).map(problem => problem.replace(/^"[^"]*": /, '')), [
        "the sentence says that the Black-Crowned Night-Heron's plate came into the pack later, and it did not",
        '"three of them" came into the pack later, and 2 did',
        "the Black-Crowned Night-Heron's plate is in the list and its bird got a record later that is held back, and the sentence does not say so",
    ])
    // And with the plate in the pack the sentence about a record that is held back is the one that is untrue.
    const { 37: _, ...without } = heldThen
    assert.deepEqual(notTakenProblems(alone, before, without, neverShownThen).map(problem => problem.replace(/^"[^"]*": /, '')), [
        "the Black-Crowned Night-Heron's plate is in the list and came into the pack later, and the sentence does not say so",
        '"two of them" came into the pack later, and 3 did',
        'the sentence says that the Black-Crowned Night-Heron got a record later that is held back, and it did not',
        'the birds of "one of them" got a record that is held back, and those of 0 did',
    ])
    assert.match(notTakenProblems(alone.replace('and the bird of one of them, the Black-Crowned', 'and the bird of two of them, the Black-Crowned'), before, heldThen, neverShownThen).join('\n'),
        /the birds of "two of them" got a record that is held back, and those of 1 did/)
    // The card's name in the list above is what tells its record from a plate of the pack that is out for a look:
    // without the name its record counts as a plate that came in, and the guide's sentence, which is true, is faulted.
    assert.deepEqual(notTakenProblems(alone, before, heldThen, {}).map(problem => problem.replace(/^"[^"]*": /, '')), [
        "the Black-Crowned Night-Heron's plate is in the list and came into the pack later, and the sentence does not say so",
        '"two of them" came into the pack later, and 3 did',
        'the sentence says that the Black-Crowned Night-Heron got a record later that is held back, and it did not',
        'the birds of "one of them" got a record that is held back, and those of 0 did',
    ])
    // A record that is named there has a line that begins as the line of a plate that is out for a look begins:
    // a name beside any other line, or beside no line, tells nothing apart and is taken out of the list.
    for (const id of Object.keys(HELD_BEFORE_IT_WAS_SHOWN)) {
        assert.match(held[id]?.why ?? '', /^The plate is to be looked at again\./, `card ${id} is named as held back before the site showed its plate`)
    }
})

// The notes count the plates that are held back for their painted scene, in the sentence after the one that counts
// every reason. The count is the held list's, and the sentence names those plates by what holds them back and not by
// where their clauses stand: a clause can follow them (a plate of the pack that is held back to be looked at again).
test('the notes count the plates that are held back for their painted scene from the held list', () => {
    const notes = readFileSync(join(root, 'CLAUDE.md'), 'utf8').replace(/\s+/g, ' ')
    const forTheScene = Object.values(held).filter(line =>
        /^The plate is a painted scene, and (?:its bird cannot be taken out of it whole\.|the cut that leaves its scene out)/.test(line.why)).length
    const sentence = /\. The (\w+) that (?:are|is) held back for (?:their|its) painted scene (?:are plates|is a plate) from books that had a record before the painted scenes were gone through/
    // The sentence is there exactly while a plate is held back for its painted scene: with the last of them in the
    // pack it has nothing to count, and a sentence that stayed would count plates that are not held back.
    const problems = (text, count) => {
        const said = text.match(sentence)
        if (count === 0) return said ? ['CLAUDE.md counts plates that are held back for their painted scene, and none is'] : []
        if (!said) return ['CLAUDE.md does not say which plates of the held list are plates from books whose record is older than the painted scenes']
        return said[1] === IN_WORDS[count] ? [] : [`CLAUDE.md says "${said[1]}", and ${count} plates are held back for their painted scene`]
    }
    assert.deepEqual(problems(notes, forTheScene), [])
    // And the rule can fail, both ways and on the number, on a sentence of the test's own.
    const made = ' and one more. The two that are held back for their painted scene are plates from books that had a record before the painted scenes were gone through:'
    assert.deepEqual(problems(made, 2), [])
    assert.match(problems(made, 0).join('\n'), /counts plates that are held back for their painted scene, and none is/)
    assert.match(problems(made, 3).join('\n'), /says "two", and 3 plates are held back/)
    assert.match(problems(' and one more.', 1).join('\n'), /does not say which plates of the held list/)
    assert.deepEqual(problems(' and one more.', 0), [])
    assert.doesNotMatch(notes, /The last (?:\w+) are plates from books that had a record before the painted scenes/, 'the sentence does not count from the end of the one before it')
})

// A file of Wikimedia Commons can be offered under several versions of one licence at once, which its
// page states with one tag and one sentence, or with two tags. Such a page states one of them, by a
// rule and not by the record's choice: 4.0 where it is among them, and the newest of them otherwise.
// No plate of the pack has such a page, so a licensed plate's record is changed into one.
test('a page that offers several versions of a licence states one of them: 4.0 where it is among them, and the newest otherwise', needsPython, async () => {
    const under = (tag, words, version) => changed(LICENSED, plate => {
        plate.pageSays.licence = plate.pageSays.licence.replace('CC-BY-2.0', tag)
        plate.read.licence = [{ field: 'Licensing', words }]
        Object.assign(plate.licence, { version, url: LICENCES[`CC BY ${version}`].url })
    })
    for (const [tag, words, version] of [
        ['CC-BY-2.5,2.0,1.0', 'This file is licensed under the Creative Commons Attribution 2.5 Generic, 2.0 Generic and 1.0 Generic license.', '2.5'],
        ['CC-BY-4.0,3.0,2.5,2.0,1.0', 'This file is licensed under the Creative Commons Attribution 4.0 International, 3.0 Unported, 2.5 Generic, 2.0 Generic and 1.0 Generic license.', '4.0'],
        ['CC-BY-3.0 | CC-BY-2.5,2.0,1.0', 'This file is licensed under the Creative Commons Attribution 3.0 Unported license. | Attribution 2.5 Generic, 2.0 Generic and 1.0 Generic', '3.0'],
    ]) {
        const run = await runImport(under(tag, words, version))
        assert.equal(run.code, 0, `${tag}: ${run.stderr}`)
        assert.match(run.stderr, new RegExp(`^1 plates pass: .*; 1 under a licence that asks for credit, 1 CC BY ${version.replace('.', '\\.')}; `, 'm'), tag)
    }
})

// Two small letters after a version are a port's code where the statement ends with them ("CC BY 2.0 de", which
// the list above shows refused). In running words they are a word, and "(Generic)" names the text that is no port.
test('two small letters in running words after a licence\'s version are not a port, and neither is "Generic" in brackets', needsPython, async () => {
    for (const words of ['It was confirmed to be licensed under the terms of the cc-by-2.0 in 2012.', 'This file is licensed under the cc-by-2.0 (Generic).']) {
        assert.match(words, LICENCES['CC BY 2.0'].states, words)
        const run = await runImport(changed(LICENSED, plate => { plate.read.licence = [{ field: 'Licensing', words }] }))
        assert.equal(run.code, 0, `${words}: ${run.stderr}`)
        assert.match(run.stderr, /^1 plates pass: .*; 1 under a licence that asks for credit, 1 CC BY 2\.0; /m)
    }
    // And the test's own reading of a quoted passage agrees with the import's on the ports of the list above.
    for (const words of ['CC BY 2.0 de', 'CC BY 2.0 de | CC-PD-Mark', 'This file is licensed under CC BY 2.0 (DE).', 'cc-by-2.0 de license', 'CC BY 2.0 DE',
        'Creative Commons Attribution 2.0 Germany', 'cc-by-2.0-de'])
        assert.doesNotMatch(words.replace(/CC BY 2\.0/, 'cc-by-2.0'), LICENCES['CC BY 2.0'].states, words)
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
        const records = { [stays]: plates[stays], [moves]: plates[moves] }
        writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: records }))
        const importWith = async (heldBack, mode = []) => {
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: heldBack, scenes: scenesOf(records) }))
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
// scan lacks nothing but its picture, which is no longer in the tree: the record still pins it. So
// does a plate that is held back for what its cut shows. A plate that is held for the licence its
// page states has no licence in its record, because its page does not say clearly whom to name or
// because the record was written while the pack could credit no licence (card 312, found by the
// bird's name), and is refused for that with or without its line.
test('without its line a plate that is held back lacks only its picture, or is refused for the licence its page states', needsPython, async () => {
    const withLicence = Object.keys(held).filter(id => held[id].licence)
    const withWords = Object.keys(held).filter(id => held[id].words && !held[id].licence)
    const withSeen = Object.keys(held).filter(id => held[id].seen)
    // Each kind is asked for while a plate is held back that way, and no longer: a reason can lose its last plate.
    assert.equal(withWords.length + withLicence.length + withSeen.length, Object.keys(held).length)
    for (const id of withLicence) assert.equal(everything[id].licence, undefined, `${id}: held for its licence, with a licence in its record`)
    // What such a plate lacks is its picture, and its larger picture where its record pins one (a plate that was in the
    // pack and is held back to be looked at again can have one), and nothing else.
    const lacksItsPicturesAlone = id => new RegExp(`^${id} .*: the picture ${id}\\.webp is not there\\n`
        + (everything[id].large === undefined ? '1' : `${id} .*: the larger picture large/${id}\\.webp is not there\\n2`)
        + ' problem\\(s\\); nothing written\\.\\n$')
    // A plate that is held back for what its page says, and one that is held back for what its cut shows.
    for (const id of [withWords[0], withSeen[0]].filter(id => id !== undefined))
        assert.match((await runImport({ [id]: everything[id] })).stderr, lacksItsPicturesAlone(id))
    for (const id of withLicence)
        assert.match((await runImport({ [id]: everything[id] })).stderr, new RegExp(`^${id} .*"pageSays\\.licence": the page states CC BY[\\w.-]* [\\d.]+, a licence that asks for credit, and the record has no "licence"`))
    // The refusal does not rest on a plate being held back for it: a plate of the pack whose page states a licence
    // that asks for credit is refused the same way once its record has lost the credit.
    const bare = await runImport(changed(LICENSED, plate => {
        delete plate.licence
        for (const key of ['licence', 'licenceAuthor', 'licenceTitle', 'licenceNotice']) delete plate.read[key]
    }))
    assert.notEqual(bare.code, 0)
    assert.match(bare.stderr, new RegExp(`^${LICENSED} .*"pageSays\\.licence": the page states CC BY[\\w.-]* [\\d.]+, a licence that asks for credit, and the record has no "licence"`, 'm'))
    // Held back, each passes: its record is whole.
    const all = await runImport(Object.fromEntries(Object.keys(held).map(id => [id, everything[id]])), { heldBack: held })
    assert.equal(all.code, 0, all.stderr)
    assert.match(all.stderr, new RegExp(`^0 plates pass: .*; ${Object.keys(held).length} held back$`, 'm'))
})

// A plate from a book passes if its record is whole. This one is made up (e2e/made-up-plate.mjs): a
// plate from a book at the Internet Archive, with the book's record and the leaf, the artist the
// plate prints and her year of death. Its picture is one flat colour, made here.
test('a made-up plate from a book passes: the book\'s record, the leaf, and a picture made by the test', needsPython, async () => {
    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), picture)
        const madeUp = { ...structuredClone(MADE_UP_RECORD), picture: { bytes: picture.length, sha256: sha256(picture) } }
        assert.equal(madeUp.source.name, ARCHIVE)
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

// A plate whose bird stood in a painted scene is shown with the scene left out. The plate is then not the plate
// as it was printed, and it is said: the record says "scene", the list of painted scenes in decisions.json brings
// the plate in, and the credit the import writes says "scene", which the site turns into "Edited for Wingsearch:
// painted scene removed." The two go together, shown here on the made-up plate: such a plate whose record does not
// say so is refused, and so is a record that says it of a plate that list does not bring in. ("edit" in a record
// is another thing: a plate that was withoutScene after the cut, which test/plate-style.test.mjs holds.)
test('a plate whose painted scene was left out says so in its record and its credit, and no other plate can say it', needsPython, async () => {
    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), picture)
        const plain = { ...structuredClone(MADE_UP_RECORD), picture: { bytes: picture.length, sha256: sha256(picture) } }
        const withoutScene = { ...structuredClone(plain), scene: 'removed' }
        const row = { card: Number(MADE_UP_ID), bird: plain.bird, leaf: plain.scan.page, state: 'in', batch: 1 }
        const importOf = (plate, rows) => runImport({ [MADE_UP_ID]: plate }, { pictures, mode: [], scenes: { plates: rows } })

        // Said in both places, it passes, and the credit carries the word.
        const said = await importOf(withoutScene, [row])
        assert.equal(said.code, 0, said.stderr)
        assert.deepEqual(said.written.credits, { [MADE_UP_ID]: { ...MADE_UP_CREDIT, scene: 'removed' } })
        assert.match(said.stderr, /^1 plates pass: .*; 1 with a painted scene left out; 0 edited; /m)
        // A plate whose scene was not left out has no such word in its credit.
        const asPrinted = await importOf(plain, [])
        assert.equal(asPrinted.code, 0, asPrinted.stderr)
        assert.deepEqual(asPrinted.written.credits, { [MADE_UP_ID]: MADE_UP_CREDIT })
        assert.match(asPrinted.stderr, /^1 plates pass: .*; 0 with a painted scene left out; 0 edited; /m)

        const refused = async (what, plate, rows, message) => {
            const run = await importOf(plate, rows)
            assert.notEqual(run.code, 0, `${what}: the import took it`)
            assert.match(run.stderr, message, what)
            assert.equal(run.written, undefined, what)
        }
        // Such a plate without the words.
        await refused('a painted scene that was brought in, whose record does not say that it was withoutScene', plain, [row],
            /"scene": the plate is a painted scene that was brought in with its scene left out \("scenes" in decisions\.json\), and the record does not say so/)
        await refused('a cut that leaves a wash out, in a record that does not say that the plate was withoutScene',
            { ...structuredClone(plain), cut: { wash: [[120, 80]] } }, [],
            /"scene": the cut leaves a painted wash out \("cut\.wash"\), so the record says what was left out/)
        await refused('a cut that leaves a rectangle of the page out, in a record that does not say that the plate was withoutScene',
            { ...structuredClone(plain), cut: { leaveOut: [[100, 80, 130, 110]] } }, [],
            /"scene": the cut leaves out what is drawn in a part of the page \("cut\.leaveOut"\), which is an edit of the plate/)
        // The words without such a plate.
        await refused('a record that says "scene" of a plate the list of painted scenes does not name', withoutScene, [],
            /"scene": the record says that the plate's painted scene was left out, and "scenes" in decisions\.json does not bring it in/)
        await refused('a record that says "scene" of a painted scene that was skipped', withoutScene, [{ ...row, state: 'skipped', why: 'a reason, for this test' }],
            /"scene": the record says that the plate's painted scene was left out, and "scenes" in decisions\.json does not bring it in/)
        await refused('a record that says "scene" of another leaf than the one that was brought in', withoutScene,
            [{ ...row, leaf: plain.scan.page.replace('n123', 'n124') }], /"scene": "scenes" in decisions\.json brings in another leaf for this card/)
        // Something left out that the site has no words for.
        await refused('something left out that the site has no words for', { ...structuredClone(plain), scene: 'recoloured' }, [row],
            /"scene": 'recoloured' is not something the site has words for \(removed\)/)
        // A painted scene that the list brings in and that has no record.
        const other = { ...row, card: 5, bird: 'American Coot' }
        const noRecord = await importOf(withoutScene, [row, other])
        assert.match(noRecord.stderr, /^5 American Coot: "scenes" in decisions\.json brings the plate in, and there is no such record$/m)
        // The places of a wash are whole pixels of the page.
        for (const wash of [[], [[120]], [[120.5, 80]], [[-1, 80]], '120,80'])
            await refused(`a wash at ${JSON.stringify(wash)}`, { ...structuredClone(withoutScene), cut: { wash } }, [row], /"cut": the settings the picture was cut with/)
        // What is left out is a list of boxes of the page.
        for (const leaveOut of [[], [100, 80, 130, 110], [[130, 80, 100, 110]], [[100, 80, 130]], [[100.5, 80, 130, 110]], '100,80,130,110'])
            await refused(`a rectangle to leave out at ${JSON.stringify(leaveOut)}`, { ...structuredClone(withoutScene), cut: { leaveOut } }, [row],
                /"cut": the settings the picture was cut with/)
        const leftOut = await importOf({ ...structuredClone(withoutScene), cut: { leaveOut: [[100, 80, 130, 110], [300, 90, 320, 120]] } }, [row])
        assert.equal(leftOut.code, 0, leftOut.stderr)
        const washed = await importOf({ ...structuredClone(withoutScene), cut: { wash: [[120, 80], [300, 90]], washTolerance: 30, white: [[200, 400]] } }, [row])
        assert.equal(washed.code, 0, washed.stderr)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A plate can rest on a licence alone: no public-domain ground, and a licence that asks for credit.
// No plate of the pack does today, so this one is made up as well (e2e/made-up-licensed-plate.mjs):
// a museum's photograph of a plate, under CC BY-SA 4.0. That licence also asks that a changed
// picture is offered under ShareAlike too, and the credit carries the licence this site's picture
// goes out under as "offered", so that the site names it. A plate under CC BY 2.0 has no such mark.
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
        assert.match(run.stderr, /^1 plates pass: 0 artist, 0 before-1870, 0 us-before-1929, 0 old-publication, 0 printed-by-1849, 0 cc0, 0 died-by-1955; 1 under a licence that asks for credit, 1 CC BY-SA 4\.0; 1 picture files offered under a ShareAlike licence; /m)
        assert.equal(manifest[LICENSED].licence.offered, undefined, 'CC BY 2.0 asks for no licence on a changed picture')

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
        // What ShareAlike adds is held too: the licence the picture is offered under is the rule's, and
        // the line on the freer pictures that were looked at first is there.
        const typed = structuredClone(licensed)
        typed.licence.offered = 'CC BY 4.0'
        assert.match((await runImport({ [LICENSED_ID]: typed }, { pictures })).stderr,
            /"licence\.offered": "CC BY-SA 4\.0", the licence this site's picture is offered under\. For a picture under CC BY-SA 4\.0 the rule gives that same version, and nothing else is taken/)
        const unsaid = structuredClone(licensed)
        delete unsaid.licence.offered
        assert.match((await runImport({ [LICENSED_ID]: unsaid }, { pictures })).stderr, /"licence\.offered": "CC BY-SA 4\.0"/)
        const unlooked = structuredClone(licensed)
        delete unlooked.licence.freer
        assert.match((await runImport({ [LICENSED_ID]: unlooked }, { pictures })).stderr,
            /"licence\.freer": one line on which freer pictures of the bird were looked at \(public domain and CC0 first, then CC BY\) and why none was taken/)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// ---- What the pack can take since 9 December 2026 -------------------------------------------------
//
// Asked on 9 December 2026, for every bird's page: free bird art in the plates' painted style, edited to
// the plates' standard and credited as the plates are, and never anything whose licence is unclear.
// Answered the same day: bird art under CC BY-SA, yes; each such plate carries its own credit and
// "CC BY-SA 4.0" with a link, and this site's cut or edit of it is marked as published under
// CC BY-SA 4.0 too; only those image files carry it, and nothing else on the site changes licence;
// public domain, CC0 and CC BY stay first choice where a bird has both; no model-made pictures,
// nothing painted in, the bird not altered.
//
// No plate came in with that. What follows shows each rule on records that are made up, laid on a
// picture of the pack or on a flat one (e2e/made-up-licensed-plate.mjs).

/** The rows of the list of picture files that are offered under a ShareAlike licence: its lines of fields. */
const rowsOf = list => list.split('\n').filter(line => line.includes('\t')).map(line => line.split('\t'))
/** That list's rows as the records give them, by this test's own reckoning: [file, card, source's licence, offered under]. */
const shareAlikeFiles = records => Object.entries(records).filter(([, plate]) => plate.licence?.name === 'CC BY-SA')
    .flatMap(([id, plate]) => [`${id}.webp`, ...(plate.large ? [`large/${id}.webp`] : [])]
        .map(file => [file, id, titleOf(plate.licence), titleOf(NEWEST_SHARE_ALIKE)]))
const brief = rows => rows.map(row => [row[0], row[1], row[6], row[8]])

/** A record changed into one under a listed licence, as a page of Wikimedia Commons states it: a tag, and a sentence. */
const tagOf = (name, version) => `${name.replace(' ', '-')}-${version}`
const sentenceOf = (name, version) => `This file is licensed under the Creative Commons Attribution${name === 'CC BY-SA' ? '-Share Alike' : ''} ${version} `
    + `${{ '4.0': 'International', '3.0': 'Unported' }[version] ?? 'Generic'} license.`
const under = (name, version) => plate => {
    const listed = LICENCES[`${name} ${version}`]
    // What the page says of the public domain stays; the licence it states is the new one.
    plate.pageSays.licence = [tagOf(name, version), ...plate.pageSays.licence.split(' | ').filter(part => /PD/.test(part))].join(' | ')
    plate.read.licence = [{ field: 'Licensing', words: sentenceOf(name, version) }]
    plate.licence = {
        name, version, url: listed.url, author: plate.licence.author,
        ...(listed.offered ? { offered: titleOf(listed.offered), freer: 'No scan of this plate that is in the public domain or under CC BY was found.' } : {}),
    }
}
/** A folder with these pictures in it, which the caller takes away. */
const picturesOf = files => {
    const folder = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    mkdirSync(join(folder, 'large'))
    for (const [name, data] of Object.entries(files)) writeFileSync(join(folder, name), data)
    return folder
}
const pinned = data => ({ bytes: data.length, sha256: sha256(data) })

test('the import passes a made-up record of every listed licence, beside a ground and alone, and writes its credit and the licence its picture is offered under', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${LICENSED_ID}.webp`]: flat })
    try {
        assert.deepEqual(Object.keys(LICENCES), ['CC BY 2.0', 'CC BY 2.5', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 2.5', 'CC BY-SA 3.0', 'CC BY-SA 4.0'])
        assert.notEqual(plates[LICENSED].ground, undefined)
        const runs = await Promise.all(LISTED.flatMap(([name, version]) => {
            // Beside a ground: a plate of the pack whose page states a licence beside its public-domain mark.
            const beside = changed(LICENSED, under(name, version))
            // Alone: the made-up museum's scan, with no ground at all.
            const alone = { ...structuredClone(LICENSED_RECORD), picture: pinned(flat) }
            under(name, version)(alone)
            return [runImport(beside, { mode: [] }), runImport({ [LICENSED_ID]: alone }, { pictures, mode: [] })]
        }))
        LISTED.forEach(([name, version], at) => {
            const listed = LICENCES[`${name} ${version}`]
            for (const [what, run, id, record] of [['beside a ground', runs[2 * at], LICENSED, plates[LICENSED]], ['alone', runs[2 * at + 1], LICENSED_ID, LICENSED_RECORD]]) {
                assert.equal(run.code, 0, `${name} ${version}, ${what}: ${run.stderr}`)
                const credit = run.written.credits[id]
                assert.deepEqual(credit.licence, { name, version, url: listed.url, author: record.licence.author, ...(listed.offered ? { offered: NEWEST_SHARE_ALIKE } : {}) },
                    `${name} ${version}, ${what}`)
                assert.equal(credit.ground, record.ground, `${name} ${version}, ${what}: the ground`)
                // The list beside the pictures has the files of a picture under ShareAlike, and no file of another.
                const files = name === 'CC BY-SA' ? [`${id}.webp`, ...(record.large ? [`large/${id}.webp`] : [])] : []
                assert.deepEqual(brief(rowsOf(run.written.shareAlike)), files.map(file => [file, id, `${name} ${version}`, 'CC BY-SA 4.0']), `${name} ${version}, ${what}: the list`)
                assert.match(run.stderr, new RegExp(`; 1 under a licence that asks for credit, 1 ${name} ${version.replace('.', '\\.')}; ${files.length} picture files offered under a ShareAlike licence; `), `${name} ${version}, ${what}`)
            }
        })
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// "Only those image files carry it." The import writes one list of every picture file that is offered
// under a ShareAlike licence, beside the pictures: the pack's file of each such plate, which for an
// edited plate is the edited picture, and its larger picture. The list is what the records give and
// nothing else; --check fails on a list that lacks a file or has one too many.
test('the list of the picture files under a ShareAlike licence is what the records give: every file of every such plate and no other', needsPython, async () => {
    // The pack as it is: the committed list is the list of the committed records, which today is no file.
    const committed = readFileSync(join(packDir, SHARE_ALIKE_LIST), 'utf8')
    assert.deepEqual(brief(rowsOf(committed)), shareAlikeFiles(plates))
    assert.equal(/^No picture of this folder is under such a licence today\.$/m.test(committed), shareAlikeFiles(plates).length === 0, 'the list says whether it is empty')
    assert.match(committed, /No other picture of this folder is offered\nunder such a licence, and nothing else of the site or of its repository changes licence with\nthese files\./)

    // Three plates at once: one of the pack made into one under CC BY-SA 2.5, one made into CC BY 3.0, and
    // a person's own picture under CC BY-SA 3.0 on the card of the made-up plates.
    const withLarge = some(plate => plate.licence !== undefined && plate.large !== undefined && !plate.edit)
    const plain = Object.keys(plates).find(id => plates[id].licence !== undefined && id !== withLarge && id !== LICENSED_ID)
    const flat = flatPicture()
    const read = (id, large) => readFileSync(join(packDir, ...(large ? ['large'] : []), `${id}.webp`))
    const pictures = picturesOf({
        [`${LICENSED_ID}.webp`]: flat, [`${withLarge}.webp`]: read(withLarge), [`large/${withLarge}.webp`]: read(withLarge, true),
        [`${plain}.webp`]: read(plain), ...(plates[plain].large ? { [`large/${plain}.webp`]: read(plain, true) } : {}),
    })
    const folder = mkdtempSync(join(tmpdir(), 'plates-share-alike-'))
    try {
        const records = {
            ...changed(withLarge, under('CC BY-SA', '2.5')),
            ...changed(plain, under('CC BY', '3.0')),
            [LICENSED_ID]: { ...structuredClone(OWN_WORK_RECORD), picture: pinned(flat) },
        }
        writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: records }))
        writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {}, scenes: scenesOf(records) }))
        const importIt = (mode = []) => run([...mode, '--records', join(folder, 'records.json'), '--decisions', join(folder, 'decisions.json'),
            '--pictures', pictures, '--out', join(folder, 'out')])
        const wrote = await importIt()
        assert.equal(wrote.code, 0, wrote.stderr)
        const list = join(folder, 'out/cards/birds-plates', SHARE_ALIKE_LIST)
        const rows = rowsOf(readFileSync(list, 'utf8'))
        assert.deepEqual(brief(rows), shareAlikeFiles(records))
        assert.deepEqual(rows.map(row => row[0]).sort(), [`${withLarge}.webp`, `large/${withLarge}.webp`, `${LICENSED_ID}.webp`].sort(), 'the files of the two plates under ShareAlike')
        // Every listed file is a file the import wrote, and a row says whose picture it was, where it is from and what was done.
        for (const row of rows) assert.ok(existsSync(join(folder, 'out/cards/birds-plates', row[0])), `${row[0]} is listed and not written`)
        const own = rows.find(row => row[0] === `${LICENSED_ID}.webp`)
        assert.deepEqual(own, [`${LICENSED_ID}.webp`, LICENSED_ID, OWN_WORK_RECORD.bird, 'Pat Sample', 'Bittern in the Reeds', OWN_WORK_RECORD.scan.page,
            'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'cut to the card'])
        assert.match(readFileSync(list, 'utf8'), /^3 files of 2 plates:$/m)
        assert.equal((await importIt(['--check'])).code, 0, 'the list as it was written')

        // A file that the list lacks, and a file that it has too many: the check names the list.
        const written = readFileSync(list, 'utf8')
        const missing = written.split('\n').filter(line => !line.startsWith(`large/${withLarge}.webp\t`)).join('\n')
        assert.notEqual(missing, written)
        for (const [what, text] of [['a file of a plate under ShareAlike is missing from the list', missing],
            ['a file of a plate under CC BY is in the list', written + rows[0].join('\t').replace(`${withLarge}.webp`, `${plain}.webp`) + '\n']]) {
            writeFileSync(list, text)
            const check = await importIt(['--check'])
            assert.notEqual(check.code, 0, what)
            assert.match(check.stderr, /share-alike\.txt is not the list of the picture files that are offered under a ShareAlike licence, as the records give it/, what)
        }
        rmSync(list)
        assert.match((await importIt(['--check'])).stderr, /share-alike\.txt is not the list of the picture files/, 'no list at all')
    } finally {
        rmSync(pictures, { recursive: true, force: true })
        rmSync(folder, { recursive: true, force: true })
    }
})

// A person's own picture, of our own time, is no plate from an old book: it rests on the licence its
// maker gave it and on nothing else. Its page offers it under the GNU Free Documentation License and
// under four versions of Creative Commons Attribution-ShareAlike at once; it is taken under the
// Creative Commons licence, in the newest of those versions (3.0), and this site's picture of it goes
// out under CC BY-SA 4.0, which the text of 3.0 allows (section 4(b)).
test('a person\'s own picture under an older ShareAlike version passes: credited to whom its author field names, with its title and notice, and offered under CC BY-SA 4.0', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${LICENSED_ID}.webp`]: flat })
    const own = { ...structuredClone(OWN_WORK_RECORD), picture: pinned(flat) }
    const tried = change => { const plate = structuredClone(own); change(plate); return runImport({ [LICENSED_ID]: plate }, { pictures }) }
    try {
        const run = await runImport({ [LICENSED_ID]: own }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [LICENSED_ID]: OWN_WORK_CREDIT })
        assert.deepEqual(creditOf(own), OWN_WORK_CREDIT)
        assert.match(run.stderr, /; 1 under a licence that asks for credit, 1 CC BY-SA 3\.0; 1 picture files offered under a ShareAlike licence; /)

        const refused = [
            // The licence its picture is offered under is the rule's: 4.0, since the text of 3.0 allows a later version.
            ['offered under its own version', plate => { plate.licence.offered = 'CC BY-SA 3.0' },
                /"licence\.offered": "CC BY-SA 4\.0", the licence this site's picture is offered under\. For a picture under CC BY-SA 3\.0 the rule gives the newest version, because the text of CC BY-SA 3\.0 lets a changed work go out under a later version, and nothing else is taken/],
            ['no line on the freer pictures that were looked at', plate => delete plate.licence.freer, /"licence\.freer": one line on which freer pictures of the bird were looked at/],
            // The page offers 3.0, 2.5, 2.0 and 1.0: the record takes the newest, and no other.
            ['an older version than the newest the page offers', plate => { Object.assign(plate.licence, { version: '2.5', url: LICENCES['CC BY-SA 2.5'].url }) },
                /"licence\.version": the page offers CC BY-SA under 3\.0, 2\.5, 2\.0, 1\.0\. Such a picture is taken under 4\.0 where that is among them and under the newest of them otherwise, which is 3\.0; the record says 2\.5/],
            // The other licence the page offers is quoted too.
            ['the page\'s words for the GNU Free Documentation License are not quoted', plate => { plate.read.licence = plate.read.licence.slice(0, 1) },
                /"read\.licence": the page also offers the picture under the GNU Free Documentation License \("pageSays\.licence"\)\. It is taken under CC BY-SA 3\.0, and the record quotes both statements/],
            // Whom to name: the page's author field, and the name whole.
            ['the author is named in another field than the author\'s', plate => { plate.read.licenceAuthor = [{ field: 'Description', words: 'Painted by Pat Sample' }] },
                /"read\.licenceAuthor": the words of the page's author field that name Pat Sample/],
            ['the author is not in the words quoted', plate => { plate.licence.author = 'Sam Pattern' }, /"read\.licenceAuthor": the words of the page that name Sam Pattern, whom the record says the licence asks to be named/],
            // What speaks against the picture being its maker's own to license.
            ['a public-domain statement beside the licence', plate => { plate.pageSays.licence += ' | PD-old-100' },
                /"pageSays\.licence": the page states beside the licence that the picture is in the public domain\. That speaks against the file being the own work of the one the record names/],
            ['a ground beside the licence', plate => { plate.ground = 'artist'; plate.pageSays.licence += ' | PD-old-100' }, /"ground": a person's own picture \("licence\.of": "picture"\) rests on its licence alone/],
            ['somebody else the file comes from', plate => { plate.scan.by = 'Example Museum'; plate.read.scanBy = [{ field: 'Source', words: 'This file comes from Example Museum' }] },
                /"scan\.by": the page names somebody else the file comes from\. That speaks against the file being the own work of the one the record names: the page does not say clearly whom the licence asks to be named, and such a plate stays out of the pack/],
            // The title and the notice are the page's, as it writes them.
            ['a title the page does not give', plate => { plate.licence.title = 'Bittern in the Rushes' }, /"read\.licenceTitle": the words of the page that hold the title the page gives the picture, "Bittern in the Rushes"/],
            ['a notice the page does not carry', plate => { plate.licence.notice = '© 2012 Pat Sample' }, /"read\.licenceNotice": the words of the page that hold the copyright notice the page carries, "© 2012 Pat Sample"/],
            // NC and ND, wherever they stand.
            ['a version of the offer that keeps commercial use back', plate => { plate.pageSays.licence = 'GFDL | CC-BY-NC-SA-3.0' }, /"pageSays\.licence": the page states CC BY-NC-SA 3\.0\. A licence that keeps commercial use back/],
            ['a port', plate => { plate.pageSays.licence = 'GFDL | CC-BY-SA-3.0-DE' }, /"pageSays\.licence": the page states CC BY-SA 3\.0 DE, and the record says CC BY-SA 3\.0\. .* A ported licence is the licence as the law of one country has it/],
            // And two licences that are not one offer: Attribution beside Attribution-ShareAlike.
            ['a second licence beside it', plate => { plate.pageSays.licence += ' | CC-BY-2.5' }, /"pageSays\.licence": the page states CC BY-SA 3\.0, CC BY 2\.5, and the record says CC BY-SA 3\.0\. A page that states another licence, or a second one beside it, does not say clearly/],
        ]
        const runs = await Promise.all(refused.map(([, change]) => tried(change)))
        refused.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
        })

        // The tag Wikimedia Commons gives a file that came under 3.0 with the licensing update of the GNU Free
        // Documentation License names no port.
        const migrated = await tried(plate => { plate.pageSays.licence = 'GFDL | CC-BY-SA-3.0-migrated | CC-BY-SA-2.5,2.0,1.0' })
        assert.equal(migrated.code, 0, migrated.stderr)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A picture under a licence whose painted scene the cut left out. A scene left out is a change of the picture
// like any other, and a licence asks that what was changed is said: so it stands where everything this
// site changed in such a picture stands, in the brackets of the licence's line, after "cut to the card"
// and before what the edit after the cut did. The import writes the same words, in the same order, into
// the list of ShareAlike files; the credit keeps "scene", from which the site makes the brackets, and the
// site draws no line "Edited for Wingsearch: painted scene removed." beside a licence (a Karma spec draws
// both places). No plate of the pack is such a picture: none of the licensed ones has a scene left out.
test('a licensed picture whose painted scene was left out passes, and what was changed is said once, in the same words in the credit\'s line and in the list of files', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${LICENSED_ID}.webp`]: flat })
    try {
        const own = { ...structuredClone(OWN_WORK_RECORD), picture: pinned(flat), scene: 'removed' }
        const row = { card: Number(LICENSED_ID), bird: own.bird, leaf: own.scan.page, state: 'in', batch: 1 }
        const run = await runImport({ [LICENSED_ID]: own }, { pictures, mode: [], scenes: { plates: [row] } })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [LICENSED_ID]: { ...OWN_WORK_CREDIT, scene: 'removed' } })
        assert.deepEqual(rowsOf(run.written.shareAlike).map(fields => fields.at(-1)), ['cut to the card, painted scene removed'])
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
    // The words and their order, in the import and on the site.
    const importer = read('scripts/plates/import-plates.py'), service = read('src/app/plates/plates.service.ts')
    const [, inTheList] = /^SCENE_REMOVED = '([^']+)'$/m.exec(importer) ?? []
    const [, inTheLine] = /export const SCENE_CHANGED: Record<PlateScene, string> = \{\n  removed: phrase\('([^']+)'\),\n\}/.exec(service) ?? []
    assert.equal(inTheList, 'painted scene removed')
    assert.equal(inTheLine, inTheList, 'the site\'s words for a scene that was left out, in the brackets of a licence\'s line')
    assert.ok(strings.includes(inTheLine), 'those words are a row of the sheets')
    assert.match(importer, /return \(\[CUT_TO_THE_CARD\] \+ \(\[SCENE_REMOVED\] if record\.get\('scene'\) else \[\]\)\n\s+\+ \(edited_words\(record\['edit'\]\['ops'\]\) if record\.get\('edit'\) else \[\]\)\)/,
        'the import: the cut, the scene, the edit')
    assert.match(service, /\[CUT_TO_THE_CARD, \.\.\.\(credit\.scene && SCENE_CHANGED\[credit\.scene\] \? \[SCENE_CHANGED\[credit\.scene\]\] : \[\]\), \.\.\.credit\.edited \?\? \[\]\]/,
        'the site: the cut, the scene, the edit')
    // And the sentence a plate without a licence has for it is not drawn beside a licence.
    assert.match(service, /credit\.scene && !credit\.licence && SCENE_TEXT\[credit\.scene\] \? words\(SCENE_TEXT\[credit\.scene\]\) : ''/)
    assert.deepEqual(Object.keys(plates).filter(id => plates[id].licence && plates[id].scene), [], 'licensed plates of the pack whose painted scene was left out')
})

// A page that states CC0 beside a licence that asks for credit. CC0 is its maker's waiver of every right in
// the picture; the answer of 9 December 2026 puts public domain and CC0 before every licence. A page that
// states both does not say clearly which of the two the picture is under, so it is out whichever way its
// record is written: with a licence (here), and on the ground "cc0" (a later test refuses a licence beside
// that ground). Without this rule such a picture came in under the less free of the two, and a ShareAlike
// one stood in the list of files as "offered under CC BY-SA 4.0".
test('a page that states CC0 beside a licence is refused, however the page writes CC0 and whatever the licence', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${LICENSED_ID}.webp`]: flat })
    const made = record => ({ ...structuredClone(record), picture: pinned(flat) })
    const tried = (record, change) => { const plate = made(record); change(plate); return runImport({ [LICENSED_ID]: plate }, { pictures }) }
    const beside = (licence) => new RegExp(`"pageSays\\.licence": the page states CC0 beside ${licence.replace('.', '\\.')}\\. A picture whose maker gave up their rights in it `
        + 'with CC0 is under no licence that asks for credit, and comes in on the ground "cc0" before any licence; a page that states both does not say '
        + 'clearly what the picture is under, and such a plate stays out of the pack')
    const WAYS = ['CC-Zero', 'CC0', 'Cc-zero', 'CC0 1.0', 'CC0-1.0 Universal Public Domain Dedication', 'Creative Commons Zero',
        'https://creativecommons.org/publicdomain/zero/1.0/']
    try {
        // As they are, the four records pass.
        const kinds = [
            ['a person\'s own picture under CC BY-SA 3.0', OWN_WORK_RECORD, 'CC BY-SA 3.0'],
            ['a person\'s own picture under CC BY 4.0', ATTRIBUTION_RECORD, 'CC BY 4.0'],
            ['a scan that rests on CC BY-SA 4.0 alone', LICENSED_RECORD, 'CC BY-SA 4.0'],
            ['an account\'s own work under CC BY-SA 4.0', BY_ACCOUNT_RECORD, 'CC BY-SA 4.0'],
        ]
        for (const [what, record, licence] of kinds)
            assert.equal(made(record).licence.name + ' ' + made(record).licence.version, licence, what)
        const plain = await Promise.all(kinds.map(([, record]) => tried(record, () => {})))
        kinds.forEach(([what], at) => assert.equal(plain[at].code, 0, `${what}, as it is: ${plain[at].stderr}`))

        // CC0 in the page's statement, before the licence and after it, in every way a page writes it.
        const stated = [
            ...WAYS.map(way => [`"${way}" before the licence of a person's own picture`, OWN_WORK_RECORD, 'CC BY-SA 3.0', plate => { plate.pageSays.licence = `${way} | ${plate.pageSays.licence}` }]),
            ...kinds.slice(1).map(([what, record, licence]) => [`"CC-Zero" after the licence of ${what}`, record, licence, plate => { plate.pageSays.licence += ' | CC-Zero' }]),
            // And where the record quotes the page's sentence about CC0 among its words for the licence.
            ['the page\'s CC0 sentence among the quoted words', OWN_WORK_RECORD, 'CC BY-SA 3.0', plate => {
                plate.read.licence.push({ field: 'Licensing', words: 'This file is made available under the Creative Commons CC0 1.0 Universal Public Domain Dedication.' })
            }],
        ]
        const runs = await Promise.all(stated.map(([, record, , change]) => tried(record, change)))
        stated.forEach(([what, , licence], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, beside(licence), what)
        })

        // A public-domain statement beside a person's own picture is read however the page writes its capitals.
        for (const words of ['Public Domain Dedication', 'PUBLIC DOMAIN', 'Public-Domain']) {
            const run = await tried(OWN_WORK_RECORD, plate => { plate.pageSays.licence += ` | ${words}` })
            assert.notEqual(run.code, 0, `"${words}" beside a person's own picture: the import took it`)
            assert.match(run.stderr, /"pageSays\.licence": the page states beside the licence that the picture is in the public domain\. That speaks against the file being the own work of the one the record names/, words)
        }
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// Where the page names the holder of the copyright only as the account that put the file there, the
// account's name as the page prints it is the name, if nothing else on the page speaks against it. The
// record says that it is so ("licence.holder"), and is then held to three things: the licence stands
// in the words "I, the copyright holder of this work", the page's source field says "Own work", and
// the page states no public domain and names nobody else the file comes from. That is the rule for a
// record without a ground. Where the plate itself stands on a ground, the last two fall: that is the
// test of a page that speaks as the holder of the file, further down.
test('a picture whose page names its holder only as an account is credited to the account, if nothing on the page speaks against it', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${LICENSED_ID}.webp`]: flat })
    const account = { ...structuredClone(BY_ACCOUNT_RECORD), picture: pinned(flat) }
    const tried = change => { const plate = structuredClone(account); change(plate); return runImport({ [LICENSED_ID]: plate }, { pictures }) }
    try {
        const run = await runImport({ [LICENSED_ID]: account }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [LICENSED_ID]: BY_ACCOUNT_CREDIT })
        const refused = [
            ['the licence does not stand in the holder\'s own words', plate => { plate.read.licence = [{ field: 'Licensing', words: sentenceOf('CC BY-SA', '4.0') }] },
                /"read\.licence": the page's words "I, the copyright holder of this work", in which the licence stands where the page names the holder only as the account/],
            ['the source field does not say that it is the uploader\'s own work', plate => { plate.read.ownWork = [{ field: 'Source', words: 'Scanned from a book' }] },
                /"read\.ownWork": the words of the page's source field that say that the file is the uploader's own work/],
            ['no words of the source field', plate => delete plate.read.ownWork, /"read\.ownWork": the words of the page's source field/],
            ['a public-domain statement beside it', plate => { plate.pageSays.licence += ' | CC-PD-Mark | PD-old-100-expired' },
                /"pageSays\.licence": the page states beside the licence that the picture is in the public domain\. That speaks against the file being the account's own to license: the page does not say clearly whom the licence asks to be named, and such a plate stays out of the pack/],
            ['somebody else the file comes from', plate => { plate.scan.by = 'Gallica Digital Library'; plate.read.scanBy = [{ field: 'Source/Photographer', words: 'This file comes from Gallica Digital Library' }] },
                /"scan\.by": the page names somebody else the file comes from\. That speaks against the file being the account's own to license/],
            ['without the word that the holder is an account, and no author field', plate => delete plate.licence.holder, /"read\.licenceAuthor": the words of the page's author field that name Reedpainter/],
            ['a holder that is no account', plate => { plate.licence.holder = 'museum' }, /"licence\.holder": "account", where the page names the holder of the copyright only as the account that put the file there; left out otherwise/],
        ]
        const runs = await Promise.all(refused.map(([, change]) => tried(change)))
        refused.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
        })
        // The same holds for a scan: an old plate that the account scanned itself, with nothing on its page but the
        // account's own licence. It rests on that licence alone and is credited as a scan by the account.
        const scanned = structuredClone(account)
        delete scanned.licence.of
        const ofAScan = await runImport({ [LICENSED_ID]: scanned }, { pictures, mode: [] })
        assert.equal(ofAScan.code, 0, ofAScan.stderr)
        const { of, ...asAScan } = BY_ACCOUNT_CREDIT.licence
        assert.deepEqual(ofAScan.written.credits, { [LICENSED_ID]: { ...BY_ACCOUNT_CREDIT, licence: asAScan } })
        // A licence that stands in its holder's own words needs the holder: the author field's name, or the word
        // that the page names nobody but the account.
        const unsaid = structuredClone(scanned)
        delete unsaid.licence.holder
        const whose = await runImport({ [LICENSED_ID]: unsaid }, { pictures })
        assert.notEqual(whose.code, 0)
        assert.match(whose.stderr, /"read\.licenceAuthor": the words of the page's author field that name Reedpainter \(with "field": "Author", or whatever the page calls that field\)\. A file whose licence stands in the words "I, the copyright holder of this work" is credited to whom that field names/)

        // A page that fails the last two, as the page of a library's scan that an account put there does: it states
        // the public domain beside the licence and gives the library the file comes from. Without a ground it is
        // refused twice over.
        const fromALibrary = await tried(plate => {
            delete plate.licence.of
            plate.pageSays.licence += ' | CC-PD-Mark'
            plate.scan.by = 'Gallica Digital Library'
            plate.read.scanBy = [{ field: 'Source/Photographer', words: 'This file comes from Gallica Digital Library' }]
        })
        assert.notEqual(fromALibrary.code, 0)
        assert.match(fromALibrary.stderr, /"pageSays\.licence": the page states beside the licence that the picture is in the public domain\. That speaks against the file being the account's own to license/)
        assert.match(fromALibrary.stderr, /"scan\.by": the page names somebody else the file comes from\. That speaks against the file being the account's own to license/)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A picture under a licence may be edited after the cut as a plate in the public domain may: the edit
// changes how much of a pixel shows, and nothing else. Its credit then carries what was done, which
// the site says in the licence's own line. What changes a colour is refused for it as for every
// plate, and so is a larger picture that an upscaler enlarged: such a picture holds pixels that are
// no pixel of its source.
test('an edited picture under a licence passes and its credit says what was done; a change of colour and an upscaled picture are refused', needsPython, async () => {
    const edited = flatPicture(446, 684, [120, 130, 90, 255])
    const pictures = picturesOf({ [`${LICENSED_ID}.webp`]: edited })
    const record = editedRecord(pinned(flatPicture()), pinned(edited))
    try {
        const run = await runImport({ [LICENSED_ID]: record }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [LICENSED_ID]: EDITED_CREDIT })
        assert.deepEqual(creditOf(record), EDITED_CREDIT)
        assert.match(run.stderr, /; 1 picture files offered under a ShareAlike licence; 0 with a painted scene left out; 1 edited; /)
        // The list beside the pictures says what was done to the file: the cut, and what the edit did.
        assert.deepEqual(rowsOf(run.written.shareAlike).map(row => [row[0], row[10]]), [[`${LICENSED_ID}.webp`, 'cut to the card, background removed, edges softened']])
        // The pack's file is the edited picture.
        assert.deepEqual(Object.keys(run.written.pictures), [`${LICENSED_ID}.webp`])
        assert.equal(sha256(run.written.pictures[`${LICENSED_ID}.webp`]), sha256(edited))

        const recoloured = structuredClone(record)
        recoloured.edit.ops.push({ op: 'levels', black: 10, white: 240 })
        const levels = await runImport({ [LICENSED_ID]: recoloured }, { pictures })
        assert.notEqual(levels.code, 0)
        assert.match(levels.stderr, /"edit\.ops": a levels operation changes the picture's colours, and the site says that nothing was recoloured/)

        const enlarged = structuredClone(record)
        enlarged.large = {
            size: [400, 600], scan: [200, 300], bytes: 1000, sha256: 'f'.repeat(64),
            upscaled: { by: 'an upscaler', tag: 'v0', weights: 'weights.pth', sha256: 'e'.repeat(64), factor: 2, small: { mean: 0.1, worst: 1 } },
        }
        const upscaled = await runImport({ [LICENSED_ID]: enlarged }, { pictures })
        assert.notEqual(upscaled.code, 0)
        assert.match(upscaled.stderr, /"large\.upscaled": the picture is under a licence that asks for credit\. Its credit says what this site changed, and that nothing in it was drawn; an enlarged picture holds pixels that are no pixel of its source: such a plate is not enlarged by an upscaler/)
        // The same holds for a library's scan under a licence without ShareAlike, edited: it passes.
        const scan = changed(LICENSED, plate => { plate.edit = structuredClone(record.edit); plate.edit.masks = Object.fromEntries(Object.entries(record.edit.masks).map(([name, mask]) => [name, { ...mask, file: `${LICENSED}.${name}.png` }])) })
        scan[LICENSED].edit.picture = pinned(readFileSync(join(packDir, `${LICENSED}.webp`)))
        const ofAScan = await runImport(scan)
        assert.equal(ofAScan.code, 0, ofAScan.stderr)
        assert.match(ofAScan.stdout, / \| edited: background removed, edges softened \| CC BY 2\.0, credit to Biodiversity Heritage Library, adapted$/m)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// The freer kinds, which come first where a bird has both: a picture under Creative Commons
// Attribution, which asks for credit and for no licence on a changed picture, and a picture whose
// maker gave up their rights in it with CC0 1.0, which asks for nothing and is a ground of its own.
test('a person\'s own picture under CC BY 4.0 passes without the marks of ShareAlike, and a picture under CC0 passes on its maker\'s word', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${LICENSED_ID}.webp`]: flat })
    const attribution = { ...structuredClone(ATTRIBUTION_RECORD), picture: pinned(flat) }
    const waived = { ...structuredClone(WAIVED_RECORD), picture: pinned(flat) }
    const tried = (record, change) => { const plate = structuredClone(record); change(plate); return runImport({ [LICENSED_ID]: plate }, { pictures }) }
    try {
        const by = await runImport({ [LICENSED_ID]: attribution }, { pictures, mode: [] })
        assert.equal(by.code, 0, by.stderr)
        assert.deepEqual(by.written.credits, { [LICENSED_ID]: ATTRIBUTION_CREDIT })
        assert.deepEqual(rowsOf(by.written.shareAlike), [], 'a picture under CC BY is in no list of ShareAlike files')
        assert.match(by.written.shareAlike, /^No picture of this folder is under such a licence today\.$/m)

        const cc0 = await runImport({ [LICENSED_ID]: waived }, { pictures, mode: [] })
        assert.equal(cc0.code, 0, cc0.stderr)
        assert.deepEqual(cc0.written.credits, { [LICENSED_ID]: WAIVED_CREDIT })
        assert.deepEqual(creditOf(waived), WAIVED_CREDIT)
        assert.match(cc0.stderr, /^1 plates pass: 0 artist, 0 before-1870, 0 us-before-1929, 0 old-publication, 0 printed-by-1849, 1 cc0, 0 died-by-1955; 0 under a licence that asks for credit; /m)

        const refused = [
            ['no words of the page for CC0', plate => delete plate.read.cc0, /"read\.cc0": the words of the page that state CC0 1\.0, with its version or the address of its text/],
            ['words that name no version of CC0', plate => { plate.read.cc0 = [{ field: 'Licensing', words: 'Public domain dedication' }] }, /"read\.cc0": the words of the page that state CC0 1\.0/],
            ['a page that does not state CC0', plate => { plate.pageSays.licence = 'PD-self' }, /"pageSays\.licence": the page's own statement of CC0/],
            ['nobody who made it', plate => delete plate.evidence.maker, /"evidence\.maker": who made the picture and gave up their rights in it, as the page names them/],
            ['a maker the credit does not name', plate => { plate.evidence.maker = 'Sam Pattern' }, /"evidence\.maker": Sam Pattern is not one of those the credit names as having made the picture/],
            ['a licence that asks for credit beside CC0', plate => { plate.pageSays.licence += ' | CC-BY-4.0' }, /"pageSays\.licence": the page states CC BY 4\.0, a licence that asks for credit, and the record has no "licence"/],
            ['somebody else the file comes from', plate => { plate.scan.by = 'Example Museum'; plate.read.scanBy = [{ field: 'Source', words: 'Example Museum' }] },
                /"scan\.by": the page names somebody else the file comes from, which speaks against the picture being its maker's to give up/],
        ]
        const runs = await Promise.all(refused.map(([, change]) => tried(waived, change)))
        refused.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
        })
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// The painted scenes. The search of the books at the Internet Archive found 90 plates whose bird stands in a
// painted scene. "scenes" in decisions.json has a row for each, by its leaf, with what became of it: brought in
// with its scene left out ("in", with the batch it came with), skipped, with the reason, or cut with the scene
// left out and not in the pack yet ("waits", with what is to be looked at first and the settings of the cut).
// A plate can join the list later (answered on 11 December 2026): a row for a leaf that the search did not list
// says so ("later": how the leaf came to the list), is brought in ("in") and is counted apart from the search's
// rows. So the two numbers of the search are typed here once, and the list's own numbers follow the list.
// The rows are held to the pack here, in both directions: a plate that was brought in has the record of that
// leaf, the record says "scene", the plate is in the pack and its credit says "scene"; and no other record
// and no other credit says so. The import refuses the same on its own; this holds the committed files to it,
// and the list to being whole.
// A row can also bring in a plate whose scene an edit took away after the plain cut (answered on 12 December 2026),
// where the cutter cannot leave the scene out: by the bird's mask, with what the tool lets stay under the bird. The cut
// left nothing out there, so the record does not say "scene" and the credit has no sentence about a scene that the
// cut removed: the record has an edit that takes the background away with the bird's mask, and the credit says what
// that edit did. `byAnEdit` tells such a row by its record.
const scenes = decisions.scenes.plates
const scenesIn = scenes.filter(row => row.state === 'in')
// A plate that was brought in can be held back to be looked at again, by one line under "held": its row stays as it
// is, its record goes on saying that its scene was left out, and it is no plate of the pack while the line stands.
// `scenesShown` are the rows whose plate the pack holds.
const scenesShown = scenesIn.filter(row => !(String(row.card) in held))
const takesTheBackgroundAway = plate => plate?.edit?.masks?.bird !== undefined
    && plate.edit.ops.some(op => op.op === 'remove-background' && op.keep?.includes('bird'))
const byAnEdit = row => everything[String(row.card)]?.scene === undefined
// `scenesLeftOut` are those of them whose painted scene the cut left out: the record says "scene", the credit says
// "painted scene removed", and every count of "plates whose painted scene was left out" is of these. A row whose
// scene an edit took away is shown too and is none of them: its credit says what the edit did (the test of the list
// of painted scenes holds it to that).
const scenesLeftOut = scenesShown.filter(row => !byAnEdit(row))
const scenesWaiting = scenes.filter(row => row.state === 'waits')
// What the search of the books found: its rows, and the leaves they stand on (one leaf stands for two cards).
const SEARCH_FOUND = { rows: 90, leaves: 89 }
const scenesOfTheSearch = scenes.filter(row => row.later === undefined)
const scenesListedLater = scenes.filter(row => row.later !== undefined)
const NOT_WHOLE = /^The bird cannot be taken out of its painted scene whole[.:]/
// What a row that waits begins with, and what the line of the held list begins with where such a plate has a record.
const WAITS = /^Cut with its scene left out, and not in the pack yet\. To be looked at first: \S/
const SCENE_WAITS = /^The plate is a painted scene, and the cut that leaves its scene out is not in the pack yet/
// The settings a cut can have (CUT in scripts/plates/import-plates.py).
const CUT_SETTINGS = ['turn', 'box', 'threshold', 'minArea', 'holeArea', 'wash', 'washTolerance', 'white', 'leaveOut']
test('every painted scene of the books has its state, and the ones that were brought in say that their scene was left out', () => {
    assert.equal(scenesOfTheSearch.length, SEARCH_FOUND.rows, 'the painted scenes the search found')
    assert.equal(scenes.length, SEARCH_FOUND.rows + scenesListedLater.length, 'the rows of the list: the search\'s, and those that were listed later')
    const names = new Map([...json('src/assets/data/master.json'), ...json('src/assets/data/hummingbirds.json')].map(card => [card.id, card['Common name']]))
    for (const row of scenes) {
        const where = `${row.card} ${row.bird}, ${row.leaf}`
        assert.equal(names.get(row.card), row.bird, where)
        assert.match(row.leaf, /^https:\/\/archive\.org\/details\/[\w.-]+\/page\/n\d+\/mode\/1up$/, where)
        if (row.state === 'in') {
            // A row that was listed later says how its leaf came to the list, after its batch.
            assert.deepEqual(Object.keys(row), ['card', 'bird', 'leaf', 'state', 'batch', ...(row.later === undefined ? [] : ['later'])], where)
            assert.ok(Number.isInteger(row.batch) && row.batch >= 1, where)
            assert.ok(row.later === undefined || (typeof row.later === 'string' && row.later.trim().length > 20), `${where}: how the leaf came to the list`)
        } else if (row.state === 'waits') {
            assert.deepEqual(Object.keys(row), ['card', 'bird', 'leaf', 'state', 'why', 'cut'], where)
            assert.match(row.why, WAITS, `${where}: what is to be looked at`)
            assert.ok(row.cut && typeof row.cut === 'object' && !Array.isArray(row.cut), `${where}: the settings of the cut`)
            assert.deepEqual(Object.keys(row.cut).filter(setting => !CUT_SETTINGS.includes(setting)), [], `${where}: a setting the cutter does not have`)
        } else {
            assert.deepEqual(Object.keys(row), ['card', 'bird', 'leaf', 'state', 'why'], where)
            assert.equal(row.state, 'skipped', where)
            assert.ok(typeof row.why === 'string' && row.why.trim().length > 20, `${where}: the reason`)
        }
    }
    // A leaf stands once for a card. One leaf stands for two cards: a plate with two of the site's birds on it.
    assert.equal(new Set(scenes.map(row => `${row.card} ${row.leaf}`)).size, scenes.length, 'a leaf is listed twice for one card')
    assert.equal(new Set(scenesOfTheSearch.map(row => row.leaf)).size, SEARCH_FOUND.leaves, 'the leaves of the painted scenes the search found')
    // A row that was listed later is of a leaf that no other row has, and it brings its plate in: a leaf that waits or
    // is skipped is one the search found.
    for (const row of scenesListedLater) {
        assert.equal(row.state, 'in', `${row.card} ${row.bird}: listed later, and not brought in`)
        assert.equal(scenes.filter(other => other.leaf === row.leaf).length, 1, `${row.card} ${row.bird}: listed later, for a leaf the list has already`)
    }
    assert.equal(new Set(scenes.map(row => row.leaf)).size, SEARCH_FOUND.leaves + scenesListedLater.length, 'the leaves of the list')
    assert.equal(new Set(scenesIn.map(row => row.card)).size, scenesIn.length, 'two plates are brought in for one card')
    assert.ok(scenesIn.length > 0, 'no painted scene was brought in')

    for (const row of scenesIn) {
        const id = String(row.card)
        assert.equal(everything[id]?.scan.page, row.leaf, `${id}: the record is not of the leaf that was brought in`)
        // The cut left the scene out and the record says so; or an edit took it away after the plain cut, by the
        // bird's mask, and the record says nothing under "scene". One or the other.
        if (byAnEdit(row)) {
            assert.ok(takesTheBackgroundAway(everything[id]),
                `${id}: the record says neither that the plate's painted scene was left out nor has it an edit that takes the background away with the bird's mask`)
        } else assert.equal(everything[id].scene, 'removed', `${id}: the record does not say that the plate's painted scene was left out`)
        // In the pack; or held back to be looked at again, and for nothing else.
        if (id in held) assert.match(held[id].why, LOOKED_AT_AGAIN, `${id}: brought in and held back`)
        else if (byAnEdit(row)) {
            assert.equal(manifest[id].scene, undefined, `${id}: the credit says that the cut left the plate's painted scene out, and it did not`)
            assert.ok(manifest[id].edited?.includes('background removed'), `${id}: the credit does not say that the background was removed`)
        } else assert.equal(manifest[id].scene, 'removed', `${id}: the credit does not say that the plate's painted scene was left out`)
        assert.equal(everything[id].source.name, ARCHIVE, id)
    }
    const broughtIn = scenesIn.map(row => String(row.card)).sort()
    // No record says "scene" but one that a row brings in, and every row's record says it or was edited as above.
    assert.deepEqual(Object.keys(everything).filter(id => everything[id].scene !== undefined).sort(),
        scenesIn.filter(row => !byAnEdit(row)).map(row => String(row.card)).sort(), 'the records that say "scene"')
    assert.deepEqual(Object.keys(manifest).filter(id => manifest[id].scene !== undefined).sort(),
        scenesShown.filter(row => !byAnEdit(row)).map(row => String(row.card)).sort(), 'the credits that say "scene"')
    // A setting that leaves a painted wash or a rectangle of the page out is said, whatever else the record says.
    assert.deepEqual(Object.keys(everything).filter(id => (everything[id].cut?.wash || everything[id].cut?.leaveOut) && everything[id].scene !== 'removed'), [])

    for (const row of scenes.filter(row => row.state === 'skipped')) {
        const id = String(row.card)
        // The leaf of a plate that was skipped is not in the pack.
        assert.ok(!(id in plates) || everything[id].scan.page !== row.leaf, `${id}: skipped, and its leaf is in the pack`)
        // Skipped because its bird has a plate: the bird has one.
        if (/^The bird has a plate already/.test(row.why)) assert.ok(id in plates, `${id}: skipped for a plate the bird does not have`)
        // Skipped for another plate of the same bird: that one was brought in.
        if (/^Another plate of this bird was brought in/.test(row.why)) assert.ok(broughtIn.includes(id), `${id}: skipped for a plate that was not brought in`)
    }
    // A plate that waits is not in the pack: no picture, no credit, and no record that says its scene was left out. Where
    // its leaf has a record, that record is of the plain cut and is held back, and its line says why.
    assert.equal(new Set(scenesWaiting.map(row => row.card)).size, scenesWaiting.length, 'two plates wait for one card')
    for (const row of scenesWaiting) {
        const id = String(row.card)
        assert.ok(!(id in plates), `${id}: its plate waits, and the pack has a plate of the bird`)
        assert.ok(!broughtIn.includes(id), `${id}: one plate of the bird waits and another was brought in`)
        if (id in everything) {
            assert.equal(everything[id].scan.page, row.leaf, `${id}: the record is of another leaf than the one that waits`)
            assert.match(held[id]?.why ?? '', SCENE_WAITS, `${id}: its plate waits, and the line that holds its record back does not say so`)
        }
    }
    // A record that is held back for its painted scene is one of the scenes that were skipped for it, or one that waits.
    for (const [id, entry] of Object.entries(held)) {
        if (!/^The plate is a painted scene/.test(entry.why)) continue
        const row = scenes.find(row => row.leaf === everything[id].scan.page)
        if (SCENE_WAITS.test(entry.why)) assert.equal(row?.state, 'waits', `${id}: held back until its cut is brought in, and "scenes" has no cut of it that waits`)
        else assert.ok(row?.state === 'skipped' && NOT_WHOLE.test(row.why), `${id}: held back for its painted scene, which "scenes" does not skip for that`)
    }
})

// The guide's own sentence of what became of the painted scenes (scripts/plates/README.md, between the marks
// "<!-- scenes -->" and "<!-- /scenes -->") counts the search's rows of the list: three numbers by a row's state,
// whose sum is the number of those rows, the sentence's own first number; and under it a line for each kind of row
// that is not shown, by the reason the row begins with, whose numbers add up to the rows that are skipped. The project
// notes' sentence of the same counts is held by the test of the pack's numbers, whose pattern fits the notes' words
// alone. This sentence had no test, and a merge whose two sides had both moved its first count left it wrong.
const SCENES_SAID = new RegExp('^Of the (\\d+), (\\d+) (?:is|are) in the pack with the scene left out \\(`"state": "in"`[^()]*\\), '
    + '(\\d+) (?:was|were) cut with the scene left out and (?:is|are) not in the pack yet \\(`"state": "waits"`\\), and '
    + '(\\d+) (?:is|are) not shown \\(`"state": "skipped"`[^()]*\\):')
// The lines under the sentence, each with the rows it counts, by the reason a row begins with. The first also says
// how many of its rows were not cut and how many were cut and waited; the second counts every row that is skipped
// for none of the three other reasons.
const SCENE_HAS_A_PLATE = /^The bird has a plate already/
const SCENE_WAS_NOT_CUT = /^The bird has a plate already\. It was not cut\./
const SCENE_HAS_NO_CREDIT = /^No credit can be written for the plate/
const SCENE_LINES = [
    { what: 'the bird has a plate already', said: /^- (\d+) (?:is|are) not shown because the bird has a plate already: (\d+) (?:was|were) not cut, and (\d+) (?:was|were) cut with its scene left out and waited /,
        counts: [row => SCENE_HAS_A_PLATE.test(row.why), row => SCENE_WAS_NOT_CUT.test(row.why), row => SCENE_HAS_A_PLATE.test(row.why) && !SCENE_WAS_NOT_CUT.test(row.why)] },
    { what: 'what was known of the plate before any cutting', said: /^- (\d+) (?:was|were) not cut because of what was known of the plate before any cutting:/,
        counts: [row => !SCENE_HAS_A_PLATE.test(row.why) && !SCENE_HAS_NO_CREDIT.test(row.why) && !NOT_WHOLE.test(row.why)] },
    { what: 'no credit can be written', said: /^- (\d+) (?:was|were) not cut because no credit can be written for it\./, counts: [row => SCENE_HAS_NO_CREDIT.test(row.why)] },
    { what: 'the bird cannot be taken out of its painted scene whole', said: /^- (\d+) (?:was|were) cut and (?:is|are) not shown, because the bird cannot be taken out of its painted scene whole:/,
        counts: [row => NOT_WHOLE.test(row.why)] },
]
const scenesSaidProblems = (guide, rows) => {
    const said = guide.match(/<!-- scenes -->\n([^]*?)\n<!-- \/scenes -->/)?.[1]
    if (said === undefined) return ['scripts/plates/README.md no longer has its sentence of what became of the painted scenes between its two marks']
    const [sentence, ...lines] = said.split(/\n+(?=- )/).map(part => part.replace(/\s+/g, ' ').trim())
    const numbers = sentence.match(SCENES_SAID)?.slice(1).map(Number)
    if (!numbers) return ['scripts/plates/README.md: the sentence after the mark "<!-- scenes -->" no longer counts the rows by their state ("Of the …, … are in the pack …")']
    const search = rows.filter(row => row.later === undefined)
    const skipped = search.filter(row => row.state === 'skipped')
    const found = []
    const hold = (what, typed, counted) => { if (typed !== counted) found.push(`scripts/plates/README.md, the painted scenes: ${what} is ${typed} in the sentence, and the list has ${counted}`) }
    hold('the number of the search\'s rows', numbers[0], search.length)
    ;['in', 'waits', 'skipped'].forEach((state, at) => hold(`the number of rows with the state "${state}"`, numbers[at + 1], search.filter(row => row.state === state).length))
    if (numbers[1] + numbers[2] + numbers[3] !== numbers[0])
        found.push(`scripts/plates/README.md, the painted scenes: the three numbers by state add up to ${numbers[1] + numbers[2] + numbers[3]}, and the sentence's first number is ${numbers[0]}`)
    if (lines.length !== SCENE_LINES.length) return [...found, `scripts/plates/README.md, the painted scenes: ${lines.length} lines under the sentence, and the rows that are not shown are of ${SCENE_LINES.length} kinds`]
    const first = SCENE_LINES.map(({ what, said: pattern, counts }, at) => {
        const typed = lines[at].match(pattern)?.slice(1).map(Number)
        if (!typed) { found.push(`scripts/plates/README.md, the painted scenes: line ${at + 1} under the sentence no longer counts the rows that are not shown because ${what}`); return 0 }
        counts.forEach((fits, n) => hold(`line ${at + 1} (${what}), number ${n + 1}`, typed[n], skipped.filter(fits).length))
        return typed[0]
    })
    const sum = first.reduce((sum, n) => sum + n, 0)
    if (sum !== numbers[3]) found.push(`scripts/plates/README.md, the painted scenes: the lines under the sentence add up to ${sum}, and the sentence says that ${numbers[3]} are not shown`)
    return found
}

test('the guide\'s sentence of the painted scenes counts the rows of the list by their state, and its lines count the rows that are not shown by their reason', () => {
    const guide = read('scripts/plates/README.md')
    assert.deepEqual(scenesSaidProblems(guide, scenes), [])
    // And the rule can fail. The first number one lower: it is no longer the number of rows, nor the sum of the three.
    const sentence = guide.match(/<!-- scenes -->\nOf the (\d+), (\d+) /)
    assert.ok(sentence, 'the sentence to try the rule on')
    const lower = guide.replace(sentence[0], sentence[0].replace(`, ${sentence[2]} `, `, ${sentence[2] - 1} `))
    assert.deepEqual(scenesSaidProblems(lower, scenes), [
        `scripts/plates/README.md, the painted scenes: the number of rows with the state "in" is ${sentence[2] - 1} in the sentence, and the list has ${sentence[2]}`,
        `scripts/plates/README.md, the painted scenes: the three numbers by state add up to ${sentence[1] - 1}, and the sentence's first number is ${sentence[1]}`])
    // The sentence's own first number one lower: it is neither the number of the search's rows nor the sum of the three.
    assert.deepEqual(scenesSaidProblems(guide.replace(sentence[0], sentence[0].replace(`Of the ${sentence[1]},`, `Of the ${sentence[1] - 1},`)), scenes), [
        `scripts/plates/README.md, the painted scenes: the number of the search's rows is ${sentence[1] - 1} in the sentence, and the list has ${sentence[1]}`,
        `scripts/plates/README.md, the painted scenes: the three numbers by state add up to ${sentence[1]}, and the sentence's first number is ${sentence[1] - 1}`])
    // One row's state changed in a copy of the list: a row that waits is brought in, and two numbers of the sentence are wrong.
    const brought = scenes.map((row, at) => at === scenes.findIndex(other => other.state === 'waits') ? { ...row, state: 'in' } : row)
    assert.deepEqual(scenesSaidProblems(guide, brought).map(problem => problem.match(/the number of rows with the state "\w+"/)?.[0]),
        ['the number of rows with the state "in"', 'the number of rows with the state "waits"'])
    // One of the lines under the sentence one higher: it is no longer the count of its rows, and the lines no longer add up.
    const line = guide.match(/\n- (\d+) (?:was|were) cut and (?:is|are) not shown, because the bird cannot be taken out of its painted scene whole:/)
    assert.ok(line, 'the line to try the rule on')
    const higher = guide.replace(line[0], line[0].replace(`- ${line[1]} `, `- ${Number(line[1]) + 1} `))
    assert.deepEqual(scenesSaidProblems(higher, scenes), [
        `scripts/plates/README.md, the painted scenes: line 4 (the bird cannot be taken out of its painted scene whole), number 1 is ${Number(line[1]) + 1} in the sentence, and the list has ${line[1]}`,
        `scripts/plates/README.md, the painted scenes: the lines under the sentence add up to ${Number(sentence[1]) - Number(sentence[2]) - scenesWaiting.length + 1}, and the sentence says that ${Number(sentence[1]) - Number(sentence[2]) - scenesWaiting.length} are not shown`])
    // A sentence that lost its form, and a guide without the two marks, are named.
    assert.match(scenesSaidProblems(guide.replace('<!-- scenes -->\nOf the ', '<!-- scenes -->\nAmong the '), scenes)[0], /no longer counts the rows by their state/)
    assert.match(scenesSaidProblems(guide.replace('<!-- /scenes -->', ''), scenes)[0], /no longer has its sentence of what became of the painted scenes between its two marks/)
})

// ---- What the pack can take since 11 December 2026 ------------------------------------------------
//
// Four things were answered on 11 December 2026, each where the pack's rules said no until then: a file whose page
// says that it was changed after the scan was made may be shown, and its record quotes what the page says was changed
// (the tests of "pageSays.changed", further up and here); a row of a file's embedded data that names a photographer
// of the scan as the holder of a copyright holds no plate back, as a row that names the scanning library holds none,
// and the plate's own ground decides; a plate whose painted scene the cut left out may be edited after the cut; and a
// plate may show the female alone where the sheet has no other figure of the bird, with a credit that says so.
// Each is shown here on records that are made up, or on a plate of the pack with one thing changed.

test('the import takes a record that quotes what its page says was changed in the file, and the plates that are held back for it lack only their pictures', needsPython, async () => {
    const inTheField = await runImport(changed(ONE_VERSION, plate => { plate.pageSays.changed = { words: 'Cropped and colour-corrected from BHL original', where: 'Other versions' } }))
    assert.equal(inTheField.code, 0, inTheField.stderr)
    const inTheHistory = await runImport(twoVersions(says => { says.changed = { words: 'lightened', where: 'file history' } }))
    assert.equal(inTheHistory.code, 0, inTheHistory.stderr)
    // The plates that are held back today because their page says that the file was changed, each with the record the
    // rule asks for, made here from the list above: held back, each passes; shown, each lacks its picture and nothing else.
    const waiting = Object.fromEntries(Object.entries(SAID_TO_BE_CHANGED).filter(([id]) => id in held && everything[id].pageSays.changed === undefined)
        .map(([id, [words, where]]) => { const plate = structuredClone(everything[id]); plate.pageSays.changed = { words, where }; return [id, plate] }))
    if (Object.keys(waiting).length === 0) return
    const heldBack = await runImport(waiting, { heldBack: Object.fromEntries(Object.keys(waiting).map(id => [id, held[id]])) })
    assert.equal(heldBack.code, 0, heldBack.stderr)
    const shown = await runImport(waiting)
    for (const id of Object.keys(waiting)) assert.match(shown.stderr, new RegExp(`^${id} .*: the picture ${id}\\.webp is not there$`, 'm'))
    assert.match(shown.stderr, new RegExp(`\\n${Object.keys(waiting).length} problem\\(s\\); nothing written\\.\\n$`))
})

// The grounds that rest on the plate itself: on the death of who drew it, on the year it was made or published, on
// its book. A waiver of the file's maker (cc0) and a licence rest on what somebody says of the file.
const PLATES_OWN_GROUNDS = GROUNDS.filter(ground => ground !== 'cc0')
const copyrightRows = plate => Object.entries(plate.pageSays.embedded ?? {}).filter(([name, value]) => COPYRIGHT_ROW.test(name) || COPYRIGHT_ROW.test(value))

test('a row of a file\'s embedded data that names a holder of a copyright holds no plate back, where the plate stands on a ground of its own', needsPython, async () => {
    // The records that quote such a row, in the pack or held back: each stands on a ground that rests on the plate.
    const withARow = Object.keys(everything).filter(id => copyrightRows(everything[id]).length > 0)
    assert.ok(withARow.some(id => id in plates), 'no plate of the pack quotes a row of embedded data that speaks of a copyright')
    assert.deepEqual(withARow.filter(id => !PLATES_OWN_GROUNDS.includes(everything[id].ground)), [], 'a row on a copyright beside a ground that does not rest on the plate')
    assert.match(read(script), /^PLATES_OWN_GROUNDS = tuple\(ground for ground in GROUNDS if ground != CC0\)$/m)

    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${LICENSED_ID}.webp`), picture)
        const pin = { bytes: picture.length, sha256: sha256(picture) }
        const PHOTOGRAPHER = { 'Copyright holder': '©2012 A Photographer' }
        const importOf = plate => runImport({ [LICENSED_ID]: plate }, { pictures })
        const withRows = (record, rows) => { const plate = { ...structuredClone(record), picture: pin }; plate.pageSays.embedded = rows; return plate }

        // A plate of the pack that stands on its artist's death, with a photographer's row quoted: it passes.
        const onItsOwnGround = await runImport(changed(ONE_VERSION, plate => { plate.pageSays.embedded = PHOTOGRAPHER }))
        assert.ok(PLATES_OWN_GROUNDS.includes(plates[ONE_VERSION].ground))
        assert.equal(onItsOwnGround.code, 0, onItsOwnGround.stderr)

        // A made-up plate that rests on a licence alone: it passes as it is, and with a row that speaks of no copyright;
        // with a photographer's row on a copyright it is refused, because nothing but the file's licence carries it.
        assert.equal(LICENSED_RECORD.ground, undefined)
        const alone = await importOf({ ...structuredClone(LICENSED_RECORD), picture: pin })
        assert.equal(alone.code, 0, alone.stderr)
        const scanner = await importOf(withRows(LICENSED_RECORD, { Author: 'Zeutschel Omniscan 12' }))
        assert.equal(scanner.code, 0, scanner.stderr)
        const refused = await importOf(withRows(LICENSED_RECORD, PHOTOGRAPHER))
        assert.notEqual(refused.code, 0, 'a row on a copyright beside a licence alone: the import took it')
        assert.match(refused.stderr, new RegExp('"pageSays\\.embedded": the file\'s embedded data speaks of a copyright \\(Copyright holder: ©2012 A Photographer\\)\\. '
            + `Such a row holds no plate back where the plate itself stands on a ground \\(${PLATES_OWN_GROUNDS.join(', ')}\\); `
            + 'this record rests on the file\'s licence alone, and beside such a row it is not clear whose the file is to give'))
        // The same for the other rows a page can have on a copyright, by their names or by their values.
        for (const rows of [{ 'Usage terms': 'all rights reserved' }, { 'Copyright status': 'Copyrighted' }, { Credit: '(c) 2012 A Photographer' }, { 'Online copyright statement': 'www.example.org' }])
            assert.match((await importOf(withRows(LICENSED_RECORD, rows))).stderr, /"pageSays\.embedded": the file's embedded data speaks of a copyright/, JSON.stringify(rows))
        // And for a picture whose maker gave up their rights in it: that is a word about the file too.
        const waived = await importOf(withRows(WAIVED_RECORD, PHOTOGRAPHER))
        assert.match(waived.stderr, /"pageSays\.embedded": the file's embedded data speaks of a copyright .* this record rests on the ground cc0, which is a word about the file/)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A plate whose painted scene the cutter left out can be edited after the cut. Its record then says both: "scene",
// with its row in the list of painted scenes, and "edit", with the bird's mask where a background is taken away or
// an edge fades. "picture" is the cut with the scene left out, the pack's file is "edit.picture", and the credit the
// import writes says both, which the site turns into two lines ("Edited for Wingsearch: painted scene removed." and
// "Edited for Wingsearch: background removed, edges softened").
test('a plate whose painted scene the cut left out and that was edited after the cut says both, in its record and in its credit', needsPython, async () => {
    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const [cut, edited] = [flatPicture(), flatPicture(446, 684, [120, 110, 90, 255])]
        const pin = data => ({ bytes: data.length, sha256: sha256(data) })
        assert.notEqual(pin(cut).sha256, pin(edited).sha256)
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), edited)
        const edit = {
            outcome: 'remove-background',
            why: 'The cut leaves the painted sky out and keeps a block of painted reeds behind the bird.',
            ops: [{ op: 'remove-background', keep: ['bird'] }, { op: 'fade', edge: 'bottom', mask: 'bird' }],
            masks: { bird: { file: `${MADE_UP_ID}.bird.png`, sha256: '7'.repeat(64) } },
            credit: 'Edited for Wingsearch: background removed, edges softened',
            picture: pin(edited),
        }
        const both = { ...structuredClone(MADE_UP_RECORD), picture: pin(cut), scene: 'removed', cut: { wash: [[120, 80]] }, edit }
        const row = { card: Number(MADE_UP_ID), bird: both.bird, leaf: both.scan.page, state: 'in', batch: 1 }
        const importOf = (plate, rows = [row]) => runImport({ [MADE_UP_ID]: plate }, { pictures, mode: [], scenes: { plates: rows } })

        const said = await importOf(both)
        assert.equal(said.code, 0, said.stderr)
        const credit = { ...MADE_UP_CREDIT, scene: 'removed', edited: ['background removed', 'edges softened'] }
        assert.deepEqual(said.written.credits, { [MADE_UP_ID]: credit })
        assert.deepEqual(creditOf(both), credit)
        assert.match(said.stderr, /^1 plates pass: .*; 1 with a painted scene left out; 1 edited; /m)
        assert.ok(said.written.pictures[`${MADE_UP_ID}.webp`].equals(edited), 'the pack\'s file is the edited picture')
        // A row that is listed later, for a leaf the search of the books did not list, brings its plate in like any other.
        const later = await importOf(both, [{ ...row, later: 'Not of the search of the books: for this test.' }])
        assert.equal(later.code, 0, later.stderr)

        const refused = async (what, plate, rows, message) => {
            const run = await importOf(plate, rows)
            assert.notEqual(run.code, 0, `${what}: the import took it`)
            assert.match(run.stderr, message, what)
            assert.equal(run.written, undefined, what)
        }
        const without = (plate, ...fields) => { const copy = structuredClone(plate); for (const field of fields) delete copy[field]; return copy }
        // One of the two not said: the record without "scene", and the record with its edit and no row that brings it in.
        await refused('an edited scene plate whose record does not say that its scene was left out', without(both, 'scene'), [row],
            /"scene": the plate is a painted scene that was brought in with its scene left out \("scenes" in decisions\.json\), and the record does not say so/)
        await refused('an edited scene plate that no row brings in', both, [],
            /"scene": the record says that the plate's painted scene was left out, and "scenes" in decisions\.json does not bring it in/)
        await refused('an edited scene plate whose row waits', both, [{ ...row, state: 'waits', why: 'for this test', cut: both.cut }],
            /"scene": the record says that the plate's painted scene was left out, and "scenes" in decisions\.json does not bring it in/)
        await refused('a row that brings in another leaf than the record\'s', both, [{ ...row, leaf: both.scan.page.replace('n123', 'n124') }],
            /"scene": "scenes" in decisions\.json brings in another leaf for this card/)
        // The pack's file is the edited picture: the cut alone under the plate's name is refused.
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), cut)
        await refused('the cut in the place of the edited picture', both, [row], /"edit\.picture": the size and SHA-256 are not those of the picture file/)
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), edited)
        // The edit is held as any edit is: a background taken away without the bird's mask, words that are not what was done.
        const noMask = structuredClone(both)
        noMask.edit.masks = {}
        noMask.edit.ops = [{ op: 'remove-background', keep: [] }]
        noMask.edit.credit = 'Edited for Wingsearch: background removed'
        await refused('a background taken away without the bird\'s mask', noMask, [row], /"edit\.masks": a fade or a removed background needs the bird's mask/)
        const otherWords = structuredClone(both)
        otherWords.edit.credit = 'Edited for Wingsearch: background removed'
        await refused('an edit whose words leave out what was done', otherWords, [row], /"edit\.credit": "Edited for Wingsearch: background removed, edges softened", which is what the operations did/)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A plate may show the female alone where the sheet has no other figure of the bird, and its credit then says so
// (answered on 11 December 2026). The record says it ("shows": "female") and quotes the words it rests on
// ("read.shows"), which have a word for the female. The credit says it once. Where the sheet itself letters the word,
// the sentence "The plate names this bird ..." carries "printedName", which then holds the sheet's word for the
// female. Where the sheet letters none, the words are a fetched page's and the credit has a sentence of its own,
// "The plate shows the female.", a string of the pack.
test('a plate that shows the female alone says so in its record, with the words it rests on, and in its credit', needsPython, async () => {
    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), picture)
        const hen = { ...structuredClone(MADE_UP_RECORD), picture: { bytes: picture.length, sha256: sha256(picture) }, shows: 'female', printedName: 'Botaurus lentiginosus. Female' }
        hen.read.name = [{ on: 'plate', words: 'Botaurus lentiginosus. Female.' }, { field: 'description', words: 'Plate 12. Botaurus lentiginosus, the female' }]
        hen.read.shows = [{ on: 'plate', words: 'Female.' }, { field: 'description', words: 'Plate 12. Botaurus lentiginosus, the female' }]
        const importOf = plate => runImport({ [MADE_UP_ID]: plate }, { pictures, mode: [] })
        const tried = change => { const plate = structuredClone(hen); change(plate); return importOf(plate) }

        const said = await importOf(hen)
        assert.equal(said.code, 0, said.stderr)
        assert.deepEqual(said.written.credits, { [MADE_UP_ID]: { ...MADE_UP_CREDIT, printedName: 'Botaurus lentiginosus. Female' } })
        // The site's sentence for it is a string of the pack, with the place the printed words go.
        assert.ok(strings.includes('The plate names this bird {name}.'))

        // A sheet that letters no word for her: the page's words are quoted, the name the plate prints, where there
        // is one, is the name alone, and the credit says "shows", for which the site has a sentence of its own.
        const unlettered = plate => {
            plate.read.shows = [{ field: 'description', words: 'Plate 12. Botaurus lentiginosus, the female' }]
            delete plate.printedName
            plate.read.name = structuredClone(MADE_UP_RECORD).read.name
            if (plate.read.name === undefined) delete plate.read.name
        }
        const bySentence = await tried(unlettered)
        assert.equal(bySentence.code, 0, bySentence.stderr)
        assert.deepEqual(bySentence.written.credits, { [MADE_UP_ID]: { ...MADE_UP_CREDIT, shows: 'female' } })
        assert.ok(strings.includes('The plate shows the female.'))
        assert.match(read('src/app/plates/plates.service.ts'), /export const SHOWS_FEMALE = phrase\('The plate shows the female\.'\)/)
        const withAName = await tried(plate => { unlettered(plate); plate.printedName = 'Ardea minor'; plate.read.name = [{ on: 'plate', words: 'Ardea minor.' }, { field: 'description', words: 'Plate 12. Botaurus lentiginosus, the female' }] })
        assert.equal(withAName.code, 0, withAName.stderr)
        assert.deepEqual(withAName.written.credits, { [MADE_UP_ID]: { ...MADE_UP_CREDIT, printedName: 'Ardea minor', shows: 'female' } })

        const refused = [
            ['no words it rests on', plate => delete plate.read.shows, /"read\.shows": the words the record rests on where it says that the plate shows the female alone/],
            ['words without where they stand', plate => { plate.read.shows = [{ words: 'Female.' }] }, /"read\.shows": the words the record rests on where it says that the plate shows the female alone/],
            ['a printed name with a word for the female that the quoted lettering does not have', plate => { plate.read.shows = [{ field: 'description', words: 'the female' }] },
                /"printedName": a word for the female that the sheet's lettering quoted under "read\.shows" does not have/],
            ['lettering that has no word for the female', plate => { plate.read.shows = [{ on: 'plate', words: 'Botaurus lentiginosus.' }] },
                /"read\.shows": the words quoted do not say that the plate shows the female/],
            ['words of the page that say nothing of a female', plate => { unlettered(plate); plate.read.shows = [{ field: 'description', words: 'Plate 12. Botaurus lentiginosus' }] },
                /"read\.shows": the words quoted do not say that the plate shows the female/],
            ['words of the page without where they stand', plate => { unlettered(plate); plate.read.shows = [{ words: 'the female' }] },
                /"read\.shows": the words the record rests on where it says that the plate shows the female alone/],
            ['a credit that does not say it', plate => delete plate.printedName, /"printedName": the credit of a plate that shows the female alone says so/],
            ['a credit that names the bird and not the female', plate => { plate.printedName = 'Botaurus lentiginosus. Fem'; plate.read.name[0].words = 'Botaurus lentiginosus. Fem. Female.' },
                /"printedName": the credit of a plate that shows the female alone says so/],
            ['something the site has no words for', plate => { plate.shows = 'young' }, /"shows": what the plate shows of its bird where that is not what the card brings to mind \(female\)/],
            ['words for something the record does not say', plate => delete plate.shows, /"read\.shows": words for something the record does not say \("shows"\)/],
        ]
        const runs = await Promise.all(refused.map(([, change]) => tried(change)))
        refused.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
        })
        // The sheet's own sign or its word in another language is its word.
        const sign = await tried(plate => { plate.printedName = 'Botaurus lentiginosus ♀'; plate.read.name[0].words = 'Botaurus lentiginosus ♀'; plate.read.shows = [{ on: 'plate', words: '♀' }] })
        assert.equal(sign.code, 0, sign.stderr)
        // No record of the pack says it without the words and the credit: the import runs on the committed records
        // (above), and the credit the site has says it in one of the two ways.
        for (const [id, plate] of Object.entries(everything)) {
            if (plate.shows === undefined) continue
            // Where nothing says it, the record has the note that it was read from the plumage, in the words' place.
            if (noteOf(plate, 'sex-from-plumage')) {
                assert.equal(plate.read.shows, undefined, `${id}: the note says that nothing says it, and the record quotes words that do`)
                continue
            }
            assert.ok(plate.read.shows?.length > 0, `${id}: "shows" without its words`)
            if (letteredFemale(plate)) assert.match(plate.printedName?.toLowerCase() ?? '', FEMALE_LETTERED, `${id}: the sheet letters a word for the female, and the name the plate prints does not have it`)
            else if (!(id in held)) assert.equal(manifest[id]?.shows, 'female', `${id}: the sheet letters no word for the female, and the credit does not say that the plate shows her`)
        }
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A credit says what is not known (answered on 12 December 2026). A record may hold notes: what is not known of its
// plate, or is so of it and has to be said. Each note has its kind and what the kind rests on: words quoted from a
// fetched page ("quotes", each with the field of the plate's own page or the address of another fetched page), a
// measure, or the two readings of a lettering. The import writes each note into the plate's credit, and the site has
// one sentence for each kind but one: that the year is not known is said where the year stands.
// The made-up plate of the tests with one note of each kind, each in the form the import takes. Three kinds have none
// here: they are for a file of Wikimedia Commons. The test of a name's ties tries two of them on files of the pack, and
// the test of the notes' form tries the third, a name tied in two steps, on a file of the pack.
const MADE_UP_SPECIES_PAGE = `https://species.wikimedia.org/wiki/${MADE_UP_RECORD.scientific.replaceAll(' ', '_')}`
const MADE_UP_BOOK_TEXT = `${MADE_UP_RECORD.source.page.replace('/details/', '/stream/')}/${MADE_UP_RECORD.source.page.split('/').pop()}_djvu.txt`
const MADE_UP_OTHER_FILE = 'https://commons.wikimedia.org/wiki/File:A_made-up_print_of_another_collection.tif'
// The text of the scan of a second book, which lists the made-up plate's work (a name that a second book ties).
const MADE_UP_OTHER_BOOK = 'https://archive.org/stream/asecondmadeupbookofbirds/asecondmadeupbookofbirds_djvu.txt'
// The page of a person at Wikimedia Commons, for the notes that quote one.
const MADE_UP_PERSON = 'https://commons.wikimedia.org/wiki/Creator:Ann_Example'
const MADE_UP_NOTES = {
    'another-bird': { kind: 'another-bird', bird: 'the Least Bittern (Ixobrychus exilis)',
        quotes: [{ field: 'description', words: 'Plate 12 shows the Least Bittern (Ixobrychus exilis), not the bird its caption names' }] },
    'scan-cuts-figure': { kind: 'scan-cuts-figure', edge: 'right', part: 'the tip of the tail', measure: { scan: [960, 1200], figure: [212, 300, 960, 1011] } },
    'sex-from-plumage': { kind: 'sex-from-plumage', figure: 'a brown bird without the black stripe down the side of the neck',
        quotes: [{ field: 'description', words: 'The male has a black stripe down the side of the neck; the female is brown and has none' }] },
    'maker-unsure': { kind: 'maker-unsure', readings: [['del.', 'lith.'], ['del. et lith.', 'del.']], role: 'creator',
        quotes: [{ field: 'creator', words: 'Example, Ann, 1815-1890' }] },
    // What could not be read at all: where the line stands, what each of two readers made of it, and whom the page names;
    // and the sheet's words for its two birds, as each of two readers read them.
    'maker-line-unread': { kind: 'maker-line-unread', where: 'in the frame under the picture',
        readings: ['one word of about eight letters, not readable letter for letter', 'a guess: one small sloping word'], role: 'creator',
        quotes: [{ field: 'creator', words: 'Example, Ann, 1815-1890' }] },
    'sex-not-told': { kind: 'sex-not-told', readings: ['Male 1. Female 2.', 'Male, 1. Female, 2.: the marks not settled'] },
    'year-not-known': { kind: 'year-not-known', read: ['the date of the book\'s record', 'the lettering under the picture'] },
    // How a name is tied: the name the plate letters as each of two readers read it, and the words that tie it: of the
    // page Wikispecies has for the card's bird, or of a text of the plate's own book. The last is a leaf that letters
    // no name: what each of two readers found on it, the name its own book gives the bird, and Wikispecies' list.
    'name-tie-list': { kind: 'name-tie-list', name: 'Ardea minor', readings: ['ARDEA MINOR.', 'Ardea minor'],
        quotes: [{ in: MADE_UP_SPECIES_PAGE, words: 'Ardea minor Wilson, 1814' }] },
    'name-tie-book': { kind: 'name-tie-book', name: 'Ardea minor', readings: ['ARDEA MINOR.', 'Ardea minor'],
        quotes: [{ in: MADE_UP_BOOK_TEXT, words: 'PLATE 12. Ardea minor, which later writers name Botaurus lentiginosus' }] },
    'name-tie-unlettered': { kind: 'name-tie-unlettered', name: 'Ardea minor', readings: ['no caption, no title and no number', 'no lettering; a plate mark at the foot'],
        quotes: [{ in: MADE_UP_BOOK_TEXT, words: 'List of plates. 12. Ardea minor' }, { in: MADE_UP_SPECIES_PAGE, words: 'Ardea minor Wilson, 1814' }] },
    // No signature and no line of a maker was found on the picture: what each of two readers found, and whom the page names.
    'maker-not-lettered': { kind: 'maker-not-lettered',
        readings: ['the bird\'s name under the picture, and no signature and no line of a maker', 'a caption and a plate number, and no line of an artist or of a printer'], role: 'creator',
        quotes: [{ field: 'creator', words: 'Example, Ann, 1815-1890' }] },
    // The date in the credit is the volume's: the words of the page's date field. And a page that gives a second year.
    'year-of-the-work': { kind: 'year-of-the-work', of: 'volume', quotes: [{ field: 'date', words: '1862' }] },
    'two-years-on-page': { kind: 'two-years-on-page', other: '1859',
        quotes: [{ field: 'date', words: '1862' }, { field: 'description', words: 'A made-up history of shore birds, first issued in parts (1859)' }] },
    // An older name that only the page of another file ties: the name the print letters, as two readings give it alike,
    // the words in which its own book names the bird, and the two fields of the other file's page.
    'name-tie-book-other-file': { kind: 'name-tie-book-other-file', name: 'Wilsons Bittern', readings: ['Wilsons Bittern', 'Wilsons Bittern'], book: 'Ardea minor',
        quotes: [{ in: MADE_UP_BOOK_TEXT, words: 'PLATE 12. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.' },
            { in: MADE_UP_OTHER_FILE, field: 'Old Latin name', words: 'Ardea minor' }, { in: MADE_UP_OTHER_FILE, field: 'New Latin name', words: 'Botaurus lentiginosus' }] },
    // A bird's age that rests on its plumage alone: the age, the print's lettering as two readings give it alike, and
    // the words of the plate's own page that name the bird; neither has a word of an age.
    'age-from-plumage': { kind: 'age-from-plumage', age: 'young', readings: ['Botaurus lentiginosus.', 'Botaurus lentiginosus.'],
        quotes: [{ field: 'description', words: 'Plate 12 shows the American Bittern (Botaurus lentiginosus) among reeds' }] },
    // A lettered name of which one word was not read for certain: the word that was read, which is the first word of
    // the card's scientific name, as two readings give it alike, and the words of the plate's own page that give the
    // card's scientific name, as the record quotes them. The other word is given nowhere.
    'name-word-unsure': { kind: 'name-word-unsure', word: 'Botaurus', readings: ['BOTAURUS', 'BOTAURUS'],
        quotes: [{ field: 'description', words: 'Plate 12 shows the American Bittern (Botaurus lentiginosus) among reeds' }] },
    // A name that a second book ties: the name the print letters, as two readings give it alike; a name of the second
    // book whose species word is the card's; and that book's words: the heading with the lettered name, the name with
    // the card's species word, and the line that lists the plate's own work under the lettered name.
    'name-tie-other-book': { kind: 'name-tie-other-book', name: 'Ardea minor', readings: ['ARDEA MINOR.', 'ARDEA MINOR.'], older: 'Ardea lentiginosus',
        quotes: [{ in: MADE_UP_OTHER_BOOK, words: 'ARDEA MINOR, Wils.' }, { in: MADE_UP_OTHER_BOOK, words: 'Ardea lentiginosus, Mont. Orn. Dict., Suppl.' },
            { in: MADE_UP_OTHER_BOOK, words: 'Ardea minor, Wils., Made-Up History of Shore Birds, vol. ii. pl. 12.' }] },
    // A name tied in two steps (answered on 14 December 2026): the heading of the plate's account in its own book, the earlier
    // name that account gives the bird, and that earlier name in the list of names of the card's species at Wikispecies.
    'name-tie-book-list': { kind: 'name-tie-book-list', name: 'Ardea minor', readings: ['ARDEA MINOR.', 'ARDEA MINOR.'], earlier: 'Ardea mokoho',
        quotes: [{ in: MADE_UP_BOOK_TEXT, words: 'PLATE 12. ARDEA MINOR. (THE LESSER BITTERN).' }, { in: MADE_UP_BOOK_TEXT, words: 'Ardea mokoho, Vieill. Nouv. Dict. xiv. p. 440.' },
            { in: MADE_UP_SPECIES_PAGE, words: 'Ardea mokoho (protonym)' }] },
    // A maker's years that rest on a name (answered on 14 December 2026): the print's line as two readings give it, alike but
    // for a space, the lettered name, and the heading and the other names of the one person's page whose years the credit has.
    'maker-years-by-name': { kind: 'maker-years-by-name', readings: ['A. Example lith.', 'A.Example lith.'], name: 'A. Example', did: 'lithographer',
        quotes: [{ in: MADE_UP_PERSON, field: 'heading', words: 'Ann Example (1815–1890)' }, { in: MADE_UP_PERSON, field: 'Alternative names', words: 'A. Example; Example, A.' }] },
    // A print that letters who put it on stone and nobody as having drawn it (answered on 14 December 2026): the line as two
    // readings give it, alike but for a space, and what its word says that one did.
    'drawer-not-lettered': { kind: 'drawer-not-lettered', readings: ['Ann Example lith.', 'AnnExample lith.'], did: 'lithographer' },
    // Small initials that two readings do not give alike (answered on 14 December 2026): where they stand, and what each of two
    // readers made of them, in plain words, with no letter of them.
    'initials-not-read': { kind: 'initials-not-read', where: 'above its title',
        readings: ['two capital letters with points, both read for certain', 'two capital letters with points, the second read with a doubt'] },
    // A name that one category of the page of another file of the same leaf ties (answered on 15 December 2026): the name the print
    // letters, as two readings give it alike, and the other page's Source, which names the book and the leaf, and its category.
    'name-tie-other-file-category': { kind: 'name-tie-other-file-category', name: 'Wilsons Bittern', readings: ['WILSONS BITTERN.', 'WILSONS BITTERN.'],
        quotes: [{ in: MADE_UP_OTHER_FILE, field: 'Source', words: `Source book page: ${MADE_UP_RECORD.source.page.replace('/details/', '/stream/')}/${MADE_UP_RECORD.source.page.split('/').pop()}#page/n123/mode/1up` },
            { in: MADE_UP_OTHER_FILE, field: 'category', words: 'Botaurus lentiginosus' }] },
}
// What else the record of a kind holds, beside its note: the record says "shows" where the sex was read from the
// plumage; it quotes no line of the print where that line was not read for certain, or not read at all, so its artist
// is the one the page names; and it says "year not known" where the year stands and quotes no year.
const MADE_UP_NOTE_RECORD = {
    'another-bird': () => {},
    'scan-cuts-figure': () => {},
    'sex-from-plumage': plate => { plate.shows = 'female' },
    'maker-unsure': plate => {
        plate.read.artist = [{ field: 'creator', words: 'Example, Ann, 1815-1890' }]
        plate.evidence.names = 'one'
        plate.pageSays.artist = 'Ann Example'
    },
    'maker-line-unread': plate => {
        plate.read.artist = [{ field: 'creator', words: 'Example, Ann, 1815-1890' }]
        plate.evidence.names = 'one'
        plate.pageSays.artist = 'Ann Example'
    },
    'sex-not-told': () => {},
    'year-not-known': plate => {
        plate.date = 'year not known'
        delete plate.read.date
        delete plate.pageSays.date
    },
    // The plate letters another name than the card's, and the record quotes the lettering; or it letters none.
    'name-tie-list': plate => { plate.read.name = [{ on: 'plate', words: 'ARDEA MINOR.' }] },
    'name-tie-book': plate => { plate.read.name = [{ on: 'plate', words: 'ARDEA MINOR.' }] },
    'name-tie-unlettered': plate => { delete plate.read.name },
    // The record quotes no line of the print for its maker: its artist is the one the page names.
    'maker-not-lettered': plate => {
        plate.read.artist = [{ field: 'creator', words: 'Example, Ann, 1815-1890' }]
        plate.evidence.names = 'one'
        plate.pageSays.artist = 'Ann Example'
    },
    'year-of-the-work': () => {},
    'two-years-on-page': () => {},
    // The print letters another name than the card's, and the record quotes it.
    'name-tie-book-other-file': plate => { plate.read.name = [{ on: 'plate', words: 'Wilsons Bittern' }] },
    // The record quotes the print's lettering as it is: the made-up leaf letters its bird's scientific name.
    'age-from-plumage': () => {},
    // The record quotes the one word that was read on the plate, and the page's words that give the card's scientific name.
    'name-word-unsure': plate => {
        plate.read.name = [{ field: 'description', words: 'Plate 12 shows the American Bittern (Botaurus lentiginosus) among reeds' }, { on: 'plate', words: 'BOTAURUS' }]
    },
    // The record quotes the name the print letters, as read on the plate.
    'name-tie-other-book': plate => { plate.read.name = [{ on: 'plate', words: 'ARDEA MINOR.' }] },
    // A name tied in two steps: the record quotes the lettered name as read on the plate.
    'name-tie-book-list': plate => { plate.read.name = [{ on: 'plate', words: 'ARDEA MINOR.' }] },
    // A maker's years that rest on a name: the print letters the short form, and the year of death is quoted from the person's page.
    'maker-years-by-name': plate => {
        plate.read.artist = [{ on: 'plate', words: 'A. Example lith.' }]
        plate.read.died = [{ who: 'Ann Example', died: 1890, in: MADE_UP_PERSON, words: 'Ann Example (1815–1890)' }]
    },
    // A print that letters who put it on stone and nobody as having drawn it: the print's line has no word for drawing.
    'drawer-not-lettered': plate => { plate.read.artist = [{ on: 'plate', words: 'Ann Example lith.' }] },
    // Small initials that two readings do not give alike: the print's line on its maker was read, and the record quotes it.
    'initials-not-read': plate => { plate.read.artist = [{ on: 'plate', words: 'Ann Example del.' }] },
    // A name that one category of the page of another file ties: the print letters an English name, and no text of the book is quoted for a name.
    'name-tie-other-file-category': plate => { plate.read.name = [{ on: 'plate', words: 'WILSONS BITTERN.' }] },
}
const withNote = (kind, change = () => {}) => plate => {
    MADE_UP_NOTE_RECORD[kind](plate)
    plate.notes = [structuredClone(MADE_UP_NOTES[kind])]
    change(plate.notes[0], plate)
}
// The made-up plate with its picture in a folder of the test's own, and the import on a changed copy of its record.
const onTheMadeUpPlate = async (body, record = MADE_UP_RECORD) => {
    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), picture)
        const whole = { ...structuredClone(record), picture: { bytes: picture.length, sha256: sha256(picture) } }
        const tried = (change, options = {}) => { const plate = structuredClone(whole); change(plate); return runImport({ [MADE_UP_ID]: plate }, { pictures, mode: [], ...options }) }
        const refused = async list => {
            const runs = await Promise.all(list.map(([, change]) => tried(change)))
            list.forEach(([what, , message], at) => {
                assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
                assert.match(runs[at].stderr, message, what)
            })
        }
        await body({ tried, refused, pictures, whole })
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
}
const NOTE_SENTENCES = {
    'another-bird': ['NOTE_ANOTHER_BIRD', 'The page of this plate says that it shows another bird than this card\'s: {bird}.'],
    'scan-cuts-figure': ['NOTE_SCAN_CUTS_FIGURE', 'The scan ends before the bird does, and what is beyond its edge is not shown: {part}.'],
    'sex-from-plumage': ['NOTE_SEX_FROM_PLUMAGE', 'The plate shows the female alone, which was read from her plumage because neither the plate nor its page says so.'],
    'sex-not-told': ['NOTE_SEX_NOT_TOLD', 'The sheet letters a male and a female, and nothing that was read says which of the two this picture shows.'],
    'maker-unsure': ['NOTE_MAKER_UNSURE', 'The print names its maker in a line that could not be read for certain, so the credit names the {role} its page gives.'],
    'maker-line-unread': ['NOTE_MAKER_LINE_UNREAD', 'The print\'s small lettering where a print names its maker could not be read, so the credit names the {role} its page gives.'],
    'name-tie-list': ['NOTE_NAME_TIE_LIST', 'The plate letters this bird {name}, a name that Wikispecies, which volunteers write, lists for this card\'s bird.'],
    'name-tie-page': ['NOTE_NAME_TIE_PAGE', 'The plate letters this bird {name}, and the page of this plate gives it this card\'s scientific name.'],
    'name-tie-category': ['NOTE_NAME_TIE_CATEGORY', 'The plate letters this bird {name}, and the page of this plate files it under this card\'s bird.'],
    'name-tie-book': ['NOTE_NAME_TIE_BOOK', 'The plate letters this bird {name}, and its own book also gives it this card\'s scientific name.'],
    'name-tie-unlettered': ['NOTE_NAME_TIE_UNLETTERED', 'The plate bears no name. Its book names the bird {name}, which Wikispecies, written by volunteers, lists for this card\'s bird.'],
    'name-tie-older': ['NOTE_NAME_TIE_OLDER', 'The page of this plate names it {older}, which Wikispecies, which volunteers write, lists for this card\'s bird.'],
    'maker-not-lettered': ['NOTE_MAKER_NOT_LETTERED', 'No signature and no maker\'s line was found on the picture, so the credit names the {role} its page gives.'],
    'picture-of-a-painting': ['NOTE_PICTURE_OF_A_PAINTING', 'The picture shows a painting and comes from a later publication, which its page names as its source; the page names nobody who made this picture of the painting.'],
    'year-of-the-work': ['NOTE_YEAR_OF_THE_WORK', 'The date in the credit is that of the {of} the plate is from, as its page gives it; when the plate itself was printed was not read.'],
    'two-years-on-page': ['NOTE_TWO_YEARS_ON_PAGE', 'The page of this plate gives a second year, {other}, beside the one in the credit, and nothing that was read says which of the two is the plate\'s own.'],
    'name-tie-page-name': ['NOTE_NAME_TIE_PAGE_NAME', 'The plate letters no name of a bird. Its page names the bird {name}, and Wikispecies, which volunteers write, gives that name and this card\'s scientific name for one species.'],
    'name-tie-other-file': ['NOTE_NAME_TIE_OTHER_FILE', 'The print\'s caption is no name of this card\'s bird. A name written by hand on its mount, {name}, is set equal to this card\'s scientific name by the page of another file of Wikimedia Commons; the page of this plate gives other names: {names}.'],
    'maker-lettered-not-named': ['NOTE_MAKER_LETTERED_NOT_NAMED', 'The print letters "{line}" for its {did}. No page that was read names that one, and the credit names the one the page of this plate gives.'],
    'race-not-told': ['NOTE_RACE_NOT_TOLD', 'The print letters the species alone, {name}, and shows that species. This card is one race of it, and nothing that was read says which race the painted bird is.'],
    'name-tie-book-other-file': ['NOTE_NAME_TIE_BOOK_OTHER_FILE', 'The plate letters this bird {name}, and its own book names it {book}. The page of another file of Wikimedia Commons, which volunteers write, gives that name as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.'],
    'age-from-plumage': ['NOTE_AGE_FROM_PLUMAGE', 'The plate shows a young bird, which was read from its plumage because neither the plate nor its page says so.'],
    'name-word-unsure': ['NOTE_NAME_WORD_UNSURE', 'The plate letters this bird {word} and a second word, which could not be read for certain and is not the second word of this card\'s scientific name; the page of this plate gives it this card\'s scientific name.'],
    'name-tie-other-book': ['NOTE_NAME_TIE_OTHER_BOOK', 'The plate letters this bird {name}. A second book lists this plate under that name, beside the name {older}, whose second word is the second word of this card\'s scientific name. This card\'s scientific name as it is written today stands in neither book.'],
    'name-tie-pieces': ['NOTE_NAME_TIE_PIECES', 'The title under the picture was read only in part: {pieces}. The page of this scan names no bird. The name in full is from the page of another file of Wikimedia Commons, which volunteers write; that page gives its source as {source}.'],
    'maker-from-other-file': ['NOTE_MAKER_FROM_OTHER_FILE', 'The page of this scan names no artist, and the line under the picture where such a print names who drew it could not be read. The credit\'s artist and the year of that artist\'s death are from the page of another file of Wikimedia Commons, which volunteers write; that page gives its source as {source}.'],
    'name-tie-book-list': ['NOTE_NAME_TIE_BOOK_LIST', 'The plate letters this bird {name}. Its own book gives {earlier} as the bird\'s earlier name, and Wikispecies, which volunteers write, lists that name for this card\'s bird; neither the plate nor its book has this card\'s scientific name.'],
    'maker-years-by-name': ['NOTE_MAKER_YEARS_BY_NAME', 'The plate letters {name} as its {did}. The years in the credit are those that Wikimedia Commons, which volunteers write, gives for the person the credit names, whose page there lists the lettered name as another name of that person; no page of the plate\'s book says that the two are one person.'],
    'drawer-not-lettered': ['NOTE_DRAWER_NOT_LETTERED', 'The plate letters its {did} and nobody as having drawn it; who drew the picture is not said.'],
    'name-tie-inferred': ['NOTE_NAME_TIE_INFERRED', 'The plate letters this bird {name}. The page of this plate files it under this card\'s bird, and its structured data, which says of itself that it was inferred, says that it shows that bird; no page that was read says in a sentence that the lettered name is this card\'s bird.'],
    'initials-not-read': ['NOTE_INITIALS_NOT_READ', 'The plate bears small initials {where}. Two readings do not give them alike, so they are not quoted here, and whose they are is not known.'],
    'name-tie-other-file-category': ['NOTE_NAME_TIE_OTHER_FILE_CATEGORY', 'The plate letters this bird {name} and no scientific name. What ties it to this card\'s bird is one category: the page that Wikimedia Commons, which volunteers write, has for a picture of this same leaf of the book is filed under this card\'s scientific name. Nothing in print that was read gives the bird this card\'s name.'],
}
// The one kind whose sentence has a second wording: a name tied in two steps, where the note names another bird that
// the older name was also used for. It has a second place, for that bird.
const NOTE_NAME_TIE_OLDER_ALSO = 'The page of this plate names it {older}, which Wikispecies, which volunteers write, lists for this card\'s bird and says was also used for another bird, {another}.'
// A maker whom the print does not letter has a second wording too, without a place: for a note that gives no role,
// because the page names the one the credit names and does not say what they did.
const NOTE_MAKER_NOT_LETTERED_UNSAID = 'No signature and no maker\'s line was found on the picture. The credit names the one its page names, and that page does not say who drew it.'
// A maker's line of which nothing could be read has a second wording, with a place of its own: for a note that says
// that the line is the engraver's or the lithographer's, beside a line that was read and names who drew the plate
// (answered on 14 December 2026).
const NOTE_MAKER_LINE_UNREAD_BESIDE = 'Beside the line that names who drew it, the print has small lettering where such a print names its {craft}. The name in it could not be read for certain and is not given, so the credit names only the one who drew the plate.'
// A name that a category and inferred data tie has a second wording, with a second place: for a note that names
// another bird which the same structured data names under the lettered name (answered on 14 December 2026).
const NOTE_NAME_TIE_INFERRED_ALSO = 'The plate letters this bird {name}. The page of this plate files it under this card\'s bird, and its structured data, which says of itself that it was inferred, says that it shows that bird; the same data also names another bird, {another}, under the lettered name, and no page that was read says in a sentence that the lettered name is this card\'s bird.'
// A print that letters who put it on stone or engraved it, and nobody as having drawn it, has a second wording, with
// the same place: for a note whose quoted words say that the print was coloured (answered on 14 December 2026).
const NOTE_DRAWER_NOT_LETTERED_COLOURED = 'The plate letters its {did} and nobody as having drawn it; who drew the picture and who coloured the print is not said.'
// The date of a volume, an edition or a whole work has a second wording, with the same place: for a note that says
// that the plate's public-domain ground rests on that date.
const NOTE_YEAR_OF_THE_WORK_GROUND = 'The date in the credit is that of the {of} the plate is from, as its page gives it, and the plate\'s public-domain ground rests on it; when the plate itself was printed was not read.'
// And a third wording, with the same place: for a note that says that the plate letters a year of its own which two
// readings do not give alike (answered on 14 December 2026). It gives no figure of that year.
const NOTE_YEAR_OF_THE_WORK_LETTERED = 'The date in the credit is that of the {of} the plate is from, as its page gives it; the plate letters a year of its own, which two readings do not give alike.'

// A name that the file's own page gives and one other page ties has a second wording, with the same place: for a tie
// that goes by categories of Wikimedia Commons, where the first says that Wikispecies gives both names.
const NOTE_NAME_TIE_PAGE_NAME_CATEGORIES = 'The plate letters no name of a bird. Its page names the bird {name}, and only categories of Wikimedia Commons, which volunteers keep, tie that name to this card\'s scientific name.'
// The kinds whose first wording has a second place: a name that another file's page ties, for the names the file's
// own page gives, which the site joins with commas; and a maker whom the print letters and the credit does not name,
// for what the line's word says that one did; and an older name that the page of another file ties, for the name the
// plate's own book gives the bird.
const NOTE_SECOND_PLACE = { 'name-tie-other-file': ['names', 'note.gives.join(\', \')'], 'maker-lettered-not-named': ['did', 'note.did'], 'name-tie-book-other-file': ['book', 'note.book'],
    'name-tie-other-book': ['older', 'note.older'],
    'name-tie-pieces': ['source', 'note.source'],
    'name-tie-book-list': ['earlier', 'note.earlier'],
    'maker-years-by-name': ['did', 'note.did'] }
// An older name that the page of another file ties has a second wording, with a third place: for a page that spells
// the book's name with a last "i" against "ii", whose spelling the site puts in.
const NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED = 'The plate letters this bird {name}, and its own book names it {book}. The page of another file of Wikimedia Commons, which volunteers write, gives {older}, which differs from the book\'s name by one letter at its end, as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.'
// The card of a race has a second wording, with a second place: for a print that letters the species alone under an
// older name of it (answered on 14 December 2026), which the site puts in beside the species' name of today.
const NOTE_RACE_NOT_TOLD_OLDER = 'The print letters the species alone, under an older name, {older}, which Wikispecies, which volunteers write, lists for {name}, and shows that species. This card is one race of it, and nothing that was read says which race the painted bird is.'
// A name that a list of names ties has a second wording, with a second place: for a list that spells the name with a
// last "i" against "ii" (answered on 13 December 2026), whose spelling the site puts in.
const NOTE_NAME_TIE_LIST_SPELLED = 'The plate letters this bird {name}, and Wikispecies, which volunteers write, lists for this card\'s bird the name {listed}, which differs from the plate\'s by one letter at its end.'

test('a note of a credit has one form for every kind: its kind and what the kind rests on, and the credit says each', needsPython, async () => {
    // The kinds are the import's, and the site knows each: the type of a credit's note has them all, and every kind
    // but the year's has a sentence, which is a string of the pack with the place of what the note gives.
    const source = read(script), service = read('src/app/plates/plates.service.ts')
    const kindsOfTheImport = source.match(/^NOTE_KINDS = \(([^)]*)\)$/m)?.[1].split(', ').map(name => source.match(new RegExp(`^${name} = '([^']+)'`, 'm'))?.[1])
    assert.deepEqual(kindsOfTheImport, NOTE_KINDS, 'scripts/plates/import-plates.py: the kinds of note')
    const typed = service.match(/export type PlateNote =\n((?: {2}\| \{[^\n]*\n)+)/)?.[1]
    assert.deepEqual([...typed.matchAll(/kind: '([^']+)'/g)].map(([, kind]) => kind), NOTE_KINDS, 'src/app/plates/plates.service.ts: the kinds of a credit\'s note')
    assert.deepEqual(Object.keys(NOTE_SENTENCES), NOTE_KINDS.filter(kind => kind !== 'year-not-known'))
    for (const [kind, [name, sentence]] of Object.entries(NOTE_SENTENCES)) {
        assert.ok(strings.includes(sentence), `${kind}: its sentence is no string of the pack`)
        // The constant is written with the sentence in one piece, on its own line where the line would be too long.
        const written = service.match(new RegExp(`export const ${name} =\\s+phrase\\('((?:[^'\\\\]|\\\\.)+)'\\)`))?.[1].replace(/\\(.)/g, '$1')
        assert.equal(written, sentence, `${kind}: the site's constant ${name} is not that sentence`)
        const place = NOTE_GIVES[kind] ? `, place: '{${NOTE_GIVES[kind]}}', fill: note.${NOTE_GIVES[kind]}` : ''
        const second = NOTE_SECOND_PLACE[kind] ? `, second: { place: '{${NOTE_SECOND_PLACE[kind][0]}}', fill: ${NOTE_SECOND_PLACE[kind][1]} }` : ''
        assert.ok(service.includes(`case '${kind}': return { text: ${name}${place}${second} }`), `${kind}: the site does not say the note with ${name}`)
        assert.equal(sentence.includes(`{${NOTE_GIVES[kind]}}`), NOTE_GIVES[kind] !== undefined, `${kind}: the place of what the note gives`)
        assert.equal(sentence.includes(`{${NOTE_SECOND_PLACE[kind]?.[0]}}`), NOTE_SECOND_PLACE[kind] !== undefined, `${kind}: the second place of its sentence`)
    }
    // The second wording of the one kind that has two: a string of the pack with both places, written in one piece, and
    // the site says it for a note that names another bird.
    assert.ok(strings.includes(NOTE_NAME_TIE_OLDER_ALSO), 'the second wording of a name tied in two steps is no string of the pack')
    assert.ok(service.includes(`export const NOTE_NAME_TIE_OLDER_ALSO = phrase('${NOTE_NAME_TIE_OLDER_ALSO.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_NAME_TIE_OLDER_ALSO is not that sentence')
    assert.ok(service.includes('if (note.kind === \'name-tie-older\' && note.another !== undefined)\n'
        + '    return { text: NOTE_NAME_TIE_OLDER_ALSO, place: \'{older}\', fill: note.older, second: { place: \'{another}\', fill: note.another } }'),
        'the site does not say a name tied in two steps with its second wording where the note names another bird')
    assert.ok(NOTE_NAME_TIE_OLDER_ALSO.startsWith(NOTE_SENTENCES['name-tie-older'][1].slice(0, -1)) && NOTE_NAME_TIE_OLDER_ALSO.includes('{another}'),
        'the second wording is the first with what Wikispecies says of another bird after it')
    // The second wording of a maker's line of which nothing could be read: a string of the pack with a place of its own,
    // written in one piece, and the site says it for a note that says whose line it is. It does not say that the credit
    // names whom a page gives: the credit of such a plate names the one the print letters as having drawn it.
    assert.ok(strings.includes(NOTE_MAKER_LINE_UNREAD_BESIDE), 'the second wording of a maker\'s line of which nothing could be read is no string of the pack')
    assert.ok(service.includes(`export const NOTE_MAKER_LINE_UNREAD_BESIDE = phrase('${NOTE_MAKER_LINE_UNREAD_BESIDE.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_MAKER_LINE_UNREAD_BESIDE is not that sentence')
    assert.ok(service.includes('if (note.kind === \'maker-line-unread\' && note.craft !== undefined)\n    return { text: NOTE_MAKER_LINE_UNREAD_BESIDE, place: \'{craft}\', fill: note.craft }'),
        'the site does not say a maker\'s line that could not be read with its second wording where the note says whose line it is')
    assert.ok(!NOTE_MAKER_LINE_UNREAD_BESIDE.includes('its page gives') && NOTE_MAKER_LINE_UNREAD_BESIDE.match(/\{\w+\}/g).join() === '{craft}', 'the second wording names no page and has the one place')
    // The second wording of a maker whom the print does not letter: a string of the pack without a place, written in one
    // piece, and the site says it for a note that gives no role. It begins as the first wording does.
    assert.ok(strings.includes(NOTE_MAKER_NOT_LETTERED_UNSAID), 'the second wording of a maker whom the print does not letter is no string of the pack')
    assert.ok(service.includes(`export const NOTE_MAKER_NOT_LETTERED_UNSAID = phrase('${NOTE_MAKER_NOT_LETTERED_UNSAID.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_MAKER_NOT_LETTERED_UNSAID is not that sentence')
    assert.ok(service.includes('if (note.kind === \'maker-not-lettered\' && note.role === undefined)\n    return { text: NOTE_MAKER_NOT_LETTERED_UNSAID }'),
        'the site does not say a maker whom the print does not letter with its second wording where the note gives no role')
    assert.ok(NOTE_MAKER_NOT_LETTERED_UNSAID.startsWith(NOTE_SENTENCES['maker-not-lettered'][1].split(',')[0]) && !NOTE_MAKER_NOT_LETTERED_UNSAID.includes('{'),
        'the second wording begins as the first and has no place')
    // The second wording of a name that a category and inferred data tie: a string of the pack with both places, written
    // in one piece, and the site says it for a note that names another bird. It is the first wording with what the same
    // data says of that bird in it.
    assert.ok(strings.includes(NOTE_NAME_TIE_INFERRED_ALSO), 'the second wording of a name that a category and inferred data tie is no string of the pack')
    assert.ok(service.includes(`export const NOTE_NAME_TIE_INFERRED_ALSO = phrase('${NOTE_NAME_TIE_INFERRED_ALSO.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_NAME_TIE_INFERRED_ALSO is not that sentence')
    assert.ok(service.includes('if (note.kind === \'name-tie-inferred\' && note.another)\n    return { text: NOTE_NAME_TIE_INFERRED_ALSO, place: \'{name}\', fill: note.name, second: { place: \'{another}\', fill: note.another } }'),
        'the site does not say a name that a category and inferred data tie with its second wording where the note names another bird')
    assert.equal(NOTE_NAME_TIE_INFERRED_ALSO, NOTE_SENTENCES['name-tie-inferred'][1].replace('; no page that was read', '; the same data also names another bird, {another}, under the lettered name, and no page that was read'),
        'the second wording is the first with what the same data says of another bird in it')
    // The second wording of a print that letters who put it on stone or engraved it: a string of the pack with the same
    // place, written in one piece, and the site says it for a note that says that the print was coloured. It is the
    // first wording with who coloured the print said beside who drew the picture.
    assert.ok(strings.includes(NOTE_DRAWER_NOT_LETTERED_COLOURED), 'the second wording of a print that letters nobody as having drawn it is no string of the pack')
    assert.ok(service.includes(`export const NOTE_DRAWER_NOT_LETTERED_COLOURED = phrase('${NOTE_DRAWER_NOT_LETTERED_COLOURED.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_DRAWER_NOT_LETTERED_COLOURED is not that sentence')
    assert.ok(service.includes('if (note.kind === \'drawer-not-lettered\' && note.coloured)\n    return { text: NOTE_DRAWER_NOT_LETTERED_COLOURED, place: \'{did}\', fill: note.did }'),
        'the site does not say a print that letters nobody as having drawn it with its second wording where the note says that the print was coloured')
    assert.equal(NOTE_DRAWER_NOT_LETTERED_COLOURED, NOTE_SENTENCES['drawer-not-lettered'][1].replace('who drew the picture is not said', 'who drew the picture and who coloured the print is not said'),
        'the second wording is the first with who coloured the print said beside who drew the picture')
    // The second wording of the date of a volume, an edition or a whole work: a string of the pack with the same place,
    // written in one piece, and the site says it for a note that says that the ground rests on that date. It is the first
    // wording with that said in it.
    assert.ok(strings.includes(NOTE_YEAR_OF_THE_WORK_GROUND), 'the second wording of the date of a volume, an edition or a whole work is no string of the pack')
    assert.ok(service.includes(`export const NOTE_YEAR_OF_THE_WORK_GROUND = phrase('${NOTE_YEAR_OF_THE_WORK_GROUND.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_YEAR_OF_THE_WORK_GROUND is not that sentence')
    assert.ok(service.includes('if (note.kind === \'year-of-the-work\' && note.rests)\n    return { text: NOTE_YEAR_OF_THE_WORK_GROUND, place: \'{of}\', fill: note.of }'),
        'the site does not say the date of a volume, an edition or a whole work with its second wording where the note says that the ground rests on it')
    const [beforeTheGround, afterTheGround] = NOTE_SENTENCES['year-of-the-work'][1].split('; ')
    assert.equal(NOTE_YEAR_OF_THE_WORK_GROUND, `${beforeTheGround}, and the plate's public-domain ground rests on it; ${afterTheGround}`,
        'the second wording is the first with what rests on the date said in it')
    // The third wording of the same kind: a string of the pack with the same place, written in one piece, and the site
    // says it for a note that says that the plate letters a year of its own. It is the first wording with that said in
    // the place of "was not read", and it has no figure.
    assert.ok(strings.includes(NOTE_YEAR_OF_THE_WORK_LETTERED), 'the third wording of the date of a volume, an edition or a whole work is no string of the pack')
    assert.ok(service.includes(`export const NOTE_YEAR_OF_THE_WORK_LETTERED = phrase('${NOTE_YEAR_OF_THE_WORK_LETTERED.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_YEAR_OF_THE_WORK_LETTERED is not that sentence')
    assert.ok(service.includes('if (note.kind === \'year-of-the-work\' && note.lettered)\n    return { text: NOTE_YEAR_OF_THE_WORK_LETTERED, place: \'{of}\', fill: note.of }\n  if (note.kind === \'year-of-the-work\' && note.rests)'),
        'the site does not say the date of a volume, an edition or a whole work with its third wording where the note says that the plate letters a year, before it asks whether the ground rests on the date')
    assert.equal(NOTE_YEAR_OF_THE_WORK_LETTERED, `${beforeTheGround}; the plate letters a year of its own, which two readings do not give alike.`, 'the third wording is the first with what the plate letters said in the place of what was not read')
    assert.doesNotMatch(NOTE_YEAR_OF_THE_WORK_LETTERED, /\d/, 'the third wording gives no figure')
    // The second wording of a name that the file's own page gives: a string of the pack with the same place, written in
    // one piece, and the site says it for a note whose tie goes by categories. It begins as the first wording does, and
    // neither wording says more than the pages do: the first names Wikispecies, the second the categories.
    assert.ok(strings.includes(NOTE_NAME_TIE_PAGE_NAME_CATEGORIES), 'the second wording of a name that the file\'s own page gives is no string of the pack')
    assert.ok(service.includes(`export const NOTE_NAME_TIE_PAGE_NAME_CATEGORIES = phrase('${NOTE_NAME_TIE_PAGE_NAME_CATEGORIES.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_NAME_TIE_PAGE_NAME_CATEGORIES is not that sentence')
    assert.ok(service.includes('if (note.kind === \'name-tie-page-name\' && note.by === \'categories\')\n    return { text: NOTE_NAME_TIE_PAGE_NAME_CATEGORIES, place: \'{name}\', fill: note.name }'),
        'the site does not say a name that the file\'s own page gives with its second wording where the tie goes by categories')
    const [sameStart] = NOTE_SENTENCES['name-tie-page-name'][1].split(', and ')
    assert.ok(NOTE_NAME_TIE_PAGE_NAME_CATEGORIES.startsWith(`${sameStart}, and `) && /categories of Wikimedia Commons/.test(NOTE_NAME_TIE_PAGE_NAME_CATEGORIES)
        && !/Wikispecies/.test(NOTE_NAME_TIE_PAGE_NAME_CATEGORIES) && /Wikispecies/.test(NOTE_SENTENCES['name-tie-page-name'][1]), 'the two wordings begin alike, and each names what ties the name')
    // The sentence of a name that another file's page ties says three things and does not say that the two files show one plate.
    assert.doesNotMatch(NOTE_SENTENCES['name-tie-other-file'][1], /same (?:plate|print|picture)|one (?:plate|print)/)
    // The second wording of an older name that the page of another file ties: a string of the pack with three places,
    // written in one piece, and the site says it for a note that gives the page's spelling. It is the first wording with
    // that spelling in the place of "that name", and neither says that the two files show one plate or that the
    // print's own name was found in a list.
    assert.ok(strings.includes(NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED), 'the second wording of an older name that another file\'s page ties is no string of the pack')
    assert.ok(service.includes(`export const NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED = phrase('${NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED is not that sentence')
    assert.ok(service.includes('if (note.kind === \'name-tie-book-other-file\' && note.older !== undefined)\n    // eslint-disable-next-line max-len\n'
        + '    return { text: NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED, place: \'{name}\', fill: note.name, second: { place: \'{book}\', fill: note.book }, third: { place: \'{older}\', fill: note.older } }'),
        'the site does not say an older name that another file\'s page ties with its second wording where the note gives the page\'s spelling')
    assert.equal(NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED, NOTE_SENTENCES['name-tie-book-other-file'][1].replace('gives that name as', 'gives {older}, which differs from the book\'s name by one letter at its end, as'),
        'the second wording is the first with the page\'s spelling and what tells it from the book\'s')
    for (const sentence of [NOTE_SENTENCES['name-tie-book-other-file'][1], NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED]) {
        assert.doesNotMatch(sentence, /same (?:plate|print|picture)|one (?:plate|print)|\blists?\b/)
        assert.match(sentence, /the tie rests on that one page\.$/)
    }
    // The kind's second form, for a leaf that letters no name of a bird, only its number: two strings of the pack, each
    // written in one piece, which the site says for a note that gives a number. Each is the first form's wording from
    // "The page of another file" on, so it says of the other page what the first form says and no more; neither calls
    // the number a name, says that the two files show one plate or speaks of a list.
    const BY_NUMBER = 'The plate letters no name of a bird, only its number, {number}. The text of its own book names the bird of that plate {book}. '
    const fromThePage = sentence => sentence.slice(sentence.indexOf('The page of another file'))
    const NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER = BY_NUMBER + fromThePage(NOTE_SENTENCES['name-tie-book-other-file'][1])
    const NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER_SPELLED = BY_NUMBER + fromThePage(NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED)
    for (const [name, sentence] of Object.entries({ NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER, NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER_SPELLED })) {
        assert.ok(strings.includes(sentence), `${name}: the sentence of a leaf that letters only its number is no string of the pack`)
        assert.ok(service.includes(`export const ${name} = phrase('${sentence.replaceAll('\'', '\\\'')}')`), `the site's constant ${name} is not that sentence`)
        assert.doesNotMatch(sentence, /letters this bird|same (?:plate|print|picture)|one (?:plate|print)|\blists?\b/)
        assert.match(sentence, /the tie rests on that one page\.$/)
    }
    assert.ok(service.includes('  if (note.kind === \'name-tie-book-other-file\' && \'number\' in note) {\n'
        + '    const places = { place: \'{number}\', fill: note.number, second: { place: \'{book}\', fill: note.book } }\n'
        + '    return note.older === undefined ? { text: NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER, ...places }\n'
        + '      : { text: NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER_SPELLED, ...places, third: { place: \'{older}\', fill: note.older } }\n  }\n'),
        'the site does not say a leaf that letters only its number with the second form\'s two wordings')
    // The second wording of the card of a race: a string of the pack with two places, written in one piece, and the
    // site says it for a note that gives the older name the print letters. It begins and ends as the first wording
    // does, and it says what ties the older name to the species.
    assert.ok(strings.includes(NOTE_RACE_NOT_TOLD_OLDER), 'the second wording of the card of a race is no string of the pack')
    assert.ok(service.includes(`export const NOTE_RACE_NOT_TOLD_OLDER = phrase('${NOTE_RACE_NOT_TOLD_OLDER.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_RACE_NOT_TOLD_OLDER is not that sentence')
    assert.ok(service.includes('if (note.kind === \'race-not-told\' && note.older !== undefined)\n'
        + '    return { text: NOTE_RACE_NOT_TOLD_OLDER, place: \'{name}\', fill: note.name, second: { place: \'{older}\', fill: note.older } }'),
        'the site does not say the card of a race with its second wording where the note gives an older name')
    assert.ok(NOTE_RACE_NOT_TOLD_OLDER.startsWith('The print letters the species alone, ') && NOTE_RACE_NOT_TOLD_OLDER.endsWith(NOTE_SENTENCES['race-not-told'][1].slice(-'This card is one race of it, and nothing that was read says which race the painted bird is.'.length)),
        'the second wording of the card of a race begins and ends as the first')
    assert.deepEqual(NOTE_RACE_NOT_TOLD_OLDER.match(/\{\w+\}/g), ['{older}', '{name}'])
    assert.match(NOTE_RACE_NOT_TOLD_OLDER, /which Wikispecies, which volunteers write, lists for \{name\}/)
    // The second wording of a name that a list of names ties: a string of the pack with two places, written in one
    // piece, and the site says it for a note that gives the list's spelling. It begins as the first wording does, and
    // it does not say that the list has the name the plate letters: it says that the two differ by one letter.
    assert.ok(strings.includes(NOTE_NAME_TIE_LIST_SPELLED), 'the second wording of a name that a list of names ties is no string of the pack')
    assert.ok(service.includes(`export const NOTE_NAME_TIE_LIST_SPELLED = phrase('${NOTE_NAME_TIE_LIST_SPELLED.replaceAll('\'', '\\\'')}')`), 'the site\'s constant NOTE_NAME_TIE_LIST_SPELLED is not that sentence')
    assert.ok(service.includes('if (note.kind === \'name-tie-list\' && note.listed !== undefined)\n'
        + '    return { text: NOTE_NAME_TIE_LIST_SPELLED, place: \'{name}\', fill: note.name, second: { place: \'{listed}\', fill: note.listed } }'),
        'the site does not say a name that a list ties with its second wording where the note gives the list\'s spelling')
    assert.ok(NOTE_NAME_TIE_LIST_SPELLED.startsWith(NOTE_SENTENCES['name-tie-list'][1].slice(0, 'The plate letters this bird {name}, '.length)) && NOTE_NAME_TIE_LIST_SPELLED.includes('{listed}'),
        'the second wording begins as the first and has the place of the list\'s spelling')
    assert.doesNotMatch(NOTE_NAME_TIE_LIST_SPELLED, /a name that Wikispecies/)
    assert.match(NOTE_NAME_TIE_LIST_SPELLED, /differs from the plate's by one letter at its end\.$/)
    // The year that is not known has no sentence: the credit says it where the year stands, in the import's words.
    assert.match(source, /^YEAR_NOT_KNOWN = 'year not known'$/m)
    assert.doesNotMatch(service, /case 'year-not-known'/)

    await onTheMadeUpPlate(async ({ tried, refused, pictures, whole }) => {
        // Each kind in its form passes, and the credit has the note with the one thing its sentence gives.
        assert.deepEqual(NOTE_KINDS.filter(kind => !(kind in MADE_UP_NOTES)), ['name-tie-page', 'name-tie-category', 'name-tie-older', 'picture-of-a-painting', 'name-tie-page-name', 'name-tie-other-file', 'maker-lettered-not-named', 'race-not-told', 'name-tie-pieces', 'maker-from-other-file', 'name-tie-inferred'],
            'the kinds that are for a file of Wikimedia Commons, the picture of a painting, which is for a record without a work, a maker whom the credit does not name, '
            + 'which is for a plate on another ground than this one\'s, and the card of a race, which this card is not: the last three have a test of their own')
        assert.deepEqual(Object.keys(MADE_UP_NOTE_RECORD), Object.keys(MADE_UP_NOTES))
        for (const kind of Object.keys(MADE_UP_NOTES)) {
            const run = await tried(withNote(kind))
            assert.equal(run.code, 0, `${kind}: ${run.stderr}`)
            const credit = { ...MADE_UP_CREDIT, ...(kind === 'year-not-known' ? { year: 'year not known' } : {}), notes: [noteCredit(MADE_UP_NOTES[kind])] }
            assert.deepEqual(run.written.credits, { [MADE_UP_ID]: credit }, kind)
        }
        // More than one note: each is in the credit, in the record's order.
        const two = await tried(plate => { withNote('another-bird')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['scan-cuts-figure'])) })
        assert.equal(two.code, 0, two.stderr)
        assert.deepEqual(two.written.credits[MADE_UP_ID].notes, [{ kind: 'another-bird', bird: 'the Least Bittern (Ixobrychus exilis)' }, { kind: 'scan-cuts-figure', part: 'the tip of the tail' }])

        await refused([
            // A kind the pack does not know, and a field that is no list of notes.
            ['a kind the pack does not know', plate => { plate.notes = [{ kind: 'unsure', words: 'perhaps' }] },
                new RegExp(`"notes": 'unsure' is no kind of note the site has a sentence for \\(${NOTE_KINDS.join(', ')}\\)`)],
            ['a note without a kind', plate => { plate.notes = [{ words: 'perhaps' }] }, /"notes": None is no kind of note the site has a sentence for/],
            ['notes that are no list', plate => { plate.notes = structuredClone(MADE_UP_NOTES['another-bird']) }, /"notes": a list of notes, each with its "kind" and what the kind rests on/],
            ['an empty list', plate => { plate.notes = [] }, /"notes": a list of notes, each with its "kind" and what the kind rests on; leave the field out for a record without one/],
            ['two notes of one kind', plate => { withNote('another-bird')(plate); plate.notes.push(plate.notes[0]) }, /"notes": one note of a kind/],
            // A note without what its kind rests on: the quoted words, the measure, what the figure shows, the two
            // readings, what was read for the year.
            ['another bird, with no words of the page', withNote('another-bird', note => delete note.quotes),
                /"notes" \(another-bird\): "quotes", the words of a fetched page the note rests on, each with the field of the plate's own page \("field"\) or the address of the other fetched page \("in"\)/],
            ['another bird, with words and not where they stand', withNote('another-bird', note => delete note.quotes[0].field), /"notes" \(another-bird\): "quotes", the words of a fetched page the note rests on/],
            ['another bird, with words read on the plate', withNote('another-bird', note => { note.quotes = [{ on: 'plate', words: note.quotes[0].words }] }), /"notes" \(another-bird\): "quotes", the words of a fetched page the note rests on/],
            ['another bird, with words of another fetched page', withNote('another-bird', note => { note.quotes = [{ in: 'https://example.org/another-page', words: note.quotes[0].words }] }),
                /"notes" \(another-bird\): the words quoted are those of the plate's own page, each with its "field": the credit says that the page of this plate names another bird, and a quote of another fetched page \("in"\) is none of its words/],
            ['a scan that cuts the figure, with the whole scan as the figure\'s box', withNote('scan-cuts-figure', note => { note.measure.figure = [0, 0, 960, 1200] }),
                /"notes" \(scan-cuts-figure\): the figure's box \[0, 0, 960, 1200\] is the whole scan of 960 by 1200: the measure is of the figure, which ends at the right edge, and not of the sheet/],
            ['a scan that cuts the figure, with a sentence as the part', withNote('scan-cuts-figure', note => { note.part = 'The tail. It was never drawn' }),
                /"notes" \(scan-cuts-figure\): "part" is 'The tail\. It was never drawn': the credit sets it into its own sentence, so it is a part of the bird in at most twelve plain words, small letters, with no full stop, figure or bracket/],
            ['a scan that cuts the figure, with no measure', withNote('scan-cuts-figure', note => delete note.measure),
                /"notes" \(scan-cuts-figure\): "measure", the size of the scan in pixels and the box of the figure in it: \{"scan": \[width, height\], "figure": \[left, top, right, bottom\]\}/],
            ['the sex read from the plumage, without what the figure shows', withNote('sex-from-plumage', note => delete note.figure),
                /"notes" \(sex-from-plumage\): "figure", what the figure shows of the bird's plumage, in plain words/],
            ['a maker\'s line that was not read for certain, without the two readings', withNote('maker-unsure', note => { note.readings = [['del.']] }),
                /"notes" \(maker-unsure\): "readings", the pieces of the print's line that each of two readers read for certain: two lists/],
            ['a year that is not known, without what was read for it', withNote('year-not-known', note => delete note.read),
                /"notes" \(year-not-known\): "read", where a year was looked for and not found: the fields of the page and the lettering, each named/],
            // The kinds of 13 December 2026. A line of the print of which no piece could be read: refused where the record
            // quotes a maker's line read on the plate, beside the note for a line of which a piece was read, with a name in
            // a reading and without where the line stands.
            ['a line that could not be read, on a record that quotes a maker\'s line read on the plate',
                withNote('maker-line-unread', (note, plate) => { plate.read.artist.push({ on: 'plate', words: 'Ann Example del. et lith.' }) }),
                /"notes" \(maker-line-unread\): the record quotes a line of the print that says who made it \("read\.artist", "on": "plate"\), so the line was read: the credit names that one, and the note is left out/],
            ['a line that could not be read, beside the note for a line of which a piece was read', plate => { withNote('maker-line-unread')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['maker-unsure'])) },
                /"notes" \(maker-line-unread\): the record also has the note "maker-unsure", which is for a line of which both readers read a piece alike: one note says what was read of the print's line on its maker/],
            ['a line that could not be read, with a name in a reading', withNote('maker-line-unread', note => { note.readings[1] = 'perhaps Example del.' }),
                /"notes" \(maker-line-unread\): 'perhaps Example del\.' has a capital letter or a name of the credit: a reading says in plain words, small letters throughout, what the reader made of the line, and a name that was not read is not given, in a note either/],
            ['a line that could not be read, with one reading', withNote('maker-line-unread', note => { note.readings.pop() }),
                /"notes" \(maker-line-unread\): "readings", what each of two readers made of the line, in plain words: two readings/],
            ['a line that could not be read, without where it stands', withNote('maker-line-unread', note => delete note.where),
                /"notes" \(maker-line-unread\): "where", where on the print the line stands, in plain words/],
            ['a line that could not be read, with words of the page that do not name the one the credit names', withNote('maker-line-unread', note => { note.quotes = [{ field: 'creator', words: 'Sample, Will, 1800-1870' }] }),
                /"notes" \(maker-line-unread\): the words quoted do not name Ann Example as the creator: the credit names whom the page names, with what the page says they are/],
            // A sheet that letters a male and a female: refused where a reading lacks the sheet's word for one of the two
            // birds, and beside a record that says what the plate shows.
            ['a sheet of two birds, where a reading lacks the sheet\'s word for the male', withNote('sex-not-told', note => { note.readings[1] = 'Female 2.' }),
                /"notes" \(sex-not-told\): "readings", the sheet's words for the two birds as each of two readers read them: two readings, each with the sheet's word for the male and its word for the female/],
            ['a sheet of two birds, where a reading lacks the sheet\'s word for the female', withNote('sex-not-told', note => { note.readings[0] = 'Male 1.' }),
                /"notes" \(sex-not-told\): "readings", the sheet's words for the two birds as each of two readers read them: two readings, each with the sheet's word for the male and its word for the female/],
            ['a sheet of two birds, on a record that says what the plate shows', withNote('sex-not-told', (note, plate) => { plate.shows = 'female' }),
                /"notes" \(sex-not-told\): the record says what the plate shows \("shows"\), and the note says that nothing tells which of the sheet's two birds the picture shows: one or the other/],
            // And nothing else: a note holds what its kind rests on, and no sentence of the record's own.
            ['a sentence typed into a note', withNote('scan-cuts-figure', note => { note.sentence = 'The tail is cut.' }), /"notes" \(scan-cuts-figure\): the kind, "edge", "part" and "measure", and nothing else/],
            ['a sentence typed into the note of a line that could not be read', withNote('maker-line-unread', note => { note.sentence = 'The line is too small to read.' }),
                /"notes" \(maker-line-unread\): the kind, "where", "readings", "role" and "quotes", and nothing else/],
            ['a sentence typed into the note of a sheet of two birds', withNote('sex-not-told', note => { note.sentence = 'Which goose is which is not known.' }),
                /"notes" \(sex-not-told\): the kind and "readings", and nothing else/],
        ])

        // A record whose note the credit does not say: the credits file is the import's, and the check of it fails on
        // a credit that has lost a note, as on any credit that is not what its record gives.
        const folder = mkdtempSync(join(tmpdir(), 'plates-notes-'))
        try {
            const plate = structuredClone(whole)
            withNote('another-bird')(plate)
            writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [MADE_UP_ID]: plate } }))
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {}, scenes: { plates: [] } }))
            const importWith = mode => run([...mode, '--records', join(folder, 'records.json'), '--decisions', join(folder, 'decisions.json'), '--pictures', pictures, '--out', join(folder, 'out')])
            assert.equal((await importWith([])).code, 0)
            assert.equal((await importWith(['--check'])).code, 0)
            const path = join(folder, 'out/data/plates.json'), written = JSON.parse(readFileSync(path, 'utf8'))
            assert.deepEqual(written.plates[MADE_UP_ID].notes, [{ kind: 'another-bird', bird: 'the Least Bittern (Ixobrychus exilis)' }])
            delete written.plates[MADE_UP_ID].notes
            writeFileSync(path, JSON.stringify(written))
            const silent = await importWith(['--check'])
            assert.notEqual(silent.code, 0, 'a credit that does not say its record\'s note passed the check')
            assert.match(silent.stderr, /plates\.json is not what the records give\. Run scripts\/plates\/import-plates\.py\./)
        } finally {
            rmSync(folder, { recursive: true, force: true })
        }
    })
    // A name tied in two steps is for a file of Wikimedia Commons (answered on 13 December 2026): tried on a file of the
    // pack that prints another name than its card's and quotes the page Wikispecies has for the card's bird. The older
    // name is one that page lists; that the file's own page gives it is made up for the test, which runs the import alone.
    const olderOf = id => (everything[id].read.name ?? []).filter(entry => WIKISPECIES_PAGE.test(entry.in ?? ''))
        .map(entry => [entry.words.match(/^[A-Z][a-z]+ [a-z]+/)?.[0], entry]).find(([name]) => name && ![everything[id].scientific, everything[id].printedName].includes(name))
    const twoSteps = foundByName.find(id => id in plates && everything[id].printedName && olderOf(id)
        && everything[id].read.name.some(entry => entry.on === 'plate' && entry.words.includes(everything[id].printedName)))
    assert.ok(twoSteps, 'no file of the pack to try a name tied in two steps on')
    const [olderName, listedAs] = olderOf(twoSteps)
    const olderNote = { kind: 'name-tie-older', name: everything[twoSteps].printedName, older: olderName,
        quotes: [{ field: 'New Latin name', words: olderName }, { in: listedAs.in, words: listedAs.words }] }
    const usedFor = { in: listedAs.in, words: `see discussion re Ardea minor sometimes called ${olderName}.` }
    const onAFile = (change = () => {}) => runImport(changed(twoSteps, plate => { plate.notes = [structuredClone(olderNote)]; change(plate.notes[0], plate) }), { mode: [] })
    const [inTwoSteps, withAnother] = await Promise.all([onAFile(), onAFile(note => { note.another = 'Ardea minor'; note.quotes.push(usedFor) })])
    assert.equal(inTwoSteps.code, 0, inTwoSteps.stderr)
    assert.deepEqual(inTwoSteps.written.credits[twoSteps].notes, [{ kind: 'name-tie-older', older: olderName }])
    assert.equal(inTwoSteps.written.credits[twoSteps].printedName, everything[twoSteps].printedName, 'the credit gives the name the print letters beside the note')
    assert.equal(withAnother.code, 0, withAnother.stderr)
    assert.deepEqual(withAnother.written.credits[twoSteps].notes, [{ kind: 'name-tie-older', older: olderName, another: 'Ardea minor' }])
    const scientific = everything[twoSteps].scientific.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const inTwoStepsRefused = [
        ['a name tied in two steps, on a record whose credit does not give the name the print letters', (note, plate) => { delete plate.printedName },
            /"notes" \(name-tie-older\): the credit gives the name the print letters in a sentence of its own: "printedName" is '.+', the name of the note, and the note's sentence says what the two pages say/],
        ['a name tied in two steps, with a name the record does not quote as read on the plate', note => { note.name = 'Ardea minor' },
            /"notes" \(name-tie-older\): "read\.name" quotes no lettering of the plate \("on": "plate"\) that holds 'Ardea minor': the name of the note is a name the record quotes as read on the plate/],
        ['a name tied in two steps, without the older name', note => delete note.older, /"notes" \(name-tie-older\): "older", the older name the file's own page gives the plate, which the credit gives/],
        ['a name tied in two steps, whose older name is the name the print letters', (note, plate) => { note.older = plate.printedName },
            /"notes" \(name-tie-older\): '.+' is the card's scientific name or the name the print letters, and the note is for another, older name that the file's page gives/],
        ['a name tied in two steps, with no words of the file\'s page that give the older name', note => { note.quotes[0].words = 'Passer domesticus' },
            /"notes" \(name-tie-older\): no words quoted from a field of the file's page that is no category give '.+', the older name the note says the page gives/],
        ['a name tied in two steps, whose older name stands in a category alone', note => { note.quotes[0].field = 'category' },
            /"notes" \(name-tie-older\): no words quoted from a field of the file's page that is no category give '.+', the older name the note says the page gives/],
        ['a name tied in two steps, with words of Wikispecies that do not hold the older name', note => { note.quotes[1].words = 'Passer domesticus (Linnaeus, 1758)' },
            new RegExp(`"notes" \\(name-tie-older\\): the words quoted from the page of Wikispecies for ${scientific} do not hold '.+', the older name the file's page gives: the list ties no other name to the card's bird`)],
        // The older name is held to the list letter for letter: in the note's words, in the record's own quote of that page, and
        // so is the other bird the note names.
        ['a name tied in two steps, whose older name is only the beginning of another word of the list', note => { note.quotes[1].words = note.quotes[1].words.replace(olderName, `${olderName}anus`) },
            new RegExp(`"notes" \\(name-tie-older\\): the words quoted from the page of Wikispecies for ${scientific} hold '.+', the older name the file's page gives, only as a part of a longer word: a name that is the beginning of another word of the list is not in the list`)],
        ['a name tied in two steps, on a record whose own quote of Wikispecies has the older name only as the beginning of a longer word', (note, plate) => {
            for (const entry of plate.read.name) if (WIKISPECIES_PAGE.test(entry.in ?? '')) entry.words = entry.words.replaceAll(olderName, `${olderName}anus`)
        }, new RegExp(`"notes" \\(name-tie-older\\): "read\\.name" quotes no words of the page Wikispecies has for ${scientific} that hold '.+': the note is for a record whose tie rests on that page`)],
        ['a name tied in two steps, with another bird that the words of Wikispecies have only as the beginning of a longer word', note => { note.another = 'Ardea minor'; note.quotes.push({ in: listedAs.in, words: `see discussion re Ardea minoris sometimes called ${olderName}.` }) },
            new RegExp(`"notes" \\(name-tie-older\\): the words quoted from the page of Wikispecies for ${scientific} do not hold 'Ardea minor', the other bird the note says the older name was also used for`)],
        ['a name tied in two steps, with the list of names of another species', note => { note.quotes[1].in = 'https://species.wikimedia.org/wiki/Ixobrychus_exilis' },
            /"notes" \(name-tie-older\): the words quoted are of the file's own page, each with its field \("field"\), and of the page Wikispecies has for the card's bird \("in": https:\/\/species\.wikimedia\.org\/wiki\/.+\), and of no other page/],
        ['a name tied in two steps, on a record that does not quote the page of Wikispecies', (note, plate) => { plate.read.name = plate.read.name.filter(entry => !WIKISPECIES_PAGE.test(entry.in ?? '')) },
            new RegExp(`"notes" \\(name-tie-older\\): "read\\.name" quotes no words of the page Wikispecies has for ${scientific} that hold '.+': the note is for a record whose tie rests on that page, and quotes its words as the record does`)],
        ['a name tied in two steps, with another bird that the words of Wikispecies do not hold', note => { note.another = 'Ardea minor' },
            new RegExp(`"notes" \\(name-tie-older\\): the words quoted from the page of Wikispecies for ${scientific} do not hold 'Ardea minor', the other bird the note says the older name was also used for`)],
        ['a name tied in two steps, with a sentence as the other bird', note => { note.another = 'another bird of the same genus'; note.quotes.push(usedFor) },
            /"notes" \(name-tie-older\): "another" is 'another bird of the same genus': the scientific name of the other bird that the words of Wikispecies say the older name was also used for; leave the field out where they say no such thing/],
        ['a name tied in two steps, beside a tie that rests on a list of names', (note, plate) => { plate.notes.push({ kind: 'name-tie-list', name: note.name, readings: [note.name, `${note.name}.`], quotes: [note.quotes[1]] }) },
            /"notes" \(name-tie-older\): one note on how the plate's name is tied: beside "name-tie-list" this note is left out/],
        ['a sentence typed into the note of a name tied in two steps', note => { note.sentence = 'The older name is the same bird.' },
            /"notes" \(name-tie-older\): the kind, "name", "older", "quotes" and, where the page of Wikispecies says that the older name was also used for another bird, "another", and nothing else/],
    ]
    const inTwoStepsRuns = await Promise.all(inTwoStepsRefused.map(([, change]) => onAFile(change)))
    inTwoStepsRefused.forEach(([what, , message], at) => {
        assert.notEqual(inTwoStepsRuns[at].code, 0, `${what}: the import took it`)
        assert.match(inTwoStepsRuns[at].stderr, message, what)
    })
    // The line under "species" (answered on 13 December 2026): the pack's records with the note have one that says that the
    // tie rests on Wikispecies. And the rule can fail: the note on a record without a line, and with a line that does
    // not say what the tie rests on.
    assert.deepEqual(olderTieProblems(everything, decisions.species), [])
    const tiedSo = { 9001: { bird: 'A Made-Up Bird', notes: [{ kind: 'name-tie-older' }] }, 9002: { bird: 'Another Made-Up Bird', notes: [{ kind: 'name-tie-list' }] } }
    const refusedSo = ['9001 A Made-Up Bird: the note "name-tie-older" is for a record whose line under "species" says that the tie rests on Wikispecies']
    assert.deepEqual(olderTieProblems(tiedSo, {}), refusedSo)
    assert.deepEqual(olderTieProblems(tiedSo, { 9001: { bird: 'A Made-Up Bird', why: 'The file\'s page gives an older name, which a list of names has.' } }), refusedSo)
    assert.deepEqual(olderTieProblems(tiedSo, { 9001: { bird: 'A Made-Up Bird', why: 'That the older name is a name of the card\'s bird rests on Wikispecies.' } }), [])
    // The pack's own records: every note of a plate of the pack is in its credit ("the credits the site shows are what
    // the records give", above, holds the whole credit), and no record has a note of a kind the site cannot say.
    for (const [id, plate] of Object.entries(everything))
        for (const note of notesOf(plate)) assert.ok(NOTE_KINDS.includes(note.kind), `${id}: a note of the kind ${note.kind}`)
})

// How a name is tied, where the plate letters another name than the card's (answered on 12 December 2026). The record
// says it in a note whose kind names what the tie rests on, each piece quoted from a fetched page: the list of names
// on the page Wikispecies has for the card's bird ("name-tie-list"), the words of the file's own page
// ("name-tie-page"), a category of that page and nothing else ("name-tie-category"), or a text of the plate's own
// book ("name-tie-book"). The note has the name as each of two readers read it on the plate, and the credit says
// which name the plate letters and what ties it. A leaf of a book that letters no name says so
// ("name-tie-unlettered"), with the name its own book gives the bird and Wikispecies' list for that name.
// What stays refused: a tie with nothing quoted from a fetched page, a tie to another species than the card's, and a
// tie that rests on a search's table, on a line of decisions.json or on a sentence of whoever found the plate. Words
// that the fetched page does not hold are check-fetched.py's to refuse (the next test).
// The plates of the pack that the two kinds of a file of Wikimedia Commons are tried on: files found by the bird's
// name whose record quotes another name as lettered on the plate and says nothing of it in its credit; one whose page
// gives the card's scientific name in words of its own, and one that only a category ties.
const lettersAnother = id => {
    const plate = everything[id]
    const fold = words => plain(words).replace(/[-.,]/g, '').replace(/\s+/g, ' ').trim()
    return (plate.read.name ?? []).filter(entry => entry.on === 'plate').map(entry => entry.words.trim())
        .find(words => ![plate.scientific, plate.bird].some(name => fold(words).includes(fold(name))))
}
const ownWords = id => (everything[id].read.name ?? []).filter(entry => entry.on === undefined && entry.in === undefined && entry.words.includes(everything[id].scientific))
const onlyACategory = id => ownWords(id).length > 0 && ownWords(id).every(entry => entry.field === 'category')
const untold = id => id in plates && lettersAnother(id) !== undefined && !everything[id].printedName && !everything[id].nameOfAnother && !everything[id].notes

test('a note says how a name is tied where the plate letters another name than the card\'s, and what the tie rests on is quoted', needsPython, async () => {
    const tie = (kind, name, quotes) => ({ kind, name, readings: [name, `${name}.`], quotes })
    // The two kinds of a file of Wikimedia Commons, on files of the pack.
    const paged = foundByName.find(id => untold(id) && ownWords(id).some(entry => entry.field !== 'category'))
    const filed = foundByName.find(id => untold(id) && onlyACategory(id))
    assert.ok(paged && filed, 'no file of the pack to try the two kinds of a file of Wikimedia Commons on')
    const nameOf = id => lettersAnother(id).replace(/\.$/, '')
    const pageNote = tie('name-tie-page', nameOf(paged), ownWords(paged).filter(entry => entry.field !== 'category').map(({ field, words }) => ({ field, words })))
    const categoryNote = tie('name-tie-category', nameOf(filed), ownWords(filed).map(({ field, words }) => ({ field, words })))
    const onAFile = (id, note, change = () => {}) => runImport(changed(id, plate => { plate.notes = [structuredClone(note)]; change(plate.notes[0], plate) }), { mode: [] })
    const [ofThePage, ofTheCategory] = await Promise.all([onAFile(paged, pageNote), onAFile(filed, categoryNote)])
    assert.equal(ofThePage.code, 0, ofThePage.stderr)
    assert.deepEqual(ofThePage.written.credits[paged].notes, [{ kind: 'name-tie-page', name: nameOf(paged) }])
    assert.equal(ofTheCategory.code, 0, ofTheCategory.stderr)
    assert.deepEqual(ofTheCategory.written.credits[filed].notes, [{ kind: 'name-tie-category', name: nameOf(filed) }])
    const onFiles = [
        ['the file\'s page, with words of another page', paged, pageNote, note => { note.quotes = [{ in: 'https://commons.wikimedia.org/wiki/Category:Aves', words: everything[paged].scientific }] },
            /"notes" \(name-tie-page\): the words quoted are of the file's own page, each with its field \("field"\), and of no other page/],
        ['the file\'s page, with a category alone', paged, pageNote, note => { note.quotes = [{ field: 'category', words: everything[paged].scientific }] },
            /"notes" \(name-tie-page\): no words quoted from a field of the file's page give the card's scientific name, .+: a tie to another name is no tie to the card's bird; where only a category of the page gives it, the note is "name-tie-category"/],
        ['the file\'s page, with words that name another species', paged, pageNote, note => { for (const quote of note.quotes) quote.words = 'Passer domesticus' },
            /"notes" \(name-tie-page\): no words quoted from a field of the file's page give the card's scientific name/],
        ['a category, with words of the page beside it', filed, categoryNote, note => { note.quotes.push({ field: 'Description', words: everything[filed].scientific }) },
            /"notes" \(name-tie-category\): the note quotes categories of the file's page \("field": "category"\) and nothing else: it says that only a category ties the plate to the card's bird/],
        ['a category of another bird', filed, categoryNote, note => { for (const quote of note.quotes) quote.words = 'Passer domesticus (illustrations)' },
            /"notes" \(name-tie-category\): no category quoted gives the card's scientific name, .+: a category of another bird ties nothing to the card's/],
        ['a category, where the record quotes words of the page that give the card\'s name', paged, tie('name-tie-category', nameOf(paged), [{ field: 'category', words: everything[paged].scientific }]), () => {},
            /"notes" \(name-tie-category\): the record quotes words of the file's page that give the card's scientific name in the field .+ \("read\.name"\), so a category is not all that ties the plate: the note is "name-tie-page"/],
        ['a name the record does not quote as read on the plate', paged, pageNote, note => { note.name = 'Ardea minor'; note.readings = ['Ardea minor', 'Ardea minor.'] },
            /"notes" \(name-tie-page\): "read\.name" quotes no lettering of the plate \("on": "plate"\) that holds 'Ardea minor': the name the credit gives is a name the record quotes as read on the plate/],
        ['the kind of a book on a file', paged, tie('name-tie-book', nameOf(paged), [{ in: MADE_UP_BOOK_TEXT, words: `${nameOf(paged)} ${everything[paged].scientific}` }]), () => {},
            /"notes" \(name-tie-book\): the note is for a plate from a book, which its own book ties to a name/],
    ]
    const fileRuns = await Promise.all(onFiles.map(([, id, note, change]) => onAFile(id, note, change)))
    onFiles.forEach(([what, , , , message], at) => {
        assert.notEqual(fileRuns[at].code, 0, `${what}: the import took it`)
        assert.match(fileRuns[at].stderr, message, what)
    })

    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // The kinds a plate from a book can have pass in their form (the test of the notes' form, above), and a list
        // of names ties a file of Wikimedia Commons as it ties a leaf.
        const other = 'https://species.wikimedia.org/wiki/Ixobrychus_exilis'
        // A lettered name that ends in one "i" where the list has "ii", the ending of a name made from a person's name.
        const withAnI = (more = () => {}, onThePlate = 'ARDEA WILSONI.') => withNote('name-tie-list', (note, plate) => {
            note.name = 'Ardea Wilsoni'; note.readings = ['ARDEA WILSONI.', 'Ardea Wilsoni']; note.quotes[0].words = 'Ardea wilsonii Example, 1814'
            more(note, plate)
            plate.read.name = [{ on: 'plate', words: onThePlate }]
        })
        await refused([
            // Nothing quoted from a fetched page: no words at all, words without their page, words read on the plate.
            ['a tie with nothing quoted', withNote('name-tie-list', note => delete note.quotes),
                /"notes" \(name-tie-list\): "quotes", the words of a fetched page the note rests on, each with the field of the plate's own page \("field"\) or the address of the other fetched page \("in"\)/],
            ['a tie whose words name no page', withNote('name-tie-list', note => delete note.quotes[0].in), /"notes" \(name-tie-list\): "quotes", the words of a fetched page the note rests on/],
            ['a tie that quotes the plate itself', withNote('name-tie-list', note => { note.quotes = [{ on: 'plate', words: 'ARDEA MINOR.' }] }), /"notes" \(name-tie-list\): "quotes", the words of a fetched page the note rests on/],
            ['a book\'s tie with nothing quoted', withNote('name-tie-book', note => delete note.quotes), /"notes" \(name-tie-book\): "quotes", the words of a fetched page the note rests on/],
            // A tie to another species than the card's: the list of another bird, a list that has another name, a book
            // that gives another name.
            ['the list of names of another species', withNote('name-tie-list', note => { note.quotes[0].in = other }),
                /"notes" \(name-tie-list\): the words quoted are of the page Wikispecies has for the card's bird \("in": https:\/\/species\.wikimedia\.org\/wiki\/Botaurus_lentiginosus\), and of no other page: a list of names ties a name to the bird whose list it is/],
            ['a list that does not have the name the plate letters', withNote('name-tie-list', note => { note.quotes[0].words = 'Ardea stellaris Linnaeus, 1758' }),
                /"notes" \(name-tie-list\): the words quoted from the page of Wikispecies for Botaurus lentiginosus do not hold 'Ardea minor', the name the plate letters: the list ties no other name/],
            // A tie through a list is letter for letter (answered on 13 December 2026): a name that is only the beginning of a
            // longer word of the list is not in the list, and a list that spells the name with a last "i" against "ii" is
            // told so in the note, by the list's spelling, which is that and nothing else.
            ['a lettered name that is only the beginning of another word of the list', withNote('name-tie-list', note => { note.quotes[0].words = 'Ardea minoris Wilson, 1814' }),
                /"notes" \(name-tie-list\): the words quoted from the page of Wikispecies for Botaurus lentiginosus hold 'Ardea minor', the name the plate letters, only as a part of a longer word: a name that is the beginning of another word of the list is not in the list/],
            ['a list that spells the name with a last i more, in a note without the list\'s spelling', withAnI(),
                /"notes" \(name-tie-list\): the words quoted from the page of Wikispecies for Botaurus lentiginosus do not hold 'Ardea Wilsoni', the name the plate letters, letter for letter: they spell it with a last "i" against "ii"\. The note gives the list's spelling \("listed"\), and the credit says both/],
            ['a list that spells the name with a last i less, in a note without the list\'s spelling', withAnI(note => { note.name = 'Ardea Wilsonii'; note.readings = ['ARDEA WILSONII.', 'Ardea Wilsonii']; note.quotes[0].words = 'Ardea wilsoni Example, 1814' }, 'ARDEA WILSONII.'),
                /"notes" \(name-tie-list\): the words quoted from the page of Wikispecies for Botaurus lentiginosus do not hold 'Ardea Wilsonii', the name the plate letters, letter for letter: they spell it with a last "i" against "ii"/],
            ['the list\'s spelling given where the two names are alike', withNote('name-tie-list', note => { note.listed = 'Ardea Minor' }),
                /"notes" \(name-tie-list\): "listed" \('Ardea Minor'\) is the name the plate letters \('Ardea minor'\), capitals aside: the field is for a list that spells the name with a last "i" against "ii": leave it out/],
            ['a list\'s name that differs by another letter', withAnI(note => { note.listed = 'Ardea wilsona'; note.quotes[0].words = 'Ardea wilsona Example, 1814' }),
                /"notes" \(name-tie-list\): 'Ardea Wilsoni', the name the plate letters, and "listed" \('Ardea wilsona'\) differ by more than a last "i" against "ii": they are two names, and a list that has another name ties nothing/],
            ['a list\'s name that is longer by two letters', withAnI(note => { note.listed = 'Ardea wilsoniii'; note.quotes[0].words = 'Ardea wilsoniii Example, 1814' }),
                /"notes" \(name-tie-list\): 'Ardea Wilsoni', the name the plate letters, and "listed" \('Ardea wilsoniii'\) differ by more than a last "i" against "ii"/],
            ['the list\'s spelling given where the list also has the name as the plate letters it', withAnI(note => { note.listed = 'Ardea wilsonii'; note.quotes[0].words = 'Ardea wilsoni Example, 1814; Ardea wilsonii Example, 1820' }),
                /"notes" \(name-tie-list\): the words quoted from the page of Wikispecies for Botaurus lentiginosus hold 'Ardea Wilsoni' as the plate letters it: the list has the name itself, and "listed" is left out/],
            ['a list\'s spelling that the words quoted do not hold', withAnI(note => { note.listed = 'Ardea wilsonii'; note.quotes[0].words = 'Ardea wilsoniides Example, 1814' }),
                /"notes" \(name-tie-list\): the words quoted from the page of Wikispecies for Botaurus lentiginosus do not hold 'Ardea wilsonii', the spelling the note says the list has \("listed"\), as a whole name/],
            ['a list\'s spelling without words', withAnI(note => { note.listed = ' ' }), /"notes" \(name-tie-list\): "listed", the name as the list spells it, in words/],
            ['a list\'s spelling in a tie that rests on the plate\'s own book', withNote('name-tie-book', note => { note.listed = 'Ardea minor' }),
                /"notes" \(name-tie-book\): "listed", the spelling of a list of names, is for a tie that rests on such a list \("name-tie-list"\): leave the field out/],
            ['a book that gives another species\' name', withNote('name-tie-book', note => { note.quotes[0].words = 'PLATE 12. Ardea minor, which later writers name Ixobrychus exilis' }),
                /"notes" \(name-tie-book\): no words quoted from the plate's own book give the card's scientific name, Botaurus lentiginosus: a tie to another name is no tie to the card's bird/],
            ['a book that does not have the name the plate letters', withNote('name-tie-book', note => { note.quotes[0].words = 'PLATE 12. Botaurus lentiginosus' }),
                /"notes" \(name-tie-book\): no words quoted from the plate's own book hold 'Ardea minor', the name the plate letters/],
            ['a tie beside the note that the page names another bird', plate => { withNote('name-tie-list')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['another-bird'])) },
                /"notes" \(name-tie-list\): a plate whose own page says that it shows another bird than the card's \("another-bird"\) is tied to the card by no name/],
            // A tie that rests on a search's table, on a line of decisions.json or on a sentence of whoever found the plate.
            ['a tie that rests on a search\'s table', withNote('name-tie-list', note => { note.quotes[0].in = 'https://commons.wikimedia.org/w/index.php?search=Ardea+minor' }),
                /"notes" \(name-tie-list\): the words quoted are of the page Wikispecies has for the card's bird .+, and of no other page/],
            ['a book\'s tie that rests on a search\'s table', withNote('name-tie-book', note => { note.quotes[0].in = 'https://archive.org/search?query=Ardea+minor' }),
                /"notes" \(name-tie-book\): the words quoted are of a text of the plate's own book \("in": its address, a file of madeuphistoryofshorebirds at the Internet Archive\), and of no other text/],
            ['a book\'s tie that rests on another book', withNote('name-tie-book', note => { note.quotes[0].in = 'https://archive.org/stream/anotherbook/anotherbook_djvu.txt' }),
                /"notes" \(name-tie-book\): the words quoted are of a text of the plate's own book/],
            ['a tie that names a line of decisions.json', withNote('name-tie-list', note => { note.line = 'species' }), /"notes" \(name-tie-list\): the kind, "name", "readings" and "quotes", and nothing else/],
            ['a tie with a sentence of whoever found the plate', withNote('name-tie-list', note => { note.why = 'an older name of the same bird' }),
                /"notes" \(name-tie-list\): the kind, "name", "readings" and "quotes", and nothing else/],
            // The name the credit gives: read twice on the plate, quoted there by the record, and no name of the card's own.
            ['a tie without the name', withNote('name-tie-list', note => delete note.name), /"notes" \(name-tie-list\): "name", the name the plate letters for its bird, which the credit gives/],
            ['one reading of the lettering', withNote('name-tie-list', note => { note.readings = ['ARDEA MINOR.'] }),
                /"notes" \(name-tie-list\): "readings", the plate's lettering of the name as each of two readers read it: two readings/],
            ['a reading that does not hold the name', withNote('name-tie-list', note => { note.readings[1] = 'ARDEA MAJOR.' }),
                /"notes" \(name-tie-list\): the two readings of the plate's lettering do not both hold 'Ardea minor': the credit gives the name as both readers read it/],
            ['a name the record does not quote from the plate', withNote('name-tie-list', (note, plate) => { plate.read.name = [{ on: 'plate', words: 'THE BITTERN.' }] }),
                /"notes" \(name-tie-list\): "read\.name" quotes no lettering of the plate \("on": "plate"\) that holds 'Ardea minor'/],
            ['the card\'s own name', withNote('name-tie-list', (note, plate) => {
                note.name = 'Botaurus lentiginosus'; note.readings = ['Botaurus lentiginosus.', 'BOTAURUS LENTIGINOSUS']; note.quotes[0].words = 'Botaurus lentiginosus (Rackett, 1813)'
                plate.read.name = [{ on: 'plate', words: 'Botaurus lentiginosus.' }]
            }), /"notes" \(name-tie-list\): 'Botaurus lentiginosus' is a name of the card itself, and a note on how a name is tied is for another name than the card's: leave the note out/],
            // The credit says one thing of the plate's name, and one note says what ties it.
            ['a tie beside the name the plate prints', withNote('name-tie-list', (note, plate) => { plate.printedName = 'Ardea minor'; plate.read.name.push({ in: MADE_UP_SPECIES_PAGE, words: 'Botaurus lentiginosus … Ardea minor' }) }),
                /"notes" \(name-tie-list\): the credit says one thing of the plate's name: this note, which says what ties the name, or "printedName", and not both/],
            ['two ties', plate => { withNote('name-tie-list')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-book'])) },
                /"notes" \(name-tie-list\): one note on how the plate's name is tied: the kind says what the tie rests on/],
            ['the kind of a file on a leaf of a book', withNote('name-tie-list', note => { note.kind = 'name-tie-category'; note.quotes = [{ field: 'category', words: 'Botaurus lentiginosus' }] }),
                /"notes" \(name-tie-category\): the note is for a file of Wikimedia Commons, whose own page speaks of the one plate; a plate from a book is tied by its book \("name-tie-book"\) or by a list of names \("name-tie-list"\)/],
            // A leaf that letters no name: it says so, and the name is its own book's, which the list of names ties.
            ['a leaf without a name and without the note', plate => delete plate.read.name,
                /"read\.name": the name the plate prints for its bird, marked "on": "plate"; a leaf that letters no name says so in a note \("name-tie-unlettered"\), with the name its own book gives the bird/],
            ['a leaf said to letter no name whose record quotes a name from the plate', withNote('name-tie-unlettered', (note, plate) => { plate.read.name = [{ on: 'plate', words: 'ARDEA MINOR.' }] }),
                /"notes" \(name-tie-unlettered\): the record quotes a name as printed on the plate \("read\.name", "on": "plate"\), so the leaf letters one: the note is for a leaf that letters no name/],
            ['a leaf said to letter no name of which a reading holds the name', withNote('name-tie-unlettered', note => { note.readings[0] = 'Ardea minor, faint, at the foot' }),
                /"notes" \(name-tie-unlettered\): a reading of the leaf holds 'Ardea minor', so the leaf letters the name: the note is one of name-tie-list, name-tie-page, name-tie-category, name-tie-book/],
            ['a leaf without lettering whose book does not give the name', withNote('name-tie-unlettered', note => { note.quotes[0].words = 'List of plates. 12. The Bittern' }),
                /"notes" \(name-tie-unlettered\): no words quoted from the plate's own book hold 'Ardea minor', the name the credit says the book gives the bird/],
            ['a leaf without lettering whose name no list ties', withNote('name-tie-unlettered', note => { note.quotes.pop() }),
                /"notes" \(name-tie-unlettered\): the words quoted from the page of Wikispecies for Botaurus lentiginosus do not hold 'Ardea minor': the list ties no other name to the card's bird/],
            // The name a book gives is held to the list letter for letter as a lettered name is: the beginning of a longer
            // word of the list is not the name.
            ['a leaf without lettering whose name is only the beginning of another word of the list', withNote('name-tie-unlettered', note => { note.quotes[1].words = 'Ardea minoris Wilson, 1814' }),
                /"notes" \(name-tie-unlettered\): the words quoted from the page of Wikispecies for Botaurus lentiginosus hold 'Ardea minor', the name the credit says the book gives the bird, only as a part of a longer word: a name that is the beginning of another word of the list is not in the list/],
            ['a leaf without lettering tied by the list of another species', withNote('name-tie-unlettered', note => { note.quotes[1].in = other }),
                /"notes" \(name-tie-unlettered\): the words quoted are of a text of the plate's own book .+ and of the page Wikispecies has for the card's bird \("in": https:\/\/species\.wikimedia\.org\/wiki\/Botaurus_lentiginosus\), and of no other page/],
            ['a leaf without lettering with one reading of the leaf', withNote('name-tie-unlettered', note => { note.readings.pop() }),
                /"notes" \(name-tie-unlettered\): "readings", what each of two readers found lettered on the leaf, in plain words: two readings/],
        ])
        // A list of names ties a file of Wikimedia Commons as it ties a leaf: the kind asks for no kind of source.
        const onAFileToo = await onAFile(paged, tie('name-tie-list', nameOf(paged),
            [{ in: `https://species.wikimedia.org/wiki/${everything[paged].scientific.replaceAll(' ', '_')}`, words: `${nameOf(paged)} Linnaeus, 1758` }]))
        assert.equal(onAFileToo.code, 0, onAFileToo.stderr)
        assert.equal((await tried(withNote('name-tie-list'))).code, 0)
        // With the list's spelling the note passes, whichever of the two has the letter more, and the credit is given both.
        const oneMore = await tried(withAnI(note => { note.listed = 'Ardea wilsonii' }))
        assert.equal(oneMore.code, 0, oneMore.stderr)
        assert.deepEqual(oneMore.written.credits[MADE_UP_ID].notes, [{ kind: 'name-tie-list', name: 'Ardea Wilsoni', listed: 'Ardea wilsonii' }])
        const oneLess = await tried(withAnI(note => { note.name = 'Ardea Wilsonii'; note.readings = ['ARDEA WILSONII.', 'Ardea Wilsonii']; note.quotes[0].words = 'Ardea wilsoni Example, 1814'; note.listed = 'Ardea wilsoni' }, 'ARDEA WILSONII.'))
        assert.equal(oneLess.code, 0, oneLess.stderr)
        assert.deepEqual(oneLess.written.credits[MADE_UP_ID].notes, [{ kind: 'name-tie-list', name: 'Ardea Wilsonii', listed: 'Ardea wilsoni' }])
        assert.deepEqual(noteCredit({ kind: 'name-tie-list', name: 'Ardea Wilsoni', listed: 'Ardea wilsonii', readings: [], quotes: [] }), oneMore.written.credits[MADE_UP_ID].notes[0])
        // The name as the list has it, letter for letter, stays a note without the field, and its credit is the name alone.
        assert.deepEqual((await tried(withNote('name-tie-list'))).written.credits[MADE_UP_ID].notes, [{ kind: 'name-tie-list', name: 'Ardea minor' }])
    })
    // The pack's own records: a note on how a name is tied is in the credit with the name and, where a list spells the
    // name with a last "i" against "ii", with the list's spelling, and a record has one such note at the most (the
    // import holds each to its form).
    for (const [id, plate] of Object.entries(plates))
        if (tieOf(plate)) assert.deepEqual(creditOf(plate).notes?.find(note => NAME_TIES.includes(note.kind)),
            { kind: tieOf(plate).kind, name: tieOf(plate).name, ...(tieOf(plate).listed ? { listed: tieOf(plate).listed } : {}) }, id)
})

// Where only a category of the file's page ties the plate to the card's bird and the plate letters another name, the
// record says exactly that ("name-tie-category") and the credit with it. Three files of the pack came in before the
// note was there and say nothing of the category in their credit: this list is typed, it only gets shorter, and no
// other file comes in so.
const CATEGORY_ALONE_BEFORE_THE_NOTE = ['256', '459', '612']
const categoryProblems = (records, before = CATEGORY_ALONE_BEFORE_THE_NOTE) => {
    const found = []
    const alone = id => {
        const plate = records[id]
        const fold = words => plain(words).replace(/[-.,]/g, '').replace(/\s+/g, ' ').trim()
        const own = (plate.read.name ?? []).filter(entry => entry.on === undefined && entry.in === undefined && entry.words.includes(plate.scientific))
        const another = (plate.read.name ?? []).filter(entry => entry.on === 'plate').some(entry => ![plate.scientific, plate.bird].some(name => fold(entry.words).includes(fold(name))))
        return own.length > 0 && own.every(entry => entry.field === 'category') && another
    }
    for (const id of foundByName.filter(key => key in records)) {
        const said = tieOf(records[id])?.kind === 'name-tie-category'
        if (alone(id) && !said && !before.includes(id))
            found.push(`${id} ${records[id].bird}: only a category of the file's page gives ${records[id].scientific} and the plate letters another name, and the record has no note that says so ("name-tie-category")`)
        if (before.includes(id) && (!alone(id) || said)) found.push(`${id}: the list of the files that came in before the note names a file that needs no place in it`)
    }
    for (const id of before) if (!(id in records)) found.push(`${id}: the list of the files that came in before the note names a card without a record`)
    return found
}

test('a file that only a category ties to its card\'s bird, and that letters another name, says so', () => {
    assert.deepEqual(categoryProblems(everything), [])
    // And the rule can fail: a file of the list taken out of it, a file that needs no place in it put in, and a file
    // of the pack whose page's own words are taken away so that its category alone is left.
    const [first] = CATEGORY_ALONE_BEFORE_THE_NOTE
    assert.match(categoryProblems(everything, CATEGORY_ALONE_BEFORE_THE_NOTE.slice(1)).join('\n'),
        new RegExp(`^${first} .+: only a category of the file's page gives .+ and the plate letters another name, and the record has no note that says so \\("name-tie-category"\\)$`))
    const other = foundByName.find(id => !CATEGORY_ALONE_BEFORE_THE_NOTE.includes(id))
    assert.match(categoryProblems(everything, [...CATEGORY_ALONE_BEFORE_THE_NOTE, other]).join('\n'), new RegExp(`^${other}: the list of the files that came in before the note names a file that needs no place in it$`))
    // With the note the file needs no place in the list, and the list says so.
    const noted = structuredClone(everything)
    noted[first].notes = [{ kind: 'name-tie-category' }]
    assert.match(categoryProblems(noted).join('\n'), new RegExp(`^${first}: the list of the files that came in before the note names a file that needs no place in it$`))
    assert.deepEqual(categoryProblems(noted, CATEGORY_ALONE_BEFORE_THE_NOTE.slice(1)), [])
    const both = foundByName.find(id => untold(id) && ownWords(id).some(entry => entry.field !== 'category') && ownWords(id).some(entry => entry.field === 'category'))
    if (both !== undefined) {
        const left = structuredClone(everything)
        left[both].read.name = left[both].read.name.filter(entry => entry.on === 'plate' || entry.field === 'category')
        assert.match(categoryProblems(left).join('\n'), new RegExp(`^${both} .+: only a category of the file's page gives`))
        left[both].notes = [{ kind: 'name-tie-category' }]
        assert.deepEqual(categoryProblems(left), [])
    }
})

// What check-fetched.py makes of a note, shown on a folder the test makes with the record of a made-up book: the words
// a note quotes are looked up in the fetched record like the words under "read", and the size of the scan that a note
// on a cut figure gives is the size of the fetched scan, read from the file's own header.
test('the words a note quotes are on the fetched page, and the scan a note measures is the fetched scan', needsPython, () => {
    const folder = mkdtempSync(join(tmpdir(), 'plates-fetched-'))
    try {
        const said = MADE_UP_NOTES['another-bird'].quotes[0].words, sexes = MADE_UP_NOTES['sex-from-plumage'].quotes[0].words
        const book = description => Buffer.from(JSON.stringify({ metadata: {
            title: 'A made-up history of shore birds', creator: 'Example, Ann, 1815-1890', date: '1862',
            contributor: 'Example Town Library', 'possible-copyright-status': 'NOT_IN_COPYRIGHT', description,
        } }))
        // The scan is a picture of 960 by 1200 pixels, as the made-up note's measure says.
        const leaf = (width = 960, height = 1200) => flatPicture(width, height)
        mkdirSync(join(folder, 'files'))
        const check = (bookFile, change, scan = leaf()) => {
            writeFileSync(join(folder, 'files/book'), bookFile)
            writeFileSync(join(folder, 'files/leaf'), scan)
            const plate = structuredClone(MADE_UP_RECORD)
            plate.fetched.page.sha256 = sha256(bookFile)
            plate.fetched.rendition.sha256 = sha256(scan)
            change(plate)
            const row = (id, what, file, data) => [id, what, plate.fetched[file].address, '2026-12-05T00:00:00Z', data.length, sha256(data)].join('\t')
            writeFileSync(join(folder, 'fetched.tsv'), ['card_id\twhat\taddress\tlog_time_utc\tbytes\tsha256',
                row(MADE_UP_ID, 'rendition', 'rendition', scan), row('-', 'book', 'page', bookFile), ''].join('\n'))
            writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [MADE_UP_ID]: plate } }))
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {} }))
            return spawnSync(python, ['scripts/plates/check-fetched.py', join(folder, 'files'), '--records', join(folder, 'records.json'),
                '--decisions', join(folder, 'decisions.json'), '--table', join(folder, 'fetched.tsv')], { cwd: root, encoding: 'utf8' })
        }
        const quotedPassages = run => Number(run.stdout.match(/; (\d+) quoted passages are on the pages and in the records they name\./)?.[1])

        // Without a note the record passes, and the count of its quoted passages is what the notes add to.
        const plain = check(book([said, sexes]), () => {})
        assert.equal(plain.status, 0, plain.stderr)
        assert.doesNotMatch(plain.stdout, /scans have the size the notes/)
        // A note whose words the fetched record holds passes, and its passage was looked up.
        const held = check(book([said, sexes]), withNote('another-bird'))
        assert.equal(held.status, 0, held.stderr)
        assert.equal(quotedPassages(held), quotedPassages(plain) + 1)
        // Words that the fetched page does not hold: refused, by the note's kind, with the words.
        const invented = check(book([sexes]), withNote('another-bird'))
        assert.notEqual(invented.status, 0, 'a note that quotes words the fetched page does not hold went unnoticed')
        assert.match(invented.stderr, new RegExp(`^${MADE_UP_ID} notes \\(another-bird\\): the record has no 'description' that is 'Plate 12 shows the Least Bittern \\(Ixobrychus exilis\\), not the bird its caption names' `
            + '\\(https://archive\\.org/metadata/madeuphistoryofshorebirds\\)\\n1 problem\\(s\\)\\.\\n$'))
        // The same for the description of the two sexes that a note on the plumage quotes: with it on the page it
        // passes, and without it it does not.
        const described = check(book([said, sexes]), withNote('sex-from-plumage'))
        assert.equal(described.status, 0, described.stderr)
        assert.match(check(book([said]), withNote('sex-from-plumage')).stderr, new RegExp(`^${MADE_UP_ID} notes \\(sex-from-plumage\\): the record has no 'description' that is 'The male has a black stripe`))

        // The measure of a note on a cut figure: the scan's size is the fetched file's, and the run says that it was read.
        const measured = check(book([said]), withNote('scan-cuts-figure'))
        assert.equal(measured.status, 0, measured.stderr)
        assert.match(measured.stdout, / 1 scans have the size the notes on a figure that the scan cuts say\.$/m)
        // A scan of another size than the note says: the box touches the edge of a scan that is not the fetched one.
        const wider = check(book([said]), withNote('scan-cuts-figure'), leaf(1000, 1200))
        assert.notEqual(wider.status, 0, 'a measure of a scan of another size than the fetched one went unnoticed')
        assert.match(wider.stderr, new RegExp(`^${MADE_UP_ID} notes \\(scan-cuts-figure\\): the fetched scan is 1000 by 1200 pixels and the note's measure says \\[960, 1200\\]: `
            + 'the edge the figure\'s box touches is an edge of the scan as it was fetched '))
        // And a file that is no picture has no size to hold the measure to.
        assert.match(check(book([said]), withNote('scan-cuts-figure'), Buffer.from('the picture of a leaf, for this test')).stderr,
            new RegExp(`^${MADE_UP_ID} notes \\(scan-cuts-figure\\): the size of the fetched scan could not be read from its header `))
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// A plate can come in as it was shown, with a fault that stays (answered on 11 December 2026 for the first seven, and
// on 12 December 2026 for those that were shown then). Such a plate is a plate like any other to the import and to the
// tool: its record pins its edit, its picture is made again byte for byte from its scan, its record and its masks
// (test/plate-style.test.mjs runs the tool's check where the scans are), and no check of a picture is asked less of
// it. What tells it apart is said in words: the folder's README names each such plate, in a list under a line that
// counts them and says when it was answered, with the fault that stays, and the plate's row of the table of edited
// plates is there to say what was done. The list is written with the plates, by the numbers' script of what brings
// them, and is typed in no test: this reads every such list of the README, however many there are.
const COUNTED = [...IN_WORDS, 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
const FAULT_LIST = /\*\*(\w+) plates? with a fault that stays\.\*\*((?:(?!\n\n)[^])*)\n\n((?:- [^\n]*\n(?: {2}[^\n]*\n)*)*)/g
const faultLists = readme => [...readme.matchAll(FAULT_LIST)].map(([, count, said, list]) => ({
    count: count.toLowerCase(), said: said.replace(/\s+/g, ' '),
    plates: list.split(/\n(?=- )/).filter(Boolean).map(item => item.replace(/\s+/g, ' ').trim()),
}))
const faultListProblems = (readme, records) => {
    const found = [], lists = faultLists(readme), seen = new Set()
    if (lists.length === 0) found.push('scripts/plates/README.md has no list of the plates that came in with a fault that stays')
    for (const { count, said, plates: items } of lists) {
        const where = `"${count} plates with a fault that stays"`
        if (!/\banswered on 1[12] December 2026\b/.test(said)) found.push(`${where}: the list says when it was answered that these plates are shown as they are`)
        if (COUNTED[items.length] !== count) found.push(`${where}: the list names ${items.length} plates`)
        for (const item of items) {
            const [, bird, id, fault] = item.match(/^- the (.+?) \((\d+)\)(?:: (.*))?$/) ?? []
            if (id === undefined) { found.push(`${where}: "${item}" is no plate named by its bird and its card`); continue }
            if (seen.has(id)) found.push(`${id}: named in two lists of plates with a fault that stays`)
            seen.add(id)
            if (records[id]?.bird !== bird) found.push(`${id}: the list names ${bird}, and the card's record is ${records[id]?.bird ?? 'not there'}`)
            // The fault, in a sentence of its own: words, and more than a word or two.
            if (!fault || fault.trim().split(' ').length < 4) found.push(`${id} ${bird}: the list names the plate without the fault that stays`)
            if (records[id] && records[id].edit === undefined) found.push(`${id} ${bird}: a plate with a fault that stays is an edited plate, whose record pins its edit`)
            if (!new RegExp(`^\\| ${bird.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(${id}\\) \\| `, 'm').test(readme)) found.push(`${id} ${bird}: the table of edited plates has no row for the plate, which names its fault`)
        }
    }
    return found
}

test('a plate that came in with a fault that stays is named with its fault, in a list that says when it was answered', () => {
    const readme = read('scripts/plates/README.md')
    assert.deepEqual(faultListProblems(readme, everything), [])
    const lists = faultLists(readme)
    assert.ok(lists.some(({ count, said }) => count === 'seven' && /answered on 11 December 2026/.test(said)), 'the seven plates of 11 December 2026 are no longer listed')
    // Every such plate is an edited plate whose picture the pack pins: the pack's file is the edit's picture, by hash.
    for (const item of lists.flatMap(list => list.plates)) {
        const id = item.match(/\((\d+)\)/)[1]
        if (id in plates) assert.equal(sha256(readFileSync(join(packDir, `${id}.webp`))), everything[id].edit.picture.sha256, `${id}: the pack's file is not the picture its edit pins`)
    }
    // And the rule can fail: a plate in the list without its fault's sentence, with a word in its place, a list that
    // counts wrongly, a list that does not say when it was answered, a plate that is not the card's, a plate named
    // twice and a plate whose record pins no edit.
    const [, bird, id] = lists[0].plates[0].match(/^- the (.+?) \((\d+)\)/)
    const line = new RegExp(`^- the ${bird} \\(${id}\\): [^\\n]*\\n(?: {2}[^\\n]*\\n)*`, 'm')
    assert.match(readme, line)
    const broken = (change, records = everything) => faultListProblems(change(readme), records).join('\n')
    assert.match(broken(text => text.replace(line, `- the ${bird} (${id})\n`)), new RegExp(`^${id} ${bird}: the list names the plate without the fault that stays$`, 'm'))
    assert.match(broken(text => text.replace(line, `- the ${bird} (${id}): see above\n`)), new RegExp(`^${id} ${bird}: the list names the plate without the fault that stays$`, 'm'))
    assert.match(broken(text => text.replace(line, '')), /"seven plates with a fault that stays": the list names 6 plates/)
    assert.match(broken(text => text.replace(/It was answered on 11 December\s+2026 that these seven are shown as they are\./, 'These seven are shown as they are.')),
        /"seven plates with a fault that stays": the list says when it was answered that these plates are shown as they are/)
    assert.match(broken(text => text.replace(line, `- the Another Bird (${id}): a fleck of paper stays inside the claw\n`)), new RegExp(`^${id}: the list names Another Bird, and the card's record is ${bird}$`, 'm'))
    assert.match(broken(text => text.replace(line, found => found + found)), new RegExp(`^${id}: named in two lists of plates with a fault that stays$`, 'm'))
    const unedited = structuredClone(everything)
    delete unedited[id].edit
    assert.match(broken(text => text, unedited), new RegExp(`^${id} ${bird}: a plate with a fault that stays is an edited plate, whose record pins its edit$`, 'm'))
    // A second list, for the plates of another answer, is read like the first: its plates are held to the same.
    const second = text => text.replace(/\n### The plates cut on 5, 7, 9 and 10 December 2026/, '\n**One plate with a fault that stays.** It was answered on 12 December 2026 that this one is shown as it is:\n\n'
        + `- the ${everything[ONE].bird} (${ONE})\n\n$&`)
    assert.match(broken(second), new RegExp(`^${ONE} ${everything[ONE].bird.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: the list names the plate without the fault that stays$`, 'm'))
})

// A maker whom the page of another file names (answered on 14 December 2026). The file is the scan of a whole volume, and
// its page at Wikimedia Commons names no artist; the line under the picture where such a print names who drew it could
// be read in neither of two readings. The credit's maker and the year of that maker's death are then from the page of
// ONE other file of Wikimedia Commons, and the credit says so. The note has what each of the two readers made of the
// line, with no letter read; the words of the file's own page for its author, where it has such a field; and the other
// page's words for its author, which hold the credit's maker and the year of death the ground counts, and for its
// source. The credit is given that source, and does not say that the two files show one plate. The base's note for a
// maker's line that was not read for certain says that the credit names the one "its page gives", which is the plate's
// own page: on such a file that is not so. Shown on a file of the pack, changed, and on the made-up leaf of a book.
test('a note says that the page of another file names the maker, where the plate\'s own page names none and the print\'s line was not read', needsPython, async () => {
    const KIND = 'maker-from-other-file'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const id = foundByName.find(key => key in plates && !everything[key].notes && everything[key].ground === 'artist' && everything[key].licence === undefined
        && everything[key].evidence.last === everything[key].artist && !/,| and /.test(everything[key].artist) && !everything[key].read.artist.some(entry => entry.on === 'plate'))
    assert.ok(id, 'no file of the pack to try the kind on')
    const artist = everything[id].artist, died = everything[id].evidence.died
    const otherFile = 'https://commons.wikimedia.org/wiki/File:A_made-up_file_of_another_print.jpg'
    const note = { kind: KIND, readings: ['[?]', '[?][?][?][?] [?][?][?][?].'],
        quotes: [{ field: 'Author', words: 'A Made-Up Society' }, { in: otherFile, field: 'Author', words: `${artist} (1820–${died})` },
            { in: otherFile, field: 'Author', words: `Date of birth/death 21 January 1820 20 April ${died}` }, { in: otherFile, field: 'Source', words: 'A Made-Up Journal, vol. 1' }] }
    // The record as such a file's: its own page names a society as its author, and the artist and the year of death are
    // quoted from the page of the other file.
    const shape = plate => {
        plate.read.artist = [{ in: otherFile, words: `${artist} (1820–${died})` }]
        plate.read.died = [{ who: artist, died, in: otherFile, words: `Date of birth/death 21 January 1820 20 April ${died}` }]
        plate.evidence = { last: artist, died, names: 'review', read: 'the Author field of the page of another file' }
        plate.pageSays = { ...plate.pageSays, artist: 'A Made-Up Society' }
        delete plate.pageSays.people
    }
    const onAFile = (change = () => {}) => runImport(changed(id, plate => { shape(plate); plate.notes = [structuredClone(note)]; change(plate.notes[0], plate) }), { mode: [] })
    // In its form it passes, and the credit has the other page's source.
    const taken = await onAFile()
    assert.equal(taken.code, 0, taken.stderr)
    assert.deepEqual(taken.written.credits[id].notes, [{ kind: KIND, source: 'A Made-Up Journal, vol. 1' }])
    assert.deepEqual(noteCredit(note, everything[id]), taken.written.credits[id].notes[0])
    // The file's own page may have no author field at all.
    assert.equal((await onAFile(given => { given.quotes.shift() })).code, 0)
    const refused = async list => {
        const runs = await Promise.all(list.map(([, change]) => onAFile(change)))
        list.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
        })
    }
    // And the rule can fail.
    await refused([
        // The other page's Author words name the credit's maker, with the year of death the ground counts.
        ['Author words of the other page without the credit\'s maker', given => { given.quotes[1].words = `Ann Example (1820–${died})` },
            say(`no words quoted from the field "Author" of the other file's page name ${artist}: the credit names whom that page names as its author`)],
        ['the credit\'s maker in another field of the other page', given => { given.quotes[1].field = 'Description' }, say('no words quoted from the field "Author" of the other file\'s page name')],
        ['Author words of the other page without the year of death', given => { given.quotes[1].words = artist; given.quotes.splice(2, 1) },
            say(`no words quoted from the field "Author" of the other file's page hold ${died}, the year of death the ground counts \\("evidence\\.died"\\): the credit says that this year is from that page`)],
        ['no words for the other page\'s source', given => { given.quotes.pop() }, say('the note also quotes what the page of the other file gives as its source \\(the field "Source"\\)')],
        // The file's own page names no artist: where it names the credit's maker, the credit names whom its own page names.
        ['a file whose own page names the credit\'s maker in the note\'s quote', given => { given.quotes[0].words = artist },
            say(`the file's own page names ${artist}: the credit names whom its own page names, and the note is left out`)],
        ['a file whose own page names the credit\'s maker by the record', (given, plate) => { plate.pageSays.artist = artist }, say(`the file's own page names ${artist}`)],
        // ONE other file's page, which is not the plate's own.
        ['the plate\'s own page as the other file\'s', (given, plate) => { for (const quote of given.quotes.slice(1)) quote.in = plate.scan.page }, say('the words quoted from another page \\("in"\\) are of the page of ONE other file of Wikimedia Commons')],
        ['the pages of two other files', given => { given.quotes[3].in = `${otherFile}.png` }, say('the words quoted from another page \\("in"\\) are of the page of ONE other file of Wikimedia Commons')],
        ['a person\'s page as the other page', given => { for (const quote of given.quotes.slice(1)) quote.in = 'https://commons.wikimedia.org/wiki/Creator:Ann_Example' }, say('the words quoted from another page \\("in"\\) are of the page of ONE other file of Wikimedia Commons')],
        ['words of the other page without their field', given => { delete given.quotes[3].field }, say('each of the words quoted from the page of the other file has its field \\("field"\\)')],
        ['nothing quoted', given => delete given.quotes, say('"quotes", the words of a fetched page the note rests on')],
        // The line was read by neither: a line that was read in part, or whole, has another note or none.
        ['a reading that read a piece of the line', given => { given.readings[1] = '[?][?] del.' },
            say('the reading \'\\[\\?\\]\\[\\?\\] del\\.\' holds letters outside its square brackets, so a piece of the line was read: the note is for a line that neither reader could read')],
        ['a reading with a name', given => { given.readings[0] = 'J. Wolf' }, say('the reading \'J\\. Wolf\' holds letters outside its square brackets')],
        ['one reading', given => { given.readings.pop() }, say('"readings", what each of two readers made of the line where such a print names who drew it, what could not be read in square brackets: two readings')],
        ['a record that quotes a maker\'s line read on the plate', (given, plate) => { plate.read.artist.push({ on: 'plate', words: `${artist} del.` }) },
            say('the record quotes a line of the print that says who made it \\("read\\.artist", "on": "plate"\\), so the line was read: the credit names that one, and the note is left out')],
        // The base's kinds say that the credit names the one its own page gives: this note says otherwise.
        ['the kind beside the note for a maker\'s line that was not read for certain', (given, plate) => { plate.notes.push({ kind: 'maker-unsure', readings: [['del.'], ['del.']], role: 'author', quotes: [{ in: otherFile, field: 'Author', words: `${artist} (1820–${died})` }] }) },
            say('the record also has the note "maker-unsure", which says that the credit names the one its own page gives: this note says that the page of another file names the maker, and the two do not stand together')],
        ['the kind beside the note for a maker\'s line of which nothing was read', (given, plate) => { plate.notes.push({ kind: 'maker-line-unread', where: 'under the picture', readings: ['a faint line', 'a faint line'], role: 'author', quotes: [{ in: otherFile, field: 'Author', words: artist }] }) },
            say('the record also has the note "maker-line-unread"')],
        // The sentence says where the year of death is from: the kind is for a ground that rests on the makers.
        ['a record on a ground that rests on the year', (given, plate) => { plate.ground = 'before-1870' }, say('the credit says that the maker and the year of that maker\'s death are from the page of another file, so the note is for a record whose ground rests on its makers \\(artist, died-by-1955\\)')],
        ['a name typed into the note', given => { given.maker = artist }, say('the kind, "readings" and "quotes", and nothing else')],
        ['the kind twice in a record', (given, plate) => { plate.notes.push(structuredClone(note)) }, /"notes": one note of a kind/],
    ])
    // The record of a book names its makers, or its plate letters them: the kind is for a file of Wikimedia Commons.
    await onTheMadeUpPlate(async ({ tried }) => {
        const onALeaf = await tried(plate => { plate.notes = [structuredClone(note)] })
        assert.notEqual(onALeaf.code, 0)
        assert.match(onALeaf.stderr, say('the note is for a file of Wikimedia Commons whose own page names no artist; the record of a book names its makers, or its plate letters them'))
    })
})

// A title that was read only in pieces, on a file whose own page names no bird (answered on 14 December 2026). The file
// is the scan of a whole volume, and its page at Wikimedia Commons names no bird. The title under the picture spells the
// card's scientific name, and two readings doubt some of its letters; a credit gives no letter that was read with a
// doubt. So the note has the title as each of the two readings gives it, each doubted letter in square brackets; the
// pieces that both give letter for letter, in their order; and words of the page of ONE other file of Wikimedia
// Commons, each with its field, that give the card's scientific name, with that page's words for its source. The import
// holds the pieces to both readings (no piece holds a doubted letter), to the card's scientific name (in order, more
// than half of its letters) and to what the record quotes as read on the plate, and the credit is given the pieces as
// one text and the source. The credit does not say that the two files show one plate. That the quoted words stand on
// the fetched page, and that the page is a row of the fetch table, is held by check-fetched.py and by the tests of the
// files found by the bird's name and of the fetch table. Shown on a file of the pack, changed, and on the made-up leaf.
test('a note gives a title that was read only in pieces, and the page of one other file gives the name in full', needsPython, async () => {
    const KIND = 'name-tie-pieces'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const within = message => new RegExp(`"notes" \\(${KIND}\\): .*${message}`)
    const id = foundByName.find(key => key in plates && !everything[key].notes && !everything[key].printedName && !everything[key].nameOfAnother && everything[key].scientific.split(' ').length === 2)
    assert.ok(id, 'no file of the pack to try the kind on')
    const scientific = everything[id].scientific, [genus, species] = scientific.toUpperCase().split(' ')
    const otherFile = 'https://commons.wikimedia.org/wiki/File:A_made-up_file_of_another_print.jpg'
    // Two readings that doubt the third letter of the first word; one of them doubts the last letter but one as well.
    const readings = [`${genus.slice(0, 2)}[${genus[2]}]${genus.slice(3)} ${species}.`, `${genus.slice(0, 2)}[${genus[2]}]${genus.slice(3)} ${species.slice(0, -2)}[${species.at(-2)}]${species.at(-1)}`]
    const pieces = [genus.slice(0, 2), `${genus.slice(3)} ${species.slice(0, -2)}`, species.at(-1)]
    const note = { kind: KIND, readings, pieces, quotes: [{ in: otherFile, field: 'Description', words: `« ${scientific} » = ${scientific} ( ${everything[id].bird} )` },
        { in: otherFile, field: 'Source', words: 'A Made-Up Journal, vol. 1' }] }
    // The record as such a file's: its own page names no bird, and it quotes the title in its pieces as read on the plate.
    const shape = plate => { plate.read.name = [{ on: 'plate', words: pieces.join(' / ') }] }
    const onAFile = (change = () => {}) => runImport(changed(id, plate => { shape(plate); plate.notes = [structuredClone(note)]; change(plate.notes[0], plate) }), { mode: [] })
    // In its form it passes, and the credit has the pieces as one text and the source: no letter that was doubted.
    const taken = await onAFile()
    assert.equal(taken.code, 0, taken.stderr)
    assert.deepEqual(taken.written.credits[id].notes, [{ kind: KIND, pieces: pieces.join(' … '), source: 'A Made-Up Journal, vol. 1' }])
    assert.deepEqual(noteCredit(note, everything[id]), taken.written.credits[id].notes[0])
    assert.ok(!taken.written.credits[id].notes[0].pieces.includes(genus[2] + genus.slice(3)), 'the credit spells no doubted letter')
    const refused = async list => {
        const runs = await Promise.all(list.map(([, change]) => onAFile(change)))
        list.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
        })
    }
    const title = (words, parts) => (given, plate) => { given.readings = [words, words]; given.pieces = parts; plate.read.name = [{ on: 'plate', words: parts.join(' / ') }] }
    // And the rule can fail.
    await refused([
        // The pieces stand in the card's scientific name, one after the other, and hold more than half of its letters.
        ['a piece that is not in the card\'s name', title('AR[D]EA MINOR', ['AR', 'EA MINOR']),
            say(`the pieces \\(AR, EA MINOR\\) do not stand in ${scientific}, the card's scientific name, one after the other: a piece that is not in the name, or pieces out of their order, tie no title to the card`)],
        ['pieces out of their order', title(`${species} ${genus.slice(0, 2)}[${genus[2]}]${genus.slice(3)}`, [species, genus.slice(0, 2), genus.slice(3)]),
            say(`the pieces \\(.*\\) do not stand in ${scientific}, the card's scientific name, one after the other`)],
        ['pieces that hold less than half of the name', (given, plate) => { given.pieces = [genus.slice(0, 2), species.at(-1)]; plate.read.name = [{ on: 'plate', words: given.pieces.join(' / ') }] },
            say(`the pieces hold 3 of the ${scientific.replace(' ', '').length} letters of ${scientific}: the pieces together hold more than half of the name's letters, or the title is not shown to be the name`)],
        // No piece holds a letter that a reading doubts, and each stands in both readings letter for letter.
        ['a piece with a letter that one reading doubts', (given, plate) => { given.pieces = [genus.slice(0, 2), `${genus.slice(3)} ${species}`]; plate.read.name = [{ on: 'plate', words: given.pieces.join(' / ') }] },
            say('the pieces \\(.*\\) do not stand in the reading .* letter for letter, one after the other and outside its square brackets: a piece holds no letter that a reading doubts')],
        ['a piece with a letter that both readings doubt', (given, plate) => { given.pieces = [genus.slice(0, 3), ...pieces.slice(1)]; plate.read.name = [{ on: 'plate', words: given.pieces.join(' / ') }] },
            within('a piece holds no letter that a reading doubts')],
        ['the title in full as one piece', (given, plate) => { given.pieces = [scientific.toUpperCase()]; plate.read.name = [{ on: 'plate', words: scientific.toUpperCase() }] }, within('a piece holds no letter that a reading doubts')],
        ['one reading', given => { given.readings.pop() }, say('"readings", the title as each of two readers read it, each doubted letter in square brackets: two readings')],
        ['pieces with a figure', given => { given.pieces[0] = 'B0' }, say('"pieces", the pieces of the title that both readings give letter for letter, in their order: a list of pieces, each of letters alone')],
        ['pieces that the record does not quote as read on the plate', (given, plate) => { plate.read.name = [{ on: 'plate', words: scientific.toUpperCase() }] },
            say('"read\\.name" quotes no lettering of the plate \\("on": "plate"\\) that is the pieces with " / " between them')],
        // The file's own page names no bird: a page that names its bird ties the plate itself, or by another note.
        ['a record whose own page names a bird', (given, plate) => { plate.read.name.push({ field: 'Description', words: 'A plate of Ardea minor' }) },
            say('"read\\.name" quotes words of the file\'s own page \\(\'A plate of Ardea minor\'\\): the note is for a file whose page names no bird')],
        ['a record whose own page gives the card\'s scientific name', (given, plate) => { plate.read.name.push({ field: 'Description', words: scientific }) }, within('the note is for a file whose page names no bird')],
        // The words of ONE other file's page give the card's scientific name, with that page's words for its source.
        ['words of the other page without the card\'s scientific name', given => { given.quotes[0].words = '« Ardea minor » = Ardea minor' },
            say(`no words quoted from the page of the other file hold ${scientific}, the card's scientific name: the credit says that the name in full is from that page`)],
        ['the card\'s scientific name in the other page\'s source alone', given => { given.quotes[0].words = 'A print'; given.quotes[1].words = `A journal, ${scientific}` }, say('no words quoted from the page of the other file hold')],
        ['no words for the other page\'s source', given => { given.quotes.pop() }, say('the note also quotes what the page of the other file gives as its source \\(the field "Source"\\)')],
        ['words of the plate\'s own page', given => { given.quotes.push({ field: 'Title', words: 'A journal' }) }, say('the words quoted are of the page of ONE other file of Wikimedia Commons \\("in"\\), and not of the plate\'s own page or of any other page')],
        ['the plate\'s own page as the other file\'s', (given, plate) => { for (const quote of given.quotes) quote.in = plate.scan.page }, say('the words quoted are of the page of ONE other file of Wikimedia Commons')],
        ['the pages of two other files', given => { given.quotes[1].in = `${otherFile}.png` }, say('the words quoted are of the page of ONE other file of Wikimedia Commons')],
        ['words of the other page without their field', given => { delete given.quotes[0].field }, say('each of the words quoted from the page of the other file has its field \\("field"\\)')],
        ['nothing quoted', given => delete given.quotes, say('"quotes", the words of a fetched page the note rests on')],
        // One note on how a name is tied, and nothing typed.
        ['the kind beside the name the plate prints', (given, plate) => { plate.printedName = 'Ardea minor' }, say('the credit says one thing of the plate\'s name')],
        ['the kind beside a tie through the plate\'s own page', (given, plate) => { plate.notes.push({ kind: 'name-tie-category', name: 'Ardea minor', readings: ['Ardea minor', 'Ardea minor'], quotes: [{ field: 'category', words: scientific }] }) },
            say('the record also has the note "name-tie-category": one note on how the plate\'s name is tied; the kind says what the tie rests on')],
        ['the title in full in a field of its own', given => { given.name = scientific }, say('the kind, "readings", "pieces" and "quotes", and nothing else: a letter that was read with a doubt is given nowhere but in a reading, in its square brackets')],
        ['the kind twice in a record', (given, plate) => { plate.notes.push(structuredClone(note)) }, /"notes": one note of a kind/],
    ])
    // A plate from a book is tied by its book, or by a list of names: the kind is for a file of Wikimedia Commons.
    await onTheMadeUpPlate(async ({ tried }) => {
        const onALeaf = await tried(plate => {
            plate.read.name = [{ on: 'plate', words: 'BOT / URUS LENTIG / NOSUS' }]
            plate.notes = [{ kind: KIND, readings: ['BOT[A]URUS LENTIG[I]NOSUS.', 'BOT[A]URUS LENTIG[I]NOSUS'], pieces: ['BOT', 'URUS LENTIG', 'NOSUS'],
                quotes: [{ in: otherFile, field: 'Description', words: 'Botaurus lentiginosus' }, { in: otherFile, field: 'Source', words: 'A Made-Up Journal, vol. 1' }] }]
        })
        assert.notEqual(onALeaf.code, 0)
        assert.match(onALeaf.stderr, say('the note is for a file of Wikimedia Commons whose own page names no bird; a plate from a book is tied by its book'))
    })
})

// A name that one other page ties (answered on 14 December 2026), for a file of Wikimedia Commons whose own page does
// not give the card's scientific name. "name-tie-page-name": the print letters no name of a bird (the record quotes
// none as read on the plate, or a number alone); "name" is the name the file's own page gives the bird, in words quoted
// from that page; and the words quoted from one other source hold that name and the card's scientific name: the page
// Wikispecies has for the card's scientific name, or pages of categories of Wikimedia Commons, the first a category the
// file's own page is filed under and each further one a category that a page before it is filed under. The credit is
// given the name and what ties it. "name-tie-other-file": "name" is written by hand on the print's mount, read alike by
// two readers and quoted by the record as read on the plate; words of the page of one other file of Wikimedia Commons
// hold that name and the card's scientific name; and "gives" are the names the file's own page gives, each in words
// quoted from that page. The credit is given the name and those names. Both are refused beside another note on a
// name's tie, and where the quoted words do not hold the names. That the quoted words stand on the fetched pages, and
// that the pages are rows of the fetch table, is held by check-fetched.py and by the tests of the files found by the
// bird's name and of the fetch table. Shown on a file of the pack, changed, and on the made-up leaf of a book.
test('a note says that one other page ties the name the plate\'s page gives, or a name written by hand on its mount, and every step is quoted', needsPython, async () => {
    const id = foundByName.find(key => key in plates && !everything[key].notes && !everything[key].printedName && !everything[key].nameOfAnother)
    assert.ok(id, 'no file of the pack to try the two kinds on')
    const scientific = everything[id].scientific
    const speciesPage = `https://species.wikimedia.org/wiki/${scientific.replaceAll(' ', '_')}`
    const first = 'https://commons.wikimedia.org/wiki/Category:Ardea_minor_(illustrations)', second = `https://commons.wikimedia.org/wiki/Category:${scientific.replaceAll(' ', '_')}`
    const otherFile = 'https://commons.wikimedia.org/wiki/File:A_made-up_file_of_another_print.jpg'
    const listed = { kind: 'name-tie-page-name', name: 'Ardea minor', quotes: [{ field: 'Description', words: 'A plate of Ardea minor, from a made-up book' },
        { in: speciesPage, words: 'Ardea minor Wilson, 1814' }, { in: speciesPage, words: scientific }] }
    const filed = { kind: 'name-tie-page-name', name: 'Ardea minor', quotes: [{ field: 'category', words: 'Ardea minor (illustrations)' }, { in: first, field: 'category', words: scientific },
        { in: second, words: `Species: ${scientific}` }, { in: second, words: 'Synonyms: Ardea minor Wilson, 1814' }] }
    const other = { kind: 'name-tie-other-file', name: 'Ardea minor', readings: ['Ardea minor Wils.', 'Ardea minor Wils.'], gives: ['Ardea stellaris', 'Botaurus stellaris'],
        quotes: [{ in: otherFile, words: `« Ardea minor » = ${scientific}` }, { field: 'Old Latin name', words: 'Ardea stellaris' }, { field: 'category', words: 'Botaurus stellaris' }] }
    // The record as such a file's: no name read on the plate, for the first kind; the print's caption and the name
    // written by hand, each quoted as read on the plate, for the second.
    const bare = plate => { plate.read.name = [{ field: 'Description', words: 'A plate of Ardea minor, from a made-up book' }, { field: 'category', words: 'Ardea minor (illustrations)' }] }
    const byHand = plate => {
        plate.read.name = [{ on: 'plate', words: 'THE BITTERN' }, { on: 'plate', words: 'Ardea minor Wils.' }, { field: 'Old Latin name', words: 'Ardea stellaris' }, { field: 'category', words: 'Botaurus stellaris' }]
    }
    const onAFile = (shape, note, change = () => {}) => runImport(changed(id, plate => { shape(plate); plate.notes = [structuredClone(note)]; change(plate.notes[0], plate) }), { mode: [] })
    const [ofWikispecies, ofCategories, ofAnotherFile, numbered] = await Promise.all([onAFile(bare, listed), onAFile(bare, filed), onAFile(byHand, other),
        // A number alone on the sheet is no name of a bird.
        onAFile(plate => { bare(plate); plate.read.name.push({ on: 'plate', words: 'No. 85' }) }, listed)])
    assert.equal(ofWikispecies.code, 0, ofWikispecies.stderr)
    assert.deepEqual(ofWikispecies.written.credits[id].notes, [{ kind: 'name-tie-page-name', name: 'Ardea minor', by: 'wikispecies' }])
    assert.equal(ofCategories.code, 0, ofCategories.stderr)
    assert.deepEqual(ofCategories.written.credits[id].notes, [{ kind: 'name-tie-page-name', name: 'Ardea minor', by: 'categories' }])
    assert.equal(ofAnotherFile.code, 0, ofAnotherFile.stderr)
    assert.deepEqual(ofAnotherFile.written.credits[id].notes, [{ kind: 'name-tie-other-file', name: 'Ardea minor', gives: ['Ardea stellaris', 'Botaurus stellaris'] }])
    assert.equal(numbered.code, 0, numbered.stderr)
    // The test's own reading of a credit from a record says the same of each.
    assert.deepEqual([listed, filed, other].map(note => noteCredit(note, everything[id])), [ofWikispecies, ofCategories, ofAnotherFile].map(run => run.written.credits[id].notes[0]))
    const pageTie = { kind: 'name-tie-page', name: 'Ardea minor', readings: ['Ardea minor', 'Ardea minor.'], quotes: [{ field: 'Description', words: scientific }] }
    const refusals = [
        // And the rule can fail.
        ['the page\'s name, with words of Wikispecies that do not hold it', bare, listed, note => { note.quotes[1].words = 'Ardea stellaris Linnaeus, 1758' },
            /"notes" \(name-tie-page-name\): the words quoted from the page of Wikispecies for .+ do not hold 'Ardea minor', the name the file's own page gives the bird: they tie no other name/],
        ['the page\'s name, with words of Wikispecies that do not hold the card\'s scientific name', bare, listed, note => { note.quotes.pop() },
            /"notes" \(name-tie-page-name\): the words quoted from the page of Wikispecies for .+ do not hold .+, the card's scientific name: a tie to another name is no tie to the card's bird/],
        // The other source holds the two names letter for letter: the beginning of a longer word is another name.
        ['the page\'s name, which the words of Wikispecies have only as the beginning of a longer word', bare, listed, note => { note.quotes[1].words = 'Ardea minoris Wilson, 1814' },
            /"notes" \(name-tie-page-name\): the words quoted from the page of Wikispecies for .+ hold 'Ardea minor', the name the file's own page gives the bird, only as a part of a longer word: a name that is the beginning of another word is not that name/],
        ['the page\'s name, with words of Wikispecies that have the card\'s scientific name only as the beginning of a longer word', bare, listed, note => { note.quotes[2].words = `${scientific}anus` },
            /"notes" \(name-tie-page-name\): the words quoted from the page of Wikispecies for .+ do not hold .+, the card's scientific name: a tie to another name is no tie to the card's bird/],
        ['the page\'s name, which the pages of categories have only as the beginning of a longer word', bare, filed, note => { note.quotes[3].words = 'Synonyms: Ardea minoris Wilson, 1814' },
            /"notes" \(name-tie-page-name\): the words quoted from the pages of categories of Wikimedia Commons hold 'Ardea minor', the name the file's own page gives the bird, only as a part of a longer word: a name that is the beginning of another word is not that name/],
        ['the page\'s name, with the page Wikispecies has for another species', bare, listed, note => { for (const quote of note.quotes.slice(1)) quote.in = 'https://species.wikimedia.org/wiki/Passer_domesticus' },
            /"notes" \(name-tie-page-name\): the words quoted from other pages are of ONE source: the page Wikispecies has for the card's scientific name \("in": .+\), or pages of categories of Wikimedia Commons \("in": .+\), and of no other page and not of both/],
        ['the page\'s name, with Wikispecies and a category\'s page', bare, listed, note => { note.quotes.push({ in: first, field: 'category', words: scientific }) },
            /"notes" \(name-tie-page-name\): the words quoted from other pages are of ONE source/],
        ['the page\'s name, with the page of a category that the file\'s own page is not filed under', bare, filed, note => { note.quotes[0] = { field: 'Description', words: 'A plate of Ardea minor' }; note.quotes.unshift({ field: 'category', words: 'Birds in art' }) },
            /"notes" \(name-tie-page-name\): https:\/\/commons\.wikimedia\.org\/wiki\/Category:Ardea_minor_\(illustrations\) is the page of no category that the file's own page, or a page of a category quoted before it, is filed under/],
        ['the page\'s name, with a further category\'s page that no page before it is filed under', bare, filed, note => { note.quotes[1].words = 'Herons in art' },
            /"notes" \(name-tie-page-name\): https:\/\/commons\.wikimedia\.org\/wiki\/Category:\S+ is the page of no category that the file's own page, or a page of a category quoted before it, is filed under: the pages of categories begin with a category the file's own page is filed under/],
        ['the page\'s name, on a record that quotes a name read on the plate', plate => { bare(plate); plate.read.name.push({ on: 'plate', words: 'ARDEA MINOR.' }) }, listed, () => {},
            /"notes" \(name-tie-page-name\): the record quotes a name as read on the plate \("read\.name", "on": "plate": 'ARDEA MINOR\.'\), so the plate letters one: the note is for a plate that letters no name of a bird, or a number alone/],
        ['the page\'s name, where the page\'s own words give the card\'s scientific name', bare, listed, note => { note.quotes[0].words = `Ardea minor = ${scientific}` },
            /"notes" \(name-tie-page-name\): words quoted from the file's own page give the card's scientific name, .+: the page ties the plate itself, and the note is left out/],
        ['the page\'s name, with no words of the file\'s own page that hold it', bare, listed, note => { note.quotes[0].words = 'A plate from a made-up book' },
            /"notes" \(name-tie-page-name\): no words quoted from the file's own page \("field"\) hold 'Ardea minor', the name the note says that page gives the bird/],
        ['the page\'s name, with no other page', bare, listed, note => { note.quotes.length = 1 },
            /"notes" \(name-tie-page-name\): no words quoted from another page \("in"\): one other source says that the page's name is the card's bird/],
        ['the card\'s scientific name as the page\'s name', bare, listed, note => { note.name = scientific },
            /"notes" \(name-tie-page-name\): .+ is the card's scientific name, and the note is for another name that one other page ties to it: leave the note out/],
        ['the page\'s name, beside a note that says that the file\'s own page gives the card\'s name', bare, listed, (note, plate) => { plate.notes.push(structuredClone(pageTie)) },
            /"notes" \(name-tie-page-name\): one note on how the plate's name is tied: the kind says what the tie rests on/],
        ['the page\'s name, beside the name the plate prints', bare, listed, (note, plate) => { plate.printedName = 'Ardea minor' },
            /"notes" \(name-tie-page-name\): the credit says one thing of the plate's name: this note, which says what ties the name, or "printedName", and not both/],
        ['a sentence typed into the note of the page\'s name', bare, listed, note => { note.sentence = 'It is the same bird.' },
            /"notes" \(name-tie-page-name\): the kind, "name" and "quotes", and nothing else/],
        ['a name by hand, with words of the other file\'s page that lack the card\'s scientific name', byHand, other, note => { note.quotes[0].words = '« Ardea minor » = Botaurus stellaris' },
            /"notes" \(name-tie-other-file\): no words quoted from the page of the other file hold both 'Ardea minor' and .+, the card's scientific name: the note says that that page sets the hand-written name equal to the card's/],
        ['a name by hand, read in two ways', byHand, other, note => { note.readings[1] = 'Ardea minor Wilson' },
            /"notes" \(name-tie-other-file\): the two readings of the hand-written name differ \('Ardea minor Wils\.' and 'Ardea minor Wilson'\): the note is for a name that two readers read alike/],
        ['a name by hand that the record does not quote as read on the plate', bare, other, () => {},
            /"notes" \(name-tie-other-file\): "read\.name" quotes no lettering of the plate \("on": "plate"\) that holds 'Ardea minor': the name the credit gives is a name the record quotes as read on the plate/],
        ['a name by hand, with the plate\'s own page as the other file\'s', byHand, other, (note, plate) => { note.quotes[0].in = plate.scan.page },
            /"notes" \(name-tie-other-file\): the words quoted from another page \("in"\) are of the page of ONE other file of Wikimedia Commons, and not of the plate's own page or of any other page/],
        ['a name by hand, with the page of a category as the other file\'s', byHand, other, note => { note.quotes[0].in = first },
            /"notes" \(name-tie-other-file\): the words quoted from another page \("in"\) are of the page of ONE other file of Wikimedia Commons/],
        ['a name by hand, with a name that no quoted words of the file\'s own page hold', byHand, other, note => { note.gives.push('Ardea alba') },
            /"notes" \(name-tie-other-file\): no words quoted from the file's own page hold 'Ardea alba', a name the note says that page gives the plate/],
        ['a name by hand, without the names the file\'s own page gives', byHand, other, note => { delete note.gives },
            /"notes" \(name-tie-other-file\): "gives", the names the file's own page gives the plate, each as the page has it/],
        ['a name by hand, where the file\'s own page gives the card\'s scientific name', byHand, other, note => { note.quotes.push({ field: 'Description', words: scientific }) },
            /"notes" \(name-tie-other-file\): words quoted from the file's own page give the card's scientific name, .+: the page ties the plate itself, and the note is left out/],
        ['a name by hand, beside a note that says that the file\'s own page gives the card\'s name', byHand, other, (note, plate) => { plate.notes.push(structuredClone(pageTie)) },
            /"notes" \(name-tie-other-file\): one note on how the plate's name is tied: the kind says what the tie rests on/],
        ['a sentence typed into the note of a name by hand', byHand, other, note => { note.sentence = 'The two files show one print.' },
            /"notes" \(name-tie-other-file\): the kind, "name", "readings", "gives" and "quotes", and nothing else/],
    ]
    const runs = await Promise.all(refusals.map(([, shape, note, change]) => onAFile(shape, note, change)))
    refusals.forEach(([what, , , , message], at) => {
        assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
        assert.match(runs[at].stderr, message, what)
    })
    // And a plate from a book is tied by its book or by a list of names: the kinds are for a file of Wikimedia Commons.
    await onTheMadeUpPlate(async ({ refused }) => {
        await refused([
            ['the page\'s name on a leaf of a book', plate => { delete plate.read.name; plate.notes = [{ kind: 'name-tie-page-name', name: 'Ardea minor',
                quotes: [{ field: 'title', words: 'Ardea minor' }, { in: MADE_UP_SPECIES_PAGE, words: 'Ardea minor Wilson, 1814' }, { in: MADE_UP_SPECIES_PAGE, words: 'Botaurus lentiginosus' }] }] },
                /"notes" \(name-tie-page-name\): the note is for a file of Wikimedia Commons, whose own page names its bird; a plate from a book is tied by its book \("name-tie-book", "name-tie-unlettered"\) or by a list of names \("name-tie-list"\)/],
        ])
    })
})

// A name that a second book ties (answered on 14 December 2026), for a plate from a book. The print letters a name
// that is no name of the card's bird today. One other book has a heading with the lettered name, lists the plate's
// own work under that name, and gives under the same heading a name whose species word is the card's: the note quotes
// the three from a text of that book's scan, which is a row of a book in the fetch table (the test of the table holds
// that). The card's scientific name as it is written today stands in neither book: where the quoted words have it,
// the tie is plain, and another kind says it. That the listed plate is this plate, and that the older name is the
// card's bird, stay judgements of the words quoted. Shown on the made-up leaf of a book.
test('a note says how a second book ties the name a print letters, where the card\'s name stands in neither book', needsPython, async () => {
    const KIND = 'name-tie-other-book'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const [heading, olderName, listing] = [0, 1, 2]
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has the lettered name and the name with the card's species word.
        const tied = await tried(withNote(KIND))
        assert.equal(tied.code, 0, tied.stderr)
        assert.deepEqual(tied.written.credits[MADE_UP_ID].notes, [{ kind: KIND, name: 'Ardea minor', older: 'Ardea lentiginosus' }])
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), tied.written.credits[MADE_UP_ID].notes[0])
        // The second book may cite the work without its article and in other capitals, and its text may lie under a machine of the Archive.
        const machine = 'https://ia800605.us.archive.org/20/items/asecondmadeupbookofbirds/asecondmadeupbookofbirds_djvu.txt'
        assert.equal((await tried(withNote(KIND, note => { note.quotes.forEach(quote => { quote.in = machine }); note.quotes[listing].words = 'Ardea minor, Wils., made-up history of shore birds, pl. 12.' }))).code, 0)
        await refused([
            // The line that lists the plate's own work holds the lettered name and the work's title.
            ['a listing line without the lettered name', withNote(KIND, note => { note.quotes[listing].words = 'Wils., Made-Up History of Shore Birds, vol. ii. pl. 12.' }),
                say('the line that lists the plate\'s work \\(\'Wils\\., Made-Up History of Shore Birds, vol\\. ii\\. pl\\. 12\\.\'\\) does not hold the lettered name \\(\'Ardea minor\'\\): the second book lists the plate under the name the print letters, or the tie is no tie')],
            ['a listing line without the title of the record\'s work', withNote(KIND, note => { note.quotes[listing].words = 'Ardea minor, Wils., Amer. Orn., vol. viii. pl. 65.' }),
                say('no words quoted hold the title of the record\'s work \\(A Made-Up History of Shore Birds\\): the note quotes the line of the second book that lists the plate\'s own work under the lettered name')],
            // A line that cites another work whose title ends with the title of the record's work lists that other work.
            ['a listing line that names another work whose title ends with the work\'s', withNote(KIND, note => { note.quotes[listing].words = 'Ardea minor, Wils., Synopsis of the Made-Up History of Shore Birds, pl. 12.' }),
                say('the words quoted hold the title of the record\'s work \\(A Made-Up History of Shore Birds\\) only as the end of a longer title \\(\'Ardea minor, Wils\\., Synopsis of the Made-Up History of Shore Birds, pl\\. 12\\.\'\\): the line lists another work, and the note quotes the line of the second book that lists the plate\'s own work under the lettered name')],
            ['the same, where the longer title has no article before the work\'s', withNote(KIND, note => { note.quotes[listing].words = 'Ardea minor, Wils., Introduction to Made-Up History of Shore Birds, 8vo, p. 60.' }),
                say('the words quoted hold the title of the record\'s work \\(A Made-Up History of Shore Birds\\) only as the end of a longer title')],
            ['no heading with the lettered name', withNote(KIND, note => { note.quotes[heading].words = 'THE BITTERN.' }),
                say('no words quoted are the heading with the lettered name \\(\'Ardea minor\'\\), apart from the line that lists the plate\'s work')],
            // A name under the same heading has the card's species word.
            ['no quoted name with the card\'s species word', withNote(KIND, note => { note.older = 'Ardea stellaris'; note.quotes[olderName].words = 'Ardea stellaris, var., Forst. Phil. Trans.' }),
                say('"older" is \'Ardea stellaris\': a name of two words whose second word is lentiginosus, the species word of the card\'s scientific name \\(Botaurus lentiginosus\\); no quoted name has the card\'s species word otherwise, and a name with another species word ties nothing')],
            ['a name with the card\'s species word that no quoted words hold', withNote(KIND, note => { note.quotes[olderName].words = 'Ardea stellaris, var., Forst. Phil. Trans.' }),
                say('no words quoted hold \'Ardea lentiginosus\' as a whole name: the note quotes the words of the second book that give the name whose species word is the card\'s')],
            ['a name of three words as the name with the card\'s species word', withNote(KIND, note => { note.older = 'Ardea minor lentiginosus' }), say('"older" is \'Ardea minor lentiginosus\': a name of two words whose second word is lentiginosus')],
            ['no such name', withNote(KIND, note => delete note.older), say('"older", a name that the second book gives under the same heading, whose species word is the card\'s, which the credit gives')],
            // The words are of ONE other book: not of the plate's own, not of two, and of no page of another kind.
            ['a quote from the plate\'s own book', withNote(KIND, note => { note.quotes.forEach(quote => { quote.in = MADE_UP_BOOK_TEXT }) }),
                say('the words quoted are of a text of the plate\'s own book \\([\\w.-]+\\): the note is for a tie through a second book; what the plate\'s own book says of its name is quoted by "name-tie-book"')],
            ['one quote from the plate\'s own book beside the second book\'s', withNote(KIND, note => { note.quotes[heading].in = MADE_UP_BOOK_TEXT }), say('the words quoted are of a text of the plate\'s own book')],
            ['quotes from two other books', withNote(KIND, note => { note.quotes[heading].in = 'https://archive.org/stream/athirdmadeupbook/athirdmadeupbook_djvu.txt' }),
                say('the words quoted are of 2 texts: the note is for a tie through ONE other book, and every quote has the address of the same text')],
            ['a quote from a page of Wikispecies', withNote(KIND, note => { note.quotes[olderName].in = 'https://species.wikimedia.org/wiki/Botaurus_lentiginosus' }),
                say('the words quoted are words of a text of a book\'s scan at the Internet Archive, each with the address of that text \\("in"\\) and with no field')],
            ['a quote from the page of another file', withNote(KIND, note => { note.quotes[olderName] = { in: MADE_UP_OTHER_FILE, field: 'Old Latin name', words: 'Ardea lentiginosus' } }),
                say('the words quoted are words of a text of a book\'s scan at the Internet Archive')],
            ['nothing quoted', withNote(KIND, note => delete note.quotes), say('"quotes", the words of a fetched page the note rests on')],
            // The card's scientific name stands in neither book: with it in the quoted words the tie is plain.
            ['quoted words that hold the card\'s scientific name', withNote(KIND, note => { note.quotes[olderName].words = 'Ardea lentiginosus, Mont.; Botaurus lentiginosus, Steph.' }),
                say('the words quoted hold Botaurus lentiginosus, the card\'s scientific name: the tie is then plain, and the note is for a name that stands in the second book beside older names alone')],
            // The name is the one the print letters, as two readings give it alike and as the record quotes it; it is no name of the card.
            ['two readings that differ', withNote(KIND, note => { note.readings[1] = 'ARDEA MINOR' }),
                say('the two readings of the lettered name differ \\(\'ARDEA MINOR\\.\' and \'ARDEA MINOR\'\\): the note is for a name that two readers read alike')],
            ['one reading', withNote(KIND, note => { note.readings.pop() }), say('"readings", the print\'s lettering of the name as each of two readers read it: two readings')],
            ['a name that the record does not quote as read on the plate', withNote(KIND, (note, plate) => { plate.read.name = [{ on: 'plate', words: 'THE BITTERN.' }] }),
                say('"read.name" quotes no lettering of the plate \\("on": "plate"\\) that holds \'Ardea minor\'')],
            ['a print that letters the card\'s own name', withNote(KIND, (note, plate) => { note.name = 'Botaurus lentiginosus'; note.readings = ['Botaurus lentiginosus', 'Botaurus lentiginosus']; plate.read.name = [{ on: 'plate', words: 'Botaurus lentiginosus' }] }),
                say('the print\'s lettering holds \'Botaurus lentiginosus\', a name of the card itself')],
            // One note on how the plate's name is tied, and nothing typed into it.
            ['the kind beside the kind for a tie through a list', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-list'])) },
                say('one note on how the plate\'s name is tied: beside "name-tie-list" this note is left out')],
            ['the kind beside the kind for a tie through the plate\'s own book', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-book'])) },
                say('one note on how the plate\'s name is tied: beside "name-tie-book" this note is left out')],
            ['the kind beside the name the plate prints', withNote(KIND, (note, plate) => { plate.printedName = 'Ardea minor' }), say('the credit says one thing of the plate\'s name: this note, which says what ties the name, or "printedName", and not both')],
            ['a sentence typed into the note', withNote(KIND, note => { note.sentence = 'The listed plate is this plate.' }), say('the kind, "name", "readings", "older" and "quotes", and nothing else')],
            ['the kind twice in a record', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES[KIND])) }, /"notes": one note of a kind/],
        ])
    })
})

// A name tied in two steps through the plate's own book and a list of names (answered on 14 December 2026). The leaf
// of a book letters a name that is no name of the card's bird today. The plate's account in its own book is headed
// with that name and gives the bird an earlier name, and the page Wikispecies has for the card's scientific name
// lists that earlier name, letter for letter, capitals aside. The note quotes the book's words as a machine read them
// and the list's words, and the credit gives the two names. Neither the plate nor its book has the card's scientific
// name: where the book's quoted words have it the tie is the book's ("name-tie-book"), and where the list has the
// lettered name it is the list's ("name-tie-list"). The page of another file of the same plate is no page of this
// note. Shown on the made-up leaf of a book, and refused on a file of the pack.
test('a note says how a name is tied in two steps, through the plate\'s own book and the list of names of the card\'s species', needsPython, async () => {
    const KIND = 'name-tie-book-list'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const [heading, earlierName, listedName] = [0, 1, 2]
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has the lettered name and the earlier name.
        const tied = await tried(withNote(KIND))
        assert.equal(tied.code, 0, tied.stderr)
        assert.deepEqual(tied.written.credits[MADE_UP_ID].notes, [{ kind: KIND, name: 'Ardea minor', earlier: 'Ardea mokoho' }])
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), tied.written.credits[MADE_UP_ID].notes[0])
        // The list may have the earlier name in other capitals, and the book's text may lie under a machine of the Archive.
        const item = MADE_UP_RECORD.source.page.split('/').pop()
        const machine = `https://ia800605.us.archive.org/20/items/${item}/${item}_hocr_searchtext.txt.gz`
        assert.equal((await tried(withNote(KIND, note => { note.quotes[heading].in = machine; note.quotes[earlierName].in = machine; note.quotes[listedName].words = 'ARDEA MOKOHO Vieillot, 1817' }))).code, 0)
        // More words of the book and of the list may be quoted beside the three.
        assert.equal((await tried(withNote(KIND, note => { note.quotes.push({ in: MADE_UP_BOOK_TEXT, words: 'It was referred by M. Vieillot to Ardea.' }, { in: MADE_UP_SPECIES_PAGE, words: 'Botaurus lentiginosus (Rackett, 1813)' }) }))).code, 0)
        await refused([
            // The second step is the list of names of the card's species: without it the book's earlier name ties nothing.
            ['the note without the words of Wikispecies', withNote(KIND, note => { note.quotes.pop() }),
                say('no words quoted are of the page Wikispecies has for the card\'s bird \\("in": https://species\\.wikimedia\\.org/wiki/Botaurus_lentiginosus\\): the second step of the tie is that list of names, and without it the book\'s earlier name ties nothing to the card\'s bird')],
            // The earlier name is the same in the book and in the list, letter for letter, capitals aside.
            ['an earlier name that the list spells with another letter', withNote(KIND, note => { note.quotes[listedName].words = 'Ardea mokoha (protonym)' }),
                say('the words quoted from the page of Wikispecies for Botaurus lentiginosus do not hold \'Ardea mokoho\', the earlier name the plate\'s book gives, letter for letter: a list that has another name ties nothing')],
            ['an earlier name that the list has only as the beginning of a longer word', withNote(KIND, note => { note.quotes[listedName].words = 'Ardea mokohoensis (protonym)' }),
                say('the words quoted from the page of Wikispecies for Botaurus lentiginosus do not hold \'Ardea mokoho\'')],
            ['an earlier name that the book spells with another letter', withNote(KIND, note => { note.quotes[earlierName].words = 'Ardea mokoha, Vieill. Nouv. Dict. xiv. p. 440.' }),
                say('no words quoted from the plate\'s own book hold \'Ardea mokoho\' as a whole name: the note quotes the words of the plate\'s account that give the bird\'s earlier name')],
            ['no earlier name', withNote(KIND, note => delete note.earlier), say('"earlier", the earlier name that the plate\'s own book gives the bird, which the credit gives')],
            ['the lettered name as the earlier name', withNote(KIND, note => { note.earlier = 'Ardea minor' }), say('"earlier" is \'Ardea minor\', which is the name the plate letters: the note is for a third name')],
            ['the card\'s scientific name as the earlier name', withNote(KIND, note => { note.earlier = 'Botaurus lentiginosus' }), say('"earlier" is \'Botaurus lentiginosus\', which is the card\'s scientific name: the note is for a third name')],
            ['a sentence as the earlier name', withNote(KIND, note => { note.earlier = 'the name that Vieillot gave the bird in 1817' }), say('"earlier" is \'the name that Vieillot gave the bird in 1817\': a name of two or three words')],
            // The heading of the plate's account holds the lettered name.
            ['book\'s words without the lettered name', withNote(KIND, note => { note.quotes[heading].words = 'PLATE 12. (THE LESSER BITTERN).' }),
                say('no words quoted from the plate\'s own book hold \'Ardea minor\', the name the plate letters: the note quotes the heading of the plate\'s account in its book')],
            // Each of these is a tie that a kind of the pack says: the book's own, or the list's own.
            ['book\'s words that hold the card\'s scientific name', withNote(KIND, note => { note.quotes[earlierName].words = 'Ardea mokoho, Vieill.; Botaurus lentiginosus, Steph.' }),
                say('the words quoted from the plate\'s own book hold Botaurus lentiginosus, the card\'s scientific name: the book then ties the lettered name itself, and the note is "name-tie-book"')],
            ['list\'s words that hold the lettered name', withNote(KIND, note => { note.quotes.push({ in: MADE_UP_SPECIES_PAGE, words: 'Ardea minor Wilson, 1814' }) }),
                say('the words quoted from the page of Wikispecies for Botaurus lentiginosus hold \'Ardea minor\', the name the plate letters: the list then ties the lettered name itself, and the note is "name-tie-list"')],
            // The words are of the plate's own book and of the list of the card's species, and of no other page.
            ['the list of another species', withNote(KIND, note => { note.quotes[listedName].in = 'https://species.wikimedia.org/wiki/Ixobrychus_exilis' }),
                say('the words quoted are of a text of the plate\'s own book \\("in": its address, a file of [\\w.-]+ at the Internet Archive\\) and of the page Wikispecies has for the card\'s bird \\("in": https://species\\.wikimedia\\.org/wiki/Botaurus_lentiginosus\\), each without a field, and of no other page: the page of another file of the same plate, or the list of another species, is not what this note rests on')],
            ['the page of another file of the same plate beside them', withNote(KIND, note => { note.quotes.push({ in: MADE_UP_OTHER_FILE, field: 'Description', words: 'Ardea minor = Botaurus lentiginosus' }) }),
                say('the words quoted are of a text of the plate\'s own book .* and of no other page: the page of another file of the same plate')],
            ['a second book\'s words', withNote(KIND, note => { note.quotes[earlierName].in = MADE_UP_OTHER_BOOK }), say('the words quoted are of a text of the plate\'s own book')],
            ['a field of the plate\'s own record', withNote(KIND, note => { note.quotes[heading] = { field: 'title', words: 'Ardea minor' } }), say('the words quoted are of a text of the plate\'s own book')],
            ['nothing quoted', withNote(KIND, note => delete note.quotes), say('"quotes", the words of a fetched page the note rests on')],
            // The name is the one the print letters, as two readings give it alike and as the record quotes it; it is no name of the card.
            ['two readings that differ', withNote(KIND, note => { note.readings[1] = 'ARDEA MINOR' }),
                say('the two readings of the lettered name differ \\(\'ARDEA MINOR\\.\' and \'ARDEA MINOR\'\\): the note is for a name that two readers read alike')],
            ['one reading', withNote(KIND, note => { note.readings.pop() }), say('"readings", the print\'s lettering of the name as each of two readers read it: two readings')],
            ['a name that the record does not quote as read on the plate', withNote(KIND, (note, plate) => { plate.read.name = [{ on: 'plate', words: 'THE BITTERN.' }] }),
                say('"read.name" quotes no lettering of the plate \\("on": "plate"\\) that holds \'Ardea minor\'')],
            ['a print that letters the card\'s own name', withNote(KIND, (note, plate) => { note.name = 'Botaurus lentiginosus'; note.readings = ['Botaurus lentiginosus', 'Botaurus lentiginosus']; plate.read.name = [{ on: 'plate', words: 'Botaurus lentiginosus' }] }),
                say('the print\'s lettering holds \'Botaurus lentiginosus\', a name of the card itself')],
            // One note on how the plate's name is tied, and nothing typed into it.
            ['the kind beside the kind for a tie through the plate\'s own book', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-book'])) },
                say('one note on how the plate\'s name is tied: beside "name-tie-book" this note is left out')],
            ['the kind beside the kind for a tie through a list', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-list'])) },
                say('one note on how the plate\'s name is tied: beside "name-tie-list" this note is left out')],
            ['the kind beside the kind for a tie through a second book', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-other-book'])) },
                say('one note on how the plate\'s name is tied: beside "name-tie-other-book" this note is left out')],
            ['the kind beside the name the plate prints', withNote(KIND, (note, plate) => { plate.printedName = 'Ardea minor' }), say('the credit says one thing of the plate\'s name: this note, which says what ties the name, or "printedName", and not both')],
            ['a sentence typed into the note', withNote(KIND, note => { note.sentence = 'The earlier name is this card\'s bird.' }), say('the kind, "name", "readings", "earlier" and "quotes", and nothing else')],
            ['the kind twice in a record', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES[KIND])) }, /"notes": one note of a kind/],
        ])
    })
    // On a file of Wikimedia Commons, which is no leaf of a book, the kind is refused.
    const id = foundByName.find(key => key in plates && !everything[key].notes && !everything[key].printedName && !everything[key].nameOfAnother)
    assert.ok(id, 'no file of the pack to try the kind on')
    const onAFile = await runImport(changed(id, plate => { plate.notes = [structuredClone(MADE_UP_NOTES[KIND])] }), { mode: [] })
    assert.notEqual(onAFile.code, 0, 'the kind on a file of Wikimedia Commons: the import took it')
    assert.match(onAFile.stderr, say('the note is for a leaf of a book at the Internet Archive, whose own book gives the bird an earlier name; a file of Wikimedia Commons is tied by its own page \\("name-tie-page", "name-tie-category"\\) or by one other page \\("name-tie-page-name", "name-tie-other-file"\\)'))
})

// A maker's years that rest on a name (answered on 14 December 2026). The print of a leaf of a book letters its maker
// in a short form, in a line that two readings give alike but for a space. The credit names a person in full, and the
// year of death the ground counts is that of ONE person's page at Wikimedia Commons, whose heading has the credit's
// name with the years and whose other names hold the lettered form. The line was read alike, so the note for a
// line that was not read for certain is not the kind: what is not known is whether the lettered one is the person of
// the page, and the credit says that no page of the plate's book says so. Shown on the made-up leaf of a book; on
// the made-up plate that stands on its year and its place the kind is refused.
test('a note says that a maker\'s years are those of a person\'s page that lists the lettered name', needsPython, async () => {
    const KIND = 'maker-years-by-name'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const [heading, otherNames] = [0, 1]
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has the lettered name and what the line's word says that one did.
        const taken = await tried(withNote(KIND))
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits[MADE_UP_ID].notes, [{ kind: KIND, name: 'A. Example', did: 'lithographer' }])
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), taken.written.credits[MADE_UP_ID].notes[0])
        // What speaks for and against may be quoted beside the two: of the person's page, of the book's record and of the book's text.
        assert.equal((await tried(withNote(KIND, note => { note.quotes.push({ in: MADE_UP_PERSON, field: 'Description', words: 'English artist and lithographer' },
            { field: 'description', words: 'Plates are signed: A. Example lith.' }, { in: MADE_UP_BOOK_TEXT, words: 'our artist, Miss Example, made a coloured drawing' }) }))).code, 0)
        // A line that engraves: what that one did follows the line's word.
        assert.equal((await tried(withNote(KIND, (note, plate) => { note.readings = ['A. Example sc.', 'A. Example sc.']; note.did = 'engraver'; plate.read.artist = [{ on: 'plate', words: 'A. Example sc.' }] }))).code, 0)
        await refused([
            // The person's page lists the lettered name among the person's other names.
            ['other names without the lettered form', withNote(KIND, note => { note.quotes[otherNames].words = 'Example, Ann; Mrs Example' }),
                say('the other names quoted from the person\'s page do not hold \'A\\. Example\', the name the print letters: a page that does not list the lettered name ties it to nobody')],
            ['no other names quoted', withNote(KIND, note => { note.quotes.pop() }),
                say('no words are quoted from the other names of the person\'s page \\("field": "Alternative names"\\): the note rests on that page listing the lettered name')],
            // The line was read alike, a space aside.
            ['two readings that differ in a letter', withNote(KIND, note => { note.readings[1] = 'A. Exemple lith.' }),
                say('the two readings differ in a letter \\(\'A\\. Example lith\\.\' and \'A\\. Exemple lith\\.\'\\): the note is for a line that two readers read alike, a space aside; a line that was not read for certain has the note "maker-unsure", and no name from it is given')],
            ['one reading', withNote(KIND, note => { note.readings.pop() }), say('"readings", the print\'s line on its maker as each of two readers read it: two readings')],
            ['a line without a word for who made it', withNote(KIND, note => { note.readings = ['A. Example', 'A. Example'] }), say('\'A\\. Example\' holds none of the print\'s words for who made it')],
            ['a line that does not hold the lettered name', withNote(KIND, note => { note.name = 'B. Example' }), say('the line \'A\\. Example lith\\.\' does not hold \'B\\. Example\', spaces aside: the credit gives the name as the print letters it')],
            ['what the line\'s word does not say', withNote(KIND, note => { note.did = 'illustrator' }), say('"did", what the line\'s word says the lettered one did: lithographer, by \'A\\. Example lith\\.\'')],
            ['a word for what that one did in the name', withNote(KIND, note => { note.name = 'A. Example lith.' }), say('"name" is \'A\\. Example lith\\.\': the lettered name alone, without the line\'s word for what that one did')],
            // The heading of the person's page holds the credit's name and the year of death the ground counts.
            ['a heading without the ground\'s year', withNote(KIND, note => { note.quotes[heading].words = 'Ann Example (1815–1891)' }),
                say('no words quoted from the heading of the person\'s page hold 1890, the year of death the ground counts \\("evidence.died"\\): the note says where that year is from')],
            ['a heading without the credit\'s name', withNote(KIND, note => { note.quotes[heading].words = 'Arthur Sample (1815–1890)' }),
                say('no words quoted from the heading of the person\'s page \\("field": "heading"\\) name Ann Example, whom the credit names: the years are those of the person the credit names')],
            // ONE person's page, and no page of another file.
            ['words of two persons\' pages', withNote(KIND, note => { note.quotes[otherNames].in = 'https://commons.wikimedia.org/wiki/Category:Ann_Example' }),
                say('the words quoted are of 2 pages of persons: the note is for the years of ONE person\'s page, which lists the lettered name')],
            ['the page of another file', withNote(KIND, note => { note.quotes.push({ in: MADE_UP_OTHER_FILE, field: 'Author', words: 'Ann Example (1815–1890)' }) }),
                say('the words quoted are of one person\'s page at Wikimedia Commons .* and of no other page: the page of another file is not what this note rests on')],
            ['a quote of the person\'s page without its field', withNote(KIND, note => { delete note.quotes[otherNames].field }), say('each of the words quoted from the person\'s page names the field of that page it stands in \\("field"\\)')],
            ['nothing quoted', withNote(KIND, note => delete note.quotes), say('"quotes", the words of a fetched page the note rests on')],
            // The line was read: the notes for a line that was not are not beside it. And nothing is typed into it.
            ['the kind beside the note for a maker\'s line that was not read for certain', plate => { withNote(KIND)(plate); plate.notes.push({ ...structuredClone(MADE_UP_NOTES['maker-unsure']) }) },
                say('the record also has the note "maker-unsure": this note is for a line that two readers read alike and whose maker the credit names, and the two do not stand together')],
            ['a sentence typed into the note', withNote(KIND, note => { note.sentence = 'They are one man.' }), say('the kind, "readings", "name", "did" and "quotes", and nothing else')],
            ['the kind twice in a record', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES[KIND])) }, /"notes": one note of a kind/],
        ])
    })
    // On a ground that rests on the year and the place, the years of a maker are not what the plate stands on.
    await onTheMadeUpPlate(async ({ refused }) => {
        await refused([['the kind on a ground that rests on the year alone', withNote(KIND),
            say('the ground "us-before-1929" does not rest on who made the plate and on when they died: the note says where a maker\'s years are from, and is for a ground that counts them \\(artist, died-by-1955\\)')]])
    }, MADE_UP_FACTS_RECORD)
    // The page the note quotes is a person's row of the fetch table.
    const anyone = Object.keys(plates)[0]
    const person = { ...table.find(row => row.what === 'person'), address: MADE_UP_PERSON }
    const withTheNote = structuredClone(everything)
    withTheNote[anyone].notes = [...(withTheNote[anyone].notes ?? []), structuredClone(MADE_UP_NOTES[KIND])]
    assert.deepEqual(tableProblems([...table, person], withTheNote, decisions), [], 'the page of a person, quoted by a note on the years it gives')
    assert.match(tableProblems(table, withTheNote, decisions).join('\n'), /Creator:Ann_Example: quoted, and not in the table/)
    assert.match(tableProblems([...table, { ...person, what: 'file' }], withTheNote, decisions).join('\n'),
        /its note "maker-years-by-name" quotes https:\/\/commons\.wikimedia\.org\/wiki\/Creator:Ann_Example, which is no row of a person in the table/)
})

// A print that letters who put it on stone or engraved it, and nobody as having drawn it (answered on 14 December
// 2026). The credit names the lettered one, whom the plate's ground counts as its one lettered maker, and says that
// who drew the picture is not said. The note holds the print's line as two readings give it, alike but for a space,
// and what the line's word says that one did. Words may be quoted with it; where they say that the print was
// coloured, the credit is told so, and its sentence then says that who coloured the print is not said either. A line
// with a word for drawing or painting letters who drew the picture, and is no case of this kind. Shown on the made-up
// leaf of a book.
test('a note says that a print letters who put it on stone or engraved it, and nobody as having drawn it', needsPython, async () => {
    const KIND = 'drawer-not-lettered'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has what the line's word says that one did, and nothing of colouring.
        const taken = await tried(withNote(KIND))
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits[MADE_UP_ID].notes, [{ kind: KIND, did: 'lithographer' }])
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), taken.written.credits[MADE_UP_ID].notes[0])
        // An engraver's line.
        const engraved = await tried(withNote(KIND, (note, plate) => { note.readings = ['Ann Example sc.', 'Ann Example sc.']; note.did = 'engraver'; plate.read.artist = [{ on: 'plate', words: 'Ann Example sc.' }] }))
        assert.equal(engraved.code, 0, engraved.stderr)
        assert.deepEqual(engraved.written.credits[MADE_UP_ID].notes, [{ kind: KIND, did: 'engraver' }])
        // Words may be quoted with it, of the book's record and of its text; the credit is told that the print was coloured
        // exactly where a quoted word says so.
        const plain = { field: 'description', words: 'Plates are signed: A. Example lith.' }, account = { in: MADE_UP_BOOK_TEXT, words: 'Our figure is taken from the specimen in the Museum' }
        const uncoloured = await tried(withNote(KIND, note => { note.quotes = [plain, account] }))
        assert.equal(uncoloured.code, 0, uncoloured.stderr)
        assert.deepEqual(uncoloured.written.credits[MADE_UP_ID].notes, [{ kind: KIND, did: 'lithographer' }])
        const coloured = withNote(KIND, note => { note.quotes = [plain, account, { field: 'description', words: 'Plates are hand-colored' }] })
        const told = await tried(coloured)
        assert.equal(told.code, 0, told.stderr)
        assert.deepEqual(told.written.credits[MADE_UP_ID].notes, [{ kind: KIND, did: 'lithographer', coloured: true }])
        const withColour = structuredClone(MADE_UP_RECORD); coloured(withColour)
        assert.deepEqual(noteCredit(withColour.notes[0]), told.written.credits[MADE_UP_ID].notes[0])
        await refused([
            // A line with a word for drawing or painting letters who drew the picture.
            ['a reading with a word for drawing', withNote(KIND, note => { note.readings = ['Ann Example del. et lith.', 'Ann Example del. et lith.'] }),
                say('a reading of the lettering holds a word for drawing or painting \\(del\\): the print then letters who drew the picture, and the note is left out')],
            ['a reading with a word for painting', withNote(KIND, note => { note.readings = ['Ann Example pinx. et lith.', 'Ann Example pinx. et lith.'] }), say('a reading of the lettering holds a word for drawing or painting \\(pinx\\)')],
            ['a reading with "ad viv."', withNote(KIND, note => { note.readings = ['Ann Example ad viv. lith.', 'Ann Example ad viv. lith.'] }), say('a reading of the lettering holds a word for drawing or painting \\(ad viv\\)')],
            ['the record\'s own line of the print with a word for drawing', withNote(KIND, (note, plate) => { plate.read.artist = [{ on: 'plate', words: 'Ann Example del. et lith.' }] }),
                say('the record quotes a line of the print that holds a word for drawing or painting \\("read.artist", "on": "plate": \'Ann Example del\\. et lith\\.\'\\): the print letters who drew the picture, and the note is left out')],
            // The credit names the lettered one.
            ['a credit that names another than the lettered one', withNote(KIND, (note, plate) => { note.readings = ['J. Sample lith.', 'J. Sample lith.']; plate.read.artist = [{ field: 'creator', words: 'Example, Ann, 1815-1890' }] }),
                say('the credit names Ann Example, and the line \'J\\. Sample lith\\.\' letters another: the note is for a credit that names the one the print letters; a lettered maker whom the credit does not name has the note "maker-lettered-not-named"')],
            // The line was read alike, a space aside, and says who put the print on stone or engraved it, and nothing more.
            ['two readings that differ in a letter', withNote(KIND, note => { note.readings[1] = 'Ann Exemple lith.' }),
                say('the two readings differ in a letter \\(\'Ann Example lith\\.\' and \'Ann Exemple lith\\.\'\\): the note is for a line that two readers read alike, a space aside; a line that was not read for certain has the note "maker-unsure"')],
            ['one reading', withNote(KIND, note => { note.readings.pop() }), say('"readings", the print\'s line on its maker as each of two readers read it: two readings')],
            ['a line without a word for who put it on stone or engraved it', withNote(KIND, note => { note.readings = ['Ann Example', 'Ann Example'] }),
                say('\'Ann Example\' holds none of the print\'s words for who put it on stone or engraved it \\(lith\\., sc\\.\\): the note is for a line of the print that says who did that')],
            ['a line that says that one made the print', withNote(KIND, note => { note.readings = ['Ann Example fec.', 'Ann Example fec.']; note.did = 'creator' }),
                say('the line \'Ann Example fec\\.\' says that the lettered one was the creator: the note is for a line that says who put the print on stone or engraved it, and nothing more')],
            ['what the line\'s word does not say', withNote(KIND, note => { note.did = 'engraver' }), say('"did", what the line\'s word says the lettered one did: lithographer, by \'Ann Example lith\\.\'')],
            // Words quoted with it are the plate's own page's or record's, or its own book's.
            ['words of another page', withNote(KIND, note => { note.quotes = [{ in: MADE_UP_OTHER_FILE, field: 'Author', words: 'Ann Example (1815–1890)' }] }),
                say('the words quoted are of the plate\'s own page or record \\(a "field"\\) or of a text of its own book \\("in": its address\\), and of no other page')],
            ['words of a second book', withNote(KIND, note => { note.quotes = [{ in: MADE_UP_OTHER_BOOK, words: 'our artist, Miss Example' }] }), say('the words quoted are of the plate\'s own page or record')],
            // The print's one line of a maker was read: the notes for a print without one, or with one that was not read, are not beside it.
            ['the kind beside the note for a print without a maker\'s line', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['maker-not-lettered'])) },
                say('the record also has the note "maker-not-lettered": this note is for a print whose one line of a maker was read alike and names the one the credit names, and the two do not stand together')],
            ['the kind beside the note for a maker\'s line that could not be read', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['maker-line-unread'])) },
                say('the record also has the note "maker-line-unread"')],
            ['a sentence typed into the note', withNote(KIND, note => { note.sentence = 'The lithographer drew it too.' }), say('the kind, "readings", "did" and, where words are quoted with it, "quotes", and nothing else')],
            ['the kind twice in a record', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES[KIND])) }, /"notes": one note of a kind/],
        ])
    })
})

// A name that a category and inferred data tie (answered on 14 December 2026). A file of Wikimedia Commons letters
// another name than its card's. No sentence and no description of its own page gives the card's scientific name: a
// category of the page holds it, and a row of the page's structured data names the card's bird and says of itself
// that it was inferred. The note for a name the page gives would say that the page gives the name in its own words,
// which is more than such a row is, and the note for a tie by a category that only a category ties the plate, which
// is less. The note quotes the category and the data's words, and names the other bird that the same data names
// under the lettered name, where it names one. Shown on a file of the pack that was found by the bird's name, changed.
test('a note says that a category and inferred data tie the name a print letters, where no sentence of its page does', needsPython, async () => {
    const KIND = 'name-tie-inferred'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const id = foundByName.find(key => key in plates && !everything[key].notes && !everything[key].printedName && !everything[key].nameOfAnother && everything[key].scientific.split(' ').length === 2)
    assert.ok(id, 'no file of the pack to try the kind on')
    const { scientific, bird } = everything[id]
    const inferred = 'Reference based on heuristic : inferred from Flickr tags object stated in reference as :'
    const category = { field: 'category', words: `${scientific} (illustrations)` }
    const data = { field: 'Structured data, depicts', words: `depicts ${bird} ${inferred} ${scientific} Made-Up Stork ${inferred} Ardea minor` }
    const note = { kind: KIND, name: 'Ardea Minor', readings: ['ARDEA Minor .', 'ARDEA Minor .'], quotes: [category, data] }
    // The record as such a file's: the print letters another name, and the page gives the card's name in a category and in
    // its structured data alone.
    const shape = plate => { plate.read.name = [{ on: 'plate', words: 'ARDEA Minor .' }, structuredClone(data), structuredClone(category)] }
    const onAFile = (change = () => {}) => runImport(changed(id, plate => { shape(plate); plate.notes = [structuredClone(note)]; change(plate.notes[0], plate) }), { mode: [] })
    // In its form it passes, and the credit has the lettered name.
    const taken = await onAFile()
    assert.equal(taken.code, 0, taken.stderr)
    assert.deepEqual(taken.written.credits[id].notes, [{ kind: KIND, name: 'Ardea Minor' }])
    assert.deepEqual(noteCredit(note, everything[id]), taken.written.credits[id].notes[0])
    // With the other bird that the same data names under the lettered name, the credit has that bird as well.
    const also = await onAFile(given => { given.another = 'Made-Up Stork' })
    assert.equal(also.code, 0, also.stderr)
    assert.deepEqual(also.written.credits[id].notes, [{ kind: KIND, name: 'Ardea Minor', another: 'Made-Up Stork' }])
    assert.deepEqual(noteCredit({ ...note, another: 'Made-Up Stork' }, everything[id]), also.written.credits[id].notes[0])
    // The data may name the card's bird by its English name alone.
    assert.equal((await onAFile((given, plate) => { given.quotes[1].words = `depicts ${bird} Reference based on heuristic : inferred from Flickr tags`; plate.read.name[1].words = given.quotes[1].words })).code, 0)
    const refused = async list => {
        const runs = await Promise.all(list.map(([, change]) => onAFile(change)))
        list.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
        })
    }
    await refused([
        // The category holds the card's scientific name, and the data names the card's bird and says that it was inferred.
        ['a category without the card\'s scientific name', given => { given.quotes[0].words = 'Passer domesticus (illustrations)' },
            say('no category quoted gives the card\'s scientific name, .+: a category of another bird ties nothing to the card\'s')],
        ['no category quoted', given => { given.quotes.shift() }, say('no category quoted gives the card\'s scientific name')],
        ['data that does not name the card\'s bird', given => { given.quotes[1].words = `depicts Made-Up Stork ${inferred} Ardea minor` },
            say('no words quoted from the page\'s structured data name the card\'s bird \\(.+\\): where only a category ties the plate, the note is "name-tie-category"')],
        ['data that does not say that it was inferred', given => { given.quotes[1].words = `depicts ${bird} object stated in reference as : ${scientific}` },
            say('the words quoted from the page\'s structured data do not say that they were inferred: the note is for a row of that data that says so of itself, and the credit says it')],
        // No sentence and no description of the page gives the card's scientific name: that is the kind for a name the page gives.
        ['a quote of another field', given => { given.quotes.push({ field: 'Description', words: `A plate of ${scientific}` }) },
            say('the note quotes categories of the file\'s page \\("field": "category"\\) and its structured data \\(a field that begins "Structured data"\\), and no other field \\(\'Description\'\\): where a sentence or a description of the page gives the card\'s scientific name, the note is "name-tie-page"')],
        ['a record that quotes a description with the card\'s scientific name', (given, plate) => { plate.read.name.push({ field: 'Description', words: `A plate of ${scientific}` }) },
            say('the record quotes words of the file\'s page that give the card\'s scientific name in the field Description \\("read\\.name"\\), so a sentence of the page gives it: the note is "name-tie-page"')],
        // The other bird is one the same data names, and no name of the card.
        ['another bird that the data\'s words do not hold', given => { given.another = 'Black Stork' },
            say('the words quoted from the page\'s structured data do not hold \'Black Stork\': the credit names the other bird as the data names it')],
        ['the card\'s own bird as the other bird', given => { given.another = bird }, say('"another" is .+, which is a name of the card\'s own bird: the field is for another bird')],
        ['an empty other bird', given => { given.another = '' }, say('"another", the other bird that the same data names under the lettered name, in words; where the data names none, leave it out')],
        // The words are of the file's own page: Wikispecies is no page of this note.
        ['words of Wikispecies', given => { given.quotes.push({ in: `https://species.wikimedia.org/wiki/${scientific.replaceAll(' ', '_')}`, words: `${scientific} Linnaeus, 1766` }) },
            say('the words quoted are of the file\'s own page, each with its field \\("field"\\), and of no other page: Wikispecies, or the page of another file, is not what this note rests on')],
        ['nothing quoted', given => { delete given.quotes }, say('"quotes", the words of a fetched page the note rests on')],
        // The name is the one the print letters, as two readings give it alike and as the record quotes it; it is no name of the card.
        ['two readings that differ', given => { given.readings[1] = 'ARDEA Miner .' }, say('the two readings of the lettered name differ')],
        ['one reading', given => { given.readings.pop() }, say('"readings", the print\'s lettering of the name as each of two readers read it: two readings')],
        ['a name that the record does not quote as read on the plate', (given, plate) => { plate.read.name[0].words = 'Tab. XC .' }, say('"read.name" quotes no lettering of the plate \\("on": "plate"\\) that holds \'Ardea Minor\'')],
        ['a print that letters the card\'s own name', (given, plate) => { given.name = scientific; given.readings = [scientific, scientific]; plate.read.name[0].words = scientific }, say('the print\'s lettering holds .+, a name of the card itself')],
        // One note on how the plate's name is tied, and nothing typed into it.
        ['the kind beside the note for a name the page gives', (given, plate) => { plate.notes.push({ kind: 'name-tie-page', name: 'Ardea Minor', readings: ['ARDEA Minor .', 'ARDEA Minor .'], quotes: [structuredClone(data)] }) },
            say('one note on how the plate\'s name is tied: beside "name-tie-page" this note is left out')],
        ['the kind beside the note for a tie by a category', (given, plate) => { plate.notes.push({ kind: 'name-tie-category', name: 'Ardea Minor', readings: ['ARDEA Minor .', 'ARDEA Minor .'], quotes: [structuredClone(category)] }) },
            say('one note on how the plate\'s name is tied: beside "name-tie-category" this note is left out')],
        ['the kind beside the name the plate prints', (given, plate) => { plate.printedName = 'Ardea Minor' }, say('the credit says one thing of the plate\'s name: this note, which says what ties the name, or "printedName", and not both')],
        ['a sentence typed into the note', given => { given.sentence = 'The lettered name is this card\'s bird.' }, say('the kind, "name", "readings", "quotes" and, where the same data names another bird, "another", and nothing else')],
        ['the kind twice in a record', (given, plate) => { plate.notes.push(structuredClone(note)) }, /"notes": one note of a kind/],
    ])
    // On a leaf of a book the kind is refused: a book ties its plate, or a list of names does.
    await onTheMadeUpPlate(async ({ refused: refusedThere }) => {
        const there = { ...structuredClone(note), quotes: [{ field: 'category', words: `${MADE_UP_RECORD.scientific} (illustrations)` },
            { field: 'Structured data, depicts', words: `depicts ${MADE_UP_RECORD.bird} ${inferred} ${MADE_UP_RECORD.scientific}` }] }
        await refusedThere([['the kind on a leaf of a book', plate => { plate.read.name = [{ on: 'plate', words: 'ARDEA Minor .' }]; plate.notes = [there] },
            say('the note is for a file of Wikimedia Commons, whose own page files the print and has structured data; a plate from a book is tied by its book \\("name-tie-book"\\) or by a list of names \\("name-tie-list"\\)')]])
    })
})

// Small initials on a print that two readings do not give alike (answered on 14 December 2026). The print's line on
// its maker was read, so the maker is not in doubt; somewhere else the print bears a few small initials that two
// readers did not read alike. A letter that was not read for certain is given nowhere: the note says where the
// initials stand and what each reader made of them, in plain words, and spells no letter. The credit says that they
// are there, that they are not quoted and that whose they are is not known. The note for a maker's line of which no
// piece could be read is not the kind: its sentence says why the credit names the page's author. Shown on the made-up
// leaf of a book.
test('a note says that a print bears small initials that two readings do not give alike, and gives none of them', needsPython, async () => {
    const KIND = 'initials-not-read'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has where the initials stand and nothing else.
        const taken = await tried(withNote(KIND))
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits[MADE_UP_ID].notes, [{ kind: KIND, where: 'above its title' }])
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), taken.written.credits[MADE_UP_ID].notes[0])
        // What the record of the plate's book says of initials on the plates of the set may be quoted with it; the credit is the same.
        const initialled = { field: 'description', words: 'plates also initialled: A.B.; C.D.E.' }
        const quoted = await tried(withNote(KIND, note => { note.quotes = [initialled] }))
        assert.equal(quoted.code, 0, quoted.stderr)
        assert.deepEqual(quoted.written.credits[MADE_UP_ID].notes, [{ kind: KIND, where: 'above its title' }])
        await refused([
            // No letter of the initials is given: a reading is plain words in small letters.
            ['a note with the initials', withNote(KIND, note => { note.readings = ['A.E.', 'A. [E].'] }),
                say('\'A\\.E\\.\' has a capital letter, a letter with a point, a figure or a bracket: the initials were not read alike and are given nowhere, in a note either')],
            ['the initials in small letters', withNote(KIND, note => { note.readings[1] = 'a. e., the second with a doubt' }), say('\'a\\. e\\., the second with a doubt\' has a capital letter, a letter with a point, a figure or a bracket')],
            // Letters without points are letters all the same: a word of one letter, other than the word "a", spells one. (Two letters
            // written as one word, and the letter "a", cannot be told from a word: those are for whoever writes the note.)
            ['the initials in small letters without points', withNote(KIND, note => { note.readings = ['w h', 'w and perhaps h'] }),
                say('\'w h\' has a letter that stands alone as a word: the initials were not read alike and are given nowhere, with points or without')],
            ['one initial without a point beside plain words', withNote(KIND, note => { note.readings[1] = 'two letters, the second perhaps an h' }),
                say('\'two letters, the second perhaps an h\' has a letter that stands alone as a word')],
            ['a doubted letter in square brackets', withNote(KIND, note => { note.readings[1] = 'two letters, the second perhaps [e]' }), say('\'two letters, the second perhaps \\[e\\]\' has a capital letter, a letter with a point, a figure or a bracket')],
            ['the initials in the place', withNote(KIND, note => { note.where = 'above its title, A.E.' }), say('"where" is \'above its title, A\\.E\\.\': a place on the print in at most twelve plain words, small letters, with no full stop, figure or bracket')],
            ['the initials without points in the place', withNote(KIND, note => { note.where = 'above its title, a w and an h' }),
                say('"where" is \'above its title, a w and an h\': it has a letter that stands alone as a word: the place is said in plain words, and no letter of the initials is given there either')],
            ['no place', withNote(KIND, note => { delete note.where }), say('"where", where on the print the initials stand, in plain words')],
            // The two readings differ: initials that were read alike are quoted, and need no note.
            ['two equal readings', withNote(KIND, note => { note.readings[1] = note.readings[0] }),
                say('the two readings say the same \\(\'two capital letters with points, both read for certain\'\\): initials that two readers read alike are quoted as read on the plate \\("read", "on": "plate"\\) and need no note')],
            ['one reading', withNote(KIND, note => { note.readings.pop() }), say('"readings", what each of two readers made of the initials, in plain words and without their letters: two readings')],
            // Words quoted with it are the plate's own page's or record's, and speak of initials.
            ['quoted words that do not speak of initials', withNote(KIND, note => { note.quotes = [{ field: 'description', words: 'Plates are hand-colored' }] }), say('no words quoted speak of initials')],
            ['words of another page', withNote(KIND, note => { note.quotes = [{ in: MADE_UP_OTHER_FILE, field: 'Description', words: 'initialled A.B.' }] }),
                say('the words quoted are of the plate\'s own page or of the record of its own book, each with its field \\("field"\\), and of no other page')],
            ['nothing quoted under "quotes"', withNote(KIND, note => { note.quotes = [] }), say('"quotes", the words of a fetched page the note rests on')],
            // The maker of the plate is not in doubt: the notes for a maker's line that was not read are not beside it.
            ['the kind beside the note for a maker\'s line that could not be read', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['maker-line-unread'])) },
                say('the record also has the note "maker-line-unread", which says that the print\'s line on its maker was not read: this note is for a print whose maker is not in doubt')],
            ['the kind beside the note for a maker\'s line that was not read for certain', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['maker-unsure'])) },
                say('the record also has the note "maker-unsure", which says that the print\'s line on its maker was not read')],
            // Nothing else is in the note: no letter and no name.
            ['a name typed into the note', withNote(KIND, note => { note.whose = 'A. Engraver' }), say('the kind, "where", "readings" and, where the plate\'s page or the record of its book speaks of initials, "quotes", and nothing else: no letter of the initials and no name')],
            ['the kind twice in a record', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES[KIND])) }, /"notes": one note of a kind/],
        ])
    })
})

// A name that one category of the page of another file of the same leaf ties (answered on 15 December 2026). A leaf
// of a book letters an English name and no scientific name, and nothing in print that was read gives the bird the
// card's name. Wikimedia Commons has a page for a picture of this same leaf: its Source names the book and the leaf,
// and one of its categories is the card's scientific name. The credit says exactly that: one category of a page that
// volunteers write ties the plate. The kind for a category is for the file's own page and is not bent to this.
// Shown on the made-up leaf of a book.
test('a note says that one category of the page of another file of the same leaf ties the name a print letters', needsPython, async () => {
    const KIND = 'name-tie-other-file-category'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const item = MADE_UP_RECORD.source.page.split('/').pop()
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has the lettered name.
        const taken = await tried(withNote(KIND))
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits[MADE_UP_ID].notes, [{ kind: KIND, name: 'Wilsons Bittern' }])
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), taken.written.credits[MADE_UP_ID].notes[0])
        // The category may have a word in brackets after the name, and the Source may name the leaf with a slash.
        const bracketed = await tried(withNote(KIND, note => {
            note.quotes[0].words = `https://archive.org/details/${item}/page/n123/mode/1up`
            note.quotes[1].words = 'Botaurus lentiginosus (illustrations)'
        }))
        assert.equal(bracketed.code, 0, bracketed.stderr)
        await refused([
            // The category is the card's scientific name.
            ['a category of another species', withNote(KIND, note => { note.quotes[1].words = 'Ardea minor' }),
                say('no category quoted is the card\'s scientific name, Botaurus lentiginosus: a category of another species, or of a wider group, ties nothing to the card\'s bird')],
            ['a category of a wider group', withNote(KIND, note => { note.quotes[1].words = 'Ardeidae illustrations' }), say('no category quoted is the card\'s scientific name, Botaurus lentiginosus')],
            ['no category quoted', withNote(KIND, note => { note.quotes.pop() }), say('no category quoted is the card\'s scientific name, Botaurus lentiginosus')],
            // The other page is of a picture of the same leaf of the record's book.
            ['a source that names another book', withNote(KIND, note => { note.quotes[0].words = 'Source book page: https://archive.org/stream/asecondmadeupbookofbirds/asecondmadeupbookofbirds#page/n123/mode/1up' }),
                say(`the words quoted from the other page's Source do not name the record's book at the Internet Archive \\(${item}\\): a picture from another book ties nothing to this leaf`)],
            ['a source that names a book whose name only begins as the record\'s', withNote(KIND, note => { note.quotes[0].words = `Source book page: https://archive.org/stream/${item}02/${item}02#page/n123/mode/1up` }),
                say('the words quoted from the other page\'s Source do not name the record\'s book at the Internet Archive')],
            ['a source that names another leaf of the book', withNote(KIND, note => { note.quotes[0].words = note.quotes[0].words.replace('n123', 'n124') }),
                say('the words quoted from the other page\'s Source name the book and not this leaf \\(n123\\): the note is for the page of a picture of the same leaf')],
            ['no source quoted', withNote(KIND, note => { note.quotes.shift() }), say('the words of the other page\'s Source \\("field": "Source"\\), which say what the file is a picture of')],
            ['another field of the other page', withNote(KIND, note => { note.quotes.push({ in: MADE_UP_OTHER_FILE, field: 'Description', words: 'Botaurus lentiginosus' }) }),
                say('the note quotes the other page\'s Source \\("field": "Source"\\) and its category \\("field": "category"\\), and no other field \\(\'Description\'\\): a field of that page that gives the bird a name is what the note "name-tie-book-other-file" quotes')],
            // ONE other page, a file page of Wikimedia Commons, and not the plate's own.
            ['the plate\'s own leaf as the other page', withNote(KIND, note => { note.quotes.forEach(quote => { quote.in = MADE_UP_RECORD.scan.page }) }),
                say('the words quoted \\("in"\\) are of the page of ONE other file of Wikimedia Commons, and not of the plate\'s own leaf, of its book\'s page or of any other page')],
            ['two other pages', withNote(KIND, note => { note.quotes[1].in = 'https://commons.wikimedia.org/wiki/File:A_second_made-up_print.tif' }), say('the words quoted \\("in"\\) are of the page of ONE other file of Wikimedia Commons')],
            ['the page of a category as the other page', withNote(KIND, note => { note.quotes.forEach(quote => { quote.in = 'https://commons.wikimedia.org/wiki/Category:Botaurus_lentiginosus' }) }),
                say('the words quoted \\("in"\\) are of the page of ONE other file of Wikimedia Commons')],
            ['nothing quoted', withNote(KIND, note => { delete note.quotes }), say('"quotes", the words of a fetched page the note rests on')],
            // Nothing the record quotes for the bird's name gives a name of the card: such a print or book ties the plate itself.
            ['a record whose book gives the card\'s name', withNote(KIND, (note, plate) => { plate.read.name.push({ in: MADE_UP_BOOK_TEXT, words: 'PLATE 12. The Bittern, Botaurus lentiginosus.' }) }),
                say('the print\'s lettering, or words the record quotes for the bird\'s name \\("read.name"\\), hold \'Botaurus lentiginosus\', a name of the card itself: a print or a book that gives the card\'s name ties the plate by that name, and this note is left out')],
            ['a print that letters the card\'s English name', withNote(KIND, (note, plate) => { note.name = 'American Bittern'; note.readings = ['AMERICAN BITTERN.', 'AMERICAN BITTERN.']; plate.read.name = [{ on: 'plate', words: 'AMERICAN BITTERN.' }] }),
                /hold 'American Bittern', a name of the card itself/],
            // The name is the one the print letters, as two readings give it alike and as the record quotes it.
            ['two readings that differ', withNote(KIND, note => { note.readings[1] = 'WILSONS BITTERM.' }), say('the two readings of the lettered name differ')],
            ['one reading', withNote(KIND, note => { note.readings.pop() }), say('"readings", the print\'s lettering of the name as each of two readers read it: two readings')],
            ['a name that the record does not quote as read on the plate', withNote(KIND, (note, plate) => { plate.read.name = [{ on: 'plate', words: 'PLATE 12.' }] }),
                say('"read.name" quotes no lettering of the plate \\("on": "plate"\\) that holds \'Wilsons Bittern\'')],
            // One note on how the plate's name is tied, and nothing typed into it.
            ['the kind beside the kind for a tie through a list', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-list'])) },
                say('one note on how the plate\'s name is tied: beside "name-tie-list" this note is left out')],
            ['the kind beside the kind for a book\'s name that another file\'s page ties', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-book-other-file'])) },
                say('one note on how the plate\'s name is tied: beside "name-tie-book-other-file" this note is left out')],
            ['the kind beside the name the plate prints', withNote(KIND, (note, plate) => { plate.printedName = 'Wilsons Bittern' }), say('the credit says one thing of the plate\'s name: this note, which says what ties the name, or "printedName", and not both')],
            ['a sentence typed into the note', withNote(KIND, note => { note.sentence = 'The lark is the pipit.' }), say('the kind, "name", "readings" and "quotes", and nothing else')],
            ['the kind twice in a record', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES[KIND])) }, /"notes": one note of a kind/],
        ])
    })
    // On a file of Wikimedia Commons the kind is refused: a category of such a file's own page is the other kind's.
    const id = foundByName.find(key => key in plates && !everything[key].notes && !everything[key].printedName && !everything[key].nameOfAnother)
    assert.ok(id, 'no file of the pack to try the kind on')
    const onAFile = await runImport(changed(id, plate => {
        plate.read.name = [{ on: 'plate', words: 'WILSONS BITTERN.' }]
        plate.notes = [{ kind: KIND, name: 'Wilsons Bittern', readings: ['WILSONS BITTERN.', 'WILSONS BITTERN.'],
            quotes: [{ in: MADE_UP_OTHER_FILE, field: 'Source', words: 'Source book page' }, { in: MADE_UP_OTHER_FILE, field: 'category', words: everything[id].scientific }] }]
    }), { mode: [] })
    assert.notEqual(onAFile.code, 0, 'the kind on a file of Wikimedia Commons: the import took it')
    assert.match(onAFile.stderr, say('the note is for a leaf of a book at the Internet Archive, which another page can show a picture of; a file of Wikimedia Commons that only a category of its own page ties has the note "name-tie-category"'))
})

// The second form of the kind for a maker's line of which nothing could be read (answered on 14 December 2026). The
// kind's sentence says that the credit names the one its page gives. A print can have two small lines under its
// picture: the one that names who drew it was read, and the credit names that one; the other, where such a print
// names who engraved it or put it on stone, could not be read for certain. The note then says whose line that is
// ("craft") and quotes no page, and the credit says that the name in it is not given and that it names only the one
// who drew the plate. Such a plate stands on a ground that does not rest on its makers: a maker whose name was not
// read cannot be counted. Shown on the made-up plate that stands on its year and its place.
test('a note says that the line of who engraved a print could not be read, beside the line that names who drew it', needsPython, async () => {
    const KIND = 'maker-line-unread'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const READINGS = ['a faint line of three words, of which no name could be read', 'a faint line whose first word could not be read for certain']
    const beside = (change = () => {}) => plate => {
        plate.read.artist = [{ on: 'plate', words: 'Ben Example del.' }]
        plate.notes = [{ kind: KIND, where: 'under the picture at the right', readings: [...READINGS], craft: 'engraver' }]
        change(plate.notes[0], plate)
    }
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has whose line it is and no role.
        const taken = await tried(beside())
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits[MADE_UP_ID].notes, [{ kind: KIND, craft: 'engraver' }])
        assert.deepEqual(noteCredit({ kind: KIND, where: 'under the picture at the right', readings: READINGS, craft: 'engraver' }, MADE_UP_FACTS_RECORD), taken.written.credits[MADE_UP_ID].notes[0])
        // The line of who put the print on stone, beside a line that says who painted it.
        const onStone = await tried(beside((note, plate) => { note.craft = 'lithographer'; plate.read.artist = [{ on: 'plate', words: 'Ben Example pinx.' }] }))
        assert.equal(onStone.code, 0, onStone.stderr)
        assert.deepEqual(onStone.written.credits[MADE_UP_ID].notes, [{ kind: KIND, craft: 'lithographer' }])
        await refused([
            // The line that names who drew the plate was read, and the credit names that one.
            ['a record that quotes no line of the print', beside((note, plate) => { plate.read.artist = [{ field: 'creator', words: 'Example, Ben, 1874-1927' }] }),
                say('the record quotes no line of the print that says who drew it \\("read.artist", "on": "plate", with a word such as del\\. or pinx\\.\\): the note\'s second form \\("craft"\\) is for a print whose line on who drew it was read; where no line of a maker was read, the note is in its first form')],
            ['a record whose line of the print says who put it on stone', beside((note, plate) => { plate.read.artist = [{ on: 'plate', words: 'Ben Example lith.' }] }),
                say('the record quotes no line of the print that says who drew it')],
            ['a credit that names another than the one the print letters as having drawn it', beside((note, plate) => { plate.read.artist = [{ on: 'plate', words: 'J. Sample del.' }] }),
                say('the credit names Ben Example, and the line of the print that the record quotes for who drew it \\(.+\\) does not: the note\'s second form \\("craft"\\) is for a credit that names the one the print letters as having drawn the plate')],
            // Whose line it is: the engraver's or the lithographer's.
            ['a line of another kind', beside(note => { note.craft = 'printer' }),
                say('"craft", whose line of the print could not be read \\(lithographer, engraver\\): the note\'s second form is for a line where such a print names who engraved it or put it on stone')],
            // No page is quoted: the credit's maker is the print's own.
            ['the form with what a page says', beside(note => { note.role = 'creator'; note.quotes = [{ field: 'creator', words: 'Example, Ben, 1874-1927' }] }),
                say('the note\'s second form \\("craft"\\) quotes no page and has no "role": the credit names the one the print letters, and the note says whose line could not be read')],
            // A name that was not read for certain is given nowhere.
            ['a name in a reading', beside(note => { note.readings[1] = 'perhaps Sample sculp' }),
                say('\'perhaps Sample sculp\' has a capital letter or a name of the credit: a reading says in plain words, small letters throughout, what the reader made of the line, and a name that was not read is not given, in a note either')],
            ['one reading', beside(note => { note.readings.pop() }), say('"readings", what each of two readers made of the line, in plain words: two readings')],
            ['no place', beside(note => { delete note.where }), say('"where", where on the print the line stands, in plain words')],
            ['the form beside the note for a line of which a piece was read', plate => { beside()(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['maker-unsure'])) },
                say('the record also has the note "maker-unsure", which is for a line of which both readers read a piece alike')],
            ['a sentence typed into the note', beside(note => { note.sentence = 'The engraver is not known.' }), say('the kind, "where", "readings" and "craft", and nothing else')],
        ])
    }, MADE_UP_FACTS_RECORD)
    // On a ground that rests on who made the plate the form is refused: everyone the print letters as its maker is counted
    // there, and a maker whose name was not read cannot be.
    await onTheMadeUpPlate(async ({ refused }) => {
        await refused([['the form on the ground of the artist\'s year', beside(),
            say('the print has a line of a maker whose name was not read, and the ground artist counts everyone the print letters as its maker: the note\'s second form is for a plate on another ground \\(.+\\) or under a licence alone')]])
    })
})

// A lettered name of which one word was not read for certain (answered on 14 December 2026). The print letters a name
// of two words under the bird. The first is the first word of the card's scientific name, as two readings give it
// alike; the second was not read for certain, and a credit gives no name that was not read for certain. So the note
// has the word that was read, the two readings of that word, and the words of the plate's own page that give the
// card's scientific name, as the record quotes them, and the credit says that a second word stands there and that it
// is not the second word of the card's name. The word that was not read for certain is given nowhere: not in the
// note, in any spelling, and not in what the record quotes as read on the plate. Shown on the made-up leaf of a book,
// whose record has a description.
test('a note gives the one word of a lettered name that was read for certain, and the word that was not is given nowhere', needsPython, async () => {
    const KIND = 'name-word-unsure'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const PAGE = 'Plate 12 shows the American Bittern (Botaurus lentiginosus) among reeds'
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has the word that was read and nothing of the other.
        const unsure = await tried(withNote(KIND))
        assert.equal(unsure.code, 0, unsure.stderr)
        assert.deepEqual(unsure.written.credits[MADE_UP_ID].notes, [{ kind: KIND, word: 'Botaurus' }])
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), unsure.written.credits[MADE_UP_ID].notes[0])
        // The print may letter the word in small letters, and a category may be quoted beside the field.
        const small = (note, plate) => { note.readings = ['Botaurus', 'Botaurus']; plate.read.name.find(entry => entry.on === 'plate').words = 'Botaurus' }
        assert.equal((await tried(withNote(KIND, small))).code, 0)
        const filed = (note, plate) => { const category = { field: 'category', words: 'Botaurus lentiginosus (illustrations)' }; note.quotes.push(category); plate.read.name.push({ ...category }) }
        assert.equal((await tried(withNote(KIND, filed))).code, 0)
        const lettering = words => (note, plate) => { plate.read.name.find(entry => entry.on === 'plate').words = words }
        const page = words => (note, plate) => { note.quotes[0].words = words; plate.read.name.find(entry => entry.field === 'description').words = words }
        await refused([
            // The word that was read is the first word of the card's scientific name.
            ['a read word that is not the first word of the card\'s scientific name', withNote(KIND, (note, plate) => { note.word = 'Ardea'; note.readings = ['ARDEA', 'ARDEA']; lettering('ARDEA')(note, plate) }),
                say('"word" is \'Ardea\', which is not Botaurus, the first word of the card\'s scientific name \\(Botaurus lentiginosus\\): the note is for a lettered name whose first word is the first word of the card\'s name')],
            ['the species word as the word that was read', withNote(KIND, (note, plate) => { note.word = 'lentiginosus'; note.readings = ['LENTIGINOSUS', 'LENTIGINOSUS']; lettering('LENTIGINOSUS')(note, plate) }),
                say('"word" is \'lentiginosus\', which is not Botaurus, the first word of the card\'s scientific name')],
            // The word that was not read for certain is given nowhere: not as the word, not in a reading, not in a
            // field of its own, and not in what the record quotes as read on the plate.
            ['a second word given as the word', withNote(KIND, note => { note.word = 'Botaurus minor' }),
                say('"word", the one word of the lettered name that was read for certain: one word; the word that was not read for certain is given nowhere, in a note either')],
            ['a second word given in the readings', withNote(KIND, note => { note.readings = ['BOTAURUS MINOR', 'BOTAURUS MINOR'] }),
                say('a reading holds more than one word \\(\'BOTAURUS MINOR\'\\): the note gives the one word that was read for certain, and the word that was not is given nowhere, in any spelling')],
            ['a second word given in one reading, with its doubted letter in brackets', withNote(KIND, note => { note.readings[1] = 'BOTAURUS [M]INOR' }), say('a reading holds more than one word \\(\'BOTAURUS \\[M\\]INOR\'\\)')],
            ['a second word in a field of its own', withNote(KIND, note => { note.second = 'minor' }),
                say('the kind, "word", "readings" and "quotes", and nothing else: the word that was not read for certain is given nowhere, in any spelling')],
            ['a second lettered word that the record quotes from the plate', withNote(KIND, lettering('BOTAURUS MINOR')),
                say('"read.name" quotes \'BOTAURUS MINOR\' as read on the plate \\("on": "plate"\\), which is more than one word: the record quotes the one word that was read for certain, and the word that was not is given nowhere')],
            // Two readings of the word, alike, and of the word the note gives, which the record quotes as read on the plate.
            ['two readings of the word that differ', withNote(KIND, note => { note.readings[1] = 'BOTAURIS' }),
                say('the two readings of the word differ \\(\'BOTAURUS\' and \'BOTAURIS\'\\): the note gives a word that two readers read alike')],
            ['one reading', withNote(KIND, note => { note.readings.pop() }), say('"readings", the word as each of two readers read it on the print: two readings')],
            ['two readings of another word than the note gives', withNote(KIND, note => { note.readings = ['ARDEA', 'ARDEA'] }), say('the two readings give \'ARDEA\', which is not the word the note gives \\(\'Botaurus\'\\)')],
            ['a word that the record does not quote as read on the plate', withNote(KIND, (note, plate) => { plate.read.name = plate.read.name.filter(entry => entry.on !== 'plate') }),
                say('"read.name" quotes no lettering of the plate \\("on": "plate"\\) that is the word the note gives \\(\'Botaurus\'\\): the word is one the record quotes as read on the plate')],
            // The page's own words give the card's scientific name, in a field that is no category, as the record quotes them.
            ['no quoted words of the page that hold the card\'s scientific name', withNote(KIND, page('Plate 12 shows the American Bittern among reeds')),
                say('no words quoted from a field of the plate\'s own page that is no category hold the card\'s scientific name \\(Botaurus lentiginosus\\): the credit says that the page of this plate gives it that name')],
            ['words of the page that hold only the beginning of the card\'s scientific name', withNote(KIND, page('Plate 12 shows Botaurus lentiginosusoides among reeds')),
                say('no words quoted from a field of the plate\'s own page that is no category hold the card\'s scientific name')],
            ['a category alone', withNote(KIND, (note, plate) => { note.quotes = [{ field: 'category', words: 'Botaurus lentiginosus (illustrations)' }]; plate.read.name.push({ ...note.quotes[0] }) }),
                say('no words quoted from a field of the plate\'s own page that is no category hold the card\'s scientific name')],
            ['words that the record does not quote', withNote(KIND, note => { note.quotes[0].words = 'The American Bittern (Botaurus lentiginosus)' }),
                say('the words quoted are words the record quotes under "read.name", field for field and word for word: the note rests on what the record quotes of the page')],
            ['words of another page', withNote(KIND, note => { note.quotes = [{ in: MADE_UP_BOOK_TEXT, words: PAGE }] }),
                say('the words quoted are of the plate\'s own page, each with its field \\("field"\\), and of no other page: the note says what the page of this plate gives')],
            ['nothing quoted', withNote(KIND, note => delete note.quotes), say('"quotes", the words of a fetched page the note rests on')],
            // A name that is tied in another way has a note on its tie, which gives the lettered name: the two do not stand together.
            ['the kind beside the kind for a tie through the plate\'s own page', plate => {
                withNote(KIND)(plate)
                plate.notes.push({ kind: 'name-tie-page', name: 'Botaurus minor', readings: ['BOTAURUS MINOR', 'BOTAURUS MINOR'], quotes: [{ field: 'description', words: PAGE }] })
            }, say('the record also has the note "name-tie-page", which says how a lettered name is tied: this note gives no lettered name, because one of its words was not read for certain, and the two do not stand together')],
            ['the kind beside the kind for a tie through the plate\'s own book', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-book'])) },
                say('the record also has the note "name-tie-book", which says how a lettered name is tied')],
            ['the kind twice in a record', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES[KIND])) }, /"notes": one note of a kind/],
        ])
    })
})

// A bird's age that rests on its plumage alone (answered on 12 December 2026: a plate that shows only the young bird is
// shown where its picture is good and its credit says what it shows). The note has the age, one word of the import's
// list; the print's lettering as two readings give it alike, which the record quotes as read on the plate; and the
// words of the plate's own page that name the bird. Neither the lettering nor those words have a word of an age: a
// print or a page that says the age needs no such note. It names no book and no feature of the plumage. Shown on the
// made-up leaf of a book, whose record has a description.
test('a note says that a bird\'s age rests on its plumage alone, where neither the print nor its page has a word of an age', needsPython, async () => {
    const KIND = 'age-from-plumage'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const source = read(script)
    assert.match(source, /^AGES = \('young',\)$/m, 'the ages a note can give')
    const ageWords = source.match(/^AGE_WORDS = \(([^)]*)\)$/ms)?.[1].match(/'[^']+'/g).map(word => word.slice(1, -1))
    for (const word of ['adult', 'ad', 'young', 'juvenile', 'juv', 'old', 'adulte', 'jeune', 'subadult', 'yearling', 'pull', 'jugendkleid']) assert.ok(ageWords.includes(word), `${word} is no word for an age to the import`)
    const agePhrases = source.match(/^AGE_PHRASES = \(([^)]*)\)$/ms)?.[1].match(/'[^']+'/g).map(word => word.slice(1, -1))
    for (const phrase of ['first year', 'first plumage']) assert.ok(agePhrases?.includes(phrase), `${phrase} are no words for an age to the import`)
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has the age.
        const young = await tried(withNote(KIND))
        assert.equal(young.code, 0, young.stderr)
        assert.deepEqual(young.written.credits[MADE_UP_ID].notes, [{ kind: KIND, age: 'young' }])
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), young.written.credits[MADE_UP_ID].notes[0])
        // The words of the page may name the bird by its English name alone.
        assert.equal((await tried(withNote(KIND, note => { note.quotes[0].words = 'Plate 12: the American Bittern' }))).code, 0)
        const lettering = words => (note, plate) => { note.readings = [words, words]; plate.read.name = [{ on: 'plate', words }] }
        await refused([
            // The print or the page says the age itself.
            ['a reading with "Adult" in it', withNote(KIND, lettering('Botaurus lentiginosus. Adult.')),
                say('the print\'s lettering holds \'adult\', a word for an age: the print says the bird\'s age itself, and the note is for a plate whose age nothing but the plumage tells')],
            ['a reading with the short word of an old print', withNote(KIND, lettering('BOTAURUS LENTIGINOSUS (juv.)')), say('the print\'s lettering holds \'juv\', a word for an age')],
            ['a reading with the French word', withNote(KIND, lettering('Le Butor d\'Amérique, jeune.')), say('the print\'s lettering holds \'jeune\', a word for an age')],
            ['quoted words of the page that hold "juvenile"', withNote(KIND, note => { note.quotes[0].words = 'Plate 12 shows a juvenile American Bittern (Botaurus lentiginosus)' }),
                say('the words quoted from the plate\'s own page hold \'juvenile\', a word for an age: the page says the bird\'s age itself, and the note is for a plate whose age nothing but the plumage tells')],
            // The readings may be a part of what the record quotes from the plate: a word for an age in what they leave out is the
            // print's all the same.
            ['a record that quotes "Adult" as read on the plate where the two readings leave it out', withNote(KIND, (note, plate) => { plate.read.name.push({ on: 'plate', words: 'Adult.' }) }),
                say('the record quotes \'adult\', a word for an age, as read on the plate \\("on": "plate"\\), whatever the two readings give: the print says the bird\'s age itself, and the note is for a plate whose age nothing but the plumage tells')],
            ['a record whose quoted lettering goes on with "Juv." after what the two readings give', withNote(KIND, (note, plate) => { plate.read.name = [{ on: 'plate', words: 'Botaurus lentiginosus. Juv.' }] }),
                say('the record quotes \'juv\', a word for an age, as read on the plate')],
            // More words by which a print or a page says an age, and two words that say it together.
            ...[['subadult', 'subadult'], ['a yearling', 'yearling'], ['first-year', 'first year'], ['pull.', 'pull'], ['Jugendkleid', 'jugendkleid'], ['in first plumage', 'first plumage']].map(([words, found]) =>
                [`quoted words of the page that hold "${words}"`, withNote(KIND, note => { note.quotes[0].words = `Plate 12: the American Bittern, ${words}` }),
                    say(`the words quoted from the plate\'s own page hold \'${found}\', a word for an age`)]),
            // Two readings that differ, one reading, and a lettering the record does not quote.
            ['two readings that differ', withNote(KIND, note => { note.readings[1] = 'Botaurus lentiginosus' }),
                say('the two readings of the print\'s lettering differ \\(\'Botaurus lentiginosus\\.\' and \'Botaurus lentiginosus\'\\): the note is for a lettering that two readers read alike')],
            ['one reading', withNote(KIND, note => { note.readings.pop() }), say('"readings", the print\'s lettering as each of two readers read it: two readings')],
            ['a lettering that the record does not quote as read on the plate', withNote(KIND, note => { note.readings = ['THE BITTERN.', 'THE BITTERN.'] }),
                say('the record quotes no lettering of the plate \\("on": "plate"\\) that is the lettering the two readings give \\(\'THE BITTERN\\.\'\\)')],
            // The age is one word of the list.
            ['an age that is no word of the list', withNote(KIND, note => { note.age = 'old' }), say('"age", what the plumage shows the bird to be, one of: young')],
            ['no age', withNote(KIND, note => delete note.age), say('"age", what the plumage shows the bird to be, one of: young')],
            // The words are the page's own, and name the bird.
            ['nothing quoted', withNote(KIND, note => delete note.quotes), say('"quotes", the words of a fetched page the note rests on')],
            ['words of a book on the adult\'s plumage', withNote(KIND, note => { note.quotes.push({ in: MADE_UP_BOOK_TEXT, words: 'The adult is almost uniform brown' }) }),
                say('the words quoted are of the plate\'s own page, each with its field \\("field"\\), and of no other page: a book\'s words on the plumage are not what the note rests on')],
            ['words of the page that do not name the bird', withNote(KIND, note => { note.quotes[0].words = 'Plate 12 shows a bird among reeds' }),
                say('no words quoted from the plate\'s own page name the card\'s bird \\(Botaurus lentiginosus or American Bittern\\)')],
            // No book and no feature of the plumage is named, and the kind stands once.
            ['a feature of the plumage typed into the note', withNote(KIND, note => { note.figure = 'two pale bands across the closed wing' }),
                say('the kind, "age", "readings" and "quotes", and nothing else: no book and no feature of the plumage is named')],
            ['the kind twice in a record', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES[KIND])) }, /"notes": one note of a kind/],
        ])
    })
})

// An older name on a print from a book that only the page of another file ties (answered on 14 December 2026). Nobody
// reviewed such a leaf's name by hand, so every step that ties the plate to its card's bird is quoted from a fetched
// page that is a row of the fetch table. "name" is the name the print letters, as two readings give it alike and as the
// record quotes it from the plate; "book" is the name the plate's own book gives the bird, in words quoted from a text
// of that book; and the words quoted from the page of ONE other file of Wikimedia Commons, each with its field, hold
// the book's name and the card's scientific name. The two spellings of the book's name are the same letter for
// letter, capitals aside, or differ in one thing alone, a last "i" against "ii": the note then gives the page's
// spelling too ("older"), and the credit both. The credit is given the three names. It is refused beside another note
// on a name's tie, on a file of Wikimedia Commons, where the lettering or the book's words hold a name of the card,
// where the two readings differ, where the page's words lack the card's scientific name or a name that is the
// book's, and where the other page is the plate's own or its book's. That the quoted words stand on the fetched
// pages, each field of the other page with its words, and that the pages are rows of the fetch table, is held by
// check-fetched.py and by the test of the fetch table. Shown on the made-up leaf of a book.
test('a note says that the page of one other file ties the name the plate\'s own book gives its bird, in one spelling or with a last i more, and every step is quoted', needsPython, async () => {
    const KIND = 'name-tie-book-other-file'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, and the credit has the lettered name and the book's.
        const alike = await tried(withNote(KIND))
        assert.equal(alike.code, 0, alike.stderr)
        assert.deepEqual(alike.written.credits[MADE_UP_ID].notes, [{ kind: KIND, name: 'Wilsons Bittern', book: 'Ardea minor' }])
        // A page that spells the book's name with a last "i" against "ii": the note gives the page's spelling, and the credit both.
        const spelled = note => { note.book = 'Ardea Wilsoni'; note.older = 'Ardea wilsonii'; note.quotes[0].words = 'PLATE 12. Wilson\'s Bittern, Ardea Wilsoni, Aud.'; note.quotes[1].words = 'Ardea wilsonii' }
        const withAnI = await tried(withNote(KIND, spelled))
        assert.equal(withAnI.code, 0, withAnI.stderr)
        assert.deepEqual(withAnI.written.credits[MADE_UP_ID].notes, [{ kind: KIND, name: 'Wilsons Bittern', book: 'Ardea Wilsoni', older: 'Ardea wilsonii' }])
        // The other way round: the book writes "ii" and the page a single "i".
        const shorter = await tried(withNote(KIND, note => { note.book = 'Ardea Wilsonii'; note.older = 'Ardea wilsoni'; note.quotes[0].words = 'Ardea Wilsonii, Aud.'; note.quotes[1].words = 'Ardea wilsoni' }))
        assert.equal(shorter.code, 0, shorter.stderr)
        // The test's own reading of a credit from a record says the same.
        assert.deepEqual(noteCredit(MADE_UP_NOTES[KIND]), alike.written.credits[MADE_UP_ID].notes[0])

        // And the rule can fail.
        await refused([
            ['words of the other page that lack the card\'s scientific name', withNote(KIND, note => { note.quotes[2].words = 'Botaurus stellaris' }),
                say('the words quoted from the page of the other file do not hold Botaurus lentiginosus, the card\'s scientific name: a tie to another name is no tie to the card\'s bird')],
            ['a book\'s name and a page\'s older name that differ by another letter than the last', withNote(KIND, note => { spelled(note); note.older = 'Ardea wilsonae'; note.quotes[1].words = 'Ardea wilsonae' }),
                say('"older" is \'Ardea wilsonae\', which differs from \'Ardea Wilsoni\', the name the book gives, by more than a last "i" against "ii": two names that differ by another letter are two names, and the tie is no tie')],
            ['a page\'s name that only begins as the book\'s does', withNote(KIND, note => { note.quotes[1].words = 'Ardea minoris' }),
                say('the words quoted from the page of the other file do not hold \'Ardea minor\' as a whole name: the page gives no name that is the book\'s letter for letter')],
            ['the page\'s spelling given where the two names are alike', withNote(KIND, note => { note.older = 'Ardea Minor' }),
                say('"older" is \'Ardea Minor\', which is the book\'s name letter for letter: leave the field out')],
            ['a page that shares one word with the book\'s name', withNote(KIND, note => { note.book = 'Ardea'; note.quotes[1].words = 'Ardea stellaris' }),
                say('"book" is \'Ardea\': the name the book gives the bird, a genus and one or two more words, and nothing else: a word that two names share ties nothing')],
            ['beside the kind for a tie through the plate\'s own book', plate => { withNote(KIND)(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['name-tie-book'])) },
                say('one note on how the plate\'s name is tied: beside "name-tie-book" this note is left out')],
            ['beside the name the plate prints', plate => { withNote(KIND)(plate); plate.printedName = 'Wilsons Bittern' },
                say('the credit says one thing of the plate\'s name: this note, which says what ties the name, or "printedName", and not both')],
            ['two readings of the lettered name that differ', withNote(KIND, note => { note.readings[1] = 'Wilson\'s Bittern' }),
                say('the two readings of the lettered name differ \\(\'Wilsons Bittern\' and "Wilson\'s Bittern"\\): the note is for a name that two readers read alike')],
            ['a lettered name that the record does not quote as read on the plate', plate => { withNote(KIND)(plate); plate.read.name = [{ on: 'plate', words: 'THE BITTERN' }] },
                say('"read\\.name" quotes no lettering of the plate \\("on": "plate"\\) that holds \'Wilsons Bittern\': the name the credit gives is a name the record quotes as read on the plate')],
            ['a print whose lettering holds the card\'s English name', plate => { withNote(KIND, note => { note.name = 'American Bittern'; note.readings = ['American Bittern', 'American Bittern'] })(plate); plate.read.name = [{ on: 'plate', words: 'American Bittern' }] },
                say('the print\'s lettering holds \'American Bittern\', a name of the card itself, and the note is for a print that letters another name than the card\'s: leave the note out')],
            ['words of the book that hold the card\'s scientific name', withNote(KIND, note => { note.quotes[0].words += ' Botaurus lentiginosus of later writers' }),
                say('the words quoted from the plate\'s own book hold \'Botaurus lentiginosus\', a name of the card itself: the book ties the plate, and the note is "name-tie-book" or is left out')],
            ['no words of the plate\'s own book', withNote(KIND, note => { note.quotes.shift() }),
                say('no words quoted from a text of the plate\'s own book \\("in": its address, a file of madeuphistoryofshorebirds at the Internet Archive\\)')],
            ['words of the book that lack the name the note says it gives', withNote(KIND, note => { note.quotes[0].words = 'PLATE 12. Wilson\'s Bittern.' }),
                say('no words quoted from the plate\'s own book hold \'Ardea minor\', the name the note says the book gives the bird')],
            ['the page of the plate\'s own leaf as the other file\'s', withNote(KIND, (note, plate) => { for (const quote of note.quotes.slice(1)) quote.in = plate.scan.page }),
                say('the words quoted from another page \\("in"\\) are of the page of ONE other file of Wikimedia Commons, and not of the plate\'s own page, of its book\'s page or of any other page')],
            ['the page of the plate\'s book as the other file\'s', withNote(KIND, (note, plate) => { for (const quote of note.quotes.slice(1)) quote.in = plate.source.page }),
                say('the words quoted from another page \\("in"\\) are of the page of ONE other file of Wikimedia Commons')],
            ['the pages of two other files', withNote(KIND, note => { note.quotes[2].in = 'https://commons.wikimedia.org/wiki/File:A_third_made-up_file.jpg' }),
                say('the words quoted from another page \\("in"\\) are of the page of ONE other file of Wikimedia Commons')],
            ['words of the other page without their field', withNote(KIND, note => { delete note.quotes[1].field }),
                say('the words quoted from the page of the other file are the words of fields of that page, each with its field \\("field"\\) beside the page\'s address \\("in"\\)')],
            // Which field holds which name: the two names stand in two fields of the other page, the field with the book's
            // name says by its own name that it gives an older name, and the field with the card's name does not.
            ['the two fields of the other page swapped', withNote(KIND, note => { [note.quotes[1].field, note.quotes[2].field] = [note.quotes[2].field, note.quotes[1].field] }),
                say('\'New Latin name\', the field of the other file\'s page that holds \'Ardea minor\', does not say that the name is an older one \\(as "Old Latin name" does\\): the credit says that the page gives that name as an older name of the bird, and a field that says no such thing does not say so')],
            ['one field of the other page that holds both names', withNote(KIND, note => { note.quotes.length = 2; note.quotes[1] = { in: MADE_UP_OTHER_FILE, field: 'Description', words: 'Ardea minor = Botaurus lentiginosus' } }),
                say('the field \'Description\' of the other file\'s page holds both \'Ardea minor\' and Botaurus lentiginosus: the note quotes two fields of that page, one that gives the book\'s name as an older name and another that gives the card\'s scientific name, and one field that has both does not say which of the two is the older')],
            ['the book\'s name in a field that does not say that it gives an older name', withNote(KIND, note => { note.quotes[1].field = 'Description' }),
                say('\'Description\', the field of the other file\'s page that holds \'Ardea minor\', does not say that the name is an older one')],
            ['the card\'s scientific name in a field that gives an older name', withNote(KIND, note => { note.quotes[2].field = 'Former Latin name' }),
                say('\'Former Latin name\', the field of the other file\'s page that holds Botaurus lentiginosus, the card\'s scientific name, gives an older name: the page then says that the card\'s name is an old one, and not that the book\'s name is an older name of the card\'s bird')],
            ['a sentence typed into the note', withNote(KIND, note => { note.sentence = 'The two files show one plate.' }),
                say('the kind, "name" \\(or, for a plate that letters no name of a bird, "number", with "machine" where the book\'s text has the number with one other letter\\), "readings", "book", "quotes" and, where the page of the other file spells the book\'s name with a last "i" against "ii", "older", and nothing else')],
        ])
    })
    // The kind is for a leaf of a book: on a file of Wikimedia Commons it is refused.
    const id = foundByName.find(key => key in plates && !everything[key].notes && !everything[key].printedName && !everything[key].nameOfAnother)
    assert.ok(id, 'no file of the pack to try the kind on')
    const onAFile = await runImport(changed(id, plate => { plate.read.name = [...(plate.read.name ?? []), { on: 'plate', words: 'Wilsons Bittern' }]; plate.notes = [structuredClone(MADE_UP_NOTES[KIND])] }), { mode: [] })
    assert.notEqual(onAFile.code, 0, 'the kind on a file of Wikimedia Commons: the import took it')
    assert.match(onAFile.stderr, say('the note is for a leaf of a book at the Internet Archive, whose own book names the bird; a file of Wikimedia Commons is tied by its own page \\("name-tie-page", "name-tie-category"\\) or by one other page \\("name-tie-page-name", "name-tie-other-file"\\)'))
})

// The same kind in its second form (answered on 14 December 2026), for a leaf that letters no name of a bird, only its
// number. The note holds the plate's number in the print's own words, as two readings give it alike and the record
// quotes it from the plate, in the place of a lettered name; the words quoted from the plate's own book hold that
// number beside the name the book gives the bird, letter for letter, or with ONE letter that is no letter of a Roman
// number in the place of one (what a machine made of a worn letter), and the note then holds the number as the text
// has it too; and the page of the one other file is quoted by its two fields or by one passage of its own text that
// holds the book's name and the card's scientific name. The credit is given the number and the book's name. The
// import refuses a number that differs by a letter of a Roman number or by two letters, a number that the readings or
// the record's quote from the plate do not hold, a print whose lettering holds a word of the book's name, a passage
// that lacks one of the two names, and a passage on a print that letters a name. Shown on the made-up leaf of a book.
test('a note ties a leaf that letters only its number through the words of its own book and the page of one other file', needsPython, async () => {
    const KIND = 'name-tie-book-other-file'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const PASSAGE = { in: MADE_UP_OTHER_FILE, passage: true, words: 'Ardea minor. Wilson\'s Bittern. (Modern nomenclature, Botaurus lentiginosus, American Bittern)' }
    // The made-up book's words hold "Bittern", one word of the card's English name, and not that name: the refusal of
    // a book that names the card's bird asks for the name whole, as in the first form.
    const byNumber = (change = () => {}) => withNote(KIND, (note, plate) => {
        delete note.name
        note.number = 'Plate XII'
        note.readings = ['Birds. Plate XII', 'Birds. Plate XII']
        note.quotes[0].words = 'PLATE XII. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.'
        plate.read.name = [{ on: 'plate', words: 'Birds. Plate XII' }]
        change(note, plate)
    })
    const onePassage = note => { note.quotes.splice(1, 2, structuredClone(PASSAGE)) }
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form it passes, by the two fields of the other page and by one passage of it, and the credit has the number and the book's name.
        const byFields = await tried(byNumber())
        assert.equal(byFields.code, 0, byFields.stderr)
        assert.deepEqual(byFields.written.credits[MADE_UP_ID].notes, [{ kind: KIND, number: 'Plate XII', book: 'Ardea minor' }])
        const byPassage = await tried(byNumber(onePassage))
        assert.equal(byPassage.code, 0, byPassage.stderr)
        assert.deepEqual(byPassage.written.credits[MADE_UP_ID].notes, [{ kind: KIND, number: 'Plate XII', book: 'Ardea minor' }])
        // A text that a machine read has one letter that is no letter of a Roman number in the place of one: the note holds both, and the credit the print's.
        const worn = await tried(byNumber(note => { onePassage(note); note.quotes[0].words = 'PLATE XIY. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.'; note.machine = 'PLATE XIY' }))
        assert.equal(worn.code, 0, worn.stderr)
        assert.deepEqual(worn.written.credits[MADE_UP_ID].notes, [{ kind: KIND, number: 'Plate XII', book: 'Ardea minor' }])
        // A page that spells the book's name with a last "i" against "ii", in a passage.
        const spelled = await tried(byNumber(note => { onePassage(note); note.book = 'Ardea Wilsoni'; note.older = 'Ardea wilsonii'; note.quotes[0].words = 'PLATE XII. Ardea Wilsoni, Aud.'; note.quotes[1].words = 'Ardea wilsonii. (Modern nomenclature, Botaurus lentiginosus)' }))
        assert.equal(spelled.code, 0, spelled.stderr)
        assert.deepEqual(spelled.written.credits[MADE_UP_ID].notes, [{ kind: KIND, number: 'Plate XII', book: 'Ardea Wilsoni', older: 'Ardea wilsonii' }])
        // The test's own reading of a credit from a record says the same.
        const asRecorded = structuredClone(MADE_UP_NOTES[KIND]); delete asRecorded.name; asRecorded.number = 'Plate XII'
        assert.deepEqual(noteCredit(asRecorded), byFields.written.credits[MADE_UP_ID].notes[0])

        // And the form can fail.
        await refused([
            ['a passage of the other page without the card\'s scientific name', byNumber(note => { onePassage(note); note.quotes[1].words = 'Ardea minor. Wilson\'s Bittern.' }),
                say('the passage quoted from the page of the other file does not hold \'Botaurus lentiginosus\' as a whole name: one passage of that page holds the name the book gives the bird and the card\'s scientific name, or it ties nothing')],
            ['a passage of the other page without the name the book gives', byNumber(note => { onePassage(note); note.quotes[1].words = 'Ardea stellaris. (Modern nomenclature, Botaurus lentiginosus)' }),
                say('the passage quoted from the page of the other file does not hold \'Ardea minor\' as a whole name')],
            ['words of the book with a number that differs by a letter of a Roman number', byNumber(note => { note.quotes[0].words = 'PLATE XIV. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.' }),
                say('the words quoted from the plate\'s own book that hold \'Ardea minor\' do not hold the plate\'s number \'Plate XII\', letter for letter or with ONE letter that is no letter of a Roman number in the place of one: the number is what ties the leaf to the book\'s words, and a number that differs by a letter of a Roman number is another plate\'s')],
            ['words of the book with a number that differs by two letters', byNumber(note => { note.quotes[0].words = 'PLATE XYY. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.' }),
                say('the words quoted from the plate\'s own book that hold \'Ardea minor\' do not hold the plate\'s number \'Plate XII\'')],
            ['words of the book without a number', byNumber(note => { note.quotes[0].words = 'Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.' }),
                say('the words quoted from the plate\'s own book that hold \'Ardea minor\' do not hold the plate\'s number \'Plate XII\'')],
            // The words that name the bird are one entry of the book, with one plate: a quote that runs over two entries can
            // hold the number of the entry before beside the name of the next.
            ['words of the book with two plate numbers, the print\'s the entry\'s before', byNumber(note => { note.quotes[0].words = 'PLATE XII. The Least Bittern. PLATE XIII. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.' }),
                say('the words quoted from the plate\'s own book that hold \'Ardea minor\' hold more than one plate number \\(\'PLATE XII\' and \'PLATE XIII\'\\): the note quotes the one entry that names the bird with its plate, and the number of the entry before or after it ties nothing')],
            ['words of the book with two plate numbers, one of them as a machine read it', byNumber(note => { note.quotes[0].words = 'PLATE XIY. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn. PLATE XIII. The Least Bittern.'; note.machine = 'PLATE XIY' }),
                say('the words quoted from the plate\'s own book that hold \'Ardea minor\' hold more than one plate number \\(\'PLATE XIY\' and \'PLATE XIII\'\\)')],
            ['a number that the text has with one other letter, and the note without it', byNumber(note => { note.quotes[0].words = 'PLATE XIY. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.' }),
                say('the words quoted from the plate\'s own book have the plate\'s number as \'PLATE XIY\', with one letter that is no letter of a Roman number: the note holds both as they stand, "number" and "machine": \'PLATE XIY\'')],
            ['the number as the text has it, given where the text has the print\'s', byNumber(note => { note.machine = 'PLATE XII' }),
                say('"machine" is \'PLATE XII\', and the words quoted from the plate\'s own book have the plate\'s number letter for letter: leave the field out')],
            ['a print whose lettering holds a word of the book\'s name', byNumber((note, plate) => { note.readings = ['Ardea. Plate XII', 'Ardea. Plate XII']; plate.read.name = [{ on: 'plate', words: 'Ardea. Plate XII' }] }),
                say('the print\'s lettering holds \'ardea\', a word of \'Ardea minor\', the name the book gives the bird: a print that letters that name has "name" and not "number"')],
            ['two readings of the number that differ', byNumber(note => { note.readings[1] = 'Birds. Plate XIII' }),
                say('the two readings of the plate\'s number differ \\(\'Birds\\. Plate XII\' and \'Birds\\. Plate XIII\'\\): the note is for a number that two readers read alike')],
            ['a number that the record does not quote as read on the plate', byNumber((note, plate) => { plate.read.name = [{ on: 'plate', words: 'Birds.' }] }),
                say('"read\\.name" quotes no lettering of the plate \\("on": "plate"\\) that holds \'Plate XII\': the number the credit gives is one the record quotes as read on the plate')],
            ['a number that is no Roman number', byNumber(note => { note.number = 'Plate 12' }),
                say('"number" is \'Plate 12\': the plate\'s number in the words the print letters it in, which end with a Roman number \\("Plate XXXV"\\)')],
            ['a name and a number', byNumber(note => { note.name = 'Wilsons Bittern' }),
                say('the note has "name", the name the print letters for its bird, or "number", the number of a plate that letters no name of a bird, and not both')],
            ['a print whose lettering holds the card\'s English name', byNumber((note, plate) => { note.readings = ['American Bittern. Plate XII', 'American Bittern. Plate XII']; plate.read.name = [{ on: 'plate', words: 'American Bittern. Plate XII' }] }),
                say('the print\'s lettering holds \'American Bittern\', a name of the card itself, and the note is for a print that letters no name of a bird: leave the note out')],
            ['a passage beside a field of the other page', byNumber(note => { note.quotes.push(structuredClone(PASSAGE)) }),
                say('the page of the other file is quoted by ONE passage of its own text \\("passage": true, and no "field"\\), which holds both names, or by its two fields, and not by both')],
            ['a passage on a print that letters a name', withNote(KIND, note => { note.quotes.splice(1, 2, structuredClone(PASSAGE)) }),
                say('"passage" is for a note with "number": a print that letters a name is tied by the two fields of the other file\'s page')],
            ['a sentence typed into the note', byNumber(note => { note.sentence = 'The two files show one plate.' }),
                say('the kind, "name" \\(or, for a plate that letters no name of a bird, "number", with "machine" where the book\'s text has the number with one other letter\\), "readings", "book", "quotes"')],
        ])
    })
})

// A maker whom the print letters and the credit does not name (answered on 14 December 2026). The print letters, in a
// line that two readings give alike, somebody who had a hand in the plate; no fetched page names that one; and the credit
// names the one the plate's page gives. The note holds the line as each reading gives it, what the line's word says that
// one did, and the page's words for the one the credit names, as the record quotes them for its artist. The credit is
// given the line and what was done. The kind is for a plate whose ground does not rest on who made it or on when they
// died: the ground "artist" counts everyone a print letters as its maker (the test of the Emu's plate says so). Shown on
// the made-up plate that stands on its year and its place.
test('a note says that the print letters a maker whom the credit does not name, on a ground that does not rest on who made the plate', needsPython, async () => {
    const lettered = { kind: 'maker-lettered-not-named', readings: ['Carl Sample sc.', 'Carl Sample sc.'], did: 'engraver', quotes: [{ field: 'creator', words: 'Example, Ben, 1874-1927' }] }
    const withIt = (change = () => {}) => plate => { plate.notes = [structuredClone(lettered)]; change(plate.notes[0], plate) }
    // The words in which a print says who did what are the import's, and the check of the fetched files has the same.
    const source = read(script), checker = read('scripts/plates/check-fetched.py')
    const crafts = text => [...text.replace(/\s+/g, ' ').matchAll(/'([a-z]+)'/g)].map(([, word]) => word)
    assert.deepEqual(crafts(checker.match(/^MAKER_WORDS = \(([^)]*)\)/m)[1]), crafts(source.match(/^LETTERED_CRAFT = \(([^)]*)\)/m)[1]),
        'scripts/plates/check-fetched.py: the print\'s words for who did what are the import\'s')
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        const taken = await tried(withIt())
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits, { [MADE_UP_ID]: { ...MADE_UP_FACTS_CREDIT, notes: [{ kind: 'maker-lettered-not-named', line: 'Carl Sample sc.', did: 'engraver' }] } })
        assert.deepEqual(noteCredit(lettered, MADE_UP_FACTS_RECORD), taken.written.credits[MADE_UP_ID].notes[0])
        // A line with two of the print's words for who made it may say either of what they say; and the kind stands
        // beside a line that was not read for certain where that is another line of the print: the one of who drew it.
        const [both, beside] = await Promise.all([
            tried(withIt(note => { note.readings = ['Carl Sample del. et lith.', 'Carl Sample del. et lith.']; note.did = 'lithographer' })),
            tried(withIt((note, plate) => { plate.notes.unshift({ kind: 'maker-unsure', readings: [['del.', 'sc.'], ['del.', 'sc.']], role: 'creator', quotes: [{ field: 'creator', words: 'Example, Ben, 1874-1927' }] }) })),
        ])
        assert.equal(both.code, 0, both.stderr)
        assert.equal(beside.code, 0, beside.stderr)
        assert.deepEqual(beside.written.credits[MADE_UP_ID].notes, [{ kind: 'maker-unsure', role: 'creator' }, { kind: 'maker-lettered-not-named', line: 'Carl Sample sc.', did: 'engraver' }])
        // And the rule can fail.
        await refused([
            ['the kind on a plate whose ground is the artist\'s', withIt((note, plate) => { Object.assign(plate, structuredClone(MADE_UP_RECORD)); plate.read.artist = [{ field: 'creator', words: 'Example, Ann, 1815-1890' }]; plate.evidence.names = 'one'; plate.notes = [{ ...structuredClone(lettered), quotes: [{ field: 'creator', words: 'Example, Ann, 1815-1890' }] }] }),
                /"notes" \(maker-lettered-not-named\): the ground "artist" rests on who made the plate and on when they died, and counts everyone the print letters as its maker: a plate that letters a maker whom no page names does not stand on it/],
            ['the kind on the ground of the two years', withIt((note, plate) => { Object.assign(plate, structuredClone(MADE_UP_1955_RECORD)); plate.notes = [{ ...structuredClone(lettered), quotes: structuredClone(MADE_UP_1955_RECORD.read.artist.filter(entry => 'field' in entry)).map(({ field, words }) => ({ field, words })) }] }),
                /"notes" \(maker-lettered-not-named\): the ground "died-by-1955" rests on who made the plate and on when they died/],
            ['two readings that differ in a letter of the name', withIt(note => { note.readings[1] = 'Carl Simple sc.' }),
                /"notes" \(maker-lettered-not-named\): the two readings differ \('Carl Sample sc\.' and 'Carl Simple sc\.'\): the note is for a line that two readers read alike; a line that was not read for certain has the note "maker-unsure", and no name from it is given/],
            ['a reading without a word for who made it', withIt(note => { note.readings = ['Carl Sample', 'Carl Sample'] }),
                /"notes" \(maker-lettered-not-named\): 'Carl Sample' holds none of the print's words for who made it \(del\., pinx\., lith\., sc\., fec\.\): the note is for a line of the print that says who made the plate/],
            ['a line without a name', withIt(note => { note.readings = ['del. et sc.', 'del. et sc.'] }),
                /"notes" \(maker-lettered-not-named\): 'del\. et sc\.' holds no name: the note is for a maker whom the print letters by name/],
            ['one reading', withIt(note => { note.readings = ['Carl Sample sc.'] }),
                /"notes" \(maker-lettered-not-named\): "readings", the print's line on that maker as each of two readers read it: two readings/],
            ['a line of the one the credit names', withIt(note => { note.readings = ['Ben Example sc.', 'Ben Example sc.'] }),
                /"notes" \(maker-lettered-not-named\): the credit names Ben Example, whom the line 'Ben Example sc\.' letters: the note is for a maker whom the credit does not name, and is left out/],
            ['what the line\'s word does not say', withIt(note => { note.did = 'lithographer' }),
                /"notes" \(maker-lettered-not-named\): "did", what the line's word says the lettered one did: engraver, by 'Carl Sample sc\.'/],
            ['words that the record does not quote for its artist', withIt(note => { note.quotes = [{ field: 'title', words: 'A made-up book of marsh birds' }] }),
                /"notes" \(maker-lettered-not-named\): the words quoted are not words the record quotes of the plate's own page for its artist \("read\.artist", with their field\): the note quotes whom the credit names as the record does/],
            ['no words of the page', withIt(note => { delete note.quotes }),
                /"notes" \(maker-lettered-not-named\): /],
            ['the kind beside a line that was not read for certain, where that is this line', withIt((note, plate) => { plate.notes.unshift({ kind: 'maker-unsure', readings: [['sc.'], ['sc.']], role: 'creator', quotes: [{ field: 'creator', words: 'Example, Ben, 1874-1927' }] }) }),
                /"notes" \(maker-lettered-not-named\): the record also has the note "maker-unsure", whose readings hold no word for who made the plate but this line's: one line of a print is read for certain or it is not/],
            ['the kind beside the note that no maker\'s line was found', withIt((note, plate) => { plate.notes.push({ kind: 'maker-not-lettered', readings: ['a caption and no line of a maker', 'a caption and no signature'], role: 'creator', quotes: [{ field: 'creator', words: 'Example, Ben, 1874-1927' }] }) }),
                /"notes" \(maker-lettered-not-named\): the record also has the note "maker-not-lettered", which says that no line of a maker was read on the print: this note is for a line that two readers read alike/],
            ['a sentence typed into the note', withIt(note => { note.sentence = 'The engraver is not known.' }),
                /"notes" \(maker-lettered-not-named\): the kind, "readings", "did" and "quotes", and nothing else/],
        ])
    }, MADE_UP_FACTS_RECORD)
    // What check-fetched.py makes of the note: the plate's own fetched page does not name the lettered maker. Shown
    // on a folder the test makes, with the record of a made-up book.
    const folder = mkdtempSync(join(tmpdir(), 'plates-lettered-'))
    try {
        mkdirSync(join(folder, 'files'))
        const check = fields => {
            const page = Buffer.from(JSON.stringify({ metadata: fields })), rendition = Buffer.from('the picture of a leaf')
            const plate = structuredClone(MADE_UP_FACTS_RECORD)
            plate.fetched.page.sha256 = sha256(page); plate.fetched.rendition.sha256 = sha256(rendition); plate.notes = [structuredClone(lettered)]
            const files = [['-', 'book', plate.fetched.page.address, page], [MADE_UP_ID, 'rendition', plate.fetched.rendition.address, rendition]]
            files.forEach(([, , , data], at) => writeFileSync(join(folder, `files/${at}`), data))
            writeFileSync(join(folder, 'fetched.tsv'), ['card_id\twhat\taddress\tlog_time_utc\tbytes\tsha256',
                ...files.map(([card, what, address, data]) => [card, what, address, '2026-12-12T00:00:00Z', data.length, sha256(data)].join('\t')), ''].join('\n'))
            writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [MADE_UP_ID]: plate } }))
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {} }))
            return spawnSync(python, ['scripts/plates/check-fetched.py', join(folder, 'files'), '--records', join(folder, 'records.json'),
                '--decisions', join(folder, 'decisions.json'), '--table', join(folder, 'fetched.tsv')], { cwd: root, encoding: 'utf8' })
        }
        const fields = { creator: 'Example, Ben, 1874-1927', title: 'A made-up book of marsh birds', date: '1918', contributor: 'Example Town Library', publisher: 'Washington, D.C. : Example Society' }
        const silent = check(fields)
        assert.equal(silent.status, 0, silent.stderr)
        assert.match(silent.stdout, / 1 pages of plates that letter a maker whom the credit does not name do not name that maker\.$/m)
        // And the check can fail: the record of the book names the engraver.
        const named = check({ ...fields, description: 'With plates engraved by Carl Sample.' })
        assert.notEqual(named.status, 0, 'a fetched page that names the lettered maker went unnoticed')
        assert.match(named.stderr, new RegExp(`^${MADE_UP_ID} notes \\(maker-lettered-not-named\\): the fetched page names Carl Sample, whom the note says no fetched page names: `, 'm'))
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// The card of a race may show a plate of its species (answered on 13 December 2026), where the credit says what is
// known and what is not. The card's bird is a race: its scientific name has three words. The print shows the species and
// letters the species alone, and neither the print nor its book says which race was drawn. The note holds the name the
// print letters, as each of two readings gives it, and nothing else; the credit is given the name of the species, the
// first two words of the card's scientific name. Shown on a made-up plate of a card that is a race: the made-up plate
// that stands on its year and its place, as the Greater Snow Goose's.
const RACE_CARD = { id: '481', bird: 'Greater Snow Goose', scientific: 'Anser caerulescens atlanticus', species: 'Anser caerulescens' }
test('a note says that the print letters the species alone on the card of a race, and that which race was painted is not known', needsPython, async () => {
    const card = [...json('src/assets/data/master.json'), ...json('src/assets/data/hummingbirds.json')].find(found => String(found.id) === RACE_CARD.id)
    assert.deepEqual([card['Common name'], card['Scientific name']], [RACE_CARD.bird, RACE_CARD.scientific], 'the card the test makes its plate up for')
    const lettering = 'ANSER CÆRULESCENS. Linn.'
    const raced = { kind: 'race-not-told', readings: [lettering, lettering] }
    const pictures = mkdtempSync(join(tmpdir(), 'plates-race-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${RACE_CARD.id}.webp`), picture)
        const whole = { ...structuredClone(MADE_UP_FACTS_RECORD), bird: RACE_CARD.bird, scientific: RACE_CARD.scientific, picture: { bytes: picture.length, sha256: sha256(picture) } }
        whole.read.name = [{ on: 'plate', words: lettering }]
        const tried = (change = () => {}, id = RACE_CARD.id) => {
            const plate = structuredClone(whole); plate.notes = [structuredClone(raced)]; change(plate.notes[0], plate)
            return runImport({ [id]: plate }, { pictures, mode: [] })
        }
        const taken = await tried()
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits[RACE_CARD.id].notes, [{ kind: 'race-not-told', name: RACE_CARD.species }])
        assert.deepEqual(noteCredit(raced, whole), taken.written.credits[RACE_CARD.id].notes[0])
        // The lettering may go on after the name, with the one who named the species, and may be in small letters.
        const small = await tried((note, plate) => { note.readings = ['Anser caerulescens', 'Anser caerulescens']; plate.read.name = [{ on: 'plate', words: 'Anser caerulescens' }] })
        assert.equal(small.code, 0, small.stderr)
        // And the rule can fail.
        const refused = async list => {
            const runs = await Promise.all(list.map(([, change, , id]) => tried(change, id)))
            list.forEach(([what, , message], at) => {
                assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
                assert.match(runs[at].stderr, message, what)
            })
        }
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), picture)
        await refused([
            ['the kind on a card that is no race', (note, plate) => { plate.bird = MADE_UP_FACTS_RECORD.bird; plate.scientific = MADE_UP_FACTS_RECORD.scientific; plate.read.name = structuredClone(MADE_UP_FACTS_RECORD.read.name) },
                /"notes" \(race-not-told\): the card's scientific name is 'Botaurus lentiginosus', which has 2 words: the note is for the card of a race, whose scientific name has three/, MADE_UP_ID],
            ['a lettered name of another species', (note, plate) => { note.readings = ['ANSER HYPERBOREUS. Pall.', 'ANSER HYPERBOREUS. Pall.']; plate.read.name = [{ on: 'plate', words: 'ANSER HYPERBOREUS. Pall.' }] },
                /"notes" \(race-not-told\): the print letters 'ANSER HYPERBOREUS\. Pall\.', which does not begin with Anser caerulescens, the first two words of the card's scientific name: the note is for a print that letters the name of the card's own species; a print that letters another name has a note on how that name is tied/],
            ['a print that letters the race', (note, plate) => { note.readings = ['Anser caerulescens atlanticus', 'Anser caerulescens atlanticus']; plate.read.name = [{ on: 'plate', words: 'Anser caerulescens atlanticus' }] },
                /"notes" \(race-not-told\): the print letters 'Anser caerulescens atlanticus', which holds atlanticus, the word of the card's race: the note is for a print that letters the species alone, and is left out/],
            ['two readings that differ', note => { note.readings[1] = 'ANSER CÆRULESCENS. Lath.' },
                /"notes" \(race-not-told\): the two readings differ \('ANSER CÆRULESCENS\. Linn\.' and 'ANSER CÆRULESCENS\. Lath\.'\): the note is for a name that two readers read alike/],
            ['one reading', note => { note.readings = [lettering] },
                /"notes" \(race-not-told\): "readings", the name the print letters as each of two readers read it: two readings/],
            ['a name that the record does not quote as read on the plate', (note, plate) => { plate.read.name = [{ on: 'plate', words: 'The Snow Goose' }] },
                /"notes" \(race-not-told\): "read\.name" quotes no lettering of the plate \("on": "plate"\) that holds 'ANSER CÆRULESCENS\. Linn\.': the name the note gives is a name the record quotes as read on the plate/],
            ['the kind beside a note on how a name is tied', (note, plate) => { plate.notes.push({ kind: 'name-tie-book', name: 'Anser hyperboreus', readings: ['Anser hyperboreus', 'Anser hyperboreus'], quotes: [{ in: plate.fetched.page.address, words: 'Anser hyperboreus, the Snow Goose (Anser caerulescens atlanticus)' }] }) },
                /"notes" \(race-not-told\): the record also has the note "name-tie-book", which says how another name than the card's is tied: this note is for a print that letters the name of the card's own species, and the two do not stand together/],
            ['a field that the form does not name', note => { note.name = 'Anser caerulescens' },
                /"notes" \(race-not-told\): the kind and "readings", and nothing else/],
            ['a sentence typed into the note', note => { note.sentence = 'Which race this is, nobody knows.' },
                /"notes" \(race-not-told\): the kind and "readings", and nothing else/],
        ])
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// The kind's second form (answered on 14 December 2026): the card of a race whose print letters the species alone
// under an older name of the species. The note holds that name beside the two readings, and quotes the words of the
// page Wikispecies has for the SPECIES that list it, as a whole name; the credit is given the species' name of today
// and the older name. A page of the race is quoted nowhere, because no fetched page gives it. Shown on the same
// made-up plate, of the Greater Snow Goose's card, whose print would letter Anser hyperboreus.
test('a note says that the print letters the species alone under an older name on the card of a race, which the list of the species has', needsPython, async () => {
    const KIND = 'race-not-told'
    const say = message => new RegExp(`"notes" \\(${KIND}\\): ${message}`)
    const PAGE = 'https://species.wikimedia.org/wiki/Anser_caerulescens'
    const lettering = 'SNOW GOOSE. / Anser hyperboreus'
    const older = { kind: KIND, readings: ['Anser hyperboreus', 'Anser hyperboreus'], older: 'Anser hyperboreus', quotes: [{ in: PAGE, words: 'Anser hyperboreus Pallas, 1769' }] }
    const pictures = mkdtempSync(join(tmpdir(), 'plates-race-older-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${RACE_CARD.id}.webp`), picture)
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), picture)
        const whole = { ...structuredClone(MADE_UP_FACTS_RECORD), bird: RACE_CARD.bird, scientific: RACE_CARD.scientific, picture: { bytes: picture.length, sha256: sha256(picture) } }
        whole.read.name = [{ on: 'plate', words: lettering }]
        const tried = (change = () => {}, id = RACE_CARD.id) => {
            const plate = structuredClone(whole); plate.notes = [structuredClone(older)]; change(plate.notes[0], plate)
            return runImport({ [id]: plate }, { pictures, mode: [] })
        }
        // In its form it passes, and the credit has the species' name of today and the older name the print letters.
        const taken = await tried()
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits[RACE_CARD.id].notes, [{ kind: KIND, name: RACE_CARD.species, older: 'Anser hyperboreus' }])
        assert.deepEqual(noteCredit(older, whole), taken.written.credits[RACE_CARD.id].notes[0])
        // The readings may hold the whole lettering, and the list may have the name in capitals.
        const wholeLine = await tried(note => { note.readings = [lettering, lettering]; note.quotes[0].words = 'ANSER HYPERBOREUS Pallas, 1769' })
        assert.equal(wholeLine.code, 0, wholeLine.stderr)
        // And the rule can fail.
        const refused = async list => {
            const runs = await Promise.all(list.map(([, change, , id]) => tried(change, id)))
            list.forEach(([what, , message], at) => {
                assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
                assert.match(runs[at].stderr, message, what)
            })
        }
        const lettered = name => (note, plate) => { note.readings = [name, name]; note.older = name; plate.read.name = [{ on: 'plate', words: name }] }
        await refused([
            // The list of the species has the lettered name, as a whole name.
            ['the species\' page without the lettered name', note => { note.quotes[0].words = 'Anas caerulescens Linnaeus, 1758' },
                say('the words quoted from the page of Wikispecies for Anser caerulescens do not hold \'Anser hyperboreus\', the name the print letters, as a whole name: the list of the species ties no other name')],
            ['the lettered name as the beginning of a longer word of the list', note => { note.quotes[0].words = 'Anser hyperboreusque Pallas, 1769' },
                say('the words quoted from the page of Wikispecies for Anser caerulescens do not hold \'Anser hyperboreus\', the name the print letters, as a whole name')],
            // The card is a race, and the page is the species': a page of the race is quoted nowhere.
            ['the form on a card that is no race', (note, plate) => { plate.bird = MADE_UP_FACTS_RECORD.bird; plate.scientific = MADE_UP_FACTS_RECORD.scientific },
                say('the card\'s scientific name is \'Botaurus lentiginosus\', which has 2 words: the note is for the card of a race, whose scientific name has three'), MADE_UP_ID],
            ['a page of the race', note => { note.quotes[0].in = `${PAGE}_atlanticus` },
                say('the words quoted are of the page Wikispecies has for the card\'s species, Anser caerulescens \\("in": https://species\\.wikimedia\\.org/wiki/Anser_caerulescens\\), and of no other page: no fetched page gives the race, and the list of the species ties the name the print letters to the species')],
            ['words of the plate\'s own page', note => { note.quotes = [{ field: 'description', words: 'Anser hyperboreus, the Snow Goose' }] },
                say('the words quoted are of the page Wikispecies has for the card\'s species, Anser caerulescens')],
            ['nothing quoted', note => { delete note.quotes },
                say('"quotes", the words of a fetched page the note rests on')],
            // The lettered name: an older name of the species, of two words, which is not the race's and not the species' own.
            ['a lettered name that holds the word of the race', lettered('Chen atlanticus'),
                say('the print letters \'Chen atlanticus\', which holds atlanticus, the word of the card\'s race: the note is for a print that letters the species alone, and is left out')],
            ['the species\' own name as the older name', lettered('Anser caerulescens'),
                say('"older" \\(\'Anser caerulescens\'\\) is the name of the card\'s own species, Anser caerulescens: a print that letters that name has the note in its first form, the kind and "readings", and "older" and "quotes" are left out')],
            ['an older name of three words', note => { note.older = 'Anser hyperboreus nivalis' },
                say('"older", the older name of the species that the print letters, a name of two words, which the credit gives')],
            ['an older name that the readings do not hold', note => { note.older = 'Anser nivalis' },
                say('the two readings of the print\'s lettering do not hold \'Anser nivalis\': the credit gives the name as both readers read it')],
            ['a name that the record does not quote as read on the plate', (note, plate) => { plate.read.name = [{ on: 'plate', words: 'SNOW GOOSE.' }] },
                say('"read\\.name" quotes no lettering of the plate \\("on": "plate"\\) that holds \'Anser hyperboreus\': the name the credit gives is a name the record quotes as read on the plate')],
            ['two readings that differ', note => { note.readings[1] = 'Anser hyperboreas' },
                say('the two readings differ \\(\'Anser hyperboreus\' and \'Anser hyperboreas\'\\): the note is for a name that two readers read alike')],
            ['one reading', note => { note.readings.pop() },
                say('"readings", the name the print letters as each of two readers read it: two readings')],
            // The first form holds nothing but its readings, and the second nothing but the four.
            ['words quoted in the first form', note => { delete note.older },
                say('the kind and "readings", and nothing else')],
            ['a sentence typed into the note', note => { note.sentence = 'Which race this is, nobody knows.' },
                say('the kind, "readings", "older" and "quotes", and nothing else')],
            ['the form beside a note on how a name is tied', (note, plate) => { plate.notes.push({ kind: 'name-tie-list', name: 'Anser hyperboreus', readings: ['Anser hyperboreus', 'Anser hyperboreus'], quotes: [{ in: `${PAGE}_atlanticus`, words: 'Anser hyperboreus Pallas, 1769' }] }) },
                say('the record also has the note "name-tie-list", which says how another name than the card\'s is tied to the card\'s bird: this note ties the name the print letters to the card\'s species and says that the race is not known, and the two do not stand together')],
        ])
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// What check-fetched.py makes of a note on how a name is tied, shown on a folder the test makes: the words such a
// note quotes are looked up on the fetched page they name (the page of Wikispecies, a text of the plate's own book, the
// file's own page), and a category that a note quotes as all that ties the plate is one of the categories the fetched
// page is filed under, whole: words that stand elsewhere on the page are no category of it.
test('the words that tie a name are on the fetched pages, and a category a note quotes is one the fetched page is filed under', needsPython, () => {
    const folder = mkdtempSync(join(tmpdir(), 'plates-ties-'))
    try {
        mkdirSync(join(folder, 'files'))
        // The record, and the files of the fetch table: [card, what, address, data].
        const check = (id, plate, files) => {
            files.forEach(([, , , data], at) => writeFileSync(join(folder, `files/${at}`), data))
            writeFileSync(join(folder, 'fetched.tsv'), ['card_id\twhat\taddress\tlog_time_utc\tbytes\tsha256',
                ...files.map(([card, what, address, data]) => [card, what, address, '2026-12-12T00:00:00Z', data.length, sha256(data)].join('\t')), ''].join('\n'))
            writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [id]: plate } }))
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {} }))
            return spawnSync(python, ['scripts/plates/check-fetched.py', join(folder, 'files'), '--records', join(folder, 'records.json'),
                '--decisions', join(folder, 'decisions.json'), '--table', join(folder, 'fetched.tsv')], { cwd: root, encoding: 'utf8' })
        }
        // A leaf of the made-up book: the record of the book, the picture of the leaf, the page of Wikispecies for the
        // card's bird and the text of the book's scan.
        const bookFile = Buffer.from(JSON.stringify({ metadata: {
            title: 'A made-up history of shore birds', creator: 'Example, Ann, 1815-1890', date: '1862',
            contributor: 'Example Town Library', 'possible-copyright-status': 'NOT_IN_COPYRIGHT',
        } }))
        const leaf = flatPicture(960, 1200)
        const species = names => Buffer.from(`<!DOCTYPE html><html><body><h1>Botaurus lentiginosus</h1><h2>Synonyms</h2><ul>${names.map(name => `<li>${name}</li>`).join('')}</ul></body></html>`)
        const scanText = lines => Buffer.from(`A MADE-UP HISTORY OF SHORE BIRDS.\n\n${lines.join('\n\n')}\n`)
        const onTheLeaf = (kind, pages, change) => {
            const plate = structuredClone(MADE_UP_RECORD)
            withNote(kind, change)(plate)
            plate.fetched.page.sha256 = sha256(bookFile)
            plate.fetched.rendition.sha256 = sha256(leaf)
            return check(MADE_UP_ID, plate, [[MADE_UP_ID, 'rendition', plate.fetched.rendition.address, leaf], ['-', 'book', plate.fetched.page.address, bookFile], ...pages])
        }
        const listed = MADE_UP_NOTES['name-tie-list'].quotes[0].words, inTheBook = MADE_UP_NOTES['name-tie-book'].quotes[0].words
        const inTheList = MADE_UP_NOTES['name-tie-unlettered'].quotes[0].words
        const speciesRow = names => ['-', 'species', MADE_UP_SPECIES_PAGE, species(names)], textRow = lines => ['-', 'book', MADE_UP_BOOK_TEXT, scanText(lines)]
        const quotedPassages = run => Number(run.stdout.match(/; (\d+) quoted passages are on the pages and in the records they name\./)?.[1])

        // The list of names: with the name on the fetched page of Wikispecies the note passes, and its passage was looked up.
        const plain = check(MADE_UP_ID, { ...structuredClone(MADE_UP_RECORD), fetched: { page: { ...MADE_UP_RECORD.fetched.page, sha256: sha256(bookFile) }, rendition: { ...MADE_UP_RECORD.fetched.rendition, sha256: sha256(leaf) } } },
            [[MADE_UP_ID, 'rendition', MADE_UP_RECORD.fetched.rendition.address, leaf], ['-', 'book', MADE_UP_RECORD.fetched.page.address, bookFile]])
        assert.equal(plain.status, 0, plain.stderr)
        const onTheList = onTheLeaf('name-tie-list', [speciesRow([listed])])
        assert.equal(onTheList.status, 0, onTheList.stderr)
        assert.equal(quotedPassages(onTheList), quotedPassages(plain) + 1)
        // Quoted words that the fetched page does not hold: refused, by the note's kind, with the words and the page.
        const notListed = onTheLeaf('name-tie-list', [speciesRow(['Ardea stellaris Linnaeus, 1758'])])
        assert.notEqual(notListed.status, 0, 'a name that the fetched list does not hold went unnoticed')
        assert.match(notListed.stderr, new RegExp(`^${MADE_UP_ID} notes \\(name-tie-list\\): the page does not say 'Ardea minor Wilson, 1814' \\(https://species\\.wikimedia\\.org/wiki/Botaurus_lentiginosus\\)\\n1 problem\\(s\\)\\.\\n$`))
        // And a page that is no row of the fetch table is no page that was fetched.
        const unfetched = onTheLeaf('name-tie-list', [])
        assert.notEqual(unfetched.status, 0, 'a list that was not fetched went unnoticed')
        assert.match(unfetched.stderr, new RegExp(`^${MADE_UP_ID} notes \\(name-tie-list\\): https://species\\.wikimedia\\.org/wiki/Botaurus_lentiginosus is not a page of fetched\\.tsv$`, 'm'))
        // The plate's own book: the words are in the text of its scan, or the note is refused.
        assert.equal(onTheLeaf('name-tie-book', [textRow([inTheBook])]).status, 0)
        assert.match(onTheLeaf('name-tie-book', [textRow(['PLATE 12. The Bittern.'])]).stderr,
            new RegExp(`^${MADE_UP_ID} notes \\(name-tie-book\\): the page does not say 'PLATE 12\\. Ardea minor, which later writers name Botaurus lentiginosus' \\(https://archive\\.org/stream/madeuphistoryofshorebirds/madeuphistoryofshorebirds_djvu\\.txt\\)`))
        // A leaf that letters no name: both pieces are looked up, the book's naming and the list's.
        const bare = onTheLeaf('name-tie-unlettered', [textRow([inTheList]), speciesRow([listed])])
        assert.equal(bare.status, 0, bare.stderr)
        assert.equal(quotedPassages(bare), quotedPassages(plain) + 2)
        assert.match(onTheLeaf('name-tie-unlettered', [textRow(['List of plates. 12. The Bittern']), speciesRow([listed])]).stderr,
            new RegExp(`^${MADE_UP_ID} notes \\(name-tie-unlettered\\): the page does not say 'List of plates\\. 12\\. Ardea minor' `))
        assert.match(onTheLeaf('name-tie-unlettered', [textRow([inTheList]), speciesRow(['Ardea stellaris Linnaeus, 1758'])]).stderr,
            new RegExp(`^${MADE_UP_ID} notes \\(name-tie-unlettered\\): the page does not say 'Ardea minor Wilson, 1814' `))

        // An older name that the page of another file ties (answered on 14 December 2026): the book's words are in the text
        // of its scan, and each field the note quotes from the other file's page is a row of that page's table of
        // information with the quoted words as its value. A name that stands elsewhere on the page is not the field's.
        const inItsBook = MADE_UP_NOTES['name-tie-book-other-file'].quotes[0].words
        const otherFilePage = (older, today) => Buffer.from('<!DOCTYPE html><html><body><table class="fileinfotpl-type-artwork"><tbody>'
            + '<tr><td class="fileinfo-paramfield">Description<div style="display: none;">InfoField</div></td><td>Ardea minor and Botaurus lentiginosus</td></tr>'
            + `<tr style="vertical-align: top"><td style="" class="fileinfo-paramfield">Old Latin name<div style="display: none;">InfoField</div></td><td style=""><i>${older}</i></td>\n</tr>`
            + `<tr style="vertical-align: top"><td style="" class="fileinfo-paramfield">New Latin name<div style="display: none;">InfoField</div></td><td style=""><i>${today}</i></td>\n</tr>`
            + '</tbody></table></body></html>')
        const otherRow = (older, today) => ['-', 'file', MADE_UP_OTHER_FILE, otherFilePage(older, today)]
        const tiedByTheOtherFile = onTheLeaf('name-tie-book-other-file', [textRow([inItsBook]), otherRow('Ardea minor', 'Botaurus lentiginosus')])
        assert.equal(tiedByTheOtherFile.status, 0, tiedByTheOtherFile.stderr)
        assert.equal(quotedPassages(tiedByTheOtherFile), quotedPassages(plain) + 3)
        assert.match(tiedByTheOtherFile.stdout, / 2 fields that notes quote from the page of another file for a name's tie are fields of the fetched page with those words\./)
        assert.match(onTheLeaf('name-tie-book-other-file', [textRow([inItsBook]), otherRow('Botaurus lentiginosus', 'Ardea minor')]).stderr,
            new RegExp(`^${MADE_UP_ID} notes \\(name-tie-book-other-file\\): the field 'Old Latin name' of the fetched page holds 'Botaurus lentiginosus' and not 'Ardea minor': the note quotes each field of the other file's page as it stands `, 'm'))
        const noSuchField = onTheLeaf('name-tie-book-other-file', [textRow([inItsBook]),
            ['-', 'file', MADE_UP_OTHER_FILE, Buffer.from('<!DOCTYPE html><html><body><p>Ardea minor is Botaurus lentiginosus.</p></body></html>')]])
        assert.match(noSuchField.stderr, new RegExp(`^${MADE_UP_ID} notes \\(name-tie-book-other-file\\): the table of information on the fetched page has no field 'Old Latin name': `, 'm'))
        assert.match(onTheLeaf('name-tie-book-other-file', [textRow(['PLATE 12. The Bittern.']), otherRow('Ardea minor', 'Botaurus lentiginosus')]).stderr,
            new RegExp(`^${MADE_UP_ID} notes \\(name-tie-book-other-file\\): the page does not say "PLATE 12\\. Wilson's Bittern, Ardea minor, Wils\\. Am\\. Orn\\." `, 'm'))
        // A name that one category of the page of another file of the same leaf ties (answered on 15 December 2026): the
        // quoted category is a category that page is filed under, and the quoted Source is a field of its table of
        // information in which the quoted words stand.
        const sourceWords = MADE_UP_NOTES['name-tie-other-file-category'].quotes[0].words
        const pictureOfTheLeaf = (source, filedUnder) => ['-', 'file', MADE_UP_OTHER_FILE, Buffer.from('<!DOCTYPE html><html><body><table class="fileinfotpl-type-information"><tbody>'
            + '<tr><td class="fileinfo-paramfield">Description<div style="display: none;">InfoField</div></td><td>A made-up history of shore birds (1862). Botaurus lentiginosus</td></tr>'
            + `<tr style="vertical-align: top"><td style="" class="fileinfo-paramfield">Source<div style="display: none;">InfoField</div></td><td style="">https://www.flickr.com/photos/amadeupaccount/1/ ${source}</td>\n</tr>`
            + '</tbody></table><div id="catlinks" class="catlinks"><div id="mw-normal-catlinks" class="mw-normal-catlinks"><a href="/wiki/Special:Categories" title="Special:Categories">Categories</a>: '
            + `<ul>${filedUnder.map(name => `<li><a href="/wiki/Category:${encodeURIComponent(name.replaceAll(' ', '_'))}" title="Category:${name}">${name}</a></li>`).join('')}</ul></div></div></body></html>`)]
        const tiedByACategory = onTheLeaf('name-tie-other-file-category', [pictureOfTheLeaf(sourceWords, ['A made-up history of shore birds', 'Botaurus lentiginosus'])])
        assert.equal(tiedByACategory.status, 0, tiedByACategory.stderr)
        assert.match(tiedByACategory.stdout, / 1 categories that notes quote for a name's tie are categories their pages are filed under\./)
        assert.match(tiedByACategory.stdout, / 1 fields that notes quote from the page of another file for a name's tie are fields of the fetched page with those words\./)
        const notFiledSo = onTheLeaf('name-tie-other-file-category', [pictureOfTheLeaf(sourceWords, ['A made-up history of shore birds'])])
        assert.match(notFiledSo.stderr, new RegExp(`^${MADE_UP_ID} notes \\(name-tie-other-file-category\\): 'Botaurus lentiginosus' is no category the fetched page is filed under \\(A made-up history of shore birds\\): `
            + 'the note says that one category of the page of another file ties the plate to the card\'s bird, and quotes the category as that page names it ', 'm'))
        const otherSource = onTheLeaf('name-tie-other-file-category', [pictureOfTheLeaf('Source book page: https://archive.org/stream/anotherbook/anotherbook#page/n5/mode/1up', ['Botaurus lentiginosus'])])
        assert.match(otherSource.stderr, new RegExp(`^${MADE_UP_ID} notes \\(name-tie-other-file-category\\): the field 'Source' of the fetched page holds .+, in which .+ does not stand: the note quotes words of that field as they stand `, 'm'))
        const noSource = onTheLeaf('name-tie-other-file-category', [['-', 'file', MADE_UP_OTHER_FILE, Buffer.from(`<!DOCTYPE html><html><body><p>${sourceWords}</p>`
            + '<div id="catlinks" class="catlinks"><div id="mw-normal-catlinks" class="mw-normal-catlinks"><ul><li><a href="/wiki/Category:Botaurus_lentiginosus" title="Category:Botaurus lentiginosus">Botaurus lentiginosus</a></li></ul></div></div></body></html>')]])
        assert.match(noSource.stderr, new RegExp(`^${MADE_UP_ID} notes \\(name-tie-other-file-category\\): the table of information on the fetched page has no field 'Source': `, 'm'))
        // The kind's second form, for a leaf that letters only its number, may quote ONE passage of the other page's own
        // text: it stands among that page's own words, and a passage that the page has only as a category is refused.
        const numbered = 'PLATE XII. Wilson\'s Bittern, Ardea minor, Wils. Am. Orn.', passage = 'Ardea minor. (Modern nomenclature, Botaurus lentiginosus)'
        const byItsNumber = (note, plate) => {
            delete note.name
            Object.assign(note, { number: 'Plate XII', readings: ['Birds. Plate XII', 'Birds. Plate XII'] })
            note.quotes[0].words = numbered
            note.quotes.splice(1, 2, { in: MADE_UP_OTHER_FILE, passage: true, words: passage })
            plate.read.name = [{ on: 'plate', words: 'Birds. Plate XII' }]
        }
        const otherPage = body => ['-', 'file', MADE_UP_OTHER_FILE, Buffer.from(`<!DOCTYPE html><html><body>${body}</body></html>`)]
        const byAPassage = onTheLeaf('name-tie-book-other-file', [textRow([numbered]), otherPage(`<p>${passage}</p>`)], byItsNumber)
        assert.equal(byAPassage.status, 0, byAPassage.stderr)
        assert.match(byAPassage.stdout, / 1 passages that notes quote from the page of another file for a name's tie stand among that page's own words\./)
        const passageInACategory = onTheLeaf('name-tie-book-other-file', [textRow([numbered]),
            otherPage(`<a href="/wiki/Category:Made_up" title="Category:Made up">${passage}</a>`)], byItsNumber)
        assert.match(passageInACategory.stderr, new RegExp(`^${MADE_UP_ID} notes \\(name-tie-book-other-file\\): the passage 'Ardea minor\\. \\(Modern nomenclature, Botaurus lentiginosus\\)' does not stand among the own words of the fetched page of the other file `, 'm'))

        // A file of Wikimedia Commons that only a category ties: a made-up file page that holds the words the record
        // quotes from its own page, a file history of one version, and the list of the categories it is filed under.
        const id = foundByName.find(key => untold(key) && onlyACategory(key) && ['versions', 'changed', 'turned'].every(field => everything[key].pageSays[field] === undefined))
        assert.ok(id, 'no file of the pack that only a category ties and whose page lists one version')
        const plate = structuredClone(everything[id])
        plate.read = Object.fromEntries(Object.entries(plate.read).map(([name, entries]) => [name, entries.filter(entry => !entry.in && !entry.on)]))
        delete plate.pageSays.embedded
        const category = ownWords(id)[0].words
        plate.notes = [{ kind: 'name-tie-category', name: lettersAnother(id), readings: [lettersAnother(id), lettersAnother(id)], quotes: [{ field: 'category', words: category }] }]
        const escaped = words => words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        const quoted = Object.values(plate.read).flat().map(entry => entry.words).filter(words => words !== category)
        const link = name => `<li><a href="/wiki/Category:${encodeURIComponent(name.replaceAll(' ', '_'))}" title="Category:${escaped(name)}">${escaped(name)}</a></li>`
        const filePage = (filedUnder, body = '') => Buffer.from(`<!DOCTYPE html><html><body><p>${quoted.map(escaped).join('</p><p>')}</p>${body}`
            + '<h2 id="filehistory">File history</h2><table class="wikitable filehistory"><tr><th></th><th>Date/Time</th><th>Dimensions</th><th>Comment</th></tr>'
            + '<tr><td>current</td><td class="filehistory-selected">12:00, 9 May 2013</td><td>1,927 × 2,306</td><td>the first upload</td></tr></table>'
            + '<div id="catlinks" class="catlinks"><div id="mw-normal-catlinks" class="mw-normal-catlinks"><a href="/wiki/Special:Categories" title="Special:Categories">Categories</a>: '
            + `<ul>${filedUnder.map(link).join('')}</ul></div><div id="mw-hidden-catlinks" class="mw-hidden-catlinks mw-hidden-cats-hidden">Hidden categories: <ul>${link('Files from a made-up collection')}</ul></div></div></body></html>`)
        const rendition = Buffer.from('the rendition of a file, for this test')
        const onTheFile = page => {
            const changed = structuredClone(plate)
            changed.fetched.page.sha256 = sha256(page)
            changed.fetched.rendition.sha256 = sha256(rendition)
            return check(id, changed, [[id, 'rendition', changed.fetched.rendition.address, rendition], [id, 'page', changed.fetched.page.address, page]])
        }
        // Filed under the category the note quotes: it passes, and the run says that the category was looked up.
        const filedSo = onTheFile(filePage(['Birds in art', category]))
        assert.equal(filedSo.status, 0, filedSo.stderr)
        assert.match(filedSo.stdout, / 1 categories that notes quote for a name's tie are categories their pages are filed under\.$/m)
        // The same words elsewhere on a page that is filed under other categories: the words are on the page, and they
        // are no category of it, so the note that says a category ties the plate is refused.
        const elsewhere = onTheFile(filePage(['Birds in art'], `<p>${escaped(category)}</p>`))
        assert.notEqual(elsewhere.status, 0, 'a category the page is not filed under went unnoticed')
        assert.match(elsewhere.stderr, new RegExp(`^${id} notes \\(name-tie-category\\): '${category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}' is no category the fetched page is filed under \\(Birds in art\\): `
            + 'the note says that a category ties the plate to the card\'s bird, and quotes the category as the page names it '))
        // A category that has no page of its own is a category all the same: the page files the file under it, and
        // its link is named after it with "(page does not exist)" behind the name, which is no part of the name.
        const pageless = name => `<li><a href="/w/index.php?title=Category:${encodeURIComponent(name.replaceAll(' ', '_'))}&amp;action=edit&amp;redlink=1" class="new" `
            + `title="Category:${escaped(name)} (page does not exist)">${escaped(name)}</a></li>`
        const withoutAPage = onTheFile(Buffer.from(filePage(['Birds in art']).toString().replace(link('Birds in art'), link('Birds in art') + pageless(category))))
        assert.equal(withoutAPage.status, 0, withoutAPage.stderr)
        assert.match(withoutAPage.stdout, / 1 categories that notes quote for a name's tie are categories their pages are filed under\.$/m)
        // A category that is hidden on the page is the site's housekeeping and ties nothing.
        const hidden = structuredClone(plate)
        hidden.notes[0].quotes = [{ field: 'category', words: 'Files from a made-up collection' }]
        const page = filePage(['Birds in art', category])
        hidden.fetched.page.sha256 = sha256(page)
        hidden.fetched.rendition.sha256 = sha256(rendition)
        assert.match(check(id, hidden, [[id, 'rendition', hidden.fetched.rendition.address, rendition], [id, 'page', hidden.fetched.page.address, page]]).stderr,
            new RegExp(`^${id} notes \\(name-tie-category\\): 'Files from a made-up collection' is no category the fetched page is filed under`))

        // A name that a category and inferred data tie (answered on 14 December 2026): the note quotes a category of the
        // file's own page beside a row of its structured data. The category is held the same way, and the data's words
        // are looked up on the page as every quoted word is.
        const inferredData = `depicts ${plate.bird} Reference based on heuristic : inferred from Flickr tags object stated in reference as : ${plate.scientific}`
        const inferredSo = structuredClone(plate)
        inferredSo.notes = [{ kind: 'name-tie-inferred', name: lettersAnother(id), readings: [lettersAnother(id), lettersAnother(id)],
            quotes: [{ field: 'category', words: category }, { field: 'Structured data, depicts', words: inferredData }] }]
        const ofInferred = filedPage => {
            inferredSo.fetched.page.sha256 = sha256(filedPage)
            inferredSo.fetched.rendition.sha256 = sha256(rendition)
            return check(id, inferredSo, [[id, 'rendition', inferredSo.fetched.rendition.address, rendition], [id, 'page', inferredSo.fetched.page.address, filedPage]])
        }
        const inferredFiled = ofInferred(filePage(['Birds in art', category], `<p>${escaped(inferredData)}</p>`))
        assert.equal(inferredFiled.status, 0, inferredFiled.stderr)
        assert.match(inferredFiled.stdout, / 1 categories that notes quote for a name's tie are categories their pages are filed under\.$/m)
        const inferredElsewhere = ofInferred(filePage(['Birds in art'], `<p>${escaped(category)}</p><p>${escaped(inferredData)}</p>`))
        assert.notEqual(inferredElsewhere.status, 0, 'a category the page is not filed under went unnoticed in a note on inferred data')
        assert.match(inferredElsewhere.stderr, new RegExp(`^${id} notes \\(name-tie-inferred\\): '${category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}' is no category the fetched page is filed under \\(Birds in art\\): `, 'm'))
        // The data's words are words of the fetched page, or the note is refused as every quote is.
        const inferredUnsaid = ofInferred(filePage(['Birds in art', category]))
        assert.notEqual(inferredUnsaid.status, 0, 'structured data that the fetched page does not hold went unnoticed')

        // The other kind of a file's own page says more: that the page's own words give the card's scientific name. The
        // field beside a quote of a file's page is typed and nothing reads it, so the words themselves are held: they
        // stand on the fetched page outside its categories and outside its lists of the pages that use the file.
        const scientific = plate.scientific, regExp = words => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const ofThePage = quotes => {
            const changed = structuredClone(plate)
            changed.notes = [{ kind: 'name-tie-page', name: lettersAnother(id), readings: [lettersAnother(id), lettersAnother(id)], quotes }]
            return changed
        }
        const onThePage = (changed, made) => {
            changed.fetched.page.sha256 = sha256(made)
            changed.fetched.rendition.sha256 = sha256(rendition)
            return check(id, changed, [[id, 'rendition', changed.fetched.rendition.address, rendition], [id, 'page', changed.fetched.page.address, made]])
        }
        const said = `An illustration of ${scientific}, from a made-up book`
        // In the page's own words, on a page that is also filed under the category: the note passes and is counted.
        const inItsWords = onThePage(ofThePage([{ field: 'Description', words: said }]), filePage(['Birds in art', category], `<p>${escaped(said)}</p>`))
        assert.equal(inItsWords.status, 0, inItsWords.stderr)
        assert.match(inItsWords.stdout, / 1 passages that notes quote as a page's own words for a name's tie stand on their pages outside the categories and the lists of the pages that use the file\.$/m)
        // The name as the page has it in a category alone, quoted under a field that is typed "Description": refused.
        assert.ok(category.includes(scientific), 'the category of the made-up page gives the card\'s scientific name')
        const onlyFiled = onThePage(ofThePage([{ field: 'Description', words: scientific }]), filePage(['Birds in art', category]))
        assert.notEqual(onlyFiled.status, 0, 'a page tie that quotes words of a category went unnoticed')
        assert.match(onlyFiled.stderr, new RegExp(`^${id} notes \\(name-tie-page\\): '${regExp(scientific)}' stands on the fetched page only among its categories and the titles of the pages `
            + 'that use the file, or not at all: the note says that the page\'s own words give the card\'s scientific name; where only a category of the page gives it, the note is "name-tie-category" '))
        // The same for a name that the page has only as the title of a page that shows the file, on Wikimedia Commons or on another wiki.
        const used = `<h2 id="filelinks">File usage on Commons</h2><div id='mw-imagepage-section-linkstoimage'><p>The following page uses this file:</p><ul class="mw-imagepage-linkstoimage">`
            + `<li><a href="/wiki/${encodeURIComponent(scientific.replaceAll(' ', '_'))}" title="${escaped(scientific)}">${escaped(scientific)}</a></li></ul></div>`
            + `<h2 id="globalusage">File usage on other wikis</h2><div id="mw-imagepage-section-globalusage"><ul class="plainlinks"><li>Usage on a.example<ul><li><a class="external" href="https://a.example/wiki/x">${escaped(scientific)}</a></li></ul></li></ul></div>`
        const onlyUsed = onThePage(ofThePage([{ field: 'Description', words: scientific }]), filePage(['Birds in art'], used))
        assert.notEqual(onlyUsed.status, 0, 'a page tie that quotes the title of a page that uses the file went unnoticed')
        assert.match(onlyUsed.stderr, new RegExp(`^${id} notes \\(name-tie-page\\): '${regExp(scientific)}' stands on the fetched page only among its categories and the titles of the pages that use the file, or not at all: `))
        // A name that one other page ties (answered on 14 December 2026). The note quotes a category of the file's own
        // page and, where the tie goes by pages of categories, the category each such page is filed under: each is held
        // to the list at the foot of the page it is quoted from. The words quoted from the other pages are looked up on
        // them like every note's, and a page that is no row of the table is no page that was fetched.
        const pageName = 'Ardea minor', ownCategory = `${pageName} (illustrations)`
        const firstPage = `https://commons.wikimedia.org/wiki/Category:${ownCategory.replaceAll(' ', '_')}`, secondPage = `https://commons.wikimedia.org/wiki/Category:${scientific.replaceAll(' ', '_')}`
        const byCategories = structuredClone(plate)
        byCategories.read.name = [{ field: 'category', words: ownCategory }]
        byCategories.notes = [{ kind: 'name-tie-page-name', name: pageName, quotes: [{ field: 'category', words: ownCategory }, { in: firstPage, field: 'category', words: scientific },
            { in: secondPage, words: `Species: ${scientific}` }, { in: secondPage, words: `Synonyms: ${pageName} Wilson, 1814` }] }]
        const pageWith = (filedUnder, words = []) => Buffer.from(`<!DOCTYPE html><html><body>${words.map(text => `<p>${escaped(text)}</p>`).join('')}`
            + '<div id="catlinks" class="catlinks"><div id="mw-normal-catlinks" class="mw-normal-catlinks"><a href="/wiki/Special:Categories" title="Special:Categories">Categories</a>: '
            + `<ul>${filedUnder.map(link).join('')}</ul></div></div></body></html>`)
        const withPages = (record, own, pages) => {
            const changed = structuredClone(record)
            changed.fetched.page.sha256 = sha256(own)
            changed.fetched.rendition.sha256 = sha256(rendition)
            return check(id, changed, [[id, 'rendition', changed.fetched.rendition.address, rendition], [id, 'page', changed.fetched.page.address, own], ...pages])
        }
        const ownPage = filePage(['Birds in art', ownCategory])
        const firstFiled = pageWith([scientific, 'Herons in art']), secondSays = pageWith(['Birds of America'], [`Species: ${scientific}`, `Synonyms: ${pageName} Wilson, 1814`])
        const chained = withPages(byCategories, ownPage, [['-', 'category', firstPage, firstFiled], ['-', 'category', secondPage, secondSays]])
        assert.equal(chained.status, 0, chained.stderr)
        assert.match(chained.stdout, / 2 categories that notes quote for a name's tie are categories their pages are filed under\.$/m)
        // The category the note quotes of the file's own page stands on that page in words and is no category of it.
        const notFiled = withPages(byCategories, filePage(['Birds in art'], `<p>${escaped(ownCategory)}</p>`), [['-', 'category', firstPage, firstFiled], ['-', 'category', secondPage, secondSays]])
        assert.notEqual(notFiled.status, 0, 'a category that the file\'s fetched page is not filed under went unnoticed')
        assert.match(notFiled.stderr, new RegExp(`^${id} notes \\(name-tie-page-name\\): '${regExp(ownCategory)}' is no category the fetched page is filed under \\(Birds in art\\): `
            + 'the note says that categories tie the name the file\'s page gives to the card\'s bird, and quotes each category as its page names it ', 'm'))
        // The page of the first category is not filed under the category the note quotes of it.
        const notUnder = withPages(byCategories, ownPage, [['-', 'category', firstPage, pageWith(['Herons in art'], [scientific])], ['-', 'category', secondPage, secondSays]])
        assert.match(notUnder.stderr, new RegExp(`^${id} notes \\(name-tie-page-name\\): '${regExp(scientific)}' is no category the fetched page is filed under \\(Herons in art\\): .+\\(${regExp(firstPage)}\\)$`, 'm'))
        // Words that the page of the last category does not hold, and a page that is no row of the table.
        const notSaid = withPages(byCategories, ownPage, [['-', 'category', firstPage, firstFiled], ['-', 'category', secondPage, pageWith(['Birds of America'], [`Species: ${scientific}`])]])
        assert.match(notSaid.stderr, new RegExp(`^${id} notes \\(name-tie-page-name\\): the page does not say 'Synonyms: Ardea minor Wilson, 1814' \\(${regExp(secondPage)}\\)$`, 'm'))
        const noRow = withPages(byCategories, ownPage, [['-', 'category', firstPage, firstFiled]])
        assert.match(noRow.stderr, new RegExp(`^${id} notes \\(name-tie-page-name\\): ${regExp(secondPage)} is not a page of fetched\\.tsv$`, 'm'))
        // The same name tied by the page Wikispecies has for the card's scientific name, and a hand-written name tied by
        // the page of another file: the words are on those pages, or the note is refused.
        const listPage = `https://species.wikimedia.org/wiki/${scientific.replaceAll(' ', '_')}`, otherFile = 'https://commons.wikimedia.org/wiki/File:A_made-up_file_of_another_print.jpg'
        const byTheList = structuredClone(byCategories)
        byTheList.notes[0].quotes = [{ field: 'category', words: ownCategory }, { in: listPage, words: `${pageName} Wilson, 1814` }, { in: listPage, words: scientific }]
        assert.equal(withPages(byTheList, ownPage, [['-', 'species', listPage, pageWith([], [`${pageName} Wilson, 1814`, scientific])]]).status, 0)
        assert.match(withPages(byTheList, ownPage, [['-', 'species', listPage, pageWith([], ['Ardea stellaris Linnaeus, 1758', scientific])]]).stderr,
            new RegExp(`^${id} notes \\(name-tie-page-name\\): the page does not say 'Ardea minor Wilson, 1814' \\(${regExp(listPage)}\\)$`, 'm'))
        const byAnotherFile = structuredClone(byCategories)
        byAnotherFile.notes = [{ kind: 'name-tie-other-file', name: pageName, readings: [`${pageName} Wils.`, `${pageName} Wils.`], gives: [pageName],
            quotes: [{ in: otherFile, words: `« ${pageName} » = ${scientific}` }, { field: 'category', words: ownCategory }] }]
        assert.equal(withPages(byAnotherFile, ownPage, [['-', 'file', otherFile, pageWith(['Birds in art'], [`« ${pageName} » = ${scientific}`])]]).status, 0)
        assert.match(withPages(byAnotherFile, ownPage, [['-', 'file', otherFile, pageWith(['Birds in art'], [`« ${pageName} » = Botaurus stellaris`])]]).stderr,
            new RegExp(`^${id} notes \\(name-tie-other-file\\): the page does not say '« Ardea minor » = ${regExp(scientific)}' \\(${regExp(otherFile)}\\)$`, 'm'))
        assert.match(withPages(byAnotherFile, ownPage, []).stderr, new RegExp(`^${id} notes \\(name-tie-other-file\\): ${regExp(otherFile)} is not a page of fetched\\.tsv$`, 'm'))
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// "another-bird": the plate's own page says that it shows another bird than the card's, and the plate is shown all the
// same, with a credit that says so and names the other bird in the page's words. One card has it, the Emu's (card 286),
// and this list is typed: no second card gains the note without the list changing. Every other card's plate is tied
// to its card's name as before ("every plate sits on the bird it was picked for", above).
const ANOTHER_BIRD_CARDS = ['286']
const anotherBirdProblems = (records, heldBack, credits = manifest) => [
    ...Object.keys(records).filter(id => noteOf(records[id], 'another-bird') && !ANOTHER_BIRD_CARDS.includes(id))
        .map(id => `${id} ${records[id].bird}: the note "another-bird" on a card that is not on the list of the cards that may have it (${ANOTHER_BIRD_CARDS.join(', ')})`),
    ...ANOTHER_BIRD_CARDS.filter(id => records[id] !== undefined && !(id in heldBack)).flatMap(id => {
        const note = noteOf(records[id], 'another-bird')
        if (note === undefined) return [`${id} ${records[id].bird}: the plate is in the pack, its page says that it shows another bird than the card's, and its record has no note "another-bird"`]
        return (credits[id]?.notes ?? []).some(said => said.kind === 'another-bird' && said.bird === note.bird) ? []
            : [`${id} ${records[id].bird}: the credit does not say that the plate's page names another bird, ${note.bird}`]
    }),
]
test('a plate whose page says that it shows another bird than its card\'s is in the pack on card 286 and on no other, with a credit that says so in the page\'s words', needsPython, async () => {
    assert.deepEqual(anotherBirdProblems(everything, held), [])
    // The Emu's page, as its line of the held list quoted it while the plate was held back: the note quotes the page.
    const page = 'of (Dromaius parvulus) which is now a synonym of the Kangaroo Island Emu (Dromaius baudinianus)'
    const emu = { ...structuredClone(everything['286']), notes: [{ kind: 'another-bird', bird: 'Kangaroo Island Emu (Dromaius baudinianus)', quotes: [{ field: 'Description', words: page }] }] }
    const inThePack = Object.fromEntries(Object.entries(held).filter(([id]) => id !== '286'))
    const said = { ...manifest, 286: { notes: [{ kind: 'another-bird', bird: 'Kangaroo Island Emu (Dromaius baudinianus)' }] } }
    assert.deepEqual(anotherBirdProblems({ ...everything, 286: emu }, inThePack, said), [])
    // And the rule can fail. The plate in the pack with no note; with a note that its credit does not say; and the
    // note on another card, in the pack or held back.
    const bare = structuredClone(everything['286'])
    delete bare.notes
    assert.match(anotherBirdProblems({ ...everything, 286: bare }, inThePack, said).join('\n'),
        /^286 Emu: the plate is in the pack, its page says that it shows another bird than the card's, and its record has no note "another-bird"$/)
    assert.match(anotherBirdProblems({ ...everything, 286: emu }, inThePack, manifest[286]?.notes ? { ...manifest, 286: {} } : manifest).join('\n'),
        /^286 Emu: the credit does not say that the plate's page names another bird, Kangaroo Island Emu \(Dromaius baudinianus\)$/)
    const other = Object.keys(plates).find(id => !ANOTHER_BIRD_CARDS.includes(id))
    assert.match(anotherBirdProblems({ ...everything, [other]: { ...everything[other], notes: emu.notes } }, held).join('\n'),
        new RegExp(`^${other} .*: the note "another-bird" on a card that is not on the list of the cards that may have it \\(286\\)$`, 'm'))

    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // In its form the note passes, and the credit names the other bird in the page's words.
        const run = await tried(withNote('another-bird'))
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits[MADE_UP_ID].notes, [{ kind: 'another-bird', bird: 'the Least Bittern (Ixobrychus exilis)' }])
        await refused([
            ['a bird that the quoted words do not name', withNote('another-bird', note => { note.bird = 'the Yellow Bittern' }),
                /"notes" \(another-bird\): the words quoted do not hold 'the Yellow Bittern', which the credit gives as the bird the page names/],
            ['no bird', withNote('another-bird', note => delete note.bird), /"notes" \(another-bird\): "bird", the bird the page says the plate shows, in the page's words/],
            ['something more than the page\'s words', withNote('another-bird', note => { note.why = 'a guess' }), /"notes" \(another-bird\): the kind, "bird" and "quotes", and nothing else/],
        ])
    })
})

// "scan-cuts-figure": the scan ends before the figure does. The note says at which edge, by a measure (the size of
// the scan and the box of the figure in it, which touches that edge), and which part of the bird lies beyond it; the
// credit says that part. The import holds the box to the edge; that the size is the fetched scan's is for
// check-fetched.py (above). And a sheet with a second figure: the record names the other species under "also" with
// the words that name the figures, which are the sheet's own caption or, where the sheet has none, the words of the
// file's page; without either it is refused, as it always was.
test('a record can say that the scan ends before the figure does, by a measure, and a second figure is named by the sheet\'s caption or by the page\'s own words', needsPython, async () => {
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        const run = await tried(withNote('scan-cuts-figure'))
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits[MADE_UP_ID].notes, [{ kind: 'scan-cuts-figure', part: 'the tip of the tail' }])
        // Each edge, with a box that touches it.
        for (const [edge, figure] of [['left', [0, 300, 700, 1011]], ['top', [212, 0, 700, 1011]], ['right', [212, 300, 960, 1011]], ['bottom', [212, 300, 700, 1200]]]) {
            const at = await tried(withNote('scan-cuts-figure', note => { note.edge = edge; note.measure.figure = figure }))
            assert.equal(at.code, 0, `${edge}: ${at.stderr}`)
        }
        await refused([
            ['a figure that does not touch the edge the note names', withNote('scan-cuts-figure', note => { note.measure.figure = [212, 300, 950, 1011] }),
                /"notes" \(scan-cuts-figure\): the figure's box \[212, 300, 950, 1011\] does not touch the right edge of a scan of 960 by 1200: the note says that the scan ends before the figure does, and the measure does not/],
            ['a figure that touches another edge than the note names', withNote('scan-cuts-figure', note => { note.edge = 'bottom' }),
                /"notes" \(scan-cuts-figure\): the figure's box \[212, 300, 960, 1011\] does not touch the bottom edge of a scan of 960 by 1200/],
            ['a box that is outside the scan', withNote('scan-cuts-figure', note => { note.measure.figure = [212, 300, 970, 1011] }), /"notes" \(scan-cuts-figure\): "measure", the size of the scan in pixels and the box of the figure in it/],
            ['an edge that is none', withNote('scan-cuts-figure', note => { note.edge = 'far' }), /"notes" \(scan-cuts-figure\): "edge", the edge of the scan the figure ends at \(left, top, right, bottom\)/],
            ['no word on which part is beyond the edge', withNote('scan-cuts-figure', note => delete note.part), /"notes" \(scan-cuts-figure\): "part", which part of the bird is beyond the scan's edge, in plain words/],
        ])

        // A second figure. The sheet's own caption names the figures, or the file's page does in its own words.
        const second = quote => plate => { plate.also = ['Ixobrychus exilis']; if (quote) plate.read.also = [quote] }
        for (const quote of [{ on: 'plate', words: 'Fig. 1. Ixobrychus exilis. Fig. 2. Botaurus lentiginosus.' },
            { field: 'description', words: 'Items depicted on plate: on top Ixobrychus exilis; below Botaurus lentiginosus' }]) {
            const named = await tried(second(quote))
            assert.equal(named.code, 0, named.stderr)
            assert.deepEqual(named.written.credits[MADE_UP_ID].also, ['Ixobrychus exilis'])
        }
        await refused([
            ['a second figure with neither a caption nor words of the page', second(), /"read\.also": the words of a fetched page that state it/],
            ['a second figure that the quoted words do not name', second({ field: 'description', words: 'Two herons on one sheet' }), /"read\.also": the words quoted do not name Ixobrychus exilis/],
        ])
    })
    // The Willow Tit's record (card 445) is of that second kind: its sheet prints one title over both figures and no
    // word at either, and its page says which figure is which. Held back or in the pack, its record names the other
    // bird under "also" and quotes the page's field for it.
    const tit = everything['445']
    if (tit !== undefined) {
        assert.deepEqual(tit.also, ['Periparus ater'])
        assert.ok(tit.read.also.some(entry => entry.field !== undefined && /On top: Coal tit .*below: Willow/.test(entry.words)), '445: the page\'s words on which figure is which')
        // In the pack its scan ends before the lower figure does, and the record and the credit say so.
        if (!('445' in held)) {
            assert.ok(noteOf(tit, 'scan-cuts-figure'), '445: the scan cuts the card\'s figure, and the record has no note "scan-cuts-figure"')
            assert.ok(manifest['445'].notes.some(note => note.kind === 'scan-cuts-figure' && note.part), '445: the credit does not say that the scan ends before the bird does')
        }
    }
})

// "sex-from-plumage": the plate shows the female alone, and neither the sheet nor a fetched page says so. The record
// then has this note in the place of the words under "read.shows": what the figure shows, in plain words, and, where
// a description of the two sexes was found, its words with their page. The credit says in one sentence that the plate
// shows the female alone and that this was read from her plumage; the sentence "The plate shows the female." is for
// a plate whose page says it, and is left out here.
test('where nothing says that a plate shows the female alone, the record says that it was read from her plumage, and so does the credit', needsPython, async () => {
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        const run = await tried(withNote('sex-from-plumage'))
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [MADE_UP_ID]: { ...MADE_UP_CREDIT, notes: [{ kind: 'sex-from-plumage' }] } })
        // A description of the two sexes is quoted where one was found, and is no part of the form.
        const undescribed = await tried(withNote('sex-from-plumage', note => delete note.quotes))
        assert.equal(undescribed.code, 0, undescribed.stderr)
        await refused([
            ['"shows" with neither quoted words nor the note', plate => { plate.shows = 'female' },
                /"read\.shows": the words the record rests on where it says that the plate shows the female alone: .*; where nothing says it, the note "sex-from-plumage" under "notes"/],
            ['both at once: words that say it, and the note that nothing does', withNote('sex-from-plumage', (note, plate) => { plate.read.shows = [{ field: 'description', words: 'Plate 12. Botaurus lentiginosus, the female' }] }),
                /"read\.shows": the record quotes words that say what the plate shows and has the note "sex-from-plumage", which says that nothing says it/],
            ['the note on a record that does not say what the plate shows', withNote('sex-from-plumage', (note, plate) => delete plate.shows),
                /"notes" \(sex-from-plumage\): the note goes with "shows" \(female\): it says how that was read/],
            ['a description without where it stands', withNote('sex-from-plumage', note => delete note.quotes[0].field), /"notes" \(sex-from-plumage\): "quotes", the words of a fetched page the note rests on/],
        ])
    })
    // That a quoted description is in its file is for check-fetched.py: "the words a note quotes are on the fetched page", above.
})

// "maker-unsure": the print letters who made it, and that line could not be read for certain. A credit names the one
// the plate prints as its maker (the hand review's line for card 603 under "credit"): where the record quotes a line
// of the print that says who made it, one of those the credit names is in that line, and a credit that gives somebody
// else, the author of the plate's book for one, is refused. Where the line could not be read for certain the record
// quotes no line and has this note: the pieces of the line that each of two readers read for certain, which hold the
// print's words for who did what and no name, and the words of the page that name the one the credit gives, with
// what the page says that one is. Built on a made-up record. The file card 303 had from the first import needed the note and
// was held back; since 13 Dec 2026 the card's plate is another print, whose maker's name both readings give.
// A single "d.", a print's shortest word for who drew it, is one of the print's words for who did what in a reading of
// the note (answered on 14 December 2026): a reading whose one word it is is taken, a piece of a name beside it and
// any other single letter are refused as before, and so is the note beside a maker's line that was read. A quoted line
// of the print is not told as a maker's line by that letter: the import knows such a line by the longer words alone.
test('a credit names the one the plate prints as its maker, or says that the print\'s line could not be read for certain and whom the page names', needsPython, async () => {
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        const run = await tried(withNote('maker-unsure'))
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [MADE_UP_ID]: { ...MADE_UP_CREDIT, notes: [{ kind: 'maker-unsure', role: 'creator' }] } })
        // A line whose one word for who did what is a single "d." (answered on 14 December 2026): both readers read that word.
        const shortWord = await tried(withNote('maker-unsure', note => { note.readings = [['d.'], ['d.']] }))
        assert.equal(shortWord.code, 0, shortWord.stderr)
        assert.deepEqual(shortWord.written.credits[MADE_UP_ID].notes, [{ kind: 'maker-unsure', role: 'creator' }])
        // The author of the book in the maker's place, where the print letters another.
        const author = plate => {
            plate.artist = 'Ben Author'
            Object.assign(plate.evidence, { last: 'Ben Author', died: 1880, names: 'review' })
            plate.pageSays.people = [['Ben Author', 1880]]
            plate.read.artist = [{ on: 'plate', words: 'Ann Example del. et lith.' }, { field: 'creator', words: 'Author, Ben, 1810-1880' }]
            plate.read.died = [{ who: 'Ben Author', died: 1880, field: 'creator', words: 'Author, Ben, 1810-1880' }]
        }
        await refused([
            ['a credit that gives the author where the print letters another as its maker', author,
                /"artist": the print letters who made it \(ann example del\. et lith\.\), and the credit names Ben Author, whom that line does not name\. A credit names the one the plate prints as its maker; where the print's line could not be read for certain, the record says so in a note \("maker-unsure"\) and quotes no name from it/],
            ['the same with the note beside a line that was read', plate => { author(plate); plate.notes = [{ ...structuredClone(MADE_UP_NOTES['maker-unsure']), quotes: [{ field: 'creator', words: 'Author, Ben, 1810-1880' }] }] },
                /"notes" \(maker-unsure\): the record quotes a line of the print that says who made it \("read\.artist", "on": "plate"\), so the line was read: the credit names that one, and the note is left out/],
            ['a note with a name in it', withNote('maker-unsure', note => { note.readings = [['A. Example del.', 'lith.'], ['del.', 'lith.']] }),
                /"notes" \(maker-unsure\): 'A\. Example del\.' holds more than the print's words for who did what: a name that was not read for certain is not given, in a note either/],
            // And the rule of the single "d." can fail: a piece of a name beside it, another single letter in its place,
            // and the note beside a maker's line that the record quotes as read on the plate are refused as before.
            ['a reading that holds a piece of a name beside the print\'s short word for who drew it', withNote('maker-unsure', note => { note.readings = [['L. Bev', 'd.'], ['d.']] }),
                /"notes" \(maker-unsure\): 'L\. Bev' holds more than the print's words for who did what: a name that was not read for certain is not given, in a note either/],
            ['a reading whose one word is another single letter', withNote('maker-unsure', note => { note.readings = [['p.'], ['p.']] }),
                /"notes" \(maker-unsure\): 'p\.' holds more than the print's words for who did what: a name that was not read for certain is not given, in a note either/],
            // The short word counts as the print letters it: a capital "D." is the initial of a name, alone and beside the word.
            ['a reading whose one word is the short word as a capital', withNote('maker-unsure', note => { note.readings = [['D.'], ['D.']] }),
                /"notes" \(maker-unsure\): 'D\.' holds more than the print's words for who did what: a name that was not read for certain is not given, in a note either/],
            ['a reading with a capital initial before the short word', withNote('maker-unsure', note => { note.readings = [['D. d.'], ['d.']] }),
                /"notes" \(maker-unsure\): 'D\. d\.' holds more than the print's words for who did what: a name that was not read for certain is not given, in a note either/],
            ['the note with the short word, beside a maker\'s line that the record quotes as read on the plate',
                plate => { author(plate); plate.notes = [{ ...structuredClone(MADE_UP_NOTES['maker-unsure']), readings: [['d.'], ['d.']], quotes: [{ field: 'creator', words: 'Author, Ben, 1810-1880' }] }] },
                /"notes" \(maker-unsure\): the record quotes a line of the print that says who made it \("read\.artist", "on": "plate"\), so the line was read: the credit names that one, and the note is left out/],
            ['two readings with no piece alike', withNote('maker-unsure', note => { note.readings = [['del.'], ['lith.']] }),
                /"notes" \(maker-unsure\): the two readings have no piece alike: what both readers read alike is what the note rests on/],
            ['no word on what the page says the named person is', withNote('maker-unsure', note => delete note.role),
                /"notes" \(maker-unsure\): "role", what the page says the one the credit names is \(author, artist, creator, illustrator, engraver, lithographer, publisher\)/],
            ['words of the page that do not name the one the credit names', withNote('maker-unsure', note => { note.quotes = [{ field: 'creator', words: 'Sample, Will, 1800-1870' }] }),
                /"notes" \(maker-unsure\): the words quoted do not name Ann Example as the creator: the credit names whom the page names, with what the page says they are/],
            ['words of the page that name that one as something else', withNote('maker-unsure', note => { note.role = 'engraver' }),
                /"notes" \(maker-unsure\): the words quoted do not name Ann Example as the engraver/],
        ])
        // A print can spell a name in its own letters: the marks over a letter do not make it another name.
        const spelt = await tried(plate => { plate.read.artist = [{ on: 'plate', words: 'A. Exämple del. et lith.' }, { field: 'creator', words: 'Example, Ann, 1815-1890' }] })
        assert.equal(spelt.code, 0, spelt.stderr)
        // The rule's limit, pinned: the import knows a maker's line by the print's Latin words alone (del., pinx., lith.,
        // sc., fec. and their forms). A line in other words is not seen by it, so the same author in the maker's place
        // passes. Whoever writes such a record holds it to its lettering; widening the words changes this line on purpose.
        const inOtherWords = await tried(plate => { author(plate); plate.read.artist[0].words = 'Drawn from Nature & on Stone by Ann Example' })
        assert.equal(inOtherWords.code, 0, inOtherWords.stderr)
        // The same limit for the single "d.": it is a word of a reading of the note, and no word by which a quoted line is
        // told as a maker's line, so a line that ends in it is not seen either.
        const withTheShortWord = await tried(plate => { author(plate); plate.read.artist[0].words = 'Ann Example d.' })
        assert.equal(withTheShortWord.code, 0, withTheShortWord.stderr)
    })
    // On the pack's own records the rule holds: the import passes them (above). Card 303's plate is another print now, which
    // letters its maker so that the name was read: no line under "held" holds it back for its maker, and its record is
    // without the note. A line that holds the plate back to be looked at again says nothing of its maker and is no such line.
    assert.ok(!('303' in held) || /^The plate is to be looked at again\./.test(held['303'].why),
        'card 303\'s plate is another print since 13 December 2026, whose maker\'s name was read: no line under "held" holds it back for its maker')
    assert.equal(noteOf(everything['303'], 'maker-unsure'), undefined)
})

// Who made the picture, where the print says nothing (answered on 14 December 2026). "maker-not-lettered": two
// readings, made apart, found no signature and no line of a maker on the picture, and the credit names the one the
// file's page names. The note has what each reader found, in plain words and with no name, and quotes what the page
// says of that one: with "role", what the page says they are, as for a line that was not read for certain; or without
// it, where the page names them and does not say what they did (a category of the book's part, the one in whose work
// the plate is), and then the quoted words hold the name the credit gives and the credit's sentence says that the page
// does not say who drew the picture. It is refused where the record quotes a maker's line read on the plate and
// beside the two notes on such a line. "picture-of-a-painting": the file is a picture of a painting that was taken
// from a later publication; the note quotes the page's Source and what the page says of the rights in the file. It is
// refused on a record that names a book as the plate's work, without the Source, and where the quoted words call the
// file a photograph: a photograph is no plate, whatever a note says. Built on a made-up record.
test('a credit says that no maker\'s line was found on the picture and whom its page names, and that a picture of a painting comes from a later publication', needsPython, async () => {
    const painting = { kind: 'picture-of-a-painting', quotes: [{ field: 'Source', words: 'A. Writer: The made-up paintings of shore birds. A Made-Up Review, 2009, pp. 67-90.' },
        { field: 'Permission', words: 'This file has been identified as being free of known restrictions under copyright law.' }] }
    const withPainting = (change = () => {}) => plate => { delete plate.work; delete plate.read.work; plate.notes = [structuredClone(painting)]; change(plate.notes[0], plate) }
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        const named = await tried(withNote('maker-not-lettered'))
        assert.equal(named.code, 0, named.stderr)
        assert.deepEqual(named.written.credits[MADE_UP_ID].notes, [{ kind: 'maker-not-lettered', role: 'creator' }])
        // The page names that one and does not say what they did: no role, and the quoted words hold the credit's name.
        const unsaid = await tried(withNote('maker-not-lettered', note => { delete note.role; note.quotes = [{ field: 'category', words: 'A made-up history of shore birds (Ann Example)' }] }))
        assert.equal(unsaid.code, 0, unsaid.stderr)
        assert.deepEqual(unsaid.written.credits[MADE_UP_ID].notes, [{ kind: 'maker-not-lettered' }])
        // The test's own reading of a credit from a record says the same: no role where the note has none.
        assert.deepEqual([noteCredit({ kind: 'maker-not-lettered', readings: [], quotes: [] }, MADE_UP_RECORD)], unsaid.written.credits[MADE_UP_ID].notes)
        // A picture of a painting: a record without a work, with the page's Source and what the page says of the rights.
        const shown = await tried(withPainting())
        assert.equal(shown.code, 0, shown.stderr)
        assert.deepEqual(shown.written.credits[MADE_UP_ID].notes, [{ kind: 'picture-of-a-painting' }])
        // A photogravure is a print and no photograph: the note is taken with that word in its Source.
        const gravure = await tried(withPainting(note => { note.quotes[0].words = 'A. Writer: The made-up paintings of shore birds, with photogravure plates. A Made-Up Review, 2009.' }))
        assert.equal(gravure.code, 0, gravure.stderr)
        assert.equal(shown.written.credits[MADE_UP_ID].work, undefined)
        await refused([
            // And the rule can fail.
            ['a picture without a maker\'s line, on a record that quotes a maker\'s line read on the plate',
                withNote('maker-not-lettered', (note, plate) => { plate.read.artist.push({ on: 'plate', words: 'Ann Example del. et lith.' }) }),
                /"notes" \(maker-not-lettered\): the record quotes a line of the print that says who made it \("read\.artist", "on": "plate"\), so the print letters its maker: the credit names that one, and the note is left out/],
            ['a picture without a maker\'s line, whose quoted words do not hold the name the credit gives',
                withNote('maker-not-lettered', note => { delete note.role; note.quotes = [{ field: 'category', words: 'A made-up history of shore birds (Will Sample)' }] }),
                /"notes" \(maker-not-lettered\): the words quoted do not hold Ann Example, whom the credit names: the note quotes what the page says of the one the credit names/],
            ['a picture without a maker\'s line, with words of the page that do not name the one the credit names as what the note says', withNote('maker-not-lettered', note => { note.role = 'engraver' }),
                /"notes" \(maker-not-lettered\): the words quoted do not name Ann Example as the engraver: the credit names whom the page names, with what the page says they are/],
            ['a picture without a maker\'s line, beside the note for a line that was not read for certain', plate => { withNote('maker-not-lettered')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['maker-unsure'])) },
                /"notes" \(maker-not-lettered\): the record also has the note "maker-unsure", which is for a line of the print on its maker: this note is for a picture on which no such line was found/],
            ['a picture without a maker\'s line, beside the note for a line of which nothing could be read', plate => { withNote('maker-not-lettered')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['maker-line-unread'])) },
                /"notes" \(maker-not-lettered\): the record also has the note "maker-line-unread", which is for a line of the print on its maker: this note is for a picture on which no such line was found/],
            ['a picture without a maker\'s line, with a name in a reading', withNote('maker-not-lettered', note => { note.readings[1] = 'no line; perhaps Example' }),
                /"notes" \(maker-not-lettered\): 'no line; perhaps Example' has a capital letter or a name of the credit: a reading says in plain words, small letters throughout, what the reader found on the picture, and it found no name of a maker/],
            ['a picture without a maker\'s line, with one reading', withNote('maker-not-lettered', note => { note.readings.pop() }),
                /"notes" \(maker-not-lettered\): "readings", what each of two readers found lettered on the picture, in plain words: two readings/],
            ['a sentence typed into the note of a picture without a maker\'s line', withNote('maker-not-lettered', note => { note.sentence = 'Nobody signed it.' }),
                /"notes" \(maker-not-lettered\): the kind, "readings", "quotes" and, where the page says what the one the credit names is, "role", and nothing else/],
            ['a picture of a painting, on a record that names a book as the plate\'s work', plate => { plate.notes = [structuredClone(painting)] },
                /"notes" \(picture-of-a-painting\): the record names a book as the plate's work \("work"\), and a plate of a book is no picture of a painting taken from a later publication: the note is left out/],
            ['a picture of a painting, without the page\'s Source', withPainting(note => { note.quotes.shift() }),
                /"notes" \(picture-of-a-painting\): no words quoted from the field Source of the file's page: the note quotes the publication that the page names as the file's source/],
            ['a picture of a painting, without what the page says of the rights in the file', withPainting(note => { note.quotes.pop() }),
                /"notes" \(picture-of-a-painting\): the note also quotes what the page says of the rights in the file, with its field/],
            ['a picture of a painting, whose quoted words call the file a photograph', withPainting(note => { note.quotes[0].words = 'Photograph by A. Writer, 2009' }),
                /"notes" \(picture-of-a-painting\): the words quoted call the file a photograph or name who photographed it \('Photograph by A\. Writer, 2009'\): the note is for a painted picture alone, and a photograph is no plate, whatever a note says/],
            // The word in the other languages a file's page is written in, and the word "photographic".
            ['a picture of a painting, whose quoted words name who photographed it in German', withPainting(note => { note.quotes[0].words = 'Foto: A. Writer, 2009' }),
                /"notes" \(picture-of-a-painting\): the words quoted call the file a photograph or name who photographed it \('Foto: A\. Writer, 2009'\)/],
            ['the same in French', withPainting(note => { note.quotes[0].words = 'Photographie de A. Writer' }),
                /"notes" \(picture-of-a-painting\): the words quoted call the file a photograph or name who photographed it \('Photographie de A\. Writer'\)/],
            ['the same in Spanish', withPainting(note => { note.quotes[0].words = 'Fotógrafo: A. Writer' }),
                /"notes" \(picture-of-a-painting\): the words quoted call the file a photograph or name who photographed it \('Fotógrafo: A\. Writer'\)/],
            ['a picture of a painting, whose quoted words call the file a photographic reproduction', withPainting(note => { note.quotes[1].words = 'a faithful photographic reproduction of a two-dimensional work of art' }),
                /"notes" \(picture-of-a-painting\): the words quoted call the file a photograph or name who photographed it \('a faithful photographic reproduction of a two-dimensional work of art'\)/],
            ['a sentence typed into the note of a picture of a painting', withPainting(note => { note.sentence = 'It is a reproduction.' }),
                /"notes" \(picture-of-a-painting\): the kind and "quotes", and nothing else/],
        ])
    })
})

// A year that is not shown to be the plate's own (answered on 14 December 2026). "year-of-the-work": the date in the
// credit is that of the volume, of the edition or of the whole work the plate is from, as the plate's own page gives
// it, and the plate's own year was read nowhere. The note says which of the three ("of") and quotes the page's words,
// which hold the date the record gives; where the record's ground rests on the year, they hold the year the ground
// counts, and the credit is told so ("rests"), for the sentence's second wording. The kind has a form for a plate that
// letters a year of its own which two readings do not give alike (answered on 14 December 2026): the note then holds
// the two readings, and the credit is told so ("lettered"), for the sentence's third wording. "two-years-on-page": the page gives
// two years, one in its date field, which the credit shows, and another elsewhere ("other"); the note quotes both, and
// it is allowed only on a ground that does not rest on the year. Neither stands beside the note that no year is
// known. Built on the two made-up records, the one on the ground of the artist and the one on a year.
// And the row of the ground printed-by-1849: a file of Wikimedia Commons on it quotes its year from the date field of
// its page, or has the first note. Shown on the pack's own file of that ground.
const COMMONS_BY_1849 = some(plate => plate.ground === 'printed-by-1849' && plate.source.name === 'Wikimedia Commons')

test('a credit says that its date is the volume\'s, the edition\'s or the whole work\'s, and that a page gives two years', needsPython, async () => {
    const both = plate => { withNote('year-of-the-work')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['two-years-on-page'])) }
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        // On a ground that does not rest on the year: each of the three, and both notes together.
        for (const of of ['volume', 'edition', 'whole work']) {
            const run = await tried(withNote('year-of-the-work', note => { note.of = of }))
            assert.equal(run.code, 0, run.stderr)
            assert.deepEqual(run.written.credits[MADE_UP_ID].notes, [{ kind: 'year-of-the-work', of }])
        }
        const two = await tried(both)
        assert.equal(two.code, 0, two.stderr)
        assert.deepEqual(two.written.credits[MADE_UP_ID].notes, [{ kind: 'year-of-the-work', of: 'volume' }, { kind: 'two-years-on-page', other: '1859' }])
        // A span of years: the words quoted hold each of its years.
        const span = await tried(withNote('year-of-the-work', (note, plate) => {
            plate.date = '1859–1862'; plate.read.date = [{ field: 'date', words: '1859-1862' }]; note.of = 'whole work'; note.quotes = [{ field: 'date', words: '1859-1862' }]
        }))
        assert.equal(span.code, 0, span.stderr)
        await refused([
            // And the rule can fail.
            ['the date of a volume, beside the note that no year is known', plate => { withNote('year-not-known')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['year-of-the-work'])) },
                /"notes" \(year-of-the-work\): the record says that no year is known \("year-not-known"\), and this note says what the date in the credit is the date of: one or the other/],
            ['the date of a volume, whose quoted words do not hold the year the record gives', withNote('year-of-the-work', note => { note.quotes[0].words = '1859' }),
                /"notes" \(year-of-the-work\): the words quoted do not hold 1862, the date the record gives: the note quotes the page's words for the date the credit shows/],
            ['the date of a span of years, whose quoted words hold one of its two years', withNote('year-of-the-work', (note, plate) => { plate.date = '1859–1862'; plate.read.date = [{ field: 'date', words: '1859-1862' }] }),
                /"notes" \(year-of-the-work\): the words quoted do not hold 1859–1862, the date the record gives/],
            ['a date that is the date of something else', withNote('year-of-the-work', note => { note.of = 'plate' }),
                /"notes" \(year-of-the-work\): "of", what the date in the credit is the date of \(volume, edition, whole work\)/],
            ['the date of a volume, quoted from another page than the plate\'s own', withNote('year-of-the-work', note => { note.quotes = [{ in: MADE_UP_BOOK_TEXT, words: 'Vol. II. 1862.' }] }),
                /"notes" \(year-of-the-work\): the words quoted are of the plate's own page, each with its field \("field"\): the note says what the date is as that page gives it/],
            ['the date of a volume, with nothing quoted', withNote('year-of-the-work', note => { delete note.quotes }),
                /"notes" \(year-of-the-work\): "quotes", the words of a fetched page the note rests on/],
            ['a sentence typed into the note of a volume\'s date', withNote('year-of-the-work', note => { note.sentence = 'The volume came out in 1862.' }),
                /"notes" \(year-of-the-work\): the kind, "of", "quotes" and, for a lettered year that two readings do not give alike, "readings", and nothing else: a figure that was read with a doubt is given nowhere but in a reading, in its square brackets/],
            ['two years on a page, whose two quotes hold the same year', withNote('two-years-on-page', note => { note.other = '1862'; note.quotes[1].words = 'A made-up history of shore birds (1862)' }),
                /"notes" \(two-years-on-page\): 1862 is the year the credit shows: the note is for a page that gives another year elsewhere, and quotes both/],
            ['two years on a page, whose other year no quoted words hold', withNote('two-years-on-page', note => { note.other = '1850' }),
                /"notes" \(two-years-on-page\): no words quoted from another field of the plate's own page than its date field hold 1850, the other year the note says the page gives/],
            ['two years on a page, with the other year quoted from the date field alone', withNote('two-years-on-page', note => { note.quotes = [{ field: 'date', words: '1862' }, { field: 'Date', words: '1859' }] }),
                /"notes" \(two-years-on-page\): no words quoted from another field of the plate's own page than its date field hold 1859/],
            ['two years on a page, without the words of the date field', withNote('two-years-on-page', note => { note.quotes.shift() }),
                /"notes" \(two-years-on-page\): no words quoted from the date field of the plate's own page hold 1862, the date the record gives: the credit shows the year of that field/],
            ['two years on a page, whose other year is no year', withNote('two-years-on-page', note => { note.other = 'about 1859' }),
                /"notes" \(two-years-on-page\): "other", the other year the page gives, in four figures/],
            ['two years on a page, beside the note that no year is known', plate => { withNote('year-not-known')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['two-years-on-page'])) },
                /"notes" \(two-years-on-page\): the record says that no year is known \("year-not-known"\), and this note says that the page gives two: one or the other/],
            ['a sentence typed into the note of a page\'s two years', withNote('two-years-on-page', note => { note.sentence = 'One of them is the plate\'s.' }),
                /"notes" \(two-years-on-page\): the kind, "other" and "quotes", and nothing else/],
        ])
    })
    // The kind's form for a plate that letters a year of its own which two readings do not give alike (answered on
    // 14 December 2026). The base's sentence says that when the plate itself was printed "was not read": of a plate
    // on which a year is lettered and was read, with a doubt and not alike, that is not so. The note then holds the
    // lettering with that year as each of the two readers read it, each doubted figure in square brackets, and the
    // credit is told so ("lettered"), for the sentence's third wording, which gives no figure of the year.
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        const READINGS = ['Ibis , 18[6][2] Pl. III.', 'Ibis, 1[8][5][2] Pl. III.']
        const lettered = (change = () => {}) => withNote('year-of-the-work', (note, plate) => { note.readings = [...READINGS]; change(note, plate) })
        const taken = await tried(lettered())
        assert.equal(taken.code, 0, taken.stderr)
        assert.deepEqual(taken.written.credits[MADE_UP_ID].notes, [{ kind: 'year-of-the-work', of: 'volume', lettered: true }])
        assert.deepEqual(noteCredit({ ...MADE_UP_NOTES['year-of-the-work'], readings: READINGS }, MADE_UP_RECORD), taken.written.credits[MADE_UP_ID].notes[0])
        // Two readings that doubt the same figure and read it alike are still no year that was read for certain.
        assert.equal((await tried(lettered(note => { note.readings = ['18[6]2', '18[6]2'] }))).code, 0)
        // And the rule can fail.
        await refused([
            // A figure that the two readers did not read alike stands in square brackets in each reading: no doubted figure is given.
            ['a reading that gives a doubted figure outside square brackets', lettered(note => { note.readings = ['Ibis, 1862 Pl. III.', 'Ibis, 18[5]2 Pl. III.'] }),
                /"notes" \(year-of-the-work\): the readings 'Ibis, 1862 Pl\. III\.' and 'Ibis, 18\[5\]2 Pl\. III\.' differ in a figure of the year that one of them gives outside square brackets: a figure that two readers did not read alike is a doubted figure, and each reading sets it in square brackets/],
            ['two readings that give two years, neither with a doubt', lettered(note => { note.readings = ['1862', '1852'] }), /differ in a figure of the year that one of them gives outside square brackets/],
            ['the lettered year in a field of its own', lettered(note => { note.lettered = '1862' }),
                /"notes" \(year-of-the-work\): the kind, "of", "quotes" and, for a lettered year that two readings do not give alike, "readings", and nothing else: a figure that was read with a doubt is given nowhere but in a reading, in its square brackets/],
            // A year that both readers read alike and for certain is quoted as read on the plate.
            ['two readings that give the year alike and for certain', lettered(note => { note.readings = ['Ibis, 1862 Pl. III.', 'Ibis, 1862 Pl. III'] }),
                /"notes" \(year-of-the-work\): the two readings give the year 1862 alike and for certain: such a year is quoted as read on the plate \("read\.date", "on": "plate"\), and the note is in its first form or is left out/],
            ['a record that quotes a year as read on the plate', lettered((note, plate) => { plate.read.date.push({ on: 'plate', words: '1862' }) }),
                /"notes" \(year-of-the-work\): the record quotes a year as read on the plate \("read\.date", "on": "plate"\), so the year was read: "readings" is for a lettered year that two readings do not give alike/],
            ['one reading', lettered(note => { note.readings.pop() }),
                /"notes" \(year-of-the-work\): "readings", the plate's lettering with its year as each of two readers read it, each doubted figure in square brackets: two readings, each with one year of four figures/],
            ['a reading without a year', lettered(note => { note.readings[1] = 'Ibis, Pl. III.' }), /two readings, each with one year of four figures/],
            ['a reading with two years', lettered(note => { note.readings[1] = 'Ibis, 18[5]2 and 1862' }), /two readings, each with one year of four figures/],
        ])
    })
    await onTheMadeUpPlate(async ({ tried }) => {
        // On a ground that rests on the year the form is refused: the plate's own year is what such a ground asks for.
        const onTheYear = await tried(plate => { plate.notes = [{ kind: 'year-of-the-work', of: 'volume', quotes: [{ field: 'date', words: '1918' }], readings: ['19[1]8', '19[0]8'] }] })
        assert.notEqual(onTheYear.code, 0)
        assert.match(onTheYear.stderr, /"ground": the ground us-before-1929 rests on the year of the plate, and the note says that the plate letters a year that two readings do not give alike: such a plate stands on a ground that does not rest on the year \(artist, cc0\) or on a licence alone/)
    }, MADE_UP_FACTS_RECORD)
    // A ground that rests on the year of the plate: the made-up plate that stands on the year and the place of its book.
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        const onTheYear = change => plate => { plate.notes = [{ kind: 'year-of-the-work', of: 'volume', quotes: [{ field: 'date', words: '1918' }] }]; change?.(plate.notes[0], plate) }
        // The credit is told that the ground rests on that date.
        const rests = await tried(onTheYear())
        assert.equal(rests.code, 0, rests.stderr)
        assert.deepEqual(rests.written.credits[MADE_UP_ID].notes, [{ kind: 'year-of-the-work', of: 'volume', rests: true }])
        // The test's own reading of a credit from a record says the same: the ground of this record rests on the year,
        // and the ground of the other made-up record does not.
        assert.deepEqual([noteCredit({ kind: 'year-of-the-work', of: 'volume' }, MADE_UP_FACTS_RECORD)], rests.written.credits[MADE_UP_ID].notes)
        assert.deepEqual(noteCredit({ kind: 'year-of-the-work', of: 'volume' }, MADE_UP_RECORD), { kind: 'year-of-the-work', of: 'volume' })
        await refused([
            ['the date of a volume on a ground that rests on the year, whose quoted words do not hold the year the ground counts',
                onTheYear((note, plate) => { plate.evidence.latest = 1917 }),
                /"notes" \(year-of-the-work\): the ground us-before-1929 rests on the year 1917 \("evidence\.latest"\), and the words quoted do not hold it: the credit says that the ground rests on the date of the volume, so the note quotes the page's words for that year/],
            ['two years on a page, on a ground that rests on the year', plate => { plate.notes = [{ kind: 'two-years-on-page', other: '1905', quotes: [{ field: 'date', words: '1918' }, { field: 'description', words: 'First printed in 1905' }] }] },
                /"ground": the ground us-before-1929 rests on the year of the plate, and the note says that nothing that was read tells which of the page's two years is the plate's: such a plate stands on a ground that does not rest on the year \(artist, cc0\) or on a licence alone/],
        ])
    }, MADE_UP_FACTS_RECORD)
    // The row of the ground printed-by-1849, on the pack's own file of Wikimedia Commons on that ground: its year is
    // quoted from the date field of its page. Quoted from another field it is refused, and taken with the note.
    const elsewhere = plate => { plate.read.date.forEach(entry => { entry.field = 'Description' }) }
    const noted = plate => {
        elsewhere(plate)
        plate.notes = [...plate.notes ?? [], { kind: 'year-of-the-work', of: 'edition', quotes: plate.read.date.map(({ field, words }) => ({ field, words })) }]
    }
    const [asItIs, moved, withTheNote] = await Promise.all([changed(COMMONS_BY_1849, () => {}), changed(COMMONS_BY_1849, elsewhere), changed(COMMONS_BY_1849, noted)].map(records => runImport(records)))
    assert.equal(asItIs.code, 0, asItIs.stderr)
    assert.notEqual(moved.code, 0, 'a file of Wikimedia Commons on the ground printed-by-1849 whose year is quoted from another field than the date field, without the note: the import took it')
    assert.match(moved.stderr, /"read\.date": on the ground printed-by-1849 a file of Wikimedia Commons quotes its year from the date field of its page \("field": "Date"\), or says in a note \("year-of-the-work"\) that the year is that of the volume or the edition the plate is of, with the page's words for it/)
    assert.equal(withTheNote.code, 0, withTheNote.stderr)
    // No plate of a book is asked for it: a book's year is quoted from its volume or from the plate.
    const books = Object.entries(plates).filter(([, plate]) => plate.ground === 'printed-by-1849' && plate.source.name !== 'Wikimedia Commons')
    assert.ok(books.length > 0 && books.every(([, plate]) => noteOf(plate, 'year-of-the-work') === undefined))
})

// "year-not-known": no fetched page and no lettering gives the plate's year. The record then says "year not known"
// where the year stands, quotes no year, and has this note with what was read for the year, named; it stands on a
// ground that does not rest on the plate's year, or on a licence alone. The credit says "year not known" in the
// year's place. Built on a made-up record: no plate of the pack lacks its year.
test('a record may say that the year is not known only on a ground that does not rest on the year, with what was read for it', needsPython, async () => {
    await onTheMadeUpPlate(async ({ tried, refused }) => {
        const run = await tried(withNote('year-not-known'))
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [MADE_UP_ID]: { ...MADE_UP_CREDIT, year: 'year not known', notes: [{ kind: 'year-not-known' }] } })
        await refused([
            ['neither a year nor the note', plate => { plate.date = 'year not known'; delete plate.read.date; delete plate.pageSays.date },
                /"notes": a record whose date is "year not known" has the note "year-not-known", with what was read for the year/],
            ['no year at all', plate => { delete plate.date; delete plate.read.date; delete plate.pageSays.date }, /"date": when/],
            ['the note beside a year', plate => { plate.notes = [structuredClone(MADE_UP_NOTES['year-not-known'])] },
                /"date": a record with the note "year-not-known" says "year not known" where the year stands; one that has a year has no such note/],
            ['the note beside another note and a year', plate => { withNote('another-bird')(plate); plate.notes.push(structuredClone(MADE_UP_NOTES['year-not-known'])) },
                /"date": a record with the note "year-not-known" says "year not known" where the year stands/],
        ])
    })
    // A ground that rests on the year of the plate: the made-up plate that stands on the year and the place of its book.
    await onTheMadeUpPlate(async ({ refused }) => {
        await refused([
            ['no year on a ground that rests on a year', plate => { plate.date = 'year not known'; delete plate.read.date; plate.notes = [structuredClone(MADE_UP_NOTES['year-not-known'])] },
                /"ground": the ground us-before-1929 rests on the year of the plate, and the record says that the year is not known; such a plate stands on a ground that does not \(artist, cc0\) or on a licence alone/],
        ])
    }, MADE_UP_FACTS_RECORD)
    // The pack's own credits: each says when its plate was made, in the words its record quotes (a year, a span, a
    // century), and one says that the year is not known exactly where its record has the note.
    for (const [id, credit] of Object.entries(manifest)) {
        assert.ok(typeof credit.year === 'string' && credit.year.trim(), `${id}: a credit without a word on when the plate was made`)
        assert.equal(credit.year === 'year not known', noteOf(plates[id], 'year-not-known') !== undefined, `${id}: "year not known" goes with the note "year-not-known"`)
    }
})

// A painted scene that an edit took away (answered on 12 December 2026). Some birds cannot be taken out of their
// painted scene by the cutter, which the rows of the list of painted scenes say of them ("skipped": "The bird cannot be
// taken out of its painted scene whole"). The style tool can: by the bird's mask, with a soft patch of the scene kept
// under the bird where the tool's rules let one stay. The record says so by its edit's own operations and by no typed
// sentence, the credit says what was done and what stays in the edit's words and the import's order ("background
// removed, edges softened"), and the row of the plate's leaf says that the plate is in. Tried on a plate of the pack
// from a book whose edit takes the background away with the bird's mask and keeps a soft patch under the bird, with a
// row that is made up for its leaf.
const TAKEN_OUT_BY_AN_EDIT = some(plate => fromABook(plate) && plate.scene === undefined && plate.licence === undefined && plate.large !== undefined
    && !('wash' in (plate.cut ?? {})) && !('leaveOut' in (plate.cut ?? {}))
    && plate.edit?.ops.length === 1 && plate.edit.ops[0].op === 'remove-background' && plate.edit.ops[0].keep?.includes('bird') && plate.edit.ops[0].ground)
const rowFor = (plate, leaf = plate.scan.page) => ({ plates: [{ card: Number(TAKEN_OUT_BY_AN_EDIT), bird: plate.bird, leaf, state: 'in', batch: 1 }] })
test('a painted scene that an edit took away is brought in by its row: the record has the edit and no word for a scene that the cut left out, and the credit says what stays', needsPython, async () => {
    const plate = everything[TAKEN_OUT_BY_AN_EDIT]
    assert.ok(takesTheBackgroundAway(plate))
    assert.deepEqual(editedWords(plate.edit.ops), ['background removed', 'edges softened'], 'the plate the rule is tried on')
    // With the row of its leaf the plate is taken as it is: the credit says what the edit did and what stays under the
    // bird, a patch with a softened edge, and has no sentence about a scene that the cut removed.
    const run = await runImport(changed(TAKEN_OUT_BY_AN_EDIT, () => {}), { mode: [], scenes: rowFor(plate) })
    assert.equal(run.code, 0, run.stderr)
    assert.deepEqual(run.written.credits[TAKEN_OUT_BY_AN_EDIT].edited, ['background removed', 'edges softened'])
    assert.equal(run.written.credits[TAKEN_OUT_BY_AN_EDIT].scene, undefined)
    // The credit of the same plate without the row is the same credit: the row brings the plate in and adds no word.
    const without = await runImport(changed(TAKEN_OUT_BY_AN_EDIT, () => {}), { mode: [], scenes: { plates: [] } })
    assert.equal(without.code, 0, without.stderr)
    assert.deepEqual(without.written.credits, run.written.credits)
    // A plate whose scene the cut left out and that was edited afterwards says both, as before (the four answers'
    // third form): the row and the word go together there.
    const both = await runImport(changed(TAKEN_OUT_BY_AN_EDIT, plate => { plate.scene = 'removed' }), { mode: [], scenes: rowFor(plate) })
    assert.equal(both.code, 0, both.stderr)
    assert.equal(both.written.credits[TAKEN_OUT_BY_AN_EDIT].scene, 'removed')

    const SCENE = /"scene": the plate is a painted scene that was brought in with its scene left out \("scenes" in decisions\.json\), and the record does not say so/
    const refused = [
        ['a credit that lacks what stays: the softened edge of the patch under the bird',
            changed(TAKEN_OUT_BY_AN_EDIT, plate => { plate.edit.credit = 'Edited for Wingsearch: background removed' }),
            /"edit\.credit": "Edited for Wingsearch: background removed, edges softened", which is what the operations did/],
        ['the row of another leaf', changed(TAKEN_OUT_BY_AN_EDIT, () => {}), /"edit": "scenes" in decisions\.json brings in another leaf for this card than the record's "scan\.page"/,
            rowFor(plate, plate.scan.page.replace(/\/page\/n\d+\//, '/page/n99999/'))],
        ['a record without an edit', changed(TAKEN_OUT_BY_AN_EDIT, plate => {
            delete plate.edit
            delete plate.large
        }), SCENE],
        ['an edit without the bird\'s mask', changed(TAKEN_OUT_BY_AN_EDIT, plate => { delete plate.edit.masks.bird }),
            /"edit\.masks": a fade or a removed background needs the bird's mask: the bird is what they leave alone/],
        ['an edit without the bird\'s mask, which brings no plate of the list in either', changed(TAKEN_OUT_BY_AN_EDIT, plate => { delete plate.edit.masks.bird }), SCENE],
        ['an edit whose operation does not keep the bird\'s mask', changed(TAKEN_OUT_BY_AN_EDIT, plate => { plate.edit.ops[0].keep = [] }), SCENE],
        ['an edit that takes no background away', changed(TAKEN_OUT_BY_AN_EDIT, plate => {
            plate.edit.ops = [{ op: 'fade', edge: 'bottom', width: 28 }]
            plate.edit.outcome = 'fade'
            plate.edit.credit = 'Edited for Wingsearch: edges softened'
        }), SCENE],
    ]
    const runs = await Promise.all(refused.map(([, records, , scenes = rowFor(plate)]) => runImport(records, { scenes })))
    refused.forEach(([what, , message], at) => {
        assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
        assert.match(runs[at].stderr, message, what)
    })
})

// The two facts a ground can have beside it: that the record of the book states no rights, and
// that the painter is known to have died less than 100 years ago. The pack has plates with the
// first; the second is on a plate that is held back. This made-up plate has both, and the credit
// the import writes carries both, which is what the site turns into two sentences.
test('a made-up plate with both facts beside its ground: the credit says who died when, and that the source states no rights', needsPython, async () => {
    const pictures = mkdtempSync(join(tmpdir(), 'plates-pictures-'))
    try {
        const picture = flatPicture()
        writeFileSync(join(pictures, `${MADE_UP_ID}.webp`), picture)
        const madeUp = { ...structuredClone(MADE_UP_FACTS_RECORD), picture: { bytes: picture.length, sha256: sha256(picture) } }
        const run = await runImport({ [MADE_UP_ID]: madeUp }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [MADE_UP_ID]: MADE_UP_FACTS_CREDIT })
        assert.deepEqual(creditOf(madeUp), MADE_UP_FACTS_CREDIT)
        const listed = await runImport({ [MADE_UP_ID]: madeUp }, { pictures })
        assert.match(listed.stdout, /us-before-1929: latest year 1918, in the United States; Ben Example died in 1927; the source states no rights$/m)

        // Without the painter the record still passes, and the credit says nothing of a death.
        const plain = structuredClone(madeUp)
        delete plain.evidence.painter
        delete plain.read.died
        const without = await runImport({ [MADE_UP_ID]: plain }, { pictures, mode: [] })
        assert.equal(without.code, 0, without.stderr)
        const { last, died, ...rest } = MADE_UP_FACTS_CREDIT
        assert.deepEqual(without.written.credits, { [MADE_UP_ID]: rest })
        assert.ok(last && died)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// The seventh ground, 'died-by-1955' (answered on 10 December 2026): a plate is in the public domain where
// everyone the credit names as having painted or drawn it died in 1955 or earlier, and so did everyone else the
// record has a year of death for, and where it was published before 1929. Both years are years that were read,
// each quoted with the page it was read on, and the credit carries both, which the site says in one line. No plate
// of the first import stands on it, so the rule is shown on a made-up plate (e2e/made-up-plate.mjs): its painter
// died in 1941, its book is of 1912, and its plate also prints who put it on stone, whose year of death no fetched
// page gives. That one is named in the record with "year not read"; the one who drew the picture decides.
test('a made-up plate whose painter died by 1955 and that was published before 1929 passes, and its credit carries both years', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${MADE_UP_ID}.webp`]: flat })
    const madeUp = { ...structuredClone(MADE_UP_1955_RECORD), picture: pinned(flat) }
    const tried = change => { const plate = structuredClone(madeUp); change(plate); return runImport({ [MADE_UP_ID]: plate }, { pictures }) }
    try {
        const run = await runImport({ [MADE_UP_ID]: madeUp }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [MADE_UP_ID]: MADE_UP_1955_CREDIT })
        assert.deepEqual(creditOf(madeUp), MADE_UP_1955_CREDIT)
        assert.equal(MADE_UP_1955_CREDIT.died, 1941)
        assert.equal(MADE_UP_1955_CREDIT.year, '1912')
        const listed = await runImport({ [MADE_UP_ID]: madeUp }, { pictures })
        assert.match(listed.stdout, /died-by-1955: Cora Example died in 1941 \(names: printed\), published in 1912; W\. Sample \(put the plate on stone\): year not read$/m)
        assert.match(listed.stderr, /^1 plates pass: 0 artist, 0 before-1870, 0 us-before-1929, 0 old-publication, 0 printed-by-1849, 0 cc0, 1 died-by-1955; /m)

        // The latest years the ground takes: a painter who died in 1955 and a plate of a span that ends in 1928.
        const atTheEdge = await tried(plate => {
            plate.evidence.died = 1955
            plate.read.died[0] = { ...plate.read.died[0], died: 1955, words: 'Example, Cora, 1868-1955' }
            plate.pageSays.people = [['Cora Example', 1955]]
            plate.date = '1925–1928'
            plate.evidence.latest = 1928
            plate.read.date = [{ field: 'date', words: '1925-1928' }]
        })
        assert.equal(atTheEdge.code, 0, atTheEdge.stderr)

        const died = (plate, year) => {
            plate.evidence.died = year
            plate.read.died[0] = { ...plate.read.died[0], died: year, words: `Example, Cora, 1868-${year}` }
            plate.pageSays.people = [['Cora Example', year]]
        }
        const published = (plate, date, latest, words = date) => {
            plate.date = date
            plate.evidence.latest = latest
            plate.read.date = [{ field: 'date', words }]
        }
        const refused = [
            // The year of death.
            ['the year of death is missing', plate => delete plate.evidence.died, /"evidence\.last" and "evidence\.died": who of the artists died last, and the year/],
            ['the painter died in 1956', plate => died(plate, 1956), /"evidence\.died": Cora Example died in 1956, which is later than 1955/],
            ['the year of death is quoted by no words', plate => delete plate.read.died, /"read\.died": the words of a fetched page that state it/],
            ['the words quoted do not give the year of death', plate => { plate.read.died[0].words = 'Example, Cora' },
                /"read\.died": the words that give the year in "evidence\.died" for the person in "evidence\.last"/],
            ['the year of death is read on no page that is named', plate => delete plate.read.died[0].field,
                /"read\.died": where each year was read: the field of the plate's own page \("field"\), the address of another fetched page \("in"\), or the plate itself \("on": "plate"\)/],
            ['a second person under "read.died" died in 1960', plate => {
                plate.read.died.push({ who: 'Dora Sample', died: 1960, field: 'creator', words: 'Sample, Dora, 1880-1960' })
                plate.evidence.names = 'review'
            }, /"read\.died": Dora Sample died in 1960, which is later than 1955/],
            ['the one who put the plate on stone has a year that was read, and it is 1960', plate => {
                delete plate.evidence.others
                plate.read.died.push({ who: 'W. Sample', died: 1960, field: 'description', words: 'Lithographed by W. Sample (died 1960)' })
                plate.evidence.names = 'review'
            }, /"read\.died": W\. Sample died in 1960, which is later than 1955/],
            // The year of publication.
            ['the year of publication is missing', plate => { delete plate.date; delete plate.read.date }, /"date": the year the plate was published, which the ground died-by-1955 rests on/],
            ['published in 1929', plate => published(plate, '1929', 1929), /"evidence\.latest": published in 1929, not before 1929/],
            // A year that is not known: this ground rests on the year, so the record is refused by name, with its note too.
            ['the year is not known, with the note that says so', plate => { plate.date = 'year not known'; delete plate.read.date; plate.notes = [structuredClone(MADE_UP_NOTES['year-not-known'])] },
                /"ground": the ground died-by-1955 rests on the year of the plate, and the record says that the year is not known; such a plate stands on a ground that does not \(artist, cc0\) or on a licence alone/],
            ['"c. 1910"', plate => published(plate, 'c. 1910', 1910),
                /"date": 'c\. 1910' is not a year, or a span of years, of publication that was read: the ground died-by-1955 takes no "c\.", no year in brackets and no "before"/],
            ['a year in brackets', plate => published(plate, '[1910]', 1910), /"date": '\[1910\]' is not a year, or a span of years, of publication that was read/],
            ['"before 1920"', plate => published(plate, 'before 1920', 1920), /"date": 'before 1920' is not a year, or a span of years, of publication that was read/],
            ['a span that ends in 1930', plate => published(plate, '1925–1930', 1930, '1925-1930'), /"evidence\.latest": published in 1930, not before 1929/],
            ['the year of publication is quoted by no words', plate => delete plate.read.date, /"read\.date": the words of a fetched page that state it/],
            ['the words quoted do not give the year of publication', plate => { plate.read.date = [{ field: 'date', words: '1921' }] },
                /"read\.date": the words quoted do not give 1912, which the credit shows/],
            ['the year of publication is read on no page that is named', plate => delete plate.read.date[0].field, /"read\.date": where each year was read/],
            ['the latest year is not the record\'s', plate => { plate.evidence.latest = 1911 }, /"evidence\.latest": 1911 is not the latest year of '1912', which is 1912/],
            // Who painted it.
            ['nobody who drew the plate', plate => { plate.artist = 'artist not named' }, /"ground": a plate whose credit says "artist not named" cannot stand on the ground died-by-1955/],
            // Who else the plate prints.
            ['someone else the plate prints, with a year that is made up', plate => { plate.evidence.others[0].died = 1930 },
                /"evidence\.others": who else the plate prints, as \[\{"who": \.\.\., "what": \.\.\., "died": "year not read"\}\]; a year of death that was read goes under "read\.died"/],
            ['someone else whom the plate\'s lettering does not name', plate => { plate.evidence.others[0].who = 'J. Nobody' },
                /"read\.artist": the lettering of the plate, marked "on": "plate", does not name J\. Nobody, whom "evidence\.others" names/],
            ['someone else who is the one the credit names', plate => { plate.evidence.others[0].who = 'Cora Example' },
                /"evidence\.others": Cora Example has a year of death under "read\.died" or is named in the credit as one who drew the plate/],
        ]
        const runs = []
        for (let at = 0; at < refused.length; at += 8)
            runs.push(...await Promise.all(refused.slice(at, at + 8).map(([, change]) => tried(change))))
        refused.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
            assert.match(runs[at].stderr, /nothing written\.\n$/, what)
        })

        // The older grounds do not take what this one names: someone whose year was not read stands in the plate's
        // people there, with a year.
        const onTheArtist = await runImport({ [MADE_UP_ID]: { ...structuredClone(MADE_UP_RECORD), picture: pinned(flat),
            evidence: { ...MADE_UP_RECORD.evidence, others: [{ who: 'Ann Example', what: 'put the plate on stone', died: 'year not read' }] } } }, { pictures })
        assert.notEqual(onTheArtist.code, 0)
        assert.match(onTheArtist.stderr, /"evidence\.others": for the ground died-by-1955; beside artist everyone the plate prints is in "pageSays\.people"/)
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A plate can print another name for its bird than the card has: an older name, or the name of a race. The record
// then says it ("printedName"), and the credit carries it, which the site says in a sentence of its own, "The
// plate names this bird ...". The record quotes the name as the plate prints it, and the words of a fetched page
// that give the card's scientific name for the plate. (A name that was first given to another bird is another
// field, "nameOfAnother", and a credit says one of the two.)
test('a name the plate prints that is not the card\'s is in the credit, and the record quotes it and what ties it to the card\'s name', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${MADE_UP_ID}.webp`]: flat })
    const named = { ...structuredClone(MADE_UP_1955_RECORD), picture: pinned(flat), printedName: 'Ardea minor' }
    named.read.name = [
        { on: 'plate', words: 'ARDEA MINOR.' },
        { in: 'https://species.wikimedia.org/wiki/Botaurus_lentiginosus', words: 'Botaurus lentiginosus … Synonyms … Ardea minor' },
    ]
    const tried = change => { const plate = structuredClone(named); change(plate); return runImport({ [MADE_UP_ID]: plate }, { pictures }) }
    try {
        const run = await runImport({ [MADE_UP_ID]: named }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [MADE_UP_ID]: { ...MADE_UP_1955_CREDIT, printedName: 'Ardea minor' } })
        assert.deepEqual(creditOf(named), { ...MADE_UP_1955_CREDIT, printedName: 'Ardea minor' })
        const listed = await runImport({ [MADE_UP_ID]: named }, { pictures })
        assert.match(listed.stdout, /; the plate names the bird Ardea minor$/m)
        const refused = [
            ['the name is the card\'s own', plate => { plate.printedName = 'Botaurus lentiginosus' },
                /"printedName": the name the plate prints is the card's own scientific name, and the credit says nothing of it: leave the field out/],
            ['an empty name', plate => { plate.printedName = ' ' }, /"printedName": the name the plate prints for its bird, where it is an older name or a race's; left out otherwise/],
            ['the plate\'s words do not hold the name', plate => { plate.read.name[0].words = 'AMERICAN BITTERN.' },
                /"read\.name": the words the plate prints that hold the name in "printedName", marked "on": "plate"/],
            ['no words of a fetched page tie the plate to the card\'s name', plate => { plate.read.name.pop() },
                /"read\.name": the words of a fetched page that give the card's scientific name for this plate, with the field of the file's own page \("field"\) or the address of the other page \("in"\)/],
            ['the words that tie it name no page', plate => delete plate.read.name[1].in, /"read\.name": the words of a fetched page that give the card's scientific name for this plate/],
            ['beside a name that was first another bird\'s', plate => { plate.nameOfAnother = 'Ardea minor' },
                /"printedName": the credit says one thing of the plate's name: "nameOfAnother" where the name was first another bird's, "printedName" otherwise/],
        ]
        const runs = await Promise.all(refused.map(([, change]) => tried(change)))
        refused.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
        })
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// A page that speaks as the holder of the file (answered on 10 December 2026). The licence stands in the words "I,
// the copyright holder of this work", the page names that holder only as the account that put the file there, and
// the plate itself is in the public domain on a ground the record shows, by years or words that were read. The
// record then holds the ground and the licence together: the ground carries the plate, and the credit names the
// library the page gives as the scan's source, where it gives one, the account as the page prints it, and the
// licence the page states, with its version and the address of its text. Everything else that is asked of a
// licensed picture holds. Without a ground such a page is refused as it always was: that is the test above.
test('a plate whose page speaks as the holder of the file passes with its ground and its licence together, and the credit names the library, the account and the licence', needsPython, async () => {
    const flat = flatPicture()
    const pictures = picturesOf({ [`${LICENSED_ID}.webp`]: flat })
    const speaks = { ...structuredClone(SPEAKS_AS_HOLDER_RECORD), picture: pinned(flat) }
    const tried = change => { const plate = structuredClone(speaks); change(plate); return runImport({ [LICENSED_ID]: plate }, { pictures }) }
    try {
        const run = await runImport({ [LICENSED_ID]: speaks }, { pictures, mode: [] })
        assert.equal(run.code, 0, run.stderr)
        assert.deepEqual(run.written.credits, { [LICENSED_ID]: SPEAKS_AS_HOLDER_CREDIT })
        assert.deepEqual(creditOf(speaks), SPEAKS_AS_HOLDER_CREDIT)
        // The three names and the licence's address, in the credit the site is given.
        const credit = run.written.credits[LICENSED_ID]
        assert.equal(credit.scan, 'Example National Library')
        assert.equal(credit.licence.author, 'Platekeeper')
        assert.deepEqual([credit.licence.name, credit.licence.version, credit.licence.url], ['CC BY-SA', '3.0', LICENCES['CC BY-SA 3.0'].url])
        assert.deepEqual(credit.licence.offered, { name: 'CC BY-SA', version: '4.0', url: LICENCES['CC BY-SA 4.0'].url })
        assert.equal(credit.ground, 'artist')
        // Its two picture files are files of the generated list, under the licence this site's picture is offered under.
        assert.match(run.written.shareAlike, new RegExp(`^${LICENSED_ID}\\.webp\\t`, 'm'))
        const listed = await runImport({ [LICENSED_ID]: speaks }, { pictures })
        assert.match(listed.stdout, /artist: Ann Example died in 1890 \(names: one\) \| CC BY-SA 3\.0, credit to Platekeeper, adapted, offered under CC BY-SA 4\.0$/m)

        const passes = [
            // A page that gives no library and says that the file is the uploader's own work: the credit names the
            // account and the licence, and no library.
            ['the page gives no library and says "Own work"', plate => {
                delete plate.scan.by
                delete plate.read.scanBy
                plate.read.ownWork = [{ field: 'Source', words: 'Own work' }]
            }],
            // The ground rests on years that were read, so the page need not state the public domain itself.
            ['the page states the licence and no public domain', plate => { plate.pageSays.licence = 'CC-BY-SA-3.0' }],
            ['on the ground of a painter who died by 1955 and a plate of before 1929', plate => {
                plate.ground = 'died-by-1955'
                plate.evidence = { last: 'Ann Example', died: 1941, names: 'one', latest: 1912, read: 'the page\'s artist and date fields' }
                plate.read.artist = [{ field: 'Artist', words: 'Ann Example (1868–1941)' }]
                plate.read.died = [{ who: 'Ann Example', died: 1941, field: 'Artist', words: 'Ann Example (1868–1941)' }]
                plate.date = '1912'
                plate.pageSays.date = '1912'
                plate.read.date = [{ field: 'Date', words: '1912' }]
            }],
        ]
        const taken = await Promise.all(passes.map(([, change]) => tried(change)))
        passes.forEach(([what], at) => assert.equal(taken[at].code, 0, `${what}: ${taken[at].stderr}`))

        const withoutGround = plate => { delete plate.ground; delete plate.evidence; delete plate.read.died }
        const refused = [
            // Without a ground it is refused as before, for both things that speak against the account's own licence.
            ['without a ground', withoutGround,
                /"pageSays\.licence": the page states beside the licence that the picture is in the public domain\. That speaks against the file being the account's own to license[^]*"scan\.by": the page names somebody else the file comes from\. That speaks against the file being the account's own to license/],
            ['without a ground: the source field does not say that it is the uploader\'s own work either', withoutGround,
                /"read\.ownWork": the words of the page's source field that say that the file is the uploader's own work/],
            // With one, what the credit has to name.
            ['without the library, on a page that does not say that the file is the uploader\'s own work', plate => { delete plate.scan.by; delete plate.read.scanBy },
                /"scan\.by": the library the page gives as the scan's source, quoted under "read\.scanBy" \(or "read\.ownWork": the words of the page's source field that say that the file is the uploader's own work, where the page gives no library\)/],
            ['a library that no words of the page name', plate => { plate.read.scanBy = [{ field: 'Source', words: 'This file comes from a library' }] },
                /"read\.scanBy": the words quoted do not hold "scan\.by", which the credit shows/],
            ['without the account\'s name', plate => delete plate.licence.author, /"licence\.author": whom the licence asks to be named, in the words of the scan's page/],
            ['an account that the page\'s words do not name', plate => { plate.licence.author = 'Somebody' },
                /"read\.licenceAuthor": the words of the page that name Somebody, whom the record says the licence asks to be named/],
            ['without the word that the holder is an account', plate => delete plate.licence.holder,
                /"read\.licenceAuthor": the words of the page's author field that name Platekeeper[^]*A file whose licence stands in the words "I, the copyright holder of this work" is credited to whom that field names/],
            ['the licence does not stand in the holder\'s own words', plate => { plate.read.licence = [{ field: 'Licensing', words: sentenceOf('CC BY-SA', '3.0') }] },
                /"read\.licence": the page's words "I, the copyright holder of this work", in which the licence stands where the page names the holder only as the account/],
            // The licence: a listed version, and no port.
            ['a version that is not listed', plate => {
                plate.licence.version = '1.0'
                plate.licence.url = 'https://creativecommons.org/licenses/by-sa/1.0/'
                plate.pageSays.licence = 'CC-BY-SA-1.0 | PD-old-100'
                plate.read.licence[0].words = plate.read.licence[0].words.replace('3.0 Unported', '1.0')
            }, /"licence": CC BY-SA 1\.0 is not a licence the site owner has allowed, which are /],
            ['a port', plate => {
                plate.pageSays.licence = 'CC-BY-SA-3.0-DE | PD-old-100'
                plate.read.licence[0].words = plate.read.licence[0].words.replace('3.0 Unported', '3.0 Germany')
            }, /"pageSays\.licence": the page states CC BY-SA 3\.0 DE, and the record says CC BY-SA 3\.0\.[^]*A ported licence is the licence as the law of one country has it/],
            ['another address than that of the licence\'s text', plate => { plate.licence.url = 'https://creativecommons.org/licenses/by-sa/4.0/' },
                /"licence\.url": the text of CC BY-SA 3\.0 is at https:\/\/creativecommons\.org\/licenses\/by-sa\/3\.0\//],
            ['offered under the source\'s own version', plate => { plate.licence.offered = 'CC BY-SA 3.0' },
                /"licence\.offered": "CC BY-SA 4\.0", the licence this site's picture is offered under/],
            ['no line on freer pictures', plate => delete plate.licence.freer, /"licence\.freer": one line on which freer pictures of the bird were looked at/],
            ['an NC licence on the page', plate => { plate.pageSays.licence = 'CC-BY-NC-SA-3.0 | PD-old-100' }, /"pageSays\.licence": the page states CC BY-NC-SA 3\.0\. A licence that keeps commercial use back/],
            ['CC0 beside the licence', plate => { plate.pageSays.licence += ' | CC0' }, /"pageSays\.licence": the page states CC0 beside CC BY-SA 3\.0/],
            // The ground is held as on any plate: here the painter's year.
            ['a painter who died in 1926 on the artist ground', plate => {
                plate.evidence.died = 1926
                plate.read.died[0] = { ...plate.read.died[0], died: 1926, words: 'Ann Example (1815–1926)' }
            }, /"evidence\.died": Ann Example died in 1926, less than 100 years ago/],
            // A ground that rests on the source's own word still asks for that word.
            ['on a ground that rests on the source\'s word, with no such word on the page', plate => {
                plate.ground = 'old-publication'
                plate.evidence = { latest: 1862, read: 'the page\'s date field' }
                delete plate.read.died
                plate.pageSays.licence = 'CC-BY-SA-3.0'
            }, /"pageSays\.licence": the source's own statement that the plate is in the public domain/],
            // A person's own picture is no old plate: it rests on its licence alone.
            ['said to be a person\'s own picture', plate => { plate.licence.of = 'picture' },
                /"ground": a person's own picture \("licence\.of": "picture"\) rests on its licence alone, and this record names a ground on which it would be in the public domain/],
        ]
        const ownWorkToo = change => plate => { change(plate); plate.read.ownWork = [{ field: 'Source', words: 'Scanned from a book' }] }
        refused[1][1] = ownWorkToo(withoutGround)
        const runs = []
        for (let at = 0; at < refused.length; at += 8)
            runs.push(...await Promise.all(refused.slice(at, at + 8).map(([, change]) => tried(change))))
        refused.forEach(([what, , message], at) => {
            assert.notEqual(runs[at].code, 0, `${what}: the import took it`)
            assert.match(runs[at].stderr, message, what)
            assert.match(runs[at].stderr, /nothing written\.\n$/, what)
        })
    } finally {
        rmSync(pictures, { recursive: true, force: true })
    }
})

// What check-fetched.py makes of what a book's record says about rights, shown on a folder the test makes: the
// record of a made-up book (e2e/made-up-plate.mjs) and the picture of its leaf, with a fetch table of those two
// rows. The plate's record says that the source states no rights. That passes while the fetched record says
// nothing about rights. With "Copyright 1918 by Ben Example" as one line of its description it is refused, by the
// words and not by the name of a field: the first form of the check read only the names, and passed the six
// plates of Cassin's Illustrations, whose record holds "Copyright 1855 by John Cassin" in its description. It
// passes again once the plate's record quotes the notice, and is refused if the record of the book says more.
test('a record that says the source states no rights is refused when the fetched record of the book holds a copyright notice', needsPython, () => {
    const folder = mkdtempSync(join(tmpdir(), 'plates-fetched-'))
    try {
        const book = (more = {}) => Buffer.from(JSON.stringify({ metadata: {
            title: 'A made-up book of marsh birds', creator: 'Example, Ben, 1874-1927', date: '1918',
            contributor: 'Example Town Library', publisher: 'Washington, D.C. : Example Society', ...more,
        } }))
        const leaf = Buffer.from('the picture of a leaf, for this test')
        mkdirSync(join(folder, 'files'))
        writeFileSync(join(folder, 'files/leaf'), leaf)
        const check = (bookFile, change = () => {}) => {
            writeFileSync(join(folder, 'files/book'), bookFile)
            const plate = structuredClone(MADE_UP_FACTS_RECORD)
            plate.fetched.page.sha256 = sha256(bookFile)
            plate.fetched.rendition.sha256 = sha256(leaf)
            change(plate)
            const row = (id, what, file, data) => [id, what, plate.fetched[file].address, '2026-12-05T00:00:00Z', data.length, sha256(data)].join('\t')
            writeFileSync(join(folder, 'fetched.tsv'), ['card_id\twhat\taddress\tlog_time_utc\tbytes\tsha256',
                row(MADE_UP_ID, 'rendition', 'rendition', leaf), row('-', 'book', 'page', bookFile), ''].join('\n'))
            writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [MADE_UP_ID]: plate } }))
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {} }))
            return spawnSync(python, ['scripts/plates/check-fetched.py', join(folder, 'files'), '--records', join(folder, 'records.json'),
                '--decisions', join(folder, 'decisions.json'), '--table', join(folder, 'fetched.tsv')], { cwd: root, encoding: 'utf8' })
        }
        const notice = { field: 'description', words: 'Copyright 1918 by Ben Example', year: 1918 }
        const quoting = plate => {
            plate.pageSays.rights = 'notice'
            plate.pageSays.copyrightNotice = notice
        }
        assert.equal(MADE_UP_FACTS_RECORD.pageSays.rights, 'none')

        // The record of the book says nothing about rights, and the plate's record says so: it passes.
        const silent = check(book({ description: ['Includes index'] }))
        assert.equal(silent.status, 0, silent.stderr)
        assert.match(silent.stdout, /^2 files are there with the size and SHA-256 of their rows; \d+ quoted passages are on the pages and in the records they name\./)

        // The record of the book holds a copyright notice in its description, and the plate's record says "none".
        const unquoted = check(book({ description: ['Includes index', notice.words] }))
        assert.notEqual(unquoted.status, 0, 'a copyright notice in the record of the book went unnoticed')
        assert.match(unquoted.stderr, new RegExp(`^${MADE_UP_ID} pageSays: the record of the book speaks of rights in words the plate's record does not quote, `
            + `under 'description': 'Copyright 1918 by Ben Example' \\(https://archive\\.org/metadata/madeupbookofmarshbirds\\)\\n1 problem\\(s\\)\\.\\n$`))
        // In any field, and as a field's only value.
        for (const more of [{ notes: notice.words }, { description: '© 1918 Ben Example' }, { description: ['All rights reserved'] }, { rights: 'See the title page' },
            { licenseurl: 'https://creativecommons.org/publicdomain/mark/1.0/' }, { 'possible-copyright-status': 'NOT_IN_COPYRIGHT' }])
            assert.match(check(book(more)).stderr, /the record of the book speaks of rights in words the plate's record does not quote/, JSON.stringify(more))

        // Quoted, it passes; quoted from a field that does not hold it, or with the record saying more, it does not.
        const quoted = check(book({ description: ['Includes index', notice.words] }), quoting)
        assert.equal(quoted.status, 0, quoted.stderr)
        const elsewhere = check(book({ description: ['Includes index'], notes: notice.words }), quoting)
        assert.match(elsewhere.stderr, new RegExp(`^${MADE_UP_ID} pageSays\\.copyrightNotice: the record has no 'description' that is 'Copyright 1918 by Ben Example'`))
        const more = check(book({ description: ['Includes index', notice.words], rights: 'All rights reserved' }), quoting)
        assert.match(more.stderr, /speaks of rights in words the plate's record does not quote, under 'rights': 'All rights reserved'/)
        // And a notice that the plate's record quotes has to be in the fetched record.
        const invented = check(book({ description: ['Includes index'] }), quoting)
        assert.match(invented.stderr, /pageSays\.copyrightNotice: the record has no 'description' that is 'Copyright 1918 by Ben Example'/)
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// The pack's real plates with a fact beside their ground, held to the kind of record that may have one. The six
// plates of Cassin's Illustrations are of one kind: the record of the book has no field about rights, and one line of
// its description is "Copyright 1855 by John Cassin". The credit says that, with the year, and not that the source
// states no rights, which is what it said until a reader of the fetched record found the line. The plate of the
// Magasin de Zoologie is of the other: the record of its volume says nothing about rights at all, and the credit says so.
test('a credit says what the record of the book holds about rights exactly where that record gives no statement of them', () => {
    const unstated = Object.keys(plates).filter(id => plates[id].pageSays.rights !== undefined)
    assert.ok(unstated.length > 0, 'no plate of the pack rests on a record that gives no statement of rights')
    for (const id of unstated) {
        const says = plates[id].pageSays
        assert.equal(plates[id].source.name, ARCHIVE, id)
        assert.ok(['us-before-1929', 'printed-by-1849', 'artist'].includes(plates[id].ground), `${id}: ${plates[id].ground} rests on the source's word`)
        assert.equal(manifest[id].rights, says.rights, id)
        if (says.rights !== 'notice') continue
        // A notice is quoted from a field of the record, gives its year, and stands beside publication in the
        // United States before 1929 and nowhere else: a copyright of such a year has run out there.
        assert.ok(says.copyrightNotice.field?.trim() && /copyright|©/i.test(says.copyrightNotice.words), `${id}: the notice`)
        assert.ok(says.copyrightNotice.words.includes(String(says.copyrightNotice.year)), `${id}: the year of the notice`)
        assert.equal(plates[id].ground, 'us-before-1929', id)
        assert.ok(says.copyrightNotice.year < 1929 && says.copyrightNotice.year <= plates[id].evidence.latest, `${id}: a notice of ${says.copyrightNotice.year}`)
        assert.equal(manifest[id].noticeYear, says.copyrightNotice.year, id)
    }
    assert.deepEqual(Object.keys(manifest).filter(id => manifest[id].rights !== undefined), unstated)
    assert.ok(unstated.some(id => plates[id].pageSays.rights === 'notice'), 'no plate of the pack quotes a copyright notice')
    assert.deepEqual(Object.keys(everything).filter(id => everything[id].pageSays.copyrightNotice !== undefined && everything[id].pageSays.rights !== 'notice'), [])
})

// "No Known Copyright Issues" in the record of a book is what a library says of its scan: that it knows of no issue.
// By the site owner's ruling it neither opens nor shuts a plate. So it stands in a record as what the source says, with
// its field, and the plate stands on a ground that asks the source for no word: years that were read.
test('where the record of a book says only that no copyright issue is known, the plate stands on years that were read', needsPython, async () => {
    const said = Object.keys(everything).filter(id => everything[id].pageSays.licence === KNOWS_OF_NO_ISSUE)
    assert.ok(said.some(id => id in plates), 'no plate of the pack has such a record')
    for (const id of said) {
        const plate = everything[id]
        assert.ok(fromABook(plate), `${id}: the words are a book's record's`)
        assert.ok(plate.pageSays.licenceField?.trim(), `${id}: the field the words stand in`)
        assert.equal(plate.pageSays.rights, undefined, `${id}: the record says something, so it is not said to state no rights`)
        assert.ok(['artist', 'us-before-1929', 'printed-by-1849'].includes(plate.ground), `${id}: ${plate.ground} rests on the source's word`)
        assert.equal(plate.licence, undefined, `${id}: the words are no licence`)
        // The year the ground rests on is quoted, from the volume or from the plate.
        if (plate.ground !== 'artist')
            assert.ok(plate.read.date?.some(entry => entry.words.includes(String(plate.evidence.latest))), `${id}: the year ${plate.evidence.latest} is quoted`)
        // And the credit says nothing of rights: the source said something, and it is not a ground.
        if (id in plates) assert.equal(manifest[id].rights, undefined, id)
    }
    // As committed the import takes such a record, and says in its list what the record of the book says.
    const run = await runImport({ [NO_ISSUE]: everything[NO_ISSUE] })
    assert.equal(run.code, 0, run.stderr)
    assert.match(run.stdout, /the record of the book says "No Known Copyright Issues", on which no ground rests/)
})

// A plate's book can give the bird a scientific name that was first given to another bird (Audubon's octavo edition
// calls the Double-Crested Cormorant Phalacrocorax dilophus, which the British Museum's Catalogue marks "nec Vieill.
// 1817": not Vieillot's bird of that name). A reader who looks the name up finds the other bird, so the credit says
// it, in a sentence after the plate's ground. The record names the name and quotes it twice.
test('a name that was first given to another bird is in the credit, and the record quotes where it is given and whose it was', needsPython, async () => {
    const named = Object.keys(everything).filter(id => everything[id].nameOfAnother !== undefined)
    assert.ok(named.some(id => id in plates), 'no plate of the pack has such a name')
    for (const id of named) {
        const plate = everything[id]
        assert.match(plate.nameOfAnother, /^[A-Z][a-z]+ [a-z]+$/, `${id}: a scientific name of two words`)
        assert.notEqual(plate.nameOfAnother, plate.scientific, `${id}: the card's own scientific name is the bird's`)
        const given = plate.read.name.filter(givesTheName(plate))
        assert.ok(given.some(ownBook(plate)), `${id}: where the plate or its book gives the name`)
        const whose = given.filter(entry => !ownBook(plate)(entry))
        assert.ok(whose.some(entry => entry.note?.includes('another bird')), `${id}: the other text, with a note that says the name was another bird's`)
        // The other text is a row of the fetch table.
        for (const entry of whose) assert.ok(table.some(row => row.address === entry.in), `${id}: ${entry.in} is no row of the fetch table`)
        if (id in plates) assert.equal(manifest[id].nameOfAnother, plate.nameOfAnother, id)
    }
    assert.deepEqual(Object.keys(manifest).filter(id => manifest[id].nameOfAnother !== undefined), named.filter(id => id in plates))
    // As committed the import takes it, and without the field the credit has no such sentence.
    const run = await runImport({ [OTHERS_NAME]: everything[OTHERS_NAME] })
    assert.equal(run.code, 0, run.stderr)
    assert.match(run.stdout, new RegExp(`the name ${everything[OTHERS_NAME].nameOfAnother} was first given to another bird`))
    const without = await runImport(changed(OTHERS_NAME, plate => delete plate.nameOfAnother))
    assert.equal(without.code, 0, without.stderr)
    assert.doesNotMatch(without.stdout, /first given to another bird/)
})

test('a script that the folder\'s README starts by its path can be started that way', { skip: process.platform === 'win32' && 'a file has no executable bit there' }, () => {
    // The README's commands start some scripts by their path alone (scripts/plates/cut-plate.py <scan> ...). That
    // takes a "#!" line and the executable bit, which git keeps with the file. A tool that writes a file anew can
    // drop the bit without a word, and no other test sees it, because each starts the scripts through python.
    const started = new Set()
    for (const block of readFileSync(join(root, 'scripts/plates/README.md'), 'utf8').matchAll(/```bash\n(.*?)```/gs))
        for (const line of block[1].split('\n')) {
            const script = line.match(/^(scripts\/plates\/[\w/.-]+\.py)(?:\s|$)/)
            if (script) started.add(script[1])
        }
    for (const script of ['scripts/plates/cut-plate.py', 'scripts/plates/import-plates.py', 'scripts/plates/check-fetched.py'])
        assert.ok(started.has(script), `the README no longer starts ${script} by its path: this test reads the wrong lines`)
    for (const script of started) {
        assert.ok(readFileSync(join(root, script), 'utf8').startsWith('#!'), `${script}: no "#!" line`)
        assert.ok(statSync(join(root, script)).mode & 0o100, `${script}: the README starts it by its path and it has no executable bit (git update-index --chmod=+x ${script})`)
    }
})

// The picture of a plate from a book is cut by scripts/plates/cut-plate.py, which is the cutter the
// first plates were cut with. It reads a scan and writes a picture: it can ask no server, and it
// has no model in it.
test('the cutter asks no server for anything and holds nothing that makes or changes a picture but the cut', () => {
    const source = readFileSync(join(root, 'scripts/plates/cut-plate.py'), 'utf8')
    const modules = [...source.matchAll(/^\s*(?:import|from)\s+([\w.]+)/gm)].map(match => match[1]).sort()
    assert.deepEqual([...new Set(modules)], ['PIL', 'argparse', 'concurrent.futures', 'hashlib', 'io', 'json', 'numpy', 'pathlib', 'scipy', 'sys'])
    assert.doesNotMatch(source, /__import__|importlib|urlopen|requests|curl|wget|subprocess|torch|onnx|tensorflow|diffusion|model\(|\.predict|\.generate/i)
    // What a record may set is what the import allows, and the cutter reads nothing else of a record's "cut".
    for (const name of ['turn', 'box', 'threshold', 'minArea', 'holeArea', 'wash', 'washTolerance', 'white', 'leaveOut'])
        assert.ok(source.includes(`"${name}"`), name)
    // It never mirrors a picture: the one thing it turns a scan with is a quarter turn, or two.
    assert.doesNotMatch(source, /FLIP_|ImageOps|TRANSPOSE|TRANSVERSE/)
    assert.deepEqual([...source.matchAll(/\.transpose\(([^)]*)\)/g)].map(match => match[1]), ['TURNS[settings["turn"]]'])
    assert.match(source, /^TURNS = \{90: Image\.ROTATE_270, 180: Image\.ROTATE_180, 270: Image\.ROTATE_90\}$/m)
    const settings = Object.values(everything).filter(plate => plate.cut)
    assert.ok(settings.length > 0)
    // The plate survey cut the first plates with the cutter's own numbers, from the scan as it is. A plate that was
    // cut later can have settings, whichever source it is from: a leaf of a book, or a file found by the bird's name.
    // Where a plate of the first import was edited afterwards and the edit cuts the scan again (the box inside the
    // Asian Koel's frame), that box is in the edit's operations ("edit.ops"), and "picture" is still the survey's cut.
    for (const id of FIRST_IMPORT) assert.equal(everything[id].cut, undefined, `${id} ${everything[id].bird}: a plate of the first import has no settings`)
    for (const source of [ARCHIVE, COMMONS])
        assert.ok(settings.some(plate => plate.source.name === source), `no plate from ${source} has settings`)
})

// With the folder that holds the fetched files at hand, and the cutter's three packages, every
// picture of the record is cut again and compared: those of the first import, those from the books and
// those found by the bird's name. For a plate that was edited after the cut, this is the cut the edit
// began with; test/plate-style.test.mjs makes the edited pictures again.
const canCut = hasPython && spawnSync(python, ['-c', 'import numpy, PIL, scipy']).status === 0
test('every picture is what the cutter makes of the fetched file with the record\'s settings', {
    skip: (!process.env.PLATES_FETCHED && 'set PLATES_FETCHED to the folder that holds the fetched files')
        || (!canCut && `needs numpy, pillow and scipy for ${python} (scripts/plates/requirements.txt)`),
    timeout: 1200000,
}, () => {
    const run = spawnSync(python, ['scripts/plates/cut-plate.py', '--check', process.env.PLATES_FETCHED, '--jobs', process.env.PLATES_JOBS || '4'],
        { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.match(run.stdout, new RegExp(`^${Object.keys(everything).length} pictures are what this script cuts`))
    // The plates whose painted scene was left out, measured: nothing of what is kept whole is another pixel than the
    // scan's. The script says how many pixels that is and how large a share of what the cards draw, and the documents
    // that give those numbers give the script's.
    const withoutScene = Object.values(everything).filter(plate => plate.scene).length
    const measured = run.stdout.match(new RegExp(`^${withoutScene} of them are plates whose painted scene was left out: (\\d+) of the (\\d+) pixels their cards draw are kept whole `
        + `\\((\\d+\\.\\d)%; from (\\d+\\.\\d)% to (\\d+\\.\\d)% a plate\\), and each of those is the scan's own pixel`, 'm'))
    assert.ok(measured, run.stdout)
    const [whole, drawn, share, least, most] = measured.slice(1)
    const grouped = number => Number(number).toLocaleString('en-US')
    for (const path of ['scripts/plates/README.md', 'CLAUDE.md']) {
        const text = read(path).replace(/\s+/g, ' ')
        assert.ok(text.includes(`${grouped(whole)} of the ${grouped(drawn)} pixels`), `${path} does not give the measured ${grouped(whole)} of the ${grouped(drawn)} pixels`)
        assert.ok(text.includes(`(${share}%`) && text.includes(`${least}%`) && text.includes(`${most}%`), `${path} does not give the measured shares ${share}%, ${least}% and ${most}%`)
    }
})

// The step that leaves a painted wash out is arithmetic on the colours of the scan, and it is shown here on a
// picture this test draws with numbers: paper, an oval wash of sky that fades into the paper, a strip of ground,
// a dark bird with a paper-white belly that its body closes in, two legs, and a small dark mark beside the bird,
// as a figure number of a caption stands among the grass of a plate. Cut with no settings, the sky is
// kept as part of the picture, which is what a painted scene does to the cutter. With a place in the sky named
// as a wash the sky is left out and the bird and the ground are kept, and the mark with them, because it stands
// close to the bird; with a place in the belly named as white the belly is kept too; with a rectangle round the
// mark named to be left out, the mark is gone and nothing else is. In each cut no pixel of the scan has another colour than it had, every pixel of the
// card that is kept whole is the scan's own after the one resize, and the same scan with the same settings gives
// the same bytes twice. It needs the cutter's three packages, which the workflow does not install.
const WASH_ON_A_DRAWN_PICTURE = `
import importlib.util, json, os, sys, tempfile
import numpy as np
from PIL import Image
spec = importlib.util.spec_from_file_location('cut_plate', os.path.join('scripts', 'plates', 'cut-plate.py'))
cutter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cutter)
W, H = 600, 800
paper, sky = np.array([236, 226, 204], np.float32), np.array([150, 178, 205], np.float32)
yy, xx = np.mgrid[0:H, 0:W]
oval = lambda cx, cy, rx, ry: ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
page = np.tile(paper, (H, W, 1))
# a wash of sky behind the bird: strongest in the middle, fading into the paper at its rim
page += (sky - paper) * (np.clip(1.25 - np.sqrt(oval(300, 330, 240, 260)), 0, 1) * 0.9)[..., None]
page[(yy > 560) & (yy < 620) & (xx > 150) & (xx < 450)] = (70, 90, 50)     # a strip of ground
page[oval(300, 430, 110, 140) < 1] = (60, 45, 40)                          # the bird's body
page[oval(300, 460, 60, 70) < 1] = (244, 240, 232)                         # its white belly, closed in by the body
page[(np.abs(xx - 280) < 6) & (yy >= 560) & (yy < 575)] = (60, 45, 40)      # two legs down to the ground
page[(np.abs(xx - 320) < 6) & (yy >= 560) & (yy < 575)] = (60, 45, 40)
page[(xx >= 167) & (xx < 187) & (yy >= 420) & (yy < 446)] = (50, 40, 40)      # a mark of the print, 4 pixels from the body
folder = tempfile.mkdtemp()
scan = os.path.join(folder, 'scan.png')
Image.fromarray(page.round().astype(np.uint8)).save(scan)
SKY, BODY, BELLY, GROUND, PAPER, MARK = (300, 150), (300, 330), (300, 470), (200, 590), (40, 760), (175, 433)
def alpha_at(ex):
    x0, y0 = ex['page'][0], ex['page'][1]
    a = np.asarray(ex['rgba'])[..., 3]
    return {name: int(a[y - y0, x - x0])
            for name, (x, y) in (('sky', SKY), ('body', BODY), ('belly', BELLY), ('ground', GROUND), ('paper', PAPER), ('mark', MARK))}
def unchanged(ex):
    x0, y0, x1, y1 = ex['page']
    return bool(np.array_equal(np.asarray(ex['rgba'])[..., :3], np.asarray(Image.open(scan).convert('RGB'))[y0:y1, x0:x1]))
out = {}
for name, settings in (('plain', {}), ('wash', {'wash': [list(SKY)]}), ('washAndWhite', {'wash': [list(SKY)], 'white': [list(BELLY)]}),
                       ('markLeftOut', {'wash': [list(SKY)], 'white': [list(BELLY)], 'leaveOut': [[161, 414, 189, 452]]})):
    ex, card = cutter.cut_out(scan, settings)
    inside, differ, drawn = cutter.kept_as_scanned(ex, card)
    out[name] = {'alpha': alpha_at(ex), 'unchanged': unchanged(ex), 'keptWhole': inside, 'notTheScans': differ, 'drawn': drawn,
                 'sameBytesTwice': cutter.cut(scan, settings) == cutter.cut(scan, settings),
                 'drawnOnTheCard': int((np.asarray(card)[..., 3] > 0).sum()), 'keptLeft': ex['box'][0] + ex['page'][0]}
print(json.dumps(out))
`
test('the cutter leaves a painted wash and a named rectangle out, keeps a pale part that is named, and changes no pixel, on a picture the test draws', {
    skip: !canCut && `needs numpy, pillow and scipy for ${python} (scripts/plates/requirements.txt)`,
}, () => {
    const run = spawnSync(python, ['-c', WASH_ON_A_DRAWN_PICTURE], { cwd: root, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    const cuts = JSON.parse(run.stdout)
    assert.deepEqual(cuts.plain.alpha, { sky: 255, body: 255, belly: 0, ground: 255, paper: 0, mark: 255 }, 'cut with no settings')
    assert.deepEqual(cuts.wash.alpha, { sky: 0, body: 255, belly: 0, ground: 255, paper: 0, mark: 255 }, 'with the sky named as a wash')
    assert.deepEqual(cuts.washAndWhite.alpha, { sky: 0, body: 255, belly: 255, ground: 255, paper: 0, mark: 255 }, 'with the belly named as white too')
    assert.deepEqual(cuts.markLeftOut.alpha, { sky: 0, body: 255, belly: 255, ground: 255, paper: 0, mark: 0 }, 'with the mark left out as well')
    for (const [name, cut] of Object.entries(cuts)) {
        assert.ok(cut.unchanged, `${name}: a pixel of the scan has another colour in what was kept`)
        assert.ok(cut.keptWhole > 10000, `${name}: ${cut.keptWhole} pixels kept whole`)
        assert.equal(cut.notTheScans, 0, `${name}: pixels of the card that are kept whole and are not the scan's own`)
        // The measure is of the pixels that are kept whole, which is not all the card draws: it says how many that is.
        assert.equal(cut.drawn, cut.drawnOnTheCard, `${name}: the measure counts other pixels than the card draws`)
        assert.ok(cut.keptWhole < cut.drawn, `${name}: every pixel the card draws counts as kept whole`)
        assert.ok(cut.sameBytesTwice, `${name}: the same scan and settings gave other bytes the second time`)
    }
    // Less is drawn on the card once the sky is left out, and more again with the belly.
    assert.ok(cuts.wash.drawnOnTheCard < cuts.washAndWhite.drawnOnTheCard && cuts.washAndWhite.drawnOnTheCard < cuts.plain.drawnOnTheCard)
    // And less by the mark, with the bird at the size it had: the ground under it is wider than the mark stood out.
    assert.ok(cuts.markLeftOut.drawnOnTheCard < cuts.washAndWhite.drawnOnTheCard, 'as much is drawn with the mark left out as with it')
    assert.equal(cuts.markLeftOut.keptLeft, cuts.washAndWhite.keptLeft)
})

// The interface strings. A missing row in a workbook breaks nothing on screen -- the English shows --
// but no translator is ever offered the string, so the rows are held to the app here.
const listed = json('scripts/plates/strings.json')
const strings = Object.keys(listed.strings)
const languages = readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json'))
const other = Object.fromEntries(languages.map(language => [language, json(`src/assets/data/i18n/${language}`).other]))
const platesDir = join(root, 'src/app/plates')
const read = path => readFileSync(join(root, path), 'utf8')
// The page that has the whole account of the plates, which the front README links to: the sentences with the
// pack's numbers and the days of the fetch stand there.
const PLATES_PAGE = 'docs/plates.md'
// Where the pack's strings are shown: its own components, the plate on a card's page, and the
// "Bird display" select with the dialog that opens when a pack is chosen there.
// The first three are the plates' own; the dialog is every pack's.
const platesOwn = [
    ...readdirSync(platesDir).filter(name => !name.endsWith('.spec.ts')).map(name => read(`src/app/plates/${name}`)),
    read('src/app/page-plate/page-plate.component.html'),
    read('src/app/page-plate/page-plate.component.ts'),
]
const platesSources = [
    ...platesOwn,
    read('src/app/search/asset-pack-dialog/asset-pack-dialog.component.html'),
    read('src/app/search/asset-pack-dialog/asset-pack-dialog.component.ts'),
]
const appSource = [
    ...platesSources,
    read('src/app/search/search.component.html'),
    read('src/app/search/search.component.ts'),
].join('\n')
    .replace(/'\s*\+\s*'/g, '')   // a long string split over two lines in TypeScript
    .replace(/\\'/g, "'")          // an apostrophe in a string, which TypeScript writes with a backslash before it

test('every plates string is used by the app, and every string the plates\' own files say is listed', () => {
    const said = string => appSource.includes(`'${string}'`) || appSource.includes(`"${string}"`)
    assert.deepEqual(strings.filter(string => !said(string)), [], 'listed but not used')
    // A template says a text with `appWords="…"` (src/app/words.directive.ts), which follows a
    // language file that arrives after the text is drawn; code marks one it keeps with
    // `phrase('…')` or hands it to the lookup itself. test/interface-words.test.mjs holds every
    // template of the site to that; this holds the plates' own files to the list.
    const handed = source => [...source.matchAll(
        /\sapp(?:Words|Label|Alt|Tip|Sentence)="([^"\n]+)"|\b(?:phrase|words|transform|inEnglish)\('([^'\n]+)'\)/g)].map(m => m[1] ?? m[2])
    const translated = platesOwn.flatMap(handed)
    assert.ok(translated.length > 0)
    // The credit under the plate of a card's page is on screen when a card's own address is opened,
    // before the language file is there. If its words were not read here, or the template went
    // back to the pipe, which does not run again when the file arrives, this fails.
    const credit = read('src/app/page-plate/page-plate.component.html')
    const creditWords = [credit, read('src/app/page-plate/page-plate.component.ts')].flatMap(handed)
    for (const word of ['Scan', 'Source', 'Also on the plate', 'Plate credits'])
        assert.ok(creditWords.includes(word) && translated.includes(word), `the credit of a card's plate: "${word}" was not read`)
    assert.doesNotMatch(credit, /\|\s*translate\b/, 'the credit of a card\'s plate uses the pure pipe')
    // "Close" is the word of every dialog's button, a row the sheets have without the plates.
    assert.deepEqual(translated.filter(string => !strings.includes(string) && string !== 'Close'), [], 'used but not listed')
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
// And the list of all credits said that each plate "is otherwise shown as it was drawn" until some
// plates were edited after the cut. A sentence that is reworded gets a new key; the old one is
// listed under `retired` in strings.json, and add-strings.py takes its row out of the workbooks.
test('the strings of the switch and of the info button the plates once had, and every string that was retired since, are in no language file', () => {
    const since = Object.keys(listed.retired.strings)
    assert.ok(since.includes('The bird pictures are plates from old bird books, all in the public domain. '
        + 'Each was cut to the card from a scan and is otherwise shown as it was drawn.'))
    const retired = [
        'Bird pictures: historical plates', 'Show a plate from an old bird book on every bird that has one', 'Plate credit',
        'These pictures are plates from old bird books, all in the public domain. Open a bird and use the info button under its picture to see the credit of its plate.',
        ...since,
    ]
    assert.deepEqual(retired.filter(string => appSource.includes(`'${string}'`)), [], 'still in the app')
    assert.deepEqual(retired.filter(string => strings.includes(string)), [], 'still listed in strings.json')
    for (const language of languages)
        assert.deepEqual(retired.filter(string => string in other[language]), [], language)
})

// `{plates}` and `{birds}` in a string are where the site puts a number, `{institution}` and
// `{source}` where it puts a name, `{artist}` and `{year}` a name and a year of death, `{name}` a
// scientific name that a book gives a bird, `{licence}`
// and `{author}` a licence's name and whom the licence asks to be named. A translation that loses
// one, or misspells it, shows a sentence without its number and nothing else notices; the lines
// with the names fall back to English, and so does the line of the ground that rests on two years,
// with its name and its two years (`{artist}`, `{died}`, `{year}`). `{what}` is where the line of an
// edited plate says what was done to it, and that line falls back to English too. `{bird}`, `{part}` and `{role}` are
// where the sentence of a credit's note says what the note gives: the other bird that the plate's page names, the
// part of the bird beyond the scan's edge, and what the page says the named person is; those fall back to English too.
// `{older}` and `{another}` are the older name that a plate's page gives it and the other bird that name was also used
// for, in the sentence of a name tied in two steps: a translation that has lost either falls back to English as well.
// `{of}` is which of the three the date of a credit is the date of (the volume, the edition, the whole work), and
// `{other}` the second year that a plate's page gives: those fall back to English too. `{names}` is where the sentence of a
// name that another file's page ties gives the names the plate's own page gives, beside `{name}`: a translation that has
// lost either falls back to English. `{line}` and `{did}` are the print's line on a maker whom the credit does not name
// and what its word says that one did: a translation that has lost either falls back to English. `{name}` in the sentence
// of the card of a race is the name of the species, and a translation that has lost it falls back to English too.
const places = text => (text.match(/\{[^{}]*\}/g) ?? []).sort()

test('a translation keeps the places for the numbers and the names', () => {
    const withPlaces = strings.filter(string => places(string).length > 0)
    assert.deepEqual(withPlaces.map(places), [['{birds}', '{plates}'], ['{institution}', '{source}'], ['{artist}', '{died}', '{year}'], ['{year}'],
        ['{artist}', '{year}'], ['{name}'], ['{name}'], ['{bird}'], ['{part}'], ['{role}'], ['{name}'], ['{name}'], ['{name}'], ['{name}'], ['{name}'],
        ['{role}'], ['{craft}'], ['{older}'], ['{another}', '{older}'], ['{role}'], ['{of}'], ['{of}'], ['{of}'], ['{other}'], ['{name}'], ['{name}'], ['{names}', '{name}'], ['{did}', '{line}'], ['{name}'],
        ['{name}', '{older}'], ['{book}', '{name}'], ['{book}', '{name}', '{older}'], ['{book}', '{number}'], ['{book}', '{number}', '{older}'], ['{listed}', '{name}'], ['{word}'], ['{name}', '{older}'], ['{pieces}', '{source}'], ['{source}'], ['{earlier}', '{name}'], ['{did}', '{name}'], ['{did}'], ['{did}'], ['{name}'], ['{another}', '{name}'], ['{where}'], ['{name}'],
        ['{author}', '{licence}', '{what}'], ['{author}', '{licence}', '{title}', '{what}'], ['{author}', '{licence}', '{what}'],
        ['{author}', '{licence}', '{title}', '{what}'], ['{licence}'], ['{what}']], 'the strings with places')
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

// The list of all credits says where the scans are from, what the repository lists of every fetched
// file and why a plate is held back. Each of those is a sentence about the pack, so the pack is held
// to it here: a plate from another source, a row of the table without the time of its request or a new
// reason for holding a plate back fails until the sentence says so. The sentence about the files named
// the two days on which they were fetched until files of a later day came; it names no day now, and
// the table has the time of each.
// Why a plate is held back: what its line under "held" begins with, and the clause the list of all credits has for
// that reason (the last paragraph of the list, a string of the pack). Two reasons can stand without a held line,
// because such a plate need not have a record: a painted scene of the books that was skipped because its bird
// cannot be taken out whole, and one whose cut with the scene left out waits ("also": what the list of painted
// scenes says of it).
const HELD_LEAD = 'A plate is held back, and its bird keeps its silhouette, '
const NOT_THE_SCAN = /^The file is not the scan as it was made\./
const COPYRIGHT_NOTICE = /^The file's embedded data names .* copyright/
const SCENE_KEPT = /^The plate is a painted scene, and its bird cannot be taken out of it whole\./
const LOOKED_AT_AGAIN = /^The plate is to be looked at again\./
const REASONS = [
    { clause: 'where the file was changed after the scan was made', why: NOT_THE_SCAN },
    { clause: 'where the file carries a recent copyright notice', why: COPYRIGHT_NOTICE },
    // A licence that the site cannot credit yet: the page does not say clearly whom it asks to be named, or the
    // record does not hold the credit (a record written while the pack could credit no licence).
    { clause: 'where its page states a licence that this site cannot credit yet',
        why: /^The page states a licence (?:without saying clearly whom it asks to be named\.|that asks for credit, and the record does not hold the credit yet:)/ },
    { clause: 'where its page says that the plate shows another bird', why: /^The plate shows another bird than the card's\./ },
    { clause: 'where cutting the plate to the card loses a pale bird with the paper', why: /^The cut loses the bird\./ },
    { clause: 'where a bird cannot be taken out of its painted scene whole', why: SCENE_KEPT,
        also: rows => rows.some(row => row.state === 'skipped' && NOT_WHOLE.test(row.why)) },
    { clause: 'where a painted scene is not removed yet', why: SCENE_WAITS, also: rows => rows.some(row => row.state === 'waits') },
    // A plate that the pack's files hold and that is held back until it is looked at again: its line says what is to be
    // looked at ("seen"). The sentence a visitor reads has no clause for it; the guide and the notes count it.
    { clause: null, why: LOOKED_AT_AGAIN },
]
/** The reasons for which a plate is held back today, in the sentence's order. */
const reasonsHeld = (heldBack, rows = scenes) => REASONS.filter(reason => Object.values(heldBack).some(entry => reason.why.test(entry.why)) || reason.also?.(rows))
/** The sentence the list of all credits has to have for these held plates and painted scenes, or null where nothing holds a plate back. */
const heldSentence = (heldBack, rows = scenes) => {
    const clauses = reasonsHeld(heldBack, rows).map(reason => reason.clause).filter(clause => clause !== null)
    if (clauses.length === 0) return null
    return `${HELD_LEAD}${clauses.length === 1 ? clauses[0] : `${clauses.slice(0, -1).join(', ')}, or ${clauses.at(-1)}`}.`
}
/** "9 whose …, 2 whose …, and 1 whose …": the counts a text gives of the plates that are held back, a clause a reason that holds one. */
const heldCounts = (clauses, heldBack = held) => {
    const counted = clauses.map(([reason, words]) => [Object.values(heldBack).filter(entry => reason.test(entry.why)).length, words])
        .filter(([count]) => count > 0).map(([count, words]) => `${count} ${words}`)
    return counted.length < 2 ? counted.join('') : `${counted.slice(0, -1).join(', ')}, and ${counted.at(-1)}`
}

// What holds of a plate whose painted scene the cut left out, by whether it was edited after the cut (see the
// sentence about such plates, in the test below). `rows` are the rows of the list of painted scenes that bring a plate in.
const isPin = pinned => Number.isInteger(pinned?.bytes) && /^[0-9a-f]{64}$/.test(pinned?.sha256 ?? '')
const scenePlateProblems = (records, credits, rows = scenesLeftOut) => rows.map(row => String(row.card)).flatMap(id => {
    const [plate, credit, found] = [records[id], credits[id], []]
    if (credit?.scene !== 'removed') found.push(`${id}: its credit does not say that its painted scene was left out`)
    if (plate.edit === undefined) {
        if (fileOf(plate) !== plate.picture) found.push(`${id}: its painted scene was left out and it was not edited after the cut, and its picture is not the cutter's own`)
        if (credit?.edited !== undefined) found.push(`${id}: its painted scene was left out and it was not edited after the cut, and its credit says that it was`)
        return found
    }
    const ops = plate.edit.ops ?? []
    if (!isPin(plate.picture) || !isPin(plate.edit.picture) || plate.picture.sha256 === plate.edit.picture.sha256)
        found.push(`${id}: its painted scene was left out and it was edited after the cut, and the cut and the edited picture are not two pinned pictures`)
    if (ops.some(op => ['remove-background', 'fade'].includes(op.op)) && !plate.edit.masks?.bird)
        found.push(`${id}: its painted scene was left out and it was edited after the cut, with a background taken away or an edge softened, and its edit has no mask of the bird`)
    if (editedWords(ops).length === 0 || JSON.stringify(credit?.edited) !== JSON.stringify(editedWords(ops)))
        found.push(`${id}: its painted scene was left out and it was edited after the cut, and its credit does not say what the edit did`)
    return found
})

test('what the list of all credits says about the pack is true of it', () => {
    const says = words => assert.ok(strings.some(string => string.includes(words)), `no string says "${words}"`)

    says('The scans are files of Wikimedia Commons or pages of books at the Internet Archive.')
    const pageOf = { [COMMONS]: 'https://commons.wikimedia.org/wiki/File:', [ARCHIVE]: 'https://archive.org/metadata/' }
    assert.deepEqual(Object.keys(plates).filter(id => !plates[id].fetched.page.address.startsWith(pageOf[plates[id].source.name])), [])
    for (const source of Object.keys(pageOf))
        assert.ok(Object.values(plates).some(plate => plate.source.name === source), `no plate of the pack is from ${source}`)

    says('for a book at the Internet Archive it is the library that the record of the book there names as its contributor.')
    for (const [id, plate] of Object.entries(plates))
        if (plate.source.name === ARCHIVE) assert.deepEqual(plate.read.scanBy, [{ field: 'contributor', words: manifest[id].scan }], id)

    says('The repository of this site lists every file as it was fetched by a program that names itself to the server, '
        + 'with its address, the time of the request and its checksum.')
    assert.deepEqual(strings.filter(string => /\b\d{1,2} (?:or \d{1,2} )?December 2026\b/.test(string)), [], 'a string of the site names a day of fetching')
    // Each row has its address, the time of its request, to the second and in UTC, a size and a SHA-256.
    const aTime = time => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(time) && new Date(time).toISOString() === time.replace('Z', '.000Z')
    assert.deepEqual(table.filter(row => !aTime(row.log_time_utc)).map(row => row.address), [], 'a row without the time of its request')
    assert.deepEqual(table.filter(row => !/^https:\/\/\S+$/.test(row.address) || !/^[1-9]\d*$/.test(row.bytes) || !/^[0-9a-f]{64}$/.test(row.sha256))
        .map(row => row.address), [], 'a row without its address, its size or its checksum')
    assert.equal(new Set(table.map(row => row.address)).size, table.length, 'an address is in the table twice')

    // The last paragraph of the list says why a plate is held back, a clause a reason (REASONS, above). Every line of
    // the held list has one of those reasons, and the sentence names a reason if and only if a plate is held back for
    // it today: the site has exactly the sentence that the held list and the list of painted scenes give
    // (heldSentence). So a reason that loses its last plate loses its clause in the same change, and a plate that is
    // held back for a reason the sentence does not name fails here. With no reason left the paragraph is gone.
    assert.deepEqual(Object.keys(held).filter(id => !REASONS.some(reason => reason.why.test(held[id].why))), [], 'a plate is held back for a reason the list of all credits has no clause for')
    const sentence = heldSentence(held)
    assert.deepEqual(strings.filter(string => string.startsWith(HELD_LEAD)), sentence === null ? [] : [sentence],
        'the list of all credits names a reason for holding a plate back exactly while a plate is held back for it')
    {
        // And it can fail, both ways. A reason whose last plate leaves the held list: the sentence the lists give no
        // longer has its clause, so the site's sentence, which has it, is not that sentence.
        const HELD_ONLY = REASONS.filter(reason => reason.clause !== null && !reason.also && Object.values(held).some(entry => reason.why.test(entry.why)))
        for (const reason of HELD_ONLY) {
            const others = Object.fromEntries(Object.entries(held).filter(([, entry]) => !reason.why.test(entry.why)))
            assert.ok(sentence.includes(reason.clause) && !(heldSentence(others) ?? '').includes(reason.clause), `"${reason.clause}": the clause goes with the last plate that is held back for it`)
            assert.notEqual(heldSentence(others), sentence)
        }
        // A plate that is held back for a reason whose clause the sentence lost: the lists give the clause again.
        const [first] = HELD_ONLY
        if (first) {
            const [id, line] = Object.entries(held).find(([, entry]) => first.why.test(entry.why))
            const others = Object.fromEntries(Object.entries(held).filter(([, entry]) => !first.why.test(entry.why)))
            assert.equal(heldSentence({ ...others, [id]: line }), sentence)
        }
        // The two reasons that a painted scene can give without a record: a scene that waits, a scene that was skipped
        // because its bird cannot be taken out whole.
        const noneWaits = scenes.filter(row => row.state !== 'waits')
        const heldForNoScene = Object.fromEntries(Object.entries(held).filter(([, entry]) => !SCENE_WAITS.test(entry.why)))
        assert.ok(!(heldSentence(heldForNoScene, noneWaits) ?? '').includes('where a painted scene is not removed yet'))
        assert.ok(!(heldSentence({}, scenes.filter(row => row.state === 'in')) ?? '').includes('where'), 'no reason, and a sentence all the same')
        assert.equal(heldSentence({}, scenes.filter(row => row.state === 'in')), null)
        // One reason left, and two: the clauses are joined as the sentence joins them.
        const one = { 1: { why: 'The cut loses the bird. For this test.' } }
        assert.equal(heldSentence(one, []), `${HELD_LEAD}where cutting the plate to the card loses a pale bird with the paper.`)
        assert.equal(heldSentence({ ...one, 2: { why: 'The plate shows another bird than the card\'s. For this test.' } }, []),
            `${HELD_LEAD}where its page says that the plate shows another bird, or where cutting the plate to the card loses a pale bird with the paper.`)
    }

    // "Each in the public domain or under a free licence that its credit names", in the pack's note and
    // at the head of the list. The two sentences said "all in the public domain" until the pack could
    // hold a picture that rests on a licence alone; they are worded for both kinds now, so that the
    // first such picture changes no string. Every plate of the pack has a public-domain ground or a
    // licence the import lists, and its credit names the one it rests on. "Where a credit says so,
    // newer pictures by their makers": a person's own picture says "a picture by" in its licence's
    // line, and one whose maker gave up their rights has that for its ground.
    const KINDS = 'plates from old bird books and, where a credit says so, newer pictures by their makers, each in the public domain or under a free licence that its credit names.'
    says(`These pictures are ${KINDS}`)
    says(`The bird pictures are ${KINDS}`)
    assert.deepEqual(strings.filter(string => /all in the public domain/.test(string)), [], 'a string still says that every picture is in the public domain')
    assert.deepEqual(Object.keys(plates).filter(id => !GROUNDS.includes(plates[id].ground) && !LICENCES[titleOf(plates[id].licence ?? {})]), [],
        'plates that are neither in the public domain nor under a licence the import lists')
    for (const [id, credit] of Object.entries(manifest))
        assert.ok(credit.ground || credit.licence, `${id}: a credit that names neither a ground nor a licence`)

    // What a licence asks for, and what was done to the picture. Every licensed credit has what the
    // sentence names (the test of the credits above holds them). The picture of a licensed plate was
    // cut to the card, and what else was done to it is in its credit: what the edit after the cut did
    // ("edited") and a painted scene that the cut left out ("scene"), both of which the site says in
    // the licence's own line, after "cut to the card". "Nothing in it was drawn": the import takes no edit that
    // changes a colour, on any plate, and no picture of a licensed plate that an upscaler enlarged.
    says('the credit names the licence, with a link to its text, whom the licence asks to be named, and the title where the page gives one.')
    says('it was cut to the card, and its credit says what else this site did to it.')
    says('Nothing in it was drawn, filled, repainted, recoloured or mirrored.')
    assert.ok(Object.values(manifest).some(credit => credit.licence), 'the list speaks of a licence, and no plate has one')
    for (const [id, plate] of Object.entries(plates).filter(([, plate]) => plate.licence)) {
        assert.deepEqual(manifest[id].edited, plate.edit ? editedWords(plate.edit.ops) : undefined, `${id}: what the edit did, in the credit`)
        assert.equal(manifest[id].scene, plate.scene, `${id}: the painted scene that was left out, in the credit`)
        assert.notEqual(manifest[id].large, 'upscaled', `${id}: a picture under a licence that an upscaler enlarged`)
        assert.ok(!plate.edit?.ops.some(op => op.op === 'levels'), `${id}: an edit that changes a colour`)
    }
    // "Where the licence is a ShareAlike licence, this site offers its adapted picture under the licence
    // that the credit names for it, and nothing else of the site changes licence with it": such a credit
    // has "offered", and the list beside the pictures has exactly the files of those plates (below).
    says('Where the licence is a ShareAlike licence, this site offers its adapted picture under the licence that the credit names for it, '
        + 'and nothing else of the site changes licence with it.')
    for (const [id, credit] of Object.entries(manifest).filter(([, credit]) => credit.licence))
        assert.equal(credit.licence.offered !== undefined, credit.licence.name === 'CC BY-SA', `${id}: the licence its picture is offered under`)

    // "A recent copyright notice": the notice a plate is held back for is of a year from which a copyright can
    // still run, and the one notice the pack shows a plate beside is of a year from which none can (the credit
    // of such a plate says so, with the year).
    for (const [id, entry] of Object.entries(held).filter(([, entry]) => COPYRIGHT_NOTICE.test(entry.why)))
        assert.ok(Number(/\d{4}/.exec(entry.words)?.[0]) >= 1929, `${id}: held back for a notice of ${entry.words}`)
    for (const [id, plate] of Object.entries(plates))
        if (plate.pageSays.copyrightNotice) assert.ok(plate.pageSays.copyrightNotice.year < 1929, `${id}: shown beside a notice of ${plate.pageSays.copyrightNotice.year}`)
    // Every plate that is held back for its scene is from a book at the Internet Archive. The sentence says nothing
    // of the files of Wikimedia Commons, and the pack shows plates of that source whose bird stands in a vignette of
    // ground, water and sky.
    assert.deepEqual(Object.keys(held).filter(id => SCENE_KEPT.test(held[id].why) && everything[id].source.name !== ARCHIVE), [])
    // "Where a painted scene is not removed yet": a plate whose cut with the scene left out waits. Its record, where
    // it has one, is held back; the clause stands while a painted scene waits, and goes with the last one.
    assert.equal(scenesWaiting.length > 0, strings.some(string => string.startsWith(HELD_LEAD) && string.includes('where a painted scene is not removed yet')),
        'the list says that a painted scene is not removed yet exactly while one waits')
    assert.deepEqual(Object.keys(held).filter(id => SCENE_WAITS.test(held[id].why)),
        scenesWaiting.map(row => String(row.card)).filter(id => id in everything))

    // The first paragraph ends with a sentence about the plates whose painted scene was left out: where a credit says
    // "painted scene removed", the bird stood in a painted scene and the scene around it was left out as the plate was
    // cut to the card. It speaks of the credit and not of every bird in a scene, because the pack has plates of
    // Wikimedia Commons whose vignette the plain cut kept. The plates it is true of are those the list of painted
    // scenes brings in, and the words the site has for them end as the sentence quotes them. "As the plate was cut
    // to the card": the cutter left the scene out, with the settings of the record's "cut", and the record's "picture"
    // is that cut.
    // Until 11 December 2026 the sentence went on "; no outline was marked for it", and no such plate could have an
    // "edit". Such a plate may be edited after the cut since the answer of that day, and for an edit that takes a
    // background away or softens an edge a program marks the bird's outline, as the sentences before this one say of
    // every edited plate. So the clause is gone, and the records are held to what is left, plate by plate
    // (scenePlateProblems): one without an "edit" is the cutter's own picture and its credit says nothing of an edit;
    // one with an "edit" pins the cut and the edited picture, which are two pictures, has the bird's mask where its
    // edit takes a background away or softens an edge, and has a credit that says what the edit did; and the credit of
    // either says that the painted scene was left out.
    says('Where a credit says "painted scene removed", the bird stood in a painted scene and the scene around it was left out '
        + 'as the plate was cut to the card.')
    assert.deepEqual(strings.filter(string => /no outline was marked/.test(string)), [], 'a string still says that no outline was marked for such a plate')
    assert.ok(scenesLeftOut.length > 0 && scenesLeftOut.every(row => manifest[row.card]?.scene === 'removed'))
    // And no other credit says it: a plate whose scene an edit took away after the plain cut says what the edit did.
    assert.deepEqual(Object.keys(manifest).filter(id => manifest[id].scene !== undefined).sort(), scenesLeftOut.map(row => String(row.card)).sort())
    assert.deepEqual(scenesShown.filter(byAnEdit).filter(row => !manifest[row.card]?.edited?.includes('background removed')), [])
    assert.deepEqual(scenePlateProblems(everything, manifest), [])
    {
        // And the rule can fail, on a plate of the pack whose painted scene was left out, made into each fault.
        const id = String(scenesLeftOut.find(row => everything[row.card].edit === undefined)?.card ?? scenesLeftOut[0].card)
        const plain = structuredClone(everything[id])
        delete plain.edit
        const faults = (plate, credit) => scenePlateProblems({ ...everything, [id]: plate }, { ...manifest, [id]: credit }, [{ card: Number(id) }]).join('\n')
        const credit = structuredClone(manifest[id])
        delete credit.edited
        assert.equal(faults(plain, credit), '')
        const pin = fill => ({ bytes: 1000, sha256: fill.repeat(64) })
        const edit = { ops: [{ op: 'remove-background', keep: ['bird'] }, { op: 'fade', edge: 'bottom', mask: 'bird' }], masks: { bird: { file: `${id}.bird.png`, sha256: '7'.repeat(64) } }, picture: pin('a') }
        const editedPlate = { ...plain, edit }
        const editedCredit = { ...credit, edited: ['background removed', 'edges softened'] }
        assert.equal(faults(editedPlate, editedCredit), '')
        assert.match(faults(plain, editedCredit), new RegExp(`^${id}: its painted scene was left out and it was not edited after the cut, and its credit says that it was$`))
        assert.match(faults(editedPlate, credit), new RegExp(`^${id}: its painted scene was left out and it was edited after the cut, and its credit does not say what the edit did$`))
        assert.match(faults(editedPlate, { ...editedCredit, edited: ['background removed'] }), /its credit does not say what the edit did$/)
        const { scene, ...withoutScene } = editedCredit
        assert.equal(scene, 'removed')
        assert.match(faults(editedPlate, withoutScene), new RegExp(`^${id}: its credit does not say that its painted scene was left out$`))
        assert.match(faults({ ...plain, edit: { ...edit, masks: {} } }, editedCredit), new RegExp(`^${id}: .*edited after the cut, with a background taken away or an edge softened, and its edit has no mask of the bird$`))
        assert.match(faults({ ...plain, edit: { ...edit, picture: plain.picture } }, editedCredit), new RegExp(`^${id}: .*the cut and the edited picture are not two pinned pictures$`))
        assert.match(faults({ ...plain, edit: { ...edit, ops: [] } }, { ...credit, edited: [] }), /its credit does not say what the edit did$/)
    }
    const sceneText = /removed: '(Edited for Wingsearch: [^']+)'/.exec(read('src/app/plates/plates.service.ts'))?.[1]
    assert.ok(sceneText && strings.includes(sceneText), 'the words the site has for a plate whose painted scene was left out are not a string of the pack')
    assert.ok(sceneText.endsWith(': painted scene removed.'), 'the credit\'s line no longer ends with the words the list quotes')
    // The two parts of the first paragraph are drawn one after the other, in one paragraph of the list.
    assert.match(read('src/app/plates/plate-credits-dialog.component.html'), /<p>\s*\{\{about \| translate\}\}\s*\{\{aboutAScene \| translate\}\}\s*<\/p>/)
})

// "Nothing else on the site changes licence" is what was answered, and it is all a text may say. The site
// has other things under a ShareAlike licence: the words of Wikipedia on the birds' pages stand in blocks
// marked "Wikipedia · CC BY-SA 4.0" (src/assets/data/bird-side), and the front README says so two lines
// under the plates' own. So a sentence that only the listed files are under such a licence, or that
// nothing else of the site is, is untrue of this site. The three texts that speak of it (the third
// paragraph of the list of credits, the head of the list beside the pictures, the front README's
// "License") say that nothing else changes licence, and no more. Two comments speak of it as well, the
// import's own description and the head of the build's test of the list: nobody is shown them, and they
// are held to the same.
test('no text says that nothing else of the site is under a ShareAlike licence: it says that nothing else changes licence', () => {
    const said = {
        'the third paragraph of the list of credits (scripts/plates/strings.json)': strings.filter(string => /ShareAlike licence, this site offers/.test(string)).join(' '),
        'the paragraph as the list draws it (plate-credits-dialog.component.html)':
            (/appWords="([^"]*ShareAlike licence, this site offers[^"]*)"/.exec(read('src/app/plates/plate-credits-dialog.component.html')) ?? [])[1] ?? '',
        'the head of the list of ShareAlike files (share-alike.txt)': readFileSync(join(packDir, SHARE_ALIKE_LIST), 'utf8').split('\nWritten by')[0],
        'the front README, "License"': read('README.md').split(/^## License$/m)[1]?.split(/\n\n/).find(part => part.includes(SHARE_ALIKE_LIST)) ?? '',
    }
    // The words that claim more: "only these files are under ...", "only such a file is", "nothing else ... is under ...",
    // at the start of a sentence too.
    const more = /\b[Oo]nly (?:these|those|the) (?:image )?files\b[^.]*\b(?:is|are) under\b|\b[Oo]nly such (?:a file|files) (?:is|are)\b|\b[Nn]othing else\b[^.]*\b(?:is|are) under\b/
    for (const [where, words] of Object.entries(said)) {
        const flat = words.replace(/\s+/g, ' ')
        assert.match(flat, /nothing else of the site(?: or of (?:its|this) repository)? changes licence with/, `${where} does not say that nothing else changes licence`)
        assert.doesNotMatch(flat, more, `${where} says that nothing else of the site is under such a licence`)
    }
    // The two comments, each as one run of words without the marks of a comment.
    const comments = {
        'the import\'s own description (scripts/plates/import-plates.py)': read('scripts/plates/import-plates.py').split('"""')[1] ?? '',
        'the head of the build\'s test of the list (tools/card-pages/share-alike.test.mjs)':
            read('tools/card-pages/share-alike.test.mjs').split(/^import /m)[0].replace(/^\/\/ ?/gm, ''),
    }
    for (const [where, words] of Object.entries(comments)) {
        const flat = words.replace(/\s+/g, ' ')
        assert.match(flat, /[Nn]othing else of the site changes licence with/, `${where} does not say that nothing else changes licence`)
        assert.doesNotMatch(flat, more, `${where} says that nothing else of the site is under such a licence`)
    }
    // Why: what else of the site is under one. If the birds' pages ever hold no such block, this test's
    // reason is gone and its message says so; the sentences stay true either way.
    const side = join(root, 'src/assets/data/bird-side')
    const blocks = readdirSync(side).filter(name => name.endsWith('.json') && readFileSync(join(side, name), 'utf8').includes('CC BY-SA 4.0'))
    assert.ok(blocks.length > 0, 'no file of src/assets/data/bird-side names CC BY-SA 4.0 any more: read this test\'s comment again')
    assert.match(read('README.md'), /The words of Wikipedia in their marked blocks are under \[CC BY-SA 4\.0\]/, 'the front README no longer says what the words of Wikipedia are under')
})

// What is said of a plate whose painted scene was left out is what was done and what was measured, and no more. The cutter leaves the scene
// out and keeps the scan's own pixels; the measure is of the pixels that are kept whole, which is a share of what a
// card draws; a pale part of a bird can go with the paper or the wash; the edge of every cut is soft. So no text of
// the pack says that nothing of the bird was changed, or that nothing is faded or blended, and the texts that give
// the measure give it as a share.
test('no text says more of a plate whose painted scene was left out than was done and measured', () => {
    const texts = ['README.md', PLATES_PAGE, 'CLAUDE.md', 'scripts/plates/README.md', 'i18n/README.md', 'scripts/plates/cut-plate.py', 'scripts/plates/import-plates.py',
        'scripts/plates/decisions.json', 'src/app/plates/plate-credits-dialog.component.html', 'e2e/plates.spec.ts', 'e2e/README.md']
    const tooMuch = [/nothing of the bird (was|is) changed/i, /no pixel of the bird was changed/i, /(is|are) faded,? (or )?blended/i,
        /by a second reader/i]
    for (const path of texts) {
        const text = read(path).replace(/\s+/g, ' ')
        for (const pattern of tooMuch) assert.ok(!pattern.test(text), `${path} says "${text.match(pattern)?.[0]}"`)
    }
    for (const string of strings)
        for (const pattern of tooMuch) assert.ok(!pattern.test(string), `a string of the pack says "${string.match(pattern)?.[0]}"`)
    // The documents that speak of the measure say what it is of.
    for (const path of ['CLAUDE.md', 'scripts/plates/README.md'])
        assert.match(read(path).replace(/\s+/g, ' '), /pixels the cards draw/, `${path} does not say how much of what the cards draw the measure covers`)
})

// A rectangle a cut leaves out ("leaveOut") holds a mark of the print or a piece of the scene, and which is said
// plate by plate: in the row of "scenes" while the plate waits, and in the folder's README, between its two marks,
// once the plate is in the pack.
test('what a rectangle that a cut leaves out holds is said for each plate that has one', () => {
    const readme = read('scripts/plates/README.md')
    const table = readme.slice(readme.indexOf('<!-- rectangles -->'), readme.indexOf('<!-- /rectangles -->'))
    assert.ok(table.startsWith('<!-- rectangles -->'), 'scripts/plates/README.md no longer has the place for what the rectangles hold')
    const withRectangles = Object.keys(everything).filter(id => everything[id].cut?.leaveOut)
    for (const id of withRectangles) {
        assert.ok(everything[id].scene, `${id}: a rectangle is left out of a plate that does not say that its scene was left out`)
        assert.match(table, new RegExp(`^\\| ${everything[id].bird.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(${id}\\) \\| \\S`, 'm'),
            `${id} ${everything[id].bird}: scripts/plates/README.md does not say what the rectangles of its cut hold`)
    }
    const rows = [...table.matchAll(/^\| .*? \((\d+)\) \|/gm)].map(([, id]) => id)
    assert.deepEqual(rows.filter(id => !withRectangles.includes(id)), [], 'a row for a plate whose cut leaves no rectangle out')
    for (const row of scenesWaiting.filter(row => row.cut.leaveOut))
        assert.match(row.why, /rectangles? (is|are|of the page are) left out for /, `${row.card} ${row.bird}: the row does not say what its rectangles are left out for`)
})

// A white part of a bird goes with the paper, and with a painted scene left out it can go with the wash. The folder's
// README names the plates of that kind that are kept with such a part gone: each named is such a plate of the pack, and
// the two numbers of the sentence are the number named and the number of plates whose painted scene was left out.
test('the plates whose painted scene was left out that the README names as kept with a white part gone are such plates of the pack', () => {
    const said = read('scripts/plates/README.md').replace(/\s+/g, ' ')
        .match(/(\w+) of the (\w+) plates whose painted scene was left out are of that kind as well: (.*?)\. On a ground that is not white/)
    assert.ok(said, 'scripts/plates/README.md no longer names the plates whose painted scene was left out that are kept with a white part gone')
    const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
    const number = word => NUMBER[word.toLowerCase()] ?? Number(word)
    const named = [...said[3].matchAll(/\((\d+)\)/g)].map(([, id]) => id)
    assert.equal(number(said[1]), named.length, 'the number of plates the sentence names')
    assert.equal(number(said[2]), scenesLeftOut.length, 'the number of plates whose painted scene was left out')
    assert.deepEqual(named.filter(id => !(plates[id]?.scene)), [], 'named, and not a plate of the pack whose painted scene was left out')
    assert.equal(new Set(named).size, named.length)
})

// What check-fetched.py makes of the file history of a file page of Wikimedia Commons, shown on a folder the
// test makes: a made-up file page that holds the words a record of the pack quotes, and a file history of one
// version or of two. A record that says nothing of versions passes on the page with one and is refused on
// the page with two; it passes there once it says two, and is refused when it says another number than the
// page's. Before this check a record could come into the pack with its file's history unread: Pesquet's
// Parrot's (card 322) said nothing, and its page lists two versions, the current one with the words "higher
// resolution, color, brightness".
test('a record that says nothing of a second version of its file is refused when the fetched page lists two', needsPython, () => {
    const folder = mkdtempSync(join(tmpdir(), 'plates-history-'))
    try {
        const id = foundByName.find(id => id in plates && everything[id].pageSays.versions === undefined)
        const plate = structuredClone(everything[id])
        // What the record quotes from its own page; a quote from another page has no page here.
        plate.read = Object.fromEntries(Object.entries(plate.read).map(([name, entries]) => [name, entries.filter(entry => !entry.in && !entry.on)]))
        delete plate.pageSays.embedded
        const quoted = Object.values(plate.read).flat().map(entry => entry.words)
        assert.ok(quoted.length > 0)
        const escaped = words => words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        const entry = n => `<tr><td>${n ? '' : 'current'}</td><td class="${n ? '' : 'filehistory-selected'}">12:00, ${9 - n} May 2013</td>`
            + `<td>1,927 × 2,306</td><td>${n ? 'the first upload' : 'higher resolution, color, brightness'}</td></tr>`
        // The page's field "Other versions", where a page has one, as a file page writes it.
        const otherVersions = words => `<table><tr><td id="fileinfotpl&#95;ver" class="fileinfo-paramfield" lang="en">Other versions</td>\n<td>\n${escaped(words)}</td>\n</tr></table>`
        const filePage = (versions, history = true, field = '') => Buffer.from(`<!DOCTYPE html><html><body><p>${quoted.map(escaped).join('</p><p>')}</p>${field}`
            + (history ? '<h2 id="filehistory">File history</h2><table class="wikitable filehistory">'
                + '<tr><th></th><th>Date/Time</th><th>Dimensions</th><th>Comment</th></tr>'
                + `${Array.from({ length: versions }, (_, n) => entry(n)).join('\n')}</table>` : '') + '</body></html>')
        const rendition = Buffer.from('the rendition of a file, for this test')
        mkdirSync(join(folder, 'files'))
        writeFileSync(join(folder, 'files/rendition'), rendition)
        const check = (page, says, heldBack = {}, quotes = undefined, rows = undefined) => {
            writeFileSync(join(folder, 'files/page'), page)
            const changed = structuredClone(plate)
            changed.fetched.page.sha256 = sha256(page)
            changed.fetched.rendition.sha256 = sha256(rendition)
            if (says === undefined) delete changed.pageSays.versions
            else changed.pageSays.versions = says
            if (quotes !== undefined) changed.pageSays.changed = quotes
            if (rows !== undefined) changed.pageSays.embedded = rows
            const row = (what, file, data) => [id, what, changed.fetched[file].address, '2026-12-05T00:00:00Z', data.length, sha256(data)].join('\t')
            writeFileSync(join(folder, 'fetched.tsv'), ['card_id\twhat\taddress\tlog_time_utc\tbytes\tsha256',
                row('rendition', 'rendition', rendition), row('page', 'page', page), ''].join('\n'))
            writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [id]: changed } }))
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: heldBack }))
            return spawnSync(python, ['scripts/plates/check-fetched.py', join(folder, 'files'), '--records', join(folder, 'records.json'),
                '--decisions', join(folder, 'decisions.json'), '--table', join(folder, 'fetched.tsv')], { cwd: root, encoding: 'utf8' })
        }

        // One version, and the record says nothing of versions: it passes, and the history was counted.
        const once = check(filePage(1))
        assert.equal(once.status, 0, once.stderr)
        assert.match(once.stdout, /1 file histories list the number of versions their records say\.\n$/)

        // Two versions, and the record says nothing: refused, by the field's name.
        const unread = check(filePage(2))
        assert.notEqual(unread.status, 0, 'a second version of the file went unnoticed')
        assert.match(unread.stderr, new RegExp(`^${id} pageSays\\.versions: the file history of the fetched page lists 2 version\\(s\\) and the record says nothing of a second one; `
            + '.*\\n1 problem\\(s\\)\\.\\n$'))

        // The record says two: it passes. And the words a held line quotes of the newer version are found on the page.
        const read = check(filePage(2), 2, { [id]: { bird: plate.bird, why: 'for this test', words: 'higher resolution, color, brightness' } })
        assert.equal(read.status, 0, read.stderr)
        assert.match(check(filePage(2), 2, { [id]: { bird: plate.bird, why: 'for this test', words: 'colours and contrasts' } }).stderr,
            new RegExp(`^decisions\\.json held ${id}: the page does not say 'colours and contrasts'`))

        // A record that says the file was changed quotes what the page says was changed, and says where the page says
        // it ("pageSays.changed"): the words are looked for in that place of the fetched page. In the file history
        // that is the entry of the current version, the newest row.
        const inTheHistory = words => check(filePage(2), 2, {}, { words, where: 'file history' })
        const quotedThere = inTheHistory('higher resolution, color, brightness')
        assert.equal(quotedThere.status, 0, quotedThere.stderr)
        assert.match(quotedThere.stdout, / 1 pages say what their records quote of a change of the file after the scan was made, where the records say it stands\. /)
        assert.match(once.stdout, / 0 pages say what their records quote of a change of the file after the scan was made, where the records say it stands\. /)
        // Words the page does not hold; the words of another file's entry; and the words of the older entry of this one.
        for (const words of ['colours and contrasts', 'light levels, colour balance', 'the first upload'])
            assert.match(inTheHistory(words).stderr, new RegExp(`^${id} pageSays\\.changed: the fetched page does not say '${words}' in the file history's entry for the current version `
                + '.*\\n1 problem\\(s\\)\\.\\n$'), words)
        // The page's field "Other versions": the words stand in that field, and not merely somewhere on the page.
        const field = otherVersions('Cropped and colour-corrected from BHL original')
        const inTheField = (words, page = filePage(1, true, field)) => check(page, undefined, {}, { words, where: 'Other versions' })
        assert.equal(inTheField('Cropped and colour-corrected from BHL original').status, 0)
        assert.match(inTheField('Cropped and colour-corrected').stdout, / 1 pages say what their records quote of a change/)
        assert.match(inTheField('lightened').stderr, new RegExp(`^${id} pageSays\\.changed: the fetched page does not say 'lightened' in its field "Other versions" `))
        assert.match(inTheField('Cropped and colour-corrected from BHL original', filePage(1)).stderr, /pageSays\.changed: the fetched page does not say .* in its field "Other versions" /)
        assert.match(inTheField(quoted[0], filePage(1, true, field)).stderr, /pageSays\.changed: the fetched page does not say .* in its field "Other versions" /,
            'words of the page that stand outside the field')
        assert.match(check(filePage(2), 2, {}, { words: 'higher resolution, color, brightness', where: 'Description' }).stderr,
            /pageSays\.changed: the fetched page does not say 'higher resolution, color, brightness' in 'Description', which is no place this reads/)

        // The table of the file's embedded data. A row of it that speaks of a copyright has to be a row the record
        // quotes, unless the plate is held back: the import holds a record that quotes such a row to a ground of the
        // plate's own, and it reads no page, so a row that is left out of the record would never be held to that.
        const table = rows => '<table id="mw&#95;metadata" class="mw&#95;metadata collapsed"><tbody>'
            + `${rows.map(([name, value]) => `<tr class="exif-x"><th>${escaped(name)}</th><td>${escaped(value)}</td></tr>`).join('\n')}</tbody></table>`
        const HOLDER = ['Copyright holder', '©2012 A Photographer']
        const withRows = (rows, quotes, heldBack = {}) => check(filePage(1, true, table(rows)), undefined, heldBack, undefined, quotes)
        const unquoted = withRows([['Author', 'A Library'], HOLDER], { Author: 'A Library' })
        assert.notEqual(unquoted.status, 0, 'a row that speaks of a copyright, and the record does not quote it')
        assert.match(unquoted.stderr, new RegExp(`^${id} pageSays\\.embedded: the table of the file's embedded data on the fetched page has a row that speaks of a copyright, `
            + 'and the record does not quote it: \'Copyright holder\': \'©2012 A Photographer\'\\. .*\\n1 problem\\(s\\)\\.\\n$'))
        const quotedRow = withRows([['Author', 'A Library'], HOLDER], { 'Copyright holder': '©2012 A Photographer' })
        assert.equal(quotedRow.status, 0, quotedRow.stderr)
        assert.match(quotedRow.stdout, / 1 rows of embedded data that records quote are rows of the tables on their pages; 1 rows of those tables speak of a copyright, and each is quoted by its record or is of a plate that is held back\. /)
        // Held back, the plate need not quote it: a plate may be held back for what its page says.
        assert.equal(withRows([HOLDER], undefined, { [id]: { bird: plate.bird, why: 'for this test', words: quoted[0] } }).status, 0)
        // A row that speaks of no copyright need not be quoted; "all rights reserved" under another name is a row that does.
        assert.equal(withRows([['Author', 'A Library'], ['Software used', 'A Program']], undefined).status, 0)
        assert.match(withRows([['Usage terms', 'all rights reserved']], undefined).stderr,
            /a row that speaks of a copyright, and the record does not quote it: 'Usage terms': 'all rights reserved'/)
        // A row that the record quotes and the page's table does not have.
        assert.match(withRows([HOLDER], { 'Copyright holder': '©2012 Another Photographer' }).stderr,
            /pageSays\.embedded: the table of the file's embedded data on the fetched page has no row 'Copyright holder' that says '©2012 Another Photographer'/)

        // Another number than the page's, either way, and a page without the list.
        assert.match(check(filePage(2), 3).stderr, /pageSays\.versions: the file history of the fetched page lists 2 version\(s\) and the record says 3;/)
        assert.match(check(filePage(1), 2).stderr, /pageSays\.versions: the file history of the fetched page lists 1 version\(s\) and the record says 2;/)
        assert.match(check(filePage(1, false)).stderr, /pageSays\.versions: the fetched page has no file history to count/)
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// What check-fetched.py makes of the artist field of a file page of Wikimedia Commons, shown on a folder the
// test makes: a made-up file page that holds the words a record of the pack quotes, and an artist field that
// names one person or two, each in a box of their own with life dates, as such a page draws a person who has a
// page there. A record that says the field names one artist passes on the page with one box and is refused
// on the page with two; it passes there once it says that every name is linked to life dates and has both
// people, and is refused with one of them. Before this check a record could say "one" beside a field of two:
// the King Vulture's (card 641) and the Crimson Topaz's (card 2032) did, and their credits named the one who
// drew the plate and left out the one who put it on stone or engraved it, whom the page's field names as well.
test('a record that says its page names one artist is refused when the artist field of the fetched page names two', needsPython, () => {
    const folder = mkdtempSync(join(tmpdir(), 'plates-artists-'))
    try {
        const id = Object.keys(plates).find(id => everything[id].evidence?.names === 'one' && everything[id].pageSays.versions === undefined
            && everything[id].source.name === COMMONS)
        assert.ok(id, 'no plate of the pack whose record says that its page names one artist')
        const plate = structuredClone(everything[id])
        // What the record quotes from its own page; a quote from another page has no page here.
        plate.read = Object.fromEntries(Object.entries(plate.read).map(([name, entries]) => [name, entries.filter(entry => !entry.in && !entry.on)]))
        const quoted = Object.values(plate.read).flat().map(entry => entry.words)
        assert.ok(quoted.length > 0)
        const escaped = words => words.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        // A person's box, as a file page writes it: the name in an element with the id "creator", the life
        // dates after it, and rows of the person's own under it.
        const box = name => '<table class="toccolours collapsible"><tbody><tr><th colspan="4"><span class="fn" id="creator"><bdi>'
            + `<a href="https://www.wikidata.org/wiki/Q1" title="d:Q1"><span title="painter (1800–1860)">${name}</span></a></bdi></span>`
            + '&#160;(1800&#8211;1860)</th></tr><tr><th scope="row">Alternative names</th>'
            + `<td id="fileinfotpl&#95;creator&#95;alt-name&#95;value">${name}</td></tr></tbody></table>`
        const field = inside => `<tr><td id="fileinfotpl&#95;aut" class="fileinfo-paramfield" lang="en">Artist</td><td><div class="fn value">${inside}</div></td></tr>`
        // The collection a print is kept in has a box of the same kind, in a field of its own: it is no artist.
        const filePage = artistField => Buffer.from(`<!DOCTYPE html><html><body><p>${quoted.map(escaped).join('</p><p>')}</p>`
            + `<table class="fileinfotpl-type-artwork"><tbody>${artistField}`
            + `<tr><td id="fileinfotpl&#95;art&#95;collection" class="fileinfo-paramfield" lang="en">Collection</td><td>${box('A Library')}</td></tr></tbody></table>`
            + '<h2 id="filehistory">File history</h2><table class="wikitable filehistory"><tr><th></th><th>Date/Time</th></tr>'
            + '<tr><td>current</td><td>12:00, 9 May 2013</td></tr></table></body></html>')
        const rendition = Buffer.from('the rendition of a file, for this test')
        mkdirSync(join(folder, 'files'))
        writeFileSync(join(folder, 'files/rendition'), rendition)
        const check = (page, change = () => {}) => {
            writeFileSync(join(folder, 'files/page'), page)
            const changed = structuredClone(plate)
            changed.fetched.page.sha256 = sha256(page)
            changed.fetched.rendition.sha256 = sha256(rendition)
            change(changed)
            const row = (what, file, data) => [id, what, changed.fetched[file].address, '2026-12-05T00:00:00Z', data.length, sha256(data)].join('\t')
            writeFileSync(join(folder, 'fetched.tsv'), ['card_id\twhat\taddress\tlog_time_utc\tbytes\tsha256',
                row('rendition', 'rendition', rendition), row('page', 'page', page), ''].join('\n'))
            writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [id]: changed } }))
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {} }))
            return spawnSync(python, ['scripts/plates/check-fetched.py', join(folder, 'files'), '--records', join(folder, 'records.json'),
                '--decisions', join(folder, 'decisions.json'), '--table', join(folder, 'fetched.tsv')], { cwd: root, encoding: 'utf8' })
        }
        const counted = n => new RegExp(` ${n} artist fields of file pages name no more people in a box of their own than their records account for\\. `)
        const linked = people => changed => { changed.evidence.names = 'linked'; changed.pageSays.people = people }

        // One box, and the record says that the field names one artist: it passes, and the field was counted.
        const one = check(filePage(field(box('Ann Example'))))
        assert.equal(one.status, 0, one.stderr)
        assert.match(one.stdout, counted(1))

        // Two boxes, and the record says one: refused, by the field's name, with both people.
        const two = check(filePage(field(box('Ann Example') + box('Ben Example'))))
        assert.notEqual(two.status, 0, 'a second person in the artist field went unnoticed')
        assert.match(two.stderr, new RegExp(`^${id} evidence\\.names: the artist field of the fetched page names 2 people in a box of their own `
            + '\\(Ann Example, Ben Example\\) and the record says that it names one; .*\\n1 problem\\(s\\)\\.\\n$'))

        // The record says that every name is linked to life dates, and has both: it passes. With one of them it does not.
        const both = check(filePage(field(box('Ann Example') + box('Ben Example'))), linked([['Ann Example', 1860], ['Ben Example', 1860]]))
        assert.equal(both.status, 0, both.stderr)
        assert.match(check(filePage(field(box('Ann Example') + box('Ben Example'))), linked([['Ann Example', 1860]])).stderr,
            new RegExp(`^${id} pageSays\\.people: the artist field of the fetched page names 2 people in a box of their own `
                + '\\(Ann Example, Ben Example\\) and the record has the life dates of 1 '))

        // A name in plain words has no box and is not counted, and a page without the field has none to count:
        // the collection's box, in a field of its own, is nobody's artist.
        const plain = check(filePage(field('Ann Example; Ben Example')))
        assert.equal(plain.status, 0, plain.stderr)
        assert.match(plain.stdout, counted(1))
        const none = check(filePage(''))
        assert.equal(none.status, 0, none.stderr)
        assert.match(none.stdout, counted(0))
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// The import holds a record to whom a licence asks to be named where the record quotes the page's words "I, the
// copyright holder of this work": the page's author field then has to name the author, or the record says that
// the holder is the account that put the file there, and nothing else on the page may speak against that. The
// import reads no page, so a record could leave those words out and quote the licence's name alone.
// check-fetched.py reads the page: a record with a licence whose fetched page has those words has to quote them.
// Shown on a folder the test makes, with the made-up page of a picture whose holder is an account.
test('a record with a licence is refused when its fetched page states the licence in the copyright holder\'s own words and the record does not quote them', needsPython, () => {
    const folder = mkdtempSync(join(tmpdir(), 'plates-holder-'))
    try {
        const id = LICENSED_ID
        const record = { ...structuredClone(BY_ACCOUNT_RECORD), picture: { bytes: 1, sha256: '0'.repeat(64) } }
        const HOLDER = 'I, the copyright holder of this work, hereby publish it under the following license:'
        const NAMED = 'Creative Commons Attribution-Share Alike 4.0 International'
        assert.deepEqual(record.read.licence.map(entry => entry.words), [`${HOLDER} ${NAMED}`], 'the made-up record quotes the holder\'s words')
        const others = Object.entries(record.read).filter(([name]) => name !== 'licence').flatMap(([, entries]) => entries.map(entry => entry.words))
        const pageOf = licensing => Buffer.from(`<!DOCTYPE html><html><body><p>${others.join('</p><p>')}</p><div class="licensing">${licensing}</div></body></html>`)
        // As such a page writes it: the words broken over elements and lines.
        const spoken = pageOf(`<p>I, the copyright holder\n of this work, hereby publish it under the following license:</p><p>${NAMED}</p>`)
        const tagged = pageOf(`<p>This file is licensed under the ${NAMED} license.</p>`)
        const rendition = Buffer.from('the rendition of a picture, for this test')
        mkdirSync(join(folder, 'files'))
        writeFileSync(join(folder, 'files/rendition'), rendition)
        const check = (page, change = () => {}) => {
            writeFileSync(join(folder, 'files/page'), page)
            const changed = structuredClone(record)
            changed.fetched.page.sha256 = sha256(page)
            changed.fetched.rendition.sha256 = sha256(rendition)
            change(changed)
            const row = (what, file, data) => [id, what, changed.fetched[file].address, '2026-12-09T00:00:00Z', data.length, sha256(data)].join('\t')
            writeFileSync(join(folder, 'fetched.tsv'), ['card_id\twhat\taddress\tlog_time_utc\tbytes\tsha256',
                row('rendition', 'rendition', rendition), row('page', 'page', page), ''].join('\n'))
            writeFileSync(join(folder, 'records.json'), JSON.stringify({ plates: { [id]: changed } }))
            writeFileSync(join(folder, 'decisions.json'), JSON.stringify({ held: {} }))
            return spawnSync(python, ['scripts/plates/check-fetched.py', join(folder, 'files'), '--records', join(folder, 'records.json'),
                '--decisions', join(folder, 'decisions.json'), '--table', join(folder, 'fetched.tsv')], { cwd: root, encoding: 'utf8' })
        }
        const nameAlone = changed => { changed.read.licence = [{ field: 'Licensing', words: NAMED }] }

        // The record quotes the holder's words, as the made-up record does: it passes, and the page was read for them.
        const quoted = check(spoken)
        assert.equal(quoted.status, 0, quoted.stderr)
        assert.match(quoted.stdout, /1 pages of plates under a licence were read for the words of a copyright holder's own licence, and the 1 that have them are quoted with them\./)

        // The page has the words and the record quotes the licence's name alone: refused, by the field's name.
        const dodged = check(spoken, nameAlone)
        assert.notEqual(dodged.status, 0, 'a licence in the holder\'s own words went unquoted')
        assert.match(dodged.stderr, new RegExp(`^${id} read\\.licence: the fetched page states its licence in the words "I, the copyright holder of this work", `
            + 'and the record does not quote them\\. .*\\n1 problem\\(s\\)\\.\\n$'))

        // A page that states the licence without those words asks for no such quote.
        const plain = check(tagged, changed => { changed.read.licence = [{ field: 'Licensing', words: `This file is licensed under the ${NAMED} license.` }] })
        assert.equal(plain.status, 0, plain.stderr)
        assert.match(plain.stdout, /1 pages of plates under a licence were read for the words of a copyright holder's own licence, and the 0 that have them are quoted with them\./)

        // A record without a licence is not asked: its plate rests on a ground or is held back.
        const unlicensed = check(spoken, changed => { delete changed.licence; nameAlone(changed) })
        assert.equal(unlicensed.status, 0, unlicensed.stderr)
        assert.match(unlicensed.stdout, /0 pages of plates under a licence were read/)
    } finally {
        rmSync(folder, { recursive: true, force: true })
    }
})

// The READMEs and the project notes say how many plates the pack holds and how many are held
// back, and for which reason. Those numbers are typed there, so they are held to the records
// here: a plate added, held back or brought back fails until the texts say so.
// A plate whose source states no rights stands on its year and on nothing the source says, so the year of its ground
// is one that was read and quoted under "read.date", never one that somebody typed. It is quoted from the plate itself;
// or (answered on 13 December 2026) from a field of the Internet Archive's record of the plate's own scanned volume: an
// entry with its "field" and with neither "on" nor "in", which check-fetched.py finds in the record that is the plate's
// own row of the fetch table. Then no entry read on the plate may hold a later year. A year quoted from another text
// (an entry with "in"), or from a page that is not the record of the volume the leaf is of, carries no such plate.
const noRightsYearProblems = (id, plate) => {
    const year = String(plate.evidence.latest)
    const dates = plate.read.date ?? []
    const onThePlate = dates.filter(entry => entry.on === 'plate')
    if (onThePlate.some(entry => entry.words.includes(year))) return []
    const volume = plate.fetched?.page?.address.match(/^https:\/\/archive\.org\/metadata\/([^/?#]+)$/)?.[1]
    const ofItsOwnScan = volume !== undefined && plate.scan?.page?.startsWith(`https://archive.org/details/${volume}/`)
    const ofTheRecord = dates.filter(entry => entry.field !== undefined && entry.on === undefined && entry.in === undefined && entry.words.includes(year))
    if (!ofItsOwnScan || ofTheRecord.length === 0)
        return [`${id}: the source states no rights, and the record does not quote the year of its ground from the plate itself or from the record of its own scanned volume`]
    const later = onThePlate.flatMap(entry => [...entry.words.matchAll(/(?<!\d)\d{4}(?!\d)/g)].map(([read]) => Number(read))).filter(read => read > plate.evidence.latest)
    return later.length === 0 ? []
        : [`${id}: the source states no rights, and the plate itself bears a later year (${later.join(', ')}) than the year of its ground, which the record of its scanned volume gives`]
}

test('the numbers the READMEs and the project notes give for the pack are the records\' numbers', () => {
    const hummingbirds = Object.keys(plates).filter(id => Number(id) >= 2000).length
    const total = Object.keys(plates).length
    const why = pattern => Object.values(held).filter(entry => pattern.test(entry.why)).length
    const readme = read('scripts/plates/README.md').replace(/\s+/g, ' ')
    const licensed = Object.values(manifest).filter(credit => credit.licence)
    const under = title => licensed.filter(credit => titleOf(credit.licence) === title).length
    const underShareAlike = licensed.filter(credit => credit.licence.name === 'CC BY-SA').length
    const said = readme.match(/The pack holds (\d+) plates: (\d+) birds and (\d+) hummingbirds; (\d+) are files of Wikimedia Commons and (\d+) are leaves of books at the Internet Archive\. The scans of (\d+) of them are under a licence that asks for credit, (\d+) under CC BY 2\.0 and (\d+) under a ShareAlike licence, and their credits name it\. (\d+) picture files of the pack are offered under a ShareAlike licence\. (\d+) of the leaves were cut with their painted scene left out, and their credits say that they were edited\. (\d+) more have a record and are held back: ([^.]*)\. (\d+) credits name who the scan comes from\./)
    assert.ok(said, 'scripts/plates/README.md no longer has the paragraph with the pack\'s numbers')
    const from = source => Object.values(plates).filter(plate => plate.source.name === source).length
    assert.deepEqual([...said.slice(1, 12), said[13]].map(Number), [
        total, total - hummingbirds, hummingbirds, from(COMMONS), from(ARCHIVE),
        licensed.length, under('CC BY 2.0'), underShareAlike, shareAlikeFiles(plates).length, scenesLeftOut.length, Object.keys(held).length,
        Object.values(manifest).filter(credit => credit.scan).length,
    ], 'scripts/plates/README.md')
    // Why they are held back: a clause for each reason that holds a plate back today, with its number, and none for a
    // reason that holds none. The clauses' numbers are every held plate.
    const README_CLAUSES = [
        [NOT_THE_SCAN, 'whose file was changed after the scan was made'], [COPYRIGHT_NOTICE, 'whose file carries a copyright notice'],
        [/^The page states a licence that asks for credit, and the record does not hold the credit yet:/, 'whose page states a licence that its record does not credit yet'],
        [/^The plate shows another bird than the card's\./, 'whose page says that the plate shows another bird'],
        [/^The cut loses the bird\./, 'whose cut loses a pale bird with the paper'],
        [SCENE_KEPT, 'whose bird cannot be taken out of its painted scene whole'],
        [SCENE_WAITS, 'whose cut with the painted scene left out is not in the pack yet'],
        [LOOKED_AT_AGAIN, 'held to be looked at again'],
    ]
    assert.equal(said[12], heldCounts(README_CLAUSES), 'scripts/plates/README.md, why plates are held back: a clause for each reason that holds a plate back, and for no other')
    assert.equal(README_CLAUSES.reduce((sum, [reason]) => sum + why(reason), 0), Object.keys(held).length, 'a plate that is held back for a reason the paragraph has no clause for')
    {
        // And it can fail, both ways: a reason that lost its last plate keeps no clause, and a plate brings its clause.
        const [id] = Object.keys(held).filter(key => COPYRIGHT_NOTICE.test(held[key].why))
        const withoutNotices = Object.fromEntries(Object.entries(held).filter(([, entry]) => !COPYRIGHT_NOTICE.test(entry.why)))
        assert.ok(!heldCounts(README_CLAUSES, withoutNotices).includes('whose file carries a copyright notice'))
        if (id) assert.match(heldCounts(README_CLAUSES, { ...withoutNotices, [id]: held[id] }), /(?:^|, (?:and )?)1 whose file carries a copyright notice(?:,|$)/)
        assert.equal(heldCounts(README_CLAUSES, { 1: { why: 'The cut loses the bird. For this test.' } }), '1 whose cut loses a pale bird with the paper')
        assert.equal(heldCounts(README_CLAUSES, {}), '')
    }
    assert.equal(licensed.length, under('CC BY 2.0') + underShareAlike, 'a licence the paragraph does not count')
    // The guide's list of the reasons, between its two marks: an item for each reason that holds a plate back today, in
    // this order, and none for a reason that holds none. Each item begins with the reason in bold.
    const GUIDE_REASONS = [
        [NOT_THE_SCAN, 'The file was changed after the scan was made'], [COPYRIGHT_NOTICE, 'The file carries a copyright notice in its embedded data'],
        [/^The page states a licence that asks for credit, and the record does not hold the credit yet:/, 'The page states a licence that the record does not credit yet'],
        [/^The plate shows another bird than the card's\./, 'The page says that the plate shows another bird than the card\'s'],
        [/^The cut loses the bird\./, 'The cut loses a pale bird with the paper'],
        [SCENE_KEPT, 'The bird cannot be taken out of its painted scene whole'],
        [SCENE_WAITS, 'The cut that leaves its painted scene out is not in the pack yet'],
        [LOOKED_AT_AGAIN, 'The plate is to be looked at again'],
    ]
    const guideList = read('scripts/plates/README.md').match(/<!-- held -->\n([^]*?)\n<!-- \/held -->/)?.[1]
    assert.ok(guideList !== undefined, 'scripts/plates/README.md no longer has the list of the reasons a plate is held back for, between its marks')
    assert.deepEqual([...guideList.matchAll(/^- \*\*([^*]+)\*\*/gm)].map(([, reason]) => reason), GUIDE_REASONS.filter(([reason]) => why(reason) > 0).map(([, words]) => words),
        'scripts/plates/README.md, the reasons a plate is held back for today: an item for each that holds a plate back, and for no other')
    assert.equal(GUIDE_REASONS.reduce((sum, [reason]) => sum + why(reason), 0), Object.keys(held).length)
    // Both texts say where the page of a file that was changed says so: in its file history, and for one plate in its
    // field "Other versions". The words follow the plates that are held back for it, and go with the last of them.
    const changedHeld = Object.keys(held).filter(id => NOT_THE_SCAN.test(held[id].why))
    const otherVersions = changedHeld.filter(id => held[id].why.includes('"Other versions" field'))
    assert.ok(otherVersions.length <= 1, 'more than one plate is held back for what its page says in "Other versions": the two texts name one card')
    const whereItSays = (card = otherVersions[0]) => changedHeld.length === 0 ? null
        : otherVersions.length === 0 ? 'the page says so, in its file history'
            : otherVersions.length === changedHeld.length ? `the page says so, for card ${card}, in its "Other versions" field`
                : `the page says so, in its file history or, for card ${card}, in its "Other versions" field`
    const saidWhere = readme.match(/\*\*The file was changed after the scan was made\*\* \((the page says so, [^()]*)\)/)?.[1] ?? null
    assert.equal(saidWhere, whereItSays(), 'scripts/plates/README.md, where the page of a file that was changed says so')
    // The grounds, counted the same way: the README's table of grounds gives a number for each.
    for (const ground of GROUNDS) {
        const row = readme.match(new RegExp(`\\| \`${ground}\` \\|[^|]*\\| (\\d+) \\|`))
        assert.ok(row, `scripts/plates/README.md has no row for the ground ${ground} with its number of plates`)
        assert.equal(Number(row[1]), Object.values(plates).filter(plate => plate.ground === ground).length, `scripts/plates/README.md, ${ground}`)
    }

    const front = read(PLATES_PAGE).match(/The (\d+) plates are in the public domain; the scans of (\d+) of them are also under a Creative Commons licence.* A further (\d+) plates have a record and are held back,/)
    assert.ok(front, `${PLATES_PAGE} no longer has the sentences with the pack's numbers`)
    assert.deepEqual(front.slice(1).map(Number), [total, licensed.length, Object.keys(held).length], PLATES_PAGE)
    // The same paragraph says on which days the files were fetched: the first and the last day of the fetch table.
    // It said "from 4 to 9 December" while the table had rows of 10 December, because nothing held it.
    const fetchedFrom = read(PLATES_PAGE).match(/were fetched from (\d+) to (\d+) December 2026,/)
    assert.ok(fetchedFrom, `${PLATES_PAGE} no longer says on which days the files were fetched`)
    const fetchedOn = table.map(row => row.log_time_utc.slice(0, 10)).sort()
    assert.deepEqual(fetchedFrom.slice(1).map(day => `2026-12-${day.padStart(2, '0')}`), [fetchedOn[0], fetchedOn.at(-1)],
        `${PLATES_PAGE}: the days on which the files were fetched are the first and the last day of scripts/plates/fetched.tsv`)

    const megabytes = (ids.reduce((sum, id) => sum + fileOf(plates[id]).bytes, 0) / 1e6).toFixed(1)
    const notes = read('CLAUDE.md').replace(/\s+/g, ' ')
    const noted = notes.match(/(\d+) public-domain plates from old bird books \((\d+) birds, (\d+) hummingbirds\) in `assets\/cards\/birds-plates\/<id>\.webp`, ([\d.]+) MB/)
    assert.ok(noted, 'CLAUDE.md no longer has the sentence with the pack\'s numbers')
    assert.deepEqual(noted.slice(1), [total, total - hummingbirds, hummingbirds].map(String).concat(megabytes), 'CLAUDE.md')
    const more = notes.match(/The scans of (\d+) of them are under a licence that asks for credit, which their credits name .*? Another (\d+) plates have a record and are held back/)
    assert.ok(more, 'CLAUDE.md no longer has the sentences with the numbers of licensed and of held plates')
    assert.deepEqual(more.slice(1).map(Number), [licensed.length, Object.keys(held).length], 'CLAUDE.md')
    // And how many of the site's bird and hummingbird cards that is, which the front README and the notes say as a share.
    const cards = json('src/assets/data/master.json').length + json('src/assets/data/hummingbirds.json').length
    const share = `${total} of the ${cards} bird and hummingbird cards (${(100 * total / cards).toFixed(1)}%)`
    for (const path of ['README.md', 'CLAUDE.md'])
        assert.ok(read(path).replace(/\s+/g, ' ').includes(share), `${path} does not say "${share}"`)
    const heldNote = notes.match(/Another (\d+) plates have a record and are held back/)
    assert.equal(Number(heldNote?.[1]), Object.keys(held).length, 'CLAUDE.md: the plates that are held back')

    // The other numbers of that section, each counted here as its sentence means it. Which way a card
    // faces is read as the beak filter reads it: a card with two birds that face left faces left, and a
    // card that faces neither way is opposite to no plate. The survey read the plates it picked, which
    // are the plates whose record has its reading. Some of the numbers are written as a word ("six
    // plates have it"), which is read as its number. A string is the same as the English one in the
    // languages whose translations (strings.json) bring no text for it.
    const side = faces => /^L+$/.test(faces) ? 'L' : /^R+$/.test(faces) ? 'R' : null
    const credits = Object.values(manifest)
    const readings = Object.values(plates).filter(plate => plate.plateFaces !== undefined)
    const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
        'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
    const number = typed => /^\d+$/.test(typed) ? Number(typed) : WORDS.indexOf(typed.toLowerCase())
    const scannedBy = name => credits.filter(credit => credit.scan === name).length
    const worker = json('ngsw-config.json').dataGroups.find(group => group.name === 'plates').cacheConfig
    const sameAsEnglish = string => Object.entries(listed.translations).filter(([language, texts]) => language !== 'about' && !texts[string]).length
    // The plates that are held back for the licence their page states, by the two reasons the held list gives.
    const heldFor = reason => Object.keys(held).filter(id => reason.test(held[id].why))
    const uncredited = heldFor(/^The page states a licence that asks for credit, and the record does not hold the credit yet:/)
    const shareAlike = Object.keys(held).filter(id => /^CC-BY-SA-/.test(held[id].licence ?? ''))
    // A plate under a licence "came in this way" where its record quotes the page's Flickr review for the licence and
    // its credit names the library under CC BY 2.0.
    const fromFlickr = Object.keys(plates).filter(id => plates[id].licence && titleOf(plates[id].licence) === 'CC BY 2.0'
        && plates[id].licence.author === 'Biodiversity Heritage Library' && plates[id].read.licence.some(entry => entry.field === 'Flickr review'))
    // The plates that are held back until the cut that leaves their painted scene out is brought in, and the painted
    // scenes that were skipped, by the reason their row begins with.
    const sceneWaits = heldFor(SCENE_WAITS)
    const HAS_PLATE = /^The bird has a plate already/
    const skippedFor = fits => scenes.filter(row => row.state === 'skipped' && fits(row)).length
    // The files that were found later by the bird's name, for birds that had no plate: every file of Wikimedia Commons
    // outside the first import but one, the wider scan of a plate that was in it (the American Bittern's), which is
    // held to the same rules and was cut a day later.
    const forBirdsWithoutAPlate = foundByName.filter(id => id !== WIDER_SCAN)
    assert.equal(forBirdsWithoutAPlate.length, foundByName.length - 1, 'the wider scan of a plate of the first import has no record of a file of Wikimedia Commons')
    // The pictures of the first nineteen of them were cut on 5 Dec 2026. The files that came after them, for plates
    // that enter the pack edited after the cut or are held back from the start, were cut on 7 Dec: no field of a
    // record holds the day of its cut, so those are named above, and a file that is added later is added to that list
    // or gets a day of its own in the sentence.
    assert.deepEqual(difference(CUT_ON_7_DECEMBER, forBirdsWithoutAPlate), [], 'a plate cut on 7 December that is no file found by the bird\'s name')
    assert.deepEqual(difference(CUT_ON_9_DECEMBER, forBirdsWithoutAPlate), [], 'a plate cut on 9 December that is no file found by the bird\'s name')
    assert.deepEqual(difference(CUT_ON_10_DECEMBER, forBirdsWithoutAPlate), [], 'a plate cut on 10 December that is no file found by the bird\'s name')
    assert.deepEqual(difference(CUT_ON_10_DECEMBER_WITH_A_NAMED_FAULT, forBirdsWithoutAPlate), [], 'a plate cut on 10 December whose row names a fault that stays, and that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_11_DECEMBER, forBirdsWithoutAPlate), [], 'a plate cut on 11 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_FROM_CARD_465, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_10_DECEMBER_CARDS_354_562_649, forBirdsWithoutAPlate), [], 'a plate cut on 10 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARD_37, forBirdsWithoutAPlate), [], 'a plate of card 37 made on 12 December that is no file found by the bird\'s name')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_FROM_CARD_60, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_455, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_610_677, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_230_499, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_38, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_250, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_420_421_469, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_403_407_414_427, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_285_329_342, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CAME_ON_13_DECEMBER, forBirdsWithoutAPlate), [], 'a plate that came on 13 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_222, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_299_523, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_406_674, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_ON_12_DECEMBER_CARDS_372_433_628_637_640_643_661_676_686_705_2001_2007, forBirdsWithoutAPlate), [], 'a plate cut on 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_12_DECEMBER_CARDS_39, forBirdsWithoutAPlate), [], 'a plate cut by 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_12_DECEMBER_CARDS_208, forBirdsWithoutAPlate), [], 'a plate cut by 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_12_DECEMBER_CARDS_210, forBirdsWithoutAPlate), [], 'a plate cut by 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_12_DECEMBER_CARDS_61, forBirdsWithoutAPlate), [], 'a plate cut by 12 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_13_DECEMBER_CARDS_301_307_537, forBirdsWithoutAPlate), [], 'a plate cut by 13 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_14_DECEMBER_CARDS_699, forBirdsWithoutAPlate), [], 'a plate cut by 14 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_14_DECEMBER_CARDS_404, forBirdsWithoutAPlate), [], 'a plate cut by 14 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_14_DECEMBER_CARDS_647, forBirdsWithoutAPlate), [], 'a plate cut by 14 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_14_DECEMBER_CARDS_620, forBirdsWithoutAPlate), [], 'a plate cut by 14 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(CUT_BY_14_DECEMBER_CARDS_481, forBirdsWithoutAPlate), [], 'a plate cut by 14 December that is no file of Wikimedia Commons outside the first import')
    assert.deepEqual(difference(EDITED_ON_11_AND_12_DECEMBER, forBirdsWithoutAPlate), [], 'a plate told under "The plates that were edited on 11 and 12 December 2026" that is no file found by the bird\'s name')
    assert.deepEqual(difference(EDITED_ON_12_DECEMBER, forBirdsWithoutAPlate), [], 'a plate told under "The plate that was edited on 12 December 2026: card 321" that is no file found by the bird\'s name')
    const cutOn5December = difference(forBirdsWithoutAPlate, [...CUT_ON_7_DECEMBER, ...CUT_ON_9_DECEMBER, ...CUT_ON_10_DECEMBER, ...CUT_ON_10_DECEMBER_WITH_A_NAMED_FAULT, ...EDITED_ON_11_AND_12_DECEMBER, ...CUT_ON_11_DECEMBER, ...CUT_ON_12_DECEMBER_FROM_CARD_465, ...CUT_ON_10_DECEMBER_CARDS_354_562_649, ...EDITED_ON_12_DECEMBER, ...CUT_ON_12_DECEMBER_CARD_37, ...CUT_ON_12_DECEMBER_FROM_CARD_60, ...CUT_ON_12_DECEMBER_CARDS_455, ...CUT_ON_12_DECEMBER_CARDS_610_677, ...CUT_ON_12_DECEMBER_CARDS_230_499, ...CUT_BY_12_DECEMBER_CARDS_39, ...CUT_ON_12_DECEMBER_CARDS_38, ...CUT_ON_12_DECEMBER_CARDS_250, ...CUT_ON_12_DECEMBER_CARDS_420_421_469, ...CUT_ON_12_DECEMBER_CARDS_403_407_414_427, ...CUT_ON_12_DECEMBER_CARDS_285_329_342, ...CAME_ON_13_DECEMBER, ...CUT_BY_12_DECEMBER_CARDS_208, ...CUT_BY_12_DECEMBER_CARDS_210, ...CUT_ON_12_DECEMBER_CARDS_222, ...CUT_ON_12_DECEMBER_CARDS_299_523, ...CUT_ON_12_DECEMBER_CARDS_406_674, ...CUT_BY_12_DECEMBER_CARDS_61, ...CUT_ON_12_DECEMBER_CARDS_372_433_628_637_640_643_661_676_686_705_2001_2007, ...CUT_BY_13_DECEMBER_CARDS_301_307_537, ...CUT_BY_14_DECEMBER_CARDS_699, ...CUT_BY_14_DECEMBER_CARDS_404, ...CUT_BY_14_DECEMBER_CARDS_647, ...CUT_BY_14_DECEMBER_CARDS_620, ...CUT_BY_14_DECEMBER_CARDS_481])
    // The files of Wikimedia Commons, renditions and file pages, that the table has of another day than the first.
    const commonsFiles = table.filter(row => ['rendition', 'page'].includes(row.what) && /^https:\/\/(commons|upload)\.wikimedia\.org\//.test(row.address))
    const fetchedLater = commonsFiles.filter(row => !CUT_BY_14_DECEMBER_CARDS_481.includes(row.card_id) && !CUT_BY_14_DECEMBER_CARDS_620.includes(row.card_id) && !CUT_BY_14_DECEMBER_CARDS_647.includes(row.card_id) && !CUT_BY_14_DECEMBER_CARDS_404.includes(row.card_id) && (!CUT_BY_14_DECEMBER_CARDS_699.includes(row.card_id) && !CUT_BY_13_DECEMBER_CARDS_301_307_537.includes(row.card_id) && !CUT_ON_12_DECEMBER_CARDS_372_433_628_637_640_643_661_676_686_705_2001_2007.includes(row.card_id) && (!CUT_BY_12_DECEMBER_CARDS_61.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_406_674.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_299_523.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_222.includes(row.card_id) && (!CUT_BY_12_DECEMBER_CARDS_210.includes(row.card_id) && (!CUT_BY_12_DECEMBER_CARDS_208.includes(row.card_id) && (!CAME_ON_13_DECEMBER.includes(row.card_id) && !CUT_ON_12_DECEMBER_CARDS_285_329_342.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_403_407_414_427.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_420_421_469.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_250.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_38.includes(row.card_id) && (!CUT_BY_12_DECEMBER_CARDS_39.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_230_499.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_610_677.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARDS_455.includes(row.card_id) && (!CUT_ON_12_DECEMBER_FROM_CARD_60.includes(row.card_id) && (!CUT_ON_12_DECEMBER_CARD_37.includes(row.card_id) && (!CUT_ON_10_DECEMBER_CARDS_354_562_649.includes(row.card_id) && (!CUT_ON_12_DECEMBER_FROM_CARD_465.includes(row.card_id) && (!CUT_ON_11_DECEMBER.includes(row.card_id) && (!CUT_ON_10_DECEMBER_WITH_A_NAMED_FAULT.includes(row.card_id) && (!row.log_time_utc.startsWith('2026-12-04T')) && !EDITED_ON_11_AND_12_DECEMBER.includes(row.card_id)))) && !EDITED_ON_12_DECEMBER.includes(row.card_id)))))))))))))))))))))
    // The files of the plates whose pictures were cut by 14 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 9 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards404 = commonsFiles.filter(row => CUT_BY_14_DECEMBER_CARDS_404.includes(row.card_id))
    assert.deepEqual(fetchedForCards404.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-09: Indian Vulture, page', '2026-12-09: Indian Vulture, rendition'],
        'the files of the plates whose pictures were cut by 14 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut by 13 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of the day this list gives.
    const fetchedForCards301And307And537 = commonsFiles.filter(row => CUT_BY_13_DECEMBER_CARDS_301_307_537.includes(row.card_id))
    assert.deepEqual(fetchedForCards301And307And537.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-09: Korimako, rendition', '2026-12-09: Rifleman, rendition', '2026-12-11: Korimako, page', '2026-12-11: Little Pied Cormorant, page',
            '2026-12-11: Rifleman, page', '2026-12-12: Little Pied Cormorant, rendition'],
        'the files of the plates whose pictures were cut by 13 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plate whose picture was made by 14 Dec 2026 and that came in after card 620's are held here, each row with
    // its day, and are left out of the rows above: the file page and the rendition are of 12 Dec 2026.
    const fetchedForCards481 = commonsFiles.filter(row => CUT_BY_14_DECEMBER_CARDS_481.includes(row.card_id))
    assert.deepEqual(fetchedForCards481.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-12: Greater Snow Goose, page', '2026-12-12: Greater Snow Goose, rendition'],
        'the files of the plates whose pictures were cut by 14 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plate whose picture was made by 14 Dec 2026 and that came in after card 647's are held here, each row with
    // its day, and are left out of the rows above: the file page is of 11 Dec 2026 and the rendition of 4 Dec 2026.
    const fetchedForCards620 = commonsFiles.filter(row => CUT_BY_14_DECEMBER_CARDS_620.includes(row.card_id))
    assert.deepEqual(fetchedForCards620.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Cocoi Heron, rendition', '2026-12-11: Cocoi Heron, page'],
        'the files of the plates whose pictures were cut by 14 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were made by 14 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages and their renditions are of 10 Dec 2026.
    const fetchedForCards647 = commonsFiles.filter(row => CUT_BY_14_DECEMBER_CARDS_647.includes(row.card_id))
    assert.deepEqual(fetchedForCards647.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-10: Long-Wattled Umbrellabird, page', '2026-12-10: Long-Wattled Umbrellabird, rendition'],
        'the files of the plates whose pictures were cut by 14 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut by 14 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards699 = commonsFiles.filter(row => CUT_BY_14_DECEMBER_CARDS_699.includes(row.card_id))
    assert.deepEqual(fetchedForCards699.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-05: Variable Seedeater, rendition', '2026-12-11: Variable Seedeater, page'],
        'the files of the plates whose pictures were cut by 14 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026 or of the day this list gives, and a rendition is of that day or of the day this list gives.
    const fetchedForCards372And433And628And637And640And643And661And676And686And705And2001And2007 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_372_433_628_637_640_643_661_676_686_705_2001_2007.includes(row.card_id))
    assert.deepEqual(fetchedForCards372And433And628And637And640And643And661And676And686And705And2001And2007.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Common Myna, rendition', '2026-12-04: Keel-Billed Toucan, rendition', '2026-12-04: Red-Billed Scythebill, rendition', '2026-12-04: Spotted Dove, rendition',
            '2026-12-04: Squirrel Cuckoo, rendition', '2026-12-04: White-Throated Magpie-Jay, rendition', '2026-12-09: Bee Hummingbird, page', '2026-12-09: Bee Hummingbird, rendition',
            '2026-12-09: Common Myna, page', '2026-12-09: Horned Guan, page', '2026-12-09: Horned Guan, rendition', '2026-12-09: Spotted Dove, page',
            '2026-12-09: White-Bellied Woodstar, page', '2026-12-09: White-Bellied Woodstar, rendition', '2026-12-10: Screaming Piha, rendition', '2026-12-11: Keel-Billed Toucan, page',
            '2026-12-11: Limpkin, page', '2026-12-11: Limpkin, rendition', '2026-12-11: Red-Billed Scythebill, page', '2026-12-11: Screaming Piha, page',
            '2026-12-11: Squirrel Cuckoo, page', '2026-12-11: White-Throated Magpie-Jay, page', '2026-12-12: Grassland Sparrow, page', '2026-12-12: Grassland Sparrow, rendition'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut by 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards61 = commonsFiles.filter(row => CUT_BY_12_DECEMBER_CARDS_61.includes(row.card_id))
    assert.deepEqual(fetchedForCards61.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-11: Canvasback, page', '2026-12-11: Canvasback, rendition'],
        'the files of the plates whose pictures were cut by 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 12 Dec 2026, and a rendition is of such a day or of the day this list gives.
    const fetchedForCards406And674 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_406_674.includes(row.card_id))
    assert.deepEqual(fetchedForCards406And674.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-12: Little Egret, page', '2026-12-12: Little Egret, rendition', '2026-12-12: Scarlet Ibis, page', '2026-12-12: Scarlet Ibis, rendition'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are kept out of the
    // rows above: their file pages are of 11 and 12 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards299And523 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_299_523.includes(row.card_id))
    assert.deepEqual(fetchedForCards299And523.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Black Robin, rendition', '2026-12-11: Black Robin, page', '2026-12-12: Kelp Gull, page', '2026-12-12: Kelp Gull, rendition'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 12 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards222 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_222.includes(row.card_id))
    assert.deepEqual(fetchedForCards222.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-12: Snow Bunting, page', '2026-12-12: Snow Bunting, rendition'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut by 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards210 = commonsFiles.filter(row => CUT_BY_12_DECEMBER_CARDS_210.includes(row.card_id))
    assert.deepEqual(fetchedForCards210.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-11: Roseate Spoonbill, page', '2026-12-11: Roseate Spoonbill, rendition'],
        'the files of the plates whose pictures were cut by 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut by 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards208 = commonsFiles.filter(row => CUT_BY_12_DECEMBER_CARDS_208.includes(row.card_id))
    assert.deepEqual(fetchedForCards208.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-11: Ring-Billed Gull, page', '2026-12-11: Ring-Billed Gull, rendition'],
        'the files of the plates whose pictures were cut by 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates that came into the pack on 13 Dec 2026 are held here, each row with its day, and are kept out of the
    // rows above: their file pages are of 9 and 11 Dec 2026, and a rendition is of 4 Dec 2026 or, the Laughing Kookaburra's, of 9 Dec 2026.
    const fetchedForThePlatesOf13December = commonsFiles.filter(row => CAME_ON_13_DECEMBER.includes(row.card_id))
    assert.deepEqual(fetchedForThePlatesOf13December.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Giant Fish Owl, rendition', '2026-12-04: Red-Breasted Meadowlark, rendition', '2026-12-04: Whooper Swan, rendition', '2026-12-09: Laughing Kookaburra, rendition',
            '2026-12-09: Red-Breasted Meadowlark, page', '2026-12-09: Whooper Swan, page', '2026-12-11: Giant Fish Owl, page', '2026-12-11: Laughing Kookaburra, page'],
        'the files of the plates that came into the pack on 13 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are kept out of the
    // rows above: their file pages are of 9 and 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards285And329And342 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_285_329_342.includes(row.card_id))
    assert.deepEqual(fetchedForCards285And329And342.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-09: Red Wattlebird, page', '2026-12-09: Red Wattlebird, rendition', '2026-12-09: Southern Cassowary, page', '2026-12-09: Southern Cassowary, rendition',
            '2026-12-11: Eastern Whipbird, page', '2026-12-11: Eastern Whipbird, rendition'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 4, 11 and 12 Dec 2026, and a rendition is of such a day or of the day this list gives.
    const fetchedForCards403And407And414And427 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_403_407_414_427.includes(row.card_id))
    assert.deepEqual(fetchedForCards403And407And414And427.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Little Grebe, page', '2026-12-05: Plumbeous Redstart, rendition', '2026-12-11: Plumbeous Redstart, page', '2026-12-12: Indian Peafowl, page',
            '2026-12-12: Indian Peafowl, rendition', '2026-12-12: Little Grebe, rendition', '2026-12-12: Sarus Crane, page', '2026-12-12: Sarus Crane, rendition'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 9 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards420And421And469 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_420_421_469.includes(row.card_id))
    assert.deepEqual(fetchedForCards420And421And469.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Red-Wattled Lapwing, rendition', '2026-12-04: Steppe Eagle, rendition', '2026-12-09: Red-Wattled Lapwing, page', '2026-12-09: Rhinoceros Auklet, page', '2026-12-09: Rhinoceros Auklet, rendition', '2026-12-09: Steppe Eagle, page'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are not among the
    // rows above: their file pages are of 12 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards250 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_250.includes(row.card_id))
    assert.deepEqual(fetchedForCards250.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-11: Whooping Crane, rendition', '2026-12-12: Whooping Crane, page'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 12 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards38 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_38.includes(row.card_id))
    assert.deepEqual(fetchedForCards38.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-12: Black-Headed Gull, page', '2026-12-12: Black-Headed Gull, rendition'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut by 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards39 = commonsFiles.filter(row => CUT_BY_12_DECEMBER_CARDS_39.includes(row.card_id))
    assert.deepEqual(fetchedForCards39.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-09: Black-Necked Stilt, rendition', '2026-12-11: Black-Necked Stilt, page'],
        'the files of the plates whose pictures were cut by 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are not among the
    // rows above: their file pages are of 12 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards230And499 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_230_499.includes(row.card_id))
    assert.deepEqual(fetchedForCards230And499.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Squacco Heron, rendition', '2026-12-11: Black-Necked Grebe, rendition', '2026-12-12: Black-Necked Grebe, page', '2026-12-12: Squacco Heron, page'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards610And677 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_610_677.includes(row.card_id))
    assert.deepEqual(fetchedForCards610And677.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Shiny Cowbird, rendition', '2026-12-11: Blue-Black Grassquit, page', '2026-12-11: Blue-Black Grassquit, rendition', '2026-12-11: Shiny Cowbird, page'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 9 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards455 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARDS_455.includes(row.card_id))
    assert.deepEqual(fetchedForCards455.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-05: Daurian Jackdaw, rendition', '2026-12-09: Daurian Jackdaw, page'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are not among the
    // rows above: their file pages are of 11 Dec 2026 or of the day this list gives, and a rendition is of that day or of the day this list gives.
    const fetchedForThePlatesCutOn12DecemberFromCard60 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_FROM_CARD_60.includes(row.card_id))
    assert.deepEqual(fetchedForThePlatesCutOn12DecemberFromCard60.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-11: Canada Goose, page', '2026-12-11: Canada Goose, rendition', '2026-12-12: Pied-Billed Grebe, page', '2026-12-12: Pied-Billed Grebe, rendition'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The rows of the file whose picture was made on 12 Dec 2026 are held here, each with its day, and are left out of the rows
    // above: file page and rendition are of 12 Dec 2026.
    const fetchedOfCard37CutOn12December = commonsFiles.filter(row => CUT_ON_12_DECEMBER_CARD_37.includes(row.card_id))
    assert.deepEqual(fetchedOfCard37CutOn12December.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-12: Black-Crowned Night-Heron, page', '2026-12-12: Black-Crowned Night-Heron, rendition'],
        'the file whose picture was made on 12 December: these are the rows the fetch table has of it, each with its day')
    // The files told under "The plate that was edited on 12 December 2026: card 321": what the table has of them that is not of 4 December is of 11 December, and of no other day.
    const filesOfEditedOn12December = commonsFiles.filter(row => EDITED_ON_12_DECEMBER.includes(row.card_id) && !row.log_time_utc.startsWith('2026-12-04T'))
    assert.deepEqual(filesOfEditedOn12December.filter(row => !/^2026-12-(?:11)T/.test(row.log_time_utc)).map(row => row.address), [],
        'a file of a plate told under "The plate that was edited on 12 December 2026: card 321" that is of another day than 4 December or 11 December')
    // The files of the plates whose pictures were cut on 10 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 9 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForCards354And562And649 = commonsFiles.filter(row => CUT_ON_10_DECEMBER_CARDS_354_562_649.includes(row.card_id))
    assert.deepEqual(fetchedForCards354And562And649.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: White-Breasted Woodswallow, rendition', '2026-12-05: Marsh Seedeater, rendition', '2026-12-09: Marsh Seedeater, page', '2026-12-09: Ruddy Turnstone, page',
            '2026-12-09: White-Breasted Woodswallow, page', '2026-12-10: Ruddy Turnstone, rendition'],
        'the files of the plates whose pictures were cut on 10 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 12 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForThePlatesCutOn12DecemberFromCard465 = commonsFiles.filter(row => CUT_ON_12_DECEMBER_FROM_CARD_465.includes(row.card_id))
    assert.deepEqual(fetchedForThePlatesCutOn12DecemberFromCard465.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-09: Blue-Grey Tanager, rendition', '2026-12-10: Nicobar Pigeon, rendition', '2026-12-11: Blue-Grey Tanager, page', '2026-12-11: Nicobar Pigeon, page'],
        'the files of the plates whose pictures were cut on 12 December: these are the rows the fetch table has of them, each with its day')
    // The files of the plates whose pictures were cut on 11 Dec 2026 are held here, each row with its day, and are left out of the
    // rows above: their file pages are of 11 Dec 2026, and a rendition is of that day or of the day this list gives.
    const fetchedForThePlatesCutOn11December = commonsFiles.filter(row => CUT_ON_11_DECEMBER.includes(row.card_id))
    assert.deepEqual(fetchedForThePlatesCutOn11December.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Little Tinamou, rendition', '2026-12-11: Little Tinamou, page'],
        'the files of the plates whose pictures were cut on 11 December: these are the rows the fetch table has of them, each with its day')
    // The files told under "The plates that were edited on 11 and 12 December 2026": what the table has of them that is not of 4 December is of 5 and 11 December, and of no other day.
    const filesOfEditedOn11And12December = commonsFiles.filter(row => EDITED_ON_11_AND_12_DECEMBER.includes(row.card_id) && !row.log_time_utc.startsWith('2026-12-04T'))
    assert.deepEqual(filesOfEditedOn11And12December.filter(row => !/^2026-12-(?:05|11)T/.test(row.log_time_utc)).map(row => row.address), [],
        'a file of a plate told under "The plates that were edited on 11 and 12 December 2026" that is of another day than 4 December or 5 and 11 December')
    // The files of the plates whose pictures were cut on 10 Dec 2026 and whose rows name a fault that stays are held here, each row with its
    // day, and are left out of the rows above: their file pages are of 9 Dec 2026, and a rendition is of the day this list gives.
    const fetchedForThePlatesCutOn10DecemberWithANamedFault = commonsFiles.filter(row => CUT_ON_10_DECEMBER_WITH_A_NAMED_FAULT.includes(row.card_id))
    assert.deepEqual(fetchedForThePlatesCutOn10DecemberWithANamedFault.map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-04: Baya Weaver, rendition', '2026-12-04: Masked Lapwing, rendition', '2026-12-04: Rufous-Collared Sparrow, rendition', '2026-12-09: Baya Weaver, page',
            '2026-12-09: Chiloé Wigeon, page', '2026-12-09: Masked Lapwing, page', '2026-12-09: Rufous-Collared Sparrow, page', '2026-12-09: Spoon-Billed Sandpiper, page',
            '2026-12-10: Chiloé Wigeon, rendition', '2026-12-10: Spoon-Billed Sandpiper, rendition'],
        'the files of the plates whose pictures were cut on 10 December and whose rows name a fault that stays: these are the rows the fetch table has of them, each with its day')
    // Of 5 December; of the files that came into the pack on 9 December, whose file pages are of that day; and of 9 and
    // 10 December: the third are files of the plates that came on the 10th and of no other.
    const fetchedOn5 = fetchedLater.filter(row => row.log_time_utc.startsWith('2026-12-05T'))
    const fetchedForThe9th = fetchedLater.filter(row => CUT_ON_9_DECEMBER.includes(row.card_id))
    assert.deepEqual(fetchedForThe9th.filter(row => row.what !== 'page' || !row.log_time_utc.startsWith('2026-12-09T')).map(row => row.address), [],
        'a file of a plate that came on 9 December that is of another day than 4 December and is no file page of 9 December')
    const fetchedForThe10th = fetchedLater.filter(row => !fetchedOn5.includes(row) && !fetchedForThe9th.includes(row))
    assert.deepEqual(fetchedForThe10th.filter(row => !CUT_ON_10_DECEMBER.includes(row.card_id) || !/^2026-12-(?:09|10)T/.test(row.log_time_utc)).map(row => row.address), [],
        'a file of Wikimedia Commons of another day than 4 or 5 December that is not of a plate that came on 9 or 10 December, or not of 9 or 10 December')
    // The days of December 2026 on which the files of the Internet Archive were fetched, in their order.
    const archiveFiles = table.filter(row => /^https:\/\/(?:[a-z0-9]+\.)*archive\.org\//.test(row.address))
    assert.deepEqual(archiveFiles.filter(row => !row.log_time_utc.startsWith('2026-12-')).map(row => row.address), [], 'a file of the Internet Archive of another month')
    const archiveDays = [...new Set(archiveFiles.map(row => Number(row.log_time_utc.slice(8, 10))))].sort((a, b) => a - b)
    // Why plates are held back, as the notes count it: each reason with what the notes say in brackets after it and the
    // cards they name there. The words of the first follow where the pages of those plates say it (whereItSays, above).
    const escaped = words => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    assert.ok(uncredited.length <= 1 && sceneWaits.length <= 1, 'the notes name one card in the brackets of these two reasons')
    const anotherBird = Object.keys(held).filter(id => /^The plate shows another bird than the card's\./.test(held[id].why))
    const noteClauses = [
        [changedHeld.length, `whose file was changed after the scan was made \\(${escaped(whereItSays('CARD') ?? '').replace('CARD', '(\\d+)')}\\)`, otherVersions.map(Number)],
        [why(COPYRIGHT_NOTICE), 'whose file carries a copyright notice in its embedded data \\([^)]*\\)', []],
        [uncredited.length, 'whose page states a licence that asks for credit while its record does not hold the credit yet \\([^()]*, card (\\d+), [^()]*\\)', uncredited.map(Number)],
        // Each plate that is held back for it is named in brackets of its own, with what its page says: the brackets
        // follow the held list, so a plate that comes into the pack takes its brackets with it.
        [anotherBird.length, `whose page says that the plate shows another bird than the card's ${anotherBird.map(id => `\\(the ${escaped(held[id].bird)}'s, card ${id}[:,] .*?\\)`).join(' and ')}`, []],
        [why(/^The cut loses the bird\./), 'whose cut loses a pale bird with the paper', []],
        [why(SCENE_KEPT), 'whose bird cannot be taken out of its painted scene whole', []],
        [sceneWaits.length, 'whose cut with the painted scene left out is not in the pack yet \\([^()]*, card (\\d+)\\)', sceneWaits.map(Number)],
        [why(LOOKED_AT_AGAIN), 'held to be looked at again', []],
    ].filter(([count]) => count > 0)
    assert.equal(noteClauses.reduce((sum, [count]) => sum + count, 0), Object.keys(held).length, 'a plate that is held back for a reason the notes have no clause for')
    const sentences = [
        ['where the plates come from', /(\d+) are files of Wikimedia Commons and (\d+) are leaves of books at the Internet Archive \(/,
            [from(COMMONS), from(ARCHIVE)]],
        ['how many credits show no work', /artist · work · year \((\d+) of the (\d+) show no work,/,
            [credits.filter(credit => !credit.work).length, total]],
        ['how many credits name who the scan comes from', /\(`scan` in `plates\.json`, (\d+) of the (\d+)\)/,
            [credits.filter(credit => credit.scan).length, total]],
        ['which way the survey read the plates', /it calls (\d+) of the (\d+) plates it read opposite to the printed card and (\d+) unclear,/, [
            readings.filter(plate => side(plate.plateFaces) && side(plate.printedFaces) && side(plate.plateFaces) !== side(plate.printedFaces)).length,
            readings.length,
            readings.filter(plate => plate.plateFaces === 'U').length,
        ]],
        ['how many plates from Wikimedia Commons the survey picked and how many were found later',
            /(\d+) of the plates from Wikimedia Commons that have a record were picked by the plate survey [^.]*\. The other (\d+) were found later by the bird's name,/,
            [FIRST_IMPORT.length, forBirdsWithoutAPlate.length]],
        ['how many plates the first import had', /proves with it that the (\d+) plates of that import gave the hash the test held before,/,
            [FIRST_IMPORT_WAS.plates]],
        ['how many versions the file of Pesquet\'s Parrot has', /Pesquet's Parrot's file \(card (\d+)\) has (\w+),/,
            Object.keys(everything).filter(id => everything[id].bird === 'Pesquet\'s Parrot').flatMap(id => [Number(id), everything[id].pageSays.versions])],
        ['how many files found by the bird\'s name were cut with one of the cutter\'s numbers set',
            /for (\w+) of the files found by the bird's name, one of the cutter's own numbers \(`threshold`[^)]*`holeArea`/,
            [foundByName.filter(id => ['threshold', 'holeArea'].some(setting => setting in (everything[id].cut ?? {}))).length]],
        ['on which day the files of Wikimedia Commons were fetched', new RegExp('were fetched on 4 December 2026 '
            + '\\((\\w+) files on 5 December: the Red Avadavat\'s rendition, the file page and the rendition of the American Bittern\'s wider scan, '
            + 'and of the files found after the first nineteen [^()]*; and on 9 December the file pages of the (\\d+) files that came into the pack that day[^();]*; '
            + '(\\w+) files on 9 and 10 December, of the (\\w+) plates that came on the 10th'
            + '; (\\w+) file pages? on 9 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 10 December and whose rows? names? a fault that stays[^()]*'
            + '; (\\w+) files on 5 and 11 December, of the (\\w+) plates told under "The plates that were edited on 11 and 12 December 2026" in the folder\'s README'
            + '; (\\w+) file pages? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 11 December[^()]*'
            + '; (\\w+) file pages? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 9 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 10 December[^()]*'
            + '; (\\w+) files on 11 December, of the (\\w+) plate told under "The plate that was edited on 12 December 2026: card 321" in the folder\'s README'
            + '; (\\w+) file pages? and (\\w+) renditions? on 12 December, of the (\\w+) files? whose pictures? (?:was|were) made on 12 December, the Black-Crowned Night-Heron\'s'
            + '; (\\w+) file pages? on 11 December and (\\w+) renditions? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 9 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 11 December and (\\w+) renditions? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 12 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December, whose other (\\w+) files? (?:is|are) of 4 December[^()]*'
            + '; (\\w+) file pages? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 12 December[^()]*'
            + '; (\\w+) file pages? on 12 December and (\\w+) renditions? on 12 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 12 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 9 December and (\\w+) renditions? on 9 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 12 December and (\\w+) renditions? on 12 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 9 December and (\\w+) renditions? on 9 December, (\\w+) file pages? on 11 December and (\\w+) renditions? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 9 December and (\\w+) file pages? on 11 December, of the (\\w+) plates? that came into the pack on 13 December, whose other (\\w+) files? (?:is|are) of 4 December[^()]*'
            + '; (\\w+) file pages? on 11 December and (\\w+) renditions? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 12 December[^()]*'
            + '; (\\w+) file pages? on 11 December and (\\w+) renditions? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 12 December[^()]*'
            + '; (\\w+) file pages? on 12 December and (\\w+) renditions? on 12 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 11 December, (\\w+) file pages? on 12 December and (\\w+) renditions? on 12 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 12 December and (\\w+) renditions? on 12 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 11 December and (\\w+) renditions? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 12 December[^()]*'
            + '; (\\w+) file pages? on 11 December and (\\w+) renditions? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut on 12 December[^()]*'
            + '; (\\w+) file pages? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 13 December[^()]*'
            + '; (\\w+) file pages? on 11 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 14 December[^()]*'
            + '; (\\w+) file pages? on 9 December and (\\w+) renditions? on 9 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 14 December[^()]*'
            + '; (\\w+) file pages? on 10 December and (\\w+) renditions? on 10 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 14 December[^()]*'
            + '; (\\w+) file pages? on 11 December and (\\w+) renditions? on 4 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 14 December[^()]*'
            + '; (\\w+) file pages? on 12 December and (\\w+) renditions? on 12 December, of the (\\w+) plates? whose pictures? (?:was|were) cut by 14 December[^()]*\\),'),
            [fetchedOn5.length, fetchedForThe9th.length, fetchedForThe10th.length, CUT_ON_10_DECEMBER.length,
                fetchedForThePlatesCutOn10DecemberWithANamedFault.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-09T')).length, CUT_ON_10_DECEMBER_WITH_A_NAMED_FAULT.length,
                filesOfEditedOn11And12December.length, EDITED_ON_11_AND_12_DECEMBER.length,
                fetchedForThePlatesCutOn11December.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_ON_11_DECEMBER.length,
                fetchedForThePlatesCutOn12DecemberFromCard465.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_ON_12_DECEMBER_FROM_CARD_465.length,
                fetchedForCards354And562And649.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-09T')).length, CUT_ON_10_DECEMBER_CARDS_354_562_649.length,
                filesOfEditedOn12December.length, EDITED_ON_12_DECEMBER.length,
                fetchedOfCard37CutOn12December.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length,
                fetchedOfCard37CutOn12December.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_ON_12_DECEMBER_CARD_37.length,
                fetchedForThePlatesCutOn12DecemberFromCard60.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForThePlatesCutOn12DecemberFromCard60.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_ON_12_DECEMBER_FROM_CARD_60.length,
                fetchedForCards455.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-09T')).length, CUT_ON_12_DECEMBER_CARDS_455.length,
                fetchedForCards610And677.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForCards610And677.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_ON_12_DECEMBER_CARDS_610_677.length,
                fetchedForCards230And499.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_ON_12_DECEMBER_CARDS_230_499.length,
                fetchedForCards230And499.filter(row => row.log_time_utc.startsWith('2026-12-04T')).length,
                fetchedForCards39.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_BY_12_DECEMBER_CARDS_39.length,
                fetchedForCards38.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length,
                fetchedForCards38.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_ON_12_DECEMBER_CARDS_38.length,
                fetchedForCards250.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_ON_12_DECEMBER_CARDS_250.length,
                fetchedForCards420And421And469.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-09T')).length,
                fetchedForCards420And421And469.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-09T')).length, CUT_ON_12_DECEMBER_CARDS_420_421_469.length,
                fetchedForCards403And407And414And427.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length,
                fetchedForCards403And407And414And427.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_ON_12_DECEMBER_CARDS_403_407_414_427.length,
                fetchedForCards285And329And342.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-09T')).length,
                fetchedForCards285And329And342.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-09T')).length,
                fetchedForCards285And329And342.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForCards285And329And342.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_ON_12_DECEMBER_CARDS_285_329_342.length,
                fetchedForThePlatesOf13December.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-09T')).length,
                fetchedForThePlatesOf13December.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length, CAME_ON_13_DECEMBER.length,
                fetchedForThePlatesOf13December.filter(row => row.log_time_utc.startsWith('2026-12-04T')).length,
                fetchedForCards208.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForCards208.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_BY_12_DECEMBER_CARDS_208.length,
                fetchedForCards210.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForCards210.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_BY_12_DECEMBER_CARDS_210.length,
                fetchedForCards222.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length,
                fetchedForCards222.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_ON_12_DECEMBER_CARDS_222.length,
                fetchedForCards299And523.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForCards299And523.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length,
                fetchedForCards299And523.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_ON_12_DECEMBER_CARDS_299_523.length,
                fetchedForCards406And674.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length,
                fetchedForCards406And674.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_ON_12_DECEMBER_CARDS_406_674.length,
                fetchedForCards61.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForCards61.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_BY_12_DECEMBER_CARDS_61.length,
                fetchedForCards372And433And628And637And640And643And661And676And686And705And2001And2007.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForCards372And433And628And637And640And643And661And676And686And705And2001And2007.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_ON_12_DECEMBER_CARDS_372_433_628_637_640_643_661_676_686_705_2001_2007.length,
                fetchedForCards301And307And537.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_BY_13_DECEMBER_CARDS_301_307_537.length,
                fetchedForCards699.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length, CUT_BY_14_DECEMBER_CARDS_699.length,
                fetchedForCards404.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-09T')).length,
                fetchedForCards404.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-09T')).length, CUT_BY_14_DECEMBER_CARDS_404.length,
                fetchedForCards647.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-10T')).length,
                fetchedForCards647.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-10T')).length, CUT_BY_14_DECEMBER_CARDS_647.length,
                fetchedForCards620.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-11T')).length,
                fetchedForCards620.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-04T')).length, CUT_BY_14_DECEMBER_CARDS_620.length,
                fetchedForCards481.filter(row => row.what === 'page' && row.log_time_utc.startsWith('2026-12-12T')).length,
                fetchedForCards481.filter(row => row.what === 'rendition' && row.log_time_utc.startsWith('2026-12-12T')).length, CUT_BY_14_DECEMBER_CARDS_481.length]],
        ['when the pictures were cut', new RegExp('\\(the pictures of the first (\\d+) were cut on 3 December [^;]*; '
            + 'those of the first (\\d+) files found later were cut on 5 December [^,]*, the American Bittern\'s, from its wider scan, on 6 December, '
            + 'and those of the files found after these (\\d+), (\\d+) in all, on 7 December, and those of the (\\d+) files that came on 9 December on that day, '
            + 'and those of the (\\w+) that came on 10 December on that day'
            + ', and on 10 December those of the (\\w+) files? whose rows? names? a fault that stays'
            + ', and those of the (\\w+) plates told under "The plates that were edited on 11 and 12 December 2026" on 11 December'
            + ', and those of the (\\w+) files? that follows? on 11 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 10 December'
            + ', and that of the (\\w+) plate told under "The plate that was edited on 12 December 2026: card 321" on 11 December'
            + ', and (?:that|those) of (\\w+) more files?, the Black-Crowned Night-Heron\'s, on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? by 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that came into the pack on 13 December on 10 and 12 December'
            + ', and those of the (\\w+) files? that follows? by 12 December'
            + ', and those of the (\\w+) files? that follows? by 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? by 12 December'
            + ', and those of the (\\w+) files? that follows? on 12 December'
            + ', and those of the (\\w+) files? that follows? by 13 December'
            + ', and those of the (\\w+) files? that follows? by 14 December'
            + ', and those of the (\\w+) files? that follows? by 14 December'
            + ', and those of the (\\w+) files? that follows? by 14 December'
            + ', and those of the (\\w+) files? that follows? by 14 December'
            + ', and those of the (\\w+) files? that follows? by 14 December\\)'),
            [FIRST_IMPORT.length, cutOn5December.length, cutOn5December.length, CUT_ON_7_DECEMBER.length, CUT_ON_9_DECEMBER.length, CUT_ON_10_DECEMBER.length, CUT_ON_10_DECEMBER_WITH_A_NAMED_FAULT.length, EDITED_ON_11_AND_12_DECEMBER.length, CUT_ON_11_DECEMBER.length, CUT_ON_12_DECEMBER_FROM_CARD_465.length, CUT_ON_10_DECEMBER_CARDS_354_562_649.length, EDITED_ON_12_DECEMBER.length, CUT_ON_12_DECEMBER_CARD_37.length, CUT_ON_12_DECEMBER_FROM_CARD_60.length, CUT_ON_12_DECEMBER_CARDS_455.length, CUT_ON_12_DECEMBER_CARDS_610_677.length, CUT_ON_12_DECEMBER_CARDS_230_499.length, CUT_BY_12_DECEMBER_CARDS_39.length, CUT_ON_12_DECEMBER_CARDS_38.length, CUT_ON_12_DECEMBER_CARDS_250.length, CUT_ON_12_DECEMBER_CARDS_420_421_469.length, CUT_ON_12_DECEMBER_CARDS_403_407_414_427.length, CUT_ON_12_DECEMBER_CARDS_285_329_342.length, CAME_ON_13_DECEMBER.length, CUT_BY_12_DECEMBER_CARDS_208.length, CUT_BY_12_DECEMBER_CARDS_210.length, CUT_ON_12_DECEMBER_CARDS_222.length, CUT_ON_12_DECEMBER_CARDS_299_523.length, CUT_ON_12_DECEMBER_CARDS_406_674.length, CUT_BY_12_DECEMBER_CARDS_61.length, CUT_ON_12_DECEMBER_CARDS_372_433_628_637_640_643_661_676_686_705_2001_2007.length, CUT_BY_13_DECEMBER_CARDS_301_307_537.length, CUT_BY_14_DECEMBER_CARDS_699.length, CUT_BY_14_DECEMBER_CARDS_404.length, CUT_BY_14_DECEMBER_CARDS_647.length, CUT_BY_14_DECEMBER_CARDS_620.length, CUT_BY_14_DECEMBER_CARDS_481.length]],
        ['how many plates the review left out', /\((\d+) left out for good,/, [Object.keys(decisions.drop).length]],
        // A clause for each reason that holds a plate back today, in this order, and none for a reason that holds none:
        // the sentence is looked for with exactly those clauses, so one that lost its last plate, or one that is missing, fails.
        ['why plates are held back', new RegExp(`(\\d+) are held back: ${noteClauses.map(([, words], at) =>
            `${at > 0 && at === noteClauses.length - 1 ? 'and ' : ''}(\\d+) ${words}`).join(', ')}\\.`),
            [Object.keys(held).length, ...noteClauses.flatMap(([count, , cards]) => [count, ...cards])]],
        ['how many painted scenes were listed later', /for a leaf that the search did not list: its row says so \(`later`\), and (\w+) such rows? (?:is|are) in the list today\./,
            [scenesListedLater.length]],
        ['whose scans the plates under a licence are', /The (\d+) plates that came in this way are scans the Biodiversity Heritage Library put on Flickr under CC BY 2\.0,/,
            [fromFlickr.length]],
        ['for how many plates under a licence the records hold no other scan', /For the (\d+) under CC BY 2\.0 the records hold no other scan of the same plate,/, [under('CC BY 2.0')]],
        ['how many plates are under CC BY-SA', /(\w+) plates? of the pack (?:is|are) under CC BY-SA today, and (\w+) plates? (?:is|are) held back for such a licence\./,
            [underShareAlike, shareAlike.length]],
        // The search's own rows, by what became of each: the rows that were listed later are counted in a sentence of their own (below).
        ['what became of the painted scenes of the books', new RegExp('found (\\d+) such plates, .*? '
            + '(\\d+) are in the pack with the scene left out \\(`in`, with the batch\\), '
            + '(\\d+) were cut with the scene left out and are not in the pack yet \\(`waits`[^()]*\\), '
            + '(\\d+) were not cut because the bird has a plate already, '
            + '(\\d+) because of what was known of the plate before any cutting \\([^()]*\\), '
            + 'and (\\d+) were cut and are `skipped` because the bird cannot be taken out of its painted scene whole,'), [
            scenesOfTheSearch.length, scenesIn.length - scenesListedLater.length, scenesWaiting.length, skippedFor(row => HAS_PLATE.test(row.why)),
            skippedFor(row => !HAS_PLATE.test(row.why) && !NOT_WHOLE.test(row.why)), skippedFor(row => NOT_WHOLE.test(row.why)),
        ]],
        ['on how many plates the French national library has which name',
            /"Gallica Digital Library" on (\w+) plates and "Bibliothèque nationale de France" on a third\./, [scannedBy('Gallica Digital Library')]],
        ['how many plates say that the source notes a copyright', /the (\w+) plates of Cassin's \*Illustrations\*, whose record at the Internet Archive/,
            [credits.filter(credit => credit.rights === 'notice' && credit.work.startsWith('Illustrations of the Birds')).length]],
        ['how many plates say that the source states no rights', /(\w+) plates? of the pack ha(?:s|ve) the first:/,
            [credits.filter(credit => credit.rights === 'none').length]],
        ['how many plates say when their painter died', /(\w+) plates? of the pack ha(?:s|ve) the third today:/,
            [credits.filter(credit => !DIED_BY_A_YEAR.includes(credit.ground) && credit.last && credit.died).length]],
        ['how many records name a painter who died less than 100 years ago',
            /the (\w+) records? with such a painter (?:is|are) held back,/,
            [Object.values(everything).filter(plate => plate.evidence?.painter).length]],
        ['on which days the files of the books were fetched', /the leaves and records of the books at the Internet Archive from (\d+) to (\d+) December,/,
            [archiveDays[0], archiveDays.at(-1)]],
        ['how many plates have the fifth ground', /not "c\."; (\w+) plates have it\./, [credits.filter(credit => credit.ground === 'printed-by-1849').length]],
        ['how many of those are from Spix\'s book', /\(For the (\w+) from Spix's \*Avium species novae\*/,
            [credits.filter(credit => credit.ground === 'printed-by-1849' && credit.work === 'Avium species novae').length]],
        ['how many dropped birds have a record after all', /(\w+) of the birds the review left out have a record after all,/,
            [Object.keys(decisions.again).filter(id => id !== 'about').length]],
        ['how the service worker keeps the plates', /\(up to (\d+) entries, (\d+) days\) and served from that cache when the network has not answered within (\d+) s\./,
            [worker.maxSize, parseInt(worker.maxAge), parseInt(worker.timeout)]],
        ['how large the credits file is', /`assets\/data\/plates\.json` \((\d+) kB, \d+ kB gzipped\) is not in the bundle\./,
            [Math.round(readFileSync(join(root, 'src/assets/data/plates.json')).length / 1000)]],
        ['in how many languages "via" is the English word', /\("Scan" in German and Dutch, "via" in (\w+) languages\)/, [sameAsEnglish('{institution}, via {source}')]],
    ]
    for (const [what, sentence, counted] of sentences) {
        const typed = notes.match(sentence)
        assert.ok(typed, `CLAUDE.md no longer has the sentence that says ${what}`)
        assert.deepEqual(typed.slice(1).map(number), counted, `CLAUDE.md, ${what}`)
    }
    // The files of 5 December, and which: every other rendition and file page of Wikimedia Commons is of 4 December.
    assert.ok(commonsFiles.length > 800, 'the table no longer has the files of Wikimedia Commons')
    assert.deepEqual([...fetchedOn5, ...fetchedForThe9th].map(row => `${row.log_time_utc.slice(0, 10)}: ${everything[row.card_id].bird}, ${row.what}`).sort(),
        ['2026-12-05: Amazon Kingfisher, rendition', '2026-12-05: American Bittern, page', '2026-12-05: American Bittern, rendition', '2026-12-05: Red Avadavat, rendition', '2026-12-05: Willow Tit, rendition',
            '2026-12-09: Brahminy Starling, page', '2026-12-09: Brazilian Merganser, page', '2026-12-09: Eurasian Coot, page', '2026-12-09: Great Eared Nightjar, page', '2026-12-09: Great Kiskadee, page', '2026-12-09: Greater Rhea, page', '2026-12-09: Inca Tern, page', '2026-12-09: Italian Sparrow, page', '2026-12-09: Large-Billed Crow, page', '2026-12-09: Olive-Backed Sunbird, page', '2026-12-09: Paradise Tanager, page', '2026-12-09: Pheasant Coucal, page', '2026-12-09: Red-Vented Bulbul, page', '2026-12-09: Sunbittern, page', '2026-12-09: Wattled Jacana, page', '2026-12-09: Zebra Dove, page'],
        'CLAUDE.md names the files of Wikimedia Commons that were not fetched on 4 December: these are the ones the table has')
    // "One plate of the pack has the first", and which: the notes name each plate whose source states no rights by its
    // card. Such a plate is allowed where its ground rests on a year that was read and quoted, never on one that somebody
    // typed: the year of the ground is quoted from the plate itself, or (answered on 13 December 2026) from a field of the
    // Internet Archive's record of the plate's own scanned volume, where no entry read on the plate holds a later year
    // (noRightsYearProblems, above). No plate of the pack names a painter who died less than 100 years ago.
    const noRights = Object.keys(plates).filter(id => plates[id].pageSays?.rights === 'none')
    for (const id of noRights) {
        assert.ok(notes.includes(`the ${plates[id].bird}'s (card ${id})`), `CLAUDE.md does not name card ${id}, whose source states no rights`)
        assert.ok(['us-before-1929', 'printed-by-1849'].includes(plates[id].ground), `${id}: the source states no rights, and the ground does not rest on a year`)
        assert.deepEqual(noRightsYearProblems(id, plates[id]), [])
    }
    {
        // And the rule can fail, on a record of the test's own: a leaf of a volume whose record gives the year of the
        // ground in its field "volume", with an earlier year under the signature on the print.
        const leaf = {
            evidence: { latest: 1909 }, scan: { page: 'https://archive.org/details/avolume11/page/n21/mode/1up' },
            fetched: { page: { address: 'https://archive.org/metadata/avolume11' } },
            read: { date: [{ on: 'plate', words: '- 1908 -' }, { field: 'volume', words: 'v. 11 (1909)' }] },
        }
        const tried = change => { const plate = structuredClone(leaf); change(plate); return noRightsYearProblems('1', plate).join('\n') }
        const NOT_QUOTED = /^1: the source states no rights, and the record does not quote the year of its ground from the plate itself or from the record of its own scanned volume$/
        assert.equal(tried(() => {}), '')
        // As before: the year of the ground read on the plate itself, whatever else the record quotes.
        assert.equal(tried(plate => { plate.read.date = [{ on: 'plate', words: 'Published 1909.' }] }), '')
        assert.equal(tried(plate => { plate.read.date = [{ on: 'plate', words: 'Published 1909.' }, { in: 'https://archive.org/stream/another/another_djvu.txt', words: '1909' }] }), '')
        // The year quoted from another text than the record of the plate's own scan: an entry with "in", a field of a
        // page that is no record of the Archive's, and the record of another volume than the one the leaf is of.
        assert.match(tried(plate => { plate.read.date[1] = { in: 'https://archive.org/stream/another/another_djvu.txt', words: 'v. 11 (1909)' } }), NOT_QUOTED)
        assert.match(tried(plate => { plate.read.date[1].in = 'https://archive.org/metadata/another' }), NOT_QUOTED)
        assert.match(tried(plate => { plate.fetched.page.address = 'https://commons.wikimedia.org/wiki/File:A_plate.jpg' }), NOT_QUOTED)
        assert.match(tried(plate => { plate.fetched.page.address = 'https://archive.org/metadata/avolume12' }), NOT_QUOTED)
        // An entry read on the plate that holds a later year than the record's.
        assert.match(tried(plate => { plate.read.date[0].words = '- 1910 -' }),
            /^1: the source states no rights, and the plate itself bears a later year \(1910\) than the year of its ground, which the record of its scanned volume gives$/)
        assert.match(tried(plate => { plate.read.date.push({ on: 'plate', words: 'Copyright 1911, 1912' }) }), /the plate itself bears a later year \(1911, 1912\)/)
        // A year that no entry of "read.date" holds, and a record without the entry.
        assert.match(tried(plate => { plate.evidence.latest = 1907 }), NOT_QUOTED)
        assert.match(tried(plate => { plate.read.date = [{ on: 'plate', words: '- 1908 -' }] }), NOT_QUOTED)
        assert.match(tried(plate => { delete plate.read.date }), NOT_QUOTED)
    }
    assert.deepEqual(Object.keys(plates).filter(id => plates[id].evidence?.painter), [])
    // "The plates that came in this way": they are every plate of the pack whose credit names CC BY 2.0, and every
    // other plate whose credit names a licence is under a ShareAlike licence, which the sentence on CC BY-SA counts.
    assert.equal(fromFlickr.length, under('CC BY 2.0'))
    assert.equal(fromFlickr.length + underShareAlike, licensed.length)
    // "The plates from Wikimedia Commons that have a record": the survey's, those found later and the one wider scan are all of them.
    assert.equal(FIRST_IMPORT.length + foundByName.length, Object.values(everything).filter(plate => plate.source.name === COMMONS).length)
    // "On a third": the library's other name is on one plate.
    assert.equal(scannedBy('Bibliothèque nationale de France'), 1)
    // "The six plates of Cassin's Illustrations": no plate of another book says that the source notes a copyright.
    assert.deepEqual(credits.filter(credit => credit.rights === 'notice' && !credit.work.startsWith('Illustrations of the Birds')), [])
    // "180 days" and "within 4 s": the worker's settings are written in days and in seconds.
    assert.match(`${worker.maxAge} ${worker.timeout}`, /^\d+d \d+s$/)
    // "Scan" in German and Dutch: the two languages whose translations bring no word for it.
    assert.deepEqual(Object.keys(listed.translations).filter(language => language !== 'about' && !listed.translations[language].Scan), ['de', 'nl'])
    // "All of them files of Wikimedia Commons": the credits that show no work.
    assert.deepEqual(Object.keys(manifest).filter(id => !manifest[id].work && plates[id].source.name !== COMMONS), [])
    // "The Many-Colored Fruit-Dove's, card 312, under CC BY 2.0": each plate that is held back for its licence is named
    // with its bird and with the licence its line of the held list states, and no other line of that list states one.
    const spoken = licence => licence.replace(/^CC-/, 'CC ').replace(/-(?=\d)/, ' ')
    for (const id of uncredited)
        assert.ok(notes.includes(`(the ${held[id].bird}'s, card ${id}, under ${spoken(held[id].licence)}`), `CLAUDE.md, the licence of the plate of card ${id}`)
    assert.deepEqual(Object.keys(held).filter(id => held[id].licence), uncredited)
})

// The README and the project notes say what the Emu's page says of its plate, and say it in the page's
// own words: the two passages that the Emu's line of decisions.json quotes. The first of them is that
// line's `words`, which scripts/plates/check-fetched.py finds on the fetched page. That is so while the
// plate is held back. With the plate in the pack no text says that it is held back for what its page
// says: the record then has the note "another-bird", which quotes the page, and the credit says it
// ("a plate whose page says that it shows another bird than its card's is in the pack on card 286", above).
const HELD_EMU = /card 286: its page says the plate is "([^"]+)", and that "([^"]+)"\)/
const emuProblems = (heldBack, records, texts) => {
    const emu = heldBack['286']
    if (emu === undefined) {
        return [
            ...Object.keys(texts).filter(path => HELD_EMU.test(texts[path])).map(path => `${path} says that the Emu's plate is held back for what its page says, and it is not held back`),
            ...(records['286'] !== undefined && !noteOf(records['286'], 'another-bird') ? ['286: the Emu\'s plate is not held back, and its record has no note "another-bird"'] : []),
        ]
    }
    const quoted = [...emu.why.matchAll(/"([^"]+)"/g)].map(passage => passage[1])
    return [
        ...(emu.bird === 'Emu' ? [] : ['card 286 is the Emu\'s']),
        ...(quoted.length === 2 && quoted[0] === emu.words ? [] : ['the Emu\'s line of the held list quotes two passages of its page, the first of them under "words"']),
        ...Object.keys(texts).flatMap(path => {
            const said = texts[path].match(HELD_EMU)
            if (!said) return [`${path} no longer says what the Emu's page says of its plate`]
            return said[1] === quoted[0] && said[2] === quoted[1] ? [] : [`${path} does not say what the Emu's page says in the words its line of the held list quotes`]
        }),
    ]
}
test('what the README and the project notes say of the Emu\'s page is what its line of the held list quotes, while its plate is held back and no longer', () => {
    const texts = Object.fromEntries(['scripts/plates/README.md', 'CLAUDE.md'].map(path => [path, read(path).replace(/\s+/g, ' ')]))
    assert.deepEqual(emuProblems(held, everything, texts), [])
    // And it can fail, both ways, on texts and lines of the test's own: the two texts as they read with the plate
    // held back, and as they read without those words.
    const line = { bird: 'Emu', why: 'The plate shows another bird than the card\'s. Its page says "of a made-up emu", and that "it came from elsewhere".', words: 'of a made-up emu' }
    const saying = { 'a guide': 'held back (the Emu\'s, card 286: its page says the plate is "of a made-up emu", and that "it came from elsewhere") and more.' }
    const silent = { 'a guide': 'held back for other things, and more.' }
    const withNote = { 286: { bird: 'Emu', notes: [{ kind: 'another-bird' }] } }, without = { 286: { bird: 'Emu' } }
    assert.deepEqual(emuProblems({ 286: line }, without, saying), [])
    assert.deepEqual(emuProblems({}, withNote, silent), [])
    // Held back, and a text does not say it, or says it in other words than the line's.
    assert.match(emuProblems({ 286: line }, without, silent).join('\n'), /^a guide no longer says what the Emu's page says of its plate$/)
    assert.match(emuProblems({ 286: { ...line, why: line.why.replace('elsewhere', 'King Island') } }, without, saying).join('\n'), /^a guide does not say what the Emu's page says in the words its line of the held list quotes$/)
    assert.match(emuProblems({ 286: { ...line, words: 'other words' } }, without, saying).join('\n'), /^the Emu's line of the held list quotes two passages of its page, the first of them under "words"$/)
    // In the pack, and a text still says that it is held back; or the record does not say what the page says.
    assert.match(emuProblems({}, withNote, saying).join('\n'), /^a guide says that the Emu's plate is held back for what its page says, and it is not held back$/)
    assert.match(emuProblems({}, without, silent).join('\n'), /^286: the Emu's plate is not held back, and its record has no note "another-bird"$/)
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
