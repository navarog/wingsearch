# scripts/plates/ — the historical plates

"Historical plates", the last option of the site's "Bird display" select, shows a plate from an
old bird book on every bird that has one, and on the bird's page the plate whole with its credit
under it. This folder is where the pack's record is kept and
where it is decided whether a plate may be shown. Like everything in `scripts/`, nothing here runs
in a build; `test/plates.test.mjs` runs the import in CI, to hold the pack to its rule.

| | |
|---|---|
| `records.json` | the record of every plate: its credit, where it comes from, the two files it was fetched as, why it may be shown, what that rests on, the licence that asks for credit where its page states one, and where each thing the site shows was read |
| `fetched.tsv` | every file that was fetched for the pack: its address, the time of the request, its size and its SHA-256 |
| `check-fetched.py` | finds every file of that table, and every passage a record quotes, in a folder that holds the fetched files |
| `import-plates.py` | checks every record and its picture, and writes the credits the site shows |
| `decisions.json` | `held`: the plates that have a record and are held back, each with the reason. And the hand review of the plates the plate survey proposed: which were left out and why, which credits the survey had wrong, who each scan's Artist field names |
| `strings.json` | the interface strings of the feature, with a note for translators on each |
| `add-strings.py` | adds those strings to the translation workbooks |

## What the pack holds

The pack holds 392 plates: 356 birds and 36 hummingbirds. The scans of 35 of them are under a
licence that asks for credit, 35 under CC BY 2.0 and 0 under CC BY-SA 4.0, and their credits name
it. 11 more have a record and are held back:
8 whose file was changed after the scan was made, 1 whose file carries a copyright notice,
1 whose page states a licence without saying clearly whom it asks to be named, and 1 whose page
says that the plate shows another bird. 176 credits name who the scan comes from.
`import-plates.py --check` prints the count, and `test/plates.test.mjs` fails when this paragraph
no longer agrees with the records.

Every picture is a scan from Wikimedia Commons, cut to the card. The scans and their file pages
were fetched on 4 December 2026, each file once, one request at a time and at least five seconds
apart, by a program that names this repository to the server in every request. What was asked for
is pages of `commons.wikimedia.org` and renditions of the files on `upload.wikimedia.org`, each by
its own address: no search and no API. `fetched.tsv` lists every one of those files, and the
times are in it. The pictures themselves were cut a day earlier, by the plate survey, from its own
fetch of the same renditions; every rendition in the table is byte for byte the file its picture
was cut from ("Where the first 403 plates come from", below). So the table says what each file was
when it was fetched on 4 December, not that this was the only time anyone asked for it.

## What a plate needs

A plate can come from any source that is in the public domain, or under one of the two licences
the pack can credit ("A licence that asks for credit", below), and that gives the same record. A
file on Wikimedia Commons is one such source; a book in a library, with the leaf the plate is on,
is another. The record is ours: it is written into `records.json`, and the import reads it from
there, not from a page of the source.

One entry per plate, by card id:

| field | what it holds |
|---|---|
| `bird`, `scientific` | the card the plate is for; the import refuses when that card id is another bird |
| `artist`, `work`, `date` | the credit as the site prints it. `work` is there only where the record quotes a fetched page for the title, and is never guessed. Some plates have none although their page names a book or a journal as its source ("The Ibis, ser. 2, vol. 1"): those words are a citation, and the pack makes no title out of one |
| `source.name`, `source.page` | what the source is called, and the address of its page for the plate. For a book: the book's record |
| `scan.page` | the address of the scan's own page. For a book: the leaf. For a file on Wikimedia Commons the file page is both, and `scan.file` and `scan.original` are the file's name and address |
| `scan.by`, `scan.cite` | the library, museum or other holder the scan comes from, where the scan's page names one (below); and the citation it asks for, which the credit then prints in the place of the name |
| `ground` | why the plate is in the public domain: one of the four grounds below. A plate that rests on a licence alone has none |
| `evidence` | what the ground rests on, and `evidence.read`: where that was read |
| `licence` | the licence that asks for credit, where the scan's page states one, beside the ground or in its place: `name` and `version` ("CC BY", "2.0"), `url` (the address of its text) and `author` (whom it asks to be named, as the page names them) |
| `fetched` | the two files the plate was fetched as, by address and SHA-256: the scan's page, and the rendition the picture is cut from. Both are rows of `fetched.tsv` |
| `read` | where each thing the site shows was read, in the words of a fetched page (below) |
| `pageSays` | the source's page in its own words: who it names as the artist (`artist`), its dates (`date`, `publicationDate`), and its licence or public-domain statement (`licence`); where it links the artists to people with life dates, their names and years of death (`people`) |
| `also` | other species plainly visible on the plate, by scientific name |
| `picture` | size and SHA-256 of `src/assets/cards/birds-plates/<id>.webp` |
| `grade`, `speciesCheck`, `plateFaces`, `printedFaces` | notes of the plate survey on the plates it picked; nothing reads them |

