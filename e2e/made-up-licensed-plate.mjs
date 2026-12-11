// Plates that do not exist, for the tests: pictures that rest on a licence, or on their maker's
// CC0, and on no public-domain ground of an old book. Every licensed plate of the pack today is
// under CC BY 2.0 beside a public-domain ground, so nothing real shows what else the pack can take:
//
//   LICENSED       a museum's scan under CC BY-SA 4.0, with no ground at all
//   OWN_WORK       a person's own picture under CC BY-SA 3.0, whose page also offers the GNU Free
//                  Documentation License and older versions, gives a title and carries a copyright
//                  notice; this site's picture of it is offered under CC BY-SA 4.0
//   EDITED         the same picture, edited after the cut
//   BY_ACCOUNT     a person's own picture whose page names the holder only as an account
//   SPEAKS_AS_HOLDER  an old plate, in the public domain by its painter's year of death, whose page
//                  speaks as the holder of the file and names that holder only as an account,
//                  beside a library the scan comes from: the ground and the licence together
//   ATTRIBUTION    a person's own picture under CC BY 4.0
//   WAIVED         a picture whose maker gave up their rights in it with CC0 1.0
//
// test/plates.test.mjs gives each record and a flat picture to scripts/plates/import-plates.py and
// expects the credit beside it; the browser tests serve those credits in the place of a real
// plate's and expect the page and the list of credits to show them. Nothing here is shipped: the
// museum, the people, the site and the addresses are invented.
import { MADE_UP_ID, MADE_UP_RECORD } from './made-up-plate.mjs'

// The same card as the other made-up plate: it has a plate of its own in the pack, which is what
// makes the site ask for a picture and a credit there at all.
export const LICENSED_ID = MADE_UP_ID

const BY_SA_4 = { name: 'CC BY-SA', version: '4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' }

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
        // What a ShareAlike licence adds: the licence this site's picture is offered under, which
        // is the import's rule and not the record's choice, and what was looked at first.
        offered: 'CC BY-SA 4.0',
        freer: 'No scan of this plate in the public domain or under CC BY was found: the museum holds the only copy of the book.',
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

// What the import makes of that record: the plate's entry in plates.json. No ground, and "offered"
// because the licence asks that a changed picture is offered under ShareAlike too.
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
        offered: BY_SA_4,
    },
}

// A person's own picture, of our own time: no plate of an old book. Its page is one such as a
// site that people put their own work on has: an author field, a source field that says "Own
// work", and a licensing part with two offers, the GNU Free Documentation License and one tag of
// Creative Commons Attribution-ShareAlike with four versions. The picture is taken under the
// Creative Commons one, in the newest of those versions.
export const OWN_WORK_RECORD = {
    bird: MADE_UP_RECORD.bird,
    scientific: MADE_UP_RECORD.scientific,
    artist: 'Pat Sample',
    date: '2011',
    source: { name: 'Example Bird Art', page: 'https://birdart.example/pictures/bittern-in-the-reeds' },
    scan: { page: 'https://birdart.example/pictures/bittern-in-the-reeds' },
    licence: {
        name: 'CC BY-SA',
        version: '3.0',
        url: 'https://creativecommons.org/licenses/by-sa/3.0/',
        author: 'Pat Sample',
        of: 'picture',
        title: 'Bittern in the Reeds',
        notice: '© 2011 Pat Sample',
        offered: 'CC BY-SA 4.0',
        freer: 'The plates of this bird that are in the public domain show it standing; none shows the bird among reeds, and no picture under CC0 or CC BY was found.',
    },
    fetched: {
        page: { address: 'https://birdart.example/pictures/bittern-in-the-reeds', sha256: '5'.repeat(64) },
        rendition: { address: 'https://birdart.example/files/bittern-in-the-reeds-960.jpg', sha256: '6'.repeat(64) },
    },
    read: {
        artist: [{ field: 'Author', words: 'Pat Sample' }],
        date: [{ field: 'Date', words: '14 May 2011' }],
        licence: [
            { field: 'Licensing', words: 'This file is licensed under the Creative Commons Attribution-Share Alike 3.0 Unported, 2.5 Generic, 2.0 Generic and 1.0 Generic license.' },
            { field: 'Licensing', words: 'Permission is granted to copy, distribute and/or modify this document under the terms of the GNU Free Documentation License' },
        ],
        licenceAuthor: [{ field: 'Author', words: 'Pat Sample' }],
        licenceTitle: [{ field: 'Title', words: 'Bittern in the Reeds' }],
        licenceNotice: [{ field: 'Description', words: 'Watercolour on paper. © 2011 Pat Sample' }],
    },
    pageSays: {
        artist: 'Pat Sample',
        date: '14 May 2011',
        licence: 'GFDL | CC-BY-SA-3.0,2.5,2.0,1.0',
    },
}

export const OWN_WORK_CREDIT = {
    artist: 'Pat Sample',
    year: '2011',
    source: 'Example Bird Art',
    page: 'https://birdart.example/pictures/bittern-in-the-reeds',
    licence: {
        name: 'CC BY-SA',
        version: '3.0',
        url: 'https://creativecommons.org/licenses/by-sa/3.0/',
        author: 'Pat Sample',
        of: 'picture',
        title: 'Bittern in the Reeds',
        notice: '© 2011 Pat Sample',
        offered: BY_SA_4,
    },
}

