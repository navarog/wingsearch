// Three plates that do not exist, for the tests: plates from books at the Internet Archive, not from
// Wikimedia Commons. test/plates.test.mjs gives each record and its picture to
// scripts/plates/import-plates.py and expects the credit below; e2e/plates.spec.ts serves that
// credit and that picture in the place of a real plate's and expects the card to show them.
// Nothing here is shipped: the books, the artists and the addresses are invented, and the picture
// is one flat colour, made when a test asks for it.

// The card the made-up plates are shown on. It has a plate of its own in the pack, which is what
// makes the site ask for a picture and a credit there at all (the index of the pack is in the bundle).
export const MADE_UP_ID = '4'

const ITEM = 'madeuphistoryofshorebirds'

export const MADE_UP_RECORD = {
    bird: 'American Bittern',
    scientific: 'Botaurus lentiginosus',
    artist: 'Ann Example',
    work: 'A Made-Up History of Shore Birds',
    date: '1862',
    // For a book the source's page is the book's record, and the scan's page is the leaf.
    source: { name: 'Internet Archive', page: `https://archive.org/details/${ITEM}` },
    // The library that made the scan, as the book's record names it.
    scan: { page: `https://archive.org/details/${ITEM}/page/n123/mode/1up`, by: 'Example Town Library' },
    ground: 'artist',
    evidence: {
        last: 'Ann Example',
        died: 1890,
        names: 'printed',
        read: 'the plate prints who drew it; her year of death is in the record of the book, under its creator',
    },
    // The two files it rests on: the record of the book, and the picture of the leaf.
    fetched: {
        page: { address: `https://archive.org/metadata/${ITEM}`, sha256: '1'.repeat(64) },
        rendition: {
            address: `https://ia800000.us.archive.org/BookReader/BookReaderImages.php?id=${ITEM}&itemPath=%2F1%2Fitems%2F${ITEM}&server=ia800000.us.archive.org&page=n123_w960.jpg`,
            sha256: '2'.repeat(64),
        },
    },
    read: {
        artist: [{ on: 'plate', words: 'Ann Example del. et lith.' }],
        work: [{ field: 'title', words: 'A made-up history of shore birds' }],
        date: [{ field: 'date', words: '1862' }],
        died: [{ who: 'Ann Example', died: 1890, field: 'creator', words: 'Example, Ann, 1815-1890' }],
        scanBy: [{ field: 'contributor', words: 'Example Town Library' }],
        name: [{ on: 'plate', words: 'Botaurus lentiginosus.' }],
    },
    pageSays: {
        creator: 'Example, Ann, 1815-1890',
        date: '1862',
        artist: 'Ann Example del. et lith.',
        people: [['Ann Example', 1890]],
        licence: 'NOT_IN_COPYRIGHT',
        licenceField: 'possible-copyright-status',
    },
}

// What the import makes of that record: the plate's entry in plates.json.
export const MADE_UP_CREDIT = {
    artist: 'Ann Example',
    work: 'A Made-Up History of Shore Birds',
    year: '1862',
    source: 'Internet Archive',
    scan: 'Example Town Library',
    page: `https://archive.org/details/${ITEM}/page/n123/mode/1up`,
    ground: 'artist',
    last: 'Ann Example',
    died: 1890,
}

// The second one has both facts a ground can have beside it, which no plate of the pack has
// together: a book published in the United States in 1918 whose painter died in 1927, less than
// 100 years ago, and whose record at the Archive states no rights. The ground is the year and the
// place; the credit says the other two things in sentences of their own.
const BOOK = 'madeupbookofmarshbirds'

export const MADE_UP_FACTS_RECORD = {
    bird: 'American Bittern',
    scientific: 'Botaurus lentiginosus',
    artist: 'Ben Example',
    work: 'A Made-Up Book of Marsh Birds',
    date: '1918',
    source: { name: 'Internet Archive', page: `https://archive.org/details/${BOOK}` },
    scan: { page: `https://archive.org/details/${BOOK}/page/n45/mode/1up`, by: 'Example Town Library' },
    ground: 'us-before-1929',
    evidence: {
        latest: 1918,
        publishedIn: 'United States',
        painter: { who: 'Ben Example', died: 1927 },
        read: 'the year and the place are in the record of the book; so is the painter\'s year of death, under its creator',
    },
    fetched: {
        page: { address: `https://archive.org/metadata/${BOOK}`, sha256: '3'.repeat(64) },
        rendition: {
            address: `https://ia800000.us.archive.org/BookReader/BookReaderImages.php?id=${BOOK}&itemPath=%2F1%2Fitems%2F${BOOK}&server=ia800000.us.archive.org&page=n45_w960.jpg`,
            sha256: '4'.repeat(64),
        },
    },
    read: {
        artist: [{ field: 'creator', words: 'Example, Ben, 1874-1927' }],
        work: [{ field: 'title', words: 'A made-up book of marsh birds' }],
        date: [{ field: 'date', words: '1918' }],
        died: [{ who: 'Ben Example', died: 1927, field: 'creator', words: 'Example, Ben, 1874-1927' }],
        scanBy: [{ field: 'contributor', words: 'Example Town Library' }],
        publishedIn: [{ field: 'publisher', words: 'Washington, D.C. : Example Society' }],
        name: [{ on: 'plate', words: 'American Bittern' }],
    },
    pageSays: {
        creator: 'Example, Ben, 1874-1927',
        date: '1918',
        publisher: 'Washington, D.C. : Example Society',
        rights: 'none',
    },
}