## Every value the site shows is quoted from a fetched page

The artist, the work, the year, a year of death, the name of who the scan comes from, a licence and
whom it asks to be named: each is either stated by a file that was fetched, or not shown. `read` is where the record says which file and
quotes its words:

```json
"read": {
  "artist": [{ "field": "Author", "words": "Catesby, Mark; Royal Society (Great Britain)" }],
  "work":   [{ "field": "Description", "words": "The natural history of Carolina, Florida and the Bahama Islands : containing the figures" }],
  "date":   [{ "field": "Date", "words": "1729" }],
  "died":   [{ "who": "Mark Catesby", "died": 1749, "in": "https://commons.wikimedia.org/wiki/Creator:Mark_Catesby", "words": "Mark Catesby (1683–1749)" }],
  "scanBy": [{ "field": "category", "words": "Files from the Biodiversity Heritage Library" }]
}
```

The words are on the plate's own file page, or on the fetched page whose address is under `in`: a
person's page, for a year of death the file page does not state, or a book's page. `died` has an
entry for every person the source names as an artist. The credit prints a title in its own
capitals and a date in its own form ("1827–1838" for "between 1827 and 1838"); it adds nothing the
words do not say. Where a page's date is the bracket of a catalogue and not the year of the
plate, the credit says "before" the artist's year of death and not a year somebody worked out.

The import refuses a record that shows a value without such an entry, naming the field.
`check-fetched.py` is the other half: given a folder that holds the fetched files, it finds each
row of `fetched.tsv` by size and SHA-256 and each quoted passage on the page it names.

```bash
scripts/plates/check-fetched.py <folder with the fetched files>
```

The fetched files are not in the repository. A reader who fetches the addresses of the table again
can run the same check, on pages as they are then.

**Who the scan comes from.** `scan.by` is filled only where the page's own words name the institution
the file comes from: its Source field, a category such as "Files from the Biodiversity Heritage
Library", the review of a Flickr upload, or its Permission field; a Collection field counts only
together with a source address that the page itself ties to that institution. An address alone is
not a name, a scanner or a program is not an institution, and neither is whoever uploaded the
file. The name is written as the page writes it, and one name has one spelling across the
pack. Where the page names none, the record has no `scan.by` and the credit names the source
alone.

Two things follow from taking the page's own words. Most of the fifteen names are libraries and
museums, and three plates name something else: a website about birds (two plates) and an auction
house (one). The site's words for the line are therefore "the library, museum or other holder that
the scan comes from", and the line says where a scan comes from, not who operated the scanner.
And the French national library is named twice: "Gallica Digital Library", its digital library, on
the two plates whose pages say "This file comes from Gallica Digital Library", and "Bibliothèque
nationale de France" on the one whose page names the library and its department.

## The four grounds

The ground says what must be true. The record says where that was read.

| `ground` | what must be true | what the record has to hold |
|---|---|---|
| `artist` | everyone the source names as an artist of the plate died more than 100 years ago | `evidence.last` and `evidence.died`: who died last, and the year, 1925 or earlier. `evidence.names`: how every name the source gives is accounted for (below). `read.died`: the words that give each person's year of death |
| `before-1870` | the plate was made before 1870, and the source states that its author died more than 100 years ago | a `date` whose latest year is before 1870, the same year in `evidence.latest`, and that statement in `pageSays.licence` |
| `us-before-1929` | the plate was published in the United States before 1929 | a `date` whose latest year is before 1929, the same year in `evidence.latest`, and `evidence.publishedIn`: `"United States"` |
| `old-publication` | the plate was published more than 140 years ago, and the source states that its author died more than 70 years ago | a `date` that is a year, or a span of years, ending in 1885 or earlier, the same year in `evidence.latest`, and that statement in `pageSays.licence` |