/**
 * That picture, edited after the cut: its painted background was taken away and the cut edge of
 * its perch fades. `cut` is the picture as the cutter made it and `edited` the pack's file, each as
 * { bytes, sha256 }. The masks are named and pinned as the import asks; it reads no mask.
 */
export const editedRecord = (cut, edited) => ({
    ...structuredClone(OWN_WORK_RECORD),
    picture: cut,
    edit: {
        outcome: 'remove-background',
        why: 'The bird stands before a painted wash of reeds, which the cut keeps as a block.',
        ops: [{ op: 'remove-background', keep: ['bird', 'perch'] }, { op: 'fade', edge: 'bottom', mask: 'perch' }],
        masks: {
            bird: { file: `${LICENSED_ID}.bird.png`, sha256: '7'.repeat(64) },
            perch: { file: `${LICENSED_ID}.perch.png`, sha256: '8'.repeat(64) },
        },
        credit: 'Edited for Wingsearch: background removed, edges softened',
        picture: edited,
    },
})

export const EDITED_CREDIT = { ...OWN_WORK_CREDIT, edited: ['background removed', 'edges softened'] }

// A person's own picture whose page names the holder of the copyright only as the account that
// put the file there: the licence stands in the words "I, the copyright holder of this work", the
// source field says "Own work", and nothing else on the page speaks against it.
export const BY_ACCOUNT_RECORD = {
    bird: MADE_UP_RECORD.bird,
    scientific: MADE_UP_RECORD.scientific,
    artist: 'Reedpainter',
    date: '2019',
    source: { name: 'Example Bird Art', page: 'https://birdart.example/pictures/bittern-at-dusk' },
    scan: { page: 'https://birdart.example/pictures/bittern-at-dusk' },
    licence: {
        name: 'CC BY-SA',
        version: '4.0',
        url: 'https://creativecommons.org/licenses/by-sa/4.0/',
        author: 'Reedpainter',
        of: 'picture',
        holder: 'account',
        offered: 'CC BY-SA 4.0',
        freer: 'No picture of this bird at dusk was found in the public domain, under CC0 or under CC BY.',
    },
    fetched: {
        page: { address: 'https://birdart.example/pictures/bittern-at-dusk', sha256: '9'.repeat(64) },
        rendition: { address: 'https://birdart.example/files/bittern-at-dusk-960.jpg', sha256: 'a'.repeat(64) },
    },
    read: {
        artist: [{ field: 'File history', words: 'Uploaded by Reedpainter' }],
        date: [{ field: 'Date', words: '2019' }],
        licence: [{ field: 'Licensing', words: 'I, the copyright holder of this work, hereby publish it under the following license: Creative Commons Attribution-Share Alike 4.0 International' }],
        licenceAuthor: [{ field: 'File history', words: 'Uploaded by Reedpainter' }],
        ownWork: [{ field: 'Source', words: 'Own work' }],
    },
    pageSays: {
        artist: 'Reedpainter',
        date: '2019',
        licence: 'CC-BY-SA-4.0',
    },
}

export const BY_ACCOUNT_CREDIT = {
    artist: 'Reedpainter',
    year: '2019',
    source: 'Example Bird Art',
    page: 'https://birdart.example/pictures/bittern-at-dusk',
    licence: {
        name: 'CC BY-SA',
        version: '4.0',
        url: 'https://creativecommons.org/licenses/by-sa/4.0/',
        author: 'Reedpainter',
        of: 'picture',
        offered: BY_SA_4,
    },
}

// An old plate whose page speaks as the holder of the file: the licence stands in the words "I,
// the copyright holder of this work", the page names that holder only as the account that put the
// file there, and its source field gives the library the scan comes from. The plate itself is in
// the public domain, on a ground the record shows. The record holds the ground and the licence
// together (answered on 10 December 2026): the ground carries the plate, and the credit names the
// library, the account and the licence the page states. Without the ground such a page is refused,
// for its public-domain statement and for the library it names.
export const SPEAKS_AS_HOLDER_RECORD = {
    bird: MADE_UP_RECORD.bird,
    scientific: MADE_UP_RECORD.scientific,
    artist: 'Ann Example',
    work: 'A Made-Up History of Shore Birds',
    date: '1862',
    source: { name: 'Example Picture Commons', page: 'https://pictures.example/file/shore-birds-plate-12' },
    scan: { page: 'https://pictures.example/file/shore-birds-plate-12', by: 'Example National Library' },
    ground: 'artist',
    evidence: { last: 'Ann Example', died: 1890, names: 'one', read: 'the page\'s artist field gives her life dates' },
    licence: {
        name: 'CC BY-SA',
        version: '3.0',
        url: 'https://creativecommons.org/licenses/by-sa/3.0/',
        author: 'Platekeeper',
        holder: 'account',
        offered: 'CC BY-SA 4.0',
        freer: 'No other scan of this plate was found in the public domain, under CC0 or under CC BY.',
    },
    fetched: {
        page: { address: 'https://pictures.example/file/shore-birds-plate-12', sha256: 'f'.repeat(64) },
        rendition: { address: 'https://pictures.example/files/shore-birds-plate-12-960.jpg', sha256: '0'.repeat(64) },
    },
    read: {
        artist: [{ field: 'Artist', words: 'Ann Example (1815–1890)' }],
        work: [{ field: 'Source', words: 'A Made-Up History of Shore Birds, plate 12' }],
        date: [{ field: 'Date', words: '1862' }],
        died: [{ who: 'Ann Example', died: 1890, field: 'Artist', words: 'Ann Example (1815–1890)' }],
        scanBy: [{ field: 'Source', words: 'This file comes from Example National Library' }],
        licence: [{ field: 'Licensing', words: 'I, the copyright holder of this work, hereby publish it under the following license: Creative Commons Attribution-Share Alike 3.0 Unported' }],
        licenceAuthor: [{ field: 'File history', words: 'Uploaded by Platekeeper' }],
    },
    pageSays: {
        artist: 'Ann Example',
        date: '1862',
        licence: 'CC-BY-SA-3.0 | PD-old-100',
    },
}