export const MADE_UP_FACTS_CREDIT = {
    artist: 'Ben Example',
    work: 'A Made-Up Book of Marsh Birds',
    year: '1918',
    source: 'Internet Archive',
    scan: 'Example Town Library',
    page: `https://archive.org/details/${BOOK}/page/n45/mode/1up`,
    ground: 'us-before-1929',
    last: 'Ben Example',
    died: 1927,
    rights: 'none',
}

// The third one stands on two years that were read: its painter died in 1941, which is less than
// 100 years ago and not later than 1955, and its book is of 1912, before 1929. The credit's line
// about the ground says both years. The plate also prints who put it on stone, and no fetched page
// gives that one's year of death: the record names him with "year not read", and the one who drew
// the picture decides.
const STRAITS = 'madeupbirdsofthestraits'

export const MADE_UP_1955_RECORD = {
    bird: 'American Bittern',
    scientific: 'Botaurus lentiginosus',
    artist: 'Cora Example',
    work: 'A Made-Up Book of the Birds of the Straits',
    date: '1912',
    source: { name: 'Internet Archive', page: `https://archive.org/details/${STRAITS}` },
    scan: { page: `https://archive.org/details/${STRAITS}/page/n77/mode/1up`, by: 'Example Town Library' },
    ground: 'died-by-1955',
    evidence: {
        last: 'Cora Example',
        died: 1941,
        names: 'printed',
        latest: 1912,
        others: [{ who: 'W. Sample', what: 'put the plate on stone', died: 'year not read' }],
        read: 'the plate prints who drew it; her year of death is in the record of the book, under its creator, and the year of the book under its date',
    },
    fetched: {
        page: { address: `https://archive.org/metadata/${STRAITS}`, sha256: '5'.repeat(64) },
        rendition: {
            address: `https://ia800000.us.archive.org/BookReader/BookReaderImages.php?id=${STRAITS}&itemPath=%2F1%2Fitems%2F${STRAITS}&server=ia800000.us.archive.org&page=n77_w960.jpg`,
            sha256: '6'.repeat(64),
        },
    },
    read: {
        artist: [{ on: 'plate', words: 'C. Example del. W. Sample lith.' }],
        work: [{ field: 'title', words: 'A made-up book of the birds of the straits' }],
        date: [{ field: 'date', words: '1912' }],
        died: [{ who: 'Cora Example', died: 1941, field: 'creator', words: 'Example, Cora, 1868-1941' }],
        scanBy: [{ field: 'contributor', words: 'Example Town Library' }],
        name: [{ on: 'plate', words: 'Botaurus lentiginosus.' }],
    },
    pageSays: {
        creator: 'Example, Cora, 1868-1941',
        date: '1912',
        artist: 'C. Example del. W. Sample lith.',
        people: [['Cora Example', 1941]],
        licence: 'NOT_IN_COPYRIGHT',
        licenceField: 'possible-copyright-status',
    },
}

export const MADE_UP_1955_CREDIT = {
    artist: 'Cora Example',
    work: 'A Made-Up Book of the Birds of the Straits',
    year: '1912',
    source: 'Internet Archive',
    scan: 'Example Town Library',
    page: `https://archive.org/details/${STRAITS}/page/n77/mode/1up`,
    ground: 'died-by-1955',
    last: 'Cora Example',
    died: 1941,
}

/**
 * A WebP of one colour, with transparency switched on, as a file's bytes: the smallest lossless
 * picture there is. Every prefix code of the lossless format has a single symbol, so a pixel
 * takes no bits and the size of the picture is only in its header.
 */
export function flatPicture(width = 446, height = 684, [red, green, blue, alpha] = [176, 164, 140, 255]) {
    const bits = []
    const put = (value, count) => { for (let i = 0; i < count; i++) bits.push((value >> i) & 1) }
    put(width - 1, 14)
    put(height - 1, 14)
    put(1, 1)                       // the picture has an alpha channel
    put(0, 3)                       // version
    put(0, 1)                       // no transform
    put(0, 1)                       // no colour cache
    put(0, 1)                       // one group of prefix codes
    for (const symbol of [green, red, blue, alpha]) {
        put(1, 1)                   // a simple code,
        put(0, 1)                   // of one symbol,
        put(1, 1)                   // which is written in eight bits
        put(symbol, 8)
    }
    put(1, 1); put(0, 1); put(0, 1); put(0, 1)      // the distance code: one symbol, 0, never used
    while (bits.length % 16) bits.push(0)
    const stream = Buffer.alloc(1 + bits.length / 8)
    stream[0] = 0x2f                // the lossless signature
    bits.forEach((bit, i) => { stream[1 + (i >> 3)] |= bit << (i & 7) })

    const chunk = (name, data) => {
        const head = Buffer.alloc(8)
        head.write(name, 'latin1')
        head.writeUInt32LE(data.length, 4)
        return Buffer.concat([head, data, Buffer.alloc(data.length % 2)])
    }
    const canvas = Buffer.alloc(10)
    canvas[0] = 0x10                // the extended header's flag for transparency
    canvas.writeUIntLE(width - 1, 4, 3)
    canvas.writeUIntLE(height - 1, 7, 3)
    const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), chunk('VP8X', canvas), chunk('VP8L', stream)])
    const riff = Buffer.alloc(8)
    riff.write('RIFF', 'latin1')
    riff.writeUInt32LE(body.length, 4)
    return Buffer.concat([riff, body])
}