On every ground the source itself has to say that the plate is in the public domain
(`pageSays.licence`). The years are fixed numbers, not "100 years before today": a rule that
loosens by itself every January is one nobody decided.

A source states that an author died long enough ago in its own way. Wikimedia Commons does it with
a tag (`PD-old-100`, `PD-old-70`), a library with a sentence ("died more than 70 years ago"). The
import takes either. `pageSays.licence` holds a page's public-domain marks and licences by the
names of their tags; the tags Commons uses for its own housekeeping are not licences and are left
out.

**The `artist` ground counts everyone the source names as an artist,** not only the artist the
credit prints. What a record accounts for by itself is the page's Artist field. A page can name
people elsewhere: the engravers in a Date field (card 4), the author of the book in a Description
(card 310). Those are counted only where the hand review says who they are, and for most plates it
does not, because they did not make the picture. One did matter: the page of the Toco Toucan's
plate (card 692) has John Gould in its Artist field and says in its Description that the
illustration is by Edward Lear. The review now credits Lear and counts both, and
`test/plates.test.mjs` fails on a record whose own quotes name a maker of the picture, with life
dates, who is not counted. That test reads what a record quotes and nothing else; a page that names
an illustrator in words no record quotes is still for a reader to find. `evidence.names` says how
the names are accounted for:

- `"one"`: the source names exactly one artist, the one the credit prints (`pageSays.artist` is
  that name);
- `"linked"`: the source's page links every name to a person with life dates. They are kept in
  `pageSays.people`, and `evidence.last` is the one of them who died last;
- `"review"`: someone has looked and says who the names are; `evidence.read` says where that is
  written down. For the plates from the survey that is `decisions.json`: its `artists` section by
  the exact field ("J and E Gould E Lear", or a printing firm beside the artists), or the card's
  own `credit` entry when the artist is named elsewhere on the page. Each person's year of death
  is quoted there too, from the field itself or from the person's page.

Where a named person's year of death is stated by no fetched page, the plate goes by its
publication date (`old-publication`) if that is early enough, and is left out if not.

## A licence that asks for credit

The page of a scan can state a licence that asks for credit, in the place of a public-domain mark
or beside one. The site owner decided on 4 December 2026 that such a plate may be in the pack on
three conditions: it is credited in both places a credit stands (under the plate on the bird's
page, and in the list of all credits) with the author, the licence and the link to the source; the
credit says "adapted" where the picture was changed; and a licence with NC (no commercial use) or
ND (no changed picture) stays out, as does a plate whose licence is not clear. A public-domain
scan of the same plate comes first wherever there is one.

**Which licences.** `ALLOWED_LICENCES` in the import lists them by version, as the pages of the
pack's scans state them. Nothing else passes:

| licence | the address of its text, which the credit links | what it asks |
|---|---|---|
| CC BY 2.0 | `https://creativecommons.org/licenses/by/2.0/` | credit |
| CC BY-SA 4.0 | `https://creativecommons.org/licenses/by-sa/4.0/` | credit, and that a changed picture is offered under the same licence |

Another version is another text: read it, then list it, with the address of its text. The texts
were read on 5 December 2026, as they were fetched by the program that fetched the scans:

| address | fetched (UTC) | bytes | SHA-256 |
|---|---|---|---|
| `https://creativecommons.org/licenses/by/2.0/legalcode` | 2026-12-05T06:07:49Z | 35482 | `54e90165f210762daf5f11041456363b31123e0b9eafb25f07129f401f393d89` |
| `https://creativecommons.org/licenses/by-sa/4.0/legalcode` | 2026-12-05T06:07:52Z | 52403 | `90c4db6769d059f7c42902c51ce3a8f91784b488642d63b752060054df7a21d3` |
| `https://creativecommons.org/licenses/by/2.0/` | 2026-12-05T06:07:55Z | 32580 | `f60009ab2cba4c6fd92e65100591ec361de2f79ba54a73f1f071052950d88e95` |
| `https://creativecommons.org/compatible-licenses/` | 2026-12-05T06:21:16Z | 42155 | `58caaf8692eeb9a1c30cf2cc1df2de1229dec053f64d70e0324a3ce457b3a217` |

