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
| `cut-plate.py` | cuts a scan to the card: the cutter every picture of the pack was cut with. `--check` cuts them all again and compares |
| `requirements.txt` | the three packages the cutter needs, pinned; nothing else in this folder needs a package |
| `decisions.json` | `held`: the plates that have a record and are held back, each with the reason. And the hand review of the plates the plate survey proposed: which were left out and why, which credits the survey had wrong, who each scan's Artist field names; under `again`, the birds it left out that have a plate from another scan |
| `strings.json` | the interface strings of the feature, with a note for translators on each |
| `add-strings.py` | adds those strings to the translation workbooks |

## What the pack holds

<!-- numbers -->
The pack holds 454 plates: 418 birds and 36 hummingbirds; 392 are files of Wikimedia Commons and 62 are leaves of books at the Internet Archive. The scans of 35 of them are under a licence that asks for credit, 35 under CC BY 2.0 and 0 under CC BY-SA 4.0, and their credits name it. 23 more have a record and are held back: 8 whose file was changed after the scan was made, 1 whose file carries a copyright notice, 1 whose page states a licence without saying clearly whom it asks to be named, 1 whose page says that the plate shows another bird, 7 whose cut loses a pale bird with the paper, and 5 whose bird stands in a painted scene. 238 credits name who the scan comes from.
<!-- /numbers -->
`import-plates.py --check` prints the count, and `test/plates.test.mjs` fails when this paragraph
no longer agrees with the records.

Every picture is a scan, cut to the card, and the pack has two sources.

**Files of Wikimedia Commons.** The scans and their file pages
were fetched on 4 December 2026, each file once, one request at a time and at least five seconds
apart, by a program that names this repository to the server in every request. What was asked for
is pages of `commons.wikimedia.org` and renditions of the files on `upload.wikimedia.org`, each by
its own address: no search and no API. `fetched.tsv` lists every one of those files, and the
times are in it. The pictures themselves were cut a day earlier, by the plate survey, from its own
fetch of the same renditions; every rendition in the table is byte for byte the file its picture
was cut from ("Where the first 403 plates come from", below). So the table says what each file was
when it was fetched on 4 December, not that this was the only time anyone asked for it.

**Leaves of books at the Internet Archive.** For each book the table has its record at the Archive
(`https://archive.org/metadata/<item>`), for each plate the picture of its leaf from the Archive's
book reader, and for some volumes the text of the scan, where a record quotes a title page or the
account of a plate. The address of a leaf's picture asks for a width of 960 pixels (`_w960`), and
the reader answers with the next size it has, not with that width: the files are between 1,011
and 1,887 pixels wide, and none is 960. Whoever cuts a plate again cuts it from the file the table
pins by its hash, whatever its width. They were fetched on 4 and 5 December 2026, one request at a time and at
least three seconds apart, by a program that tells the Archive this repository and the AI model
that is asking. The table lists the files the records rest on, each with the time of the request
that the copy the record quotes came from. The records of three of the books had been asked for
once before and were asked for again; every other file was fetched once. Finding the books took
other requests, which are not in the table.

## What a plate needs

A plate can come from any source that is in the public domain, or under one of the two licences
the pack can credit ("A licence that asks for credit", below), and that gives the same record. A
file on Wikimedia Commons is one such source; a book at the Internet Archive, with the leaf the
plate is on, is the other the pack has ("A plate from a book at the Internet Archive", below). The
record is ours: it is written into `records.json`, and the import reads it from there, not from a
page of the source.

One entry per plate, by card id:

