// A second plate that does not exist, for the tests: one that rests on a licence alone. Every
// licensed plate of the pack today is under CC BY 2.0 beside a public-domain ground, so nothing
// real shows the two other things the pack allows: a plate with no public-domain ground at all,
// and a licence that asks that a changed picture is offered under the same licence (CC BY-SA 4.0).
// test/plates.test.mjs gives this record and a flat picture to scripts/plates/import-plates.py and
// expects the credit below; e2e/plates-licence.spec.ts serves that credit in the place of a real
// plate's and expects the page and the list of credits to show it. Nothing here is shipped: the
// museum, the photographer and the addresses are invented.
import { MADE_UP_ID, MADE_UP_RECORD } from './made-up-plate.mjs'

// The same card as the other made-up plate: it has a plate of its own in the pack, which is what
// makes the site ask for a picture and a credit there at all.
export const LICENSED_ID = MADE_UP_ID

export const LICENSED_RECORD = {
    bird: MADE_UP_RECORD.bird,
    scientific: MADE_UP_RECORD.scientific,
    artist: 'Ann Example',
    work: 'A Made-Up History of Shore Birds',
    date: '1862',
    // The museum is the source, and its page names nobody else the photograph comes from.
    source: { name: 'Example Museum', page: 'https://museum.example/objects/123' },
    scan: { page: 'https://museum.example/objects/123/plate-12' },
    // No ground: the museum's page says nothing about the public domain. The plate rests on the
    // licence under which the museum offers its photograph of it.
    licence: {
        name: 'CC BY-SA',
        version: '4.0',
        url: 'https://creativecommons.org/licenses/by-sa/4.0/',
        author: 'Pat Sample, Example Museum',
    },
    fetched: {
        page: { address: 'https://museum.example/objects/123/plate-12', sha256: '3'.repeat(64) },
        rendition: { address: 'https://museum.example/objects/123/plate-12.jpg', sha256: '4'.repeat(64) },
    },
    read: {
        artist: [{ field: 'Maker', words: 'Ann Example' }],
        work: [{ field: 'From', words: 'A Made-Up History of Shore Birds' }],
        date: [{ field: 'Date', words: '1862' }],
        licence: [{ field: 'Rights', words: 'This photograph is offered under the Creative Commons Attribution-ShareAlike 4.0 International licence (CC BY-SA 4.0).' }],
        licenceAuthor: [{ field: 'Rights', words: 'Please credit: Pat Sample, Example Museum' }],
    },
    pageSays: {
        artist: 'Ann Example',
        date: '1862',
        licence: 'Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)',
    },
}

// What the import makes of that record: the plate's entry in plates.json. No ground, and
// "sameLicence" because the licence asks that the cut picture is offered under it too.
export const LICENSED_CREDIT = {
    artist: 'Ann Example',
    work: 'A Made-Up History of Shore Birds',
    year: '1862',
    source: 'Example Museum',
    page: 'https://museum.example/objects/123/plate-12',
    licence: {
        name: 'CC BY-SA',
        version: '4.0',
        url: 'https://creativecommons.org/licenses/by-sa/4.0/',
        author: 'Pat Sample, Example Museum',
        sameLicence: true,
    },
}