**What the record holds.** `licence`, with the licence's `name` and `version`, the `url` of its
text and the `author` it asks to be named; `read.licence`, the page's words that state the licence
with its version; and `read.licenceAuthor`, the page's words that name that author. The name is
taken from the page and has to be in the quoted words as it is printed:

```json
"licence": { "name": "CC BY", "version": "2.0", "url": "https://creativecommons.org/licenses/by/2.0/", "author": "Biodiversity Heritage Library" },
"read": {
  "licence":       [{ "field": "Licensing", "words": "This file is licensed under the Creative Commons Attribution 2.0 Generic license." }],
  "licenceAuthor": [{ "field": "Credit", "words": "This file comes from the Biodiversity Heritage Library" }]
}
```

A plate whose page states a public-domain mark and a licence keeps its `ground` and has the
`licence` beside it: the plate is in the public domain, and the scan is credited as the library
that offers it asks. All 35 licensed plates of the pack are of this kind. Their scans were posted
by the Biodiversity Heritage Library under CC BY 2.0, the page of each says so in its licensing
section and in the review of the upload, and it names the library as where the file comes from.
A plate can also rest on a licence alone, with no `ground`. None does today, and the day one is
added the site's two sentences "all in the public domain" have to be reworded with it
(`test/plates.test.mjs` fails until then).

**What the import refuses.** A `licence` without its name, version, address or author, or without
the page's words for the licence and for the author; an author who is not in the words quoted; a
licence or a version that `ALLOWED_LICENCES` does not list; any licence with NC or ND, in the
record or on the page; an address that is not that of the licence's text; a page that names a
licence without its version, that states another licence than the record's, or more than one; and
a page that states a licence that asks for credit while the record has none. Each message names
the field, and `test/plates.test.mjs` shows each refusal on a changed copy of a record.

**What the site shows.** The credit under the plate and the plate's row in the list of credits
have the same line, after the line with the link to the scan's page:
"Adapted (cut to the card) from a scan by Biodiversity Heritage Library under CC BY 2.0."
The licence's name is the link to its text. "Adapted" is said of every licensed plate, because
every picture of the pack is cut to the card from its scan: the paper around the bird is taken
out and the picture is cropped and resized, by plain code. Nothing is redrawn, recoloured, flipped
or retouched, and the list of credits says so above its rows.