| field | what it holds |
|---|---|
| `bird`, `scientific` | the card the plate is for; the import refuses when that card id is another bird |
| `artist`, `work`, `date` | the credit as the site prints it. `work` is there only where the record quotes a fetched page for the title, and is never guessed. Some plates have none although their page names a book or a journal as its source ("The Ibis, ser. 2, vol. 1"): those words are a citation, and the pack makes no title out of one |
| `source.name`, `source.page` | what the source is called, and the address of its page for the plate. For a book: the book's record |
| `scan.page` | the address of the scan's own page. For a book: the leaf. For a file on Wikimedia Commons the file page is both, and `scan.file` and `scan.original` are the file's name and address |
| `scan.by`, `scan.cite` | the library, museum or other holder the scan comes from, where the scan's page names one (below); and the citation it asks for, which the credit then prints in the place of the name |
| `ground` | why the plate is in the public domain: one of the five grounds below. A plate that rests on a licence alone has none |
| `evidence` | what the ground rests on, and `evidence.read`: where that was read |
| `licence` | the licence that asks for credit, where the scan's page states one, beside the ground or in its place: `name` and `version` ("CC BY", "2.0"), `url` (the address of its text) and `author` (whom it asks to be named, as the page names them) |
| `fetched` | the two files the plate rests on, by address and SHA-256: the scan's page, and the rendition the picture is cut from. Both are rows of `fetched.tsv`. For a plate from a book the page is the book's record, one row that the plates of the book share |
| `read` | where each thing the site shows was read, in the words of a fetched page (below) |
| `pageSays` | the source's page in its own words: who it names as the artist (`artist`), its dates (`date`, `publicationDate`), and its licence or public-domain statement (`licence`); where it links the artists to people with life dates, their names and years of death (`people`). For a book: the fields of its record, and in the place of `licence`, where the record gives no statement of rights, `rights`: `"none"` where it says nothing about rights at all, `"notice"` where all it says is a copyright notice of long ago, which is then quoted under `copyrightNotice` with the field it stands in and its year |
| `also` | other species plainly visible on the plate, by scientific name |
| `cut` | the settings the picture was cut with, where it was not cut with none ("The cut", below) |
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

The import refuses a record that shows a value without such an entry, naming the field, and a
record whose entry does not hold the value: every name of the artist line, the title (unless the
entry says that the review worded it, `"wording"`), every year of the date, the name of the
library and each second species have to be in the words quoted for them. It reads the record and
nothing else, so it cannot know that the words are on the page.
`check-fetched.py` is the other half: given a folder that holds the fetched files, it finds each
row of `fetched.tsv` by size and SHA-256 and each quoted passage on the page it names. For a book
it also reads what the fetched record says about rights, in the names of its fields and in their
words, and fails on anything the plate's record does not quote ("A plate from a book at the
Internet Archive", below).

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

## A plate from a book at the Internet Archive

The record of such a plate is the same record, read from other files:

- `source.page` is the book's page at the Archive (`https://archive.org/details/<item>`), and
  `scan.page`, which the credit links to, is the leaf in the book reader
  (`…/page/n<leaf>/mode/1up`).
- `scan.by` is the library the scan comes from: the `contributor` field of the book's record,
  whole and in its spelling. The credit reads "Scan: Smithsonian Libraries, via Internet Archive".
- `fetched.page` is the book's record (`https://archive.org/metadata/<item>`). The plates of one
  book share it, so `fetched.tsv` has it once, as a `book` row without a card; `fetched.rendition`
  is the picture of the leaf, the plate's own row. That picture's address has a query, the only
  kind of address in the table that may.
- `read` quotes three kinds of place. An entry with a `field` quotes that field of the book's
  record, whole: the title for the work, the contributor for the library, the publisher for where
  the book came out, the volume or the date for the year. An entry with an address under `in`
  quotes the text of a scan as a machine read it: a year that only the volume's title page gives,
  or, under `name`, the heading or the list of names of the plate's account.
  `check-fetched.py` finds both. An entry with `"on": "plate"` quotes words printed on the plate
  itself: the line under the picture that says who drew it and who put it on stone, and, under
  `name`, the name the plate prints for its bird. Those were read on the fetched picture, and no
  script reads them: `check-fetched.py` counts them and says so. A remark about such words (that
  a line under them is in the gutter of the scan) stands beside them under `note`, not in them.
