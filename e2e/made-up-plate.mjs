// A plate that does not exist, for the tests: a plate from a book in a library, not from Wikimedia
// Commons. test/plates.test.mjs gives its record and its picture to scripts/plates/import-plates.py
// and expects the credit below; e2e/plates.spec.ts serves that credit and that picture in the
// place of a real plate's and expects the card to show them. Nothing here is shipped: the book,
// the artist and the addresses are invented, and the picture is one flat colour, made when a test
// asks for it.

// The card the made-up plate is shown on. It has a plate of its own in the pack, which is what
// makes the site ask for a picture and a credit there at all (the index of the pack is in the bundle).
export const MADE_UP_ID = '4'

export const MADE_UP_RECORD = {
    bird: 'American Bittern',
    scientific: 'Botaurus lentiginosus',
    artist: 'Ann Example',
    work: 'A Made-Up History of Shore Birds',
    date: '1862',
    // For a book the source's page is the book's record, and the scan's page is the leaf.
    source: { name: 'Internet Archive', page: 'https://archive.org/details/madeuphistoryofshorebirds' },
    // The library that made the scan, as the book's record names it.
    scan: { page: 'https://archive.org/details/madeuphistoryofshorebirds/page/n123', by: 'Example Town Library' },
    ground: 'artist',
    evidence: {
        last: 'Ann Example',
        died: 1890,
        names: 'one',
        read: 'the title page names one artist, "with plates drawn by Ann Example"; her year of death from the library\'s record of the book',
    },
    // The two files it was fetched as: the leaf's page, and the picture of the leaf.
    fetched: {
        page: { address: 'https://archive.org/details/madeuphistoryofshorebirds/page/n123', sha256: '1'.repeat(64) },
        rendition: { address: 'https://archive.org/download/madeuphistoryofshorebirds/page/n123.jpg', sha256: '2'.repeat(64) },
    },
    read: {
        artist: [{ field: 'title page', words: 'with plates drawn by Ann Example' }],
        work: [{ field: 'title page', words: 'A Made-Up History of Shore Birds' }],
        date: [{ field: 'title page', words: 'London, 1862' }],
        died: [{ who: 'Ann Example', died: 1890, in: 'https://archive.org/details/madeuphistoryofshorebirds', words: 'Example, Ann, 1815-1890' }],
        scanBy: [{ in: 'https://archive.org/details/madeuphistoryofshorebirds', words: 'Digitizing sponsor: Example Town Library' }],
    },
    pageSays: {
        artist: 'Ann Example',
        date: 'London, 1862 (the title page)',
        licence: 'Possible copyright status: Public domain. The contributing library considers that this work is no longer under copyright protection.',
    },
}

// What the import makes of that record: the plate's entry in plates.json.
export const MADE_UP_CREDIT = {
    artist: 'Ann Example',
    work: 'A Made-Up History of Shore Birds',
    year: '1862',
    source: 'Internet Archive',
    scan: 'Example Town Library',
    page: 'https://archive.org/details/madeuphistoryofshorebirds/page/n123',
    ground: 'artist',
    last: 'Ann Example',
    died: 1890,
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