**What the licences ask, and where the credit meets it.** CC BY 2.0, section 4: the address of the
licence with every copy (the link); the name of the original author and the title of the work
where they are supplied (the name the page gives, and the credit's first line; the scan's own
title is on the page the source link leads to); the address the licensor ties to the work (the
link to the scan's page); for a changed work, a credit that says how the work was used ("Adapted
(cut to the card) from a scan by"); and that credit where the other credits stand, no less
prominent (it is a line of the same caption). CC BY-SA 4.0, section 3(a), asks for the same things and that a changed
picture is marked as changed.

**The same licence.** CC BY-SA 4.0, section 3(b), also asks that whoever shares a changed picture
offers their own part in it under the same licence, a later version of it or a licence Creative
Commons lists as compatible, names that licence with its address, and puts no further terms on
the picture. So: **a picture in `src/assets/cards/birds-plates` that was cut from a scan under
CC BY-SA 4.0 is offered, as it is cut, under CC BY-SA 4.0,
<https://creativecommons.org/licenses/by-sa/4.0/>**, and its credit on the site ends "This cut
picture is offered under the same licence." The repository's README says under "License" that the
plates are not under the repository's own licence. No plate of the pack is under CC BY-SA today;
`test/plates.test.mjs` shows the rule on a made-up one.

**One plate is still held for its licence.** The page of the Black Vulture's plate (card 32)
states CC BY-SA 4.0 in the words "I, the copyright holder of this work, hereby publish it under
the following license". It names that holder nowhere but as the account that put the file there,
its source field says that the file comes from Gallica Digital Library, and its permission field
says that the file is free of known restrictions under copyright law. So the page does not say
whom the licence asks to be named, and its statements do not fit each other: a plate with an
unclear licence, which stays out. Its line under `held` says so.

**Public domain first.** Before a plate under a licence is added, look for a public-domain scan of
the same plate, and take that one. The import cannot look: it sees one record per card. For the 35
the records hold no other scan of the same plate; nobody searched Wikimedia Commons for one.

## The import

```bash
scripts/plates/import-plates.py            # check everything, then write the credits and the pack's index
scripts/plates/import-plates.py --check    # check only; also fails if the credits file would change
scripts/plates/import-plates.py --list     # print every credit with what its ground rests on, and the plates held back
```

It reads `records.json`, the `held` list of `decisions.json`, the pictures and the card data, and
nothing else. It makes no network request and needs no page of any source at hand; it is plain
Python with no package to install. It writes `src/assets/data/plates.json` (the credits the site
shows) and runs `scripts/images/index-extra-assets.sh`, so `extra-assets.json` lists the pack like
the other packs.

It refuses, naming the plate and the field, when a record lacks what its ground needs (the table
above) or what its licence needs, when a credit has no artist, no date, no source or no page of the scan, when a value the
site shows has no words under `read`, when a record does not name its two fetched files, when a
card id no longer belongs to the bird the plate was picked for, when one scan is used for two
birds, when a picture is missing, is not the one the record describes, or is not cut to the card,
when a licence is not one the pack can credit or its page does not state it clearly ("A licence
that asks for credit", above), and when the pack holds a picture without a record.

To add a plate: fetch its scan and the scan's page, add their rows to `fetched.tsv`, cut the scan
to the card (446 by 684, WebP with transparency; nothing redrawn, recoloured, flipped or
retouched), write its record into `records.json` with the picture's size and SHA-256 and the
page's words for everything the credit shows, and run the import with the folder the picture is
in:

```bash
scripts/plates/import-plates.py --pictures <folder with <id>.webp>
```

## Holding a plate back, and bringing it back

A plate that should not be shown for now keeps its record. It gets one line under `held` in
`decisions.json`, with the reason and the page's words the reason rests on. There are four reasons
today: the file was changed after the scan was made (the page says so, in its file history or, for
card 303, in its "Other versions" field), the file carries a copyright notice, the page states a
licence without saying clearly whom it asks to be named (card 32, above), and the page says that
the plate shows another bird than the card's (the Emu's plate, card 286, which its page calls a
plate of the King Island emu):

```json
"186": { "bird": "Peregrine Falcon", "why": "The file is not the scan as it was made. …", "words": "clean edges" }
```

The next run of the import takes its picture out of the pack, and with it the credit and the
place in the index; the site's count of plates, the list of credits and the note that opens when
the pack is chosen follow, because they are counted from those. To bring the plate back, take the
line out and run the import with the folder that holds its picture. The record still pins the
picture's size and SHA-256, so only the same picture comes back. `test/plates.test.mjs` does both,
on a plate that is in the pack and on one that is held back.

A plate that will never be shown is another matter: its record and picture go, and `drop` in
`decisions.json` says why.

Do not edit a credit in `plates.json` by hand. `test/plates.test.mjs` (`npm run test:data`) holds
the pictures, `records.json`, `fetched.tsv`, `plates.json`, `extra-assets.json` and
`decisions.json` to each other, in both directions, with the hash of every picture; it runs the
import on the committed record, on records changed so that each rule in turn is broken, on a plate
that is held back and brought back, on a made-up plate from a book in a library and on a made-up
plate that rests on a licence alone. With
`PLATES_FETCHED=<folder>` it also runs `check-fetched.py` on that folder.

## Where the first 403 plates come from

They were picked by the plate survey, a separate working folder that is not part of this
repository. For each bird it searched Wikimedia Commons for a public-domain natural-history plate
of that species, graded what it found ("good" or "usable"), re-checked the licence of each pick
and cut the scan to the card. The cutting is plain code: colour distance from the paper, cropping,
resizing. Nothing is redrawn, recoloured, flipped or retouched, and no picture here was made or
edited by an AI model. `records.json` names the survey's commit.

The survey's picks are where the list of files comes from; its reading of the pages is not what
the records rest on. Every one of the 403 renditions and file pages is in `fetched.tsv` as it was
fetched on 4 December 2026. Each rendition is byte for byte the file the survey cut, and the
survey's code, unchanged, cuts the pack's exact picture from it. Each record was then brought up
to its page as fetched: titles lost an author's name the survey had put before them, years the
survey had worked out gave way to the page's own date, and a year of death no file page states is
quoted from the person's own page on Wikimedia Commons. `test/plates.test.mjs` holds what was kept
of the first import (the bird, the file, the picture and the survey's notes of every plate) by
hash.

**Which way a plate faces is not checked.** `plateFaces` is the survey's automatic reading of each
plate. The survey calls these calls noisy (of 409 scans it read twice, 99 came out opposite), and a
look at 56 of the plates found at least 4 read the wrong way, in both directions. The site does
not rely on it: a card that shows a plate always shows the printed direction beside it.

## The hand review

`decisions.json` is the record of looking at every pick of the survey beside its source scan:
every pale or white bird, every "usable" pick, and every credit with no year or no named artist. A
second pass looked at every cut-out for lines and patches of paper left from the scan, and at
every Artist field. Its outcome is in `records.json`, and the test holds the two to each other.

- `held`: the plates that are held back (above). The import reads this section and no other.
- `drop`: the 51 plates left out for good, each with the reason: a plate shared with other species
  on which the card's bird does not lead, or whose scan is already used for another card (17); a
  cut-out that kept a line or a patch of paper from the scan (16); a Commons file that is a
  retouched or restored copy (6); a pale bird lost with the paper (5); the wrong or a doubtful
  species (2); a plate that reads badly at card size (2); a licence ground the file page does not
  show (2); a photograph of an album page with no artist and no date (1). No plate listed here may
  be in the pack.
- `regrade`: "good" picks that are only "usable".
- `credit`: credits corrected against the file page: a book, a year, an artist, a ground.
- `artists`: who a scan's Artist field names, for the `artist` ground (above), the name to print,
  and where each person's year of death was read.
- `books`: book names the survey had shortened; the credit prints the title as the page writes it.
- `species`: plates that are kept although the scan's own title names another species, and why.
- `also`: plates that show a second species beside the card's bird; the credit says which.

## The strings

The option's name, the text of the note that opens when it is chosen,
the credit's words, the four paragraphs of the list of credits and the four grounds are in
`strings.json`, under `strings`. `add-strings.py` appends any that are missing to the `Other` sheet
of `i18n/template.xlsx`, runs `scripts/transform/sync-i18n-sheets.py` to copy them into every
language's workbook, and regenerates `src/assets/data/i18n/*.json`. It adds nothing that is
already there, so it can be run again after `master` has changed a workbook; `--check` only
reports.

Some strings come with translations, under `translations` in the same file, one section per
language. The script writes each into its workbook's `Translated` cell if that cell is empty, and
never changes a cell that has a text: a translator who words one better in the workbook keeps their
wording. A string without a translation shows in English until a translator fills it in. Today
every string of the feature is translated in nine languages (German, Danish, Spanish, French,
Japanese, Dutch, Polish, Portuguese, Ukrainian), except where the word is the same as the English
one; no native speaker has read those translations. Lithuanian and Turkish are still in English.
The three strings about a licence (the credit's line, the sentence about the same licence and the
list's paragraph) came later and without translations, and show in English in every language.
The names of artists, works, libraries and sources are not strings: they are printed as the record
has them, in every language.

When a string is reworded, its old wording has to leave the workbooks, or translators keep being
shown a row nothing uses. The script only adds. So: take the twelve workbooks and the language
files as the default branch has them, and run the script again.

`{plates}` and `{birds}` in a string are where the site puts a number, `{institution}` and
`{source}` where it puts a name, `{licence}` and `{author}` where it puts a licence's name (the
link to its text) and whom the licence asks to be named. A translation may move them and must
keep both; `test/plates.test.mjs` fails on one that does not, and the site prints the English
line in the place of one that lost a name.