- **The name the plate prints is what ties the plate to the card, and an old book prints old
  names.** Where the printed words hold the card's English name or its scientific name, that is
  the tie. Where they hold neither (35 of the plates from books that have a record: an older
  genus, an older English or a French name, a species word of another gender, or a name that is no
  longer the bird's at all), the plate has a line under `species` in `decisions.json` that says
  which name ties it to the bird and where that name stands. For 16 of them the name is not on the
  plate, and the record quotes it under `read.name` from a text in the fetch table: the heading
  or the list of names of the plate's account in the same volume, and for two plates a second
  book (Gould's own *Handbook to the Birds of Australia* of 1865 for Lewin's Honeyeater, whose
  plate prints *Ptilotis chrysotis*; Cassin's *Illustrations* for the Pacific Sea-Eagle, whose
  plate in Temminck is headed *Falco leucopterus*). Of the lines, 20 also say that Wikidata lists
  an old name as a synonym of the species; that was read in Wikidata's entries on 3 December
  2026, the entries are not among the fetched files, and no script reads them: the test holds
  only that the entry named is the one `scripts/species/wikidata.json` has for the card's
  scientific name. `test/plates.test.mjs` fails on a plate from a book that prints neither name
  and has no line, on a line that says a name is quoted where the record quotes none, and on a
  quote from a file that is not in the table. That an old name is a name of the card's bird is
  still a judgement, and the lines are where to read it.
- The work is printed as the record's title writes it, in the credit's capitals: "Birds of Asia"
  without an article, because that is the record's title.
- `pageSays.licence` is what the record states about rights, and `pageSays.licenceField` the
  field it stands in. "Public domain. The BHL considers that this work is no longer under copyright
  protection.", "Not in copyright" and `NOT_IN_COPYRIGHT` are such statements; "no known copyright
  restrictions" alone is not. Where the record gives no such statement, the plate's record has
  no `licence` and says under `rights` what the record of the book does hold: `"none"` where it
  says nothing about rights at all, and `"notice"` where all it says is a copyright notice of
  long ago, quoted under `copyrightNotice` with its field and its year. The credit says either
  ("What a ground can have beside it", below). `check-fetched.py` holds all of this to the
  fetched record, in both directions: the statement or the notice is a value of the field the
  plate's record names, and every field of the fetched record that speaks of rights, by its name
  or by its words (copyright, rights, a licence, the public domain, ©), is one the plate's record
  quotes. **It reads the words and not only the names of the fields.** Its first form read the
  names, and passed the six plates of Cassin's *Illustrations* as plates whose source states no
  rights: that record has no field about rights, and the second line of its `description` is
  "Copyright 1855 by John Cassin".

The years of death of the artists these plates print (John and Elizabeth Gould, Edward Lear,
Henry Constantine Richter, William Matthew Hart, John Gerrard Keulemans) are quoted from the
people's own pages on Wikimedia Commons, which the table already had.

## The five grounds

The ground says what must be true. The record says where that was read.

| `ground` | what must be true | plates | what the record has to hold |
|---|---|---|---|
| `artist` | everyone the source names as an artist of the plate died more than 100 years ago | 392 | `evidence.last` and `evidence.died`: who died last, and the year, 1925 or earlier. `evidence.names`: how every name the source gives is accounted for (below). `read.died`: the words that give each person's year of death |
| `before-1870` | the plate was made before 1870, and the source states that its author died more than 100 years ago | 17 | a `date` whose latest year is before 1870, the same year in `evidence.latest`, and that statement in `pageSays.licence` |
| `us-before-1929` | the plate was published in the United States before 1929 | 22 | a `date` whose latest year is before 1929, the same year in `evidence.latest`, and `evidence.publishedIn`: `"United States"`. For a book, `read.publishedIn` quotes the record's publisher field, and the import looks in those words for the place: New York, Philadelphia, Washington or Boston (a book from another city of the United States needs its city added to `PLACE_IN_THE_UNITED_STATES` first) |
| `old-publication` | the plate was published more than 140 years ago, and the source states that its author died more than 70 years ago | 17 | a `date` that is a year, or a span of years, ending in 1885 or earlier, the same year in `evidence.latest`, and that statement in `pageSays.licence` |
| `printed-by-1849` | the plate was in print by 1849, so its artist cannot have died after 1955, which is more than 70 years ago | 6 | a `date` that is one year, 1849 or earlier, quoted from the volume (its record or its title page), and the same year in `evidence.latest` |

**`printed-by-1849` is arithmetic, and it is there for plates whose artist's year of death was
read nowhere.** Someone whose plate was in print in 1849 was by then no younger than 16, and nobody
is known to have lived past 122: 1849 − 16 + 122 = 1955. So the artist died in 1955 at the latest,
more than 70 years ago, whoever the artist was. The import has the three numbers (`PRINTED_BY`,
`PAINTER_DEAD_BY`), and the credit prints the two years. The ground asks for one year that was
read, not "c. 1840" and not a span: the six plates are from Temminck's *Nouveau recueil* (1838),
Des Murs' *Iconographie ornithologique* (1849) and Spix's *Avium species novae* (its second volume,
1825, and the first in the edition of 1838). For the two plates of Spix a year of death was read
and is not counted: the title pages say that the plates were engraved by "M. Schmid" of Munich
("Mich. Schmid" in the first volume), and the record of each volume at the Archive names an
illustrator with his dates, "Schmidt, Matthias, 1749-1823, ill". Whether the two are one man is a
judgement, and the ground does not need it; if they are, the two plates would pass on the
`artist` ground as well.

On every ground the source itself has to say that the plate is in the public domain
(`pageSays.licence`), with one exception: a book whose record gives no statement of rights
(`pageSays.rights`). The grounds that rest on years that were read allow that (`artist`,
`us-before-1929`, `printed-by-1849`), and the two that rest on the source's word about its author
do not. Where such a record holds a copyright notice, the import takes it beside `us-before-1929`
only and only for a year before 1929: there the notice cannot matter, because a copyright of such
a year has run out in the United States, and it is one more word that the book was published
there. Beside another ground a notice is for the site owner to rule on, and the import says so.
The years are fixed numbers, not "100 years before today": a rule that loosens by itself every
January is one nobody decided.

A source states that an author died long enough ago in its own way. Wikimedia Commons does it with
a tag (`PD-old-100`, `PD-old-70`), a library with a sentence ("died more than 70 years ago"). The
import takes either. `pageSays.licence` holds a page's public-domain marks and licences by the
names of their tags; the tags Commons uses for its own housekeeping are not licences and are left
out.

### What a ground can have beside it

A credit says why its plate is in the public domain: the ground in words, after the artist, the
work and the year. Three things can be true of a plate that a reader of that ground should be told,
and the credit then says each in a sentence of its own, under the plate and in the list of credits:

| in the record | the credit adds | plates |
|---|---|---|
| `pageSays.rights`: `"none"` | "The source states no rights in its record of the book." The plate stands on the years that were read, and on nothing the source says | 0: no record of the pack says nothing about rights at all; the tests show it on a made-up plate |
| `pageSays.rights`: `"notice"`, with `pageSays.copyrightNotice`: `{"field": …, "words": …, "year": …}` | "The source notes a copyright of 1855 in its record of the book and says nothing else about rights." The plate stands on the years that were read. Cassin's *Illustrations* (Philadelphia, 1862): its record at the Archive has no field about rights, and one line of its description is "Copyright 1855 by John Cassin" | 6 |
| `evidence.painter`: `{"who": …, "died": …}` beside a ground that rests on a year | "Louis Agassiz Fuertes died in 1927." The ground holds as it is written (published in the United States before 1929), and the credit does not leave out that the painter died less than 100 years ago. `read.died` quotes the words that give the year | 0: the one record that has it is held back |

All are fields, not free text: the import refuses `rights` that is neither `"none"` nor
`"notice"`, or that stands beside a statement of rights, or under a ground that rests on the
source's word; a notice that is not quoted with its field and its year, whose words are no
copyright notice or give another year, of 1929 or later, or beside another ground than
`us-before-1929`; and a painter without a year, or whose year no quoted words give. The sentences
are strings of the `Other` sheet like the grounds; the notice's has `{year}` where the year goes.

**Whether the six plates of Cassin's book are shown is the site owner's decision.** They were
taken as plates whose source states no rights, and the credit said so, until the line in the
description was read. Their ground does not rest on the source's word: the book was published in
Philadelphia in 1862 (the record's publisher and date fields), and the notice itself is of 1855.
Holding them back is one line each under `held` in `decisions.json`.

**What the import cannot hold.** `evidence.painter` is for whoever writes the record to fill: the
import checks a painter that is named, and cannot know of one that is not. The same goes for a
record that says the source states no rights: the import reads no fetched file, and it is
`check-fetched.py`, with the fetched record at hand, that finds a line about rights the plate's
record left out. So a new record is not done when the import passes it. It is done when
`check-fetched.py` passes it too, on the folder that holds its files.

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
  is quoted there too, from the field itself or from the person's page;
- `"printed"`: the names are those the plate itself prints under the picture ("J. Gould and H.C.
  Richter del. et lith."), which is how a plate from a book names its artists. `read.artist`
  quotes that line, marked `"on": "plate"`, `pageSays.people` has everyone it names with the year
  of death, and `read.died` quotes each year. The printer the line also names ("Hullmandel &
  Walton Imp.") printed the stone and is not counted as an artist.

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

Another version is another text: read it, then list it, with the address of its text. So is a
port, the licence as the law of one country has it (`CC-BY-2.0-DE`, "Creative Commons Attribution
2.0 Germany", `…/licenses/by/2.0/de/`): what stands after a licence's version is read as part of
the licence, "Generic", "Unported" and "International" are the names of the text that is no port,
and no port is listed. The rule reads Creative Commons BY licences, by their tag, their name in
words or the address of their text, and no other licence: one that asks for credit and is not of
that family (the GNU Free Documentation License, the Free Art License, the "Attribution" tag of
Wikimedia Commons) is for whoever writes the record to see. The texts were read on 5 December
2026, as they were fetched by the program that fetched the scans:

| address | fetched (UTC) | bytes | SHA-256 |
|---|---|---|---|
| `https://creativecommons.org/licenses/by/2.0/legalcode` | 2026-12-05T06:07:49Z | 35482 | `54e90165f210762daf5f11041456363b31123e0b9eafb25f07129f401f393d89` |
| `https://creativecommons.org/licenses/by-sa/4.0/legalcode` | 2026-12-05T06:07:52Z | 52403 | `90c4db6769d059f7c42902c51ce3a8f91784b488642d63b752060054df7a21d3` |
| `https://creativecommons.org/licenses/by/2.0/` | 2026-12-05T06:07:55Z | 32580 | `f60009ab2cba4c6fd92e65100591ec361de2f79ba54a73f1f071052950d88e95` |
| `https://creativecommons.org/compatible-licenses/` | 2026-12-05T06:21:16Z | 42155 | `58caaf8692eeb9a1c30cf2cc1df2de1229dec053f64d70e0324a3ce457b3a217` |

**What the record holds.** `licence`, with the licence's `name` and `version`, the `url` of its
text and the `author` it asks to be named; `read.licence`, the page's words that state the licence
with its version; and `read.licenceAuthor`, the page's words that name that author. The name is
taken from the page and has to be in the quoted words as it is printed, whole: "Library" is not
the name in "the Biodiversity Heritage Library", because a word with a capital stands before it.
That the page gives no fuller name elsewhere is for whoever writes the record:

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
the page's words for the licence and for the author; an author who is not in the words quoted, or
only as a part of a longer name; a licence, a version or a port that `ALLOWED_LICENCES` does not
list; any licence with NC or ND, in the record or on the page; an address that is not that of the
licence's text; a page that names a licence without its version, that states another licence than
the record's, or a second one beside it; and a page that states a licence that asks for credit
while the record has none. Each message names the field, and `test/plates.test.mjs` shows each
refusal on a changed copy of a record.

One tag that offers several versions of one licence is not a second licence. Wikimedia Commons
writes `CC-BY-SA-4.0,3.0,2.5,2.0,1.0` for a file that is offered under each of them, and in words
"3.0 Unported, 2.5 Generic, 2.0 Generic and 1.0 Generic". Such a page states the record's version
where that is among them, and the first of them otherwise. No page of the pack has such a tag;
the test shows the rule on a changed copy of a record.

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
plate from a book does not name the book's page, a leaf of that book, the library its scan comes
from, the book's record and a picture of one of its leaves, when a fact beside a ground is not
whole, when the settings of a cut are not ones the cutter has, when a
card id no longer belongs to the bird the plate was picked for, when one scan is used for two
birds, when a picture is missing, is not the one the record describes, or is not cut to the card,
when a licence is not one the pack can credit or its page does not state it clearly ("A licence
that asks for credit", above), and when the pack holds a picture without a record.

To add a plate: fetch its scan and the scan's page, add their rows to `fetched.tsv`, cut the scan
to the card with `cut-plate.py` (446 by 684, WebP with transparency; nothing redrawn, recoloured,
mirrored or retouched), look at the cut, write its record into `records.json` with the picture's
size and SHA-256, the settings of the cut and the page's words for everything the credit shows,
and run the import with the folder the picture is in:

```bash
scripts/plates/cut-plate.py <scan> <folder>/<id>.webp [--turn 90] [--box left,top,right,bottom]
scripts/plates/import-plates.py --pictures <folder with <id>.webp>
```

## The cut

`cut-plate.py` is the plate survey's cutter, less two options the pack never used (a mirror image
and a frame of another size). It is plain code: it finds the paper's colour, keeps what is clearly
darker or more saturated than the paper, drops small things (a caption, a plate number, specks),
and scales what is left into the card's picture box. No model is in it, and no pixel is redrawn,
recoloured or mirrored: a pixel of the scan is kept or left out. It needs numpy, pillow and scipy
in the versions `requirements.txt` pins, because another version may round a pixel another way.

```bash
scripts/plates/cut-plate.py --check <folder with the fetched files> --jobs 8
```

cuts every picture again from the file its record names and compares the bytes: the 403 of the
first import and every plate from a book, held back or not. With `PLATES_FETCHED=<folder>` the data
test runs it.

A page of a book is not a file someone cropped to the plate: it has a caption, a plate number,
margins, and in some books more. What a record's `cut` may set, and what was set for each book:

| book | how its plates were cut |
|---|---|
| Audubon, *The Birds of America*, octavo edition (1840–44) | as they are: the caption and the plate number under the picture are small and are dropped. Two plates are bound sideways and were turned a quarter turn (`turn`), each the way it is bound |
| Gould, *The Birds of Europe* (1837) | as they are. Fourteen plates are bound sideways and were turned a quarter turn |
| Gould, *The Birds of Australia*, *The Birds of Great Britain*, *Birds of Asia*, *A Century of Birds from the Himalaya Mountains* | as they are |
| Cassin, *Illustrations of the Birds of California, Texas, Oregon, British and Russian America* (1862) | the plates are printed on a tint block, whose edge the cutter takes for a drawn line. Five were cut from a box set just inside the block (`box`, in pixels of the page); the sixth is bound sideways, was turned, and needed no box |
| Temminck, *Nouveau recueil de planches coloriées d'oiseaux*; Des Murs, *Iconographie ornithologique*; Spix, *Avium species novae* | as they are |
| *The Book of Birds* (one plate, held back) | the page has four pictures: a box around the one of the card's bird |
| Fisher, *The Hawks and Owls of the United States*; Sharpe, *Monograph of the Paradiseidae*; Buller, *A History of the Birds of New Zealand* (one plate each, all three held back) | as they are |

`threshold`, `minArea` and `holeArea` are the cutter's own three numbers; no plate needed another
value than the cutter's own.

**Every cut was looked at**, at the card's size, on white, which is the ground the site puts a
plate on, and on a dark ground, which shows paper that was left in. Three things were seen:

- A white bird on white paper is cut away with the paper. Where what is left no longer reads as
  the bird (a white egret, gull or swan; a duck or a hawk whose white breast is gone, so that its
  legs stand apart from it), the plate is held back, for the reason the hand review left such
  plates out of the first import. Where only part of the bird is white and the rest still reads,
  the plate is in the pack: on the site's white ground the missing part reads as white. Ten
  plates are of that kind: the head of the Bald Eagle, the flanks of the eiders, the shoulders
  and thighs of the Pacific Sea-Eagle (card 466), the bellies of the Dovekies (477), the flank
  and collar of the Red-Breasted Merganser (199), the neck of the Grey Heron (142), the ruff and
  the wing patch of the Andean Condor (604), the neck stripes of the Lineated Woodpeckers (644),
  the head and neck of the Orinoco Goose (657) and the thigh patch of the Great Cormorant (393).
  On a ground that is not white each of these would show a hole. The ten are plates from books.
  Of the 35 plates under a licence, laid on a coloured ground, three are of that kind too: the
  flanks and breast of the Maned Duck (311), the neck of the Pink-Eared Duck (324) and the neck
  and the white of the tail of the Great Hornbill (394).
- A plate whose drawing runs to the edge of the page ends there in a straight line. Those are in
  the pack as they are.
- A plate whose bird stands in a painted scene has no paper behind the bird to tell from it. Five
  such plates from books were cut as a trial (one each from Audubon's water birds, Gould's
  *Australia*, Buller's *History of the Birds of New Zealand*, Sharpe's *Monograph of the
  Paradiseidae* and *The Book of Birds*), and they and every other plate of that kind from a book
  at the Internet Archive are held back until it is decided whether the site shows them. **The
  pack is not without such plates.** The first import, of files of Wikimedia Commons, has birds
  that stand in a vignette of ground, water and sky, which the survey's cutter kept with the bird:
  the American Oystercatcher (card 9), the Common Kingfisher (84), the House Sparrow (152), the
  Common Cuckoo (81), the Snowy Owl (224), the Wrybill (357) and the Malleefowl (310) are seven of
  at least 22, and the American White Pelican (12) is kept whole as a rectangle with its border.
  Nobody has gone through all 392 for this. So the question that is open is not whether the site
  shows a bird in its scene at all, it does, but whether the plates from books whose scene fills
  the page are taken in too, and the list of credits says only that those are held back for now.

## Holding a plate back, and bringing it back

A plate that should not be shown for now keeps its record. It gets one line under `held` in
`decisions.json`, with the reason and what the reason rests on: the page's words (`words`), the
licence the page states (`licence`), or what a look at the cut showed (`seen`). There are six
reasons today: the file was changed after the scan was made (the page says so, in its file history
or, for card 303, in its "Other versions" field), the file carries a copyright notice (of 2012, in
the file's embedded data; the notice of 1855 in the record of Cassin's book is another matter, see
"What a ground can have beside it"), the page states a licence without saying clearly whom it asks
to be named (card 32, above), the page says that the plate shows another bird than the card's (the
Emu's plate, card 286, which its page calls a plate of the King Island emu), the cut loses a pale
bird with the paper, and, for a plate from a book, the bird stands in a painted scene ("The cut",
above):

```json
"186": { "bird": "Peregrine Falcon", "why": "The file is not the scan as it was made. …", "words": "clean edges" }
"484": { "bird": "Ivory Gull", "why": "The cut loses the bird. …", "seen": "a white gull on white paper: the cut keeps its legs and the rock and loses the bird" }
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
that is held back and brought back, on two made-up plates from a book at the Internet Archive,
one of them with both facts beside its ground, and on a made-up plate that rests on a licence
alone. With `PLATES_FETCHED=<folder>` it also runs `check-fetched.py` and `cut-plate.py --check`
on that folder.

## Where the first 403 plates come from

They were picked by the plate survey, a separate working folder that is not part of this
repository. For each bird it searched Wikimedia Commons for a public-domain natural-history plate
of that species, graded what it found ("good" or "usable"), re-checked the licence of each pick
and cut the scan to the card. The cutting is plain code: colour distance from the paper, cropping,
resizing. Nothing is redrawn, recoloured, flipped or retouched, and no picture here was made or
edited by an AI model. `records.json` names the survey's commit. The plates from books at the
Internet Archive are not the survey's: they were found by a search of the Archive's bird books for
the birds that had no plate, and cut here.

The survey's picks are where the list of files comes from; its reading of the pages is not what
the records rest on. Every one of the 403 renditions and file pages is in `fetched.tsv` as it was
fetched on 4 December 2026. Each rendition is byte for byte the file the survey cut, and the
survey's cutter, which is `cut-plate.py` here, cuts the pack's exact picture from it. Each record was then brought up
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
  be in the pack, and a bird listed here has a record only under `again`.
- `again`: the birds under `drop` that have a plate after all, from a book at the Internet
  Archive. What was dropped was a file of Wikimedia Commons; the record is of another scan of the
  plate, or of another plate. Each entry says why the reason for the drop does not hold for it
  (the library's scan keeps no paper in its cut; the octavo edition gives the species a plate of
  its own; the leaf is as the library scanned it and no retouched copy), or that it holds again
  and the plate is held back.
- `regrade`: "good" picks that are only "usable".
- `credit`: credits corrected against the file page: a book, a year, an artist, a ground.
- `artists`: who a scan's Artist field names, for the `artist` ground (above), the name to print,
  and where each person's year of death was read.
- `books`: book names the survey had shortened; the credit prints the title as the page writes it.
- `species`: plates that are kept although the scan's own title names another species, and why.
- `also`: plates that show a second species beside the card's bird; the credit says which.

## The strings

The option's name, the text of the note that opens when it is chosen,
the credit's words, the four paragraphs of the list of credits, the five grounds, the three
sentences a ground can have beside it and the two about a licence are in `strings.json`, under `strings`. `add-strings.py` appends any that are missing to the `Other` sheet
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
`{source}` where it puts a name, `{artist}` and `{year}` a name and a year of death, `{licence}`
and `{author}` a licence's name (the link to its text) and whom the licence asks to be named. A
translation may move them and must keep both; `test/plates.test.mjs` fails on one that does not,
and the site prints the English line in the place of one that lost a name.