export const SPEAKS_AS_HOLDER_CREDIT = {
    artist: 'Ann Example',
    work: 'A Made-Up History of Shore Birds',
    year: '1862',
    source: 'Example Picture Commons',
    scan: 'Example National Library',
    page: 'https://pictures.example/file/shore-birds-plate-12',
    ground: 'artist',
    last: 'Ann Example',
    died: 1890,
    licence: {
        name: 'CC BY-SA',
        version: '3.0',
        url: 'https://creativecommons.org/licenses/by-sa/3.0/',
        author: 'Platekeeper',
        offered: BY_SA_4,
    },
}

// A person's own picture under a licence that asks for credit and for nothing on a changed picture.
export const ATTRIBUTION_RECORD = {
    bird: MADE_UP_RECORD.bird,
    scientific: MADE_UP_RECORD.scientific,
    artist: 'Pat Sample',
    date: '2020',
    source: { name: 'Example Bird Art', page: 'https://birdart.example/pictures/bittern-calling' },
    scan: { page: 'https://birdart.example/pictures/bittern-calling' },
    licence: {
        name: 'CC BY',
        version: '4.0',
        url: 'https://creativecommons.org/licenses/by/4.0/',
        author: 'Pat Sample',
        of: 'picture',
    },
    fetched: {
        page: { address: 'https://birdart.example/pictures/bittern-calling', sha256: 'b'.repeat(64) },
        rendition: { address: 'https://birdart.example/files/bittern-calling-960.jpg', sha256: 'c'.repeat(64) },
    },
    read: {
        artist: [{ field: 'Author', words: 'Pat Sample' }],
        date: [{ field: 'Date', words: '2020' }],
        licence: [{ field: 'Licensing', words: 'This file is licensed under the Creative Commons Attribution 4.0 International license.' }],
        licenceAuthor: [{ field: 'Author', words: 'Pat Sample' }],
    },
    pageSays: {
        artist: 'Pat Sample',
        date: '2020',
        licence: 'CC-BY-4.0',
    },
}

export const ATTRIBUTION_CREDIT = {
    artist: 'Pat Sample',
    year: '2020',
    source: 'Example Bird Art',
    page: 'https://birdart.example/pictures/bittern-calling',
    licence: {
        name: 'CC BY',
        version: '4.0',
        url: 'https://creativecommons.org/licenses/by/4.0/',
        author: 'Pat Sample',
        of: 'picture',
    },
}

// A picture whose maker gave up their rights in it: no licence, and a ground of its own.
export const WAIVED_RECORD = {
    bird: MADE_UP_RECORD.bird,
    scientific: MADE_UP_RECORD.scientific,
    artist: 'Pat Sample',
    date: '2022',
    source: { name: 'Example Bird Art', page: 'https://birdart.example/pictures/bittern-in-winter' },
    scan: { page: 'https://birdart.example/pictures/bittern-in-winter' },
    ground: 'cc0',
    evidence: {
        maker: 'Pat Sample',
        read: 'the licensing part of the picture\'s page, and its author field',
    },
    fetched: {
        page: { address: 'https://birdart.example/pictures/bittern-in-winter', sha256: 'd'.repeat(64) },
        rendition: { address: 'https://birdart.example/files/bittern-in-winter-960.jpg', sha256: 'e'.repeat(64) },
    },
    read: {
        artist: [{ field: 'Author', words: 'Pat Sample' }],
        date: [{ field: 'Date', words: '2022' }],
        cc0: [{ field: 'Licensing', words: 'This file is made available under the Creative Commons CC0 1.0 Universal Public Domain Dedication.' }],
    },
    pageSays: {
        artist: 'Pat Sample',
        date: '2022',
        licence: 'CC-Zero',
    },
}

export const WAIVED_CREDIT = {
    artist: 'Pat Sample',
    year: '2022',
    source: 'Example Bird Art',
    page: 'https://birdart.example/pictures/bittern-in-winter',
    ground: 'cc0',
}
