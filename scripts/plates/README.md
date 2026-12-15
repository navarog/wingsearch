# scripts/plates/ — the historical plates

"Historical plates", the last option of the site's "Bird display" select, paints every bird that
has one with a plate from an old bird book. The page of such a bird shows the plate whole with its
credit under it to every visitor, whatever is chosen there. This folder is where the pack's record is kept and
where it is decided whether a plate may be shown. Like everything in `scripts/`, nothing here runs
in a build; `test/plates.test.mjs` runs the import in CI, to hold the pack to its rule.

| | |
|---|---|
| `records.json` | the record of every plate: its credit, where it comes from, the two files it was fetched as, why it may be shown, what that rests on, the licence that asks for credit where its page states one, with the licence its picture is offered under where that is a ShareAlike licence, and where each thing the site shows was read |
| `fetched.tsv` | every file that was fetched for the pack: its address, the time of the request, its size and its SHA-256 |
| `check-fetched.py` | finds every file of that table, and every passage a record quotes, in a folder that holds the fetched files |
| `import-plates.py` | checks every record and its picture, and writes the credits the site shows and the list of the picture files that are offered under a ShareAlike licence |
| `cut-plate.py` | cuts a scan to the card: the cutter every picture of the pack was cut with. `--large` also writes the larger picture a card's page draws on a screen with more device pixels. `--check` cuts them all again and compares |
| `style/` | the tool that edits a plate after the cut (a frame or a painted background taken away, a cut edge softened), its rules and the masks it reads: [style/README.md](style/README.md). `plate_style.py check` makes every edited picture again and compares, and `plate_style.py large` writes the larger picture of an edited plate for a card's page |
| `requirements.txt` | the three packages the cutter and `style/plate_style.py` need, pinned; nothing else in this folder needs a package, but for the one step that makes a mask (`style/requirements-mask.txt`) and the upscaler's script |
| `upscale-plate.py` | enlarges the cut of a plate whose scan is too small for a card's page, with a network that is not in this repository, and holds what it made to its cut ("Where the scan is small: an upscaler" below) |
| `requirements-upscale.txt` | what that script needs: the cutter's three packages and PyTorch for a CPU, pinned |
| `plate-boxes.mjs` | measures where the bird is in every picture and writes the two files a card's page frames its plate with. `--check` writes nothing |
| `webp-alpha.mjs` | reads which pixels of a WebP picture are drawn, from the file's own bytes; `plate-boxes.mjs` measures with it |
| `decisions.json` | `held`: the plates that have a record and are held back, each with the reason. `scenes`: the plates from books whose bird stands in a painted scene, each with what became of it. And the hand review of the plates the plate survey proposed: which were left out and why, which credits the survey had wrong, who each scan's Artist field names; under `again`, the birds it left out that have a plate from another scan |
| `strings.json` | the interface strings of the feature, with a note for translators on each |
| `add-strings.py` | adds those strings to the translation workbooks |

## What the pack holds

<!-- numbers -->
The pack holds 657 plates: 618 birds and 39 hummingbirds; 530 are files of Wikimedia Commons and 127 are leaves of books at the Internet Archive. The scans of 44 of them are under a licence that asks for credit, 42 under CC BY 2.0 and 2 under a ShareAlike licence, and their credits name it. 4 picture files of the pack are offered under a ShareAlike licence. 14 of the leaves were cut with their painted scene left out, and their credits say that they were edited. 10 more have a record and are held back: 2 whose file was changed after the scan was made, 2 whose page says that the plate shows another bird, 1 whose cut loses a pale bird with the paper, 1 whose bird cannot be taken out of its painted scene whole, and 4 held to be looked at again. 390 credits name who the scan comes from.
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
That is the 399 records that are still of the first import's 403. Twenty more are of files that
were found later, by the bird's name ("The plates found by the bird's name", below): their file
pages and renditions were fetched in the same way on 4 December 2026, one rendition on 5 December,
each once, and their pictures were cut here on 5 December from those very files. Seven more files
were found in the same way and their pictures cut on 7 December ("More files found by the bird's name",
below). More files of
that search and of that day's fetch were cut later, on 7 December, for an edit ("The files that
were cut later, for an edit", below). One record, the
American Bittern's (card 4), was of the first import and is now of another file, a wider scan of
the same plate, fetched on 5 December ("The American Bittern's wider scan", below).
Three more files found by the bird's name came in on 7 December 2026, each through an edit after
the cut ("Three more files", in that section). Nine more came on 10 December 2026, of file pages
that were fetched on 9 December and renditions that were fetched on 4 or 9 December ("The plates
of 10 December 2026", in that section). Nine more
files of that search have pictures that were cut on 10 December 2026 too, of file pages that were fetched
on 9 December and renditions that were fetched on 4 or 10 December ("More plates of 10 December 2026", in that section).
Five more files found by the bird's name had their pictures cut on 10 December 2026, of file pages
that were fetched on 9 December and renditions that were fetched on 4 or 10 December
("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", in that section).
Eight more came with file pages that were fetched on 11 December
and renditions that were fetched on 4, 5 or 11 December ("The plates that were edited on 11 and 12 December 2026", in that section).
One more came with a file page that was fetched on 11 December
and a rendition that was fetched on 11 December ("The plate that was edited on 12 December 2026: card 321", in that section).

**Leaves of books at the Internet Archive.** For each book the table has its record at the Archive
(`https://archive.org/metadata/<item>`), for each plate the picture of its leaf from the Archive's
book reader, and for some volumes the text of the scan, where a record quotes a title page or the
account of a plate. The address of a leaf's picture asks for a width of 960 pixels (`_w960`), and
the reader answers with the next size it has, not with that width: the files are between 989
and 1,892 pixels wide, and none is 960. Whoever cuts a plate again cuts it from the file the table
pins by its hash, whatever its width. They were fetched from 4 to 12 December 2026, one request at a time and at
least three seconds apart, by a program that tells the Archive this repository and the AI model
that is asking. The table lists the files the records rest on, each with the time of the request
that the copy the record quotes came from. The records of three of the books had been asked for
once before and were asked for again, and the picture of one leaf, the Orange-Breasted Bunting's,
had been asked for the day before under another address of the same page, which the table does
not have; every other file was fetched once. Finding the books took
other requests, which are not in the table. Two more files of the Archive came into the table on
8 December 2026, for a plate that is a file of Wikimedia Commons: the Archive's page of one volume
and the text of that volume's scan ("Who drew the Southern Rough-Winged Swallow's plate", below).

## What a plate needs

A plate can come from any source that is in the public domain, or under one of the licences
the pack can credit ("A licence that asks for credit", below), and that gives the same record. A
file on Wikimedia Commons is one such source; a book at the Internet Archive, with the leaf the
plate is on, is the other the pack has ("A plate from a book at the Internet Archive", below). A
picture need not be a plate of an old book: a person's own picture of our own time passes with the
same record, on the licence its maker gave it or on their CC0, and no such picture is in the pack
today. The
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
| `ground` | why the plate is in the public domain: one of the seven grounds below. A plate that rests on a licence alone has none |
| `evidence` | what the ground rests on, and `evidence.read`: where that was read |
| `licence` | the licence that asks for credit, where the page of the scan or of the picture states one, beside the ground or in its place: `name` and `version` ("CC BY", "2.0"), `url` (the address of its text) and `author` (whom it asks to be named, as the page names them); `of`, `holder`, `title` and `notice` where they apply; and for a ShareAlike licence `offered` (the licence this site's picture is offered under) and `freer` (which freer pictures of the bird were looked at). "A licence that asks for credit", below, has each |
| `fetched` | the two files the plate rests on, by address and SHA-256: the scan's page, and the rendition the picture is cut from. Both are rows of `fetched.tsv`. For a plate from a book the page is the book's record, one row that the plates of the book share |
| `read` | where each thing the site shows was read, in the words of a fetched page (below) |
| `pageSays` | the source's page in its own words: who it names as the artist (`artist`), its dates (`date`, `publicationDate`), and its licence or public-domain statement (`licence`); where it links the artists to people with life dates, their names and years of death (`people`). For a book: the fields of its record, and in the place of `licence`, where the record gives no statement of rights, `rights`: `"none"` where it says nothing about rights at all, `"notice"` where all it says is a copyright notice of long ago, which is then quoted under `copyrightNotice` with the field it stands in and its year |
| `also` | other species plainly visible on the plate, by scientific name |
| `cut` | the settings the picture was cut with, where it was not cut with none ("The cut" and "Painted scenes", below) |
| `scene` | `"removed"` where the plate's painted scene was left out of the cut, and only there. The credit then says "Edited for Wingsearch: painted scene removed." ("Painted scenes", below) |
| `shows` | `"female"` where the plate shows the female alone and its sheet has no other figure of the bird, with the words that rests on under `read.shows` or, where nothing says it, the note `sex-from-plumage` in their place. The credit then says so: in the sentence about the name the plate prints where the sheet letters a word for the female, and in a sentence of its own where it letters none ("Four answers of 11 December 2026", below) |
| `notes` | only where something is not known of the plate, or is so of it and has to be said: a list of notes, each with its `kind` and what the kind rests on. The credit says each in a sentence of its own ("A credit says what is not known", below) |
| `picture` | size and SHA-256 of the picture the cutter makes from the scan. Where the plate has no `edit`, that is `src/assets/cards/birds-plates/<id>.webp` |
| `edit` | only where the plate was edited after the cut ("The edit", below): the outcome, one sentence on why, the operations, the masks with their hashes, the model the masks were made with and its prompts, the words the credit adds, and under `edit.picture` the size and SHA-256 of the edited picture, which is then the pack's file |
| `large` | where the plate has a larger picture for a card's page: the size, the bytes and the SHA-256 of `src/assets/cards/birds-plates/large/<id>.webp`, the size of the bird in the scan (`scan`) and, where an upscaler enlarged it, the upscaler under `upscaled` ("The larger picture on a card's page", below). Of a plate with an `edit` it is the larger picture of the edit, which `style/plate_style.py large` writes and pins, and never an upscaler's |
| `grade`, `speciesCheck`, `plateFaces`, `printedFaces` | notes of the plate survey on the plates it picked; nothing reads them. A plate found later by the bird's name has a `grade` only, the note made when it was found, and a plate from a book has none of the four |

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
person's page, for a year of death the file page does not state, a book's page or, for one
name, the page that Wikispecies has for the card's species. For one file of Wikimedia Commons
(card 681) a book's page is the Internet Archive's own page of the volume that the file page links
as its source, and the text of that volume's scan as that page links it
(`https://archive.org/stream/<item>` and `…/<item>_djvu.txt`). `died` has an
entry for every person the source names as an artist. The credit prints a title in its own
capitals and a date in its own form ("1827–1838" for "between 1827 and 1838"); it adds nothing the
words do not say. Where a page's date is the bracket of a catalogue and not the year of the
plate, the credit says "before" the artist's year of death and not a year somebody worked out.

A file of Wikimedia Commons that was found by the bird's name quotes one thing more, under
`name`: the words of its page that give the card's scientific name or, for a file whose page
gives only an older name, that name and the name the print is lettered with, and where the
second step of its tie rests on Wikispecies the words of that page too ("The plates found
by the bird's name", below).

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
- **A plate can name nobody.** Where its lettering has no line that says who drew it or put it
  on stone, the credit's artist is `artist not named`, in these words (the site owner's ruling of
  5 December 2026). `read.artist` then quotes the whole lettering that was read on the plate, marked
  `"on": "plate"`, so that what was read is on record, and the plate stands on a ground that
  asks for no artist. The import refuses the words without that entry, and beside the `artist`
  ground; `test/plates.test.mjs` shows both refusals, and the words taken, on changed copies of
  records. Whether the quoted lettering names somebody is read by a person, as every quote
  marked `"on": "plate"` is: no script can tell, and a record that says `artist not named`
  beside a quoted "del." line would pass.
- **The name the plate prints is what ties the plate to the card, and an old book prints old
  names.** Where the printed words hold the card's English name or its scientific name, that is
  the tie. Where they hold neither (70 of the plates from books that have a record: an older
  genus, an older English or a French name, a species word of another gender, a name that is no
  longer the bird's at all, or, on the card of a race, the name of the species alone), the plate has a line under `species` in `decisions.json` that says
  which name ties it to the bird and where that name stands. For 48 of them the name is not on the
  plate, and the record quotes it under `read.name` from a text in the fetch table: the heading
  or the list of names of the plate's account in the same volume, for two plates a list of the volume's own
  (its list of illustrations for Cassin's Finch's, card 65, below, and its lists of the birds collected and of its plates
  for the Verdin's, card 700, which give the figure under another genus, so that the line says that its last step rests
  on Wikispecies), and for twenty plates a second
  book (Gould's own *Handbook to the Birds of Australia* of 1865 for Lewin's Honeyeater, whose
  plate prints *Ptilotis chrysotis*, and for the Noisy Miner, whose plate prints *Myzantha garrula*; Cassin's *Illustrations* for the Pacific Sea-Eagle, whose
  plate in Temminck is headed *Falco leucopterus*; and the British Museum's *Catalogue of the
  Birds* for fourteen plates of Audubon, of Cassin, of Gould, of Spix and of Temminck, each of which a volume of the
  Catalogue enters by its book, volume and plate number: eight under the name the card has, among
  them the Red-Legged Seriema, whose plate in Temminck is lettered *Cariama de Marcgrave* and
  whose text is headed *Dicholophus cristatus*, and the Greater Flamingo, whose plate in Gould is lettered *Phoenicopterus ruber*, a name that the Catalogue lists there as not Linnaeus's bird of that name, and the Plain Chachalaca, whose plate in Cassin is lettered *Ortalida poliocephala*, a name that the Catalogue lists there as not Wagler's bird of that name; the
  Bullfinch under *Pyrrhula europaea*, which the Catalogue keeps as a species beside
  *Pyrrhula pyrrhula* and also lists as *Pyrrhula pyrrhula europaea*, read here as the western
  race of the card's species, which is a judgement; the New Holland Honeyeater in an
  account that gives a name which Wikispecies has as an earlier name of the card's: that line
  says that its last step rests on Wikispecies, which volunteers write. Its page for the species
  is a row of the fetch table, a `species` row, and the record
  quotes its "Certhia novaehollandiae (protonym)" under `read.name`, with a note; the test takes
  a page of Wikispecies for the name of a bird whose line says that its tie rests on it, and for
  nothing else; and
  the Savanna Hawk, whose plate in Temminck is lettered *Buse roussâtre* and whose account
  there is headed *Falco rutilans*, in an account whose list of names has the card's
  *Buteogallus meridionalis*;
  and the Yellow-Headed Caracara, whose plate in Spix is lettered *Milvago ochrocephalus*, in an
  account whose list of names has the species word of the card's *Daptrius chimachima* under two other genera;
  and the Eurasian Marsh-Harrier, whose plate in Gould is lettered *Circus rufus*: the Catalogue enters that plate among
  the names of the species it heads *Circus æruginosus*, and Hartert's *Die Vögel der paläarktischen Fauna*
  heads the same bird *Circus aeruginosus aeruginosus*;
  and the Tropical Kingbird, whose plate in Spix is lettered *Muscicapa furcata*: the Catalogue enters that plate among
  the names of the species it heads *Tyrannus melancholicus*;
  and G. R. Gray's *Genera of Birds* for the Great Indian Bustard, whose plate in J. E. Gray's *Illustrations of
  Indian Zoology* is lettered *Otis Edwardsii*: the *Genera* enters that plate with *Otis nigriceps* as another
  name of its bird, which Wikispecies has as the name the card's *Ardeotis nigriceps* was first described under,
  so that this line too says that its last step rests on Wikispecies;
  and the House Finch's plate through Robert Ridgway's *The Birds of North and Middle America* (part 1, 1901), which enters Audubon's account of the Crimson-fronted Purple Finch, in part, under a race of the House Finch;
  and the White-Crested Laughingthrush, whose plate in Gould's *Century of Birds from the Himalaya Mountains* is lettered *Garrulus leucolophus*: the Catalogue enters that plate, by its book and plate number, among the names of the species it heads *Garrulax leucolophus*;
  and Hartert's *Die Vögel der paläarktischen Fauna* alone for the Great Grey Owl, whose plate in Gould is lettered *Strix Lapponica* and *Surnia cinerea* under its English title: Hartert has *Strix lapponica* as the name of the Lapland race of *Strix nebulosa* and *Strix cinerea* among the names of its American race;
  and the Qupanuaq, whose plate in Audubon is lettered *Harris' Finch*: the Catalogue enters that plate as *Fringilla harrisii* among the names of the species it heads *Zonotrichia querula*).
  Five more plates from books print neither name of their cards and have no line under `species`: the
  Greater Prairie-Chicken's (card 139, `name-tie-unlettered`), the Inca Dove's (card 154,
  `name-tie-list`), the Northern Bobwhite's (card 174, `name-tie-book`) and the Forster's Tern's
  (card 126, `name-tie-book-other-file`) and the Western Screech-Owl's (card 596, `name-tie-list`); their records have a
  note in the line's place, of the kind that stands in the brackets here, which says which name the
  plate letters, or that it letters none, and what ties that name to the card's bird ("How a name is
  tied", below).
  The New Zealand Fairy Tern's plate (card 530) prints the name of its card's species, *Sternula nereis*, where the card's bird is
  the race of New Zealand, *Sternula nereis davisae*: its line says so, and that the plate's own book has no word of New Zealand
  and does not say of which race the two birds drawn are; its record has the note `race-not-told` beside the line, so that
  the credit says what is not known.
  Cassin's Finch's plate (card 65), in vol. X of the *Reports of Explorations and Surveys*, prints
  no name of a bird at all: it is lettered "Birds — Plate XXVII." with "Fig. I" and "Fig. II"
  beside its two birds. What ties it is the volume's own list of illustrations, which gives
  Plate XXVII, Fig. 1, as *Carpodacus cassinii*, Baird, quoted under `read.name` from the text of
  the scan: the species word of the card's *Haemorhous cassinii* under another genus. A reader
  who has the cut, the scan and the card's names alone cannot have that tie, and one such reader
  held the plate for its name alone; a tie in print that the record quotes answers that, and the
  look at a cut beside its scan is about the cut and the picture. That *Carpodacus cassinii* and
  the card's bird are one rests on a page of Wikimedia Commons that is not among the fetched
  files, and the line under `species` says so.
  Of the lines, 20 also say that Wikidata lists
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

## The seven grounds

The ground says what must be true. The record says where that was read.

| `ground` | what must be true | plates | what the record has to hold |
|---|---|---|---|
| `artist` | those who drew the plate died more than 100 years ago, and so did everyone else the record has a year of death for | 509 | `evidence.last` and `evidence.died`: who died last of those the credit names as having drawn the plate, and the year, 1925 or earlier, which the credit's line about the ground prints (below). `evidence.names`: how every name the source gives is accounted for (below). `read.died`: the words that give each person's year of death, for everyone the credit names and everyone else the source names as an artist |
| `before-1870` | the plate was made before 1870, and the source states that its author died more than 100 years ago | 25 | a `date` whose latest year is before 1870, the same year in `evidence.latest`, and that statement in `pageSays.licence` |
| `us-before-1929` | the plate was published in the United States before 1929 | 43 | a `date` whose latest year is before 1929, the same year in `evidence.latest`, and `evidence.publishedIn`: `"United States"`. For a book, `read.publishedIn` quotes the record's publisher field, and the import looks in those words for the place: New York, Philadelphia, Washington or Boston (a book from another city of the United States needs its city added to `PLACE_IN_THE_UNITED_STATES` first) |
| `old-publication` | the plate was published more than 140 years ago, and the source states that its author died more than 70 years ago | 54 | a `date` that is a year, or a span of years, ending in 1885 or earlier, the same year in `evidence.latest`, and that statement in `pageSays.licence` |
| `printed-by-1849` | the plate was in print by 1849, so its artist cannot have died after 1955, which is more than 70 years ago | 18 | a `date` that is one year, 1849 or earlier, quoted from the volume (its record or its title page) or, where a volume binds the numbers of several years, from the plate's own line and the foot of its text, or, for a file of Wikimedia Commons, from the date field of its page or, with the note `year-of-the-work`, from the words in which its page gives the year of the volume or the edition the plate is of, and the same year in `evidence.latest` |
| `cc0` | whoever made the picture gave up their rights in it with CC0 1.0 | 0 | `evidence.maker`: who made the picture, one of the names the credit gives as its artist; `pageSays.licence`: the page's statement of CC0; `read.cc0`: the page's words that state CC0 1.0, with its version or the address of its text; no `licence`, and no `scan.by` |
| `died-by-1955` | everyone who painted or drew the plate died in 1955 or earlier, and so did everyone else the record has a year of death for, and the plate was published before 1929 | 7 | `evidence.last` and `evidence.died`: who died last of those the credit names as having painted or drawn the plate, and the year, 1955 or earlier; `evidence.names`, as for `artist`; a `date` that is a year, or a span of years, whose latest year is before 1929, and the same year in `evidence.latest`; `read.died` and `read.date`: the words that give each year, each with the page it was read on |

**`printed-by-1849` is arithmetic, and it is there for plates whose artist's year of death was
read nowhere.** Someone whose plate was in print in 1849 was by then no younger than 16, and nobody
is known to have lived past 122: 1849 − 16 + 122 = 1955. So the artist died in 1955 at the latest,
more than 70 years ago, whoever the artist was. The import has the three numbers (`PRINTED_BY`,
`PAINTER_DEAD_BY`), and the credit prints the two years. The ground asks for one year that was
read, not "c. 1840" and not a span: sixteen of the eighteen plates are from Temminck's *Nouveau recueil* (1838),
Des Murs' *Iconographie ornithologique* (1849), Spix's *Avium species novae* (its second volume,
1825, and the first in the edition of 1838) and the *Magasin de Zoologie* (1841), and Gould's *The Birds of Australia* (1848), for the two plates of it on whose scans no line that names an artist can be read (the Lesser Frigatebird's, card 304, whose lettering lies in the book's gutter, and the Royal Spoonbill's, card 335, whose scan shows no line at the picture's lower left),
and Catesby's *The Natural History of Carolina, Florida, and the Bahama Islands* (the edition of 1771), for the one plate of it, which bears no lettering and names nobody;
the other two are files of Wikimedia Commons. The Bananaquit's (card 606) is a plate of *Zoological
Illustrations* whose page gives its date as "March 1822" and names William Swainson as its author,
without his years; that page states the public domain by a box of Project Gutenberg, which no ground
of the pack rests on, so the plate stands on the year alone, as the sixteen from books do. The
Keel-Billed Toucan's (card 640) is a plate of Cuvier's *Le règne animal* whose year is not in the date
field of its page, which holds the day the file was put there: the year is quoted from the page's
description, which names the edition the plate is of, "seconde édition de 1828", and the record's
note says that the date is the edition's and that the ground rests on it (`year-of-the-work`; the
row of the table above names both ways for a file of Wikimedia Commons). Its print letters an
engraver whom no fetched page names, so the plate does not stand on `artist`, and its scan is
under a licence as well ("A licence that asks for credit", below). The volume of
the *Magasin* binds the journal's numbers of several years, so that neither its record, which
gives "1839 - 1844", nor its title page has the plate's year: the year is quoted from the plate's
own line, "Mag. de Zoologie. 1841.", and from the foot of the first page of the plate's text,
which the text of the scan has as "1841. 3", with the record's span beside them. For the five plates of Spix a year of death was read
and is not counted: the title pages say that the plates were engraved by "M. Schmid" of Munich
("Mich. Schmid" in the first volume), and the record of each volume at the Archive names an
illustrator with his dates, "Schmidt, Matthias, 1749-1823, ill". Whether the two are one man is a
judgement, and the ground does not need it; if they are, the five plates would pass on the
`artist` ground as well.
For the Greater Prairie-Chicken's plate (card 139) a year of death was read too and is not counted: the record of the volume gives Catesby's years, 1683-1749, and the leaf itself names nobody.
For the Bananaquit the pack has a year of death too and does not count it: the page of another plate
of Swainson's, the Crested Oropendola's (card 623), gives 1855, and the Bananaquit's own page gives
none.

**`cc0` is the one ground that rests on no age.** It is there since 9 December 2026, for a
picture of our own time whose maker waived their rights in it, and no plate of the pack stands on
it: `test/plates.test.mjs` shows it on a made-up record. The text of CC0 1.0 (read on that day;
the table of the fetched texts is under "A licence that asks for credit", below) says in its
section 2: "Affirmer hereby overtly, fully, permanently, irrevocably and unconditionally waives,
abandons, and surrenders all of Affirmer's Copyright and Related Rights". It asks for no credit;
the credit names the maker all the same, as every credit names its artist, and says "Public
domain: its maker waived all rights in it (CC0 1.0)". The waiver is the maker's to give, so the
import holds the record to naming the maker among those the credit names, and refuses a record
whose page names somebody else the file comes from, or that states a licence which asks for credit
beside CC0. That the one who stated CC0 on the page is the maker is for whoever writes the record.

**`died-by-1955` rests on two years that were read.** It is there since 10 December 2026, when
it was answered that a plate may come into the pack where everyone who painted or drew it died in
1955 or earlier, which is more than 70 years ago, and it was published before 1929, wherever that
was. The first year is the one `printed-by-1849` ends at (`PAINTER_DEAD_BY` in the import) and the
second the year of `us-before-1929` (`PUBLISHED_BEFORE`), so the import has no new number. Both
years are read and quoted, and the credit prints both: "Public domain: Archibald Thorburn died in
1935, more than 70 years ago, and the plate was published in 1895, before 1929". The record holds
what the `artist` ground holds (`evidence.last`, `evidence.died`, `evidence.names`, a year of death
under `read.died` for everyone the credit names), and the import refuses a year of death that is
missing, that is later than 1955 or that no quoted words give, and a year later than 1955 of
anyone else under `read.died`, counted in the credit's line or not. The year of publication is a
year, or a span of years whose latest year is before 1929 (`evidence.latest`): not "c. 1910", not
a year in brackets and not "before", and `read.date` quotes it. **Each entry of `read.died` and of
`read.date` says where it was read**: a field of the plate's own page (`field`), another fetched
page (`in`, its address: the painter's page or category at Wikimedia Commons, the record of the
book at the Internet Archive), or the plate itself (`"on": "plate"`). The source's own word is
asked for as on the other grounds that rest on years.

**The ground is for plates that none of the older grounds carries.** A plate of the pack keeps
the ground it has, and a new plate that an older ground carries is written on that one: a painter
who died in 1925 or earlier is the `artist` ground's. One kind of plate is the new ground's all
the same although its painter died long ago: a plate that prints, beside the one who drew it,
somebody who put it on stone or engraved it and whose year of death no fetched page gives. The
`artist` ground asks for a year of everyone the plate prints as its artist. On `died-by-1955` the
one who painted or drew the picture decides, and the other is named in the record with what the
plate says of them and that the year was not read (`evidence.others`:
`[{"who": ..., "what": ..., "died": "year not read"}]`, a name the lettering quoted under
`read.artist` has to hold). Nothing is made up for the year, and the credit names the painter
alone. A year that was read goes under `read.died` like anyone's, and one later than 1955 keeps
the plate out. The firm that printed a plate ("imp.") is no artist of it and is not named.

On the six other grounds the source itself has to say that the plate is in the public domain
(`pageSays.licence`), with two exceptions. One is a book whose record gives no statement of rights
(`pageSays.rights`). The grounds that rest on years that were read allow that (`artist`,
`us-before-1929`, `printed-by-1849`, `died-by-1955`), and the two that rest on the source's word
about its author do not. The other is a page that speaks as the holder of the file and states a
licence and nothing else of rights ("A page that speaks as the holder of the file", below): its
record holds the ground and the licence together, and the same four grounds allow it. Where such a record holds a copyright notice, the import takes it beside `us-before-1929`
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
| `pageSays.rights`: `"none"` | "The source states no rights in its record of the book." The plate stands on the years that were read, and on nothing the source says | 3: the Orange-Breasted Bunting's (card 656), from the *Magasin de Zoologie*, the Ash-Throated Flycatcher's (card 16), from *Bird-Lore*, and the Verdin's (card 700), from the *Report on the United States and Mexican Boundary Survey*; the record of each at the Archive has no field that speaks of rights. Such a plate is allowed where the year of its ground was read and quoted, in one of two ways: on the plate itself, as the first one's is; or (answered on 13 December 2026) in a field of the Internet Archive's record of the plate's own scanned volume, quoted under `read.date` with its `field`, where no line read on the plate holds a later year, as the two others' are (1909, where the print bears "- 1908 -" under the painter's signature, and 1857, where the plate prints no year). A year quoted from another text carries no such plate, and neither does one that somebody typed (`test/plates.test.mjs` holds each such plate to that). The tests show the sentence on a made-up plate as well |
| `pageSays.rights`: `"notice"`, with `pageSays.copyrightNotice`: `{"field": …, "words": …, "year": …}` | "The source notes a copyright of 1855 in its record of the book and says nothing else about rights." The plate stands on the years that were read. Cassin's *Illustrations* (Philadelphia, 1862): its record at the Archive has no field about rights, and one line of its description is "Copyright 1855 by John Cassin" | 8 |
| `evidence.painter`: `{"who": …, "died": …}` beside a ground that rests on a year | "Louis Agassiz Fuertes died in 1927." The ground holds as it is written (published in the United States before 1929), and the credit does not leave out that the painter died less than 100 years ago. `read.died` quotes the words that give the year | 0: no record has it today (the ones that had it came into the pack on the ground `died-by-1955`) |

A fourth sentence stands in the same place and is about the bird's name, not about the ground:

| in the record | the credit adds | plates |
|---|---|---|
| `nameOfAnother`: a scientific name | "The book names this bird Phalacrocorax dilophus, a name that was first given to another bird." A reader who looks the name up finds the other bird, so the credit says it. `read.name` quotes the name twice: where the plate or its own book gives it, and where another fetched text says whose it was first, with a `note` that says how those words are read | 3: the Double-Crested Cormorant's (card 99). Audubon's octavo edition heads the plate's account "PHALACROCORAX DILOPHUS, Swains."; the British Museum's *Catalogue of the Birds* (vol. 26) enters the plate under *Phalacrocorax auritus*, in a line that begins with the name *Phalacrocorax dilophus* and marks that name "nec Vieill. 1817": not Vieillot's bird of that name. The line is quoted as a machine read the page, where it cites the plate as "B. Amer. vii. … pl. 416", while the leaf is of the edition's sixth volume: what the line and the plate share is the plate's number, 416, which is lettered on the plate, and whether the Catalogue prints "vi." there was not read on its page. The plate prints the card's English name, "Double-crested Cormorant", which is what ties it to the card The Greater Flamingo's (card 138). The plate, in Gould's *The Birds of Europe*, is lettered "Phœnicopterus ruber", and its account in the same volume is headed with that name; the British Museum's *Catalogue of the Birds* (vol. 27) enters the plate under *Phoenicopterus roseus*, in a line that begins with the name *Phoenicopterus ruber* and marks it, as a machine read the page, "nee Linn.", which is read here as "nec Linn.": not Linnaeus's bird of that name. The line cites the plate, in the machine's reading, as "B. Eur. Iv. pi. 287 (1837)"; the page itself was not read. The plate prints "Flamingo" and not the card's English name, so that here the Catalogue's entry is also what ties the plate to the card The Plain Chachalaca's (card 660). The plate, in Cassin's *Illustrations*, is lettered "Ortalida poliocephala" with Wagler's name in brackets, and its account in the same book is headed with that name; the British Museum's *Catalogue of the Birds* (vol. 22) enters the plate under *Ortalis vetula*, in a line that begins, as a machine read the page, "Ortalida poliocepbala, Sclat. {nee Wagl.)", which is read here as "Ortalida poliocephala, Sclat. (nec Wagl.)": not Wagler's bird of that name, which the same volume has as the species before. The line cites the plate, in the machine's reading, as "Cassin, lllmtr. p. 267, pi. 44 (1862)"; the page itself was not read. The plate prints "The Texan Guan" and not the card's English name, so that here the Catalogue's entry is also what ties the plate to the card |

The import refuses a `nameOfAnother` that is empty, that no quoted words of the plate or of its
own book give, or that no other fetched text is quoted for with a note; `test/plates.test.mjs`
shows each refusal. Whether the other text says that the name was first another bird's is read by
a person, in the note: "nec" is a word of a catalogue, not of a script.

**"No Known Copyright Issues" is no statement about a plate's rights.** Some records of books at
the Internet Archive have these words in their status field (`possible-copyright-status`): the
library that scanned the book says that it knows of no issue. By the site owner's ruling that
neither opens nor shuts a plate. The words are recorded as what the record says, under
`pageSays.licence` with `pageSays.licenceField`, and no ground rests on them: the import takes
them beside a ground that rests on years that were read (`artist`, `us-before-1929`,
`printed-by-1849`) and refuses them beside `before-1870` and `old-publication`, which need the
source's own statement, with a message that says so. A record whose only ground would be those
words is therefore refused. The credit of such a plate says nothing of rights: the source said
something, and it is not a ground. One plate of the pack has such a record, the Red-Legged
Seriema's (card 665): the fifth volume of Temminck's *Nouveau recueil*, whose record gives the
year 1838, so that the plate stands on `printed-by-1849`.

All are fields, not free text: the import refuses `rights` that is neither `"none"` nor
`"notice"`, or that stands beside a statement of rights, or under a ground that rests on the
source's word; a notice that is not quoted with its field and its year, whose words are no
copyright notice or give another year, of 1929 or later, or beside another ground than
`us-before-1929`; and a painter without a year, or whose year no quoted words give. The sentences
are strings of the `Other` sheet like the grounds; the notice's has `{year}` where the year goes.

**Whether the eight plates of Cassin's book are shown is the site owner's decision.** They were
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

**The line about the `artist` ground names the one who drew the plate.** Under a credit on this
ground the site prints "The artist died more than 100 years ago" and after it a name and a year,
`evidence.last` and `evidence.died`. Where a record says who drew the plate, the line counts
those who drew it, who are the names of the credit's first line, and names the one of them who
died last. A record can have a year of death for someone else as well: the author of the plate's
book, where the scan's page names him in its Artist field. He is counted only where the record
names no one who drew the plate, which is a credit that ends "and others" (the six plates of
*Nederlandsche Vogelen*): there the line counts everyone the record has a year for. The import
refuses a record whose line names anyone else (`last_counted()` in `import-plates.py`), and
`test/plates.test.mjs` reckons the same for every record and for the site's file.

The line used to count everyone on every plate, and under one plate it then named a man who did
not draw it: the Southern Rough-Winged Swallow's (card 681), whose credit says that Claude W.
Wyatt drew it, read "(Richard Bowdler Sharpe, 1909)", the author of the book. It reads "(Claude
W. Wyatt, 1900)" now. No other plate's line changed with the rule: on every other plate the one
who died last of those who drew it is also the one who died last of everyone its record has a year
for, and the test names card 681 as the one plate where the two differ, so that a second is looked
at.

**A year that is too late keeps a plate off the ground, whoever's it is.** The import refuses a
record on this ground where anyone under `read.died` died after 1925, counted in the line or not:
nothing comes onto the ground by being left out of the line. No record has such a year today.
Whether a plate may stand on this ground when only the author of its book died less than 100
years ago has not come up, and is the site owner's to rule on when it does.

**Every name the source gives has to be accounted for,** not only the artist the credit prints.
What a record accounts for by itself is the page's Artist field. A page can name
people elsewhere: the engravers in a Date field (the page of the scan the American Bittern's plate
first came from, card 4), the author of the book in a Description (card 310). Those have a year in the record only where the hand review says who they are, and for most plates it
does not, because they did not make the picture. One did matter: the page of the Toco Toucan's
plate (card 692) has John Gould in its Artist field and says in its Description that the
illustration is by Edward Lear. The review now credits Lear, the record has a year for both, and
`test/plates.test.mjs` fails on a record whose own quotes name a maker of the picture, with life
dates, and that has no year of death for them. That test reads what a record quotes and nothing else; a page that names
an illustrator in words no record quotes is still for a reader to find. So is a page that names
no illustrator at all where its book has one, which no test can see: the page of the Southern
Rough-Winged Swallow's plate (card 681) names nobody but the author of its book. Who drew the
plate was read on the Internet Archive's page of the volume that the file page links, and the
plate's leaf has his initials, as a machine read them ("Who drew the Southern Rough-Winged
Swallow's plate", below): the review credits the one who drew it, and the line names him.
`evidence.names` says how
the names are accounted for:

- `"one"`: the source names exactly one artist, the one the credit prints (`pageSays.artist` is
  that name);
- `"linked"`: the source's page links every name to a person with life dates. They are kept in
  `pageSays.people`, and `evidence.last` is the one who died last of those of them the credit
  names (of all of them where the credit ends "and others");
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

The page of a scan or of a picture can state a licence that asks for credit, in the place of a
public-domain mark or beside one. The site owner decided on 4 December 2026 that such a plate may
be in the pack on three conditions: it is credited in both places a credit stands (under the plate
on the bird's page, and in the list of all credits) with the author, the licence and the link to
the source; the credit says "adapted" where the picture was changed; and a licence with NC (no
commercial use) or ND (no changed picture) stays out, as does a plate whose licence is not clear.

**Since 9 December 2026 the pack can also take a picture under a ShareAlike licence of an older
version, a person's own picture of our own time, and a licensed picture that is edited after the
cut. No plate came in with that.** The first plate under a ShareAlike licence came in on 14 December
2026, the Keel-Billed Toucan's (card 640): its scan is under CC BY-SA 3.0, and this site's picture of it
is offered under CC BY-SA 4.0. A second came in on the same day, the Scarlet Ibis's (card 674): its
scan is under CC BY-SA 4.0, and so is this site's picture of it; it is the first plate of the pack
that rests on its licence alone. Asked on 9 December 2026, for every bird's page: free bird art in the
plates' painted style, edited to the plates' standard, with the credit line the plates have, and
never anything whose licence is unclear. Answered the same day: bird art under CC BY-SA, yes. Each
such plate carries its own credit and "CC BY-SA 4.0" with a link, and this site's cut or edit of
it is marked as published under CC BY-SA 4.0 too. Only those image files carry it, and nothing
else on the site changes licence. Public domain, CC0 and CC BY stay first choice where a bird has
both. And as ever: no model-made pictures, nothing painted in, the bird not altered. What follows
is how the import, the record and the credit hold that. Every rule of it is shown by
`test/plates.test.mjs` on records that are made up (`e2e/made-up-licensed-plate.mjs`).

**Which licences.** `ALLOWED_LICENCES` in the import lists them by version. Nothing else passes:

| licence | the address of its text, which the credit links | what it asks | this site's picture is offered under |
|---|---|---|---|
| CC BY 2.0 | `https://creativecommons.org/licenses/by/2.0/` | credit | the source's licence; nothing is asked |
| CC BY 2.5 | `https://creativecommons.org/licenses/by/2.5/` | credit | the same |
| CC BY 3.0 | `https://creativecommons.org/licenses/by/3.0/` | credit | the same |
| CC BY 4.0 | `https://creativecommons.org/licenses/by/4.0/` | credit | the same |
| CC BY-SA 2.0 | `https://creativecommons.org/licenses/by-sa/2.0/` | credit, and a ShareAlike licence on a changed picture | CC BY-SA 4.0 |
| CC BY-SA 2.5 | `https://creativecommons.org/licenses/by-sa/2.5/` | the same | CC BY-SA 4.0 |
| CC BY-SA 3.0 | `https://creativecommons.org/licenses/by-sa/3.0/` | the same | CC BY-SA 4.0 |
| CC BY-SA 4.0 | `https://creativecommons.org/licenses/by-sa/4.0/` | the same | CC BY-SA 4.0 |

Each address is the one the licence's own text prints as its "Canonical URL". CC BY-SA 1.0 is not
listed: its text lets a changed work go out under 1.0 alone (below). CC0 asks for no credit and is
no licence of this table: it is a ground ("The seven grounds", above).

Another version is another text: read it, then list it, with the address of its text. So is a
port, the licence as the law of one country has it (`CC-BY-2.0-DE`, "Creative Commons Attribution
2.0 Germany", `…/licenses/by/2.0/de/`): what stands after a licence's version is read as part of
the licence, "Generic", "Unported" and "International" are the names of the text that is no port,
and no port is listed, because the text of none was read. A port's code is also read after a space
in small letters, which is how Wikimedia Commons writes the short name of a port
("CC BY-SA 3.0 de"), and in brackets ("CC BY 2.0 (DE)"). Two small letters are a code where the
statement ends with them or where "license", "licence" or "deed" follows; in running words they
can be a word ("in 2012") and are left alone. A country's name in small letters ("attribution 2.0
germany") is not read. A page that states a port beside the text that is no port states two
licences and is refused as unclear. `-migrated` after a tag's version is read as no port
(`NO_PORT_IN_A_TAG`): that Wikimedia Commons writes `CC-BY-SA-3.0-migrated` for a file that came
under 3.0 with the licensing update of the GNU Free Documentation License is said here from
memory, and no page with that tag was read for it.
The rule reads Creative Commons BY licences, by their tag, their name in words or the address of
their text, and CC0. It reads the GNU Free Documentation License only to require that it is quoted
where it stands beside a Creative Commons licence (below). Any other licence that asks for credit
(the Free Art License, the "Attribution" tag of Wikimedia Commons) is for whoever writes the
record to see.

**The texts.** Those of CC BY 2.0 and CC BY-SA 4.0 were read on 5 December 2026, as they were
fetched by the program that fetched the scans:

| address | fetched (UTC) | bytes | SHA-256 |
|---|---|---|---|
| `https://creativecommons.org/licenses/by/2.0/legalcode` | 2026-12-05T06:07:49Z | 35482 | `54e90165f210762daf5f11041456363b31123e0b9eafb25f07129f401f393d89` |
| `https://creativecommons.org/licenses/by-sa/4.0/legalcode` | 2026-12-05T06:07:52Z | 52403 | `90c4db6769d059f7c42902c51ce3a8f91784b488642d63b752060054df7a21d3` |
| `https://creativecommons.org/licenses/by/2.0/` | 2026-12-05T06:07:55Z | 32580 | `f60009ab2cba4c6fd92e65100591ec361de2f79ba54a73f1f071052950d88e95` |
| `https://creativecommons.org/compatible-licenses/` | 2026-12-05T06:21:16Z | 42155 | `58caaf8692eeb9a1c30cf2cc1df2de1229dec053f64d70e0324a3ce457b3a217` |

The others were read on 9 December 2026, fetched in the same way, each address read from the
list of licences that the first row names. Two of the texts were in hand from 4 December and
were not asked for again; their rows give the time of the copy that was read:

| address | fetched (UTC) | bytes | SHA-256 |
|---|---|---|---|
| `https://creativecommons.org/licenses/list.en` | 2026-12-09T20:04:49Z | 299314 | `da48ab07c9f23f348e2362bf97e84a921b558ff7e80686fe810aa46afa5dacb0` |
| `https://creativecommons.org/licenses/by-sa/3.0/legalcode.en` | 2026-12-09T20:05:14Z | 54851 | `452bec13a0e4a9c844b9c4437902d9ae757e24056f1eccbe0440be72ad74a63e` |
| `https://creativecommons.org/licenses/by-sa/2.5/legalcode.en` | 2026-12-09T20:05:18Z | 38332 | `fc41374863ba3f7e0259052e474920b8f8a95b7a8666c7cf1aeb876a7d8dc1f3` |
| `https://creativecommons.org/licenses/by-sa/2.0/legalcode.en` | 2026-12-09T20:05:21Z | 38023 | `bb7c0923c47758ad185b9f5c7d5b76e92d8e356930309dc92307e633c3ed3784` |
| `https://creativecommons.org/licenses/by-sa/1.0/legalcode.en` | 2026-12-09T20:05:25Z | 35530 | `681ed06711b007ecc9c127ad171b55e0eeebab8931a7e1f0b7fa6c0a1353d75d` |
| `https://creativecommons.org/licenses/by/3.0/legalcode.en` | 2026-12-09T20:05:28Z | 51863 | `bf9bcee25ee817f1e520f852234a1af73fe145dd669dcb357fcd2883743f3441` |
| `https://creativecommons.org/licenses/by/2.5/legalcode.en` | 2026-12-09T20:05:31Z | 35791 | `597ad1637a7fd01f1eadd2ec2c4e76bfa6e0b5c51d9590cb7e905f0a43fd63cf` |
| `https://creativecommons.org/licenses/by/4.0/legalcode.en` | 2026-12-04T09:49:21Z | 49500 | `af85d252aa55c8ccc33d2a89f2e16b766a1868e634f1d0ba1d401ab69320eca2` |
| `https://creativecommons.org/publicdomain/zero/1.0/legalcode.en` | 2026-12-04T09:50:06Z | 32981 | `ead3ed533e9a2e2a9db04dac3ce360d769996092ebe533232026f961fd9fdf55` |
| `https://creativecommons.org/licenses/by-sa/4.0/legalcode.en` | 2026-12-09T20:31:13Z | 52403 | `90c4db6769d059f7c42902c51ce3a8f91784b488642d63b752060054df7a21d3` |

The last row is the text of the second row of the first table, byte for byte, under the address
the list gives it today. No text is in the repository.

**Under which licence this site's picture goes out.** A ShareAlike licence asks that a changed
picture is offered under a ShareAlike licence too, and its text says under which. The answer of
9 December names CC BY-SA 4.0, so the import gives a source under an older version that one
wherever the older text allows a later version, and it does for each of the three that are listed:

- CC BY-SA 3.0, section 4(b): "You may Distribute or Publicly Perform an Adaptation only under:
  (i) the terms of this License; (ii) a later version of this License with the same License
  Elements as this License;" and "You must include a copy of, or the URI, for Applicable License
  with every copy of each Adaptation You Distribute or Publicly Perform."
- CC BY-SA 2.5 and CC BY-SA 2.0, section 4(b), in the same words in both: "You may distribute,
  publicly display, publicly perform, or publicly digitally perform a Derivative Work only under
  the terms of this License, a later version of this License with the same License Elements as
  this License, or a Creative Commons iCommons license that contains the same License Elements as
  this License" and "You must include a copy of, or the Uniform Resource Identifier for, this
  License or other license specified in the previous sentence with every copy or phonorecord of
  each Derivative Work".
- CC BY-SA 4.0, section 3(b): "The Adapter's License You apply must be a Creative Commons license
  with the same License Elements, this version or later, or a BY-SA Compatible License.", "You
  must include the text of, or the URI or hyperlink to, the Adapter's License You apply." and "You
  may not offer or impose any additional or different terms or conditions on, or apply any
  Effective Technological Measures to, Adapted Material that restrict exercise of the rights
  granted under the Adapter's License You apply."
- CC BY-SA 1.0, section 4(b), has no such words: "You may distribute, publicly display, publicly
  perform, or publicly digitally perform a Derivative Work only under the terms of this License,
  and You must include a copy of, or the Uniform Resource Identifier for, this License with every
  copy or phonorecord of each Derivative Work". A picture from such a source could go out under
  1.0 alone, which the answer does not name, so 1.0 is not listed.

**What an adaptation is.** Each of those clauses is about a changed work. Of the unchanged one
the same texts say something else (CC BY-SA 3.0, section 4(a): "You may Distribute or Publicly
Perform the Work only under the terms of this License."). So a later version is allowed exactly
where this site's picture is what the source's licence calls an Adaptation (3.0), a Derivative Work
(2.5, 2.0) or Adapted Material (4.0), and the texts say what that is:

- CC BY-SA 3.0, section 1(a), an Adaptation: "a work based upon the Work, or upon the Work and
  other pre-existing works, such as a translation, adaptation, derivative work, arrangement of
  music or other alterations of a literary or artistic work, or phonogram or performance and
  includes cinematographic adaptations or any other form in which the Work may be recast,
  transformed, or adapted including in any form recognizably derived from the original".
- CC BY-SA 2.5 and CC BY-SA 2.0, section 1(b), in the same words in both, a Derivative Work: "a
  work based upon the Work or upon the Work and other pre-existing works, such as a translation,
  musical arrangement, dramatization, fictionalization, motion picture version, sound recording,
  art reproduction, abridgment, condensation, or any other form in which the Work may be recast,
  transformed, or adapted".
- CC BY-SA 4.0, section 1(a), Adapted Material: "material subject to Copyright and Similar Rights
  that is derived from or based upon the Licensed Material and in which the Licensed Material is
  translated, altered, arranged, transformed, or otherwise modified in a manner requiring
  permission under the Copyright and Similar Rights held by the Licensor".

**This site holds its picture for such a work.** The bird is taken out of its picture and laid into
the card's box, and where the credit says so its ground is taken away or a cut edge fades: the
picture is altered, and it is recognizably derived from its source. That is this site's reading of
those words, and no sentence of any of the texts says it of a cut-out; whether a change makes an
adaptation is in the end a matter of the copyright law that applies, which nothing here settles. A
reader who holds that the picture is the unchanged work finds the licence that then applies in the
same credit: it names the source's own licence, with the address of its text, before the licence
the picture is offered under.

That 4.0 has "the same License Elements" as the older versions is read from the texts' own words:
4.0 says "The License Elements of this Public License are Attribution and ShareAlike", and the
older ones name "Attribution, ShareAlike". The rule is `offered_under()` in the import
(`'later': True` on a listed version whose text allows a later one). A record says the outcome
(`licence.offered`), and the import refuses a record that says anything but what the rule gives:
the licence is never typed freely. **So a picture in `src/assets/cards/birds-plates` that was cut
from a source under a listed ShareAlike licence is offered, as it is cut and edited, under
CC BY-SA 4.0, <https://creativecommons.org/licenses/by-sa/4.0/>**, and its credit on the site ends
"This adapted picture is offered under CC BY-SA 4.0.", with the licence's name as the link to its
text. The credit never says "the same licence": for a source under 3.0 that would be untrue.

**What the record holds.** `licence`, with:

| field | what it holds |
|---|---|
| `name`, `version`, `url` | the licence of the source, as listed above |
| `author` | whom the licence asks to be named, as the page names them |
| `of` | `"picture"` for a person's own picture; left out for a scan that a library, another holder or a person offers. The credit then says "a picture by" and not "a scan by" |
| `holder` | `"account"` where the page names the holder of the copyright only as the account that put the file there (below); left out otherwise |
| `title` | the title the page gives the picture, where it gives one; left out otherwise |
| `notice` | the copyright notice the page carries, as it is written there, where it carries one; left out otherwise |
| `offered` | for a ShareAlike licence only: the licence this site's picture is offered under, which is the rule's (above) |
| `freer` | for a ShareAlike licence only: one line on which freer pictures of the bird were looked at, and why none was taken ("The order of choice", below) |

and under `read` the page's words for each: `licence` (the words that state the licence with its
version), `licenceAuthor` (the words that name the author), `licenceTitle`, `licenceNotice`, and
`ownWork` (the words of the source field that say the file is the uploader's own work, where
`holder` is `"account"`). The author's name is taken from the page and has to be in the quoted
words as it is printed, whole: "Library" is not the name in "the Biodiversity Heritage Library",
because a word with a capital stands before it. That the page gives no fuller name elsewhere is
for whoever writes the record. A library's scan of a plate in the public domain:

```json
"licence": { "name": "CC BY", "version": "2.0", "url": "https://creativecommons.org/licenses/by/2.0/", "author": "Biodiversity Heritage Library" },
"read": {
  "licence":       [{ "field": "Licensing", "words": "This file is licensed under the Creative Commons Attribution 2.0 Generic license." }],
  "licenceAuthor": [{ "field": "Credit", "words": "This file comes from the Biodiversity Heritage Library" }]
}
```

and a person's own picture under an older ShareAlike version (made up, as the tests have it):

```json
"licence": {
  "name": "CC BY-SA", "version": "3.0", "url": "https://creativecommons.org/licenses/by-sa/3.0/",
  "author": "Pat Sample", "of": "picture", "title": "Bittern in the Reeds", "notice": "© 2011 Pat Sample",
  "offered": "CC BY-SA 4.0",
  "freer": "The plates of this bird that are in the public domain show it standing; none shows the bird among reeds, and no picture under CC0 or CC BY was found."
},
"read": {
  "licence": [
    { "field": "Licensing", "words": "This file is licensed under the Creative Commons Attribution-Share Alike 3.0 Unported, 2.5 Generic, 2.0 Generic and 1.0 Generic license." },
    { "field": "Licensing", "words": "Permission is granted to copy, distribute and/or modify this document under the terms of the GNU Free Documentation License" }
  ],
  "licenceAuthor": [{ "field": "Author", "words": "Pat Sample" }],
  "licenceTitle":  [{ "field": "Title", "words": "Bittern in the Reeds" }],
  "licenceNotice": [{ "field": "Description", "words": "Watercolour on paper. © 2011 Pat Sample" }]
},
"pageSays": { "licence": "GFDL | CC-BY-SA-3.0,2.5,2.0,1.0" }
```

A plate whose page states a public-domain mark and a licence keeps its `ground` and has the
`licence` beside it: the plate is in the public domain, and the scan is credited as the library
that offers it asks. 42 of the 44 licensed plates of the pack are of this kind. Their scans were posted
by the Biodiversity Heritage Library under CC BY 2.0, the page of each says so in its licensing
section and in the review of the upload, and it names the library as where the file comes from.
The forty-third is the Keel-Billed Toucan's (card 640), the first plate of the pack under a
ShareAlike licence: its page states CC BY-SA 3.0 in its holder's own words and names that holder only
as the account that put the file there ("A page that speaks as the holder of the file", below), and
its record has a ground of its own beside that licence, `printed-by-1849`.
A plate can also rest on a licence alone, with no `ground`; a person's own picture always does.
One plate of the pack does, the forty-fourth licensed one: the Scarlet Ibis's (card 674), a library's
scan of an etching of 1731 to 1743 whose page states CC BY-SA 4.0 and no public domain
("The first plate that rests on a licence alone, in the pack since 14 December 2026: card 674", below).

**Whom the licence asks to be named.** For a library's scan it is the library, in the page's own
words for where the file comes from. For a person's own picture (`"of": "picture"`) it is whom the
page's author field names: `read.licenceAuthor` has to quote a field called Author, Artist,
Creator or Photographer for the name. The same is asked of any file, a scan too, whose licence
stands in its holder's own words, "I, the copyright holder of this work": the record then has to
say who that holder is. Where the page names the holder only as the account that put the file
there, the record says so (`"holder": "account"`) and credits the account's name as the page
prints it, **if nothing else on the page speaks against it**. The import holds such a record to
four things: the licence stands in the words "I, the copyright holder of this work"
(`read.licence`); the page's source field says "Own work" (`read.ownWork`); the page states no
public domain beside the licence (`pageSays.licence`); and the page names nobody else the file
comes from (no `scan.by`). A person's own picture is held to the last two as well, and has no
`ground`: a ground would say that the picture is old. This is what lets in an old plate that
somebody scanned and put on Wikimedia Commons as their own work under a ShareAlike licence, with
nothing else on its page. The import reads
the record and no page: that the page's author field names nobody else is for whoever writes the
record. That the words "I, the copyright holder of this work" are quoted wherever the page has
them is held where the fetched files are: `check-fetched.py` reads the fetched page of every
record that has a licence and refuses one whose page has those words while the record does not
quote them (`test/plates.test.mjs` shows it on a made-up page). No page of the plates that a
library offers under CC BY 2.0 has them.

**A page that speaks as the holder of the file.** Somebody scans or photographs an old plate,
puts the file on Wikimedia Commons and licenses it there in the words "I, the copyright holder of
this work". Where the plate itself stands on a ground, such a file may be in the pack since
10 December 2026, when that was answered: the record holds **the ground and the licence
together**, and the credit names the library the file comes from, where the page gives one, the
account, and the licence with its version and a link to its text. The account is credited by the
name the page prints for it, in its author field or in the entry of its file history
(`read.licenceAuthor`), with `"holder": "account"`; `"of"` is left out, because what the account
licenses is its scan and the plate is not its work. For such a record the import no longer asks
that the page states no public domain and names no other source: a public-domain mark for the
plate fits the ground, and the library is named in the credit (`scan.by`, quoted under
`read.scanBy`). It still asks for the licence in the holder's own words, for a listed version
that is no port, for the account's name whole, and for the library the page gives as the scan's
source or, where the page gives none, for the words of its source field that say that the file
is the uploader's own work (`read.ownWork`).
Where the page states nothing of rights but the licence, the ground has to be one that rests on
years that were read (`artist`, `us-before-1929`, `printed-by-1849`, `died-by-1955`); `before-1870`
and `old-publication` still ask for the source's own word that the author died long ago. **The
refusal stands where the record has no ground**: an account's own work that rests on its licence
alone is held to the four things above, as before. A ShareAlike licence of the account makes this
site's picture a file of `share-alike.txt`, by the rule below.
`test/plates.test.mjs` shows the shape on a made-up record, with the refusals.

**A page with more than one offer.** Wikimedia Commons writes `CC-BY-SA-4.0,3.0,2.5,2.0,1.0` for
a file that is offered under each of those versions, and in words "3.0 Unported, 2.5 Generic, 2.0
Generic and 1.0 Generic". One tag with several versions is one offer, and so are several tags of
one licence. Such a picture is taken under 4.0 where that is among them and under the newest of
them otherwise (`version_of_an_offer()`), and a record that names another of them is refused. A
page that offers the GNU Free Documentation License beside a Creative Commons licence is taken
under the Creative Commons one, and the record quotes the page's words for both. Two licences of
different names on one page (CC BY beside CC BY-SA) are not one offer: the import refuses such a
page as one that does not say clearly which licence the picture is under. Which of the two to
take there was not asked and is not built.

**What the import refuses.** A `licence` without its name, version, address or author, or without
the page's words for the licence and for the author; an author who is not in the words quoted, or
only as a part of a longer name; a licence, a version or a port that `ALLOWED_LICENCES` does not
list; any licence with NC or ND, in the record or on the page; an address that is not that of the
licence's text; a page that names a licence without its version, that states another licence than
the record's, or a second one beside it; a page that states a licence that asks for credit while
the record has none; a field the entry does not hold; a person's own picture whose author is not
named by the page's author field, or that has a ground, a public-domain statement or another
source beside it; an account as the holder without the page's words for it, or with something on
the page that speaks against it; a title or a notice that is not in the page's quoted words; an
`offered` on a licence without ShareAlike, or another than the rule gives; and a ShareAlike
licence without `freer`. Each message names the field, and `test/plates.test.mjs` shows each
refusal on a changed copy of a record.

**A page that states CC0 beside a licence is out, whichever way its record is written.** CC0 is its
maker's waiver of every right in the picture, and the answer of 9 December puts public domain and
CC0 before every licence. A page that states both does not say clearly which of the two the
picture is under. So a record with a `licence` is refused where `pageSays.licence`, or the words
quoted under `read.licence`, state CC0, however the page writes it (`CC0`, `CC-Zero`, "CC0 1.0
Universal Public Domain Dedication", "Creative Commons Zero", the address of CC0's text): a
person's own picture, an account's own work and a scan alike, under CC BY as under CC BY-SA. The
other way round is refused too: a record on the ground `cc0` whose page states a licence that asks
for credit ("The seven grounds"). Before this rule such a picture came in under the less free of the
two, and a ShareAlike one stood in the list of files. And a public-domain statement beside a
person's own picture or an account's own work is read however the page writes its capitals
("Public Domain Dedication"). The rule reads CC0 and the Creative Commons BY licences; a licence of
another family beside them (a Free Art License, say) is not seen, and is for whoever writes the
record: a page with two licences that are not one offer stays out.

**What the site shows.** The credit under the plate and the plate's row in the list of credits
have the same line, after the line with the link to the source's page. For a library's scan it is
what it was:
"Adapted (cut to the card) from a scan by Biodiversity Heritage Library under CC BY 2.0."
For a person's own picture under a ShareAlike licence, with a title and a notice, edited after
the cut:
"Adapted (cut to the card, background removed, edges softened) from "Bittern in the Reeds", a
picture by Pat Sample, under CC BY-SA 3.0. © 2011 Pat Sample. This adapted picture is offered
under CC BY-SA 4.0."
Each licence's name is the link to its text. The line is one of four sentences (`LICENCE_LINES`
in `plates.service.ts`: a scan or a picture, with a title or without), each with places for what
was changed, the title, the author and the licence; the notice is printed as the page writes it,
and the sentence about the offered licence (`OFFERED_UNDER`) follows for a ShareAlike licence.
"Adapted" is said of every licensed plate, because every picture of the pack is cut to the card
from its source: the paper around the bird is taken out and the picture is cropped and resized, by
plain code. What stands in the brackets is everything this site did, in the order it was done:
"cut to the card"; "painted scene removed" where the cut left a painted scene out (`scene` in the
record); and the words of the edit where the plate was edited after the cut, in the edit tool's
fixed words and order ("The edit", below). A licensed plate has no separate line "Edited for
Wingsearch", neither the one of an edit nor the one of a painted scene that was left out, so that
what was changed is said once, where the licence asks for it; the list of ShareAlike files says it
in the same words (`changed_words()` in the import, `changedWords()` on the site). In the cut and in an edit
nothing is drawn, filled, repainted, recoloured or mirrored, and the list of credits says so of
these plates above its rows. The 35 licensed plates that the pack had before 10 December 2026 are
cut and not edited, and their credits read as they did; the White-Tipped Dove's (card 706) and
the Andean Cock-of-the-Rock's (card 603), which came on that day, were edited after the cut, and
the licence's line of each says what was done.

**The list of credits is held to the file of credits by kinds** (answered on 14 December 2026).
A row of the list links the text of the licence its scan or picture is under, once, and the text
of the licence its picture is offered under wherever its credit names one, which the credit of
a picture under a ShareAlike licence does: another version than its scan's, or, for a picture
that is offered under the very licence its scan is under, that licence's text a second time;
beside them it links its source's page and nothing else. The site's spec of the list
(`src/app/plates/plates.spec.ts`) reads that from the file of credits, row for row: the licence's
line in the words of the credit under the plate, and each link by its licence's name and address.
It tries the look on two made-up rows with one fault each: a second link in a row whose record
names no other version, and a ShareAlike row without its second link. The browser test of a first
visit (`e2e/plates.spec.ts`) counts the list's links to a licence's text the same way. Until then
both held a licensed row to one link to a licence's text, which was so of every licensed plate
while each was under CC BY 2.0, and a picture that is offered under a later version of its
ShareAlike licence was refused by them, whatever its ground. No line of the site changed for it:
the list drew such a row already. A plate that rests on a licence alone was not let in by it:
the same spec file held every plate of the pack to a ground, with words for it under the plate
and in its row of the list.

**A row of the list says what its plate stands on: a ground, or, where its record claims none,
its licence** (answered on 14 December 2026). The site's spec file holds every credit of the pack
to a ground that has its words or, without a ground, to a licence with its name, its version and
the address of its text; a credit with neither stands on nothing and is refused. It holds every
row of the list, and the credit under every plate that claims no ground, to saying it: the
ground's own line where the record claims a ground, and where it claims none the licence's line,
with the licence's name as the link to its text, and no line of a ground. It tries that look on
made-up credits with one fault each: a record with neither a ground nor a licence, a row without
the ground its record claims, a row with a ground that its record does not claim or with another
ground, and a row, and a credit under a plate, without the licence its record rests on or with
another licence. The browser test of the list (`e2e/plates.spec.ts`) holds every row of the
build's list the same way, by the build's file of credits. Until then the spec file and that test
held every plate to a ground, and a plate that rests on a licence alone was refused by them,
whatever the import and the data tests said of it. No line of the site changed for it: the list
and the credit under a plate drew such a credit already. No plate came in with the rule itself.

**What the licences ask, and where the credit meets it.** CC BY 2.0, section 4: the address of the
licence with every copy (the link); the name of the original author and the title of the work
where they are supplied (the name the page gives, and the credit's first line; the scan's own
title is on the page the source link leads to); the address the licensor ties to the work (the
link to the scan's page); for a changed work, a credit that says how the work was used ("Adapted
(cut to the card) from a scan by"); and that credit where the other credits stand, no less
prominent (it is a line of the same caption). The texts read on 9 December ask, in their own
words:

| what the credit must say | the clause | where the credit says it |
|---|---|---|
| the author | BY-SA 3.0 section 4(c) and BY 3.0 section 4(b): "keep intact all copyright notices for the Work and provide, reasonable to the medium or means You are utilizing: (i) the name of the Original Author (or pseudonym, if applicable) if supplied". BY-SA 2.5 section 4(c) and BY 2.5 section 4(b): "You must keep intact all copyright notices for the Work and provide, reasonable to the medium or means You are utilizing: (i) the name of the Original Author (or pseudonym, if applicable) if supplied". BY-SA 2.0 section 4(c): "You must keep intact all copyright notices for the Work and give the Original Author credit reasonable to the medium or means You are utilizing by conveying the name (or pseudonym if applicable) of the Original Author if supplied; the title of the Work if supplied; to the extent reasonably practicable, the Uniform Resource Identifier, if any, that Licensor specifies to be associated with the Work". BY 4.0 and BY-SA 4.0 section 3(a)(1): "identification of the creator(s) of the Licensed Material and any others designated to receive attribution, in any reasonable manner requested by the Licensor (including by pseudonym if designated)" | `licence.author`, in the licence's line: "a picture by Pat Sample" |
| the title | 3.0: "(ii) the title of the Work if supplied; (iii) to the extent reasonably practicable, the URI, if any, that Licensor specifies to be associated with the Work". 2.5: "the title of the Work if supplied; to the extent reasonably practicable, the Uniform Resource Identifier, if any, that Licensor specifies to be associated with the Work". 2.0: in the clause above. The text of 4.0 does not ask for a title | `licence.title`, in the licence's line, where the page gives one. A picture under 4.0 has it too where the page gives one |
| the copyright notice | the clauses above ("keep intact all copyright notices for the Work"), and BY 4.0 section 3(a)(1): "retain the following if it is supplied by the Licensor with the Licensed Material:" … "a copyright notice;" | `licence.notice`, printed after the licence's sentence as the page writes it |
| the address of the work | the clauses above, and BY 4.0: "a URI or hyperlink to the Licensed Material to the extent reasonably practicable" | the source's name in the line before, which is the link to the picture's page |
| the licence, with its address | BY 4.0: "indicate the Licensed Material is licensed under this Public License, and include the text of, or the URI or hyperlink to, this Public License"; for the older versions the sentences quoted under "Under which licence this site's picture goes out" | the licence's name with its version, which is the link to its text |
| that it was changed, and how it was used | BY-SA 3.0 and BY 3.0 section 3(b): "takes reasonable steps to clearly label, demarcate or otherwise identify that changes were made to the original Work", and "in the case of an Adaptation, a credit identifying the use of the Work in the Adaptation". 2.5 and 2.0: "in the case of a Derivative Work, a credit identifying the use of the Work in the Derivative Work". BY 4.0 and BY-SA 4.0: "indicate if You modified the Licensed Material and retain an indication of any previous modifications" | "Adapted (cut to the card, background removed, edges softened) from … a picture by" |
| where the credit stands | BY-SA 3.0: "at a minimum such credit will appear, if a credit for all contributing authors of the Adaptation or Collection appears, then as part of these credits and in a manner at least as prominent as the credits for the other contributing authors". 2.5 and 2.0: "at a minimum such credit will appear where any other comparable authorship credit appears and in a manner at least as prominent as such other comparable authorship credit" | a line of the plate's caption and of its row in the list, set as the lines beside it |
| the licence of the changed picture, for ShareAlike | the sentences quoted under "Under which licence this site's picture goes out" | "This adapted picture is offered under CC BY-SA 4.0.", the name a link; and the file's row in the list of files (below) |

What the credit does not hold: an indication of earlier changes that the page gives ("retain an
indication of any previous modifications"), and a notice of the page that refers to the licence or
to a disclaimer of warranties. BY 4.0 says of its conditions: "You may satisfy the conditions in
Section 3(a)(1) in any reasonable manner based on the medium, means, and context in which You
Share the Licensed Material." The credit links the page that holds them. Whether that is enough
for a page that carries such a notice is for whoever brings the first such picture in to ask.

**The list of the files.** "Only those image files carry it": the import writes
`src/assets/cards/birds-plates/share-alike.txt`, one list of every picture file of the pack that
is offered under a ShareAlike licence: the pack's file of each such plate, which for an edited
plate is the edited picture, and its larger picture where it has one. Each row has the file, the
card's number and name, the author, the title, the address of the source's page, the source's
licence and the licence the file is offered under, each with the address of its text, and what
was changed. The list is generated from the records and from nothing else; `--check` fails on a
list that is not what the records give, and so does `test/plates.test.mjs`, in both directions.
It is a file of the build, served beside the pictures. **It lists four files of two plates today.**
The repository's README names it under "License" and says that nothing else changes licence.

**A licensed picture may be edited, and is never enlarged by an upscaler.** An edit changes how
much of a pixel shows and nothing else ("The edit", below), which is a change the licences allow
and ask to be said; the licence's line says it. The import still refuses a `levels` operation,
which changes a colour, for every plate. And it refuses `large.upscaled` beside a `licence`: an
enlarged picture holds pixels that are no pixel of its source, so its credit could not say that
nothing was drawn. A credit for such a picture would have to say that the picture was enlarged by
a program that made up the pixels between the source's own, name the program, and stand under the
answer's "nothing painted in"; that is not built and not asked.

**One plate is still held for a licence, and one that was is not the card's plate.** The
Black Vulture's plate of the first import (card 32) was held back for its page, which states CC
BY-SA 4.0 in the words "I, the copyright holder of this work, hereby publish it under the
following license", names that holder nowhere but as the account that put the file there, says
in its source field that the file comes from Gallica Digital Library and in its permission field
that the file is free of known restrictions under copyright law. Without a ground the rule above
still refuses a record of such a page that credits the account, for its public-domain mark and
for the library it names (`test/plates.test.mjs` tries it). With the plate's own ground such a
file may be taken since 10 December 2026 ("A page that speaks as the holder of the file", above).
It was not: the bird has another print of the same engraving, a file that states the public
domain and no licence, and among pictures as good a plain ground comes first ("The order of
choice", below). That print is the card's plate now, and the file that was held is listed under
`drop` with this reason ("The plates of 10 December 2026", below).
The Many-Colored Fruit-Dove's plate (card 312) is one of the plates found by the bird's name
(below). Its page states CC BY 2.0 beside its public-domain mark, and its record was written while the pack could credit no licence: it held neither `licence` nor the page's words for the licence and for whom it asks to be named. The plate was held back until its record held them, as the records of the licensed plates of the pack do; it holds them since 12 December 2026, and the plate is in the pack ("The plates that came in after the answers: cards 186, 286, 312, 649 and 679", below).

**The order of choice.** Where a bird has more than one picture that could be taken: one in the
public domain or under CC0 first, then one under CC BY, and one under a ShareAlike licence only
where none of those fits the bird. The import sees one record per card and cannot look, so a
record under a ShareAlike licence has to say what was looked at: `licence.freer`, one line on
which freer pictures of the bird were looked at and why none was taken. The import refuses a
ShareAlike record without it, and nothing reads the line but a person. For the 42 under CC BY 2.0
the records hold no other scan of the same plate; nobody searched Wikimedia Commons for one.
**A picture that a model made stays out whatever its licence**, and so does a host that refused
a request: neither is something a record can show, and both are for whoever brings a picture in.

## The import

```bash
scripts/plates/import-plates.py            # check everything, then write the credits and the pack's index
scripts/plates/import-plates.py --check    # check only; also fails if the credits file would change
scripts/plates/import-plates.py --list     # print every credit with what its ground rests on, and the plates held back
```

It reads `records.json`, the `held` and `scenes` lists of `decisions.json`, the pictures and the
card data, and nothing else. It makes no network request and needs no page of any source at hand; it is plain
Python with no package to install. It writes `src/assets/data/plates.json` (the credits the site
shows) and runs `scripts/images/index-extra-assets.sh`, so `extra-assets.json` lists the pack like
the other packs.

It refuses, naming the plate and the field, when a record lacks what its ground needs (the table
above) or what its licence needs, when a credit has no artist, no date, no source or no page of the scan, when a value the
site shows has no words under `read`, when a record does not name its two fetched files, when a
plate from a book does not name the book's page, a leaf of that book, the library its scan comes
from, the book's record and a picture of one of its leaves, when a fact beside a ground is not
whole, when the settings of a cut are not ones the cutter has, when a plate was cut with its
painted scene left out and its record does not say `scene`, or says it without the row of `scenes`
that brings the plate in ("Painted scenes", below), when a
card id no longer belongs to the bird the plate was picked for, when one scan is used for two
birds, when a picture is missing, is not the one the record describes, or is not cut to the card,
when the `edit` of an edited plate is not whole, has an operation the pack does not take or a
credit that is not what its operations make ("The edit", below),
when a licence is not one the pack can credit or its page does not state it clearly ("A licence
that asks for credit", above), and when the pack holds a picture without a record.

To add a plate: fetch its scan and the scan's page, add their rows to `fetched.tsv`, cut the scan
to the card with `cut-plate.py` (446 by 684, WebP with transparency; nothing redrawn, recoloured,
mirrored or retouched), look at the cut, write its record into `records.json` with the picture's
size and SHA-256, the settings of the cut and the page's words for everything the credit shows,
and run the import with the folder the picture is in. Then judge the picture by the rules of
`style/` (examine, apply, verify: [style/README.md](style/README.md)); where it is edited, the
plate's record gets its `edit`, with the operations, the masks and the edited picture's hash, and
its credit says what was done:

```bash
scripts/plates/cut-plate.py <scan> <folder>/<id>.webp [--turn 90] [--box left,top,right,bottom]
scripts/plates/import-plates.py --pictures <folder with <id>.webp>
scripts/plates/style/plate_style.py pin --record <work>/<id>.json --scan <scan> --picture <work>/made/<id>.webp   # an edited plate only
scripts/plates/style/plate_style.py large --id <id> --scan <scan> --pin   # an edited plate only, and only after a look at its larger picture
scripts/plates/import-plates.py
node scripts/plates/plate-boxes.mjs
```

The larger picture of an edited plate is the edit tool's to make ("An edited plate has the larger
picture of its edit", below): `large --out <folder>` writes it without pinning it, for the look
that comes first, and `pin` takes the larger picture of the plate's edit before it out of the record
and the pack, because it is no picture of the new edit.

The last line measures the pack's pictures for the frame a card's page draws around the bird
("The frame on a card's page" below). It is run after every import that adds a picture, takes one
out or brings a picture that was cut again or edited; `npm run test:data` fails until it has been.

## The cut

`cut-plate.py` is the plate survey's cutter, less two options the pack never used (a mirror image
and a frame of another size). It is plain code: it finds the paper's colour, keeps what is clearly
darker or more saturated than the paper, drops small things (a caption, a plate number, specks),
and scales what is left into the card's picture box. No model is in it, and no pixel is redrawn,
recoloured or mirrored: a pixel of the scan is kept or left out. It needs numpy, pillow and scipy
in the versions `requirements.txt` pins, because another version may round a pixel another way.
What is said here is said of the cut. Some plates are edited after it, and that is the next
section's.

```bash
scripts/plates/cut-plate.py --check <folder with the fetched files> --jobs 8
```

cuts every picture again from the file its record names and compares the bytes: the 399 of the
first import, every plate from a book and every plate found later, held back or not. For a plate
that was edited afterwards it cuts the picture the edit began with, the record's `picture`.
For a plate whose record says `scene` it also measures that no pixel it kept whole was changed,
and says how large a share of the pixels the cards draw that is ("Painted scenes", below).
With `PLATES_FETCHED=<folder>` the data test runs it.

A page of a book is not a file someone cropped to the plate: it has a caption, a plate number,
margins, and in some books more. What a record's `cut` may set, and what was set for each book,
for the plates that were cut plainly (a plate whose painted scene was left out has settings of
its own, "Painted scenes" below, and is not counted in this table):

| book | how its plates were cut |
|---|---|
| Audubon, *The Birds of America*, octavo edition (1840–44) | as they are: the caption and the plate number under the picture are small and are dropped. Five plates are bound sideways and were turned a quarter turn (`turn`), the way they are bound. Another, the Dickcissel's (card 98), was cut again with a smaller `holeArea` (0.0004): the first cut kept seven patches of bare paper, of 26 pixels of the 446 by 684 and more, that the grass blades and the flower spike close in. The smaller number opens the three largest (about 250, 95 and 60 pixels); the four others, of 26 to 42 pixels, stay. A third, the Double-Crested Cormorant's (card 99), was cut from a box that ends the page above the initials "C.P." under the picture, with `threshold` 30: the ground under the rock reaches that line, so the cut's ground ends straight there |
| Gould, *The Birds of Europe* (1837) | as they are. Sixteen plates are bound sideways and were turned a quarter turn. One, the European Goldfinch's (card 119), was cut again with a smaller `holeArea` (0.0008): the first cut kept two patches of bare paper closed in between the birds and the twig. A third, of about 75 pixels between a leaf and the branch, stays. The bird's white cheek is a patch of almost the same size, a little smaller: a number between 0.00036 and 0.00037 would open the paper and still fill the cheek, and a smaller one opens both. The picture was not cut again with such a number |
| Gould, *The Birds of Australia*, *The Birds of Great Britain*, *Birds of Asia*, *A Century of Birds from the Himalaya Mountains* | as they are |
| Cassin, *Illustrations of the Birds of California, Texas, Oregon, British and Russian America* (1862) | the plates are printed on a tint block, whose edge the cutter takes for a drawn line. Six were cut from a box set just inside the block (`box`, in pixels of the page); two are bound sideways, were turned, and needed no box |
| Temminck, *Nouveau recueil de planches coloriées d'oiseaux*; Des Murs, *Iconographie ornithologique*; Spix, *Avium species novae* | as they are; one plate of Temminck's, the Red-Legged Seriema's (card 665), with `threshold` 30 |
| *Magasin de Zoologie*, second series (one plate, the Orange-Breasted Bunting's, card 656) | with a larger `minArea` (0.02): the cutter's own number kept two strips of the page's edge |
| *Reports of Explorations and Surveys*, vol. X (two plates) | each of the two plates has two figures of two kinds of bird, and its box is set around the one of the card's bird. Cassin's Finch's (card 65): a box around the lower one, which ends under the upper bird's feet. `threshold` 28, because with the cutter's own number a patch of the pale belly went with the paper, and `holeArea` 0.0025, which opens a triangle of bare paper between twig, leg and belly. Vaux's Swift's (card 238): a box around the upper one, which ends above the lower bird, with the cutter's own numbers; its picture was edited after the cut ("The edit", below) |
| Fisher, *The Hawks and Owls of the United States*; Sharpe, *Monograph of the Paradiseidae*; Buller, *A History of the Birds of New Zealand* (one plate each; the first, the Swainson's Hawk's, is in the pack with an edit, "The edit" below, and the other two are held back) | as they are |

`threshold`, `minArea` and `holeArea` are the cutter's own three numbers. No plate of the first
import needed another value than the cutter's own, and of the plates from books that were cut
plainly six did: the Dickcissel's and the European Goldfinch's, each a smaller `holeArea`, the
Orange-Breasted Bunting's, a larger `minArea`, Cassin's Finch's, a `threshold` and a
`holeArea`, and the Double-Crested Cormorant's and the Red-Legged Seriema's, each a `threshold`
(the table above). The plates whose painted scene was left out have settings of their own ("Painted
scenes", below).

A file of Wikimedia Commons that was found by the bird's name is a scan as someone uploaded it:
a whole leaf with its lettering, a sheet with two prints pasted on it, or a picture already
cropped to the bird. Nine of the twenty were cut as they are, with the cutter's own numbers.
What was set for the other eleven, each because a look at the first cut found a fault that the
setting mends:

| plate | what was set | why |
|---|---|---|
| Red Avadavat (416), Roadside Hawk (667) | `box` | the sheet holds more than the plate: a second print pasted beside the bird (416), a ruled frame and lettering round the picture (667) |
| Ferruginous Pygmy-Owl (625), Spectacled Owl (683) | `threshold` 22 and 30 | pale parts of the bird that the usual 38 takes for paper |
| Pesquet's Parrot (322), Barred Antshrike (607), Smooth-Billed Ani (678) | `holeArea` 0.0008, 0.0006, 0.0008 | the cutter fills a small gap that the drawing closes in; a smaller number leaves the paper between a bird and its perch open |
| Rufous Hornero (670) | `holeArea` 1e-07 | no gap is filled at all. The number stands for none: the import takes no 0 here, and at the size of this scan the cutter makes the same picture, byte for byte, from 0 and from any number this small |
| Ocellated Turkey (654), Spotted Puffbird (685) | `holeArea` 0.02 | the other way: a pale part of the bird that the drawing closes in is kept as picture |
| Golden-Headed Manakin (627) | `box`, `threshold` 22, `holeArea` 1e-07 | the sheet holds a second, smaller print pasted below the first: a box around the upper one. A cut with the cutter's own numbers had the pale bill half eaten and kept a patch of paper under the belly: `threshold` 22 keeps the bill whole, and no gap is filled, as for the Rufous Hornero. A twig and a leaf end straight where the print's frame line stood |

**Every cut was looked at**, at the card's size, on white, which is the ground the site puts a
plate on, and on a dark ground, which shows paper that was left in. Three things were seen:

- A white bird on white paper is cut away with the paper. Where what is left no longer reads as
  the bird (a white egret, gull or swan; a duck or a hawk whose white breast is gone, so that its
  legs stand apart from it), the plate is held back, for the reason the hand review left such
  plates out of the first import, or it was edited after the cut so that the bird's own mask
  stands ("The edit", below).
  The hawk's plate, the Swainson's Hawk's (card 232), has come into the pack since, with an edit ("The edit", below).
  Where only part of the bird is white and the rest still reads,
  the plate is in the pack: on the site's white ground the missing part reads as white. Eleven
  plates that were cut plainly are of that kind: the head of the Bald Eagle, the flanks of the two eiders (the King
  Eider's plate, card 485, and the Common Eider's, 501), the bellies of the Dovekies (477), the neck of the Grey Heron (142), the neck
  stripes of the Lineated Woodpeckers (644),
  the head and neck of the Orinoco Goose (657), the thigh patch of the Great Cormorant (393),
  and three of the five plates that came in last, whose missing parts are listed below: the
  tail feathers and the throat of the Chestnut-Collared Longspur (70), the chin and throat of
  the Dickcissels (98) and the tail tips of a New Holland Honeyeater (316). On a ground that
  is not white each of these would show a hole. The eleven are plates from books.
  A twelfth was of that kind until it was edited: the Red-Breasted Merganser (199), whose flank and
  collar the cut took, and which now shows them in the scan's own cream ("The edit", below).
  A thirteenth was of that kind until it was edited: the Pacific Sea-Eagle (466), whose white
  shoulder, thigh and forehead the cut took with the feathers drawn on them, and which now shows
  them in the scan's own cream ("The edit", below).
  A fourteenth was of that kind until it was edited: the Andean Condor (604), whose ruff and wing
  patch the cut took with their drawing, and which now shows them in the scan's own cream ("The
  edit", below).
  Seven of the 14 plates whose painted scene was left out are of that kind as well: the chin
  stripe and the white of the undertail of the King Rail (158), the flank and the undertail of
  the Ruff (214), the wing bands of the flying Willet and the face, neck and belly of the grey
  one (252), the white of the breast and the flank of one Stubble Quail and the throat of the
  other (346), a sliver of the flank of a Trumpeter Finch (437), a sliver of the chin and the
  vent of the Indian Courser (462) and the throat, breast and belly of the Manx Shearwater (559).
  On a ground that is not white each of these would show a hole.
  Of the 35 plates under a licence that the pack had before 10 December 2026, laid on a coloured
  ground, three are of that kind too: the
  flanks and breast of the Maned Duck (311), the neck of the Pink-Eared Duck (324) and the neck
  and the white of the tail of the Great Hornbill (394).
- A plate whose drawing runs to the edge of the page ends there in a straight line. Those are in
  the pack as they are, but for the ones that were edited since and fade there ("The edit", below).
- A plate whose bird stands in a painted scene has no paper behind the bird to tell from it, and
  the plain cut keeps the scene as a block with the bird in it. Such plates from books at the
  Internet Archive are cut with the scene left out, and their credits say that they were edited:
  "Painted scenes", below. **The pack also has birds in a scene that nobody edited.** The first
  import, of files of Wikimedia Commons, has birds that stand in a vignette of ground, water and
  sky, which the survey's cutter kept with the bird: the American Oystercatcher (card 9), the
  Common Kingfisher (84), the House Sparrow (152), the Common Cuckoo (81), the Snowy Owl (224),
  the Wrybill (357) and the Malleefowl (310) are seven of at least 22 that were counted before
  any plate was edited. 168 plates of that kind have had their scene taken away since (the
  first were the American White Pelican, card 12, which was kept whole as a rectangle with its
  border, the Anhinga, 14, and the American Bittern, 4: "The edit", below; and fifty-seven more,
  which the table of "The plates that were edited" names, and says "background removed" for each:
  the Australasian Shoveler, 265, the Common Chaffinch, 79,
  the Desert Wheatear, 380, the Northern Pintail, 486, the Northern Shoveler, 181, the Red
  Junglefowl, 417, the Sulphur-Crested Cockatoo, 347, the Western Rockhopper Penguin, 703 and the
  White-Throated Kingfisher, 444; the Common Cuckoo and the Malleefowl,
  two of the seven named here; the Eurasian Tree Sparrow (117), the Eurasian Hoopoe (383),
  the Rock Pigeon (422), the Indian Paradise Flycatcher (463), the Rock Ptarmigan (492), the
  Eurasian Skylark (551) and the Willow Warbler (572); the Bearded Reedling (362), the
  Bobolink (47), the Common Starling (92), the European Golden Plover (553), the Forest Owlet
  (388), the Pūkeko (327), the Rosy Starling (425) and the White Stork (242); the Common
  Swift (93), the Common
  Teal (375), the Crested Tit (507), the European Greenfinch (554), the House Sparrow (152),
  which is one of the seven named above, the Regent Bowerbird (334), the Scarlet Macaw (675),
  the South Island Saddleback (539), the Taiwan Blue-Magpie (471), the Twite (438) and the
  White-Throated Dipper (248); the Common Kingfisher (84) of the seven; the Common Snipe's (504)
  and the Black Swan's (274); the Snowy Owl's (224), the Wrybill's (357) and the American
  Oystercatcher's (9), which are of the seven too; and the Black Skimmer's (30), the Common
  Merganser's (87), the Griffon Vulture's (144), the Hooded Merganser's (148), the Mallard's (166),
  the Purple Martin's (192), the Violet-Green Swallow's (239), Wilson's Storm Petrel's (254), the
  Brolga's (277), the Ruddy Shelduck's (426), the American Cliff Swallow's (574), the Surfbird's
  (594), the Red-Tailed Comet's (2010) and the Saw-Billed Hermit's (2036); and fourteen files that
  were found later by the bird's name ("Three
  more files", "More files found by the bird's name" and "The files that were cut later, for an
  edit", below), each a row of that table too:
  the Harpy Eagle (634), the White-Headed Duck (443) and the Yellow-Eyed Penguin (546), the
  Jabiru (639), the Red-Crowned Crane (418), the Southern Rough-Winged Swallow (681) and the
  Sungrebe (690), and the Boat-Billed Heron (615), the Least Seedsnipe (642), the Magenta Petrel
  (528), the Mute Swan (173), the Philippine Eagle (413) and the Sandwich Tern (564), and the
  Amazon Kingfisher (599); and sixteen more files found by the bird's name, which came into the pack on
  9 December 2026 ("The plates that came on 9 December 2026", below), each a row of that table too:
  the Brahminy Starling (452), the Brazilian Merganser (616), the Eurasian Coot (381), the Great Eared Nightjar (459), the Great Kiskadee (630), the Greater Rhea (633), the Inca Tern (638), the Italian Sparrow (515), the Large-Billed Crow (405), the Olive-Backed Sunbird (410), the Paradise Tanager (658), the Pheasant Coucal (323), the Red-Vented Bulbul (419), the Sunbittern (689), the Wattled Jacana (702) and the Zebra Dove (447);
  twelve of these sixteen had no painted scene either and are counted for their credits' words: what
  was taken away there is told in each row of the table;
  and eight files that came on 10 December 2026 ("The plates of 10
  December 2026", below), each a row of that table as well: the Bali Starling (448), the Iberian
  Magpie (514), the Black Noddy (273), the White-Tipped Dove (706), the King Vulture (641), the
  Wood Stork (256), the Andean Cock-of-the-Rock (603) and the Crimson Topaz (2032); and seven more, which came into the pack on
  10 December 2026 ("More plates of 10 December 2026", below), each a row of that table too:
  the Crested Oropendola (623), the Firewood-Gatherer (626), the Hoatzin (635), the Muscovy Duck (651), the Red-Necked Avocet (332), the Scaled Quail (219) and the Sulu Hornbill (470);
  six of these seven had no painted scene either and are counted for their credits' words: what
  was taken away there is told in each row of the table;
  and five more files of Wikimedia Commons, whose pictures were cut on
  10 December 2026 and whose rows name a fault that stays ("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below), each a row of that table too:
  the Baya Weaver (361), the Chiloé Wigeon (618), the Masked Lapwing (313), the Rufous-Collared Sparrow (671) and the Spoon-Billed Sandpiper (432);
  three of these five had no painted scene either and are counted for their credits' words: what
  was taken away there is told in each row of the table;
  and two more files of the first import, which were held back until the answers of 11 December 2026
  and came into the pack edited ("The plates that came in after the answers: cards 302 and 374", below), each a row of that table too:
  the Kākāpō (302) and the Common Tailorbird (374);
  the Kākāpō had a painted scene, and the Common Tailorbird had none and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  whether the Kākāpō was among the 22 was not written down either; and four files told under "The plates that were edited on 11 and 12 December 2026", below, each a row of that table as well:
  the Horsfield's Bronze-Cuckoo (296), the Ruddy Ground Dove (668), the Southern Lapwing (680) and the Stork-Billed Kingfisher (436);
  three of these four had no painted scene either and are counted for their credits' words: what
  was taken away there is told in each row of the table;
  and one more file of Wikimedia Commons, whose picture was cut on
  11 December 2026 ("The plates that were cut on 11 December 2026", below), a row of that table too:
  the Little Tinamou (646);
  it had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and two more files of Wikimedia Commons, whose pictures were cut on
  12 December 2026 ("The plates that were cut on 12 December 2026: cards 465, 612 and 708", below), each a row of that table too:
  the Blue-Grey Tanager (612) and the Nicobar Pigeon (465);
  none of these two had a painted scene either and are counted for their credits' words: what
  was taken away there is told in each row of the table;
  and three more files of Wikimedia Commons, whose pictures were cut on
  10 December 2026 ("The plates that came in after the answers: cards 113, 354, 562 and 649", below), each a row of that table too:
  the Marsh Seedeater (649), the Ruddy Turnstone (562) and the White-Breasted Woodswallow (354);
  two of these three had no painted scene either and are counted for their credits' words: what
  was taken away there is told in each row of the table;
  and one more file of the first import, which was held back until the answers of 11 December 2026
  and came into the pack edited ("The plates that came in after the answers: cards 113, 354, 562 and 649", below), a row of that table too:
  the Eurasian Magpie (113);
  it had a painted scene;
  whether it was among the 22 was not written down either; and one file told under "The plate that was edited on 12 December 2026: card 321", below, a row of that table as well:
  the Peaceful Dove (321), which had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and two more files, which were held back until the answers of 11 December 2026
  and came into the pack edited ("The plates that came in after the answers: cards 216, 326 and 583", below), each a row of that table too:
  the Princess Stephanie's Astrapia (326), a file found by the bird's name, which had a painted scene,
  and the Savannah Sparrow (216), a file of the first import, which had no painted scene either
  and is counted for its credit's words: what was taken away there, two fragments of handwriting
  on bare paper, is told in its row of the table;
  and one more file of the first import, which was held back until the answers of 11 December 2026
  and came into the pack edited ("The plates that came in after the answers: cards 186, 286, 312, 649 and 679", below), a row of that table too:
  the Peregrine Falcon (186);
  it had a painted scene;
  whether it was among the 22 was not written down either;
  and one more file of Wikimedia Commons, whose picture was cut on
  12 December 2026 ("The plates that came in after the answers of 12 December 2026: cards 431, 442, 455, 479 and 491", below), a row of that table too:
  the Daurian Jackdaw (455);
  it had a painted scene;
  and one more file of Wikimedia Commons, whose picture was cut on
  12 December 2026 ("The plates that came in after the answers: cards 610 and 677", below), a row of that table too:
  the Shiny Cowbird (677);
  it had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and two more files of Wikimedia Commons, whose pictures were cut on
  12 December 2026 ("The plates that were cut on 12 December 2026: cards 230 and 499", below), each a row of that table too:
  the Black-Necked Grebe (499) and the Squacco Heron (230);
  one of these two had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and one more file of Wikimedia Commons, whose picture was cut
  by 12 December 2026 ("The plate that came in for a bird whose first file was dropped: card 39", below), a row of that table too:
  the Black-Necked Stilt (39);
  it had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and one more file of Wikimedia Commons, whose picture was cut on
  12 December 2026 ("The plates that were cut on 12 December 2026 and mended on an answer of that day: cards 38, 154 and 213", below), a row of that table too:
  the Black-Headed Gull (38);
  it had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and one more file of Wikimedia Commons, whose picture was cut on
  12 December 2026 ("The plate that was cut on 12 December 2026: card 250", below), a row of that table too:
  the Whooping Crane (250);
  it had a painted scene;
  and two more files of Wikimedia Commons, whose pictures were cut on
  12 December 2026 ("The plates that came in after the answers of 12 December 2026: cards 420 and 421", below), each a row of that table too:
  the Red-Wattled Lapwing (420) and the Rhinoceros Auklet (421);
  each of these two had a painted scene;
  and three more files of Wikimedia Commons, whose pictures were cut on
  12 December 2026 ("The plates that came in after the answers of 12 December 2026: cards 403, 407, 414 and 427", below), each a row of that table too:
  the Indian Peafowl (403), the Little Grebe (407) and the Plumbeous Redstart (414);
  each of these three had a painted scene;
  and two more files of Wikimedia Commons, whose pictures were cut on
  12 December 2026 ("The plates that were cut on 12 December 2026 and came in after the answers: cards 285, 329, 338 and 342", below), each a row of that table too:
  the Eastern Whipbird (285) and the Red Wattlebird (329);
  neither of these two had a painted scene, and both are counted for their credits' words: what
  was taken away there is told in each row of the table;
  and three more files of Wikimedia Commons, which came into the pack on
  13 December 2026 ("The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", "The print that became the Laughing Kookaburra's plate on 13 December 2026: card 303" and "The plate whose name is tied through an older name, in the pack since 13 December 2026: card 662", below), rows of that table too:
  the Laughing Kookaburra (303), the Red-Breasted Meadowlark (662) and the Whooper Swan (571);
  none had a painted scene, and all three are counted for their credits' words: what
  was taken away there is told in their rows of the table;
  and two more files of Wikimedia Commons, which were held back until 13 December 2026 ("The plates that came in on the answer of 12 December 2026: cards 60, 151, 187 and 220", below), rows of that table too:
  the Canada Goose (60) and the Pied-Billed Grebe (187), each of which had a painted scene;
  and one more file of Wikimedia Commons, whose picture was cut by
  12 December 2026 ("The plate that keeps its scene inside an oval: card 208", below), a row of that table too:
  the Ring-Billed Gull (208);
  it had a painted scene, and a part of it stays inside an oval that fades to nothing all round;
  and one more file of Wikimedia Commons, whose picture was cut by
  12 December 2026 ("The plate that keeps its scene inside an oval: card 210", below), a row of that table too:
  the Roseate Spoonbill (210);
  it had a painted scene, and a part of it stays inside an oval that fades to nothing all round;
  and one more file of Wikimedia Commons, whose picture was cut on
  12 December 2026 ("The plate that was cut on 12 December 2026 and mended on an answer of that day: card 222", below), a row of that table too:
  the Snow Bunting (222);
  it had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and two more files of Wikimedia Commons, whose pictures were cut on
  12 December 2026 ("The plates that were cut on 12 December 2026 and came in after the answers: cards 290, 294, 299 and 523", below), each a row of that table too:
  the Black Robin (523) and the Kelp Gull (299);
  one of these two had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and one more file of Wikimedia Commons, whose picture was cut on
  12 December 2026 ("The plate that came in after the answers of 12 December 2026: card 406", below), a row of that table too:
  the Little Egret (406);
  it had a painted scene;
  and one more file of Wikimedia Commons, whose picture was cut by
  12 December 2026 ("The plate that keeps its scene inside an oval: card 61", below), a row of that table too:
  the Canvasback (61);
  it had a painted scene, and a part of it stays inside an oval that fades to nothing all round;
  and one file of Wikimedia Commons whose picture was made on
  12 December 2026 ("The plate that was cut on 12 December 2026: card 37", below), a row of that table too:
  the Black-Crowned Night-Heron (37);
  it had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and eleven more files of Wikimedia Commons, whose pictures were cut on
  12 December 2026 ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007", below), each a row of that table too:
  the Bee Hummingbird (2001), the Common Myna (372), the Grassland Sparrow (628), the Horned Guan (637), the Limpkin (643), the Red-Billed Scythebill (661), the Screaming Piha (676), the Spotted Dove (433), the Squirrel Cuckoo (686), the White-Bellied Woodstar (2007) and the White-Throated Magpie-Jay (705);
  six of these eleven had no painted scene either and are counted for their credits' words: what
  was taken away there is told in each row of the table;
  and one more file of Wikimedia Commons, whose picture was cut on
  12 December 2026 ("The plate that shows a young bird by its plumage alone, in the pack since 14 December 2026: card 469", below), a row of that table too:
  the Steppe Eagle (469);
  it had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table;
  and one more file of Wikimedia Commons, whose picture was cut on
  12 December 2026 ("The first plate that rests on a licence alone, in the pack since 14 December 2026: card 674", below), a row of that table too:
  the Scarlet Ibis (674), which had a painted scene;
  and one more file of Wikimedia Commons, whose picture was made on
  13 December 2026 ("Three plates for birds whose first file was dropped, in the pack since 15 December 2026: cards 301, 307 and 537", below), a row of that table too:
  the Rifleman (537);
  it had no painted scene either and is counted for its credit's words: what
  was taken away there is told in its row of the table; six
  of the eighty-two others
  had no painted scene and are counted for their credits'
  words: the Red-Crowned Crane, which stood on bare paper, the Least
  Seedsnipe, whose mound is the cutter's own cut, the Common Merganser, the Griffon Vulture and
  the King Vulture,
  for each of which the same operation brought back the white of the bird that the cut had taken for
  paper, and the Purple Martin, beside which it took away the end of a word of the plate's
  lettering). All seven of the seven named here are among them now. Whether the
  fifty of the first import that are not among the
  seven, and the first three, were among the 22 was not written down; the fourteen found later, the sixteen of
  9 December, the eight of 10 December, the seven more of that day,
  the four told under "The plates that were edited on 11 and 12 December 2026" and
  the one told under "The plate that was edited on 12 December 2026: card 321" were not of that import.
  Eighteen plates from books had their scene taken away
  the same way: the Red-Breasted Merganser (199), whose plain cut had kept a bank, reeds and
  water round the two birds, and the Common Goldeneye (82), the Tundra Swan (567), the Great
  Egret (135) and the Swainson's Hawk (232), which were held back until then, and the Greater Flamingo (138), of whose drawn ground with its grasses a soft patch under the two birds is left, and the Red-Legged Partridge (204), of whose painted strip of land a soft patch of the ground under the feet is left, and the Eurasian Marsh-Harrier (385), of whose painted bank behind the two birds a soft patch of the painted ground under the feet is left, and the Northern Gannet (177), of whose painted sea, sand and far rock the rock the young bird lies on and a soft patch of the sand under the adult's feet are left, and the Purple Gallinule (191), of whose painted bank a soft patch under the standing foot is left, and the Black Rail (609), of whose painted bank a soft patch under the feet of the two birds is left, and the Plain Chachalaca (660), of whose painted bank of grass a soft patch under the foot and the belly is left, and the Clay-Colored Thrush (619), whose plain cut had kept the painted wash round both birds, and the Snowy Albatross (679), of whose painted scene of sea, rock and sky a soft patch of the rock under its feet is left, and the Royal Spoonbill (335), of whose painted scene of sky, water, trees and rock a soft patch of the ground under the front bird's feet is left, and the New Zealand Fairy Tern (530), of whose painted bank, water and far shore a soft oval of the ground under each of the two birds is left, and the Forster's Tern (126), of whose painted rock, water and far shore a soft patch of the rock's top under the feet is left, and the Western Screech-Owl (596), of whose painted fir forest and mist nothing is left, the owl standing on the wood of its dead pine; and the rows of two
  more plates from books in that table name a painted landscape and a block of painted water that
  were taken away, the Greater Roadrunner's (140) and the Great Cormorant's (393). Nobody has gone through all the plates of the first import for this. Those that were not edited are
  the plain cut, as they were, and their credits say nothing of an edit.
  The table under "The edit", below, has every plate whose credit says "background removed", and
  names every plate that was edited and what was done.

The five plates from books that came in last (the Bullfinch's, card 55, the Chestnut-Collared
Longspur's, 70, the Dickcissel's, 98, the European Goldfinch's, 119, and the New Holland
Honeyeater's, 316) were each looked at beside the scan twice, the second time by a reader who
had only the cut, the scan and the card's names. Both looks missed white parts of birds that
went with the paper. A third look, at the scan with every pixel the cut leaves out painted on
it, found them: three of the five are among the eleven plates above. What is known of the
five and kept (a number of pixels is of the 446 by 684; those of a bird's parts were counted
inside outlines traced by hand on the scan and are good to about a fifth):

- White and pale parts of a bird that went with the paper. On the Longspur's plate: the white
  outer feathers of the spread tail, on both sides, which the plate draws as an outline on the
  paper, so that the cut keeps the tail's dark middle alone; the white under the tail; and the
  white throat. Together that is about 700 pixels. A dark feather tip under the tail, of about
  50 pixels, is gone too: it stands too far from the body for the cutter to count it in. On
  the Honeyeater's: the white tips of the lower bird's tail, whole, about 200 pixels; the dark
  webs between them are kept. On the Dickcissel's: the male's white chin and throat, the white
  between its bill and eye and the white under its eye, about 75 pixels; the pale throat of the
  female; and bits of both birds' pale thighs. On the Goldfinch's: a hole of about 20 pixels in
  the pale throat of the young bird. Both Bullfinches are whole, the white rump of the one and
  the white belly of the other included. On the site's white ground none of this shows; on any
  other ground each would be a hole.
- Bare paper that the drawing closes in, in patches of 20 pixels and more: one of about 75 on
  the Goldfinch's plate (the table above); four of 26 to 42 on the Dickcissel's (the table
  above), two in the flower spike, one between the male's leg and a grass blade and one between
  two blades; three of 21 to 40 where the leaves of the Longspur's plant meet its stem and the
  ground; thirteen slivers of 22 to 62 between the leaves and twigs of the Honeyeater's; and
  some seventeen, of 23 to 92, between the needles and twigs of the Bullfinches' larch and in
  the leaves round the nest. On the site's white ground they do not show.
- Of the plants, the Longspur's pink flower head is a little ragged, an unopened flower spike
  beside the Honeyeaters is mostly gone, and so are the faint tufts of larch behind the
  Bullfinches.
- The figure numbers 1 and 2 that are engraved beside the two Dickcissels are in the cut as
  specks of four or five faint pixels each, which cannot be read. A small spider drawn beside
  the Longspur's plant is not in the cut.
- The Bullfinches are small inside their larch bough with its nest, and the Longspur is small
  beside its plant, because the cutter lays the whole drawing into the card's picture box. The
  bough ends straight where it runs off the page.

The Savanna Hawk's plate (card 673), a leaf of Temminck's *Nouveau recueil*, came in after
those five. It was cut on 6 December 2026 with the cutter's own numbers and looked at beside
the scan twice in the same way, and both looks take it; a third look of the kind the five had
found nothing of the bird left out. A speck under a hind claw, a little darker than the
paper, is kept (a search of the picture for patches of the page's own colour of 40 pixels and
more finds none). The name pencilled under the caption, the scale line and the plate number
are not in the cut.

The Orange-Breasted Bunting's plate (card 656), a leaf of the second series of the *Magasin de
Zoologie* (Oiseaux, pl. 22, lettered "Mag. de Zoologie. 1841.", "Passerina (Spiza)
Leclancherii. Lafresnaye." and "Prêtre del."), was cut on 6 December 2026 with `minArea` 0.02
and looked at beside its scan in the same way; both looks take it, and a third look at the scan
with every pixel the cut leaves out painted over found the bird whole. The pale perch is ragged
at both ends, where its wood went with the paper, and a speck of a few pixels is kept beside
the throat. "gr. nat." beside the foot and the caption are not in the cut. The credit names
"Prêtre", as the plate is lettered: nothing that was fetched says that the Prêtre of this
journal is the Jean Gabriel Prêtre of Temminck's plates, so the name stays as it is lettered.
It is the first plate of the pack whose source states no rights ("What a ground can have beside
it", above).

The Double-Crested Cormorant's plate (card 99), a leaf of the sixth volume of Audubon's octavo
edition (Pl. 416, lettered "Double-crested Cormorant. Male."), and the Red-Legged Seriema's
(card 665), a leaf of the fifth volume of Temminck's *Nouveau recueil* (planche 237, lettered
"Cariama de Marcgrave." and "Prêtre."), were each cut with `threshold` 30 and looked at beside
their scans twice in the same way, and both looks take them; the Cormorant's first cut, with the
cutter's own number, was doubted for the bill and made again. The Cormorant's cut ends straight
at its lower edge, where the box ends the page above the initials. Left of the rock it keeps a
few faint marks, which a later reading of the scan found to be birds of a far flock on the water
and lines of waves: a little of the plate's far scene, which the plain cut does not take out.
Nothing was done to the picture after the cut, and its credit says nothing of an edit. The
credit says that the book's name for the bird was first given to another bird, and the Seriema's
book's record says "No Known Copyright Issues" ("What a ground can have beside it", above, has
both).

Cassin's Finch's plate (card 65), a leaf of vol. X of the *Reports of Explorations and Surveys*
(Birds, Plate XXVII), was cut on 6 December 2026 and looked at in the same way. The cut is the
lower figure alone, so the two twigs end straight at the top, where the box ends. A speck of
paper stays between the toes on the right twig (about 24 pixels of the 446 by 684); the two
closed-in parts of the belly, which are smaller than the triangle that was opened, stay filled.
A look at the scan with every pixel the cut leaves out painted over found the finch whole, the
pale belly with it, and "Fig. I" out. The plate letters no name of anyone, so its credit says
"artist not named" ("A plate can name nobody", above): it is the first plate of the pack with
that credit; the second is the Golden-Headed Manakin's (card 627), a file of Wikimedia Commons
("The plates found by the bird's name", below). Its record has no `pageSays.artist`, which most records of leaves repeat the
plate's line of artists in, and its entry under `read.name` that is marked `"on": "plate"` is
the plate's number and the label of the figure, by which the list of illustrations names the
bird, and no name.

The plates found by the bird's name that were cut on 5 December were looked at in the same way,
each twice, and their
pictures were then searched for paper kept as picture ("The plates found by the bird's name",
below). What is known of them and kept:

- Four pictures keep a bit of bare paper where the drawing closes it in, each under 100 pixels
  of the 446 by 684: between the two legs of the Variable Oystercatcher (card 544, 42 pixels),
  between the feet of the Blue-Headed Parrot (613, 46) and of the Spectacled Owl (683, 43), and
  in the fork of a twig beside the Roadside Hawk (667, two bits of 94 and 53). On the site's
  white ground they do not show.
- The Roadside Hawk's branches ended in a straight line where the plate's ruled frame was
  (they fade there since the plate was edited: "The edit", below), and
  the sand under the Variable Oystercatcher is ragged at the right, where its wash fades into
  the paper.
- Two plates show another plumage than the one the card's name or picture brings to mind. The
  Barred Antshrike's (607) is the female, rufous and unbarred (the sheet is lettered "N° 2. Le
  Rousset"); the barred male is not on it. The Red Avadavat's sheet (416) has two prints, and
  the record is of the large one, by Seligmann after Edwards: a brown bird with a yellow belly
  and white spots, the hen or a young bird, not the red cock. Neither credit says so: a record
  can say that its plate shows the female alone since 11 December 2026 ("Four answers of 11
  December 2026", below), and neither of these two records was changed for it.

## The edit

Some plates are edited after the cut, so that the plates sit in one picture style: the whole bird,
no frame, caption or plate number, no block of painted scene, and a cut edge of ground or perch
that fades softly. A scene that has to stay, or the water a swimming bird sits on, stays inside an
oval that fades to nothing at its rim (answered on 12 December 2026). The tool, its rules, its
checks and its tests are in [style/](style/README.md); this is what the pack keeps of an edit.

**What an edit does.** `style/plate_style.py` loads the cutter above as a module and changes the
opacity of the cut and nothing else: `remove-frame` (the scan is cut again from a box just inside
a drawn frame), `recut` (cut again with other settings), `remove-background` (what lies outside
the bird's mask, and a perch's, is made clear; a soft ground patch may be kept under the feet,
or, by a ground that says `"kind": "oval"`, a scene or a swimming bird's water inside an oval that
is solid in its middle and clear at its rim, which the tool's `ground` check holds in a way of its
own: [style/RULES.md](style/RULES.md), rule 3) and
`fade` (a straight cut edge fades to nothing over 28 pixels of the card, or over a width that
the plate's row of the table below names, which is fewer where the faded thing is narrower than
that and the record says so). Every pixel that shows
is a pixel of the scan, scaled to the card. Nothing is drawn, filled, repainted, recoloured or
mirrored, and the bird itself is never faded. The tool has one operation that changes colour,
`levels` (every pixel times one number); the pack takes no plate with it, and the import refuses
one.

**Where the bird is.** For a `remove-background` something has to say which pixels are the bird.
That is a mask: a 1-bit picture the size of the scan, made once by `style/make_masks.py` with a
segmentation model (HQ-SAM, ViT-B) from boxes and points that the record keeps. The mask says
where the bird is and does nothing else: plain code multiplies a scan pixel's opacity by it. A
`fade` reads the bird's mask as well, also on a plate where nothing else is taken away: where the
bird lies, the fade leaves the picture as it is, and the tool makes no fade without that mask. The
masks are files of this repository (`style/masks/<card id>.<name>.png`), each pinned by its
SHA-256 in the plate's record, so **a picture is made again from its scan, its record and its
masks with no model running**. The model's weights and code are not in the repository
([style/README.md](style/README.md) says where the weights come from), and nothing in a build, a
test run or CI runs that step.

**What the record holds.** `picture` stays what the cutter makes from the scan with the record's
`cut`, and `cut-plate.py --check` goes on comparing it. Beside it, `edit`:

| field | what it holds |
|---|---|
| `outcome` | `fade`, `remove-background` or `recut` |
| `why` | one sentence on what the picture needed |
| `ops` | the operations, in order, with their numbers |
| `masks` | for each mask its file, its SHA-256 and what the mask step measured |
| `maskModel`, `prompts` | the model the masks were made with, by the SHA-256 of its weights, and the boxes and points it was given |
| `credit` | the words the credit adds: "Edited for Wingsearch: " and what was done |
| `picture` | size and SHA-256 of the edited picture, which is the file in `src/assets/cards/birds-plates` |

The import compares the pack's file with `edit.picture` where a record has an `edit` and with
`picture` where it has none, holds the form of an edit, and writes what was done into the plate's
credit (`edited` in `plates.json`): "recut", "frame removed", "background removed", "edges
softened", in that order. It reads no mask and no scan. A plate under a licence that asks for
credit may be edited like any other since 9 December 2026 ("A licence that asks for credit",
above): the site then says what was done in the licence's own line, "Adapted (cut to the card,
background removed, edges softened) from …", and draws no separate line "Edited for Wingsearch".
Nine licensed plates of the pack are edited, the White-Tipped Dove's (card 706), the Andean
Cock-of-the-Rock's (card 603), the Blue-Grey Tanager's (card 612), the Many-Colored
Fruit-Dove's (card 312), the Plumbeous Redstart's (card 414), the Grassland Sparrow's (card
628), the Keel-Billed Toucan's (card 640), the Eastern Whipbird's (card 285) and the Scarlet
Ibis's (card 674). What changes a colour
(`levels`) is refused for a licensed plate as for every other.

```bash
scripts/plates/style/plate_style.py check --scans <folder with the fetched files>
```

makes every edited picture again from the fetched file, the record's operations and the masks, and
compares the bytes with `edit.picture` and with the pack's file; it needs the cutter's three
packages and nothing else. `test/plate-style.test.mjs` runs it with `PLATES_FETCHED=<folder>`, and
without the scans holds what can be held: that a picture of the pack which is not the cutter's has
an `edit` that pins it, that every mask is the file its record pins and no mask is left over, and
that every credit is what its operations make.

**The plates that were edited**, each looked at beside its scan by a verifier who had not made its
masks:

| plate | what was done | its credit adds |
|---|---|---|
| Acorn Woodpecker (2) | the trunk ended in a straight cut at the bottom of the picture: it fades | edges softened |
| American Bittern (4) | cut again from a wider scan, in which no claw is cut ("The American Bittern's wider scan", below); the painted grass and water taken away, a soft patch of ground kept under the feet | recut, background removed, edges softened |
| American Oystercatcher (9) | the bird stood in a painted vignette of sky, sea and beach, which the cut kept whole, with the painter's monogram at its lower left and the sand cut straight under the front foot: the vignette is taken away, and the bird stays by its mask on a soft patch of the sand under its feet | background removed, edges softened |
| American White Pelican (12) | the plate was kept whole as a rectangle of painted sky and water with its border: the scene is taken away, a soft patch of ground kept under the feet | background removed, edges softened |
| Anhinga (14) | the painted scene behind the two birds is taken away; the birds and the trunk they sit on stay, and the trunk fades where it was cut | background removed, edges softened |
| Bananaquit (606) | the cut kept scan paper as picture in three closed gaps, between the stem and a leaf at each of the stem's two upper nodes, where it read as part of the stem, and inside the upper foot's loop of toes: the plate is cut again with a smaller hole area of the cutter, which opens these three gaps and nothing else, with no mask and no region; the stem's outline, the small leaf stalk and the two hair-thin claw lines stay (the white vent, throat and tail tips, which the cut took for paper, are left as they are, and so is a sliver of paper under the twig inside the hind claw's curl) | recut |
| Baya Weaver (361) | the cut kept the print's frame line with scraps of the lettering above it and a wedge of scan paper between two twigs and the frame, and it took the bird's pale belly and under-tail for paper, so that the leg hung apart from the body: the picture is cut again just inside the frame, the bird's own mask stands over the belly and the under-tail alone (the leg and the feet keep the cut's own outline), the branch runs out soft where the frame ends it at the left, and at the right it runs out soft short of the place where the pasted print's scissor cut takes the underside of its elbow, so that the elbow and the branch's upturned end beyond it are not shown; a fleck of the clipping's bare paper stays inside the curl of the lower foot's hind claw (about 5 by 4 pixels of the card) | frame removed, background removed, edges softened |
| Bee Hummingbird (2001) | The plain cut took the white throat and breast of the bird on the stem, the lower white tip of its tail and the white breast of the bird on the flower for paper. In three small regions round those parts the birds' own mask is kept, which makes them solid in the scan's own white; everywhere else the picture is the plain cut's. Three small rests stay, seen only when the picture is enlarged: the upper white tips of the tail of the bird on the stem are a little see-through at their outline (about 5 pixels of the card), loose rests of the pale vine stay beside it (a tendril's arc, tips of the flower's filaments), and under the breast of the bird on the flower the stubs of the flower's filaments end in a straight edge of about 5 pixels, where the lower side of a region crosses them. | background removed |
| Black Robin (523) | the plain cut was a straight-sided block of the painted scene round the black bird, with the bill of another kind of bird at its right side and the printed number of the figure on the log between the feet: the whole scene is taken away and the bird is kept alone by its own mask, with nothing under its feet, because the printed number lies on the log there; the mask's edge is not drawn in, so that the thin hind claws stay whole; the tips of the fine bristles under the bill's base end at the soft edge, by at most 2 pixels of the card, and a soft dark shade beside the top of the right leg, a box of about 8 by 16 pixels of the card, is outside the mask and so not in the picture; round the toes and the claws a fringe of the log's tan paint of about one pixel of the card stays, seen only when the picture is enlarged | background removed |
| Black-Crowned Night-Heron (37) | the cut had kept a second study of the sheet, the egg with its shadow, beside the bird and a piece of the printed caption above its head, and had taken the pale throat, the front of the neck, parts of the pale legs and the three thin plumes of the nape for paper: the bird and its branch stand by their own masks everywhere but at the bill, so the egg and the caption are gone and the throat, the neck, the legs and the plumes show as the scan has them (the plumes as one band from the nape down to where their lines part); the bill keeps the cutter's own cut, which has its two black lines whole where the mask would have thinned them, and with it the pale fringe that this cut leaves beside those lines, which shows on a dark ground only; the flat underside of the branch's lichen-grown end fades; the thin stalk of the small leaf between the legs, which the cut had broken a little under its leaf, runs whole from the leaf to the branch | background removed, edges softened |
| Black-Headed Gull (38) | the plain cut took the white face, neck, breast, belly, thighs and tail and the white edge under the wing for paper, so that the ground showed through the bird, and ended through the tip of the wing: the plate is cut again with the right side of its window on the paper beyond the tip, the bird's own mask stands inside two rectangles round the white parts, which show again in the scan's own colours, and the rock's two straight ends, at the left and at the bottom, fade to nothing over 13 pixels of the card; everywhere else the cutter's cut stands | recut, background removed, edges softened |
| Black-Necked Grebe (499) | the plain cut kept the print's painted scene as a straight-sided block with pieces of the printed lettering under it, and took the young bird's white throat, breast and belly for paper: both birds stand by their own masks, the young bird's front in the scan's own pixels, and the painted scene is taken away but for a soft patch of the bank under the two birds; round the adult's crown the picture keeps the cutter's own cut, which holds the fine strands of its crest; where that strip of the cut ends behind the nape, a tick of its pale fringe two pixels of the card wide stays | background removed, edges softened |
| Black-Necked Stilt (39) | The plain cut took the white of the throat, the front of the neck, the breast and the belly for paper, and with it the lower end of the breast's outline and the breast's feather drawing, and it kept the second picture that is pasted beside the print and specks of the printed line under the mound: the recut raises the cutter's own number for the least size of a piece, which leaves the pasted picture out, the bird's own mask stands from the head to the thigh feathers, the wing tips and the under-tail feathers, three regions in bare paper under the mound take the printed line away, and both legs from the thigh feathers' lower ends to the feet, the feet and the mound with its grass stay as the cutter cut them, with the gap between the legs clear as it was. The second look at the plate let pass: the mound's own drawn underside is crisp over 52 card px (scan x 416..527; the scan's edge is as crisp, no ground patch, edges check 22); a detached tip of a grass blade left of the left tuft (scan 231..241, 871..882; 3 by 5 card px); a rest of lettering of 3 scan px at opacity 15 of 255 or less (379..380, 980..981); 1 to 2 card px of paper inside the mask at the wing tips' notch and at the top of the gap between wing and tail. | recut, background removed |
| Blue-Black Grassquit (610) | The branch ends at the left in a straight cut, where the print itself was cut out of its sheet. One fade at the left softens that end; nothing else is changed. Two specks of the page stay, each a few pixels of the card: a grey one between the legs and a pale one between two toes. A nub of about 1 by 3 pixels of the card stays at the breast's outline. | edges softened |
| Blue-Grey Tanager (612) | the cutter's window lay so close round the picture that it ended through the tip of the tail, and the cut kept letters of a signature that is written along the lower end of the stalk the bird sits on: the plate is cut again with the whole scan as the page, which gives the tail whole, and in one region at the stalk's lower end the stalk runs out softly before the signature begins; no painted background was there to take away, and everywhere else the picture is the cutter's own cut | recut, background removed |
| Brahminy Starling (452) | the sheet is a mount with two prints, and the cut kept both, the large print of the card's bird and a clipping of another print pasted over its upper right, with a wedge of the scan's paper inside the stump and a speck of foxing beside it: the clipping, the wedge and the speck are taken away in three parts by the bird's and the branch's own masks, and the cut of the bird and its branch stands as it was | background removed |
| Brazilian Merganser (616) | the cut kept the scan's paper where the two legs close it in, a wedge between them, and specks of the print's small lettering under the left end of the mound: both are taken away by the masks of the bird and its mound, in two small regions round those places | background removed |
| California Scrub-Jay (583) | the cut that left the scene out had left the painter's initials out with three rectangles, which cut the leaf above them in flat steps and took that leaf's narrow end and its stalk, and its box clipped the tip of a leaf at the top, lay on the tail's edge and ended the twig above its painted foot: the plate is cut again with a wider box, so that the leaf's tip, the tail's edge and the twig's foot are whole, the initials are taken away along the leaf's lower edge, round its narrow end and along its stalk, and the top is softened over the one leaf that the print's own frame cuts | recut, background removed, edges softened |
| Canada Goose (60) | the plain cut kept the whole painted scene (reeds, bank and dark ground, up to the print's straight edges) and took the throat end of the standing goose's white cheek, with the head's outline there, for paper: the bird's own mask stands, which brings the cheek back whole, keeps a soft patch of the rock under its feet and takes away the rest of the scene, and with the scene the plate's second goose, which is drawn half hidden behind reed blades and cannot be parted from them; a small rest of a reed leaf stays at the throat, under the tip of the white cheek (about two pixels of the card) | background removed, edges softened |
| Canvasback (61) | the plain cut kept the painted scene as a hard square, a bay with a far town, water, a rock and a bank, and took the pale sky for paper but for a ragged rest of cloud: the plate is cut again so that the sky is whole, and the scene then stays only inside one oval that is solid in its middle and fades to nothing all round, with the three ducks whole by their own masks; the swimming duck stays on its water, and what the print draws of it under the water, its legs and feet, stays with the water and fades with it; the bank between the legs of the duck at the left stays with that duck | recut, background removed, edges softened |
| Chiloé Wigeon (618) | the sheet is a mount with two clippings, and the cut showed both and took the white faces, breasts and bellies of the lower clipping's two birds for paper: the recut takes the lower clipping, whose printed caption names its figures; the two birds are kept by their own mask with the two turfs they stand on, so that the painted water, the caption, a size mark and the clipping's edge go, and two small regions take away the paper between each bird's legs; those two regions clear the turfs' own pale washed ground between the legs, not scan paper, and end it in straight lines (about 2 pixels of the card each) | recut, background removed |
| Clay-Colored Thrush (619) | the plain cut kept the painted wash round both birds, the sheet's second figure with the branch it sits on, a rock, stems, loose leaves and the two printed figure numbers: the card's bird is kept by its own outline, with the branch under its feet, which holds a leaf that lies in its fork behind the left leg, and the two leaves that grow from that branch, each by its outline, and with the drawn lines where two of these parts touch; the wash and everything else are taken away, all but one grey patch of the wash that shows through the branch's fork right of the left leg (about 17 by 7 pixels of the card's picture): the branch's outline holds it, and an outline that lets it go also lets go drawing of the leaf, of the branch and at the feet, so it stays and reads as a pale part of the branch; where the left leg crosses the branch a few pixels are half see-through; and the branch runs out softly at the right, where it goes on behind the twining stems | background removed |
| Common Merganser (87) | the cut had taken the pale breast, the front of the neck, the white of the wing and the belly for paper, with the engraved lines that draw them (30% of the bird, the head hung by the nape): they come back from the bird's own mask, in the scan's own cream | background removed |
| Common Myna (372) | the plain cut kept the print's ruled frame, which is tilted and touches the tail's tip, specks of the handwriting above it, a sprig with leaves behind the bird and the scan's paper between the legs, and it took for paper the white of the belly, of the feathers under the tail and of the tail's tip: the edit keeps the bird and the branch it stands on by their own masks and takes everything else away, which brings the white back solid, clears the gap between the legs and leaves nothing of the frame, and it lets the branch run out softly at the left and at the foot, where the frame had cut it; the faintest outer hatching of the white feathers under the tail (a sliver about 30 pixels of the card long and 2 to 3 across) and the wispy ends of the white belly's lowest strokes (about 28 pixels wide, 1 to 4 tall) lie outside the bird's outline and are not shown, the tail's upper corner, which lies against the print's frame in the scan, ends upright for about 14 pixels of the card, the white under the tail ends 1 to 3 pixels short of its last hatching in a flat step 10 to 17 pixels long, a crumb of the sprig's stem stays at the back's outline (about 2 by 2 pixels), flecks of the scan's paper stay in the loops of five claws (the largest about 4 by 4 pixels) and a sliver of it stays in the bill's gape (about 13 by 2 pixels), the dark right edge of the right leg's upper part and of the thigh (about 1 pixel by 17), a line of rust wash along the lower breast (about 1.5 pixels by 21) and a wash under the branch (about 2 pixels by 12) lie outside the outlines and are not shown, a half-clear sliver of the scan's paper stays along the branch's lower left edge (about 1 pixel by 11) and the tip of the first spike of the branch's stub is short by about 1.5 pixels | background removed, edges softened |
| Common Tailorbird (374) | the cut kept the scan's paper as picture in closed gaps: on both sides of the middle leaf over the nest, between the upper leaf and the stem, between the perched bird's legs, between the two hanging leaves at the right, under the long left leaf, and between the small leaf by the perched bird's right foot and the stem; the plate is cut again with a smaller hole area of the cutter, which clears the first six and leaves the nest's white wool whole, a small region takes the paper out of the gap by the foot, and small regions that hold nothing but paper take out the grains of the page's tint that the cutter kept as drawing, left of the nest and between the two hanging leaves; paper stays half see-through in the narrow ends of the strip under the long left leaf, with one grain grown into the stem's rim there and a smaller one on the middle leaf's rim, and in the point of the gap above the first stitch, where a rectangle would take drawing with the paper, and the thin lower outline of the second stitch is faint over about 3 px of the card where it crosses an opened gap | recut, background removed |
| Crested Oropendola (623) | the cut took most of the bird's pale bill for paper, with its drawn outline, so that a ragged sliver of the bill was left: in a small region round the bill the bird's own mask stands in the cut's place, which brings the bill back whole; everywhere else the cutter's cut stands | background removed |
| Daurian Jackdaw (455) | the cut's window ended in a straight line through the tail and the stump, and the cut took the white collar, breast and belly for paper, so that the head hung apart from the body: the picture is cut again from the whole scan, the bird and the mossy stump it stands on are kept by their masks, and the willow leaves and the pale wash painted behind the bird are taken away; a thin gap opens between the wing's lower edge and the stump, where the print has them touching (about 14 by 3 pixels of the card), and a faint foxing spot of the page stays inside the white breast (about 6 by 5 pixels of the card) | recut, background removed |
| Eastern Whipbird (285) | the plain cut ended the tail and the crest in straight lines although the scan has them whole, kept scan paper in two gaps between the grass blades, and took the white cheek, the pale place before the eye, the white bars of the flank, the pale breast and belly and the pale vane of the lowest tail feather for paper, so that they were holes in the bird on every ground but white: the plate is cut again from the same box of the page with a smaller number for the holes the cutter fills, and the bird's own mask stands inside boxes within the head, along the flank and the belly, round the tail's pale vane and over a pale streak at the tail's base, so that those parts show in the scan's cream; the legs and toes stay the cutter's own, their drawn outlines with about 2 pixels of the card clear between the lines, and the stump's pale lit side and the tuft's faint seed stalks are not shown; under the base of the tail a speck of about 2 by 2 pixels of the card is nearly clear (43 of 255 at its lowest), and beside it the end of the pale streak is a notch of under 2 pixels; at the very tip of the tail paper shows between the strokes of the fringe over about 3 by 6 pixels of the card, on the outline; the upper line of the near foot's hind toe is broken over about 5 pixels of the card, as the cutter cut it, with the claw whole; and a loose tip of a grass blade of about 4 by 9 pixels of the card and a faint speck of about 3 pixels stand apart from the tuft | recut, background removed |
| Emu (286) | the plain cut kept the whole painted scene round the bird (sky, grass, a leafy plant and the ground out to the rim of the vignette) and the monogram drawn on the stone at the lower left: the bird is kept by its own mask with a soft patch of the painted ground under its feet, and the rest is taken away, which clears the gap between the two legs above the patch, the gap between the back and the neck and the scene under the belly, the tail and the bill; hair-fine tips of the plumage at the rim of the tail and the belly and of the curls of the crest, finer than the outline of the mask, are left to that outline | background removed, edges softened |
| Eurasian Coot (381) | the cut kept the print's whole scene, a lettered stone behind the bird, grass, water and the bank with the engraver's name, all ending in the print's straight edges: the bird is kept by its own mask with a soft patch of the mossy bank under its feet, and the rest of the scene is taken away | background removed, edges softened |
| Eurasian Magpie (113) | the cut's window ended at the tip of the perched bird's tail, and the cut kept the painted scene of the lower vignette (a hill, a plain, grey sprigs and a pale wash beside the tail) round a second magpie in flight: the plate is cut again with a higher threshold, which moves the window off the tail's tip and clears the pale wash between the tail and the pine needles; the scene is then taken away in rectangles whose outer sides lie in bare paper, inside the tail or between a pine needle's tip and the scene, with both birds kept by their masks and the pine branch left as the cutter cut it down to those sides; in the rectangles that hold the flying bird the masks stand in the cut's place, because the cut lost the white feathers of its wings with the paper. A rest of a grey sprig's leaf, 1 by 2 px on the card, stays on one needle's tip, and the last 2 px of a hanging needle's tip, which lies over the hill, go with the scene | recut, background removed |
| Eurasian Marsh-Harrier (385) | the plain cut kept a painted bank behind the two birds, stubs of grass stems with a wedge of the scan's paper between two of them and strokes of the artist's signature at the rim of the painted ground: both birds are kept by their own outline, with a soft patch of the painted ground under the feet, and the bank, the stems and the signature are taken away, the bank between the standing bird's wing tip and the dark feathers over its tail in a region of its own, but for a speck of the bank at the point where the two meet and a hair of it along the upper edge of that bird's wing, and the outline stops at the inner side of the dark rim at the base of its tail, and the very end of the point of the left foot's lowest claw fades out with the ground | background removed, edges softened |
| Firewood-Gatherer (626) | the cut took the bird's white throat and the pale outer tail feathers for paper, with the throat's drawn outline, and it kept a sliver of scan paper between the two legs: in one region round the throat and in four that step along the pale tail feathers the bird's own mask stands in the cut's place, which brings both back inside their drawn lines, and one small region clears the paper between the legs; outside these regions the picture is the cutter's own cut | background removed |
| Grassland Sparrow (628) | The plain cut took the bird's pale throat and breast for paper, kept a wedge of the scan's paper under the tail, and kept a ragged rest of a faint grass blade on the bird's back. Cut again with a smaller size for a gap, which opens the wedge; in two small regions the bird's own mask is kept, which makes the throat, the breast and the pale flank solid, and in a third the rest on the back is taken away. The top of the tall blade of grass is the blunt end of the cut, 3 pixels of the card across, with four pale specks beside it; it reads as the blade's tip. | recut, background removed |
| Great Eared Nightjar (459) | the cut's window stopped short of the tail's rounded end and cut it off in a straight line, and it kept the painted cream wash and the spray of leaves behind the bird: the cut is made again with the whole scan as the page, which gives the tail whole, and the wash and the leaves are taken away, the bird and the mossy bank it lies on kept by their own masks | recut, background removed |
| Great Grey Owl (479) | the cut kept the scan's paper in the closed gaps between the needles of the two fir sprigs, a patch and a few specks of the page's tone beside the head, and letters of the artist's signature beside the branch's broken end: the plate is cut again with a smaller number for such gaps, which clears most of them; in small regions inside the owl's pale breast and at the branch's pale top the bird's and the branch's own masks stand, since the same number would open both; and small regions take away the patch, the specks and the signature's letters with a little of the pale wash under them; small wedges of the scan's paper stay in the smallest closed gaps between the needles of the two fir sprigs (about two dozen, a few pixels of the card each), and the first letter of the signature, which is not legible, stays inside the wash of the branch's broken end | recut, background removed |
| Great Horned Owl (136) | the branch the owls sit on ended in a straight cut at the left of the picture: it fades | edges softened |
| Great Indian Bustard (395) | the plain cut ended through the dark tip of the tail, kept the scan's paper between the two bands of the cast shadow and took the pale face, bill, neck, breast, belly and upper legs and the pale upper sides of the far foot's toes for paper: the plate is cut again from the whole scan, which gives the tail whole and opens the shadow's gap, and from the head down to just above the shadow, on the three toes of the far foot and on the front of the near foot's middle toe the bird stands by its own outline, which keeps the pale parts with their drawn lines; no painted background was there to take away, and the gap between the far foot's upper two toes, the tip of the gap between its middle and lower toes, the rest of the feet and the cast shadow are the cutter's own cut | recut, background removed |
| Great Kiskadee (630) | the cut kept the print's ruled yellow frame with the lettering outside it and a wedge of the scan's paper between the right leg, the belly and the twig, and the branch ended straight where the frame cut it: the frame is taken off with a box just inside it, the wedge is taken out by the bird's and the branch's own masks, and the branch fades out at both cut ends | frame removed, background removed, edges softened |
| Great Potoo (631) | the cut kept a wedge of the scan's paper between the bird's side and the arch of the stump, and a speck of the printed plate line under the tip of the lowest leaf: the scan is cut again with a smaller `holeArea`, which clears the wedge, and inside a box that ends in the paper between that leaf's tip and the printed line, so that no lettering is in the picture | recut |
| Greater Prairie-Chicken (139) | the plain cut ended the mound in straight lines at the bottom and at both sides, kept the plant beside the bird and took pale parts of the breast for paper: the plant (its head of flowers, its stalk, its leaves and the two fallen flowers) and the dark soil round it are taken away, the bird stands by its own mask, so that the breast is solid in the scan's own colours, and the earth under its feet is kept inside an oval that fades to nothing all round, with the earth close to the legs and toes kept by a mask of its own, so that all eight claws stand on earth; a part of one leaf stays inside the oval and fades with it, three toes that reach past the oval's rim keep a soft bump of earth of about 10 pixels of the card each, a stub of the plant's stalk of about 2 by 1 pixels of the card stays under the tail, and a pale orange stain of the page of about 2 by 4 pixels of the card stays at the breast's outline | background removed, edges softened |
| Greater Rhea (633) | the cut kept the print's scale line under the mound and two stains of the paper, a dot above the back and a blot behind the crown: they are taken away by the bird's mask, and the mound fades where its flat base was left | background removed, edges softened |
| Greater Roadrunner (140) | a painted landscape stood behind the bird (far hills under a hard straight horizon, a plain, a cactus thicket): it is taken away and a soft patch of ground stays under the feet; the white belly, breast and throat, which had no outline but the landscape and had gone with the paper, come back from the bird's own outline in the scan's cream; a few stains of the scan's paper beside the tail and the head go too | background removed, edges softened |
| Green Pygmy-Goose (290) | the plain cut took the white breast and belly of the standing bird and the white breast and face of the lying bird for paper, so that the ground showed through both, and kept the bank, the tall grass behind the birds and a strip of water as a ragged patch of the painted scene: both birds are kept by their own mask, so that their white parts are solid in the paper's own tone, the grass, the water and the bank are taken away, a soft patch of sand stays under the standing bird's feet and fades to nothing on every side, and the same mask closes the hairline where the standing bird's breast lies against the lying bird, but for its top end; the lying bird has no ground under it; what stays: at the tip of the notch between the two birds a slit 1 pixel of the card wide and 3 long stays half clear (lowest opacity 66 of 255), and lower on that line one place of about 2 by 3 pixels of the card is at 169 of 255 at its lowest; the drawn line under the standing bird's lower bill, half a card pixel thick over about 15, lies half outside the mask; ends of grass blades of up to 4 by 3 card pixels stay on the rim of its back, seen on dark only; the patch's lower rim has faint bites where it is nearly clear; one claw tip of 1 card pixel is outside the mask and is shown by the patch; at the root of the lying bird's foot the edge runs in steps of about one pixel of the card, where the foot lies in its own shadow | background removed, edges softened |
| Grey Warbler (294) | the plain cut was a straight-sided block of the plate's painted scene round the bird, with the tip of a cuckoo's bill in a corner, and its window ended on the grub in the bird's bill and close under a foot: a wider window is cut, the scene is taken away, also under the belly between the legs and the twig and between the throat and the twig, and the bird is kept with its grub and the stretch of twig it stands on, whose two ends fade out; nothing of either cuckoo is in the picture; the right leg stays a little thinner over a short stretch than the print draws it (four pixels of the card wide where it would be six, unbroken), and the twig's faded left end shows its pale lit side as a pale tip; behind the right foot the twig ends in its own upright side as the print draws it, about 28 pixels of the card tall, with a soft edge | recut, background removed, edges softened |
| Hoatzin (635) | the cut kept a wedge of scan paper between the legs and specks of the printed lettering beside the stump, and it took part of the white tail tip for paper: from the belly down the bird's own mask and the stump's stand in the cut's place, which clears the paper and the specks, brings the tail tip back inside its drawn outline and lets the stump run out softly before its straight lower end; above the belly the cutter's cut stands, with the crest's fine strands | background removed |
| Horned Guan (637) | The plain cut kept the painted scene, the ground with its grass and rests of the pencilled hills, and took the white breast, the belly and the white band of the tail for paper. The scene is taken away and the bird stands by its own mask, with its white parts solid in the scan's own white; a soft patch of the plate's own ground is kept under the feet and the belly, an oval with no straight side. Two small rests stay, seen only when the picture is enlarged: at the edge of the tail's white band thirteen pinholes of one pixel and the band's top hairline, see-through over about 6 pixels of the card and under one pixel thick, and a faint rest of a grass tuft in the left rim of the oval of ground. | background removed, edges softened |
| Horsfield's Bronze-Cuckoo (296) | the cut had taken the pale throat, breast and belly with their feather drawing, the pale spots at the tail's edge and the pale surface of the perch for paper: the bird's own mask and the mask of its perch stand in the cut's place, so that both show whole, as the scan has them | background removed |
| House Finch (151) | the cutter fitted the whole tall vine, in which the bird is smaller than the rules allow, and took the white of the belly for paper, so that both legs hung free of the body: the cut is made again with a box that begins under the vine's upper cluster of leaves and ends in bare paper above the printed caption, and with the cutter's number for closed gaps made smaller; the bird's own mask stands over the belly and the tops of the legs, small regions clear scan paper that the cut kept between the branch, the leaves and the feet, and what the box cuts runs out softly; three small places at the legs stay as that edit left them: the feather tuft of the left leg is not whole at its upper edge, the right tuft has small nicks, and a claw's loop and the pointed ends of three gaps keep a rest of scan paper or a hard side | recut, background removed, edges softened |
| Ibisbill (402) | the plate was held back: the cut's page window ended through the wing tips and the tail, and the cut took the white belly, flanks and thighs for paper and kept loose pieces of the drawn bank. The picture is cut again from the whole scan and the bird's own mask stands, without the bank; the scan does not have the very end of the upper wing's tip, which runs into the book's fold, and the plate is shown without it | recut, background removed |
| Inca Dove (154) | the plain cut took the standing dove's pale lores, chin and throat and the white outer feathers under its tail for paper, so that the ground showed through the bird there: in three small rectangles laid over those parts the bird's own mask stands, so that they are solid again in the scan's own colours, and no pixel outside the rectangles differs from the cutter's cut; nothing of the print's background is taken away. The print's pale tinted ground stays round the trunk and its leaves as the cut left it and ends in the cut's own edge, under the trunk in a nearly level line about 50 pixels of the card long, with a loose blot beside the forked twig and a frayed block beside the sitting dove's tail, and the upper rose lost half of its pink to the cut | background removed |
| Inca Tern (638) | the plain cut of the whole mount sheet held a second, small clipping of the same bird, a ragged rim of the large print's tinted paper and a wedge of that paper between the legs: the picture is cut again with a box round the large print's bird and rock, and round the rock and the legs the masks of the bird and its rock stand, which takes the wedge away and keeps the rock's pale band that the boxed cut would lose with the paper | recut, background removed |
| Indian Peafowl (403) | the plain cut ended above the end of the drawing and cut the bough's foot flat, dropped the train's two lowest feather tips, kept the page's toned paper as picture under the cock's belly and round its legs, under the tip of the bough and in the closed gaps of the creeper, and took the hen's white face and the edge of her belly for paper: the plate is cut again in a window that reaches below the drawing, with a smaller number for such gaps, which opens the creeper's gaps, and a smaller least size for a piece, which keeps the train's tips; regions clear the paper round the legs and under the bough's tip up to the outlines of the birds and the bough and take away two loose pieces of the faint leaves, four small regions make the hen's white face, flank and belly solid by her own mask, and the bough's foot fades out at the picture's lower edge, and the wash under the fern runs out softly a little above it, over 40 pixels of the card and not 28, because the fern's rim lies 9 to 15 pixels of the card above the picture's lowest point and a fade of 28 left it more than half opaque where the cut ends it; the hair-fine barb ends of the train's fringe beside the cock's legs are trimmed (hairs under half a pixel of the card wide, at most 4 pixels from the kept edge), the scan's paper stays in two closed gaps between the faint leaves (about 5 by 5 and 5 by 7 pixels of the card), the wash under the fern ends at about a third of full opacity over 15 pixels, soft to the eye, the bough's right spike lacks its pale tip (10 pixels, with a loose half-clear piece of 6 beside it), and crumbs of one to three pixels stay: loose barb ends under the train's edge, a bridge of paper tone between the bough's left tip and the train, a faint streak under the hen's belly, the rest of a faint leaf, dashes of a tendril and of a stem, and faded specks of the wash right of the bough's foot | recut, background removed, edges softened |
| Italian Sparrow (515) | the cut kept the scan's paper where the bird closes it in, a wedge between the legs and a gap between the toes: both are taken away by the masks of the bird and its twig | background removed |
| Ivory Gull (484) | the plate was held back: a white gull on white paper, and the cut kept its legs and the rock and lost the bird. The bird's own mask stands in the cut's place, with a soft patch of the ground under its feet; the upper wing's tip is cut short, because the mask ends in that feather's bare white band, where the scan has no drawn line that says where the feather ends | background removed, edges softened |
| Keel-Billed Toucan (640) | The sheet has two kinds of bird and four figures of bones, and the plain cut kept the card's bird small beside the other bird and two of the bone figures, with the paper between its legs kept as picture. Cut again inside a box round the card's bird on its sawn log, which keeps that figure alone and clears the paper between the legs; no mask shapes the picture. Three small rests stay: a pale crescent between a claw and the log (about 6 by 2 pixels of the card), a tuft of the plate's own yellow wash past the breast's outline, and a rim of the paper's tone one pixel wide that shows on a dark ground only. | recut |
| Kelp Gull (299) | the plain cut took the gull's white head, neck, breast, belly and tail for paper, so that the ground showed through them, and kept shreds of the pasted slip's cut edge round the bird: the bird is kept by its own mask, so that the white parts are solid in the slip's own cream with their drawn outline, the slip's paper round the bird and the printed line beside the legs are taken away, and the mound under the feet stays as a soft patch of ground that fades to nothing on every side; under the tail and the belly the mask ends at the slip's cut edge, just outside the faint drawn outline; under the tail the lower edge is the slip's cut, ragged over about 46 pixels of the card with two steps of 3 pixels, of blank slip paper only; a dark drawn stroke of 2 by 5 pixels of the card beside the top of the leg is outside the mask; and the lowest claw's point ends at the slip's cut, where the scan itself lacks at most 1 pixel of it; the dark outline at the top of the leg, about 1 by 12 pixels of the card, and the outline of the lowest toe, about 1 by 5, are outside the mask as well, the top claw of the upper foot and the point of the lower wingtip end a pixel of the card short, and the lowest toe reaches about 4 pixels of the card below the faded rim of the mound | background removed, edges softened |
| Kākāpō (302) | the cut kept the print's whole painted scene behind the bird (foliage, tree trunks, rocks with a hollow in which a second, smaller bird of the same kind sits, and the ground behind the log): the scene is taken away, the smaller bird in its hollow with it, and the large bird in front stays with the rotting log it stands on and the plant that hangs over the log; the faintest tips of the bristles under the chin, finer than the bird's outline follows, are left out; at the bottom, where the print's own vignette ends the underside of the log in a level line, the log and the ends of the leaves that hang under it fade out softly, and the bird's tail beside them stays whole | background removed, edges softened |
| Large-Billed Crow (405) | the cut kept the sheet's second figure, a larger study of the same crow's head that ends in a cut neck, with the stains on it, and a wedge of the scan's paper between the legs: both are taken away in two parts by the bird's own mask, and the rest of the cut, the bird's outline, the feet and the sketched branch, stands as it was | background removed |
| Limpkin (643) | The plain cut kept the painted scene behind the bird (sky, water, hills, the green bank) as a block with straight sides. The scene is taken away and the bird stands by its own mask; a soft oval patch of the bank is kept under the standing foot. The gap the plate draws inside the folded leg is open. What stays, seen only enlarged: the open gap between the two mandibles, as the plate draws it, and a pale speck of about 1 pixel of the card under the lower claw of the lifted foot. | background removed, edges softened |
| Little Egret (406) | the plain cut lost the white bird with the toned paper and kept only its legs and feet on a strip of ground with grasses: the cut is made again with a lower threshold so that the pale sand under the feet stays whole, the bird stands by its own outline from the bill's tip to the claws (a mask from the style tool's own mask step, a model that only says where the bird is and draws nothing), the painted sky with a very small bird flying far off, the grasses behind the legs, the printed title, the signature on the ground and the pencil number are taken away, a soft oval of the sand stays under the feet, and the two outer front claws of the left foot, which lie on the oval's faint rim, keep their full width and their tips in a small region of their own; the hair-fine outer ends of the loose back plumes, which the print draws out into the sky's wash, are not in the picture, and the bird ends softly at the dense edge of its plumes (at the tail's end up to about 28 pixels of the card, mostly 6 to 16, and above the back up to about 8); the last 2 to 3 pixels of the breast plume's tip and a row of the forehead's outline (1 pixel tall, about 12 long) are not in the picture either, in the loop of the right foot's hind claw a patch of about 5 by 3 pixels is part-clear (the claw's white underside lies outside the bird's outline there and shows through the sand at about a third of its strength), the back's outline has a step of about 2.5 pixels and a dent of about 2 pixels behind it, the grey shadow of the grasses' feet stays on the sand inside the oval (about 87 by 27 pixels, fading with the oval), the oval's lower rim is a little ragged on dark alone (about 50 pixels long; at its lower left end, over about 13 pixels, it runs out within four rows, with faint grey tufts under it; under the oval's middle, over about 25 pixels, it falls a little more steeply than beside it and is still soft), the bill's upper outline has a step of under one pixel, and the two outer toes of the left foot step by under one pixel where the small region that keeps their claws whole ends across them | recut, background removed, edges softened |
| Little Grebe (407) | the plain cut kept the tall reeds behind the two birds, with bare paper of the page shut in between their blades, and ended the bank in a straight line below: the reeds are taken away, so that both birds stay whole on their bank with its pool and with the grass tuft that crosses the sitting bird's tail end, the space under the sitting bird's bill and the space between the two birds are cleared with the reeds, the feet of the reeds fade out in a soft patch above the bank, in which a small triangle of that paper stays, the bank's lower edge fades out, to nothing along its middle and to a faint rest at its left end, and the tips of the tuft's outer blades, which the cut ends in a straight line at the left, fade over 16 pixels of the card and not 28, because 28 fades the tuft up to its middle while the cut lies only through the tips of its outer blades; a triangle of paper between the sitting bird's breast, the reeds' foot and the water stays about four fifths opaque (12 by 7 pixels of the card), a bit of paper stays in the reeds' foot (6 by 7 pixels), slivers of paper stay between the tuft's blades (2 pixels wide, up to 25 long), the pale wedge at the sitting bird's tail end is as the cut has it (10 by 5 pixels), one pale pixel stands at the sitting bird's bill tip, the bank's own lobed outline at its lower left end stays faintly visible where it ends (over about 14 pixels of the card), and the outermost tips of the tuft's blades, 4 pixels of the card, are not in the picture | background removed, edges softened |
| Little Tinamou (646) | the cut had kept the ruled frame round the print, strokes of the lettering beside it, the two small birds of a slip pasted over the frame's top and the painted ground from side to side with its rock, and it had taken the white throat for paper: the bird's own mask stands, which brings the throat back; a soft patch of the ground stays under the feet and everything else is taken away | background removed, edges softened |
| Many-Colored Fruit-Dove (312) | the lower branch ended at the bottom in the print's own straight cut, which the plain cut showed as a hard flat end: that end is faded into nothing over the bottom 28 pixels; everywhere else the cut stands | edges softened |
| Marsh Seedeater (649) | the cut kept scan paper as picture (the page's darkened left edge as a block with a straight cut beside the lower bird's head, wedges of bare paper in the gaps that the two birds and their plant close, and three small detached specks of the page's stain) and took the upper bird's white throat and breast for paper, with the fine hatched lines drawn on them, so that the bird had a hole there: the plate is cut again with a smaller number for the gaps that the cutter closes, which opens each of those wedges and the oval hole in the large leaf along its own drawn outline; regions that keep the birds and the plant they sit on take away the left edge's block and the three specks; and in regions laid round the white throat and breast, and in one over the white patch of the upper bird's wing, which the smaller number takes for paper with the fine lines drawn on it, the bird's own mask stands, so that they show again in the scan's own colours; everywhere else the cutter's cut stands. Beside the left edge's block the lower bird's head is cut to its own mask, which ends the bill's tip less than half a pixel of the card's picture short of its drawn tip, and scan paper stays in a few small closed gaps that no region takes without taking drawn strokes with it (the feet's grips, a tendril's coil, a gap in the left flower); a measure of every pixel inside the bird's mask, of 12 December 2026, found eight small places at the left rim of the upper bird's chin, throat and breast that were still not fully solid, and ten small regions more let the bird's own mask stand there too; two regions of the first mend that took the drawn upper line of a green stalk with a sliver of paper beside it are taken out, so that the cutter's own cut stands there and the line shows | recut, background removed |
| Masked Lapwing (313) | the sheet is a mount with a large print and a small clipping pasted over its corner, and the cut kept the print's yellow frame line, the clipping's two birds, a line of handwriting and the whole strip of ground with its straight ends, and took parts of the pale breast, belly and thighs and the white tail tip for paper: the large print's bird is kept by its own mask, with a soft patch of the ground under its feet; a small grey stub of the far leg's painted shadow stays on the ankle, above the patch (about 5 by 4 pixels of the card) | background removed, edges softened |
| Muscovy Duck (651) | the sheet is a mount with a large print in a yellow frame line and a small engraving pasted over the frame's upper corner, and the cut kept the frame, part of that engraving, a stain of the page and bare paper between the legs, and took the white wing patch's drawing and most of the pale bill for paper: the frame is taken off, the duck is kept by its own mask with the bank it stands on, which brings the wing patch and the bill back, and the bank fades where the frame cut it straight, at the bottom, the right and the left | frame removed, background removed, edges softened |
| Nicobar Pigeon (465) | the plain cut kept the print's ruled yellow frame with pieces of the lettering round it, and it lost the white of the tail and the pale cere at the bill's base with the paper, so that the tail showed as loose grey strokes and an empty notch parted the upper mandible from the forehead: a box just inside the frame leaves the frame and the lettering out, the white tail and the base of the bill with its cere stand by the bird's own mask, two specks and a pale patch of the page that the cut kept beside the upper foot are taken out with the paper round them, and the branch, which the frame cut straight, fades out at the bottom; no painted background was there to take away | frame removed, background removed, edges softened |
| Olive-Backed Sunbird (410) | the cut kept the grey wash behind the birds as a cloud with a ragged rim and a wasp beside the bamboo, and it took the male's white outer tail feathers for paper: the wash and the wasp are taken away, the two birds and the bamboo they sit on kept by their own masks, and the bird's own mask stands over the male's tail and over his tongue; pale leaves drawn in the wash's grey went with the wash | background removed |
| Paradise Tanager (658) | the sheet is a mount with two prints, and the cut showed both, the large print of the card's bird and a clipping of a second figure pasted over its upper left, its stump cut straight, and it kept the scan's paper between the legs and stains under the belly: the cut is made again with a box that holds the large print's bird on its sawn branch alone, and the paper and the stains are taken away in a small part round the legs by the bird's and the branch's own masks | recut, background removed |
| Peaceful Dove (321) | the cut ended in a flat line through the crown of the bird behind, kept the end of the printed figure numbers where it touches the barred tail, and had taken the white throats of both birds, the pale breast of the bird behind and the white belly of the bird in front for paper: the print is cut again with its top set higher, and the two birds' own masks and the perch's stand in the cut's place, so that the pale parts are whole and the paper between the two tails, where the numbers stood, is clear | recut, background removed |
| Peregrine Falcon (186) | the cut kept the painted sky, the tree behind the branch and the distant shore as a block of scene behind the two falcons, and its window cut the tip of the front bird's outer wing feather: the plate is cut again with the whole scan as the page, so that both outer wing tips are whole, and the scene is taken away in four regions that leave the points of two wing feathers to the cutter's own cut, which leaves the two birds on the bare branch they stand on and clears the sky, the paper, the foliage and the dark bough in the gaps between the legs, between the two birds and between the birds and the branch; the hairline point of the front bird's lowest claw goes with the scene (under 2 px on the card), and a dot of paper stays inside the hook of the back bird's hind claw | recut, background removed |
| Pheasant Coucal (323) | the cut kept a wedge of the scan's paper closed in by the tail, the left leg and the branch, which showed as a cream triangle on the card's paper: the wedge is taken away in a small part round it by the bird's and the branch's own masks, and the rest of the cut stands as it was | background removed |
| Pied-Billed Grebe (187) | the plain cut kept the print's ruled frame with bits of the lettering above it and the painted bank and water that run to the frame on three sides, and took the bird's pale parts for paper: the throat with its grey shading, the pale fringe along the front of the neck, the breast and the belly, and the pale feathering over the top of the nearer leg, which left that leg apart from the body: the bird stays with a soft patch of the bank under its feet, and the bird's own mask stands round the head, so that the throat is whole, and over the top of the nearer leg, so that the leg joins the belly; the faint pale fringe along the front of the lower neck, the breast and the belly stays see-through as the plain cut left it, so that the bird's front outline there is that of its orange feathers, where the nearer leg joins the belly the edit left a flat line about six pixels of the scan long, and the belly's edge has a dent of about three by two pixels of the card | background removed, edges softened |
| Pileated Woodpecker (188) | the trunk the four birds cling to ended at the bottom of the plate in a straight cut: it fades there, along the trunk only. Its mask does no more than keep the fade off the birds, and away from the fade it is rough: at the lower middle bird it takes in a piece of the branch and stops short of two claws. That changes no pixel of this picture; an edit that takes a background away with this mask needs a better one first | edges softened |
| Plains-Wanderer (325) | the cut that left the painted scene out bit a rectangle out of the ground where a line of handwriting was left out, kept scraps of the far scene round the forward bird's head and between the standing bird's legs, and lost the standing bird's white collar with most of its spots: the edit starts from the whole painted scene, keeps both birds by their own mask, which brings the collar, the pale cheek, the throat and the belly back, and leaves a soft patch of ground under each bird's feet | background removed, edges softened |
| Plumbeous Redstart (414) | the plain cut took the upper bird's white rump and the white base of its tail for paper, so that the tail's dark end stood apart from the body, took pale scales at the edge of its throat, kept a pale wash and grass stems behind the upper bird and ended the mossy mound in a ragged rim with specks round it: the two birds' own mask and the mask of the mound they stand on are kept, so that the rump, the tail's base and the throat show whole, the wash, the stems and the specks are taken away, and the mound fades to nothing at its sides and its underside with its distance from the birds, before its own rim, while its top ends at its own drawn outline; the hair-fine bristles at the upper bird's bill are not in the picture (under one pixel of the card thick, up to 10 long), a pinhole of 2 by 2 pixels stands at the tip of the upper bird's hind claw, a slit and a nick of 3 by 3 pixels each in the fading sand beside the lower bird's wing tip, a notch of 2 by 3 pixels between the sand's top and the upper bird's left leg, the mound's top rim runs level for 11 pixels at its left end, where it fades, and a pale rim of the wash, one pixel tall, lies on the sand's top between the legs | background removed |
| Princess Stephanie's Astrapia (326) | the cut stopped at the page's edge the cutter found and cut the left wing's tip off in a straight line, and it kept the painted scene of mountains, rocks and lake: the plate is cut again with the whole scan as the page, which has the wing's tip whole, and the scene is taken away so that the flying bird stands alone, with the gaps inside its clenched foot clear; the hair-thin tip of the claw under the hind toe shows only faintly, and a few hair-thin strands beside the tail are not kept | recut, background removed |
| Purple Heron (415) | the cut that left the painted scene out kept the far hills and the rocks behind the legs as a ragged block with a straight top edge and a wedge of the scan's paper under the belly, and it lost the white front of the neck and the pale breast plumes with their drawing: the hills, the rocks and the wedge are taken away, the bird's own mask stands on the head, the neck and the breast, which brings the white back, and a soft patch of the shore stays under the standing foot | background removed, edges softened |
| Qupanuaq (491) | the cut took the white breast, belly and under-tail feathers of both birds for paper, so that both ended below in a ragged bite: inside small regions over those undersides the birds' own mask stands, joined by the branch's own mask where a belly lies on the branch, and one small region takes the scan's paper out of the loop of the lower bird's left claw; a small wedge of the scan's paper stays in the hind-claw loop of the lower bird's right foot (about 3 by 3 pixels of the card), and the thin white edge of one wing feather of the upper bird is half clear | background removed |
| Red Wattlebird (329) | the plain cut kept scan paper in two closed gaps, between the crossing stems of the branch and between the belly, the leg and the branch, and the ground showed through the front of the breast and the lower edge of the belly: the plate is cut again with a smaller number for the holes the cutter fills, and the bird's own mask stands in two regions, over the front of the breast and over the belly above the legs; a notch in the pale feathers under the base of the tail, beside the stem, stays as the cutter cut it, a bay about 16 pixels of the card wide and 8 deep that is open to the paper below (98 pixels of the card under half opacity), with a crumb of a dark feather mark in it, and so do the narrow gap between the neck and the nearer wattle, about 2 by 5 pixels of the card, clear and open to the paper, a stub of the upper branch on the bird's back and two twig dashes by the upper foot; and a fringe of about 8 by 2 pixels of the card under the belly is half clear | recut, background removed |
| Red-Billed Scythebill (661) | The plain cut ended short of the tail's tip and cut the tail off in a straight line, and took the white throat for paper. Cut again from the whole scan, which brings the tail's tip back; in a small region round the throat the bird's own mask is kept, which makes the throat solid. The scan's paper stays inside the four loops of the claws under the branch, 3 to 12 pixels of the card each; they read as pale claws. | recut, background removed |
| Red-Necked Avocet (332) | the cut kept the pasted clipping's paper as a ragged rim round the two birds, with the painted water, the whole mound and two printed numbers, and it took parts of the stooping bird's white breast and shoulder for paper: the two birds are kept by their own mask, with a soft patch of the ground under their feet | background removed, edges softened |
| Red-Shouldered Hawk (205) | the trunk ended in a straight vertical cut at the lower left of the picture, where the print's own image ends: it fades | edges softened |
| Australian Shelduck (271) | the water under the bank ended in a hard, nearly straight line along the whole bottom of the picture, where the scan's wash goes softly into the paper: it fades | edges softened |
| Black Swan (274) | a painted scene stood behind the swan (a far bank, water, reeds, scraps of sky, and the scale fraction 1/6 lettered into the ground): it is taken away, and the bird keeps a soft patch of the bank under its feet | background removed, edges softened |
| Red-Vented Bulbul (419) | the cut kept the scan's paper as picture between the two legs and inside the curl of a hind claw, the engraved figure number "1" beside the feet and a speck of the print's edge, and the stump ended in the print's straight lower edge: three small parts are taken down to the bird's and the perch's own masks, the stump's cut fades out, and everywhere else the cut stands | background removed, edges softened |
| Red-Wattled Lapwing (420) | the plain cut kept the print's ruled frame, two pasted slips with small birds from other prints and specks of the handwriting, showed the white of the neck's band, the breast, the belly, the wing and the tail's base see-through, and kept the mound as a block that the frame ends in straight lines: the edit lets the bird's own mask stand, which makes the white solid and takes the frame, the slips, the handwriting and the mound's block away, and it keeps a soft oval patch of the mound under the feet, whose rim is soft on every side and which ends faintly at the mound's own outline at its top and upper right; the tail's end, which lies along the frame's inner line in the print, ends straight for about 12 pixels of the card, a sliver of the scan's paper stays between the mandibles at the gape (about 12 pixels of the card long and 1 to 2 across), and a notch of under 3 pixels stands where the upper outline of the white tail base meets the back | background removed, edges softened |
| Rhinoceros Auklet (421) | the plain cut kept the strip of painted water under the stone, which ended in straight cuts, and a patch of the scan's paper between the two legs, and it took for paper the white of the face round the eye, the white plumes that hang from it and the cream belly: the edit lets the bird's own mask stand over the face and its plumes and, with the mask of the stone it stands on, from the breast down, which brings the white and the cream back solid in the scan's own tone and clears the water and the paper between the legs, and it lets the flat base of the stone run out softly; the white plumes' free end is shown about 2 pixels of the card shorter than the print has it, without its last hair; the faint last dabs of the white tuft under the belly's end (about 3 pixels) are not shown; the bare paper under the belly's end, between the tuft, the stone's corner and the tail's base, ends upright at its left for about 11 pixels of the card, which shows on a dark ground only; and the gap of the slightly open bill is half clear in its inner part (about 11 by 6 pixels of the card), as the cutter's own cut leaves it | background removed, edges softened |
| Ring-Billed Gull (208) | the plain cut kept the painted scene as a hard square, a grey sky behind the two gulls and a bank with two shells under their feet, and took the adult's pale breast for paper, so that the ground showed through the bird: the sky is taken away round both birds and between them, and the shell at the scene's right edge goes with it, because it reaches to the scene's straight edge; the bank stays under the four feet inside an oval that is solid in its middle and fades to nothing all round, with the shell that lies on it between the birds, and the adult's breast is solid again from the bird's own mask in the scan's own colours; the young bird's right toes stand at the oval's right rim, where the ground has nearly faded, and a faint strip of sky stays inside the oval's upper rim | background removed, edges softened |
| Roseate Spoonbill (210) | the plain cut kept the whole painted scene as a hard square, sky, far shore, water, grass and bank, and took the white base of the neck for paper, so that the ground showed through the bird: the scene is taken away, the grass behind the bird too, also in the gaps under the neck, under the belly, between the legs and between the right leg and the tail; the bird stays by its own mask, which makes the neck solid in the scan's own colours, and the bank stays under both feet inside an oval that is solid in its middle and fades to nothing all round; of the thin hanging ends of the breast plumes, which the print draws over the grass, the longer ones stay and show pale and soft, while one dim strand and the three shortest ends are not shown; three small ticks of dark grass sit on the outline at the shoulder and the neck, and the right hind toe lies where the ground has nearly faded | background removed, edges softened |
| Ruddy Duck (213) | the plain cut took the white cheeks of the standing male and of the black-capped swimming bird, the standing male's barred breast and belly and the brown standing bird's chin, breast, belly and flank for paper, so that the ground showed through the birds there: in fifteen small rectangles laid over those parts the birds' own mask stands, so that they are solid again in the scan's own colours, and no pixel outside the rectangles differs from the cutter's cut; nothing of the print's background is taken away, and the two swimming birds stay on their water. The strip of painted water and the two banks stay as the cut left them and end in the cut's own edge, a nearly straight line at the bottom about 285 pixels of the card long and a hard edge at the right; the small initials of the print stay under the water; a strip of paper about 5 by 2 pixels of the card stays at the top of the gap between the standing male's legs, where the mask closes the gap; the standing male's pale rear leg and the fine tips of the brown standing bird's tail are as the cut has them | background removed |
| Ruddy Ground Dove (668) | the cut kept the scan's bare paper in the gap that the two legs, the belly and the stone close and a fleck of the page at the stone's right tip, and it had taken pale parts of the stone for paper (its upper left, a patch under the left foot's inner toe and a patch under its top line beside a claw of the right foot): the gap and the fleck are cleared inside small boxes, the bird and its stone kept there by their masks, and the stone's own mask stands inside five boxes over those pale parts, which brings them back; everywhere else the cut stands | background removed |
| Ruddy Turnstone (562) | the cut kept the print's painted scene (water, far hills, the bank and ragged pieces of the sky's wash) as one block with straight ends behind both birds, and the title under it, and it took the cream ground of the white feathers on the flying bird's face and neck and on the standing bird's face for paper, so that the speckles drawn in them stood on see-through patches: the two birds, one flying and one standing, are kept by their own masks with a soft patch of the bank under the standing bird's feet, the rest of the scene and the title are taken away, and in two small regions round those white parts the bird's own mask stands, so that they show solid in the scan's own colours | background removed, edges softened |
| Rufous Owl (337) | the branch the owl sits on and the leafy twig beside it ended in one straight vertical cut at the right, where the scanned page ends at the book's gutter: that side fades | edges softened |
| Common Snipe (504) | a painted scene stood behind the bird (far trees, a far bank, water and a wash of sky): it is taken away, and the bird keeps a soft patch of the grass under its feet | background removed, edges softened |
| Brown Creeper (580) | the trunk ended in a straight cut at the bottom of the picture: it fades | edges softened |
| Cactus Wren (582) | the right-hand leaf of the hanging sprig and the tip of the twig it hangs from ended in a straight cut at the right edge of the picture: both fade there, over 14 pixels of the card and not 28, because the sprig's stem hangs 9 to 15 pixels of the card inside the edge and a wider fade would thin it | edges softened |
| Pyrrhuloxia (592) | the cut stood a little inside its box and so cut the upper bird's crest tips, the lower bird's tail end and the branch's left tip in straight lines and left out a twig at the top: it is cut again from the whole box, and the top fades where the plate's own tint block ends the branch in a straight line | recut, edges softened |
| Andean Condor (604) | the cut took the pale ruff and the pale wing feathers for paper, drawing and all, and left scan paper between the legs: the bird's own mask stands, so those parts show as the scan has them, and the rock fades where the plate's bottom line cut it | background removed, edges softened |
| Asian Koel (359) | a frame was drawn round the picture: the scan is cut from a box just inside it, and the branch and leaves fade where they ran into it | frame removed, edges softened |
| Brown Shrike (369) | the trunk the bird perches on runs on to the scan's lower edge, and the cut ended it in a straight line: that end fades to nothing | edges softened |
| Common Grackle (83) | the mound the bird stands on ended at the bottom in the plate's own straight, level base line: it fades | edges softened |
| Common Moorhen (88) | the engraver's signature stood on the bank in the lower right corner, and the bank, the water and a small rock ended in straight cuts: the picture is cut again from a box that ends left of the signature, and the three cut sides fade | recut, edges softened |
| Corsican Nuthatch (96) | the pale wash left of the trunk ran out of the scan and ended there in a straight cut: that stretch fades, over 20 pixels of the card and not 28, because at 28 the fade reaches the trunk's own outline; the artist's monogram at the trunk's foot and a small female sign on the trunk stay, because no box leaves them out without cutting a tail or the trunk | edges softened |
| Mallard (166) | the plate was kept as a block of painted beach with the sea, a boat, far birds and grass behind the drake, and the scale's fraction beside its foot; the white tail had gone with the paper: the scene is taken away, the drake stays whole on a soft patch of sand under its feet | background removed, edges softened |
| Mississippi Kite (167) | the trunk the two birds perch on ended in the plate's own straight line at the bottom: that end fades to nothing, and the birds are as they were | edges softened |
| Northern Harrier (179) | specks of the artist's and the engraver's lines stood under the picture, and the ground under the lowest bird and the branch's end were cut straight by the plate's own edges: the picture is cut again from a box that leaves the lettering out, and the three cut sides fade | recut, edges softened |
| Red-Breasted Nuthatch (200) | the trunk the two birds cling to ended in a straight cut at the bottom of the picture: it fades | edges softened |
| Red-Tailed Hawk (206) | the plate's own border cut the perches off straight, the leaning trunk at the left and at its foot and the upper branch's thick end at the right: the three cut ends fade to nothing, and the two birds are as they were | edges softened |
| Rufous-Banded Honeyeater (338) | the plain cut kept scan paper in the closed gaps between the leaves, the twigs and the nest, ended the perch branch in a straight line at the right, showed a spray of leaves that neither bird touches, and lost the perched bird's white throat, lower belly and under-tail coverts to the paper: the plate is cut again with a smaller number for the holes the cutter fills, the upper spray is taken away, the bird's own mask stands for the three white parts, the paper in the closed gaps is cleared and the branch's cut end fades to nothing; a hairline of 1 by 3 pixels of the card between the under-tail coverts and the leaf that crosses the tail stays half see-through, and beside the cleared gaps thin rims of the leaves' soft edges, under a pixel of the card deep, went with the paper; two single pixels of scan paper stay at the edge of the perch | recut, background removed, edges softened |
| Rufous-Collared Sparrow (671) | the cut kept the print's yellow frame line, specks of the caption above it and a patch of scan paper between the twigs and the frame, and it took the bird's white face, throat, breast and belly for paper, so that the breast's drawn contour hung loose and the legs stood apart from the body: the bird's own mask and the branch's stand in the cut's place, which brings the white parts back, joins each leg to the belly and leaves the frame, the caption and the printed figure number out; the paper inside the loops of three claws is clear, one of them by a mask of its own for the piece of branch in that foot's grip, and round those claws the masks are not drawn in, so that each thin claw keeps its hooked tip; the branch's end at the print's cut edge fades with its distance from the bird, and the twigs' ends at the frame fade from the left, over 60 pixels of the card and not 28, because at 28 the thin straight twig's own upper outline is measured as a hard run above the limit; a fourth claw, the upper front claw of the left foot, keeps a speck of paper in its hook (about 2 by 4 pixels of the card), and its tip is thinned | background removed, edges softened |
| Sarus Crane (427) | the plain cut lost the white cap of the crown, the edge of the pale upper neck and parts of the pale plumes at the rear with the paper, and kept the painted ground with its stone, its tuft of grass and a far strip, part of a monogram and a mark of the fraction in a ragged tear: the edit lets the bird's own mask stand at the head and upper neck and from the plumes down, which makes those parts solid and takes the scene and the page's marks away, also between the legs and under the belly, and it keeps a soft patch of the ground under the feet; the bill's dark lower contour line is not in the picture (about 19 pixels of the card long and half a pixel thick; the bill keeps its shape and its tip), the short bristles at the nape and under the chin end at the mask's outline (up to 3 pixels of the card), the hair tip of the drooping plume and the last half pixel of the left hind claw are not held, a tooth of about 3 by 2 pixels stands in the underside's outline, a pale rim about one pixel wide runs along the back and the breast (seen on dark only), and a red pebble of the drawn ground shows half faded in the upper rim of the patch (about 15 by 6 pixels) | background removed, edges softened |
| Savannah Sparrow (216) | the cut kept two fragments of the handwriting beside the stump, ended the stump in a straight line at the sheet's lower edge and took a pale patch of the breast for paper, with its feather strokes and part of the left foot's toes: the two fragments of handwriting are taken away, the bird's and the branch's masks stand in the cut's place over that patch of the breast, and the stump's cut end is softened; the cut's own ragged edge at the pale flank above the right leg stays as the cutter cut it | background removed, edges softened |
| Scaled Quail (219) | the sheet is a mount with two clippings, and the cut showed both, the lower one with its painted scene, a corner of its frame and its numbers: the recut takes the upper clipping alone, two birds on their turf, and a small region between the two heads takes away a wedge of the clipping's paper under the right bird's bill; everywhere else the cutter's cut stands (the pale wash of the turf that the cut took for paper is left as it is) | recut, background removed |
| Scissor-Tailed Flycatcher (220) | the plain cut took the white throat, breast and belly for paper together with their drawn outline, and kept scan paper between the legs, a moth drawn below the bird and a speck of the printed initials under the tail: in a region over the bird's head, front and feet and the moth below, the bird's own mask stands with the piece of branch under its feet, which brings the white parts back in the scan's cream, clears the gaps between the legs and between the right leg and the tail and takes the moth away; a second small region takes the speck away, and everywhere else the plain cut stands; the fine bristles at the bill's base are outside the mask and are as the cut left them, and the tip of one claw of the left foot ends a little above the branch | background removed |
| Screaming Piha (676) | The plain cut kept the whole engraved scene behind the bird (a tree, palms, bushes, a river and hills) and a strip of the print's paper edge. The scene is taken away; the bird and the branch it stands on are kept by their own masks, and the trunk below the bend of the branch runs out softly. What stays, seen only enlarged: a little half-clear paper between the bristles at the bill's base, a pale rest of 2 to 3 pixels between the two wing tips, the light upper side of the branch, which the cut took with the paper, and a nick of about 3 by 3 pixels in the edge of the undertail coverts. | background removed |
| Shining Sunbeam (2012) | the scan ends at the book's gutter, and the wash and the leaves beside the right-hand stem ended there in a straight cut: that stretch fades | edges softened |
| Shiny Cowbird (677) | The cutter's crop to the page inside the box cut off the end of the tail and a strip of the branch's lower end, and the cut kept a leafy twig that stands behind the bird and is no part of what it stands on. Cut again with the box itself as the page; regions round the twig take out its leaves, its bud and its stem, and the bird's mask and the branch's mask part the stem from them where it met them; three small regions take out specks of a stain of the page above the tail, at the tail's tip and under the branch's left end, all but a rest of one stain's rim there; the branch fades at the bottom, where the print's frame cuts it. Where the stem crossed the branch, the branch's drawn outline is a little thinner than beside it. A cream rest of one stain's rim stays under the branch's left end, about 4 by 2 pixels of the card. | recut, background removed, edges softened |
| Smew (431) | the cut took the white parts of both birds for paper, and with them the standing bird's head, neck, breast and belly, and it kept the painted bank, water and rock round the birds: the two birds' own mask stands, the painted scene is taken away, and a soft patch of the bank stays under the resting bird, fading to nothing on every side; the underside of the standing bird's crest ends in a level line of about 14 pixels of the card where the print's faint strands go on below it, and the finest ends of the crest's strands are not shown (up to 4 pixels of the card) | background removed, edges softened |
| Snow Bunting (222) | the plain cut took the white of the face, the throat, the breast, the belly and the feathers under the tail for paper and lost both legs and feet with it: the bird's own mask stands in the cut's place, so that the white underside, the legs, the feet and the claws show in the scan's own colours and the sheet's paper is gone, and with it the twig under the feet, which the sheet has in pencil outline only; two flecks of the sheet's paper of about 3 by 4 pixels of the card stay at the joints of two claws, and the faint outermost line of the tail's lower edge is not in the picture | background removed |
| Snowy Albatross (679) | the plain cut kept the whole painted scene of sea, rock and sky as a block, with the plate's second large figure, an albatross drawn swimming in the sea, and three small birds in the sky: the standing bird is kept by its own mask, from the hooked tip of its bill to the claws of both feet, on a soft patch of the rock under its feet that fades to nothing on every side, and the rest is taken away; the swimming figure, which stands apart from the standing one, is left out whole with the sea it swims in, as are the birds in the sky; the rock in the gap between the two legs fades out upwards with the patch | background removed, edges softened |
| Southern Cassowary (342) | the cut kept what is left of a small printed line close under the patch of ground, as a row of grey specks: the scan is cut again from the same page, ended just under the ground's lower rim, at the top of that line, and the bird and its ground stay as the cutter cuts them; at the lowest point of the ground the cut ends on the last soft row of the drawn rim over about 17 pixels of the card, and in the larger picture the notch between two feather tips at the lower fringe of the plumage begins with a half see-through slit of about 2 by 4 pixels of the card, which is solid on the card | recut |
| Southern Lapwing (680) | the cut ended in straight lines through the crown and through the ground above the feet, showed two birds of a slip that is pasted over the frame's corner, and had taken the white cheek, belly, flank and undertail for paper: the print is cut again from inside its frame, the bird's own mask stands, and the slip, the frame's line and the painted ground are taken away but for a soft patch of ground under the feet; the crest's fine strands stay as the cutter cuts them, with a thin rim of the scan's paper close round them | recut, background removed, edges softened |
| Southern Screamer (682) | the cutter's window lay so close round this tightly cropped scan that the top of the head stood at its very edge, and the lower rim of the small ground came out as a hard straight line and its left end as a hard upright step: the plate is cut again with the whole scan as the page, and the ground's lower edge and its left end fade to nothing, while the feet stay whole with every claw (the white front of the throat, which the cut takes for paper, is left as it is) | recut, edges softened |
| Spoon-Billed Sandpiper (432) | the cut kept the clipping's two printed numbers and a ragged rim of its paper round the right bird's head, and it took that bird's pale face, throat and fore-breast and the pale thighs of two legs for paper: the two birds are kept by their own mask, with a soft patch of the ground under their feet (a strip of the clipping's paper a few px deep stays under the left bird's tail); where the two birds meet, the gap between them ends flat, with a short see-through slit | background removed, edges softened |
| Spotted Dove (433) | the plain cut took the pale face and throat, the white belly and the white feathers under the tail's root for paper, so that they showed see-through, and kept a wedge of the sheet's paper between the toes: the plate is cut again with a smaller number for such gaps, which opens the wedge, and three small regions make the face, the belly and the feathers under the tail solid by the bird's own mask; a notch stays in the pale lower edge of the white under the tail (about 4 by 2 pixels of the card), a dent in the bill's lower edge at its base (2 by 1), and a step of one pixel in the belly's lower outline, where a region's side crosses it | recut, background removed |
| Spotted Nothura (684) | the cutter took the bird's white throat and the pale front of its breast for paper, and its window ended through the lowest blades of the grass the bird walks on, so that the ground ended in a straight line: the bird's own mask stands inside a box round the throat and the breast's front, so that they show as the scan has them, and the bottom fades to nothing over 20 pixels of the card, fewer than the rules' 28, because the grass under the feet lies wholly inside 28 pixels of the cut; the bird's own mask keeps the feet and the claws solid | background removed, edges softened |
| Squacco Heron (230) | the plain cut took the white feathers of the flank under the wing for paper, and the small bank the bird stands on ended in a straight line at the bottom: the flank stands by the bird's own mask inside four rectangles that lie wholly inside the bird, so that no outline changes, and the bank's lower edge fades out; pale streaks of the bank's sand that the cut took for paper stay as the cut has them; no painted background was there to take away, and everywhere else the picture is the cutter's own cut | background removed, edges softened |
| Squirrel Cuckoo (686) | The plain cut kept the painted sky, the landscape, the tree's trunk and the painted word above the bird as picture, and took the bird's white underside for paper. The bird is kept by its own mask, which makes its throat, breast and belly and the white tips of its tail solid, and the one branch it sits on with its twigs, the hair-thin ones at their mask's full width; everything else is taken away, and the branch fades to nothing where it leaves the trunk. Three small rests stay: a shoulder of a few pixels of the scan in the tail's lower left outline, where the scan gives no clear line, a pale lobe where two twigs cross (about 4 by 6 pixels of the card), and two white tips at the tail's right edge that look a little ragged in the larger picture. | background removed, edges softened |
| Stork-Billed Kingfisher (436) | the cut kept a piece of a printed figure number as a speck beside the branch and the end of that number's dash on the front bird's lower toe, and it had taken the white throat of the bird behind for paper: the speck and the dash's end are cleared inside two small boxes of bare paper, and the bird's own mask stands inside a box round the throat, so that the throat shows as the scan has it | background removed |
| Strange-Tailed Tyrant (687) | the cut ended above the tip of the lower tail streamer and kept a wedge of the scan's paper between the two legs: the scan is cut again with the whole scan as the page, so that the streamer ends in its point, and the paper between the legs is cleared, the bird and the cut branch it stands on kept by their masks, with two small boxes for the paper at the wedge's upper end beside the thigh's pale fringe | recut, background removed |
| Sulu Hornbill (470) | the cut took the bird's white tail for paper, with the drawing of its feathers, so that the bird ended at its wing tip: in a region round the tail the bird's own mask and its perch's stand in the cut's place, which brings the tail back inside its drawn outline and keeps the far wing's feather that shows under the near wing's tip; everywhere else the cutter's cut stands | background removed |
| Sunbittern (689) | the cut kept what was left of the print's line about the size as a row of marks under the mound, and three specks of the sheet's foxing, under the mound's left end, between the legs and beside the tail: they are taken away by the masks of the bird and its mound, in four small regions round those places | background removed |
| Tropical Royal Flycatcher (695) | the cut kept a second study of the sheet, an outline drawing of the bill with its bristles, as a piece of its own under the bird, and it ended in the cutter's page window, which cut the tips of the crest's topmost feather flat: the scan is cut again with the whole scan as the page, so that the crest ends in its points, and with a larger `minArea`, which leaves that drawing out and keeps the bird and its twig as they were | recut |
| Tufted Puffin (496) | specks of the caption and of the engravers' lines stood under the picture, and the ground under the two birds ended in straight cuts at the left, the bottom and the right: the picture is cut again from a box that ends above the lettering, and the three cut sides fade | recut, edges softened |
| Vaux's Swift (238) | the plain cut took the white throat and breast for paper, so that the ground showed through the bird, and it ended the branch the bird clings to in a straight line at the left and at the bottom: the bird and the branch stand by their own masks inside two boxes, a small one under a large one, round the head, the chin, the throat and the breast, and the branch's two cut ends fade, the upper one over 16 pixels of the card and not 28, because the two upper claws lie 13 pixels of the card from that end and at 28 the branch under them was half clear; everywhere else the picture is the cutter's own cut; the sheet's second bird, a larger swift on a rock below, is not in the picture | background removed, edges softened |
| Wattled Jacana (702) | the cut kept the scan's paper between the legs and two specks of a stain of the sheet, and the mound ended in the print's straight bottom and right edges: the paper and the specks are taken away by the masks of the bird and its mound, the tuft of grass that stood on the mound goes with them (its upright blade was a hard straight line 74 card px long), and the two straight edges fade | background removed, edges softened |
| White-Bellied Woodstar (2007) | The plain cut kept the whole plant the bird perches on, so that the bird filled under a third of the picture's box, and took the white chin under the bill for paper. The plant is taken away but for the piece of stem under the bird's feet, which runs out to nothing at both ends; the chin is made solid by the bird's own mask, and the rest of the bird is as the cutter cut it. Two small rests stay, each seen only when the picture is enlarged ten times: the solid white of the chin ends 1 to 2 pixels of the scan inside its faint drawn underline, and the pale rim round the stem steps in by 1 to 2 pixels of the scan at two places. | background removed |
| White-Breasted Nuthatch (245) | the trunk the four birds cling to ended in a straight cut at the bottom of the picture: it fades | edges softened |
| White-Breasted Woodswallow (354) | the sheet is a mount with a large print and a small clipping at its upper left, and the cut kept the clipping beside the large print's bird, kept the scan's paper between the two legs, a stain of the page at the branch's lower end and a faint stain dot beside the tail, and took the white breast and belly for paper: the clipping, that paper, the stain and the dot are taken away, and over the breast, the belly and the upper legs the bird's own mask stands, which brings the white part back in the scan's own cream inside its drawn outline; everywhere else the cutter's cut stands | background removed |
| White-Crested Laughingthrush (442) | the cut took the white crest, throat and breast for paper and kept the scan's paper between the feet and between the toes: the picture is cut again with a smaller number for such gaps, which clears them, and the bird's own mask stands over the head and the breast; a hairline of the page's paper stays between the first two toes of the right foot (about 1 by 11 pixels of the card), with three smaller specks of the same kind in the feet, and crumbs of the leaves' outlines stay round the twig under the branch | recut, background removed |
| White-Throated Magpie-Jay (705) | The plain cut's window cut the crest's tip off in a straight line, and the cut took the white throat and chin and the pale outer tail feathers for paper. Cut again from the whole scan with a lower threshold for paper, which brings the crest's tip back and makes the throat and chin solid; in two small regions the bird's own mask is kept, which makes the pale tail feathers solid. Three small rests stay, seen only enlarged: a cream fleck in the crest's hollow, paper between the bristles under the bill's base, whose finest tips went with the paper (about 3 pixels), and a white sliver under one pixel along the tail's lower edge that the cut leaves out. | recut, background removed |
| Whooping Crane (250) | the plain cut kept the print's painted scene as a straight-sided block and took the white bird for paper, so that the body, the neck, the breast and the thigh showed the ground through them: the bird stands whole by its own mask, in the scan's own pixels, and the painted scene is taken away, with its trees, its water, its bank and the two small alligators the plate paints at the bird's bill and foot; no patch of the bank is kept, because its edge would have cut through the alligator that lies under the standing foot | background removed |
| Wilson's Storm Petrel (254) | the plate was kept as a block of painted sea and sky with a keg afloat, cut straight at three sides, behind two birds in flight: the scene is taken away, and the two birds stay as the scan has them | background removed |
| Black-Capped Chickadee (473) | the cut ended in a straight line through the leaves at the spray's lower end and left out its last leaves and flowers, which the scan has, and the plate's own vignette cuts two branches at the left and the thick branch at the right in straight lines: the plate is cut again with the spray whole, and those three branch ends fade | recut, edges softened |
| Common Blackbird (77) | the rock is drawn round the plate's caption and ends at the print's straight bottom line, and the cut had kept pieces of the caption's letters, the signature "par Martinet." inside the rock and scan paper between the legs: the plate is cut again from a box that ends just above the caption, without that paper, and the rock's new end fades | recut, edges softened |
| Common Kingfisher (84) | the plate's vignette of water, reeds and a far bank stood as a block behind the bird, with a straight lower edge: the scene is taken away, and the bird stays on the branch it stands on | background removed |
| Crested Pigeon (282) | the cut ended the two branches, a twig and the leaves on one straight upright line at the right of the picture, at the book's gutter: they fade there | edges softened |
| Grey Shrikethrush (292) | the cutter's page window ended the stump's right end in a straight vertical line, where the scan has more of the stump: that end fades, and nothing else is changed | edges softened |
| Griffon Vulture (144) | the cut took the white crown and nape, the middle of the neck and the whole ruff for paper, drawing and all, so that the head ended at the brow: in a box round the head, the neck and the ruff the bird's own mask stands, so those parts show as the scan has them, and the rest is the cut as it was | background removed |
| Pacific Sea-Eagle (466) | the cut took the white shoulder, the white thigh and the white forehead for paper, with the scalloped feathers drawn on them, and kept scan paper between the legs: in boxes round those three parts the bird's own mask stands, so they show as the scan has them, the paper between the legs is taken out, and the rest is the cut as it was | background removed |
| Red-Cockaded Woodpecker (201) | the trunk ended in the straight cuts of the plate's own vignette at the top and at the foot, and under the foot the cut had kept a speck of the caption: the plate is cut again without the speck, and the trunk fades at both ends | recut, edges softened |
| Ruddy Shelduck (426) | a painted scene of sky, water, grass, a tree and a bank stood as a block behind the bird, with a scale fraction printed on the rock, and the cut had taken the white wing patch for paper: the scene is taken away, the bird's own mask stands, so the wing patch shows as the scan has it, and the rock the bird stands on fades before the fraction and at its base | background removed, edges softened |
| Saw-Billed Hermit (2036) | a block of the plate's painted landscape stood behind the two lower birds, the cut had taken the vine's open pink flower for paper, and a palm leaf ended in a straight cut at the right: the wash is taken away round the birds, the vine and the palm, the flower stands by its own mask and shows as the scan has it, and the leaf's cut end fades | background removed, edges softened |
| Sri Lanka Blue-Magpie (434) | the cut ended a large leaf's side and the branch's end on one straight upright line at the right of the picture: both fade there | edges softened |
| Black Skimmer (30) | the cut kept the water drawn round the mound the bird stands on as a grey block with straight edges, right of the mound and under it: the water is taken away, with the dark strip of the bank's shadow under the mound and the scan's paper between the legs, and the bird and its mound with the two tufts of grass stay by their masks | background removed |
| Black Woodpecker (33) | the cut looked for a page inside the scan and ended on the tip of the bill: it is cut again from the whole scan, in which the bill is whole, and the trunk fades where the scan ends at the right and at the bottom | recut, edges softened |
| Black-Tailed Godwit (40) | the plate's sheet ends at the right and cut the grass, the nest with its eggs and the ground in one straight line: that stretch fades, and the bird, which is whole, is as it was | edges softened |
| Brant (49) | the mound the goose stands on ended in the straight lines of the plate's vignette and carried the engraver's signature in the ground: it is cut again from a box that ends the ground above the signature, and the mound fades at the bottom and at its left end | recut, edges softened |
| Brolga (277) | the cut ended above the scan's lower edge and so took the tip of the standing foot's middle toe in a straight line, and the painted sky stood as a pale block left of the breast with a straight left edge: it is cut again from the whole scan, which has the toe, and the sky left of the bird is taken away; the bird, the far hill and the grass blades that cross that sky stay by their masks, and the bank, the water and the reeds are as they were | recut, background removed |
| Chinese Copper Pheasant (453) | the cut ended the pale wash of the pool in front of the bird in a hard straight line along the bottom, where the plate itself thins out into the paper: that edge fades to nothing, and nothing else is changed; the front foot's lower toe tips, which lie where it fades, are as they were | edges softened |
| Coal Tit (76) | the scan is a crop of a larger plate, and its lower edge ran through the top of a second bird, through the ground and through a cone: it is cut again from a box that ends just above that bird, and the ground and the cones fade at the bottom and at the right, where the scan ends | recut, edges softened |
| Great Blue Heron (132) | two engraver's lines stood under the ground, and the plate's vignette cut the bank, the water and the grass straight at the bottom, the left and the right: it is cut again from a box that ends above the lettering, and the ground fades on those three sides; the bird, whose bill and front foot lie where it fades, is as it was | recut, edges softened |
| Great Cormorant (393) | the cut ended at the page's inset edge and sliced the lowest toe of the adult's front foot in a straight line, and it kept a block of painted water under the young bird's bill: it is cut again down to just under the toe, above the caption, the water and the gutter's shadow at the left are taken away, and the ground fades where the box cuts it | recut, background removed, edges softened |
| Green Heron (141) | the cut looked for a page inside the scan and so took the tail's tip and the ends of the front foot's toes, with a claw, in straight lines: it is cut again from the whole scan, which has them, and the stump and the branch fade where the scan's lower edge cuts them | recut, edges softened |
| Hooded Merganser (148) | the islet the two birds stand on lay in a painted block of water with straight ends at the left, the right and the bottom, with scraps of the lettering under it, and the cut had taken the male's white crest fan for paper, with the rays drawn on it: the water and the lettering are taken away, the birds and their islet with its grass stay by their masks, the fan is what the bird's mask outlines, in the scan's own cream, and the islet's rock fades at the right, where the plate's edge cut it | background removed, edges softened |
| Ovenbird (488) | the strip of water under the bank ended in the plate's own ruled cuts at the bottom and at both ends, and the bank's lower left edge in the same line, with the tip of a caption letter under the water: the bottom, the lower left and the lower right fade, which takes the letter's tip too; neither bird is near where it fades | edges softened |
| Red-Tailed Comet (2010) | a painted landscape stood in a vignette behind the two flying birds, which do not touch it, and the page's edge cut the rock at the right in a straight line: the landscape is taken away round the birds' own outlines and the rock fades where it was cut; the perched bird, its flowering plant and the rock are the cut's own | background removed, edges softened |
| Roadside Hawk (667) | the trunk and the branch above it ran into the plate's ruled frame and ended at the right in one straight cut, and two thin twigs ended flat at the top and at the left where they ran into it: the three ends fade, and nothing else is changed; no part of the bird lies where it fades | edges softened |
| Satyr Tragopan (428) | the cut took the shaded left margin of the scan for the page's edge, so the bill, the forehead and the front of the crest ended in a straight line and a block of that shaded paper stood over the head: it is cut again from a box that begins left of the bill, with the margin's shade counted as paper, and the head is whole | recut |
| Snowy Owl (224) | the three owls stood before a painted scene of sky, mountains, sea and ice, which the scan ends in a straight line at the right, and the cut had taken the white owl's head and back and the large owl's face and breast for paper, drawing and all: the scene is taken away and the birds' own mask stands, so the owls show as the scan has them, on the rock the large one stands on | background removed |
| Superb Lyrebird (348) | the tops of two letters of the caption were kept under the tip of the hen's tail, and the stump and the branch ended at the page's gutter in a straight line: it is cut again in the same window with its lower side raised to between the tail's tip and the caption, and the stump and the branch fade at the right; the hen's bill, which lies where it fades, is as it was | recut, edges softened |
| Surfbird (594) | the two birds fly before a painted scene, which the cut kept as a block of sea and cloud with straight ends at the left, the right and the bottom, with blots of the sky's wash round the upper bird and pieces of the lettering under the block: the scene and the lettering are taken away, and both birds stay whole by their mask | background removed |
| Wood Duck (255) | the branch and the hollow trunk that holds the nest ended at the right in the plate's own straight edge: that side fades from the branch's end down to the trunk's foot, and the leaves above are as they were; the four ducks, of which the perched female's wing tip and the sitting female lie where it fades, are as they were | edges softened |
| Wrybill (357) | the two plovers stood in a painted vignette of sky, a far headland and water, which the scan's right edge cut straight: the scene is taken away, and both birds, the rock the upper one stands on and a soft patch of sand under the Wrybill's feet stay | background removed, edges softened |
| American Cliff Swallow (574) | the cliff's rock behind the nests was a block that the plate's own edge cut straight at the top, at the right and at the bottom, with a piece of the plate number and the engraver's line beside it: the rock and the lettering are taken away outside the birds' and the nests' outlines, the egg is kept, and the nests fade at the right | background removed, edges softened |
| Black-Bellied Whistling-Duck (34) | a ruled frame was drawn round the picture, with rests of the plate's lettering over its top corners: the scan is cut from a box just inside it, and the hill the duck stands on fades where it ran into the frame | frame removed, edges softened |
| Carrion Crow (64) | a ruled frame was drawn round the picture, with the plate number and a handwritten note over its top edge: the scan is cut from a box just inside it, and the ground the crow stands on fades where it ran into the frame | frame removed, edges softened |
| Common Iora (371) | the cut kept the engraver's line of lettering in the pale lower rim of the ground and the tips of the title's letters under it: the scan is cut again from a page that ends above the lettering, and the ground, which that page cuts straight, fades at the bottom | recut, edges softened |
| Common Nighthawk (89) | the cut kept the engraver's line of lettering under the leaves at the lower right: the scan is cut again from a page that ends above the line, and the leaves fade at the plate's own straight lower edge | recut, edges softened |
| Common Sandpiper (373) | a painted frame with ruled lines ran round the picture, with scraps of the plate's lettering on and over it: the scan is cut from a box just inside it, and the mound the bird stands on fades where it ran into the frame | frame removed, edges softened |
| Greater Scaup (480) | the cut kept the plate's caption under the ground and the engraver's two lines along its lower edge, and the strip of ground the ducks lie on ended in the plate's own straight cuts: the scan is cut again from a page that ends at the ground's lower edge, and the ground fades at the left, at the right and at the bottom | recut, edges softened |
| Hermit Thrush (146) | the cut kept a piece of the engraver's line of lettering under the trunk's end: the scan is cut again from a page that ends above the line, with a smaller `minArea`, which keeps the berries beside the trunk | recut |
| Killdeer (157) | the cut kept rests of the caption under the ground and the engraver's two lines along its lower edge, and the strip of rocks ended in the print's straight edges: the scan is cut again from a page that ends above the lettering, and the ground fades at the bottom, at the right and at the low left, there from below over 80 pixels of the card and not 28, because a fade from the left would be measured at the flying bird's pale tail tips, which stand at the same edge | recut, edges softened |
| Laughing Gull (586) | the cut kept the engraver's two lines and the top of the title under the ground and a figure number of the caption over the young gull's head, and the block of ground the gulls stand on ended in ruled straight cuts: the scan is cut again from a box round the picture that ends at the ground's lower edge, which leaves the lettering, the figure and specks of the scan's paper out, and the ground fades at the bottom, at the left and at the right | recut, edges softened |
| Lincoln's Sparrow (161) | the cut kept letters of the plate's title in a row under the ground, and the block of earth under the plants ended in the plate's own straight cuts: the scan is cut again down to the row above the title, and the earth fades at the right, at the lower left and at the bottom, there over 44 pixels of the card and not 28, so that what shows beside the two small birds stays inside the rules' measure | recut, edges softened |
| Magpie-Lark (308) | the cut kept the print's scale line close under the ground, and the cutter's page ended inside the hooked tip of the bill: the scan is cut again from a box that takes the tip in and ends above the line, with a smaller `minArea`, which keeps the stippled shading along the lower edge of the pale underparts; on that smaller page the cutter still drops single stipple specks of the pale underparts and of the ground that the first cut had kept | recut |
| Mourning Dove (172) | pieces of the plate's caption were left under the picture, and the spray the doves sit in ended in the plate's own straight edges: the scan is cut again from a page that ends above the caption, and the spray fades at the right and at the bottom | recut, edges softened |
| Northern Saw-Whet Owl (487) | the cut kept pieces of the plate's caption under the ground, and the rock the lower owl stands on and the upper owl's branch ended in the plate's own straight cuts: the scan is cut again from a box that ends above the caption, and the rock and the branch fade at the left, at the bottom and at the right | recut, edges softened |
| Pine Grosbeak (489) | the cut kept stained paper of the scan as cream blotches between and beside the birds, and the trunk ended in the plate's own straight cut: the scan is cut again with a threshold and a hole area that leave the stained paper out, which also thins the pine needles a little, and the trunk's end fades | recut, edges softened |
| Purple Martin (192) | the cut kept bits of the plate's lettering, the engraver's line on the ground's lower left edge, letters of the caption under it and the end of a word against the tall stem: the scan is cut again from a box that ends above the caption, the ground, which that box cuts straight, fades at the bottom, and the word's end is taken away inside a small region beside the stem, outside the bird's outline; three faint pixels of the word's last stroke stay against the stem | recut, background removed, edges softened |
| Red Crossbill (194) | the cut kept a piece of the caption, a word of the legend under the picture, as a speck under the lowest leaves: the scan is cut again from the same page, ended above the caption, which also leaves out two patches of the scan's paper that the first cut had kept between the branches | recut |
| Red-Headed Woodpecker (203) | the cut kept pieces of the plate's title under the trunk's foot and the end of the imprint line at the lower left: the scan is cut again from a box that ends above the title, with a threshold that keeps the insect in the lower bird's bill, and the trunk's foot, which that box cuts level, fades; three figure numbers of the print stay beside the birds as pale specks about 2 pixels of the card across, as the cut had them | recut, edges softened |
| Varied Thrush (497) | the cut kept a figure number of the caption and a stain of the sheet beside the lower thrush's bill, and at the right the plate's own edge cut three leaves and the bough's end in one straight line: the scan is cut again with settings that leave the figure and the stain out, and the leaves and the bough fade at the right; the figure number under the male's bill stays as a smudge of 3 pixels on paper that the cutter keeps there, as the cut had it | recut, edges softened |
| Violet-Green Swallow (239) | the cut kept the plate's caption under the picture, a block of painted far water at the lower left and a patch of painted sky beside the flying Bank Swallow, and the bank the Bank Swallows nest in ended in the plate's straight border: the scan is cut again with a threshold that leaves the sky out, which also makes that swallow's white belly a little more see-through, the water and the caption are taken away outside the birds' and the bank's outlines, and the bank fades at the bottom and at the right | recut, background removed, edges softened |
| White-Booted Racket-Tail (2015) | the cut had dropped the rackets at the ends of both males' tails, which stand apart from their hair-thin shafts, as specks: the scan is cut again with a smaller `minArea`, which keeps them; the shafts still show short breaks | recut |
| Australasian Shoveler (265) | the painted bushes, rocks and water behind the two birds are taken away, with the scale mark and the monogram in them; a soft patch of the stone is kept under the male's feet and a soft patch of the water round the female's leg | background removed, edges softened |
| Common Chaffinch (79) | the residue of the painted yellow wash round the tail and under the perch is taken away; the bird, the stub and the leaves are kept; a grey-green mass behind the left leaves and a few pale yellow specks stay, where no region reaches | background removed |
| Desert Wheatear (380) | the painted hills, rocks and plants behind the three birds are taken away; the left bird's white wing lining and belly stand as its mask outlines them; a soft patch of rock or earth is kept under each bird; the left patch has gaps where the first cut took pale rock for paper | background removed, edges softened |
| Northern Pintail (486) | the painted reeds, bank and water behind the bird are taken away; the white breast, belly and neck stripe that the cut had taken for paper come back through the bird's mask; a soft patch of the bank is kept under the feet | background removed, edges softened |
| Northern Shoveler (181) | the painted water, reeds and bank behind the bird are taken away; the white breast and scapulars, which the cut had taken for paper, are kept by the bird's mask; a soft patch of ground is kept under the feet | background removed, edges softened |
| Red Junglefowl (417) | the painted land behind and beside the bird is taken away; a soft patch of ground is kept under the feet | background removed, edges softened |
| Sulphur-Crested Cockatoo (347) | the painted trees, bushes, plants and bank behind the bird are taken away and the white bird, which the cut had lost with the paper, comes back from the scan; the branch it sits on is kept and its trunk fades where it left the ground | background removed, edges softened |
| Western Rockhopper Penguin (703) | the painted rocks, sea and water behind and in front of the two penguins are taken away, with the scale mark and the initials in them; the birds' white fronts come back from the scan in its own tone; a soft patch of the rock is kept under the feet, with two pale flecks of painted foam in its lower rim | background removed, edges softened |
| White-Throated Kingfisher (444) | the painted sky, wash, ferns, rocks and pool behind the two birds are taken away; the branch and twig they sit on and the leaves that grow from them are kept; beside the larger bird's head, in a band that is left to the first cut, a faint haze of the sky stays between the leaves and a pale patch at the branch's end | background removed |
| Common Cuckoo (81) | a block of painted scene stood behind the bird, a yellow sky, far firs and haze with the scale's figure, and the cut had taken the white belly for paper, drawing and all: the scene is taken away, the bird stays on its bough and log with the branch behind it and their leaves, and the belly shows as the scan has it | background removed |
| Eurasian Hoopoe (383) | the cut kept the plate's painted wash as grey and green blotches behind the crest, beside the belly and round the bough: the wash is taken away, and the bird stays on its bough, with the piece that hangs under it and the twig with its coloured leaves; three faint parts of the perch, a thin stalk, the pale half of a leaf under the belly and a second piece that hangs under the bough, went with the wash | background removed |
| Eurasian Skylark (551) | the bird stood in a painted vignette, a yellow wash of sky, far trees, ground with dry grass and a tuft of grass behind the tail, with the scale mark 9/10 between its legs, and the cut had taken the white throat, belly and outer tail feather for paper: the scene and the mark are taken away, the bird stands as its mask outlines it, its crown as the cut had it, so its white parts show as the scan has them, and a soft patch of ground is kept under the feet | background removed, edges softened |
| Eurasian Tree Sparrow (117) | a painted scene stood behind and beside the bird, pollard willows, shrubs, a meadow and a haze of sky, and the cut had taken the pale breast, cheek and collar for paper: the scene is taken away, the bird stays on its twig and the mossy trunk the twig grows from, and its pale parts show as the scan has them | background removed |
| Indian Paradise Flycatcher (463) | the painted scene behind the two birds is taken away, with its far palms and two far birds; both birds stand as their masks outline them, so the white bird's body and long tail, which the cut had taken for paper, show as the scan has them, on the branches they sit on with the creeper that grows on them | background removed |
| Malleefowl (310) | the bird stood in a painted scene that the cut kept as a block, ground all round, a mound, bushes and a wash of sky, and the cut had taken the white breast and belly for paper: the scene is taken away, the bird stands as its mask outlines it, so its white parts show as the scan has them, and a soft patch of ground is kept under the feet | background removed, edges softened |
| Red-Breasted Merganser (199) | a painted scene lay behind and under the two birds, reeds, a bank with stones and water, and the cut had taken the birds' pale parts for paper: the scene is taken away, both birds stand as their mask outlines them, with the tuft and the hummock the female lies against and a soft patch of ground under the male's foot; the hummock's right side follows a reed's stalk and is nearly straight for about 15 pixels of the card | background removed, edges softened |
| Rock Pigeon (422) | the cut kept ragged pieces of the painted scene left of the two birds, streaks of a pink sky and a block of sea beside the rock: they are taken away, and both birds stay on the rock they stand on | background removed |
| Rock Ptarmigan (492) | a grey wash of mountains and a stretch of land wider than the birds stood behind the two birds, and the cut had taken the white bird's body for paper, drawing and all: the scene is taken away, both birds stand as their mask outlines them, so the white bird shows as the scan has it, and a soft patch of ground is kept under the feet | background removed, edges softened |
| Willow Warbler (572) | a painted scene filled the block behind the bird, a stippled wash of far foliage with a lichened stump in it and ragged pieces of a yellow sky, and the cut had taken the white throat, breast and belly for paper: the scene is taken away, also where its stipple shows between two leaves, the bird stays on its oak twig with the leaves that grow from it, and its throat, breast and belly show as the scan has them; the white under the tail's base and three bristles at the bill are not in the picture | background removed |
| Bearded Reedling (362) | the plate was kept as a block of painted reeds, water and a mud bank behind two birds on a hanging twig: the scene is taken away, both birds stay whole on the twig with its branch and leaves, and the female's white breast is back in the scan's own colour | background removed |
| Bobolink (47) | the plate was kept as a block of painted meadow wash behind the bird on its grass stalk, with a bite of the cream back taken for paper: the wash is taken away, the bird stays whole on the stalk it holds and the cream of its back comes back from the scan | background removed |
| Common Starling (92) | the plate was kept as a block of painted scene with a sky, a far town, a bridge and plants round the starling: the scene is taken away, the bird stays whole on its branch with the trunk, the dead twigs and the spray of leaves that grow from it | background removed |
| European Golden Plover (553) | the plate was kept as a block of painted sky, dunes and grass with the sheet's printed fraction at its right edge: the scene and the fraction are taken away, the plover stays whole on a soft patch of earth under its feet, and its white band comes back from the scan | background removed, edges softened |
| Forest Owlet (388) | the plate was kept with a ragged block of painted sky and grasses beside the owl and with the scale fraction 2/3 and strokes of the signature at the foot of the rock: the scene and the lettering are taken away, the owl stays whole on the mossy rock it grips, which fades at its left end and its lower edge | background removed, edges softened |
| Pūkeko (327) | the plate was kept as a block of painted reeds, wash and water behind the two birds: the scene is taken away, the adult and the young bird stay whole on a soft patch of mud under their feet | background removed, edges softened |
| Rosy Starling (425) | the plate was kept as a block of painted sky and bush behind the bird, with a printed scale fraction under the stump: the scene is taken away, the bird stays whole on its mossy branch | background removed |
| White Stork (242) | the plate was kept as a block of painted reeds, sky, water and bank with the white stork a hole in it and a printed 1/5 beside its foot: the scene is taken away, the stork stands whole in the scan's own cream on a soft patch of the bank under its standing foot | background removed, edges softened |
| Common Swift (93) | pieces of the painted yellow sky that the cut had kept to the right of the bird (a blot beside its back, streaks between its wings, scraps round a wing's tip) were taken away; the bird and the rock it clings to stay as they were | background removed |
| Common Teal (375) | the painted scene of sky, reeds, far shore, sand and water and the scale figure beside the legs were taken away; the bird stays whole, with the white belly the cut had taken for paper, and a soft patch of sand stays under its feet | background removed, edges softened |
| Crested Tit (507) | the painted yellow sky, the fir trees and the hillside behind the bird were taken away; the bird and the oak branch it grips stay with the branch's leaves, and the white cheek and breast that the cut had taken for paper stand again as the bird's own outline has them | background removed |
| European Greenfinch (554) | the pale yellow wash and the stippled shade round the leaves were taken away, with the faint sprigs drawn in them; the bird, the cut stem it stands on and the leaves, twigs and husk round it stay | background removed |
| House Sparrow (152) | the painted yard behind the bird, with its houses, gate, trees and wall, was taken away; the bird stays whole, with a soft patch of the ground under its feet | background removed, edges softened |
| Regent Bowerbird (334) | the painted sky and far trees behind the two birds, with the artist's signature in them, were taken away; the birds stay on their branches with the leaves and fruits that grow from them, and the picture was cut again from the whole scan, so that the outermost leaf and a twig at the right, which the first cut had clipped, are whole | recut, background removed |
| Scarlet Macaw (675) | the painted wash, the far foliage, the vine with its leaves and the second limb below the bird were taken away; the bird and the forked bough it stands on stay, with the one turn of the vine that is drawn across the bough | background removed |
| South Island Saddleback (539) | the painted grey wash behind the two birds was taken away; both birds stay with the branch they stand on, its twig, stub and knob, the vine's stem under the adult's foot and all the vine's leaves; the vine's hair-thin stems between the leaves and its loop between the two birds went with the wash | background removed |
| Taiwan Blue-Magpie (471) | the painted hill, shrubs and three small far birds behind the tail were taken away, and the scan paper closed in between the branch and its leaves; the bird and the branch it sits on stay, and the white end of the tail and its last white band, which the cut had taken for paper, are back from the scan | background removed |
| Twite (438) | the painted wash of yellow and green behind the bird was taken away; the bird and the branch it stands on stay with the leaves and twigs that are joined to the branch (a faint spray of pink leaves at the upper left went with the wash), and the white belly, which the cut had taken for paper, shows again as the scan has it | background removed |
| White-Throated Dipper (248) | the painted hill, grass, water and stones round the bird were taken away, with the figure 3/4 lettered into them twice; the bird and the rock it stands on stay, and its white throat and breast, which the cut had taken for paper, come back from the scan | background removed |
| Common Goldeneye (82) | the plate was held back: the cut took the drake's white breast, flank and belly and the female's white collar and belly for paper and kept the painted ground with its stone as a block. The birds' own mask stands, so those parts show as the scan has them; the scene is taken away, a soft patch of ground kept under the feet and the lying female. A verifier saw and let pass as small: the mask lies up to a pixel of the card inside some fuzzy edges, with two notches of about a pixel, and the paper shows through the patch's faded rim under the drake's belly, between its legs | background removed, edges softened |
| Harpy Eagle (634) | the plain cut took the eagle's white face, breast, belly and vent for paper, drawing and all, and kept blotches of the painted hills and a far slope: the scene is taken away, the bird's own mask stands over the pale parts, so they show as the scan has them, and the rock the bird stands on stays as the cutter cut it | background removed |
| Tundra Swan (567) | the plate was held back: the cut took the white swan for paper (head, bill, neck and nearly the whole body) and kept the bank it stands on. The bird's own mask stands, so the swan shows as the scan has it; the bank with its stone and grass, the wash and the signature are taken away, but for what the bird's mask holds of the bank, which a verifier saw and let pass as small: three yellow flower heads that the plate draws in front of the belly's lower edge (some 15 by 9 pixels of the card; the scan has no belly behind them, so taken out they would leave a nick), a ring of tan bank round a see-through spot between the leg and the belly (some 13 by 8 pixels), a stub of shadow of about 3 by 5 pixels under the foot, and a brownish fringe of about a pixel at the slit between the belly and the upper toe | background removed |
| White-Headed Duck (443) | the plain cut kept the plate's whole painted scene (a tree, reeds, water, a far rock) and the painter's monogram as a block round the duck: the scene is taken away, the duck and the rock it stands on stay, and the rock fades where the painted water cut it | background removed, edges softened |
| Yellow-Eyed Penguin (546) | the plain cut kept the painted scene as a block (cliffs with a colony, more penguins, the sea, the rock) and lost the front penguin's white throat, breast and belly with the paper: the front bird's own mask stands, so those parts show as the scan has them; the scene with the penguins behind is taken away, a soft patch of the rock kept under the feet | background removed, edges softened |
| Great Egret (135) | a white egret on white paper: the cut kept its legs and the ground and lost the bird with the paper. The bird's own mask stands, so the egret shows as the scan has it, and of the painted ground a soft patch stays under its feet | background removed, edges softened |
| Red-Crowned Crane (418) | a white crane on pale paper: the cut kept the head, the neck and the dark wing feathers and lost the white body, the cheek, the nape and both legs. It is cut again with a smaller `minArea`, which brings the legs and the claws back, and the bird's own mask stands inside thirteen boxes over the white that was lost, so that those parts show as the scan has them | recut, background removed |
| Amazon Kingfisher (599) | two kingfishers on a cane before a painted scene of water, a bank and reeds: the cut kept the scene as a block, and its window ended through the tip of the small bird's bill. It is cut again from the whole scan, the two birds stay with the cane, the dead leaves at its node and the root the small bird sits on, the scene, the signature and the scale mark are left out, and the cane's cut end fades. The large bird was marked in many small parts, because no single mark of it left the scene's pieces beside it out | recut, background removed, edges softened |
| Jabiru (639) | a white stork on pale paper inside a ruled frame, with another print pasted on the sheet beside it: the cut lost the white body with the paper, ended above the feet and kept a strip of the painted ground and a piece of the pasted slip. It is cut again from a box inside the frame that takes the feet in, with a lower `threshold` so that the ground's rim is whole, the bird's own mask stands for its outline, and of the painted ground a soft patch stays under its feet | recut, background removed, edges softened |
| Southern Rough-Winged Swallow (681) | four swallows of one kind on two twigs before a painted scene of grass, water and far palms: the cut kept the scene as a block and took the white bellies for paper. The birds' own masks stand for their outlines, the two twigs and their leaves stay as the perch, and the scene is left out; the hair-thin grass stem that the small bird at the back holds runs into the scene's strokes and is not kept | background removed |
| Sungrebe (690) | a bird with a white throat, breast and belly on a painted bank, inside a ruled frame: the cut ended in a straight line through the bill's tip and the tail's end, lost the white parts with the paper and kept the bank as a block. It is cut again from the same box taken as the page, the bird's own mask stands for its outline where the pale parts and the bank are, the bank and its rock are taken away, and a soft patch of the bank stays under the feet | recut, background removed, edges softened |
| Boat-Billed Heron (615) | the cut kept the painted shore, hills and water behind the two herons in broken pieces that ended in a straight line at the bottom, and took the white of the adult's breast, neck and wing and of the second bird's neck for paper, drawing and all: the birds' own masks stand, so those parts show as the scan has them, on a soft patch of the ground under their feet; the rest of the scene is taken away, and the hair-thin wisps at the end of the adult's crest are left out | background removed, edges softened |
| Least Seedsnipe (642) | the cut took the white belly, flanks and undertail and the pale tail feathers for paper, so that the legs stood apart from the body: the bird's own mask stands above the mound and along the tail, so those parts show as the scan has them; the feet and the mound they stand on are the cutter's own cut | background removed |
| Magenta Petrel (528) | cut again with the whole scan as the page, because the cut's window ended on the wing's tip; the cut took the petrel's white throat, breast, belly and undertail for paper and kept the painted shore and sea in pieces: the bird's own mask stands, so the white parts show as the scan has them, on a soft patch of the rock under its feet; the shore, the sea, a far bird in flight that is sketched in the sky and the lettering are taken away | recut, background removed, edges softened |
| Mute Swan (173) | the cut took the whole white swan for paper and kept its feet, the painted bank, the water and the ruled frame: the swan's own mask stands, so the bird shows as the scan has it, on a soft patch of the bank under its feet; the frame, the water and the lettering are taken away | background removed, edges softened |
| Philippine Eagle (413) | the cut kept the painted bush, both hillsides and the foliage behind the eagle in torn pieces and took the white of its breast and thighs for paper: the scene is taken away between scan rows 324 and 1295, where the eagle's own mask and the branch's stand, so the white parts show as the scan has them; above those rows, at the head, the cutter's own cut stands; the branch the eagle grips stays and fades at the two ends where the plate cut it | background removed, edges softened |
| Sandwich Tern (564) | cut again with the whole scan as the page, because the cut's window ended inside the top tern's wing tip; the cut took the three terns' white bodies for paper and kept the painted rock, hills and water as a block with the frame line: the birds' own masks stand, so the white parts show as the scan has them, on the rock the upper two stand on and a soft patch of the shoal under the third's feet; the hills, the water, the frame line and the lettering are taken away | recut, background removed, edges softened |
| Swainson's Hawk (232) | the cut took the hawk's white throat, belly, thighs and tail for paper and kept the vignette of leaves round the branch as a block: the bird's own mask stands, so those parts show as the scan has them; the leaves are taken away, the branch the hawk grips stays and fades where it was cut | background removed, edges softened |
| Yellow-Headed Caracara (708) | the plain cut took the pale cheek under the eye, the pale upper mandible and pale streaks of the thigh feathers for paper, so that the face showed a ragged hole: the plate is cut again from a box round the bird alone, above the printed caption, and with a lower threshold of the cutter, which keeps those parts as the scan has them; no painted background was there to take away, and the bird sits on the one short branch the plate gives it | recut |
| Zebra Dove (447) | the cut kept the two small doves of a second print pasted over the sheet's upper left, letters of the caption and both signatures, a painted ground with shrubs and the scan's paper between the legs: they are taken away in five parts by the masks of the dove and its dead tree, the stump's foot fades out, and the two stubs of the left branch that the pasted print cuts off in a straight line fade out before that line, in three small parts more; elsewhere the cut stands | background removed, edges softened |
| Bali Starling (448) | a sheet of two birds, the white starling above and a second kind below, each named by a line of the caption, before a blue wash: the cut took the white starling for paper and kept the wash and the second bird. The masks of the upper bird and of its branch stand as they are, so the white bird shows in the scan's own cream, and the wash, the second bird with its ground, the pencilled marks and the lettering are left out; the faintest outer strands of the crest's tip lie outside the mask and are left | background removed |
| Iberian Magpie (514) | the cut kept the whole painted vignette behind the bird, a green and brown wash with faint leaves and twigs: the bird stays with the oak bough it stands on and the twigs, the leaves and the acorn that grow from it, and the wash is left out, also where the bough's mask had taken some of it under the large leaf, with a loose piece of a twig beside the leaves | background removed |
| Black Noddy (273) | a tern on a rock before painted sky and sea: the cut kept ragged blocks of the scene and the painter's monogram under the rock, and took the white cap, the edge of the pale outer tail feather and the lit half of the rock for paper. The bird's own mask and the rock's stand, so those parts show as the scan has them, the scene and the monogram are left out, and the rock fades at its foot, where its mask runs through its pale underside | background removed, edges softened |
| White-Tipped Dove (706) | a sheet of two doves in one painted vignette, a log with leaves and ground; the plate's captions name the lower left one, figure 1, which is the card's bird under an older name of one of its races, and the one on the log, figure 2, under another name, which the file's page reads, with a question mark, as another race of the same bird. The cut kept the vignette, both doves, the painter's signature and the scale fraction under the feet: figure 1 alone stays, by its mask, with a soft patch of ground under its feet that ends above the fraction | background removed, edges softened |
| King Vulture (641) | a pale vulture on a log, on a print that is pasted on a larger sheet: the cut took the pale belly and flank for paper together with the drawing on them, a ragged hole through the shaded belly feathers and the pale patch above the tail. In four boxes that lie wholly inside the bird, clear of its outline, the bird's own mask stands, so the belly shows in the scan's own cream with its drawing; the outline and everything else are the cutter's own cut | background removed |
| Black Vulture (32) | a print with a yellow frame drawn round the picture, lettering under it and a ruled line under the frame's top: the scan is cut from a box just inside the frame and under that line, and the mound the bird stands on and the tip of one leaf fade where the frame cut them. The bird is the cutter's own cut, and the plant that grows from the mound stays | frame removed, edges softened |
| Wood Stork (256) | a sheet painted to its edges: the stork stands on a bank before a marsh with a far flock, and the cut kept the whole sheet as one block, margin and lettering with it. The background is taken away with the bird's mask, which has an entry of its own for the inner toe and for the hind toe's claw of the right foot; a soft patch of the bank stays under the feet, and a small rectangle under the tip of the right foot's middle toe clears a piece of bank that the mask holds there | background removed, edges softened |
| Andean Cock-of-the-Rock (603) | a cock on a mound in a painted vignette: the cut kept the mound with a tuft of grass, a strip of the far shore and a ragged lower edge from which the plate's figure "2/3" hangs. The scene is taken away and the bird is kept by its mask, on a soft patch of the ground under its feet; the ground seen between the two legs is inside the mask and shows up to the belly | background removed, edges softened |
| Crimson Topaz (2032) | a print that sets the bird in a painted landscape: the cut kept a far mountain, a strip of ground with rocks and grass, pieces of the lettering under it and a speck on the paper. They are taken away in four strips that lie under the bird and beside its perch and in a small box round the speck; the stump whose branch the bird sits on is kept by a mask of its own, and its foot fades. The bird, the branch and its leaves are the cutter's own cut | background removed, edges softened |
| Greater Flamingo (138) | the cut took the pale parts of both birds for paper, so that the adult's neck and head were an outline and the young bird's neck a hollow ring, and it kept the grasses, the ground and a strip of the page's paper up to a straight line at the right: the birds' own mask stands in the cut's place, the grasses, the rest of the ground and the paper are taken away, and a soft patch of the painted ground is left under the feet and the lying bird; at the two pointed ends of the gap between the adult's belly and its folded leg the cutter's own cut stands, and the hair-fine last strokes of two hanging plumes are left out | background removed, edges softened |
| Neotropic Cormorant (653) | the cut set its window inside the scan's left and right sides and so cut off the hooked tip of the bill and the tips of the tail feathers, which the scan has whole: the plate is cut again with the whole scan as the page, and the bird is whole; that cut still kept rests of the shadow that the plate draws on the ground beside the standing leg, a speck of the page by the head and a strip of the scan's darker edge beside the bill: in six small regions the bird's own mask stands in the cut's place and takes these out; everywhere else the cutter's cut stands | recut, background removed |
| Red-Legged Partridge (204) | the cut kept the painted strip of land behind the bird, with its far hills and bushes, and took the white throat for paper: the bird's own mask stands in the cut's place, so that the throat with its drawn front edge is back, the scene is taken away, and a soft patch of the painted ground is left under the feet | background removed, edges softened |
| Black Rail (609) | the cut kept the whole painted scene behind the two birds, the water, the bank and the grass, with a stain of the page and a printed number above the grass: the two birds are kept with a soft patch of the bank under their feet, and the rest is taken away | background removed, edges softened |
| Ferruginous Hawk (124) | the cut took the pale throats, breasts and bellies of both birds and the upper bird's pale tail for paper, kept tinted paper in the wedge between the two limbs of the branch and ended the right limb straight at the side of its box: the plate is cut again from a box that holds the limb's end and the branch's two left ends, and the masks of the two birds and of their branch stand in the cut's place, so that the pale parts are back in the scan's own cream and the wedge is clear | recut, background removed |
| Lesser Frigatebird (304) | the cut ended at the edge the cutter found in the shadow of the gutter and so cut the tip of the front bird's longest tail feather off in a straight line, and it took the hinder bird's pale breast and collar for paper: the plate is cut again from a wider box that holds the whole tail, the gutter's paper beside the tip is taken away, and over the breast and collar the bird's own mask stands in the cut's place | recut, background removed |
| Northern Gannet (177) | the cut kept the painted sea, sand and far rock and took the adult's white body and pale parts of its neck and bill for paper: the two birds' own mask stands in the cut's place with the rock the young bird lies on, the rest of the scene is taken away, a soft patch of the sand is left under the adult's feet, and the rock's lower end is softened | background removed, edges softened |
| Plain Chachalaca (660) | the cut kept the painted scene, a bank of grass with far hills and bushes, and a patch of the pale wash above the head: the bird's own mask stands in the cut's place, the scene and the wash are taken away, and a soft patch of the grass is left under the foot and the belly | background removed, edges softened |
| Purple Gallinule (191) | the cut kept the whole painted scene, the bank, the water, the far trees and the grass, with rests of the printed caption under it, and took the white feathers under the tail for paper: the bird's own mask stands in the cut's place, so that those feathers with their drawing are back, the scene and the rests of the caption are taken away, and a soft patch of the painted bank is left under the standing foot | background removed, edges softened |
| Whooper Swan (571) | the cut had taken the swan's white crown, foreneck, breast and belly for paper, so that the bird had no outline there, and it kept a wedge of the scan's paper between the two legs: above the turf the bird's own mask stands, which brings the white back and takes the wedge away; the turf with its tuft of grass is the cutter's own, and its straight lower edge fades; the mask's edge lies one pixel of the scan inside the outline, so that the dark line at the bill's tip is thinner and a pale fringe under the tail, about 20 by 3 pixels of the scan, is not in the picture, and the plain cut had already dropped the far end of the longest blade of grass | background removed, edges softened |
| Common Crane (500) | the cut took the pale painted sand round both feet for paper and showed it clear in ragged holes, and the turf's drawn base ended in a level line: the plate is cut again with a lower threshold, which keeps the sand whole, and the turf's base fades out at the bottom, under the feet, over 20 pixels of the card and not the rules' 28, because with 28 the plant's lower leaves read ghostly and the fade climbed past the lowest toes; four small holes stay in the white front of the left thigh (about 24 pixels of the card together, white on the site's papers), a pixel or two of paper between blades of grass at the turf's right end, and the plant's lower leaves are faint in the fade | recut, edges softened |
| Giant Fish Owl (457) | the mossy ground the owl stands on ended at the bottom in the print's own straight edge, which the cut showed as a hard line: the ground fades to nothing towards that edge, and with it the end of the tail of the prey under the owl's foot; the owl, which is whole, is as it was; at the two rounded corners of the vignette the faded ground meets its own sloping, ragged outline at about a third of its opacity, and one pale pair of leaves and a pale speck of 11 pixels at the upper right are the plain cut's own | edges softened |
| Royal Spoonbill (335) | the plain cut took the white bodies of both spoonbills for paper, so that the ground showed through them, and kept their heads, bills and legs with a block of the painted scene that ended in a straight edge at the right: the two birds are kept by their own masks, so that the white bodies are solid in the paper's own tone with their drawn shading, the painted scene with the two small far birds on the bare tree is taken away, also between the legs and between the toes of the second bird's foot, and a soft patch of the ground (sand, with faded blades of the reeds in its right part and of grass at its lower rim) stays under the front bird's feet and fades to nothing on every side; the second bird's standing foot lies above that patch and has no ground under it; a notch of about one pixel of the card stays at the tail's tip, a half see-through seam of about two pixels of the card at the tip of the wedge between the breast tuft and the belly, and on dark a thin pale rim round the black spoons; the tip of the breast tuft's third feather, about 2 by 4 pixels of the card, is left out where a box of the mask's prompts ends | background removed, edges softened |
| Ash-Throated Flycatcher (16) | the plain cut ended the branch in a straight line where the box ends: that end fades out; under the faded end of the branch a rounded shape stays that may be the branch's thick end or the top of the next figure; flecks stay at the belly's edge, a pale twig stub at the back and a bit of paper in the twig's loop | edges softened |
| Verdin (700) | the sheet has three figures of three kinds of bird, and the cut had kept the end of the twig of the figure above beside the card's bird, ended the bird's own twig in a straight line short of its drawn end, taken the white of the belly and the white edge under the tail for paper, and kept scan paper between the hind toe and the twig and two specks of the page: the picture is cut again from a box round the middle figure, so that the other twig is left out and the bird's twig ends as it is drawn; over the breast and the belly and along the underside of the tail the bird stands by its own mask, so that its white shows inside the drawn outline; the paper between the toe and the twig and the two specks are gone; two soft steps of about one pixel of the card each stay where a region of the edit ends, at the outline's own corners, and about one pixel of the scan of the breast's outer stipple is thinned | recut, background removed |
| Laughing Kookaburra (303) | the plain cut kept the print's ruled frame with the printed number above it and the small printed name on its lower band: the frame is taken away with them, the tips of the tail, which lie over the frame's left band, are kept by the bird's own mask, and the stump's end at the bottom and the two twigs' ends at the right, which the frame cut straight, fade out, the stump's end over 18 pixels of the card and not the rules' 28: the tips of the tail end close above that edge, and under the fade a stretch of the lower-left tip's drawn rim is already fainter than the plain cut has it; the insides of the tail's white tips, which the plain cut took for paper so that the ground showed through them, are made solid from the bird's own mask, with their drawn rims as the cut has them but for that stretch; what stays: a faint yellow tint of the frame's band on the rim of the leftmost tail tip (one to two card pixels wide, sixteen long), about two card pixels of the lower-left tail tip's rim taken with the band, a nine-pixel rest of the frame's bottom line at an opacity of 6 of 255 or less, a cream speck of two card pixels under the lower mandible's base and a sliver of bare paper of one to two card pixels between thigh and stump, which is the plain cut's own | frame removed, background removed, edges softened |
| Red-Breasted Meadowlark (662) | The plain cut kept paper of the scan in the closed gap between the stump and its side twig, and a brown stain of the page that touches the bird's leg. Cut again with a smaller size for a gap, which opens that one; in a small region round the stain only the bird's mask is kept, which takes the stain away. The faintest tips of the thin twig on the stump are not kept, as in the plain cut (under 3 pixels of the card). A faint see-through spot stays in the pale wood of the branch's broken end, as the plain cut had it (about 5 pixels of the card). | recut, background removed |
| New Zealand Fairy Tern (530) | the plain cut took the white bodies and the pale parts of the wings of both terns for paper, so that the ground showed through both birds, and kept the bank, the water and the far shore as an uneven patch of the painted scene: both birds are kept by their own masks, so that they are solid in the paper's own tone and the upright bird's tail runs up to the wing's edge and the stooping bird's to some 74 pixels of the scan short of where the scan's cream begins, each with the part of it that the print draws in shadow there, the scene is taken away, also in the gap of sea between the upright bird's wing and tail and between the tail feathers of both birds, but for a wedge of the sea's tone that stays between two tail feathers of the upright bird, and a soft oval of the ground stays under each bird and fades to nothing on every side, a small one of dark rock under the upright bird's standing foot and a longer one under the stooping bird, from beside its bill to behind its feet, of dark rock in shadow with some sand and small stones below it; what stays: a wedge of dark rock in shadow, within about 11 by 16 pixels of the card, stays inside the mask between the stooping bird's legs and reads as shadow over its patch; a soft lighter band of 17 by 5 card pixels lies where the patch's rim fades under that bird's belly; along the lower edge of the stooping bird's wing, just left of the tail's base, four pixels of the card are faintly see-through (213 to 238 of 255 opaque, at 375 to 377 across and 277 to 279 down); a notch of about 3 by 2 pixels of the card sits in the lower edge of the upright bird's tail; a stroke of the sea's shadow of about 7 by 1 pixels of the card stays under its second tail feather; and the tips of two claws of the upright bird, a pixel of the card each, lie outside the mask, one shown by the patch of ground and one at half opacity; and three small things more stay, each given with its size on the card: at the base of the stooping bird's tail, right under the wing, the mask begins the tail's underside short of where the scan's cream begins (about 12.5 by at most 2.9 pixels, with a step of 1.2), where the tail's tone runs into the sea's; between the middle and the lowest tail feather of the upright bird a sea-toned wedge stays inside the mask (13 by 1.4 pixels); and a notch sits in the upright bird's belly edge (3.7 by 1.2 pixels) | background removed, edges softened |
| Forster's Tern (126) | the plain cut lost the tern's head with its bill, its throat, breast, belly and tail and patches of its pale grey back with the cream paper, and kept the rock, the water, the far shore and the two small printed capitals under the picture: the bird stands by its own mask, so that the whole bird shows in the scan's own colours, the white belly and the white chin up to their drawn lines; the scene and the capitals are taken away, the gap between the two legs is cleared, the fork of the tail is open, and a soft patch of the rock's top stays under the feet; two small specks of the page's paper stay, one in the notch between the wing tips and one in the tail's fork (8 by 2 pixels of the card between the wing tips, 9 by 2.5 in the tail's fork), and with them a corner at the chin and a strip of rock of 1 by 4 pixels between the legs | background removed, edges softened |
| Western Screech-Owl (596) | the plain cut kept the painted fir forest and its mist as a block behind the owl's lower half, with ragged rests of them beside the trunk and bare paper of the scan between the needles of the lowest spray: the edit keeps the owl and the wood of the dead pine it perches on (the trunk, its side limb and the bough under the feet) by their own outlines (masks from the style tool's own mask step, a model that only says where the owl and the wood are and draws nothing), drawn with a softer edge than the tool's own, and takes away the forest, the mist and the pine's needle sprays, whose thin needles could not be parted from the paint and the bare paper between them, and with them the monogram beside the trunk's foot, and the trunk's foot fades out over 40 pixels of the card and not 28, because at 28 the trunk's straight right side still measured as a hard run longer than the tool's check takes; the pine's five needle sprays are not in the picture, and the bough ends in three tapered tips and a short pointed stub; a half-solid notch of forest paint of about 3 by 5 pixels stays between the leg and the toe right of it, needle bases of about 11 by 4 pixels stay on the bough's tip, the side limb's foot ends round and soft (about 14 pixels wide), a pale wisp of about 5 by 3 pixels at the front of the leg is kept half solid, and the owl's outline is softer than the tool's own all round (a ring that is part-clear, nowhere below half); the trunk's pale left rim is frayed in two places where the cutter took its highlight for paper (about 3 by 13 and 4 by 25 pixels of the card), with a faint broken line of the outline beside it (1 by 10), the snag's white left highlight is see-through with a thin faint line of 1 pixel beside it, the bough's lower left end is rounded and soft, 24 pixels across and nearly straight for 12, with a wisp of 4 pixels and a reddish rest of a needle of 3, a tooth of 2 by 5 pixels stands under the bough and a spur of 2 on the lower twig, a clear notch of 3 by 3 pixels lies under the wisp at the leg, rests of mist of 3 by 2 and 2 by 2 pixels stay in the corners of the gap under the belly, and the upper limb's upper edge is bumpy by 1 pixel | background removed, edges softened |
| Steppe Eagle (469) | the plain cut ended the tail's pale tips in a straight line at the page window, took the log's sawn end, the wing's pale edge and parts of the tail's tips for paper, and kept the scan's paper between the legs and beside the right leg: the edit cuts again from the whole scan, lets the bird's and the log's own masks stand at those three places, which makes them solid, and clears the two gaps and a fleck under the wing tip along the bird's outline; a wedge of the scan's paper stays inside the loop of the left foot's upper claw (about 5 by 4 pixels of the card, seen on dark only), a hairline above the gap between the legs, where the scan has the leg's pale edge, is part-clear (under 1 pixel of the card by about 7, at 112 to 171 of 255 on the card and down to 40 of 255 in the larger picture), and the outline steps by about half a pixel of the card at the tail's left edge and at the log's underside, where a region's side crosses it | recut, background removed |
| Noisy Miner (317) | the plain cut kept scan paper in closed gaps between the leaves, the stems and the birds, lost the pale tips of both tails and the pale foreheads, faces and throats of both birds, took the white belly of the upper bird and the white belly and the white under the tail of the lower bird for paper, so that the ground showed through both birds, and ended the two branches at the right in a straight line: the picture is cut again with a smaller hole area, which clears those gaps, the birds' own mask stands round the two tail tips and over the two heads, the white bellies, the white under the lower bird's tail, a pale stretch of the upper bird's leg and pale edges of wing and tail feathers are solid from the same mask, with the leaves, the stems and the drawn outlines beside the white as the cut has them, a stain of the page beside the lower bird's bill is taken away, and the two branch ends at the right fade out; the spray with its leaves and flowers stays; of the spray's cream blossoms only their stamen dots are left and one bud with its stalk is gone, both since the plain cut; some grey specks of the page of about one pixel of the card, a nick of about two pixels of the card at the lower bird's forehead, a half see-through step of 1 by 3 pixels of the card at the base of its bill and partly see-through highlights on three toes stay; under the upper bird's lower bill a ragged lobe of the chin of about 5 by 3 pixels of the card stays with a pinhole in it, pinholes of under a pixel sit on the lower rim of the lower bird's tail, and a hairline along the leaf on its under-tail is half see-through | recut, background removed, edges softened |
| Scarlet Ibis (674) | the cut had kept the painted rectangle of bank and water under the bird, the plant beside the legs, the small cipher in the rectangle's corner and the engraved caption under it: the plant, the water, the grass between the legs, the cipher and the caption are gone, and under the feet a soft patch of the painted bank is left that runs out to nothing on every side; above the rectangle the bird stands as the cut had it, and inside it by its own mask, each claw with it; the last one or two pixels of the scan of five claw tips are faded to a fifth or a third, and the left foot's hind toe and inner toe lie above the patch's upper rim | background removed, edges softened |
| Little Pied Cormorant (307) | the plain cut ended the stones and the water under the stump in a straight line and kept scan paper in two closed gaps, one between the belly and the near leg and one between the belly and the stump; the plate is cut again with a smaller hole area, which opens those two gaps and a pale gap among the lines of the water, and the bottom edge fades to nothing; let pass by the second look, of 12 December 2026: specks of the sheet's foxing that the cutter keeps beside the bird, in the plain cut too (under the tail at scan 844-851,1807-1814, 15 card px; over the tail's base at 893-913,1759-1766, 4 to 7 card px each; a pale blob at the breast's edge at 1209-1225,1707-1728, 39 and 11 card px), the belly-stump gap half clear along its rim, and the upper white throat see-through as in the plain cut (reads white on the site's papers) | recut, edges softened |
| Rifleman (537) | the plain cut kept a cut piece of a cluster of berries at its top edge, ended the branch, a stem and two leaves in a straight line at its right edge, ended a twig under the tail in a flat line at its lower edge and the branch's left tip in a short straight line, and took the pale breast for paper: the bird, its branch and the two leaves are kept by their own masks in the right-hand part of the picture, which keeps the breast and takes the berries with their stalk away, the right edge fades to nothing, the twig runs out softly under the lower rim of an oval, and the branch's left tip fades at the left, over 20 pixels of the card and not 28, so that the fade's soft sides stay off the branch's own drawn broken end; what stays: a speck of a berry and the tip of the other figure's hind claw inside the faded right edge, both faint; the lower part of the berries' stalk on the right leaf's margin, 2 to 3 pixels of the card wide; a tooth of 3 pixels of the card at the branch's lower edge; steps of 1 to 2 pixels where the region's sides cross the leaf and the bill; two faint flecks in the belly where the region's bottom side runs, each about 3 by 2 pixels of the card, at 179 and 192 of 255 at their lowest | background removed, edges softened |

Three plates were looked at with the first six and are good as they are: the Alpine Swift (498), the
American Crow (6) and the American Robin (11). They have no `edit` and their files are the files
they were; `test/plate-style.test.mjs` holds that.

<!-- the plates the checks flag -->
**The plates the checks flag.** The tool's checks (`style/plate_style.py measure`) were then run over
every picture of the pack, and the plates they flag are gone through in batches, each plate by the
same three steps: an examiner decides by the rules, the tool makes the picture, and a verifier who
has not seen the examiner's work looks at it beside the scan. The rows of the table above after
the Asian Koel's, down to the White-Booted Racket-Tail's, are of the first batch, which also took
plates whose fault only the eye had found. The rows after that one are not of a batch of the
checks: each is a plate from which a painted scene was taken away or whose white bird the cut had
lost with the paper, or a plate that came into the pack later, whose row says what its edit mended, and some of them came into the pack with that edit. A flag says where the code counts something and not what it is: where the mark
lies on the picture's own drawing, the plate stays byte for byte.

Looked at in a batch and left as they are:

<!-- left -->
- Black Redstart (29): what the check counts are crayon dashes of the trunk's own stippled base
- Eurasian Curlew (508): what the check counts are the hair-thin tips of the picture's own pale grass blades
- Gould's Finch (289): what the check counts are the grass's own stem pieces and the fragments the cut left of its pale seed heads
- Lesser Whitethroat (160): what the check counts are the stamens, sepals and bud stalks of the cherry branch's white blossoms
- Loggerhead Shrike (164): what the check counts are pieces of the vine's own thin stem and tendrils
- Western Meadowlark (240): not examined: its scan is under a licence that asks for credit, and no such plate was edited after the cut when the batch was gone through
<!-- /left -->

Faulted and not mended, because the tool cannot make the edit cleanly, because the edit would leave
something that shows more than the fault, or because a verifier sent the edit back twice; each is in
the pack as it was:

<!-- not mended -->
- Australian Magpie (267): a scale fraction of the print, "2/3", stands in the painted wash beside the feet, closed in by the feet, the leaves and the branch; taking it away leaves a see-through oval of about 8 by 16 pixels of the card in the wash, which shows more than the fraction does, and the credit would say "background removed" under a wash that still stands
- Dovekie (477): the lowest patch of the rock ends in a straight cut of 27 pixels of the card, which a fade would mend; the tool takes no picture with a red check, and the lettering check counts seven ink dabs that are the rock's own drawing
- Northern Cardinal (175): the lower branch's right end is a straight cut of the plate's own vignette, 15 pixels of the card tall, which a fade would mend; the tool takes no picture with a red check, and the check of a fade's width reads the upper twig's own pointed tip, which lies at the same edge
- South Island Robin (341): a block of the scan's paper with another bird's caption stands under the picture, and the birds stand in a painted scene that fills the block; a cut that leaves the caption out ends in a hard straight edge at the foot, and what would mend that needs the bird's outline, which the scan's own edge cuts at the tail's tip
<!-- /not mended -->

Neither kind has an `edit`, and the file of each is the picture the cutter makes;
`test/plate-style.test.mjs` holds the two lists to that.
<!-- /the plates the checks flag -->

A plate that is edited and then held back keeps its `edit` with its record. The import takes its
picture out of the pack, and to bring it back the folder has to hold the edited picture, which is
the one the record pins for the pack.

## Painted scenes

In some books the bird does not stand on bare paper. The plate is painted to its edges, or the
bird stands before a wash of sky or water: Audubon's water birds, Gould's later folios, Buller's
*History of the Birds of New Zealand*, *The Book of Birds*. The cutter tells a drawing from its
paper, so the plain cut of such a plate keeps the scene as a block with the bird in it. The search
of the books at the Internet Archive found 90 plates of that kind, and `scenes` in `decisions.json`
has a row for each, by its leaf, with what became of it.

<!-- scenes -->
Of the 90, 20 are in the pack with the scene left out (`"state": "in"`, with the batch it came in with),
4 were cut with the scene left out and are not in the pack yet (`"state": "waits"`), and
66 are not shown (`"state": "skipped"`, with `why`):

- 12 are not shown because the bird has a plate already: 11 were not cut, and 1 was cut with its
  scene left out and waited when the bird's plate came into the pack from another source (the Ruddy
  Turnstone's leaf of *The Birds of Australia*). Its row says what the cut had left out and lost.
- 25 were not cut because of what was known of the plate before any cutting: the name of the bird
  was read on no picture of the plate, the plate shows several species, a subspecies or one picture
  for two species, the bird is not whole on the plate, or no ground could be read for it. The row
  says which.
- 1 was not cut because no credit can be written for it.
- 28 were cut and are not shown, because the bird cannot be taken out of its painted scene whole:
  a white bird whose colour is the sky's or the paper's, a part of the bird that has no drawn outline
  toward the scene, a scene of the bird's own colours right behind it. Each row says what was seen.
<!-- /scenes -->

`test/plates.test.mjs` holds the sentence between those two marks to the list: its first number to the
search's rows, its three counts to the rows by their `state` and to that sum, and each line under it
to the rows that are not shown for its reason, by the words such a row begins with.

**A plate can join the list** (answered on 11 December 2026). The 90 rows are the search's, of 89
leaves. A plate whose painted scene the cutter leaves out and whose leaf the search did not list
gets a row of its own: its card, its bird, its `leaf` (the address of the record's `scan.page`),
`"state": "in"`, its `batch`, and after the batch `later`, one sentence on how the leaf came to
the list. Such a row brings its plate in like any other; it is never one that waits or was
skipped, and it is of a leaf no other row has. `test/plates.test.mjs` types the search's two
numbers once and counts the rows that were listed later from the list. A row of the search can
also go from `waits` to `in`, with its batch, when its cut has been looked at.

**An edit can take a scene away where the cutter cannot** (answered on 12 December 2026). A row
that was `skipped` because the bird cannot be taken out of its painted scene whole goes to `in`,
with its batch, when the plate comes in edited after the plain cut, by the bird's mask ("A
painted scene that an edit took away", below). The cut left nothing out there, so the record
of such a plate does not say `scene`.

A plate that waits passed the same look as the plates that are in ("Every cut was judged against its scan", below),
and something on its cut is to be seen by the site's owner before it is shown: its row says what, under
`why`, and holds under `cut` the settings the cutter makes that picture with from the leaf. Such a plate
is not in the pack and has no picture in it; a record of its leaf with the plain cut, which the
California Scrub-Jay had until its cut came into the pack and none of
them has today, is held back. To bring one in, its record is written with `scene` and the
row's settings, its row becomes `in`, and the import is run with the folder that holds the picture.

**How such a plate is cut.** By `cut-plate.py`, with settings chosen for the plate and written into
its record's `cut`, and by nothing else: no other program touches the picture and no model of any
kind is involved. What the settings can do:

- `box` leaves out what a straight line can leave out: the far end of a branch, a second bird, the
  rest of a page that holds four pictures.
- `wash` names places in a painted sky, water or mist. Such a wash is the paper tinted, so its
  colours lie on the line between the paper's colour and the wash's own; what is drawn in a colour
  within `washTolerance` of that line is left out like the paper. No colour is changed: a pixel
  of the scan is kept or it is not, and the edge of what is kept is soft, as on every plate (step
  4 of the cutter). A pale part of the bird whose colour lies that close to the line goes with the
  wash, unless `white` names it.
- `white` names places in a pale part of the bird that would go with the paper or with the wash:
  the area there that the drawing closes in is kept as picture.
- `leaveOut` names small rectangles of the page whose drawing is left out like the paper. It is
  for what stands among what is kept and that the rules for small pieces cannot tell from a leaf: a
  mark of the print (a figure number of the caption that stands in the grass, the painter's
  initials beside the perch, a signature), or a piece of the scene that the wash step left (birds
  of a far flock, a streak of far water, a far shore). A rectangle can lie a pixel or two from the
  bird and is never over a part of it; where it crosses ground that is kept it leaves a straight
  edge. The import takes it only in a record that says `scene`. What the rectangles of a cut hold
  is said plate by plate: in the plate's row of `scenes` while the plate waits, and below once it
  is in the pack.
- `threshold`, `minArea` and `holeArea`, the cutter's three numbers, as for any plate.

What is left is the bird with its perch or the patch of ground it stands on. Where a bird is drawn
among the leaves of its bush or the grass of its bank, those are its perch and stay. That is the
cut. A scene that does not come away from its bird this way may stay inside an oval, by an edit
after the cut ("The edit", above; answered on 12 December 2026).

<!-- rectangles -->
Four plates of the pack have a rectangle left out, and each has its row here. Three of the four cuts that wait have one too, and the
row of each (`scenes` in `decisions.json`) says what its rectangles are left out for. When such a plate comes into the pack, it gets
a row here: `test/plates.test.mjs` fails on a record whose cut leaves a rectangle out and that has none.

| bird (card) | what each rectangle holds |
|---|---|
| California Scrub-Jay (583) | the painter's three initials in the paint, beside the twig the jay stands on: the three rectangles lie side by side over them |
| Northern Bobwhite (174) | one rectangle: the painter's three initials in the paint, in the ground under the tail |
| Plains-Wanderer (325) | one rectangle: a line of handwriting in the lower edge of the ground, under the forward bird |
| Purple Heron (415) | one rectangle: the signature written into the water at the left (Edwd Lear del.) |
<!-- /rectangles -->

**Every cut was judged against its scan** a second time, apart from the choosing of its settings,
at the scan's size and at the card's, on white and on a dark ground, by one list:

1. The whole bird is there: bill, feet, tail tips, crest, with no part cut off by an edge. A part
   that is white or pale on the plate can be see-through or thinned, where its colour is the
   paper's or lies between the paper's and the wash's: it has to lie inside the bird's outline and
   read as the bird's white on the site's white ground ("The cut", above, names those plates).
2. No sky, and no scene beyond a perch or a patch of ground: no veil or grains of a wash, no block
   of landscape.
3. No rim of paper colour or of the scene's colour round the bird.
4. No kept pixel has another colour than the scan's. This one is measured (below), on the pixels
   that are kept whole.
5. At the size of a card in the list it reads as the card's bird.
6. No caption, plate number, signature or frame line, and no animal of another kind.
7. The box round what is kept is the box of the bird and its perch, within a few pixels: a card's
   page frames the plate by that box ("The frame on a card's page", below), and a speck left far
   from the bird would make the bird small in its frame.

A plate whose first cut failed was cut once more with what was seen at hand. A plate whose
second cut failed, or for which no setting of the cutter does it, is not shown: its row says
`skipped`, and `why` says what was seen. Nothing is repaired by hand. One plate that waited and is in the
pack now had a third cut: the California Scrub-Jay's second cut was given up because the painter's initials
beside the twig could not be left out, and it was cut again once the cutter had `leaveOut`.

**The edit is said.** A plate cut this way is not the plate as it was printed, so its record says
`"scene": "removed"`, and its credit says, under the artist, the work and the year, on the bird's page
and in the list of credits: "Edited for Wingsearch: painted scene removed." The import holds the
two lists to each other: a row of `scenes` that brings a plate in is refused unless the record of
that leaf says `scene`, and a record that says `scene`, or whose cut names a `wash`, is refused unless
`scenes` brings its plate in. (So is a cut that names a `leaveOut` in a record without `scene`.)

This is another thing than the `edit` of the section above, and a record keeps the two apart.
There a plate was changed after the cut, with a mask that marks the bird, and its credit says
what was done in a line after the line where the scan is from. Here the cutter itself left the
scene out, with the settings of the record's `cut`: no mask, no model, and nothing after the cut.

**A plate can have both** (answered on 11 December 2026): the cutter leaves its painted scene
out, and the plate is then edited after that cut, by the tool of "The edit" and under its rules.
Its record says `scene` and has an `edit`, whose `picture` is the pack's file, and its credit says
both: "Edited for Wingsearch: painted scene removed." under the artist's line, and after the line
where the scan is from "Edited for Wingsearch: " with what the edit did. Where its scan is under a
licence that asks for credit, the licence's line says both in its brackets, in the order they
were done: cut to the card, painted scene removed, and what the edit did. The import writes the
two into the credit, and `test/plates.test.mjs` holds a plate that says `scene` to one of two
things: without an `edit` its picture is the cutter's own, and with one the edit has the bird's
mask and the credit says what the edit did. Three plates of the pack have both (the Plains-Wanderer's, card 325, and the Purple Heron's, card 415: "The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below, and the California Scrub-Jay's, card 583: "The plates that came in after the answers: cards 216, 326 and 583", below): the cutter left the painted scene out, and the plate was edited after that cut; the record says each (`scene`, and `edit`).

**No kept pixel is changed, and that is measured.** The cutter scales what it keeps once, to
the card. For every plate that says `scene`, `cut-plate.py --check` scales the scan itself the same
way and compares: every pixel of the card that is kept whole has to have exactly the scan's colour
(`kept_as_scanned()` in the cutter). A pixel counts as kept whole when everything the resize reads
for it was kept. At an edge of what was kept the resize reads kept and left-out pixels together: a
pixel there is a mix of them by its nature, partly see-through at the soft edge, and is not
compared. For the 14 such plates of the pack, 374,552 of the 648,746 pixels the cards draw are kept
whole (57.7%; from 19.1% to 75.9% a plate: a cut of thin twigs, leaves and grass is edge nearly
everywhere, a cut with a block of ground is not), and none of them differs.
For three of them the card draws an edit of that cut (the Plains-Wanderer's, card 325, the Purple Heron's, card 415, and the California Scrub-Jay's, card 583):
the measure is of the cutter's own cut, which the record pins under `picture`, as it was before the edit. The file is then
written as a WebP of quality 80, like every picture of the pack, which is not lossless: the
comparison is of the picture before that step, and the step is the same for such a plate as for
any other.

**The measure does not say that the whole bird was kept.** What has the colour of the paper, or a
colour between the paper's and the wash's, is left out, and a white or pale part of a bird can have
such a colour: it is then see-through or thinned on the cut. That is what the look at each cut is
for, and "The cut", above, names the plates that are kept with such a part gone.

`test/plates.test.mjs` runs the cutter on a picture it draws (paper, an oval wash of sky, a strip
of ground, a dark bird with a paper-white belly) where numpy, pillow and scipy are installed: the
plain cut keeps the sky, the cut with the wash named does not, the belly is kept only where it is
named, a mark beside the bird is gone only where a rectangle leaves it out, no kept pixel differs
from the drawn one, and the same settings give the same bytes twice.

## The frame on a card's page

A picture of the pack is the card's picture box, 446 by 684 pixels, and the cutter lays the bird
into the part of that box the card leaves free: the bird is 355 pixels wide or 340 tall, never
more, and the rest of the file is transparent. The card paints the picture as it is. A card's page
shows the plate a second time, beside or under the card, and there it frames the bird and not the
whole picture: the frame has the shape of the box around the bird, with a margin, and the picture
is drawn larger than the frame, which cuts the empty part off. `src/app/page-plate/plate-frame.ts`
has the rule, and `CLAUDE.md` ("A bird's page") says why it is what it is.

```bash
node scripts/plates/plate-boxes.mjs            # measure every picture of the pack, write both files
node scripts/plates/plate-boxes.mjs --check    # measure, write nothing, fail if a file is not what was measured
```

It writes two files and changes nothing else. No picture is written, and none is redrawn,
recoloured or retouched: a picture is measured, nothing else. Run it again after a plate was
edited: an edited picture has another box.

| | |
|---|---|
| `src/assets/data/plate-boxes.json` | for every plate, by card id, the box around the pixels of its picture that are not fully transparent: left, top, width and height, in pixels of the picture. A pixel that is almost transparent counts: the edge of a cut is soft. The site fetches the file with the credits, for the first page of a visit that has a plate |
| `src/app/page-plate/plate-frames.json` | for every plate, in the order of the card ids, the height of its frame as one character: the character's code is the height in eightieths of the frame's width, from 40 (`(`, twice as wide as tall) to 122 (`z`, the last step under the picture's own shape). It is in the site's bundle, because the page has to draw the frame at its height before any file has arrived |

The height is the lowest step at which the bird, as wide as the frame less a margin of 5% of the
frame's width on each side, has that margin above and below it as well. The script has its own
copy of this rule, because it cannot read the page's TypeScript; `test/plate-boxes.test.mjs` holds
the two copies to each other and to both files, and reads every picture of the pack again, so a
number that is not its picture's fails `npm run test:data`.

The script needs Node and nothing else: no package, no browser, no request to anything. Which
pixels of a picture are drawn is read by `webp-alpha.mjs` from the file's own bytes. A plate's
file is what Pillow writes for a picture with transparency: the colours as lossy data, and beside
them, in a chunk of its own, the alpha, stored without loss as an image in WebP's lossless format.
`webp-alpha.mjs` is a reader of that chunk and of the lossless format, written to the format's
specification (RFC 9649); it reads no colour of a lossy picture. What it was tried on when it was
written, each time against what ImageMagick (libwebp 1.2.4) reads from the same file, pixel for
pixel:

- every picture of the pack, which are all of one kind (the alpha compressed, no filter);
- 139 pictures made for the trial from five plates and from ImageMagick's built-in patterns:
  the alpha stored plainly and compressed, at two qualities; lossless files at three efforts and
  three qualities, with every transform the format has, with a colour cache and with several
  sets of codes; alphas of two, four and twelve levels; pictures of one pixel; and a lossy
  picture without alpha, every pixel of which is drawn;
- twelve files whose alpha was written by hand with each of the format's three filters, which
  no encoder at hand would choose.

Those pictures are not in the repository. What holds the reader in CI is `test/plate-boxes.test.mjs`
(every picture of the pack against the committed boxes, and the three filters on a few bytes the
test puts together) and `e2e/plate-frame.spec.ts`, where a browser reads every picture of a build
and has to find the same box: a picture the reader reads wrongly fails there.

## The larger picture on a card's page

A picture of the pack is made for the card: the bird is 355 pixels wide or 340 tall in it, never
more. A card's page draws that bird again, in a frame of its own, up to 322 CSS pixels wide on a
phone 390 wide (the frame is 358, the bird nine tenths of it). A phone has two or three device
pixels to a CSS pixel, so the page drew the bird from a half or a third of the pixels the screen
has, and the plate looked soft beside the text. So a plate can have a second file,
`src/assets/cards/birds-plates/large/<id>.webp`, which only a card's page asks for, and only on a
screen with one and a half device pixels to a CSS pixel or more.

522 of the 657 plates have a larger picture: 522 from the scan's own pixels and none
enlarged by an upscaler. 135 keep the card's picture: 9 because the scan has hardly more of the
bird than the card's picture shows, and an enlarged picture of it did not pass the checks below,
and 119 that were edited after the cut and have no larger picture of their edit
(165 of the 284 plates that were edited after the cut have the larger picture of their edit: "An
edited plate has the larger picture of its edit", below).
One had a larger picture that was taken out of the pack again when it was looked at (card 174: "The
larger pictures that were looked at after their plates came in on the answer of 12 December 2026:
cards 151, 174 and 220", below).
The other 6 came into the pack after the larger pictures were made and have none yet (cards
65, 99, 627, 656, 665 and 673): their pages draw the card's picture on every screen.
Together the larger pictures are 37.8 MB (the card's pictures are 17.6 MB); the mean is 72 kB and
the largest 220 kB. A visitor is sent one only on the page of its bird.

**What the file is.** The bird's box alone: the cut-out `cut-plate.py` makes for the card, from the
same scan with the record's same settings, before it is laid into the card's picture box. It has
no card-shaped canvas around it, because the page cuts the empty part of the card's picture off
anyway and knows from `plate-boxes.json` where the bird lies in its frame. The cut-out is fitted
into `PAGE_BOX`, 644 by 1020 pixels: twice what a phone 390 pixels wide draws of a bird, which is
what such a phone shows at two device pixels to a CSS pixel. **It is never made larger than the
scan has it**: where the bird is smaller than that box in the scan, the file is the cut-out at the
scan's own pixels. Where the scan has more, it is made smaller with the resize every picture here
is made with (Pillow's Lanczos), and nothing else is done to it: no sharpening, no change of
colour. It is written as WebP at the quality of its kind (`quality()` in `cut-plate.py`):
`LARGE_QUALITY`, 45, where it was made smaller, and `WHOLE_QUALITY`, 70, where it has the scan's
pixels as they are (the card's pictures are written at 80). A plate whose painted scene the cutter
left out ("Painted scenes", above) is cut with the same settings for both files, so the scene is
left out of its larger picture as it is left out of its card's: ten of the 11 such plates of the
pack that were not edited after the cut have one; the Northern Bobwhite's plate (card 174) had one
that was taken out of the pack again when it was looked at ("The larger pictures that were looked at
after their plates came in on the answer of 12 December 2026: cards 151, 174 and 220", below). The California Scrub-Jay's (card 583), the Plains-Wanderer's
(card 325) and the Purple Heron's (card 415) were edited after the cut as well, and their larger
pictures are those of their edits.

**An edited plate has the larger picture of its edit.** What the card shows of a plate that was
edited after the cut ("The edit", above) is the edit's picture, `edit.picture`. The cutter's cut-out
alone is that plate as it was before the edit, with its painted scene, its frame or the hard edge of
its perch, so it is no larger picture of what the card shows, and `cut-plate.py --check` fails on a
record that pins it. The larger picture of such a plate is written by the tool that made the edit
(`style/plate_style.py large`; [style/README.md](style/README.md) has a section on it): from the
same scan, with the same operations and the same pinned masks, as one edit at the scan's size, whose
last step scales a part of the plate to the page's size where `to_card()` scales it to the card. No
model runs, nothing is sharpened, nothing is painted, and a fade covers the same part of the plate
in both files. **The picture holds exactly the part of the plate that the card's picture shows**,
which is the box `plate-boxes.json` has for the card, because that box is where the page lays it:
made as small as the card's picture and laid into that box, no larger picture of an edited plate is
more than 0.229 of a card's pixel from the card's own at an edge. (Everything the edit keeps of
the scan can be some rows or columns more than that, where the end of a fade or a faint edge leaves
no pixel in the card's picture, and a picture of all of it would have lain up to 3.497 pixels of
the card off.) Its size is the pack's
rule, as for every plate (`PAGE_BOX`, a scale of 1 at the most, `WORTH`), and its quality is
`quality()`'s. The record pins it under `large`, beside the `edit` and not in it.

Of the 284 plates that were edited, 16 have a scan that gives no larger picture worth its file (cards
157, 219, 254, 310, 321, 448, 480, 492, 496, 523, 562, 574, 658, 668, 706 and 2007), and they keep the card's picture. A larger picture shows a
fault of a mask's edge two to three times as large as the card does, so **each of the other 268 was
looked at before it came into the pack**, by a reader who had not made it (a fresh run of a language
model that was given the pictures and the questions and nothing else): the larger picture as a phone
with three device pixels to a CSS pixel draws it, on the frame's white and on a dark ground, beside
the card's picture drawn the same way and beside the scan, and closer at the outermost points of
what is kept, at every stretch where a mask's outline runs along its prompt box, at the seams
between two masks and at every foot. The reader said of each whether the bird is whole, and whether
there is a rim of the scene that was taken away, a step or a straight line along a mask, a
see-through crack, paper of the scan left in a gap, or anything else the card's picture does not
show. Two of them (cards 151 and 220) were looked at so on 12 December 2026, the day they came in,
after they had come in ("The larger pictures that were looked at after their plates came in on the
answer of 12 December 2026: cards 151, 174 and 220", below). A picture with a fault that shows on white at that size is not in the pack, also where the
card's picture has the same fault smaller, which is the usual case: the look kept 103 out (cards 2,
4, 12, 14, 30, 32, 33, 34, 40, 47, 49, 64, 77, 79, 81, 83, 89, 92, 93, 96, 132, 136, 141, 144, 146,
148, 161, 167, 172, 173, 179, 188, 192, 194, 199, 201, 203, 205, 206, 239, 242, 245, 248, 255, 271,
277, 282, 292, 308, 313, 334, 337, 347, 348, 357, 359, 369, 371, 373, 380, 383, 393, 402, 413, 418,
422, 425, 426, 428, 432, 434, 444, 453, 463, 466, 471, 473, 484, 487, 488, 497, 507, 539, 546, 551,
553, 564, 567, 580, 582, 592, 599, 615, 618, 634, 642, 667, 675, 681, 2010, 2015, 2032 and 2036). Their pages draw the card's picture on
every screen, as they did. No mask, no operation and no prompt was changed for a larger picture.
`test/plates-large.test.mjs` names those plates and fails on a larger picture of one of them: such a
picture comes back only by a change of that list, which is to say with a new look, after its edit
was mended. A pass that its reader doubted was looked at once more by a second such reader, and a
finding by either kept the picture out. Five of the 103 (cards 313, 402, 432, 484 and 618) were not looked at at that size: each came into the pack with a fault that its own row of the
table of edited plates names, a larger picture shows such a fault larger, and none was made for the pack
("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below). Three of the 103 passed both looks and are out all the same
(cards 144, 357 and 434): a look named a piece of the scene, or what is left of a part of the bird
that the cut took for paper, that stands free on white beside what shows of the bird (under the
Wrybill's tail, a row of cream dashes where the white of the tail's edge and of the underside is
see-through). It is no ground to keep such a picture that the card's picture has the same piece
smaller, or that the piece is the bird's own. In the larger pictures that are in the pack, what
stands free on white is the plate's own drawing of a perch or of a scene that the edit kept (the
petals round the Shining Sunbeam's flower, the needles of the Pine Grosbeak's pine, the twigs behind
the Coal Tit), or lies inside the bird, with the bird on every side of it (the lines of the Black
Swan's white wing feathers).

A plate has a larger picture only where it is worth a second file: where it is at least a quarter
wider (`WORTH`, 1.25) than the bird is in the card's picture.

**Why these qualities.** The larger pictures were to stay under 40 MB together, and
`test/plates-large.test.mjs` fails above that. Written at quality 80, as the card's pictures are,
the 456 larger pictures that the scans' own pixels gave when this was weighed are 50.6 MB (eighteen
plates came later, one hundred and seventeen were edited and lost theirs, one hundred and sixty-five edited plates
have the larger picture of their edit, and the pack has 522). Two ways lead under 40, fewer pixels or
a lower quality, and at about the same bytes the lower quality is closer to the scan on a phone's
screen. That was measured on the 23 plates whose scan has at least one and a half times the box:
each file was drawn at the size a phone 390 wide draws it, at two and at three device pixels to a
CSS pixel, and compared with the scan's cut-out drawn the same way. The full size at quality 55
(79.9 kB a plate) came to 34.95 dB at two device pixels and 30.10 dB at three; seven eighths of the
size at quality 80 (81.7 kB) to 34.18 and 29.89.

Which quality was then weighed on all 456 pictures, for the two kinds apart: the 340 that were
made smaller, and the 116 that have the scan's pixels as they are, which have the fewest pixels and
which a screen enlarges the most. Each picture was drawn as a phone 390 wide draws it at three
device pixels and compared with the scan's cut-out drawn the same way; "brightness" is the mean
difference of 255, over all 456, and the card's picture, which the page drew before, is 13.86 from
the scan by that measure. The last column counts the pictures that are farther from the scan in
colour than the card's picture is.

| made smaller | as they are | together | brightness | farther in colour |
|---|---|---|---|---|
| 80 | 80 | 50.6 MB | 6.36 | 1 |
| 55 | 80 | 41.7 MB | 7.22 | 1 |
| 50 | 70 | 39.7 MB | 7.64 | 11 |
| 45 | 80 | 39.7 MB | 7.52 | 23 |
| 50 | 60 | 39.3 MB | 7.77 | 25 |
| **45** | **70** | **38.7 MB** | **7.80** | **27** |
| 40 | 80 | 38.3 MB | 7.77 | 53 |
| 45 | 55 | 38.1 MB | 8.00 | 48 |

45 and 70 is the pair that was taken, because it leaves room for later plates and for pictures an
upscaler enlarges (below; sixteen such pictures, which the pack had for a time, added 1.1 MB);
the pairs under 40 MB differ by little. With the eighteen plates that came later, without the cutter's
pictures of the one hundred and seventeen that were edited after the cut, and with the one hundred and sixty-five larger
pictures of edited plates, the pack's larger pictures are 37.8 MB. At these qualities no picture of the 456 is
farther from the scan in brightness than the card's picture is, and the 27 that are farther in
colour are so by 0.03 of 255 in the middle and 0.08 at the most. What staying under 40 MB gives up
is the second row: 7.22 where the pack has 7.80, and at two device pixels 4.95 where it has 5.71.

**When the 40 MB are full.** A larger picture is about 72 kB, so the pack has room for about thirty-one more.
A plate needs no larger picture: without one its page draws the card's picture, as every page did
before. So when a new plate's larger picture would take the pack past 40 MB, leave it out (no
`--large`, no `large` in the record) until the bound is raised or the qualities are lowered for
every picture, which is a decision for the site's owner and not for an import.

**The record.** A plate's record pins its larger picture under `large`, as it pins the card's
picture under `picture`:

```json
"large": {"size": [644, 408], "bytes": 55798, "sha256": "4ed87e846826fc8191886976825b000ecfef829e736a449066a18fdc30ba08d3", "scan": [791, 501]}
```

`size` is the picture's width and height, `scan` the width and height of the bird's box in the
scan. The import refuses a picture in `large/` without such an entry, an entry without its picture,
a picture that is not the file the entry pins, a `size` that is more than `scan` (a scale above 1),
and a `size` that is not what the rule gives for that `scan`. `cut-plate.py --check` cuts every
larger picture again from its scan and compares it with the entry, as it does for the card's
picture. `test/plates-large.test.mjs` holds all of it in `npm run test:data`. A plate that is held
back has no larger picture in the pack and no `large` in its record; when it is brought back, it
gets one as a new plate does.

Of a plate that was edited after the cut, `scan` is the size of the part of the scan that the
card's picture shows, and the entry is the edit tool's (`style/plate_style.py large --pin`). The
import holds such an entry as it holds any other: the file, its bytes, its SHA-256, a scale of 1 at
most and the size the rule gives for `scan`; it refuses an upscaler's name on it. It reads no scan,
so it cannot tell whether the pinned picture is the edit's: an entry of the right size that pins
other bytes passes it. `style/plate_style.py check --scans <folder>` is what holds that: it makes
every larger picture of an edited plate again from the scan, the operations and the masks, byte for
byte, and fails on one that differs, on a pinned size or `scan` that the rule does not give for the
part the card shows, on a larger picture of a plate whose scan gives none worth its file, and on a
file in `large/` that no record pins. `cut-plate.py --check` cuts no larger picture of an edited
plate; it fails where such an entry pins the cutter's own cut-out, which is the plate before its
edit, and where it names an upscaler.

**How a later plate gets one**, shown on the American Oystercatcher (card 9), which was cut with
no settings. The cutter writes it with the card's picture, from the same scan and with whatever
settings the record's `cut` has (a `--box`, a `--wash`):

```bash
scripts/plates/cut-plate.py <the scan> <folder>/9.webp --large <folder>/large/9.webp
```

It prints the entry for the record:

```
"large": {"size": [644, 408], "bytes": 55798, "sha256": "4ed87e846826fc8191886976825b000ecfef829e736a449066a18fdc30ba08d3", "scan": [791, 501]}
```

Put that line into the plate's record, after `"picture"`, and run the import with the folder
(`import-plates.py --pictures <folder>`): it takes `<folder>/large/9.webp` into the pack with the
card's picture, and the credit of the plate in `plates.json` then says `"large": "scan"`, which is
how the page knows that there is one. Then `node scripts/plates/plate-boxes.mjs`, as for every new
picture. Where the scan has too little, the cutter says so and writes no larger picture (the Great
Crested Grebe's scan, card 134, has the bird at 318 by 258 pixels, fewer than the card's picture
shows); where it has less than `UPSCALE_BELOW` of the box, it names the next script.

### Where the scan is small: an upscaler

Some scans are small: the bird has fewer pixels in them than a phone draws, and a larger picture of
the scan's own pixels is then still drawn enlarged, or is not worth a file at all. Where the scan
has less than two thirds of `PAGE_BOX` (`UPSCALE_BELOW`, 0.67), or too little for a larger picture
of its own (`WORTH`), `upscale-plate.py` may enlarge the cut-out with a network that was trained to
enlarge photographs. 52 plates of the pack were of that kind when an enlarged picture was made of each. **None of them has such a picture
today**: every one that was made failed one of the checks below, the last sixteen at a closer look
("What was kept out"). The script, the rule and the credit's line are here for an upscaler that
passes them. **It would be the one place in the pack where a picture holds pixels that are not the
scan's**, so such a picture says so wherever it is drawn (the credit under it on the bird's page,
and its row in the list of credits: "Upscaled for Wingsearch"), it is only ever the larger picture
of a card's page (the card, the list and the puzzle show the card's picture, which is the scan's
pixels), and what the script may do is narrow.

**What goes in and what comes out.** In: the cut-out at the scan's own pixels, with the paper
around the bird as the scan has it. Nothing else: no text, no second picture, no setting that says
what the picture shows. Out: the same picture with twice as many pixels each way, made smaller with
the cutter's resize where that is more than `PAGE_BOX`, and written as WebP at quality 80
(`ENLARGED_QUALITY`), as the card's pictures are: it is looked at before it is taken, and what was
looked at is the file. Never more than twice the scan.

**Three things hold every such picture**, and a plate that fails one has no enlarged picture:

1. *Made small again it is its cut.* The picture is made as small as the cut-out was (Lanczos)
   and compared with the cut-out, over the pixels the cut keeps whole, by the mean difference of
   the colour values (0 to 255). A picture that was resized and written as WebP is never its cut
   exactly, because the grain of the paper goes, so the number stands beside the same number of
   the cut-out enlarged plainly and written the same way (`small_again()` in `cut-plate.py`).
   `mean` is the picture's difference as a share of the plain enlargement's, and has to be
   0.9 or less; `worst` is the most by which a block of 8 by 8 pixels is farther from
   the cut than the same block of the plain enlargement, and has to be 4.0 or less
   (`SMALL_AGAIN`). A network that repaints a picture is farther from the cut than the plain enlargement is, in the mean and
   most of all in single blocks; the table under these three points has what the bounds were set on.
   The numbers of each plate are in its record (`large.upscaled.small`). `cut-plate.py --check`
   holds the file to them without the network, by its SHA-256 and by measuring it again; the
   import and `test/plates-large.test.mjs` hold the file by its SHA-256 and the record's numbers
   to the bounds.
2. *The outline is the cutter's.* The transparency of the picture is the cut's own mask at the
   larger size, resized as every picture here is (`outline()` in `cut-plate.py`), and where the mask
   says "nothing" the picture holds nothing. The check compares the file's alpha with it, pixel for
   pixel.
3. *A look.* Every enlarged picture is looked at beside its cut-out by two readers who know
   nothing of each other and are given the two pictures and one question: was anything added,
   repainted or changed in kind (an eye, a bill, the feet, a feather pattern turned into another
   texture, lettering made into other letters, a halo along an edge, the seam of a tile)? A finding
   of any size by any reader keeps a picture out, and so does a place that both readers passed and
   both named as one they could not vouch for. **It is the check that kept every picture out
   that the numbers had passed**, all 49. What it finds is the grain of the print (the stipple of a
   lithograph, the dots of a halftone), which in the cut-out is a checker of pixels without a
   direction, drawn as hatching, as regular bars, as a net or as worm-like lines; a line one pixel
   wide drawn as a bundle of fine lines; eyes drawn as rings, and the unreadable remains of a
   caption as letters. Made small again all of that is the grain once more, which is why the first
   check cannot see it.
   **The look has to be close.** The first one showed each picture whole, on white and on a dark
   ground, and in six parts at twice the size. It kept 33 pictures out and passed 16, which were in
   the pack for a time. At twice the size a checker of single pixels and fine hatching look alike:
   a later look at those sixteen at eight times, pixel for pixel, found the same change in every
   one of them, and they were taken out. So a look has to be made at eight times the size, the
   cut-out as blocks beside the enlarged picture, at the places where the enlarged picture has the
   most fine texture that the cut-out lacks and that is not an edge (the closer look had three
   such places of thirteen pictures and twelve of the other three: nine by the share of fine
   texture that was added, three by its amount). The whole picture and its parts at twice the size
   are for what such places miss, and are not enough alone. The script that picked the places and
   drew them is not in this repository. The readers were not people: each was a fresh run of a
   language model that was given nothing but the pictures and the question. No person has looked
   at an enlarged picture.

And it has to help: an enlarged picture is taken only where its edges are at least `HELPS`
(1.25) times as strong as those of the cut-out enlarged plainly, which is what a browser
does with the scan's own pixels. The bounds and this number were set on
eight plates with small scans (cards 54, 123, 134, 246, 310, 328, 369 and 550), whole, written as
the pack writes an enlarged picture: with the network that was taken, with three that were not, and
with the cut-out made twice as large plainly before it was fitted to the page.

| | `mean` | `worst` | edges |
|---|---|---|---|
| the cut-out made twice as large plainly | 1.00 to 1.08 | 0.82 to 2.30 | 0.94 to 1.01 |
| Swin2SR, classical, twice (taken) | 0.66 to 0.79 | 0.15 to 1.81 | 1.41 to 1.76 |
| SwinIR, real-world, twice, PSNR | 1.03 to 1.47 | 2.23 to 7.88 | 0.90 to 1.09 |
| Real-ESRNet, four times | 1.16 to 1.63 | 3.49 to 11.93 | 0.75 to 0.97 |
| Real-ESRGAN, twice | 1.98 to 2.31 | 10.11 to 25.66 | 0.68 to 1.12 |

`edges` is the measure of `HELPS`. A bound of 0.9 keeps the three others out on all eight plates, and
4.0 is above the worst block of the plain enlargement itself. The networks that were trained on worn
photographs reach 1.12 in `edges` at the most, because they smooth the grain of the print away.

**What was kept out.** Of the 52 plates, none has an enlarged picture.
2 failed the first check in one block each (cards 487 and 573: 4.94 and 4.08, where the network
drew the fine parallel lines of a feather harder than the scan has them), 1 was not clearly sharper
(card 236: 1.2), the first look kept 33 out (cards 40, 54, 63, 67, 72, 97, 115, 130, 134, 146, 157, 161, 175, 200, 201, 221, 225, 234, 246, 310, 328, 358, 369, 454, 473, 480, 506, 521, 550, 574, 580, 591 and 593),
and the closer look the 16 that the first had passed (cards 7, 28, 44, 69, 73, 105, 123, 153, 183, 189, 254, 257, 279, 476, 496 and 518:
thirteen by one reader at three places each, and cards 28, 476 and 518 by two more readers at twelve).
Of the 52, 29 have a larger picture of the scan's own pixels and 23 keep the card's picture.
`test/plates-large.test.mjs` names the 49 that a look kept out and fails on an enlarged picture of
one of them: a picture of such a plate comes back only by a change of that list, with a new look.
No plate under a licence that asks for credit is enlarged, and the import refuses one that
is: such a credit says what this site changed and that nothing in it was drawn, and an enlarged
picture holds pixels that are no pixel of its source.

**A larger scan is the better way.** The scans of Wikimedia Commons that the pack pins are
renditions of a set width (for these 52 plates 500 or 960 pixels), and for each of them the
fetched file page says that the source's own file is larger: for 47 of them it has all the pixels
`PAGE_BOX` asks for. A plate whose scan is fetched again at a larger width (a new row of
`fetched.tsv`, the record's hashes and its cut made again) gets a larger picture of real pixels,
and needs no upscaler.

**The network** is Swin2SR, the model its authors trained for "classical image super-resolution"
by a factor of two: to give back a photograph that was made half as large, as close to it as it
can. It was chosen on a sample of twelve plates against six other weight files of three projects:
each enlarged thirteen windows of 128 pixels from those plates, and what it gave was made as small as
the window again and compared with it. Swin2SR came closest (a mean difference of 1.59 of 255, and
6.0 in its worst block of 8 by 8 pixels), just before SwinIR's model of the same kind (1.63 and 6.1) and
well before the plain enlargement (2.49 and 10.8). The five that were trained on worn photographs, to
clean them or to look sharp (two of SwinIR, three of Real-ESRGAN), were farther from the window than the
plain enlargement is (4.2 to 7.1, and 11.7 to 22.6): they take the grain of the print for damage.
Where two were near, the one that changes less was taken.
It is not in this repository, and neither are its weights; the script asks no server for them.

| | |
|---|---|
| project | https://github.com/mv-lab/swin2sr |
| release | `v0.0.1` |
| weights | `Swin2SR_ClassicalSR_X2_64.pth`, SHA-256 `04834dbf863f00168ece32f9fc34ad1e3ad48ff1bf8098812573ed5810b59fa0` |
| network | `models/network_swin2sr.py` of the project's `main` branch, saved as `network_swin2sr.py`, SHA-256 `7c9cc4de2233870768003963556106bba59c69b42e6d324e5bcb44b3fa6fb6b1` |
| licence | Apache License 2.0: the project's `LICENSE` is that licence's text, and its README says "This project is released under the Apache 2.0 license." It also says that its code is based on Swin Transformer, KAIR, BasicSR and SwinIR, and that it was trained mainly on the DIV2K and Flickr2K datasets; the terms of those were not read. Neither the README nor the licence says anything else about the weights |

**How it is run.** The weights are read as numbers and nothing else (`torch.load` with
`weights_only=True`): a weight file can hold a program, and this way it is never run. The network
file is the project's own code and is run, so the script is run where it can reach no network,
under an empty network namespace:

```bash
python3 -m venv <env> && <env>/bin/pip install -r scripts/plates/requirements-upscale.txt
unshare -rn <env>/bin/python scripts/plates/upscale-plate.py --fetched <folder with the fetched files> \
    --model <folder with network_swin2sr.py and the weight file> [--only 134,369] [--out <folder>]
```

`requirements-upscale.txt` pins the cutter's three packages and PyTorch for a CPU (2.15.0); the
network file also imports three names of the package `timm`, which the script writes out itself
(a layer that does nothing outside training, a helper and an initialiser), so `timm` is not
installed. The script refuses a file whose SHA-256 is not the one above. For every plate it
enlarges it prints the entry for the record, which is the cutter's entry and, under `upscaled`,
the network, its release, the weight file with its SHA-256, the factor and the two numbers of the
first check:

```
"28": {"large": {"size": [644, 795], "bytes": 77560, "sha256": "dc23080794dac9d0f3caeeb344b32956b5e3052f8742bf1296d6a4268dd05189", "scan": [350, 432], "upscaled": {"by": "Swin2SR", "tag": "v0.0.1", "weights": "Swin2SR_ClassicalSR_X2_64.pth", "sha256": "04834dbf863f00168ece32f9fc34ad1e3ad48ff1bf8098812573ed5810b59fa0", "factor": 2, "small": {"mean": 0.78, "worst": 2.14}}}}
28 Bewick's Wren: 350 by 432 in the scan, 644 by 795 enlarged, edges 1.44 times the plain enlargement's, in 56 s
```

A plate takes between half a minute and three and a half minutes on eight threads of a busy desktop processor (29 to 209 seconds for the plates that were tried, 66 in the middle), and two runs of the script gave the same bytes for two plates. The import then says `"large": "upscaled"` in the plate's credit, and the site prints
"Upscaled for Wingsearch" with it. `cut-plate.py --check` cannot make such a picture again without
the network, so it holds it by what it is: the bytes the record pins, the cutter's outline, and
the two numbers measured again.

## Four answers of 11 December 2026

Four things kept a plate out of the pack that keep none out any more. Each was asked and
answered on 11 December 2026. Each is a form of the record, and the import, `check-fetched.py`
or `test/plates.test.mjs` refuses a record that should have the form and lacks it. No plate came
in with the rules themselves: the plates that were held back for the first three were still held
back then. Eleven of them came in afterwards (cards 322, 325 and 415: "The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below, and cards 302 and 374: "The plates that came in after the answers: cards 302 and 374", below, and card 113: "The plates that came in after the answers: cards 113, 354, 562 and 649", below, and cards 216, 326 and 583: "The plates that came in after the answers: cards 216, 326 and 583", below, and card 186: "The plates that came in after the answers: cards 186, 286, 312, 649 and 679", below, and card 500: "The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", below); the others wait for their plate.

**A file that was changed after the scan was made may be shown, and its record quotes what its
page says was changed.** The page of a file of Wikimedia Commons can say that the file is not the
scan as it was made: in the words of its file history's entry for the current version ("light
levels, colour balance"), or in its field "Other versions" ("Cropped and colour-corrected from BHL
original"). Such a plate was held back with those words. It may be in the pack, with the same
words in its record:

```json
"pageSays": { "versions": 2, "changed": { "words": "light levels, colour balance", "where": "file history" } }
"pageSays": { "changed": { "words": "Cropped and colour-corrected from BHL original", "where": "Other versions" } }
```

`where` is `"file history"` or `"Other versions"`. In the file history the words are those of the
entry for the current version, and the record says how many versions the file has (`versions`,
more than one). A bot's turn of the file is no change of the scan and is quoted as before
(`turned`); a record has one of the two and never both. The import refuses a quote without its
words or without its place, and a file history's quote without the number of versions.
`check-fetched.py` finds the words in that place of the fetched page, so the words of another
file's page, or of an older version's entry, are refused there. `test/plates.test.mjs` names
every plate whose page is known to say such a thing, with the words (`SAID_TO_BE_CHANGED`), and
fails on one of them that is neither held back with those words nor quotes them; it fails as
before on a plate found by the bird's name whose file has more than one version and that does
neither. **What a visitor of the repository should know of such a plate:** its page says that
the file was changed after the scan was made, and the record quotes what it says. Who changed it
was whoever put that version on Wikimedia Commons, before this site fetched the file. This site
changed nothing in it beyond what the plate's credit says: the cut to the card, and an edit
where the credit names one. The credit itself does not say that the file was changed: it links
the file's page, which does.

**A row of a file's embedded data that names a holder of a copyright holds no plate back.** Some
files carry rows of data that a camera or a scanning program wrote into them, and the file's
page lists them. A row can name a library, or a photographer of the scan, as the holder of a
copyright ("Copyright holder", "©2012"). Such a row is about the file. It holds no plate back,
a photographer's no more than a library's: the plate's own ground decides. A record quotes the
row as the page has it:

```json
"pageSays": { "embedded": { "Copyright holder": "©2012 A Photographer" } }
```

and the import takes such a record only on a ground that rests on the plate itself, which is
every ground of the pack but `cc0`: its artist's death, its year, its book. A record with such a
row that stands on a licence alone, or on its maker's waiver, is refused: there the row would be
the only word on who holds the rights in the picture. `check-fetched.py` finds every quoted row,
by its name and its words, in the table of embedded data on the fetched page. It also reads the
table the other way: a row of it that speaks of a copyright has to be a row the record quotes,
unless the plate is held back, so that the import's rule cannot be passed by leaving such a row
out of the record. Every such row of the pack's pages is quoted.

**A plate of a painted scene that was edited after the cut may come in, and a plate can join
the list of painted scenes.** Both are said under "Painted scenes", above: a record can say
`scene` and have an `edit`, with a credit that says both, and a row of `scenes` can be listed
later, for a leaf that the search did not list (`later`).

**A plate may show the female alone where its sheet has no other figure, and its credit says
so.** The pack takes a plate as its card's bird where it shows the bird as the card names it. A
sheet that shows the female alone may be the card's plate. Its record says so and quotes the
words it rests on, which have a word for the female, and the credit says it once, in one of two
ways. Where the sheet says so in its lettering, the record gives the plate's lettering, with its
word for the female, as the name the plate prints:

```json
"shows": "female",
"printedName": "Botaurus lentiginosus. Female",
"read": { "shows": [{ "on": "plate", "words": "Female." }], "printedName": [{ "on": "plate", "words": "Botaurus lentiginosus. Female" }] }
```

The credit then says it in the sentence it has for a plate's printed name, "The plate names this
bird Botaurus lentiginosus. Female.", under the plate and in the bird's row of the list. Where
the sheet letters no word for her, the record quotes a fetched page, by the field of the file's
own page or by the address of another page:

```json
"shows": "female",
"read": { "shows": [{ "field": "description", "words": "<the page's words that say that the plate shows the female>" }] }
```

The import then writes `"shows": "female"` into the plate's credit, and the credit has a sentence
of its own for it, after everything else it says of the ground and of the bird's name: "The plate
shows the female." It is a row of the translators' sheets that no language has translated, so
every other language shows it in English and says so. The import refuses `shows` without quoted
words, quoted words that have no word for the female ("female", "hen", the word's Latin, French,
German or Dutch form, or the sign ♀), a word other than `female`, on a sheet that letters the
word a `printedName` that does not hold it, and on a sheet that letters none a `printedName` that
has such a word, because the credit would then not say it or would say it of lettering that was
not read. The two plates of the pack that show another plumage than the card's picture brings to
mind (the note on cards 607 and 416, under "The cut") are as they were and have no such field: no
record that was in the pack was changed for this. The Barred Antshrike's sheet shows the female
alone and letters no word for her, and the Red Avadavat's sheet has two prints.

The first plate of the pack whose credit has the sentence "The plate shows the female." came in on 15 December 2026, the
Rifleman's (card 537): the page of its file names its figure of the card's bird as the female, the sheet
has no other figure of that bird, and the scan letters no word at all
("Three plates for birds whose first file was dropped, in the pack since 15 December 2026: cards 301, 307 and 537", below).

### The plates that came in after the answers: cards 302 and 374

Two plates came into the pack on 12 December 2026, after the answers this chapter tells of: the Kākāpō's (card 302) and the Common Tailorbird's (card 374).

**Two files of the first import whose page says that the file was changed after the scan was made** (card 302 and card 374). Such a plate was held back with its page's words, and the first answer (above) lets it be shown. Each record is the one the plate had while it was held back, and it now quotes under `pageSays.changed` what the page says was changed, in the page's words, with the place where the page says it: the file history's entry for the current version. One of them quotes besides, under `read.name`, the words of the page's description that tie the name the print is lettered with to the card's ("Orthotomus longicaudus = Orthotomus sutorius longicaudus" for the Common Tailorbird's). Their lines under `held` in `decisions.json` are gone. The file pages and the renditions are the ones `fetched.tsv` has pinned since the first import (the pages and the renditions fetched on 4 December 2026): nothing was fetched again for these plates. On those copies the file history, the field "Other versions" and the table of the file's embedded data were read: neither table has a row that speaks of a copyright or of terms of use.

Each plate went through the three steps of "The edit" (above) before it came in. Both were edited (the Kākāpō's and the Common Tailorbird's): the record keeps the pin of the plain cut and has the edit beside it, and the picture in the pack is the edited one.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Kākāpō (302) | The page: category "Strigops habroptila (illustrations)"; the credit is John Gerrard Keulemans · A History of the Birds of New Zealand · 1888. The file has three versions, and its file history says of the current one, of 22:15, 14 January 2007: "I've retouched the image a little.". The entry of the version before it says "(Levels corrected in Photoshop)", and the current one's entry has, round the quoted sentence, "The original version was undoubtedly printed on white paper." and a release of that contribution into the public domain; the record quotes the sentence about the change. The print: one picture with one caption of two lines under it, "THE KAKAPO OR OWL PARROT" and "STRIGOPS HABROPTILUS"; nothing else is lettered on the scan, no plate number and no line of who drew or printed it. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Common Tailorbird (374) | The page: Description "Orthotomus longicaudus = Orthotomus sutorius longicaudus"; category "Orthotomus sutorius (illustrations)"; the credit is John Gould and Henry Constantine Richter · The Birds of Asia · 1850–1883. The file has two versions, and its file history says of the current one, of 05:38, 23 September 2013: "Clean, rectify, crop". The print: one picture on a sheet; the title under the picture is "ORTHOTOMUS LONGICAUDUS."; under its corners two small lines, at the left one that names Gould and Richter as having drawn and lithographed it (its points are in doubt), at the right "Walter, Imp."; the pale lines of a text page show across the picture and are not readable. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

When these two came in, six more plates were held back for such a file (card 113, card 186, card 303, card 309, card 318 and card 326); this section brings none of them.

**What was not brought.** Two more plates were looked at with these and are not in the pack:

- the Great Curassow (card 629), which gets no record and no picture, [the plate](https://commons.wikimedia.org/wiki/File:Cuvier-58-Hocco_et_Hocco_%C3%A0_pierre.jpg): the print (plate 58 of Cuvier's Le règne animal, a file of Wikimedia Commons) is not in the pack, because nothing that can be quoted says what it shows. By its plumage the sheet's only figure of the card's bird is the hen (rufous, with a barred crest and no knob on the bill, where the cock is black), and a plate that shows the female alone may be the card's plate where its record quotes words that say so: the sheet's own lettering or a fetched page ("Four answers of 11 December 2026", above). This sheet letters the bird's name and no word for the female, and the file's page names the sheet's two birds and says nothing of age or sex, so the import refuses the record. The print can come in once a page is found that says that the plate shows the female

- the Laughing Kookaburra (card 303), [the plate](https://commons.wikimedia.org/wiki/File:Dacelo_gigantea_(D._novaeguineae),_Leach,_1815.jpg): the print (a file of the first import; its page calls it an illustration from The Zoological Miscellany 2, of 1815) stays held back with the line it had, and its record stays as it was. Its page says in the field "Other versions" that the file was changed ("Cropped and colour-corrected from BHL original"), and the first answer would let such a file be shown. But its credit would name William Elford Leach, whom the page's Author field gives, and the print's own small line under the picture names another as the one who drew, engraved and published the plate: where that name begins the line has a capital R, the name cannot be read letter for letter on this file, and no field of the page names anyone else. A credit names the one the plate prints as its maker, so the print can come in once that name is read, on a larger scan or on a page that gives it. Since 13 December 2026 the card's plate is another print, plate 663 of the Planches enluminées, which came into the pack on that day ("The print that became the Laughing Kookaburra's plate on 13 December 2026: card 303", below); this file is under `drop`.

### The plates that came in after the answers: cards 113, 354, 562 and 649

Four plates came into the pack on 12 December 2026, after the answers this chapter tells of: the Eurasian Magpie's (card 113), the White-Breasted Woodswallow's (card 354), the Ruddy Turnstone's (card 562) and the Marsh Seedeater's (card 649).

**One file of the first import whose page says that the file was changed after the scan was made** (card 113). Such a plate was held back with its page's words, and the first answer (above) lets it be shown. The record is the one the plate had while it was held back, and it now quotes under `pageSays.changed` what the page says was changed, in the page's words, with the place where the page says it: the file history's entry for the current version, or the field "Other versions". It quotes besides, under `read.name`, the words of the page's description that tie the name the print is lettered with to the card's ("Pica leucoptera = Pica pica leucoptera" for the Eurasian Magpie's). Its line under `held` in `decisions.json` is gone. The file pages and the renditions are the ones `fetched.tsv` has pinned since the first import (the pages and the renditions fetched on 4 December 2026): nothing was fetched again for this plate. On those copies the file history, the field "Other versions" and the table of the file's embedded data were read: the table has no row that speaks of a copyright or of terms of use.

The plate went through the three steps of "The edit" (above) before it came in. It was edited: the record keeps the pin of the plain cut and has the edit beside it, and the picture in the pack is the edited one.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Eurasian Magpie (113) | The page: Description "Pica leucoptera = Pica pica leucoptera"; category "Pica pica (illustrations)"; the credit is John Gould and Henry Constantine Richter · The Birds of Asia · 1850–1883. The file has two versions, and its file history says of the current one, of 23:38, 4 September 2022: "light levels, colour balance". The print: one picture on a page of a bound book; the title under the picture is "PICA LEUCOPTERA, Gould."; under its corners two small lines, at the left one that names Gould and Richter as having drawn and lithographed it (the points after the initials are in doubt), at the right "Walter & Cohn, Imp.". | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

Eight more plates have such a page (card 186, card 302, card 303, card 309, card 318, card 322, card 326 and card 374; card 322 and card 326 are files found by the bird's name, the others are of the first import); this section brings none of them, and the list of the plates that are held back, below, says which of them are out of the pack.

**Three plates found by the bird's name** (card 354, card 562 and card 649). Each is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for each: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file pages are in `fetched.tsv` as fetched on 9 December 2026 and the renditions as fetched on 4, 5 or 10 December 2026, each once; the table of the file's embedded data on each page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| White-Breasted Woodswallow (354) | The page: New Latin name "Artamus leucorynchus"; category "Artamus leucorynchus (illustrations)"; the credit is Paul Louis Oudart and Charles Étienne Pierre Motte · Iconographia Zoologica · 1825–1834. The print: a mount with a large print and a small clipping pasted over its upper left corner; the picture is cut from the large print. The large print: at the upper right "Pl. 144." under a line by hand; under the picture one printed line with a French name, "Le Langraien à croupion blanc," and a Latin one whose first word is "Artamus" and whose second ends in a letter in doubt; under it at the left a line that begins "P. Oudart del" and at the right one that ends "de C. Motte.". The clipping: a printed "2." and two names in pencil. At the mount's foot, by hand, a name that begins "Artamus" and a place between slanted strokes; at the lower right a number in pencil whose first figure is in doubt. | edited after the cut (background removed): the table of "The edit", above, has its row |
| Ruddy Turnstone (562) | The page: category "Arenaria interpres (illustrations)"; the credit is John James Audubon · The Birds of America · 1827–1838. The print: one print on a large sheet with wide margins, two birds in one landscape; above the picture at the left a number of the part and at the right the word "PLATE" with a number in Roman numerals whose end is not settled; under the picture three small lines in the middle, a title in script, a line of small capitals and a line of small italics, and at the left and right one very small line each; the scan is 960 px wide for the whole sheet, so the small lines are 3 to 5 px high and none of them can be read letter for letter. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Marsh Seedeater (649) | The page: Description "Spermophila palustris = Sporophila palustris , ' Marsh Seedeater'"; category "Sporophila palustris"; the credit is William Matthew Hart · Catalogue of the Birds in the British Museum · 1888. The print: a plate of a book, one picture with two birds on a plant; above the picture at the left a line that names the volume and at the right "Pl. II."; under the picture at the left "W. Hart del et lith.", at the right the printer's line, and in the middle the name in italics, "Spermophila .palustris.", with a point close before its second word. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

The White-Breasted Woodswallow's plate: it was cut and edited on 10 December 2026 with the plates of that day and was not brought in then, because a closer look had found three small places where the edit did not hold up: a see-through slit where the white feathers under the tail meet the tail, the branch's stump ending in hard steps in the larger picture, and the tail's soft rim cut by the edit. Each place was mended on 12 December 2026 with a change of its own, by the tool's operations alone, and the picture was looked at afresh after that.

The Ruddy Turnstone's plate: it was cut and edited on 10 December 2026 with the plates of that day and was not brought in then, for two things. A closer look had found the white of the flying bird's face and neck and of the standing bird's face see-through, where the cut had taken the cream ground of those feathers for paper; on 12 December 2026 the bird's own mask was let stand in two small regions round those parts, by the tool's operations alone, so that they are solid in the scan's own colours, and the picture was looked at afresh after that. And the list of painted scenes had a leaf of the same bird that waited already cut, a plate of Gould's *The Birds of Australia* at the Internet Archive, and a test of the pack lets no bird have a plate while a leaf of it waits: that row is now `skipped` for this plate, with what its cut had left out and lost, and the bird's other row, of a leaf of *The Birds of America* at the Internet Archive, was `skipped` before and is as it was.

The Marsh Seedeater's plate: it was cut and edited on 10 December 2026 with the plates of that day and was not brought in then: the small regions that cleared the scan's paper from the gaps between the birds and their plant took drawing with the paper, and the upper bird's white throat and breast, which the cut had taken for paper, were see-through. The plate was then cut again with a smaller number for the gaps that the cutter closes, and on 12 December 2026 four places were mended, each with a change of its own, by the tool's operations alone: three specks of the page's stain are taken out, the region between the stem and the two stalks under it no longer takes the red stalk's edge, and the white throat and breast are solid in the scan's own colours by the bird's own mask; the picture was looked at afresh after that.

**What was not brought.** One more plate was looked at with these and is not in the pack; its record stays held back, with its line under `held` as it was:

- the North Island Brown Kiwi (card 318), [the plate](https://commons.wikimedia.org/wiki/File:History_of_the_birds_of_NZ_1st_ed_p358-2_(cropped).jpg): the print (a file of Wikimedia Commons of the first import) is not in the pack, and what keeps it out is the picture. Its page says that the file was changed after the scan was made, which holds no plate back any more ("Four answers of 11 December 2026", above). But the cut keeps the print's whole painted scene, ferns, washes, a stream and its bank, with a straight cut at the bottom, and the scene cannot be taken away: the large bird's fan of about twenty hair-fine bristles round the bill is drawn over the ferns and the wash behind its head, the cutter keeps or drops them together with that wash, and no mask of the tool holds them (a run of the mask model followed one bristle that stands alone and gave fragments and wedges of wash for the others). Every edit the tool has would either keep a block of scene behind the head or take the bristles from the bird. The line under `held` still gives the reason it was written with, the changed file

### The plates that came in after the answers: cards 216, 326 and 583

Three plates came into the pack on 12 December 2026, after the answers this chapter tells of: the Savannah Sparrow's (card 216), the Princess Stephanie's Astrapia's (card 326) and the California Scrub-Jay's (card 583).

**One file found by the bird's name whose page says that the file was changed after the scan was made** (card 326). Such a plate was held back with its page's words, and the first answer (above) lets it be shown. The Princess Stephanie's Astrapia's file is told below with the files of that search ("More files found by the bird's name"): it was held back from the start, its plain cut of 7 December 2026 was never in the pack, and it comes in through an edit after that cut, as the files of that search that were cut later for an edit do (the same chapter, below). The record is the one the plate had while it was held back, and it now quotes under `pageSays.changed` what the page says was changed, in the page's words, with the place where the page says it: the file history's entry for the current version, or the field "Other versions". Its line under `held` in `decisions.json` is gone. The file page and the rendition are the ones `fetched.tsv` has pinned since they were first fetched (both fetched on 4 December 2026). The plate's file page was fetched again on 12 December 2026 and read whole: without its markup it has the words of the pinned copy, letter for letter, so that every quote of the record stands on it; no rendition was fetched again. On those copies the file history, the field "Other versions" and the table of the file's embedded data were read: the table has no row that speaks of a copyright or of terms of use.

The plate went through the three steps of "The edit" (above) before it came in. It was edited: the record keeps the pin of the plain cut and has the edit beside it, and the picture in the pack is the edited one.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Princess Stephanie's Astrapia (326) | The page: Description "Astrarchaia stephaniae = Astrapia stephaniae , referring to Princess Stephanie's Astrapia."; the credit is Gyula Madarász · Zeitschrift für die gesammte Ornithologie · 1885. The file has two versions, and its file history says of the current one, of 06:17, 3 May 2021: "lightened". The page's description spells the old name "Astrarchaia"; the print letters it "Astrarchia". The print: one picture on a page of a journal; above it at the left the journal's short title with the year 1885 and at the right "Taf. XVIII."; under the picture at the left "Madarász del. et lith.", in the middle a small fraction, at the right the printer's line, which ends "Grund imp"; the caption under it is "Astrarchia Stephaniae" in bold type, followed in thinner letters by words that begin "Finsch in li" and end in "sp." and the sign of a male. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

The Princess Stephanie's Astrapia's record stands on another ground than it had while it was held back: `died-by-1955` in place of `old-publication`. It named, beside the year of the plate, the year in which the one who drew it died (Gyula Madarász, 1931: less than 100 years ago), and no plate of the pack does that; the ground `died-by-1955` is the one for such a plate ("The seven grounds", above: the one who painted or drew it died in 1955 or earlier, and the plate was published before 1929). The record quotes both years, as the records on that ground do: his death from the page's field "Author" (`read.died`), and the plate's year, 1885, from the page's field "Description" and from the plate's own heading (`read.date`).

Eight more plates have such a page (card 113, card 186, card 302, card 303, card 309, card 318, card 322 and card 374; card 322 is a file found by the bird's name, the others are of the first import); this section brings none of them, and the list of the plates that are held back, below, says which of them are out of the pack.

**One file of the first import whose embedded data name a holder of a copyright** (card 216). The file is not a print of a book. Its page describes a painting that a museum holds (the page's fields "Object type": "painting", "Medium": "watercolor on paper", "Collection": "Speed Art Museum") and gives the museum as the file's source (field "Source/Photographer": "Speed Art Museum"). The table of embedded data on the file's page has a row "Copyright holder" that names a photographer with the year 2012; the row "Author" of the same table names the same person. The row is of the photograph of the sheet, not of the drawing. The plate was held back for that row, as a plate with an unclear licence, and the second answer (above) lets it be shown: a row of a file's embedded data that names a holder of a copyright is about the file and holds no plate back, and the plate's own ground decides.

The page states the public domain in one box, in two passages: for the painting, "This work is in the public domain in its country of origin and other countries and areas where the copyright term is the author's life plus 100 years or fewer"; for the file, "This file has been identified as being free of known restrictions under copyright law, including all related and neighboring rights" (the Public Domain Mark 1.0). The page has no field "Permission", no licence on the reproduction, no terms of use and no notice that asks leave. The one sentence of the box that says "must" ("You must also include a United States public domain tag to indicate why this work is in the public domain in the United States") is the standing sentence of that box about the page's own tags; it asks nothing of whoever shows the picture.

The record is the one the plate had while it was held back. It now quotes the row as the page has it (`pageSays.embedded`, and under `read.rights` with a note on whose the row is), and under `read.rights` besides the page's words for what the file reproduces and the two passages of its public-domain statement; it names besides whom the page gives as the file's source (`scan.by`, quoted under `read.scanBy` from the page's field "Source/Photographer"). The sheet is lettered by hand with names of its day, and the record quotes under `read.name` the category under which the page files it, "Passerculus sandwichensis (illustrations)", which has the card's scientific name: the tie is the category alone (the record of a file of the first import quotes no words read on the sheet itself; the table below has the sheet's lettering, its own English name among it). The record stands on the ground `artist`, the death of the one who drew it in 1851, which rests on the plate itself. Its line under `held` in `decisions.json` is gone. The file page and the rendition are the ones `fetched.tsv` has pinned since the first import (both fetched on 4 December 2026). The page was fetched again on 12 December 2026 and read whole: without its markup it has the words of the pinned copy, letter for letter, and its file history lists one version, the upload. Every row of the table of embedded data was read on it: no other row speaks of a copyright or of terms of use.

The plate went through the three steps of "The edit" (above) before it came in. It was edited: the record keeps the pin of the cut and has the edit beside it, and the picture in the pack is the edited one.

| plate | what the page says and the sheet is lettered with | what became of the cut |
|---|---|---|
| Savannah Sparrow (216) | The page: Title "Savanna Finch (Fringilla savanna)"; category "Passerculus sandwichensis (illustrations)"; the credit is John James Audubon · 1831. The table of the file's embedded data has the row "Copyright holder", which the record quotes whole. The sheet: one drawing of one bird on a twig, and no print: every letter is by hand. At the lower left, in brown ink, "Savanna Finch." and beside it, in a thinner sloping hand, "The Savanna Sparrow.", and under them a Latin name of two words, the first beginning "Fringill" and the second "Savanna"; at the lower right three lines in the thinner hand: a signature that begins "J. J. Audubo", a line that begins "to Miſs" and ends in a name whose middle letters are in doubt, and a date that begins "Nov" with a raised r and a year whose third figure is in doubt; at the top a faint line in pencil that cannot be read. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

**One leaf of a book whose cut with the painted scene left out waited** (card 583). The California Scrub-Jay's plate is a picture on a leaf of *The Book of Birds* at the Internet Archive, a bird in its own painted scene. Its record was held back with the plain cut, and the list of painted scenes had the leaf as `waits`: cut with the scene left out, and to be looked at first ("Painted scenes", above). It was looked at and comes in. The record now says `"scene": "removed"` and holds the settings of that cut (the box and three rectangles that are left out: the table of the rectangles, above, says what they hold), the picture it pins is that cut, the leaf's row of `scenes` says `in` with its batch, and the record's line under `held` in `decisions.json` is gone. The cut left the scene out, and the plate was edited after that cut: the record has both and the credit says both (a plate can have both: "Painted scenes", above). The cut had left the painter's initials out with three rectangles, which cut the leaf above them in flat steps and took that leaf's narrow end and its stalk, and its box had clipped the tip of a leaf at the top, lain on the tail's edge and ended the twig above its painted foot. The edit cuts the picture again with a wider box, so that the leaf's tip, the tail's edge and the twig's foot are whole; it takes the initials away along the drawn outlines of the leaf and of its stalk; and it softens the top over the one leaf that the print's own frame cuts. The record stands on another ground than it had while it was held back: `died-by-1955` in place of `us-before-1929`. The painter, Louis Agassiz Fuertes, died in 1927 and the book was published in 1918; the record quotes both years from the record of the book at the Internet Archive (`read.died`, `read.date`), as the records on that ground quote them, and no longer rests on where the book was published. The leaf's picture and the record of the book are the files `fetched.tsv` has pinned since they were first fetched (the leaf on 4 December 2026, the record of the book on 5 December 2026). The record of the book at the Internet Archive was read again on 12 December 2026 and gives every quoted field as the pinned copy does.

The plate went through the three steps of "The edit" (above) before it came in. It was edited: the record keeps the pin of the cut and has the edit beside it, and the picture in the pack is the edited one.

| plate | what the record of the book gives and the leaf is lettered with | what became of the cut |
|---|---|---|
| California Scrub-Jay (583) | The page: creator "Fuertes, Louis Agassiz, 1874-1927"; date "1918"; the credit is Louis Agassiz Fuertes · The Book of Birds · 1918. The print: a page of a book with four pictures, two over two, each of another bird in its own painted scene; under the left two the captions "BREWER'S BLACKBIRD" and "CALIFORNIA JAY", under the right two "BULLOCK'S ORIOLE" and "BLUE JAY"; at the foot the page number "25"; in a corner of each picture three initials in the paint, which the scan's size does not settle letter for letter. The card's bird is the lower left picture, the jay on a twig. | cut with the painted scene left out, then edited (recut, background removed, edges softened): the table of "The edit", above, has its row |

**What was not brought.** Two more plates were looked at with these and are not in the pack; their records stay held back, each with its line under `held` as it was:

- the Peregrine Falcon (card 186), [the plate](https://commons.wikimedia.org/wiki/File:BirdsAsiaJohnGoIGoul_0036.jpg): the print (a file of Wikimedia Commons of the first import) is not in the pack.
- the Major Mitchell's Cockatoo (card 309), [the plate](https://commons.wikimedia.org/wiki/File:Keulemans_Onze_vogels_3_06.jpg): the print (a file of Wikimedia Commons of the first import) is not in the pack, and what keeps it out is the picture. Its page says that the file was changed after the scan was made, which holds no plate back any more ("Four answers of 11 December 2026", above). The print's painted scene (a grey-green wash with foliage round the bird) can be taken away, and the bird stays whole on its mossy stub. But the mask that keeps the bird had to be mended twice, at three places (where the stub goes on under the bird, along the bill's drawn front edge with its white band, under the lower mandible), and a closer look after the last mend still found it open at two small places inside the bird: a few pixels in the black of the bill, where the page shows through as a pale dot in the larger picture, and a like place in the pale base of the crest. The plate waits for a mask that is whole and for a closer look that finds nothing. The line under `held` still gives the reason it was written with, the changed file.

### The plates that came in after the answers: cards 186, 286, 312, 649 and 679

Three plates came into the pack on 12 December 2026, after the answers this chapter tells of: the Peregrine Falcon's (card 186), the Many-Colored Fruit-Dove's (card 312) and the Snowy Albatross's (card 679). The record of a fourth, the Emu's (card 286), was brought to the form of the answer of 12 December 2026 and its picture was edited; the plate itself is held back, for its ground (below). One plate that was in the pack already has another picture since 12 December 2026: the Marsh Seedeater's (card 649).

**One file of the first import whose page says that the file was changed after the scan was made** (card 186). Such a plate was held back with its page's words, and the first answer (above) lets it be shown. The record is the one the plate had while it was held back, and it now quotes under `pageSays.changed` what the page says was changed, in the page's words, with the place where the page says it: the file history's entry for the current version, or the field "Other versions". It quotes besides, under `read.name`, the words of the page's description that tie the name the print is lettered with to the card's ("Falco peregrinator = Falco peregrinus peregrinator" for the Peregrine Falcon's). Its line under `held` in `decisions.json` is gone. The file page and the rendition are the ones `fetched.tsv` has pinned since the first import (both fetched on 4 December 2026). Nothing was fetched again for this plate. On that copy of the page the file history was read; the page has no field "Other versions" and no table of embedded data.

The plate went through the three steps of "The edit" (above) before it came in. It was edited: the record keeps the pin of the plain cut and has the edit beside it, and the picture in the pack is the edited one.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Peregrine Falcon (186) | The page: Description "Falco peregrinator = Falco peregrinus peregrinator"; category "Falco peregrinus peregrinator (illustrations)"; the credit is John Gould and Henry Constantine Richter · The Birds of Asia · 1850–1883. The file has three versions, and its file history says of the current one, of 03:51, 16 September 2014: "clean edges". The entry of the version before it says "crop and clean"; the record quotes the current one's. The print: one picture on a sheet that the file shows bleached to white round the picture, so that the lettering is broken; the title under the picture begins "FALCO PEREGRINAT" and ends in two faint letters; under the corners two small lines, at the left one that names Gould and Richter as having drawn and lithographed it and at the right a printer's line, each with letters in doubt. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

Three more plates of the first import have such a page (card 303, card 309 and card 318); this section brings none of them, and the list of the plates that are held back, below, says which of them are out of the pack.

**One plate whose own page says that it shows another bird than the card's** (card 286, the Emu's plate). The file's page says that the plate is a lithograph "of (Dromaius parvulus) which is now a synonym of the Kangaroo Island Emu (Dromaius baudinianus)", and that "the specimen was later shown to come from King Island instead": by its page the plate shows a small island emu that is extinct, and the card is the Emu, Dromaius novaehollandiae. The plate was held back for that. It was answered on 12 December 2026 that the plate comes in all the same, with a credit that says which bird it shows. Of the page, its categories alone hold the card's scientific name: it is filed under "Dromaius novaehollandiae minor" and "Dromaius novaehollandiae (illustrations)". Nothing of the plate speaks for the card's own bird: the scan ends under the picture and has no title, and of the small lines under the picture (two at the left, one at the right, a fraction in the middle) and of the monogram in the picture no piece was read alike for sure by two readings made apart, so none is quoted. The record is the one the pack had, with its artist, its work and its year from the page's fields as before; the page's two passages are the ones its line under `held` quoted, and they stand in the page as it was fetched on 4 December 2026, word for word. The file's history lists three versions (the record says so, `pageSays.versions`), the current one of 2020 with the one word "Bigger." as its comment. The plate was edited after the cut: the painted scene round the bird was taken away and the bird stands on a soft patch of the painted ground; the record pins that edit. **The plate is held back all the same, for its ground.** Read once more on the fetched rendition, enlarged four times, the two small lines at the left are "J.G Keulemans, del" and "H. Grönvold, lith." (the first letter of the last word is smudged), and the line at the right is "Witherby & Co": the print letters two makers, the one who drew it and the one who put it on stone. The record quotes neither line, names John Gerrard Keulemans alone and stands on the ground `artist` with his year, 1912, and that ground counts everyone the plate prints as its maker. The records of two other plates of the pack (cards 448 and 706) quote the year 1940 for a Henrik Grønvold from their own pages; no fetched page says that he put this plate on stone. So the plate's line under `held` stands again, with the page's two passages as before and with this after them, and the plate waits for a record that quotes both lines of the print and stands on a ground that both years carry.

**One file found by the bird's name whose page states a licence that asks for credit** (card 312, the Many-Colored Fruit-Dove's plate). The record was written while the pack could credit no licence, and the plate was held back until the record held the credit. It holds it now, as the records of "A licence that asks for credit" (above) hold theirs: the licence (`licence`: CC BY 2.0, the address of its text, and the Biodiversity Heritage Library as the one it asks to be named) and the page's words for each (`read.licence`, from the page's licensing box and from its Flickr review; `read.licenceAuthor`, from the page's credit line and from its structured data). The plate's own ground stands beside the licence as before: `old-publication`, on the year of the page's date field. The credit names another maker than the record did. The record named the seven people whom the page's Author field lists for the whole work; the plate itself prints under the picture, at the left, the one who drew it. That line is 5 to 6 pixels high on the scan: two readings, made apart, agree on the letters "Oud" at the start of the name, on its last letter and on "del." after it, and do not settle the letters between. Of the seven names of the Author field only "Oudart, P. L." begins so, and the credit names him as the page writes him, P. L. Oudart. Because the name on the print was not read for certain, the record says so in a note (`maker-unsure`, "A credit says what is not known", below): the note holds the one piece of the print's line that both readings give for certain and that says who did what, "del.", and the page's Author field, and the credit says that the print's line could not be read for certain and that it names the author the page gives. The first letters of the name are quoted under `read.artist` as they were read on the scan, and the plate's line under `credit` in `decisions.json` says what was read and what was not. The plate was cut with a box round the two birds and edited after the cut, and its line under `held` is gone. The file page and the rendition are the ones `fetched.tsv` has pinned since they were first fetched; nothing was fetched again for this plate.

**One leaf of a book whose bird the cutter could not take out of its painted scene** (card 679, the Snowy Albatross's plate). The plate is a leaf of *A History of the Birds of New Zealand* (volume 2, 1888), a book at the Internet Archive, and had its record in the pack while it was held back. It was held back because the plate is a painted scene: the plain cut keeps the whole vignette of sea and sky as a block, and with the sky left out by the cutter the standing bird's white head, breast and tail go with it. It was answered on 12 December 2026 that the plate comes in, edited by the style tool. The edit keeps the standing bird by its own mask, from the hooked tip of its bill to the claws of both feet, on a soft patch of the rock under its feet that fades to nothing on every side, and takes the rest of the scene away. The plate has a second large figure of the bird, drawn swimming in the sea, and three small birds in the sky. They stand apart from the standing bird and are left out with the scene, the swimming figure whole with its water: no bird is taken out of the water it swims in. So the picture shows one of the plate's two figures, and the row of the table of edited plates says so. The print is lettered "WANDERING ALBATROS." and "DIOMEDEA EXULANS", an English name of the bird and the card's scientific name, with "(ONE-FIFTH NATURAL SIZE)" under them; the record quotes the three lines under `read.name` as two readings made apart give them. Of the small line above the title at the left, which says who drew the plate and put it on the stone, both readings give the beginning, "J.G.KEULEMANS DEL", and the end, "& LITH.", alike, and the record quotes these two pieces under `read.artist`; a small raised sign between them is settled by neither reading and is not quoted. The credit names John Gerrard Keulemans as before. The record, the leaf's page and the book's data are the ones the pack has had pinned; nothing was fetched again for this plate. Its line under `held` is gone, and the row of its leaf in the list of painted scenes, which said `skipped` because the bird cannot be taken out of its painted scene whole, says `in`: the cutter could not leave the scene out, and the edit took it away after the plain cut.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Emu (286) | The page: Description "of (Dromaius parvulus) which is now a synonym of the Kangaroo Island Emu (Dromaius baudinianus)"; Description "the specimen was later shown to come from King Island instead" (the page's words name another bird than the card's; its categories, "Dromaius novaehollandiae minor" and "Dromaius novaehollandiae (illustrations)", hold the card's scientific name; the paragraph above says how the plate comes in all the same); the credit is John Gerrard Keulemans · The Birds of Australia · 1911. The print: one bird on the sheet, in a painted scene; the scan ends under the picture and has no title; under the picture at the left two small lines of who drew the plate and who put it on the stone, at the right one small line of the printer, in the middle at the lower edge a small fraction, and in the picture at the lower left a monogram drawn on the stone, each with letters in doubt. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row; held back for its ground (the paragraph above) |
| Many-Colored Fruit-Dove (312) | The page: Description "PTILINOPUS MARIAE, Bp exHombr [= Ptilinopus perousii mariae ]"; category "Ptilinopus perousii"; the credit is P. L. Oudart · Iconographie des pigeons · 1857. The print: one picture on the sheet, two birds on two branches, each with a small letter above its head (the lower one's is "b."); under the picture three small lines, at the left the one who drew it, in the middle the publisher and at the right the printer, each with letters in doubt at this size; under them the title in capitals, followed by a comma and three short words in italics whose points are in doubt, and under it a line that explains the two letters as the adult and the young bird. | edited after the cut (edges softened): the table of "The edit", above, has its row |
| Snowy Albatross (679) | The record of the book: creator "Buller, Walter Lawry, 1838-1906. (NL-LeOCL)13330440X" and "Keulemans, J.G. (Johannes Gerardus), 1842-1912. (NL-LeOCL)069626324"; date "1888"; the credit is John Gerrard Keulemans · A History of the Birds of New Zealand · 1888. The print: two large figures of the bird in a painted scene of sea and sky, one standing on a rock and one swimming, and three small birds in the sky; under the picture the title in three lines, "WANDERING ALBATROS.", "DIOMEDEA EXULANS" and "(ONE-FIFTH NATURAL SIZE)"; above the title at the left a small line of who drew the plate and put it on the stone, which begins "J.G.KEULEMANS DEL" and ends "& LITH.", with a small raised sign between them that neither reading settles, and at the right one of the printer, with a mark in doubt. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

**One plate of the pack whose picture was mended** (card 649, the Marsh Seedeater's plate). The plate came in with the plates told above ("The plates that came in after the answers: cards 113, 354, 562 and 649"), with the white throat and breast of the upper bird made solid by the bird's own mask. A measure of 12 December 2026 of every pixel inside that mask found eight small places at the left rim of the upper bird's chin, throat and breast that were still not fully solid: 51 pixels of the scan that lie more than 3 pixels inside the mask's outline, the least solid of them at 204 of 255. They are the scan's own drawing, the chin under the bill, the hatched shading along the throat's outline and the white of the breast, which the cutter had taken half for paper beside the regions of the first mend. Ten small regions more, each of the same operation as before (the bird's own mask stands; nothing is drawn and no colour is changed), make them solid: the measure finds no such pixel in the upper bird's throat and breast any more, 55 pixels of the scan are more solid than they were and none is less. A look at the mended picture then found four things more. Three are mended by a number of the record alone: a notch of about three pixels of the scan that one of the first mend's regions had cut into the left outline of the upper bird's breast (that region now ends at the mask's own outline); the lower bird's bill, which ended about one pixel of the card short of its drawn tip beside the block of the page's left edge and now ends less than half a pixel short; and scan paper in two closed gaps, the oval hole in the large leaf and the wedge under the upper bird's tail, which a smaller number of the cutter for the gaps it closes now opens along their drawn outlines, with one region more in which the bird's own mask keeps the white patch of the upper bird's wing, which that number would take for paper. The fourth is of the first mend itself: two of its regions, laid over the sliver of paper between the main stem and a green stalk above the lower bird's back, took the stalk's drawn upper line with the paper. They are taken out of the record; the cutter's own cut, which opens that sliver with the smaller number, stands there, and the line shows (774 pixels of the scan are more solid than they were, none is less, and none lies outside the two regions). Because the bill's tip is the leftmost point of what is kept, the card's picture is laid one pixel wider than before, so the whole file is new; at the scan's size the picture differs from the one before at the places of the three and beside the feet (2,878 pixels of the scan, 6 of them inside the bird's mask and less solid by 9 of 255 at most) and at the sliver, and nowhere else. Scan paper stays in the feet's grips, in a tendril's coil and in a gap of the left flower, where no region takes it without taking drawn strokes with it. The record is the one the plate had, with the operations, the pin of the edited picture and the pin of the larger picture as they are now; the credit says what it said, and the plate's row in the table of "The edit" (above) says what was added.

## A credit says what is not known

Asked and answered on 12 December 2026: a credit is done as well as what was found allows, and
says on the page exactly what is known and what is not. So a record can hold notes: what is not
known of its plate, or is so of it and has to be said. A plate that was kept out because its
credit could not say such a thing can come in with a credit that says it. No plate came in with
the rule itself: the plates that were held back for these things were still held back then.

**A note** is an entry of the record's list `notes`. It has its `kind` and what the kind rests
on, and nothing else: no sentence is typed into a record. A record may hold more than one, and
one of a kind at the most. The import writes each into the plate's credit (`notes` in
`plates.json`: the kind, and the one thing of the note that the site's sentence gives), and the
site says each in one sentence, after everything else the credit says of the ground and of the
bird's name, in the record's order, under the plate and in the bird's row of the list
(`groundFacts()` in `src/app/plates/plates.service.ts`). The sentences are rows of the
translators' sheets that no language has translated, so every other language shows them in
English and says so. What a sentence puts in its place (the other bird, the part of the bird,
what the page says a person is, the name a plate letters) is the record's own, and is the same in
every language.

**Three more kinds** were answered on 13 December 2026, for what a visitor has to be told of a plate and no kind
could say: a line of the print, where such a print names who made it, of which neither of two readers
could read a piece (`maker-line-unread`; `maker-unsure` asks for a piece that both read alike); a
sheet that letters a male and a female where nothing says which of the two the picture shows
(`sex-not-told`; `sex-from-plumage` is for a plate that shows the female alone); and a name tied in
two steps, through an older name that the file's own page gives and the page of Wikispecies for the
card's bird lists (`name-tie-older`, under "How a name is tied", below). Each has its form and one
sentence, like the others; the last has its sentence in a second wording, with a second place, for
a note that names another bird. No plate came in with the three kinds themselves.

**More kinds** were answered on 14 December 2026, each for something a visitor has to be told that
no kind could say. They are told below in the order they came, each with its form and its sentence.
No plate came in with a kind itself: the plates whose records have such a note came in after it,
and the section of their batch says which note each record has.

*Who made the picture, where the print says nothing.* A picture on which two readings, made apart,
found no signature and no line of a maker, so that the credit names the one the file's page names
(`maker-not-lettered`; `maker-line-unread` is for a line that stands on the print and could not be
read): its sentence has a second wording, without a place, for a page that names that one and does
not say what they did. And a file that is a picture of a painting, taken from a later publication
(`picture-of-a-painting`).

*A maker whom the print letters and the credit does not name.* A print that letters, in a line two
readings give alike, somebody who had a hand in it (who engraved it, who put it on stone) and whom
no fetched page names, so that the credit names the one the file's page gives
(`maker-lettered-not-named`): only on a ground that does not rest on who made the plate or on when
they died.

*A year that is not shown to be the plate's own.* A credit whose date is that of the volume, of the
edition or of the whole work the plate is from, as its page gives it, where the plate's own year was
read nowhere (`year-of-the-work`; `year-not-known` is for a plate of which no page and no lettering
gives any year): its sentence has a second wording for a plate whose ground rests on that date. And
a page that gives two years, the one the credit shows and another (`two-years-on-page`).

*A name that one other page ties.* A file whose own page names its bird by another name than the
card's and whose print letters no name of a bird, where one other source says that the page's name is
the card's bird: the page Wikispecies has for the card's scientific name, or pages of categories of
Wikimedia Commons (`name-tie-page-name`; its sentence has a second wording for the categories). And a
print whose caption is no name of the card's bird, with a name written by hand on its mount that the
page of one other file of Wikimedia Commons sets equal to the card's scientific name
(`name-tie-other-file`). "How a name is tied", below, has both.

*An older name on a print from a book that only the page of another file ties.* A leaf of a book
whose print letters a name that is no name of its card, whose own book gives the bird another name
that is no name of the card either, and for which no text of a book and no page of Wikispecies has
both names: the page of one other file of Wikimedia Commons gives the book's name as an older name
of the bird and the card's scientific name as its name today (`name-tie-book-other-file`; its sentence
has a second wording for a page that spells the book's name with one letter more or less at its
end). The kind has a second form for a leaf that letters no name of a bird, only its number: the
number, in the print's own words, stands in the lettered name's place, and the book's words hold
it beside the name they give the bird. "How a name is tied", below, has both.

*A name on a print from a book that only a second book ties.* A leaf of a book whose print letters
a name that is no name of its card today, where the card's scientific name as it is written today
stands neither in the plate's own book nor in the book that ties it: one other book lists the plate
by its own work under a heading with the lettered name, beside a name whose species word is the
card's (`name-tie-other-book`). "How a name is tied", below, has it.

**The card of a race may show a plate of its species** (answered on 13 December 2026), where the
credit says what is known and what is not. Until then such a plate stayed out: the print letters
the species alone, and neither the print nor its book says which race was drawn. The kind for it
is `race-not-told`, below. No plate came in with the kind itself.

Words that a note quotes from a fetched page stand under `quotes`, each with the field of the
plate's own page (`field`) or the address of another fetched page (`in`), as the words under
`read` do, and `check-fetched.py` finds them there. A note quotes no words read on the plate.

| Kind | What it says of the plate | What it rests on | What the credit says |
| --- | --- | --- | --- |
| `another-bird` | its own page says that it shows another bird than the card's | the page's words, quoted | "The page of this plate says that it shows another bird than this card's: …", with the other bird in the page's words |
| `scan-cuts-figure` | the scan ends before the figure does | a measure: the size of the scan and the box of the figure in it, which touches the scan's edge | "The scan ends before the bird does, and what is beyond its edge is not shown: …", with the part of the bird |
| `sex-from-plumage` | it shows the female alone, and neither the sheet nor a fetched page says so | what the figure shows, in plain words, and a description of the two sexes where one was found, quoted | "The plate shows the female alone, which was read from her plumage because neither the plate nor its page says so." |
| `sex-not-told` | its sheet letters a male and a female, and nothing that was read says which of the two the picture shows | the sheet's words for the two birds, as each of two readers read them | "The sheet letters a male and a female, and nothing that was read says which of the two this picture shows." |
| `maker-unsure` | the print letters who made it, in a line that could not be read for certain | the two readings of that line, piece by piece, and the page's words for the one the credit names | "The print names its maker in a line that could not be read for certain, so the credit names the … its page gives.", with what the page says that one is |
| `maker-line-unread` | the print has a line where such a print names its maker, and no piece of it could be read | where the line stands on the print, what each of two readers made of it, with no name, and the page's words for the one the credit names | "The print's small lettering where a print names its maker could not be read, so the credit names the … its page gives.", with what the page says that one is |
| `year-not-known` | no fetched page and no lettering gives its year | what was read for the year, named | "year not known", where the year stands in the credit's first line; no sentence |
| `name-tie-list` | it letters another name than its card's, and the page of Wikispecies for the card's bird lists that name, letter for letter or with a last "i" against "ii" | the name as each of two readers read it on the plate, the words of that page, quoted, and the list's spelling (`listed`) where it has that one letter more or less | "The plate letters this bird …, a name that Wikispecies, which volunteers write, lists for this card's bird."; with the list's spelling: "The plate letters this bird …, and Wikispecies, which volunteers write, lists for this card's bird the name …, which differs from the plate's by one letter at its end." |
| `name-tie-page` | it letters another name, and its own page gives the card's scientific name in its own words | the two readings, and the words of a field of the file's page that is no category, quoted | "The plate letters this bird …, and the page of this plate gives it this card's scientific name." |
| `name-tie-category` | it letters another name, and only a category of its own page gives the card's scientific name | the two readings, and the category, quoted whole | "The plate letters this bird …, and the page of this plate files it under this card's bird." |
| `name-tie-book` | it letters another name, and its own book gives that name and the card's scientific name | the two readings, and words of a text of the plate's own book, quoted | "The plate letters this bird …, and its own book also gives it this card's scientific name." |
| `name-tie-unlettered` | the leaf letters no name; its own book names the bird, and the page of Wikispecies for the card's bird lists that name | what each of two readers found lettered on the leaf, and the words of a text of its own book and of that page, quoted | "The plate bears no name. Its book names the bird …, which Wikispecies, written by volunteers, lists for this card's bird." |
| `name-tie-older` | it letters a name that is in no list that was read; its own page gives it another, older name, and the page of Wikispecies for the card's bird lists that older name | the lettered name as the record quotes it from the plate, and the words of a field of the file's page and of that page of Wikispecies that hold the older name, quoted | "The page of this plate names it …, which Wikispecies, which volunteers write, lists for this card's bird.", after the sentence that says which name the plate prints; where the words of Wikispecies say so, it goes on "and says was also used for another bird, …." |
| `maker-not-lettered` | no signature and no line of a maker was found on the picture, and the credit names the one its page names | what each of two readers found lettered on the picture, with no name, and the page's words for the one the credit names | "No signature and no maker's line was found on the picture, so the credit names the … its page gives.", with what the page says that one is; where the page does not say what they did, "… on the picture. The credit names the one its page names, and that page does not say who drew it." |
| `picture-of-a-painting` | the file is a picture of a painting that was taken from a later publication, and its page names nobody who made that picture | the page's Source and what the page says of the rights in the file, quoted | "The picture shows a painting and comes from a later publication, which its page names as its source; the page names nobody who made this picture of the painting." |
| `year-of-the-work` | the date in its credit is that of the volume, of the edition or of the whole work it is from, and its own year was read nowhere | which of the three (`of`), and the words of the plate's own page that give that date, quoted | "The date in the credit is that of the … the plate is from, as its page gives it; when the plate itself was printed was not read.", with which of the three; where the plate's ground rests on that date, "… as its page gives it, and the plate's public-domain ground rests on it; when …" |
| `two-years-on-page` | its page gives two years, one in its date field, which the credit shows, and another elsewhere, and nothing that was read says which is the plate's | the other year (`other`), and the words of the page's date field and of the other field, quoted | "The page of this plate gives a second year, …, beside the one in the credit, and nothing that was read says which of the two is the plate's own." |
| `name-tie-page-name` | it letters no name of a bird; its own page names the bird by another name than the card's, and one other source says that this name is the card's bird | the page's words for that name, and the words of the page of Wikispecies for the card's bird, or of pages of categories of Wikimedia Commons, that hold that name and the card's scientific name, quoted | "The plate letters no name of a bird. Its page names the bird …, and Wikispecies, which volunteers write, gives that name and this card's scientific name for one species."; for the categories, "… and only categories of Wikimedia Commons, which volunteers keep, tie that name to this card's scientific name." |
| `name-tie-other-file` | its caption is no name of the card's bird; a name is written by hand on its mount, and the page of another file of Wikimedia Commons sets that name equal to the card's scientific name | the hand-written name as each of two readers read it, the names the file's own page gives the plate, and the words of the other file's page that hold the hand-written name and the card's scientific name, quoted | "The print's caption is no name of this card's bird. A name written by hand on its mount, …, is set equal to this card's scientific name by the page of another file of Wikimedia Commons; the page of this plate gives other names: …." |
| `maker-lettered-not-named` | it letters, in a line two readers read alike, somebody who had a hand in it, whom no fetched page names and the credit does not name | the line as each of two readings gives it, what its word says that one did (`did`), and the page's words for the one the credit names, as the record quotes them for its artist | "The print letters "…" for its …. No page that was read names that one, and the credit names the one the page of this plate gives.", with the line as it was read and what its word says that one did |
| `race-not-told` | the card's bird is a race, the print letters the species alone, and nothing that was read says which race it shows | the name the print letters as each of two readings gives it, and nothing else | "The print letters the species alone, …, and shows that species. This card is one race of it, and nothing that was read says which race the painted bird is.", with the name of the species |
| `name-tie-book-other-file` | a leaf of a book that letters a name that is no name of its card; its own book gives the bird another name, and the page of another file of Wikimedia Commons gives that name as an older name of the bird it names by the card's scientific name | the lettered name as each of two readers read it, the words of a text of the plate's own book that hold the book's name, and the two fields of the other file's page, quoted | "The plate letters this bird …, and its own book names it …. The page of another file of Wikimedia Commons, which volunteers write, gives that name as an older name of the bird it names by this card's scientific name; the tie rests on that one page."; where that page spells the book's name with one letter more or less at its end, the sentence gives the page's spelling too. In the kind's second form, for a leaf that letters no name of a bird, only its number (`number` in the place of `name`): "The plate letters no name of a bird, only its number, …. The text of its own book names the bird of that plate ….", and then the same words on the other page |
| `age-from-plumage` | it shows a young bird and not the adult, and neither the print's lettering nor the plate's own page has a word of an age | the age (`young`), the print's lettering as each of two readers read it, alike, and the words of the plate's own page that name the bird, quoted | "The plate shows a young bird, which was read from its plumage because neither the plate nor its page says so." |
| `name-word-unsure` | the print letters a name of two words under the bird: the first is the first word of the card's scientific name, and the second was not read for certain and is not the second word of the card's name | the word that was read, as the card's name writes it, that word as each of two readers read it, alike, and the words of the plate's own page that give the card's scientific name, quoted as the record quotes them; the other word nowhere, in any spelling | "The plate letters this bird {word} and a second word, which could not be read for certain and is not the second word of this card's scientific name; the page of this plate gives it this card's scientific name." |
| `name-tie-other-book` | a leaf of a book that letters a name that is no name of its card today; one other book lists the plate by its own work under a heading with that name, beside a name whose species word is the card's, and the card's scientific name stands in the quoted words of neither book | the name the print letters, as each of two readers read it, alike; the name of the second book whose species word is the card's; and that book's words, quoted from a text of its scan that is a `book` row: the heading with the lettered name, the line that lists the plate's own work under it, and the words that give the other name | "The plate letters this bird {name}. A second book lists this plate under that name, beside the name {older}, whose second word is the second word of this card's scientific name. This card's scientific name as it is written today stands in neither book." |

The import refuses a kind it does not know, a second note of one kind, a note without what its
kind rests on, and anything else in a note. `test/plates.test.mjs` holds the kinds of the import,
of the site and of its own list to each other, and holds the import's check of the credits file
to failing on a credit that has lost a note of its record.

**`another-bird`: the plate's own page says that it shows another bird than the card's.**

```json
"notes": [{ "kind": "another-bird", "bird": "Kangaroo Island Emu (Dromaius baudinianus)",
            "quotes": [{ "field": "Description", "words": "<the page's words on which bird the plate shows>" }] }]
```

`bird` is the other bird as the page names it: a piece of the quoted words, which the credit
prints. The import refuses the note without quoted words, with words read on the plate, with
words of another fetched page than the plate's own (a quote with `in`: the credit says "The page of
this plate says"), and with a `bird` that the quoted words do not hold. One card may have the note, the Emu's (card 286):
`test/plates.test.mjs` types that list (`ANOTHER_BIRD_CARDS`), fails on the note on any other
card, and fails on card 286's plate in the pack without the note or with a credit that does not
say it. Every other plate is tied to its card's name as before.

**`scan-cuts-figure`: the scan ends before the figure does.**

```json
"notes": [{ "kind": "scan-cuts-figure", "edge": "right", "part": "the tip of the tail",
            "measure": { "scan": [960, 1200], "figure": [212, 300, 960, 1011] } }]
```

`measure.scan` is the width and the height of the fetched scan in pixels. `measure.figure` is the
box of the figure in it: left, top, right and bottom, counted from the scan's upper left corner,
the right and the bottom one past the box's last pixel, so that a box that reaches the scan's
right edge has the scan's width as its right. `edge` is `left`, `top`, `right` or `bottom`, and
`part` says in plain words which part of the bird lies beyond it: the credit sets it into its own
sentence, so it is at most twelve plain words in small letters, with no full stop, figure or
bracket, and the import refuses anything else. The import refuses a box that does not touch the
edge the note names, and a box that is the whole scan, which measures the sheet and not the figure. It reads no file, so `check-fetched.py` reads the size of
the fetched scan from the file's own header and refuses a measure of a scan of another size.

**A sheet with a second figure that the page names.** A sheet with the card's bird and another
figure is taken where the sheet's own caption names the card's figure, and also where the sheet
has no such caption and the file's page says in its own words which figure is which ("A sheet
with a second figure", below). The record names the other species under `also` and quotes the
words under `read.also`: the caption, marked `"on": "plate"`, or the page's field. The import
refuses `also` without quoted words and with words that do not name the species, as it always
did. The Willow Tit's record (card 445) is of the second kind: its sheet prints one title over
both figures, and its page says "Items depicted on plate: On top: Coal tit [Periparus ater
(Linnaeus, 1758)]; below: Willow tit".

**`sex-from-plumage`: the female alone, read from her plumage.**

```json
"shows": "female",
"notes": [{ "kind": "sex-from-plumage", "figure": "<what the figure shows of the plumage, in plain words>",
            "quotes": [{ "in": "<the address of the fetched page>", "words": "<its description of the two sexes>" }] }]
```

The note stands in the place of the words under `read.shows` ("Four answers of 11 December
2026", above): a record with `shows` has those words, or this note, and never both, because a
plate that says it needs no note. `quotes` is there where a description of the two sexes was
found on a fetched page, and is left out otherwise. The credit has no `shows` then: the note's
one sentence says that the plate shows the female alone and how that was read. The import
refuses `shows` with neither the words nor the note, both at once, and the note on a record
without `shows`. A page that such a note quotes is a row of the fetch table like any page a
record quotes, and the note is what reads it: `test/plates.test.mjs` takes the row for read
where a note's `quotes` name its address, and refuses the note where the table has no such row.

**`age-from-plumage`: a young bird, read from its plumage.**

```json
"read": { "name": [{ "field": "Description", "words": "<the page's words that name the bird>" },
                    { "on": "plate", "words": "<the print's lettering>" }] },
"notes": [{ "kind": "age-from-plumage", "age": "young",
            "readings": ["<the print's lettering, as the first reader read it>", "<the same, as the second read it>"],
            "quotes": [{ "field": "Description", "words": "<the page's words that name the bird>" }] }]
```

It was answered on 12 December 2026 that a plate that shows only the young bird is shown where
its picture is good and its credit says what it shows. Where the print or its page says the age,
the record quotes those words and nothing more is needed. This note is for a plate of which
nothing that was read says it: the print's lettering, which two readers read alike and which the
record quotes as read on the plate, has no word of an age, and neither have the words in which
the plate's own page names the card's bird. `age` is one word of the import's list (`AGES`:
`young`). The credit's one sentence says that the plate shows a young bird, that this was read
from its plumage, and that neither the plate nor its page says so. **The note names no book and
no feature of the plumage**: what a book says of the adult's plumage is no quote of the plate's
page, and the import refuses a quote of another page and anything typed into the note. It also
refuses the note where a reading or the quoted words hold a word for an age (`AGE_WORDS` in the
import: adult, young, juvenile, old and their short forms, and the French, Latin, German and
Dutch words old prints letter, "ad.", "juv.", "jeune", "adulte" among them), where the two
readings differ, where the record does not quote that lettering as read on the plate, where the
quoted words do not name the card's bird, and where the age is no word of the list. That the
plumage is a young bird's stays a judgement of whoever looked at the plate, written down in the
note; the record has no field `shows` for it.

**`name-word-unsure`: a lettered name of which one word was not read for certain.**

```json
"read": { "name": [{ "field": "Flickr tags", "words": "<the page's words that give the card's scientific name>" },
                    { "on": "plate", "words": "<the one word that was read for certain>" }] },
"notes": [{ "kind": "name-word-unsure", "word": "<that word, as the card's scientific name writes it>",
            "readings": ["<the word, as the first reader read it>", "<the same, as the second read it>"],
            "quotes": [{ "field": "Flickr tags", "words": "<the page's words that give the card's scientific name>" }] }]
```

A credit gives no name that was not read for certain, and says that one stands there (answered
on 14 December 2026). This note is for a print that letters a name of two words under its bird,
of which two readers, apart, read the first alike and the second with a doubt. The first is the
first word of the card's scientific name: `word` gives it as the card writes it, and `readings`
as each of the two read it on the print. The second is not the second word of the card's name,
which both readers found whatever its doubted letter is, and **it is given nowhere**: the note
holds no second word, in any spelling, and the record quotes the one word alone as read on the
plate. What ties the plate to the card is its own page: `quotes` are words of that page, each
with its field, that the record quotes under `read.name`, and a field that is no category gives
the card's scientific name. The credit's one sentence gives the word that was read, says that a
second word follows that could not be read for certain and is not the second word of the card's
scientific name, and says that the page of the plate gives it that name. The import refuses the
note where the word is not the first word of the card's scientific name, where the two readings
of it differ or give another word, where `word`, a reading or what the record quotes as read on
the plate holds a second word, where the record does not quote the word as read on the plate,
where the quoted words are of another page, are not words the record quotes, or do not hold the
card's scientific name in a field that is no category, and with anything else in it. It also
refuses it beside a note on how a name is tied ("How a name is tied", below): such a note gives
the lettered name, and this one gives none. That the second word is not the species word of the
card's name stays a judgement of the two readings, written down by the note's kind.

**`sex-not-told`: the sheet letters a male and a female, and nothing says which the picture shows.**

```json
"notes": [{ "kind": "sex-not-told", "readings": ["Male 1. Female 2.", "Male, 1. Female, 2."] }]
```

`readings` are the sheet's words for its two birds as each of two readers read them, and each
reading has the sheet's word for the male and its word for the female (male, mas, mâle, Männchen,
mannetje, cock or ♂; female, fem, femina, foemina, femelle, Weibchen, wijfje, hen or ♀). The note
is for a picture that shows one of the two, where neither the lettering nor a fetched page says
which: a record that says what its plate shows (`shows`) has no such note, and the import
refuses the two together, a reading that lacks either word, one reading, and anything else in
the note. The credit's sentence has no place. No plate came in with the kind itself.

**`race-not-told`: the card is a race, and the print letters the species alone.** Answered on
13 December 2026: the card of a race may show a plate of its species, where the credit says what
is known (the print shows the species and letters the species alone) and what is not (which
race the painted bird is). A card is a race where its scientific name has three words.

```json
"scientific": "Sternula nereis davisae",
"read": { "name": [{ "on": "plate", "words": "STERNULA NEREIS: Gould." }] },
"notes": [{ "kind": "race-not-told", "readings": ["STERNULA NEREIS: Gould.", "STERNULA NEREIS: Gould."] }]
```

`readings` is the name the print letters, as each of two readings gives it, and the note holds
nothing else. The two are the same, letter for letter. The lettering begins with the name of the
card's species, which is the first two words of the card's scientific name (capitals and joined
letters are read as the pack reads a lettered name, so CÆRULESCENS is caerulescens); what follows
the two words is the print's, the one who named the species for one. The record quotes that
lettering as read on the plate (`read.name`). The credit is given the name of the species as the
card's scientific name writes it, and its one sentence says both things.
The import refuses the note on a card whose scientific name has another number of words than
three, with one reading or two that differ, where the lettering does not begin with the first
two words of the card's scientific name, where it holds the word of the card's race (the print
then letters the race, and no note is needed), where the record does not quote the lettering as
read on the plate, beside a note on how a name is tied (`name-tie-list` for one, or a kind of
"How a name is tied", below: such a note is for another name than the card's), and with
anything else in it. **What ties the plate to the card is not this note's:** a plate from a book
whose print gives neither name of its card whole has its line under `species` in
`decisions.json`, as before, and that line says what is known of the race. No plate came in with
the kind itself.

**`maker-unsure`: the print's own line on its maker could not be read for certain.** A credit
names the one the plate prints as its maker (the hand review's line for card 603, under `credit`
in `decisions.json`). The import holds that: where a record quotes a line of the print that says
who made it (`read.artist`, marked `"on": "plate"`, with a word such as del., pinx., lith., sc.
or fec.), one of those the credit names is in that line, whatever marks the print sets over a
letter, and a credit that names somebody else, the author of the plate's book for one, is
refused. Where the line could not be read for certain, the record quotes no such line and says
so:

```json
"artist": "Ann Example",
"notes": [{ "kind": "maker-unsure", "readings": [["del.", "sc."], ["del. et sc.", "del."]], "role": "author",
            "quotes": [{ "field": "Author", "words": "<the page's words that name Ann Example>" }] }]
```

`readings` are the pieces of the line that each of two readers read for certain: the print's
words for who did what, and never a name, because a name that was not read for certain is not
given. A single "d.", a print's shortest word for who drew it ("L. Example d."), is such a word in
a reading (answered on 14 December 2026); a piece of a name beside it, or another single letter,
is refused like any name, and so is a capital "D.", which is the initial of a name. The import does not take a quoted line of the print for a maker's line by
that letter: it tells such a line by del., pinx., lith., sc., fec. and their forms alone, as before.
The two readings have a piece alike. `role` is what the page says the one the credit
names is (`author`, `artist`, `creator`, `illustrator`, `engraver`, `lithographer` or
`publisher`), and the quoted words name that one, in a field of that name or with that word. The
import refuses a name in a reading, two readings with no piece alike, quoted words that do not
name the one the credit names as what `role` says, and the note beside a quoted line of the
print that says who made it. Two plates of the pack have the note, the Many-Colored Fruit-Dove's
(card 312: "The plates that came in after the answers: cards 186, 286, 312, 649 and 679", above) and
the Inca Dove's (card 154: "The plates that were cut on 12 December 2026 and mended on an answer of
that day: cards 38, 154 and 213", below); another that needed it, the file the Laughing Kookaburra (card
303) had from the first import, is no record of the pack any more ("The print that became the Laughing Kookaburra's plate on 13 December 2026: card 303", below), and the rule is shown on a made-up record.

**`maker-line-unread`: no piece of the print's line on its maker could be read.** Answered on
13 December 2026. Where a print has small lettering at the place where such a print names who
drew or engraved it, and neither of two readers could read a piece of it on the scan, the record
quotes no line of the print and says so:

```json
"artist": "Ann Example",
"notes": [{ "kind": "maker-line-unread", "where": "in the frame under the picture",
            "readings": ["one word of about eight letters, not readable letter for letter", "a guess: one small sloping word"],
            "role": "author", "quotes": [{ "field": "Author", "words": "<the page's words that name Ann Example>" }] }]
```

`where` says in at most twelve plain words where on the print the line stands. `readings` say in
plain words, small letters throughout, what each of two readers made of the line, and neither
holds a name: a name that was not read is not given, in a note either, so the import refuses a
reading with a capital letter or with a name of the credit. `role` and `quotes` are as for
`maker-unsure`: what the page says the one the credit names is, and the page's words that name
that one. The import refuses the note where the record quotes a line of the print that says who
made it (`read.artist`, marked `"on": "plate"`): such a line was read, and the credit names that
one. The import knows such a line by its Latin words alone (del., pinx., lith., sc., fec. and
their forms), as for the credit's rule under `maker-unsure`, above: a line in other words
("Drawn from Nature by …") is not seen, and the note is then taken beside it.
It refuses it beside the note `maker-unsure`, which is for a line of which both readers read
a piece alike, and with anything else in it. No plate came in with the kind itself, and the
rule is shown on a made-up record.

**`maker-not-lettered`: no signature and no line of a maker was found on the picture.** Answered on
14 December 2026. Where two readings of the lettering, made apart, found no signature and no line
that names who drew, painted or engraved the picture, the credit names the one the file's page
names, the record quotes no line of the print, and the note says so:

```json
"artist": "Ann Example",
"notes": [{ "kind": "maker-not-lettered",
            "readings": ["the bird's name under the picture, and no signature and no line of a maker", "a caption and a plate number, and no line of an artist or of a printer"],
            "role": "author", "quotes": [{ "field": "Author", "words": "<the page's words that name Ann Example>" }] }]
```

`readings` say in plain words, small letters throughout, what each of two readers found lettered on
the picture, and neither holds a name: the import refuses a reading with a capital letter or with a
name of the credit. `quotes` are what the page says of the one the credit names: the field that
names them (`Author`, `Artist`) or a category of the page. `role` is what the page says that one is,
as for `maker-unsure`, and the quoted words then name them in a field of that name or with that
word. **Where the page names them and does not say what they did**, the note has no `role`: a
category that names the one whose part of a book the plate is in, a field that lists the people of
the whole work, a name with "in" before it for the one in whose work the plate is. The quoted words
then hold the name the credit gives, the credit has the note without a role, and its sentence says
in its second wording that the page does not say who drew the picture. Whether a page says what the
named one did is for whoever writes the record: the import holds a `role` to the quoted words and
cannot tell that one was left out. The import refuses the note where the record quotes a line of
the print that says who made it (`read.artist`, marked `"on": "plate"`, known by its Latin words
alone, as above), beside the notes `maker-unsure` and `maker-line-unread`, which are for such a
line, where the quoted words do not hold a name the credit gives, with one reading, and with
anything else in it. A credit that names nobody ("artist not named") needs no such note. No plate
came in with the kind itself, and the rule is shown on a made-up record.

**`picture-of-a-painting`: the file is a picture of a painting, taken from a later publication.**
Answered on 14 December 2026. The file's page names that publication as its source and names
nobody who made the picture of the painting:

```json
"notes": [{ "kind": "picture-of-a-painting",
            "quotes": [{ "field": "Source", "words": "<the publication the page names as the file's source>" },
                       { "field": "Permission", "words": "<what the page says of the rights in the file>" }] }]
```

The note quotes the page's `Source` field and, with its field, what the page says of the rights in
the file. It is for a painted picture alone. The import refuses it on a record that names a book
as the plate's `work` (a plate of a book is no such picture), without the Source, without the
second quote, where the quoted words call the file a photograph or name who photographed it, and
with anything else in it. The import knows that word in these forms and in no other: "photo" and "foto" standing as a word
of their own, also with an "s"; a word that begins with one of the two and goes straight on with
"graph" or "graf" (photograph, photographer, photographic, Photographie, Fotografie, fotografiert,
fotógrafo); and a Russian word that begins with "фото". It does not know such a word behind other
letters (the Dutch "gefotografeerd", the German "abfotografiert"), the Dutch "fotograaf", or a short
form ("Photogr.", "fot."): a note that quotes one of those is taken. A photogravure, a photolithograph
and a photomechanical print are prints and are none of the forms; "photo-engraving" is a print's word
too, and a note that quotes it is refused all the same, because "photo" stands as a word of its own
before the hyphen. **The hard rule stands before the kind: a photograph is no plate,
whatever a note says.** The import reads no page, so that a page calls its file a photograph of a
bird, or names who photographed one, in words the note does not quote is for whoever writes the
record and for whoever reads the page after them. No plate came in with the kind itself, and the
rule is shown on a made-up record.

**`maker-lettered-not-named`: the print letters a maker whom the credit does not name.** Answered on
14 December 2026. A credit names the one the plate prints as its maker (`maker-unsure`, above),
and the kinds before this one are for a line that was not read for certain, not read at all, or
not there. This one is for a line that was read: under the picture a print can
letter, beside the one who drew it, who engraved it or put it on stone, and no page that was
fetched may say who that was. The credit then names the one the file's page gives, and the note
says what the print letters:

```json
"artist": "Édouard Traviès",
"ground": "printed-by-1849",
"read": { "artist": [{ "field": "Description", "words": "Planche N°54 dessinée par Edouard Traviés" }] },
"notes": [{ "kind": "maker-lettered-not-named", "readings": ["Guyard sc.", "Guyard sc."], "did": "engraver",
            "quotes": [{ "field": "Description", "words": "Planche N°54 dessinée par Edouard Traviés" }] }]
```

`readings` is the line as each of two readings gives it: the two are the same, letter for letter,
and the line holds a name and one of the print's words for who made it (del., pinx., lith., sc.,
fec.). `did` is what that word says the lettered one did, in the credit's words: `illustrator`
for del., `artist` for pinx., `lithographer` for lith., `engraver` for sc., `creator` for fec.
(`CRAFT_DID` in the import). `quotes` are the page's words for the one the credit names, and
they are words the record quotes for its artist (`read.artist`, with their field). The credit is
given the line and what was done, and its sentence prints both.
**The note is allowed only on a ground that does not rest on who made the plate or on when they
died.** The ground `artist` counts everyone a print letters as its maker, each with a year of
death (the Emu's plate is held back for that), and so does `died-by-1955`: a plate that letters a
maker whom no page names stands on neither, and the import refuses the note there. On a ground
that rests on the year of the print, or on a licence alone, nobody's year of death is counted.
The import also refuses the note with one reading or two that differ, with a line that holds no
word for who made it or no name, with a `did` that the line's word does not say, where the credit
names the lettered one, with words that the record does not quote for its artist, beside
`maker-line-unread` and `maker-not-lettered`, and with anything else in it. **Beside
`maker-unsure` it stands only where that note's readings hold a word for who made the plate that
this line does not have:** the line that was not read for certain is then another line of the
print (the one of who drew it, beside the one of who engraved it), and the two sentences say
each. Where the readings of `maker-unsure` hold no other word, the two notes speak of one line,
which was read for certain or was not, and the import refuses the pair. That no fetched page
names the lettered one is what the kind says: `check-fetched.py` reads the plate's own fetched
page for the name (what is left of the line without the print's words for who did what) and
refuses a note whose page has it. No plate came in with the kind itself.

**`year-of-the-work`: the date in the credit is the volume's, the edition's or the whole work's.**
Answered on 14 December 2026. The plate's own page gives a year, or a span of years, that is the
year of the volume the plate is in, of the edition it is of, or the years over which the whole work
came out, and the year the plate itself was printed in was read nowhere. The credit shows that
date, and the note says what it is the date of:

```json
"date": "1849",
"notes": [{ "kind": "year-of-the-work", "of": "volume",
            "quotes": [{ "field": "Date", "words": "1849" }] }]
```

`of` is `volume`, `edition` or `whole work`, the credit's words for it. `quotes` are words of the
plate's own page, each with its field, and they hold every year of the record's `date`. That the
date is the volume's and not the plate's is for whoever writes the record: the note says what was
read (a volume's title page with a span of years, an edition named in the page's description), and
the import cannot tell. **Where the record's ground rests on the year** (every ground but `artist`
and `cc0`; `GROUNDS_WITHOUT_THE_YEAR` in the import), the quoted words hold the year the ground
counts (`evidence.latest`), the credit is told so (`rests`), and its sentence says in its second
wording that the plate's public-domain ground rests on that date. On the ground `printed-by-1849`
that is the second way a file of Wikimedia Commons can quote its year, beside the date field of
its page (the table of "The seven grounds"): a page's date field can hold the day the file was
put there. The import refuses the note without `of`, with words quoted from another page than the
plate's own, with quoted words that do not hold the record's date, beside `year-not-known` and
with anything else in it. No plate came in with the kind itself, and the rule is shown on the two
made-up records and on the pack's one file of Wikimedia Commons on that ground.

**`two-years-on-page`: the plate's page gives two years.** Answered on 14 December 2026. The page
has one year in its date field, which the credit shows, and another elsewhere, and nothing that
was read says which of the two is the year of the plate:

```json
"date": "1877",
"notes": [{ "kind": "two-years-on-page", "other": "1861",
            "quotes": [{ "field": "Date", "words": "1877" },
                       { "field": "Source", "words": "<the words of the page's Source field, which end with (1861)>" }] }]
```

`other` is the other year, in four figures, which the credit's sentence gives. `quotes` hold both:
words of the page's date field with the year of the record's `date`, and words of another field of
the same page with the other year. **The note is allowed only on a ground that does not rest on the
year** (`artist`, `cc0`) or on a licence alone: a plate whose year is not settled cannot stand on
it. The import refuses the note on any other ground, where the other year is the year the credit
shows, where no quoted words of another field hold it, without the words of the date field, beside
`year-not-known` and with anything else in it. No plate came in with the kind itself, and the rule
is shown on the two made-up records.

**`year-not-known`: no fetched page and no lettering gives the plate's year.**

```json
"date": "year not known",
"notes": [{ "kind": "year-not-known", "read": ["the page's Date field", "the lettering under the picture"] }]
```

`read` names where a year was looked for and not found. The record quotes nothing under
`read.date`, and the credit says "year not known" where the year stands. Such a plate stands on
a ground that does not rest on its year, `artist` or `cc0`, or on a licence alone: the import
refuses the note beside any other ground, beside a year, and a record that says "year not known"
without it. A record with no word at all where the year stands is refused as before. No plate of
the pack has the note, and the rule is shown on a made-up record.

### How a name is tied

Asked and answered on 12 December 2026, with the rule above: where a plate letters another name
than its card's, the credit says which name the plate letters and what ties it to the card's
bird. The record says it in a note whose kind names what the tie rests on, and every piece of
the tie is quoted from a fetched page. No plate came in with these kinds themselves, and no
record that was in the pack was changed for them.

Before, a name was tied in ways that a credit did not say, and those ways stand: words of the
file's own page that give the card's scientific name, for a file found by the bird's name ("The
plates found by the bird's name", below); a line under `species` in `decisions.json`, for a plate
from a book that prints neither name of its card ("A plate from a book at the Internet Archive",
above); and `printedName` or `nameOfAnother`, each with its own sentence. Two ties were refused that a note can now carry: a
file whose page gives only another name and whose lettering is no title of the species' entry in
`scripts/species/wikidata.json` (`test/plates.test.mjs` said "no name lettered on the plate is a
title that the entry of the card's species has"), and a leaf of a book that letters no name at
all (the import said `"read.name": the name the plate prints for its bird, marked "on":
"plate"`).

Every such note has three things and nothing else: `name`, the name the plate letters, which the
credit prints; `readings`, the plate's lettering of that name as each of two readers read it,
both of which hold the name whatever capitals, marks and full stops they have; and `quotes`, the
words that tie the name, each with the field of the file's own page (`field`) or the address of
the other fetched page (`in`). The record also quotes the lettering under `read.name`, marked
`"on": "plate"`, and that quote holds the name too. A record has one such note at the most, and
has it in the place of `printedName` and `nameOfAnother`: a credit says one thing of the plate's
name.

**`name-tie-list`: the list of names that Wikispecies has for the card's bird.**

```json
"scientific": "Botaurus lentiginosus",
"read": { "name": [{ "on": "plate", "words": "ARDEA MINOR." }] },
"notes": [{ "kind": "name-tie-list", "name": "Ardea minor", "readings": ["ARDEA MINOR.", "Ardea minor"],
            "quotes": [{ "in": "https://species.wikimedia.org/wiki/Botaurus_lentiginosus", "words": "Ardea minor Wilson, 1814" }] }]
```

Every quote is of the page Wikispecies has for the card's own scientific name
(`https://species.wikimedia.org/wiki/` and the name with `_` for its space), which is a `species`
row of the fetch table, and one of them holds the name the plate letters. Volunteers write
Wikispecies, and the credit says so. It ties a file of Wikimedia Commons and a leaf of a book
alike. Where the page of a file found by the bird's name gives only another name, this note is a
second way to tie it, beside the two steps that end at `scripts/species/wikidata.json`.

**The tie is letter for letter** (answered on 13 December 2026). The quoted words hold the lettered
name as a whole name: no letter stands before it and none follows it (capitals, the marks over
letters, hyphens and full stops aside, as the import compares every name). A name that is only
the beginning of a longer word of the list is not in the list, and the import refuses it. One
difference is taken, and the credit tells it: where the list has the name in one other spelling
alone, which ends in "ii" where the plate letters a single "i", or the other way round (the
ending of a name made from a person's name, which old books write both ways), the note gives
the list's spelling under `listed`, the quoted words hold that spelling as a whole name, and
the credit's sentence gives both spellings and says that they differ by one letter at the end:

```json
"scientific": "Megascops kennicottii",
"read": { "name": [{ "on": "plate", "words": "SCOPS KENNICOTTI." }] },
"notes": [{ "kind": "name-tie-list", "name": "Scops Kennicotti", "listed": "Scops kennicottii",
            "readings": ["SCOPS KENNICOTTI.", "SCOPS KENNICOTTI."],
            "quotes": [{ "in": "https://species.wikimedia.org/wiki/Megascops_kennicottii", "words": "Scops kennicottii" }] }]
```

The comparison is the one of `name-tie-book-other-file`, below (`spelled()` in the import). A note
without `listed` is refused where the list has the name only in that other spelling, in words
that say so. `listed` is refused where it is the lettered name itself, where the two differ by
anything but that one letter, where the list also has the name as the plate letters it, where
the quoted words do not hold it as a whole name, and in a note of any other kind. Before this
the import looked for the lettered name anywhere in the list's words, found it as the beginning
of the longer one, and the credit then said that the list has the name the plate letters, which
was not so letter for letter. The three other kinds that hold a name to words of Wikispecies
(`name-tie-unlettered`, `name-tie-older` and `name-tie-page-name`) look for the name in the
quoted words as before; when this was built, each such name of the pack's records, eight names
of seven records with those of `name-tie-list`, stood in its list as a whole name.

**`name-tie-page`: the file's own page gives the card's scientific name.**

```json
"notes": [{ "kind": "name-tie-page", "name": "Vautour du Brésil", "readings": ["Vautour du Brésil.", "Vautour du Brésil"],
            "quotes": [{ "field": "Description", "words": "<the page's words that give the card's scientific name>" }] }]
```

For a file of Wikimedia Commons. Every quote is of the file's own page, with its field, and one
of them, in a field that is no category, holds the card's scientific name. The field beside a
quote of a file's page is typed and nothing reads it, so `check-fetched.py` holds the words
themselves: what such a note quotes from a field that is no category stands on the fetched page
outside its categories and outside its two lists of the pages that use the file. A name that
the page has only as a category it is filed under, or as the title of a page that shows the
file, is no word of the page's own, and a note that quotes it so is refused.

**`name-tie-category`: only a category of the file's page gives the card's scientific name.**

```json
"notes": [{ "kind": "name-tie-category", "name": "Lyncornis mindanensis", "readings": ["Lyncornis mindanensis", "Lyncornis mindanensis."],
            "quotes": [{ "field": "category", "words": "Lyncornis macrotis (illustrations)" }] }]
```

For a file of Wikimedia Commons whose page gives the card's scientific name in no words of its
own. The note quotes categories of the page and nothing else, each by its whole name, and one of
them holds the card's scientific name. The credit says what the page does, that it files the
plate under the card's bird, and no more: such a page can name the bird in its other words, by
its English name or by an older scientific name, so the credit does not say that nothing but
the category ties the plate (it said "only a category" until 13 December 2026). The import refuses the kind where the record quotes words
of the page, under `read.name`, that give the card's scientific name in another field: then a
category is not all that ties the plate, and the note is `name-tie-page`. `check-fetched.py`
holds each quoted category to the list of categories the fetched page is filed under: words that
stand elsewhere on the page are no category of it, and a hidden category, which is the site's
own housekeeping, is none either. A category that has no page of its own is one all the same,
by the name its link shows. **A file that comes in after this rule, that only a category
ties and that letters another name has this note**: `test/plates.test.mjs` fails on one without
it, and types the three files of the pack that came in before the note and say nothing of the
category in their credit (cards 256, 459 and 612), a list that only gets shorter.

**`name-tie-book`: the plate's own book gives both names.**

```json
"notes": [{ "kind": "name-tie-book", "name": "Ardea minor", "readings": ["ARDEA MINOR.", "Ardea minor"],
            "quotes": [{ "in": "https://archive.org/stream/<item>/<item>_djvu.txt", "words": "<the book's list of plates, or its account of the bird>" }] }]
```

For a plate from a book. Every quote is of a text of the plate's own book (a file of its item at
the Internet Archive, a row of the fetch table), one of them holds the name the plate letters and
one the card's scientific name.

**`name-tie-unlettered`: the leaf letters no name.**

```json
"notes": [{ "kind": "name-tie-unlettered", "name": "Ardea minor",
            "readings": ["no caption, no title and no number", "no lettering; a plate mark at the foot"],
            "quotes": [{ "in": "https://archive.org/stream/<item>/<item>_djvu.txt", "words": "<the book's list of plates, or its account of the bird>" },
                       { "in": "https://species.wikimedia.org/wiki/Botaurus_lentiginosus", "words": "Ardea minor Wilson, 1814" }] }]
```

For a leaf of a book that bears no name for its bird. The import asked every leaf for a name its
plate prints (`read.name`, marked `"on": "plate"`); it now takes this note in that name's place,
and nothing else. `name` is the name the plate's own book gives the bird, `readings` say in plain
words what each of two readers found lettered on the leaf, and neither holds the name. A quote of
a text of the plate's own book holds the name, and a quote of the page Wikispecies has for the
card's bird holds it too. The record quotes no name as read on the plate. That the account or the
entry of the list is the one of this leaf is read by a person and can be written down in the
plate's line under `species`; the note holds the words it rests on.

**`name-tie-older`: the file's own page gives an older name, which Wikispecies lists for the card's bird.**
Answered on 13 December 2026: a credit says what the tie of a name rests on. It is for a name
tied in two steps. The print letters a name that is in no list that was read. The file's own
page gives the plate another, older name, and the page Wikispecies has for the card's
scientific name lists that older name ("The plates found by the bird's name", below, has the two
steps and the line under `species` that says what the tie rests on).

```json
"scientific": "Leistes militaris",
"printedName": "Agelaius militaris",
"read": { "name": [{ "on": "plate", "words": "Agelaius militaris." },
                   { "in": "https://species.wikimedia.org/wiki/Leistes_militaris", "words": "Sturnella militaris (Linnaeus, 1758)", "note": "…" }] },
"notes": [{ "kind": "name-tie-older", "name": "Agelaius militaris", "older": "Sturnella militaris", "another": "Leistes defilippii",
            "quotes": [{ "field": "New Latin name", "words": "Sturnella militaris" },
                       { "in": "https://species.wikimedia.org/wiki/Leistes_militaris", "words": "Sturnella militaris (Linnaeus, 1758)" },
                       { "in": "https://species.wikimedia.org/wiki/Leistes_militaris", "words": "see discussion re Leistes defilippii sometimes called S. militaris." }] }]
```

It is none of the kinds above: the credit gives the name the print letters as it gives any
printed name (`printedName`, "The plate names this bird …"), and the note's sentence follows it
and says what the two pages say and no more. It does not say that the print's own name was
found in a list. `name` is the name the print letters, which the record quotes as read on the
plate and which is its `printedName`. `older` is the older name: words quoted from a field of
the file's page that is no category hold it, and so do words quoted from the page of Wikispecies
for the card's scientific name, which the record quotes under `read.name` too. `another` is
there only where those words of Wikispecies also say that the older name was used for another
bird: it is that bird's scientific name, which the words quoted hold, and the credit then says
the sentence in its second wording, with both names. The import refuses the note on a record
whose credit does not give the lettered name, with an older name that is the card's
scientific name or the lettered one, without words of the file's page or of Wikispecies that
hold the older name, with the page of another species, on a record that does not quote that
page of Wikispecies, with another bird that the words quoted do not hold, beside a note of one of
the kinds above (`name-tie-list` for one), beside `nameOfAnother` or `another-bird`, on a plate
from a book, and with anything else in it. The note is allowed only on a record whose line under
`species` says that the tie rests on Wikispecies: the import reads no such line, so
`test/plates.test.mjs` holds the pack's records to it. No plate came in with the kind itself.

**`name-tie-page-name`: the file's own page names the bird, and one other page ties that name.**
Answered on 14 December 2026: a name may be tied through one other page, where every step is quoted
and the credit says what the tie rests on. It is for a file of Wikimedia Commons whose print letters
no name of a bird, or a number alone, and whose own page names the bird by another name than the
card's and gives the card's scientific name nowhere. One other source says that the page's name is
the card's bird: the page Wikispecies has for the card's scientific name,

```json
"scientific": "Streptopelia chinensis",
"notes": [{ "kind": "name-tie-page-name", "name": "Spilopelia chinensis",
            "quotes": [{ "field": "category", "words": "Spilopelia chinensis (illustrations)" },
                       { "in": "https://species.wikimedia.org/wiki/Streptopelia_chinensis", "words": "Spilopelia chinensis" },
                       { "in": "https://species.wikimedia.org/wiki/Streptopelia_chinensis", "words": "Streptopelia chinensis" }] }]
```

or pages of categories of Wikimedia Commons:

```json
"scientific": "Cyanocorax formosus",
"notes": [{ "kind": "name-tie-page-name", "name": "Calocitta formosa",
            "quotes": [{ "field": "Description", "words": "« Garrula gubernatrix » = Calocitta formosa formosa (Subspecies of White-throated Magpie-Jay) - adult male" },
                       { "field": "category", "words": "Calocitta formosa (illustrations)" },
                       { "in": "https://commons.wikimedia.org/wiki/Category:Calocitta_formosa_(illustrations)", "field": "category", "words": "Cyanocorax formosus" },
                       { "in": "https://commons.wikimedia.org/wiki/Category:Cyanocorax_formosus", "words": "Species: Cyanocorax formosus (Swainson, 1827)" },
                       { "in": "https://commons.wikimedia.org/wiki/Category:Cyanocorax_formosus", "words": "Calocitta formosa (Swainson, 1827)" }] }]
```

It is none of the kinds above, and has no readings: the record quotes no name as read on the plate.
`name` is the name the file's own page gives the bird, which the credit prints, and words quoted
from that page, with their field, hold it. The words quoted from the other source hold that name and
the card's scientific name. They are of one source and not of both. Words of Wikispecies are of the
page it has for the card's scientific name, and have no field. Pages of categories are a chain that
begins at the file's own page: the first is the page of a category that the file's page is filed
under, which the note quotes from the file's page with the field `category`, and each further one is
the page of a category that a page before it is filed under, quoted from that page with the same
field. `check-fetched.py` finds every such category among the categories of the fetched page it is
quoted from, and every other quote among that page's words. The import gives the credit the name
and which of the two sources ties it (`by`), and the sentence has a wording for each: for
Wikispecies, that it gives the page's name and the card's scientific name for one species; for the
categories, that only categories of Wikimedia Commons tie the two names. The import refuses the note
on a record that quotes a name as read on the plate, where words quoted from the file's own page
give the card's scientific name (the page ties the plate itself), without words of that page that
hold the name, with no other page, with the page Wikispecies has for another species, with words of
both sources or of any other page, with the page of a category that no page quoted before it is
filed under, where the other source's words do not hold the page's name or the card's scientific
name, with the card's scientific name as the page's name, on a plate from a book, beside
`printedName`, `nameOfAnother` or `another-bird`, beside a note of another kind that says how a name
is tied, and with anything else in it. That the page's name is the card's bird stays a judgement of
the pages quoted, which volunteers write, and the credit says whose they are.

**`name-tie-other-file`: a name written by hand on the mount, which the page of another file ties.**
Of the same answer. It is for a print whose caption is no name of the card's bird and whose own page
gives the plate other names than the card's. A name is written by hand on the print's mount, and
the page of one other file of Wikimedia Commons, which is no plate of the pack, sets that name equal
to the card's scientific name:

```json
"scientific": "Lipaugus vociferans",
"read": { "name": [{ "on": "plate", "words": "Lathria cinerea Swains." }] },
"notes": [{ "kind": "name-tie-other-file", "name": "Lathria cinerea",
            "readings": ["Lathria cinerea Swains.", "Lathria cinerea Swains."],
            "gives": ["Lipangus cineraceus", "Muscicapa caerulescens", "Fraseria caerulescens"],
            "quotes": [{ "in": "https://commons.wikimedia.org/wiki/File:Lipaugus_vociferans_1845.jpg", "words": "« Lathria cinerea » = Lipaugus vociferans ( Screaming Piha )" },
                       { "field": "Old Latin name", "words": "Lipangus cineraceus" },
                       { "field": "New Latin name", "words": "Muscicapa caerulescens" },
                       { "field": "category", "words": "Fraseria caerulescens" }] }]
```

`name` is the hand-written name, which the credit prints. `readings` are that name as each of two
readers read it on the mount: the two are the same, letter for letter, and hold the name, and the
record quotes the name under `read.name`, marked `"on": "plate"`. `gives` are the names the file's
own page gives the plate, each as the page has it and each held by words quoted from that page; the
credit prints them, so that a reader sees that the plate's own page says something else. The words
of the other file's page hold the hand-written name and the card's scientific name together. The
import refuses the note with one reading or two that differ, with a name that the readings or the
record's quote of the plate do not hold, without `gives` or with a name there that no quoted words
of the file's own page hold, with words of more than one other page, of the plate's own page or of
a page that is no file page of Wikimedia Commons, where no quoted words of the other page hold both
names, where words quoted from the file's own page give the card's scientific name, on a plate from
a book, beside `printedName`, `nameOfAnother` or `another-bird`, beside a note of another kind that
says how a name is tied, and with anything else in it. That the other file shows the same print is
not held by any check: the tie is the hand-written name alone, and the credit says so.

**The pages these two kinds quote are rows of the fetch table.** The page of Wikispecies is a
`species` row, as for every tie that rests on it. The page of a category is a `category` row and the
page of the other file a `file` row, each without a card, with its address, the time of its
request, its size and its SHA-256, like every row. `test/plates.test.mjs` takes a `category` row
only for a page of a category of Wikimedia Commons that a note `name-tie-page-name` quotes, and a
`file` row only for a file page of Wikimedia Commons that is no plate's own and that a note
`name-tie-other-file` or a note `name-tie-book-other-file` (below) quotes; it fails on such a note
whose other page is no row of the kind its kind names. A file found by the bird's name whose record has a note of either kind has no line
under `species` in `decisions.json`: the note says the tie, and the test holds the file to it. No
plate came in with the two kinds themselves.

**`name-tie-book-other-file`: an older name on a print from a book that only the page of another file
ties** (answered on 14 December 2026). The two kinds above are for a file of Wikimedia Commons,
whose own page is quoted. A leaf of a book at the Internet Archive has no such page, and three
things can be so of it at once: its print letters a name that is no name of its card; its own book
gives the bird another name in its text, which is no name of the card either; and no text that is
a `book` or a `species` row of the fetch table has both that name and the card's, so that neither
`name-tie-book`, nor `name-tie-list`, nor a line under `species` can say the tie. Nobody reviewed
such a leaf's name by hand, so every step that ties the plate to its card's bird is quoted from a
fetched page that is a row of the fetch table, and none is inferred:

```json
"notes": [{ "kind": "name-tie-book-other-file", "name": "Havells Tern",
            "readings": ["Havells Tern", "Havells Tern"],
            "book": "Sterna Havelli", "older": "Sterna havellii",
            "quotes": [{ "in": "https://ia801408.us.archive.org/12/items/birdsofamericafr07audu/birdsofamericafr07audu_hocr_searchtext.txt.gz",
                         "words": "Tern, Sterna Havelli, Aud. Orn. Biog., vol. v. p. 122." },
                       { "in": "https://commons.wikimedia.org/wiki/File:Sterna_havellii_-_1820-1860_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ17900316.tif",
                         "field": "Old Latin name", "words": "Sterna havellii" },
                       { "in": "https://commons.wikimedia.org/wiki/File:Sterna_havellii_-_1820-1860_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ17900316.tif",
                         "field": "New Latin name", "words": "Sterna forsteri" }] }]
```

`name` is the name the print letters, which the credit prints. `readings` are that name as each of
two readers read it on the print: the two are the same, letter for letter, and hold the name, and
the record quotes the name under `read.name`, marked `"on": "plate"`. `book` is the name the
plate's own book gives the bird, a genus and one or two more words, held as a whole name by words
quoted from a text of that book (`in`: its address, a `book` row). The words quoted from the page
of ONE other file of Wikimedia Commons are the words of fields of that page, each with the page's
address (`in`) and its field (`field`): they hold the book's name, as a whole name, and the card's
scientific name.

**The spelling.** The book's name and the other page's older name are the same letter for letter,
capitals aside, or they differ in one thing alone: one ends in a single "i" where the other ends
in "ii", the ending of a name made from a person's name, which old books write both ways. The
note then holds the page's spelling as it stands (`older`), and the credit's sentence, in a second
wording, gives both and says that they differ by one letter at the end. Any other difference is
refused: two names that differ by another letter are two names, and the tie is then no tie. A
name that is only the beginning of a longer word of the page is not that name either. The import
has the comparison once (`spelled()` and `holds_name()`).

The credit's sentence says the three, the lettered name, the book's name and what the other page
gives, and that the tie rests on that one page. It does not say that the two files show the same
plate, and it does not say that the print's own title was found in a list: no fetched page says
either. That the page's older name is the card's bird stays a judgement of the page quoted,
written down in the note.

The import refuses the note beside a note of another kind that says how a name is tied, beside
`race-not-told`, `printedName`, `nameOfAnother` or `another-bird`; on a record that is no leaf of
a book; with one reading or two that differ, with a name that the readings or the record's quote
of the plate do not hold; where the print's lettering or the book's quoted words hold the card's
scientific or English name (the book then ties the plate itself: `name-tie-book`); without words
of a text of the plate's own book, or with words that do not hold the book's name; with a book's
name that is not a genus and one or two more words; with words of more than one other page, of
the plate's own leaf, of its book's page or of a page that is no file page of Wikimedia Commons;
with words of the other page that name no field; where the words of the other page lack the
card's scientific name, or hold no whole name that is the book's by the rule of the spelling;
with the page's spelling given where the two names are alike; and with anything else in it.
`check-fetched.py` finds the book's words in the fetched text, and holds each quoted field of the
other page to the table of information on the fetched page of that file: the field is a row of
that table, with the quoted words as its value. The tie rests on which field holds which name, so
words that stand elsewhere on that page are not enough.

The page of the other file is a `file` row of the fetch table, without a card, as for
`name-tie-other-file`. `test/plates.test.mjs` takes the note in the place of a line under
`species` for a plate from a book that prints neither name of its card ("A plate from a book at
the Internet Archive", above), and fails on a quote of a page that is no row of the table. The
two wordings of the sentence are rows of the translators' sheets that no language has translated.
No plate came in with the kind itself.

**The kind's second form: a leaf that letters no name of a bird, only its number** (answered on 14
December 2026). The plates of a report can be lettered with their number and nothing of the bird:
"Birds" and "Plate XXXV". Put in the place of a lettered name, such words would make the credit's
sentence call a plate's number a name. And what ties such a leaf to the words of its book is the
number: the text names the bird with the number of its plate. So the note has `number` in the place
of `name`:

```json
"notes": [{ "kind": "name-tie-book-other-file", "number": "Plate XXXV",
            "readings": ["Birds——Plate XXXV", "Birds——Plate XXXV"],
            "book": "Sialia arctica", "machine": "PLATE XXXY",
            "quotes": [{ "in": "https://ia801608.us.archive.org/7/items/reportsofexplora10unit/reportsofexplora10unit_hocr_searchtext.txt.gz",
                         "words": "(10.) SIALIA ARCTICA, Swainson, (p. 224.)—Arctic Bluebird. PLATE XXXY." },
                       { "in": "https://commons.wikimedia.org/wiki/File:Sialia_arctica.jpg", "passage": true,
                         "words": "Sialia arctica. Arctic Bluebird. (Modern nomenclature, Sialia currucoides, Mountain Bluebird)" }] }]
```

`number` is the plate's number in the words the print letters it in, which end with a Roman
number. `readings` are the print's lettering of it as each of two readers read it: the two are
the same and hold the number, and the record quotes the number under `read.name`, marked
`"on": "plate"`. The words the record quotes from the plate hold no word of the book's name: a
print that letters that name is the first form's. `book` is the name the plate's own book gives
the bird of that plate, as in the first form, and the book's quoted words that hold it **hold the
plate's number too**.

**The number.** The book's words have the number as the note gives it, letter for letter,
capitals aside; or with ONE letter otherwise, where the letter that stands in its place is no
letter of a Roman number (I, V, X, L, C, D, M): what a machine made of a worn letter, as "PLATE
XXXY" for the print's "Plate XXXV". The note then holds both as they stand, `number` and
`machine`, the number as the text has it. Any other difference is refused: a number that differs
by a letter of a Roman number is another plate's, and so is one that differs by two letters. The
import has the comparison once, beside the one for the spelling (`number_in()`).

**The other page** is quoted by its two fields, as in the first form, or by ONE passage of its
own text (`"passage": true`, and no `field`) that holds the book's name, by the rule of the
spelling above, and the card's scientific name: a page without a table of information says both
in one sentence of its description. `check-fetched.py` holds such a passage to the page's own
words: it stands on the fetched page of that file outside its categories and its lists of the
pages that use the file.

The credit's sentence says that the plate letters no name of a bird and gives its number, gives
the name that the text of its own book has for the bird of that plate, and says, in the first
form's words, that the page of another file gives that name as an older name of the bird it names
by the card's scientific name, and that the tie rests on that one page. It calls the number no
name. It does not say that the two files show the same plate, and it says nothing of a list of
names. It does not say either how the book's text has the number: the plate's row of its table
in this guide does.

The import refuses the form wherever it refuses the first (the two readings are here the readings
of the number); with a name beside the number; with a number that does not end with a Roman
number, that the readings do not hold or that the record does not quote as read on the plate;
where the print's lettering holds a word of the book's name, or the card's scientific or English
name; where the book's quoted words that hold the book's name lack the number by the rule above;
without `machine` where the text has the number with one other letter, and with it where the text
has the print's; with a passage beside a field, or with more than one; where the passage lacks
the card's scientific name or a whole name that is the book's; and with a passage on a note that
has a `name`. A book whose words hold one word of the card's English name, and not that name, is
not refused for it: the refusal of a book that names the card's bird asks for the name whole, in
both forms. The form's two sentences are rows of the translators' sheets that no language has
translated. No plate came in with the form itself.

**`name-tie-other-book`: a name on a print from a book that only a second book ties** (answered on
14 December 2026). A leaf of a book can letter a name that is no name of its card's bird today,
while neither its own book nor any list that was read has the card's scientific name as it is
written today. A second book can tie such a name all the same: it has the bird under a heading
with the lettered name, lists the plate there by its own work, its volume and its number, and
gives under the same heading a name whose species word is the card's. Nobody reviewed such a tie
by hand, so each of the three is quoted from a text of that book's scan, which is a `book` row of
the fetch table:

```json
"notes": [{ "kind": "name-tie-other-book", "name": "<the name the print letters>",
            "readings": ["<the lettering, as the first reader read it>", "<the same, as the second read it>"],
            "older": "<a name of two words under the same heading, whose second word is the card's species word>",
            "quotes": [{ "in": "<the address of the text of the second book's scan>", "words": "<the heading with the lettered name>" },
                       { "in": "<the same address>", "words": "<the words that give the name with the card's species word>" },
                       { "in": "<the same address>", "words": "<the line that lists the plate's own work under the lettered name>" }] }]
```

`name` is the name the print letters, which the credit prints; `readings` are that name as each
of two readers read it on the print, the same letter for letter, and the record quotes it under
`read.name`, marked `"on": "plate"`. `older` is a name of two words whose second word is the
species word of the card's scientific name, held as a whole name by the quoted words. Every quote
has the address of the same text (`in`): the note is for ONE other book. Among the quoted words
are a heading that holds the lettered name, and a line that holds the lettered name and the title
of the record's work, without its article: the line that lists the plate.

The credit's sentence says what the second book says, the lettered name and the name with the
card's species word, and that the card's scientific name as it is written today stands in
neither book. It does not say that the older name is the card's bird, and not that the listed
plate is this plate: both stay judgements of the words quoted, written down in the note. A plate
with this note keeps its line under `species` in `decisions.json`, which says what the tie rests
on as the note does; the note says it in the plate's credit.

The import refuses the note on a record that is no leaf of a book; with one reading or two that
differ, with a name that the readings or the record's quote of the plate do not hold, and where
the print's lettering holds a name of the card itself; without `older`, or with an `older` that is
not a name of two words whose second word is the card's species word; with a quote of the
plate's own book (what that book says of its plate's name is `name-tie-book`'s), of two other
texts, or of a page that is no text of a book's scan at the Internet Archive; where the quoted
words hold the card's scientific name (the tie is then plain); where no quoted words are a
heading with the lettered name; where no quoted line holds the title of the record's work, or
that line lacks the lettered name; where no quoted words hold `older` as a whole name; beside
another note on how a name is tied, beside `race-not-told`, `name-word-unsure`, `printedName` or
`nameOfAnother`; and with anything else in it. `check-fetched.py` finds the quoted words in the
fetched text of the second book. `test/plates.test.mjs` fails on such a note whose text is no
`book` row of the fetch table. The sentence is a row of the translators' sheets that no language
has translated. No plate came in with the kind itself.

**What stays refused**, by the import unless another check is named: a tie with nothing quoted
from a fetched page (no `quotes`, words without their field or their page, words read on the
plate); quoted words that the fetched page does not hold (`check-fetched.py`); a tie to another
species than the card's (the list of another species' page, a list or a book that does not have
the name the plate letters, a list that has it only as the beginning of a longer word, words that
give another scientific name than the card's, a category
of another bird; the note `another-bird` stays card 286's alone, and no tie stands beside it);
and a tie that rests on a search's table, on a line of `decisions.json` or on a sentence of
whoever found the plate (a page that is not the one the kind names, and anything in the note
beyond its name, its readings and its quotes). Also refused: one reading, a reading without the
name, a name that is the card's own, a name the record does not quote as read on the plate, two
such notes, and a kind on the wrong kind of source. `test/plates.test.mjs` shows each on a
made-up plate or on a changed copy of a file of the pack.

**A painted scene that an edit took away.** This is no note: it is said by the edit, of the
same answer. The cutter cannot take every bird out of its painted scene: a white bird against a
pale sky has no outline it can follow, and the list of painted scenes says so of such a plate
(`skipped`: "The bird cannot be taken out of its painted scene whole"). The style tool can,
after the plain cut: by the bird's mask, with what its rules let stay under the bird, a perch
or a soft patch of the ground, the rock or the water the bird is on. Such a plate comes in like
any edited plate, and three things say it:

- its record has the `edit`, whose operation `remove-background` keeps the bird's mask, and no
  `scene`: the cut left nothing out, and `picture` is the plain cut with the scene in it;
- its credit says what was done and what stays, in the edit's words and the import's order:
  "Edited for Wingsearch: background removed, edges softened" where a soft patch stays under the
  bird, "background removed" where nothing does. No sentence is typed, and the credit has no
  sentence "painted scene removed", which is the cutter's;
- the row of its leaf in the list of painted scenes, where the leaf has one, says `in`, with
  its batch.

The import refuses: a row `in` whose record says neither `scene` nor has an edit that takes the
background away with the bird's mask (a record without an `edit`, an edit without that mask, an
edit that only fades an edge); a row `in` whose leaf is not the record's; and, as before, a
credit that is not what the operations did, so that a credit cannot lack the softened edge of
what stays. Every check of a picture stands as it was. A plate whose scene the cut left out and
that was edited afterwards goes on saying both ("Four answers of 11 December 2026"): a cut that
leaves a wash or a rectangle out is the cutter's way whatever edit follows it, and a record of
such a cut without `scene` is refused as before. The rule is shown on a plate of the pack whose
leaf is given a row (`test/plates.test.mjs`). Such a row is counted with the rows that are `in`;
its plate is none of the plates whose painted scene the cut left out, which are counted by the
records that say `scene`, and the tests hold every such count, and the credits that say
"painted scene removed", to those records.

**A reason can lose its last plate.** The plates that were held back for what a note now says
leave the held list as they come in. Every sentence that counts or names a reason a plate is
held back for (the list of all credits, the paragraph of numbers and the list of the reasons in
this file, the project notes) names a reason exactly while a plate is held back for it, and
`test/plates.test.mjs` fails both ways: on a clause without a plate and on a plate without a
clause.

## Holding a plate back, and bringing it back

A plate that should not be shown for now keeps its record. It gets one line under `held` in
`decisions.json`, with the reason and what the reason rests on: the page's words (`words`), the
licence the page states (`licence`), or what a look at the cut showed (`seen`). These are the
reasons a plate is held back for today, an item a reason. The list names a reason while a plate
is held back for it and no longer: `test/plates.test.mjs` fails on an item without a plate and on
a plate without an item, and holds the paragraph of numbers at the head of this file, the
sentence of `CLAUDE.md` and the sentence a visitor reads in the list of all credits in the same
way.

<!-- held -->
- **The file was changed after the scan was made** (the page says so, in its file history).
  Such a plate may be shown since 11 December 2026, where its record quotes the page's words
  ("Four answers of 11 December 2026", above). The plates that are still held back for it wait
  for their plate: each has its record of the first import or of the day it was found, and no
  picture in the pack yet.
- **The page says that the plate shows another bird than the card's** (the Emu's plate, card 286:
  its page says the plate is "of (Dromaius parvulus) which is now a synonym of the Kangaroo Island Emu (Dromaius baudinianus)", and that "the specimen was later shown to come from King Island instead") and (the Willow Tit's plate, card 445, which was found by the bird's name: its page
  says that the plate shows a Coal Tit above and the Willow Tit below, the plate prints one title
  over both figures and no word at either, and the scan's right edge cuts the lower figure's tail
  and wing). The Emu's record has the note that lets a credit name the other bird, and its plate is
  held back for a second thing, which its line says after the page's words: its ground
  ("The plates that came in after the answers: cards 186, 286, 312, 649 and 679", above).
- **The cut loses a pale bird with the paper**.
- **The bird cannot be taken out of its painted scene whole**, for a plate from a book ("Painted
  scenes", above).
- **The plate is to be looked at again**: a plate that the pack's files hold, held back until a look has settled what
  its line names ("A plate that the pack's files hold can be held back to be looked at again", below).
<!-- /held -->

A line looks like this:

```json
"309": { "bird": "Major Mitchell's Cockatoo", "why": "The file is not the scan as it was made. …", "words": "Vlek verwijderd" }
"505": { "bird": "Common Tern", "why": "The cut loses the bird. …", "seen": "the terns' white bodies are cut away, and patches of the rock behind them are left in their place" }
```

**A plate that the pack's files hold can be held back to be looked at again.** Its record, and
its masks where it was edited, stay; the reason says that and what is to be looked at, and `seen`
has the same words:

```json
"<card>": { "bird": "<the card's bird>", "why": "The plate is to be looked at again. <what is to be looked at>", "seen": "<what is to be looked at>" }
```

It is the one reason that the list of all credits has no clause for: that sentence tells a
visitor why a bird that could have a plate keeps its silhouette for good or until another file
is found, and this is a plate that waits for a look. The paragraph of numbers at the head of this
file, the list above and the sentence of `CLAUDE.md` count it while a plate is held back for it,
and `test/plates.test.mjs` holds them to that as for every reason.

A plate whose painted scene the cut left out keeps its row in the list of painted scenes while it
is held back this way, with the state `in` and its batch: the row says that the plate was brought
in, and the line under `held` that it is out for now. Its record goes on saying `scene`; the
numbers of this file that count the painted scenes by the state of their rows count it, and the
numbers that count the plates of the pack do not. No other reason holds such a plate back.

A plate of a bird that the hand review dropped (`again` in `decisions.json`) keeps its line under
`again` while it is held back this way. That line says "held back for that" of a plate that is
held back for what the bird's first file was dropped for, and of no other, and a plate that
waits for a look is not held back for that.

The next run of the import takes its picture out of the pack, and with it the credit and the
place in the index; the site's count of plates, the list of credits and the note that opens when
the pack is chosen follow, because they are counted from those. To bring the plate back, take the
line out and run the import with the folder that holds its picture. The record still pins the
picture's size and SHA-256 (for a plate that was edited, the edited picture's: `edit.picture`),
so only the same picture comes back. `test/plates.test.mjs` does both,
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
on that folder. `test/plate-style.test.mjs` holds the plates that were edited after the cut ("The
edit", above).

## Where the first 403 plates come from

They were picked by the plate survey, a separate working folder that is not part of this
repository. For each bird it searched Wikimedia Commons for a public-domain natural-history plate
of that species, graded what it found ("good" or "usable"), re-checked the licence of each pick
and cut the scan to the card. The cutting is plain code: colour distance from the paper, cropping,
resizing. In the cut nothing is redrawn, recoloured, flipped or retouched. A plate that was edited
afterwards says so in its credit: a frame or a painted background was taken away, or a cut edge
softened, by plain code, and where a background was taken away a segmentation model marked where
the bird is ("The edit", above). No picture here was made by an AI model, and no model drew,
filled or recoloured a pixel of one. `records.json` names the survey's commit. The plates from books at the
Internet Archive are not the survey's: they were found by a search of the Archive's bird books for
the birds that had no plate, and cut here.

The survey's picks are where the list of files comes from; its reading of the pages is not what
the records rest on. Every one of their renditions and file pages is in `fetched.tsv` as it was
fetched on 4 December 2026 (399 of each, since the American Bittern's plate, the Black Vulture's,
the Crimson Topaz's and the Laughing Kookaburra's are taken from other files: "The American Bittern's wider scan", "The plates of 10 December
2026" and "The print that became the Laughing Kookaburra's plate on 13 December 2026: card 303", below). Each rendition is byte for byte the file the survey cut, and the
survey's cutter, which is `cut-plate.py` here, cuts the pack's exact picture from it. Each record was then brought up
to its page as fetched: titles lost an author's name the survey had put before them, years the
survey had worked out gave way to the page's own date, and a year of death no file page states is
quoted from the person's own page on Wikimedia Commons. `test/plates.test.mjs` holds what was kept
of the first import (the bird, the file, the picture and the survey's notes of every plate) by
hash. The hash was renewed for each card that left, cards 4, 32, 303 and 2032, and for those alone, and the
test shows that it was: with the line the first import had for each of them put back, the 403
lines give the hash the test had at first.

**Which way a plate faces is not checked.** `plateFaces` is the survey's automatic reading of each
plate. The survey calls these calls noisy (of 409 scans it read twice, 99 came out opposite), and a
look at 56 of the plates found at least 4 read the wrong way, in both directions. The site does
not rely on it: a card that shows a plate always shows the printed direction beside it.

## The plates found by the bird's name

Ninety records are of files of Wikimedia Commons that the survey did not pick. Twenty came
first: 18 plates of
the pack and two that were held back from the start (the Many-Colored Fruit-Dove's, card 312, whose page states CC BY 2.0 beside its public-domain mark, in the pack since 12 December 2026 with the credit of that licence in its record ("The plates that came in after the answers: cards 186, 286, 312, 649 and 679", above), and the Common Crane's, card 500, whose
file's embedded data name a holder of a copyright, in the pack since 13 December 2026 with those rows quoted in its record ("The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", below)). Pesquet's Parrot's, card 322, was held back from the start as well, because its file was uploaded a
second time ("The file histories were read", below), and is in the pack since it was answered, on 11 December 2026, that such a file
may be shown where its record quotes what the page says was changed ("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below). They are for birds that had no plate.
Three of the other seventy came on 7 December 2026, each through an edit after the cut ("Three more files",
below); until there, this section is about the twenty. Thirteen more follow
("More files found by the bird's name", and after it the paragraph on the files that were cut
later for an edit), the sixteen that came on 9 December 2026 after them ("The plates that came on
9 December 2026"), and the nine that came on 10 December 2026 after those ("The plates of 10
December 2026"); two of the nine are for birds whose plate of the first import was held back. Nine more of that day
follow those ("More plates of 10 December 2026").
Five more are told after them ("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026"): their pictures were cut on 10 December 2026 as well,
and the row of each names a fault that stays.
The other fifteen are told in the parts that follow that one, and in one part above:
eight under "The plates that were edited on 11 and 12 December 2026", of which the Great Potoo's (card 631), the Spotted Nothura's (card 684) and the Strange-Tailed Tyrant's (card 687) are held back;
the Little Tinamou's (card 646) under "The plates that were cut on 11 December 2026";
the Nicobar Pigeon's (card 465) and the Blue-Grey Tanager's (card 612) under "The plates that were cut on 12 December 2026: cards 465, 612 and 708",
whose third plate is a leaf of a book;
the Peaceful Dove's (card 321) under "The plate that was edited on 12 December 2026: card 321", which ends this section;
and three whose pictures were cut on 10 December 2026, the White-Breasted Woodswallow's (card 354), the Ruddy Turnstone's (card 562) and the Marsh Seedeater's (card 649),
under "The plates that came in after the answers: cards 113, 354, 562 and 649", above.

**How they were found.** By the bird's name, on 4 and 5 December 2026: the page of the category that
Wikimedia Commons keeps under the card's scientific name (`Category:<Genus species>`) and under
each older name on record for the species, the subcategories of such a page that are named for
illustrations or for a plate book, and the pages of the files those list. Each was asked for by
its own address, one request at a time and at least five seconds apart: no search and no API.
The pages that led to a file are not in `fetched.tsv`; the table has the file page and the
rendition of each of the twenty records, each fetched once.

**What ties a plate to its bird is a name that was read,** not how the bird looks. Nineteen of
the twenty records quote, under `read.name`, the words of the plate's own file page that give
the card's scientific name, and `check-fetched.py` finds them there. Eight of the files are from
one collection, the *Iconographia Zoologica* of the University of Amsterdam, whose pages give an
old and a new Latin name in fields of their own; four of those files are named after the old one
(*Estrilda amandava*, *Conurus monachus*, *Astur magnirostris*, *Syrnium torquatum*), and what
the record quotes is the page's new name. `test/plates.test.mjs` fails on such a record without
the quote. That the page is right about the bird is still the page's word, as it is for the
first 403.

**One page gives only an older name.** The Golden-Headed Manakin's file (card 627), one of the
eight of that collection, has *Pipra erythrocephala* as its old and as its new Latin name, and
the card's name, *Ceratopipra erythrocephala*, stands nowhere on the page. It is tied in two
steps, which a line under `species` in `decisions.json` writes down, as for a plate from a
book. The page's words, quoted under `read.name`, give the species word of the card's name
under an older genus. And the caption the print is lettered with, "Manakin à tête d'or", quoted
under `read.name` as words read on the plate, is the title of the French article in the entry
that `scripts/species/wikidata.json` has for the card's species (Q27075189); that file is the
repository's own, so `test/plates.test.mjs` holds both steps and the line to it, and shows each
failing. That a species word under another genus is the same bird is a judgement, as it is for
the plates from books, and the line says it.

**The second step may rest on Wikispecies** (answered on 13 December 2026). An entry of
`scripts/species/wikidata.json` that has no title of an article can never be met by a name
lettered on a print. For such a file the second step is the page Wikispecies has for the card's
scientific name, a `species` row of the fetch table: the record quotes, under `read.name` with
that page's address under `in`, words of the page that hold the older name the file's page
gives, and the line under `species` says that the tie rests on Wikispecies. Everything else of
the two steps stands: the page's own words give the older name, and the line names that name,
the card's scientific name, the species' entry and what the print is lettered with.
`test/plates.test.mjs` holds it and shows it failing: on words of Wikispecies that do not hold
the older name, on a quote from the page of another species, on the quote taken out, on a line
that does not say what the tie rests on and on a line that does not name the print's lettering.
`check-fetched.py` finds the quoted words on the fetched page, and the test of the fetch table
holds every quote of Wikispecies to the page of the card's species. Volunteers write
Wikispecies; that the older name is the card's bird stays a judgement, written down in the line.

The same print letters no name of anyone who drew or engraved it, and its page has no artist or
author field, so its credit says "artist not named" ("A plate can name nobody", above) and its
record quotes the lettering of the sheet that was read under `read.artist`, as words read on the
plate: the captions of its two prints and a line written by hand beside the first. A later
reading of the scan also found faint words in pencil and the number 577 on the sheet, which the
record does not quote; neither names anyone who drew the print.
Words read on a plate are quoted for a file of Wikimedia Commons only where it was found by the
bird's name, and only for the artist's line and for the bird's name: the test fails on any
other. The plate stands on `old-publication`: the page's date field says "between 1700 and
1880", and the page states that the work is in the public domain where the term is the author's
life plus 70 years. No year of anyone's death is used.

**The file histories were read.** A file of Wikimedia Commons can be uploaded again under its
name, and its page lists every version with the uploader's words for it. Nineteen of the twenty
files have one version, the upload itself. Pesquet's Parrot's (card 322) has two: the first of
23 April 2013, 514 by 866 pixels, and the current one of 24 April 2013, 1,927 by 2,306 pixels, from
another uploader, with the words "higher resolution, color, brightness". The page does not say
whether that is a better scan in the first one's place or a scan whose colour and brightness
were changed. The pack kept a file out on such words then (seven of the first import: "light
levels, colour balance", "colors and contrasts" and the like), so this plate was held back too, from the start. It is in the pack since it was answered, on 11 December 2026, that a file
whose page says it was changed after the scan may be shown where the record quotes what the page says was
changed: the record quotes the entry's words, "higher resolution, color, brightness", under `pageSays.changed` ("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below).
None of the twenty pages has an "Other versions" field or a category for retouched pictures.
Two things keep a file's history from going unread again. `check-fetched.py` counts the versions
in the file history of every fetched file page and refuses a record whose `pageSays.versions`
says another number (a record gives the number where there is more than one). And
`test/plates.test.mjs` fails on a plate found by the bird's name whose file has more than one
version, unless it is held back by a line that quotes the entry of the current version or, since
11 December 2026, its record quotes what that entry says was changed (`pageSays.changed`): the hand
review read those entries for the first import, and nobody reviewed these plates by hand.
**One kind of newer version changes nothing of the picture, and a plate with it may be in the
pack** since 10 December 2026: a bot's quarter turn of the file, which the file history enters as
"Bot: Image rotated by 90°". Such a record says how many versions the file has and quotes the
words of every entry after the first, the newest first (`pageSays.turned`). The import takes
those words and no others, `check-fetched.py` finds each at the end of its row of the fetched
page's file history, and the test then asks for no line under `held`. A file that was changed in
any other way after the scan was made was kept out until 11 December 2026; it may be shown since,
where its record quotes what its page says was changed ("Four answers of 11 December 2026",
above).

**The cut.** The pictures were cut on 5 December 2026 by `cut-plate.py`, from the renditions in
the table; eleven of the twenty with settings, which are in the record's `cut` ("The cut", above),
and `cut-plate.py --check` makes each of them again, byte for byte. Each cut was looked at
beside its scan twice, the second time by a reader who had only the scan, the cut and the names
on record for the bird. A plate is here only where both looks took the cut for the whole bird
and the plate for the card's bird; where a look found a fault, the plate was cut again with
other settings of the same cutter and looked at again from the start, or left out. Then a script
searched each of the seventeen pictures that were cut for the pack (the sixteen it showed then and
Pesquet's Parrot's, which was held back then) for paper kept as picture (opaque pixels of
the page's own colour), and every patch of 40 pixels and more was read against the scan,
enlarged; for the Red Avadavat, which was searched later, every patch of 27 pixels and more. The
Golden-Headed Manakin's picture, which came into the pack after the others, was looked at twice
in the same way and is not one of those seventeen. The
patches that are bare paper are the five listed under "The cut"; the others are a bird's own
white or pale parts, or a pale perch.

**What these records do not have.** `speciesCheck`, `plateFaces` and `printedFaces` are notes of
the survey, and nobody made those readings for these plates. `grade` is the note made when the
plate was found, in the survey's two words.

**Three more files.** Three records of this kind came after the twenty: the White-Headed Duck's
(card 443), the Yellow-Eyed Penguin's (546) and the Harpy Eagle's (634). They were found in the
same search by the bird's name, and their file pages and renditions were fetched on 4 December
2026, each once; the table has them. Each record quotes its own file page for the card's scientific
name, and each file has one version. The plain cuts, made on 7 December 2026 by `cut-plate.py` with
the cutter's own numbers, were not fit to show: the White-Headed Duck (443) and the Yellow-Eyed
Penguin (546) stand in a painted scene, which the plain cut keeps as a block; the Harpy Eagle (634)
stands before painted hills, of which the plain cut keeps blotches, while it takes the bird's white
front for paper. Each plate is in the pack through an edit after the cut ("The edit", above): its
record pins the plain cut as `picture` and the edited picture as `edit.picture`, and its row in the
table there says what was done. Each edited picture was looked at beside its scan by a verifier who
had not made its mask. The Harpy Eagle's was sent back once, for a notch in the pale forehead above
the bill, mended in the bird's mask and passed by a second verifier. The search for paper kept as
picture that is described above was not run on these pictures: what shows of them is what the
bird's mask and the perch's or the ground's keep. What a verifier saw and let pass as small: on the
White-Headed Duck's picture a wedge of the plate's ground is kept between the two legs under the
belly (some 2 by 7 pixels of the card, inside the bird's mask) and a wedge of paper of 2 by 3
pixels between the tail's two feather tips, which show on a dark ground only, and the rock's right
lower tip ends at about 60% of its strength and not in nothing; on the Yellow-Eyed Penguin's
picture three or four half-clear pixels at the breast's edge carry a faint olive or pink tint,
where the head and the neck stripe of the penguin behind touch it, and hair-thin strokes under the
tail's tip are left out; on the Harpy Eagle's picture the edge of the lower belly's front runs one
to two and a half pixels of the card inside the dotted outline the plate draws there (over some
fifty rows of the scan), so that stretch of the dotted line is not in the picture, and a few single
pixels at the seams of the feet and the rock are partly see-through.

### More files found by the bird's name

<!-- more-by-name -->
Seven more records are of files of Wikimedia Commons that were found in the same way, on 4 December
2026, on the pages of the categories under the card's scientific name, for birds that had no plate.
Their file pages and renditions are in `fetched.tsv` as they were fetched on 4 December (two
renditions on 5 December: the file itself, where it is smaller than a rendition 960 pixels wide),
each once, and each record quotes under `read.name` the words of its page that give the card's
scientific name, as nineteen of the twenty that came first do. The pictures their records pin were cut on 7 December by
`cut-plate.py`, two of them from a box inside a ruled frame. None of these plain cuts could enter
the pack as it was: six of the plates are in the pack edited after the cut ("The edit", above), one of them, the Princess Stephanie's Astrapia's, since 12 December 2026 ("The plates that came in after the answers: cards 216, 326 and 583", above), and one is held back.
<!-- /more-by-name -->

| plate | what became of it |
|---|---|
| Princess Stephanie's Astrapia (326) | held back from the start, and in the pack since 12 December 2026, edited after the cut ("The plates that came in after the answers: cards 216, 326 and 583", above). The file has two versions: the first of 16 April 2021, and the current one of 3 May 2021, entered with the word "lightened"; the file's embedded data names GIMP as the software used. So the file is not the scan as it was made, and the plate was held back as Pesquet's Parrot's was (that plate is in the pack since: "The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below), until the first answer of 11 December 2026 let such a plate be shown. Its record also named a painter who died less than 100 years ago (Gyula Madarász, 1931) beside a ground that rested on the year 1885; it came in on the ground `died-by-1955` |
| Red-Crowned Crane (418) | in the pack, edited after the cut. The page names the Naturalis Biodiversity Center as where the sheet is from and asks that it is named as the source; the credit names it |
| Willow Tit (445) | held back. The plate shows two kinds of tit, and its page says which is which: "On top: Coal tit [Periparus ater (Linnaeus, 1758)]; below: Willow tit". The plate itself prints one title over both figures, "PARUS PALUSTRIS.", and no word at either (read on the scan, which no script reads), so nothing printed names a figure as the card's bird; and the scan ends through the lower figure's tail and the tip of its nearer wing. An edit after the cut takes a figure out of such a plate only where the plate's own words name it and the scan has it whole, so none was made. The file's rendition is the file itself, fetched on 5 December |
| Amazon Kingfisher (599) | in the pack, edited after the cut. The page names John Gerrard Keulemans with his life dates as the one artist and gives no work and no year, so the credit says "before 1912", the year he died. It also notes that the site the file was taken from claims a copyright, and that this does not apply because the author died more than 70 years ago; the record keeps that note. The plate prints no name; the two birds were read as one kind, the male and the female. The file's rendition is the file itself, fetched on 5 December |
| Jabiru (639) | in the pack, edited after the cut. The file's name and its Description call the bird *Mycteria americana*, an older name; the page files it under the category "Jabiru mycteria (illustrations)", which the record quotes for the card's scientific name, and the print itself is lettered "Le Jabiru, de Cayenne" (read on the scan, which no script reads). A slip with another print is pasted on the sheet beside the plate; nothing of it is in the picture |
| Southern Rough-Winged Swallow (681) | in the pack, edited after the cut. The page's Author field names Richard Bowdler Sharpe, with his life dates, and nobody else, and the page does not say who drew the book's plates. The file shows no lettering (the scan ends inside the print); the four swallows were read as one kind, old and young. Who drew the plate was read at the Internet Archive on 8 December 2026 ("Who drew the Southern Rough-Winged Swallow's plate", below): the credit names Claude W. Wyatt, and so does the line about the ground |
| Sungrebe (690) | in the pack, edited after the cut. The bird stands on a bank with both feet drawn: it is not a swimming bird. The page gives the print's date as "between 1700 and 1880", which is a catalogue's bracket, so the credit says "before 1804", the year its artist died |

**The files that were cut later, for an edit.** The same search found files whose plain cut was
not taken then, because it lost a pale bird with the paper or kept a painted scene as a block.
Their file pages and renditions were fetched on 4 December 2026 with the others, each once, and
are in `fetched.tsv`. On 7 December 2026 each was cut from its rendition with the cutter's own
numbers, which is the record's `picture`, and gone through for an edit ("The edit", above): an
examiner, then a verifier who had not made the masks. The plates that came into the pack this
way, each a row of the table of the plates that were edited:
the Boat-Billed Heron's (card 615),
the Least Seedsnipe's (card 642),
the Magenta Petrel's (card 528),
the Mute Swan's (card 173),
the Philippine Eagle's (card 413)
and the Sandwich Tern's (card 564).
Eight more files of that search are in the pack through an edit after the cut and are told
above, each where it came ("Three more files" and "More files found by the bird's name"):
the White-Headed Duck's (card 443),
the Yellow-Eyed Penguin's (card 546)
and the Harpy Eagle's (card 634),
and the Red-Crowned Crane's (card 418),
the Jabiru's (card 639),
the Southern Rough-Winged Swallow's (card 681),
the Sungrebe's (card 690)
and the Amazon Kingfisher's (card 599).
Sixteen more files that the same search found came into the pack on 9 December 2026 through an edit
after the cut and are told below ("The plates that came on 9 December 2026"):
the Brahminy Starling's (card 452),
the Brazilian Merganser's (card 616),
the Eurasian Coot's (card 381),
the Great Eared Nightjar's (card 459),
the Great Kiskadee's (card 630),
the Greater Rhea's (card 633),
the Inca Tern's (card 638),
the Italian Sparrow's (card 515),
the Large-Billed Crow's (card 405),
the Olive-Backed Sunbird's (card 410),
the Paradise Tanager's (card 658),
the Pheasant Coucal's (card 323),
the Red-Vented Bulbul's (card 419),
the Sunbittern's (card 689),
the Wattled Jacana's (card 702)
and the Zebra Dove's (card 447).
The files that came on 10 December 2026 were cut on that day and gone through for an edit in the
same way. Those of them that are in the pack through an edit are told below, each where it came
("The plates of 10 December 2026"):
the Bali Starling's (card 448),
the Iberian Magpie's (card 514),
the Black Noddy's (card 273),
the White-Tipped Dove's (card 706),
the King Vulture's (card 641),
the Black Vulture's (card 32),
the Wood Stork's (card 256),
the Andean Cock-of-the-Rock's (card 603)
and the Crimson Topaz's (card 2032).
Nine more files that the same search found came into the pack on 10 December 2026 through an edit
after the cut and are told below ("More plates of 10 December 2026"):
the Bananaquit's (card 606),
the Crested Oropendola's (card 623),
the Firewood-Gatherer's (card 626),
the Hoatzin's (card 635),
the Muscovy Duck's (card 651),
the Red-Necked Avocet's (card 332),
the Scaled Quail's (card 219),
the Southern Screamer's (card 682)
and the Sulu Hornbill's (card 470).
Five more files of Wikimedia Commons had their pictures cut on 10 December 2026, went through an edit
after the cut and are told below ("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026"):
the Baya Weaver's (card 361),
the Chiloé Wigeon's (card 618),
the Masked Lapwing's (card 313),
the Rufous-Collared Sparrow's (card 671)
and the Spoon-Billed Sandpiper's (card 432).
Five more files found by the bird's name are in the pack through an edit after the cut and are told below
("The plates that were edited on 11 and 12 December 2026"):
the Horsfield's Bronze-Cuckoo's (card 296),
the Ruddy Ground Dove's (card 668),
the Southern Lapwing's (card 680),
the Stork-Billed Kingfisher's (card 436)
and the Tropical Royal Flycatcher's (card 695).
One more file of Wikimedia Commons had its picture cut on 11 December 2026, went through an edit
after the cut and is told below ("The plates that were cut on 11 December 2026"):
the Little Tinamou's (card 646).
Two more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut and are told below ("The plates that were cut on 12 December 2026: cards 465, 612 and 708"):
the Blue-Grey Tanager's (card 612)
and the Nicobar Pigeon's (card 465).
Three more files of Wikimedia Commons had their pictures cut on 10 December 2026, went through an edit
after the cut and are told above ("The plates that came in after the answers: cards 113, 354, 562 and 649"):
the Marsh Seedeater's (card 649),
the Ruddy Turnstone's (card 562)
and the White-Breasted Woodswallow's (card 354).
One more file found by the bird's name is in the pack through an edit after the cut and is told below
("The plate that was edited on 12 December 2026: card 321"):
the Peaceful Dove's (card 321).
One more file of that search was held back from the start, until the answers of 11 December 2026,
went through an edit after its cut and is told above ("The plates that came in after the answers: cards 216, 326 and 583"):
the Princess Stephanie's Astrapia's (card 326).
One file of Wikimedia Commons whose picture was made on 12 December 2026 went through an edit
after the cut and is told below ("The plate that was cut on 12 December 2026: card 37"):
the Black-Crowned Night-Heron's (card 37).
One more file of that search was held back from the start, until 12 December 2026,
went through an edit after its cut and is told above ("The plates that came in after the answers: cards 186, 286, 312, 649 and 679"):
the Many-Colored Fruit-Dove's (card 312).
Two more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut, were held back until 13 December 2026 and are told below ("The plates that came in on the answer of 12 December 2026: cards 60, 151, 187 and 220"):
the Canada Goose's (card 60)
and the Pied-Billed Grebe's (card 187).
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The plates that came in after the answers of 12 December 2026: cards 431, 442, 455, 479 and 491"):
the Daurian Jackdaw's (card 455).
Two more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut and are told below ("The plates that came in after the answers: cards 610 and 677"):
the Blue-Black Grassquit's (card 610)
and the Shiny Cowbird's (card 677).
Two more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut and are told below ("The plates that were cut on 12 December 2026: cards 230 and 499"):
the Black-Necked Grebe's (card 499)
and the Squacco Heron's (card 230).
One more file of Wikimedia Commons had its picture cut by 12 December 2026, went through an edit
after the cut and is told below ("The plate that came in for a bird whose first file was dropped: card 39"):
the Black-Necked Stilt's (card 39).
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The plates that were cut on 12 December 2026 and mended on an answer of that day: cards 38, 154 and 213"):
the Black-Headed Gull's (card 38).
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The plate that was cut on 12 December 2026: card 250"):
the Whooping Crane's (card 250).
Two more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut and are told below ("The plates that came in after the answers of 12 December 2026: cards 420 and 421"):
the Red-Wattled Lapwing's (card 420)
and the Rhinoceros Auklet's (card 421).
Three more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut and are told below ("The plates that came in after the answers of 12 December 2026: cards 403, 407, 414 and 427"):
the Indian Peafowl's (card 403),
the Little Grebe's (card 407)
and the Plumbeous Redstart's (card 414).
Three more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut and are told below ("The plates that were cut on 12 December 2026 and came in after the answers: cards 285, 329, 338 and 342"):
the Eastern Whipbird's (card 285),
the Red Wattlebird's (card 329)
and the Southern Cassowary's (card 342).
Two more files of Wikimedia Commons had their pictures cut on 10 and 12 December 2026, went through an edit
after the cut and are told below ("The plates that came in on 13 December 2026: cards 335, 457, 500 and 571"):
the Giant Fish Owl's (card 457)
and the Whooper Swan's (card 571).
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The print that became the Laughing Kookaburra's plate on 13 December 2026: card 303"):
the Laughing Kookaburra's (card 303), which took the place of the card's file of the first import.
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The plate whose name is tied through an older name, in the pack since 13 December 2026: card 662"):
the Red-Breasted Meadowlark's (card 662).
One more file of Wikimedia Commons had its picture cut by 12 December 2026, went through an edit
after the cut and is told below ("The plate that keeps its scene inside an oval: card 208"):
the Ring-Billed Gull's (card 208).
One more file of Wikimedia Commons had its picture cut by 12 December 2026, went through an edit
after the cut and is told below ("The plate that keeps its scene inside an oval: card 210"):
the Roseate Spoonbill's (card 210).
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The plate that was cut on 12 December 2026 and mended on an answer of that day: card 222"):
the Snow Bunting's (card 222).
Two more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut and are told below ("The plates that were cut on 12 December 2026 and came in after the answers: cards 290, 294, 299 and 523"):
the Black Robin's (card 523)
and the Kelp Gull's (card 299).
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The plate that came in after the answers of 12 December 2026: card 406"):
the Little Egret's (card 406).
One more file of Wikimedia Commons had its picture cut by 12 December 2026, went through an edit
after the cut and is told below ("The plate that keeps its scene inside an oval: card 61"):
the Canvasback's (card 61).
Twelve more files of Wikimedia Commons had their pictures cut on 12 December 2026, went through an edit
after the cut and are told below ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007"):
the Bee Hummingbird's (card 2001),
the Common Myna's (card 372),
the Grassland Sparrow's (card 628),
the Horned Guan's (card 637),
the Keel-Billed Toucan's (card 640),
the Limpkin's (card 643),
the Red-Billed Scythebill's (card 661),
the Screaming Piha's (card 676),
the Spotted Dove's (card 433),
the Squirrel Cuckoo's (card 686),
the White-Bellied Woodstar's (card 2007)
and the White-Throated Magpie-Jay's (card 705).
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The plate that shows a young bird by its plumage alone, in the pack since 14 December 2026: card 469"):
the Steppe Eagle's (card 469).
One more file of Wikimedia Commons had its picture cut on 12 December 2026, went through an edit
after the cut and is told below ("The first plate that rests on a licence alone, in the pack since 14 December 2026: card 674"):
the Scarlet Ibis's (card 674).
Two more files of Wikimedia Commons, each for a bird whose first file the hand review dropped, had their pictures
cut by 13 December 2026, went through an edit after the cut and are told below ("Three plates for birds whose first file was dropped, in the pack since 15 December 2026: cards 301, 307 and 537"):
the Little Pied Cormorant's (card 307)
and the Rifleman's (card 537).
Two files of the twenty that came first have an edit too and were not cut later:
the Roadside Hawk's (card 667) came into the pack with its plain cut, of 5 December, and its edit
came after, a fade where the plate's ruled frame cut the trunk and the branches ("The edit", above),
and the Common Crane's (card 500) was held back from the start with its plain cut, of 5 December, and came into
the pack on 13 December 2026 with an edit of 11 December 2026, a new cut and a fade (the same section, below).
What follows, and what stands above in this section, is said of the six named first.
What this section says of the nineteen holds for each of these records too: it quotes, under
`read.name`, the words of its own file page that give the card's scientific name, its file
history lists one version, and it has a `grade` and none of the survey's readings. The script
that searched the pictures of 5 December for paper kept as picture was not run on them: the verifier looked
along each bird's outline for a rim of paper instead.

Two of these pages name people of the book and no artist of the plate, and the plates themselves
print who made them. The Boat-Billed Heron's page lists six people in its Author field, for the
book as a whole; under the picture the plate prints "C. R. Ryley delt." and "J. Fittler sculp.".
Its credit names Charles Reuben Ryley, the one of the six who drew this plate, and `credit` in
`decisions.json` says why; the engraver is named by no fetched page, so the credit does not
name him. The Least Seedsnipe's page names the book's author, René-Primevère Lesson;
the plate prints "Prêtre pinx." and "Guyard sculp.", surnames that no fetched page states, so its
credit is the page's: the author, the book and the year.

### Who drew the Southern Rough-Winged Swallow's plate

The file page of the Southern Rough-Winged Swallow's plate (card 681) names Richard Bowdler Sharpe
in its Author field and nobody else, and the plate came into the pack with his name where a credit
names the artist. The page's Source field links the book at the Internet Archive,
`https://archive.org/stream/monographofhirun02sha` (leaf n257 of the second volume, which holds
the plates). On 8 December 2026 that address was asked for, and then one address that the page it
gave names, the text of the volume's scan: each once, in the way the leaves of the books were
fetched. Both are `book` rows of `fetched.tsv`, and the record quotes them.

- **The Archive's page of the volume.** The Archive answers the first address by sending the
  reader on to its page of the item (`/details/monographofhirun02sha?view=theater`); the row has
  the address that was asked for, which has no query. The page names the people of the book,
  "Sharpe, Richard Bowdler, 1847-1909", "Wyatt, Claude W. (Claude Wilmott), 1842-1900" and
  "Mintern Bros., printer of plates", and one line of its description is "Plates illustrated by
  C.W. Wyatt and printed by Mintern Bros".
- **The text of the scan** is what a machine read on the leaves. The volume's list of plates has
  the plate as "126. 9 ruficollis." under "125. Stelgidopteryx serripennis.". The caption
  "STELGIDOPTERYX RUFICOLLIS." stands in the text once, with "C.WLW. del" before it and "Mintern
  Eros. imp." after it. Of the 72 lines of the text that hold the word "del", 58 begin with the
  initials C.W.W., with or without their stops; the other 14 are those initials less well read
  ("C.W_W del", "WW. del") or the word alone, and none holds another name. 67 lines name Mintern
  Bros.

So the book's own leaf, as far as a machine's reading shows it, letters the plate with the
initials of the one who drew it and with the firm that printed it, and the Archive's page says
whose initials they are and when he died. The credit names Claude W. Wyatt: the Archive's
spelling of his name, turned the way the pack writes a name. `credit` in `decisions.json` says
why, and the record's `evidence.names` is `"review"`. The ground is `artist`, as it was, and its
line names Wyatt and his year, 1900, quoted from the Archive's page: he drew the plate, and the
line counts those who drew it. The record keeps Sharpe's year too (1909, quoted from the file
page), because the file page names him in the field that a record accounts for, and the import
holds that year to the ground's 100 years as well. At first the line named Sharpe, who died last
of the two: it then counted everyone a record had a year for ("The line about the `artist` ground
names the one who drew the plate", above). No line of a credit names Sharpe now; the record and
`decisions.json` name him, as the author of the book. Mintern Bros. printed the plates and are not
counted, as no printer is.

What was not read: the picture of the leaf, so the lettering is quoted as the machine read it and
nobody has looked at it; the volume's title page beyond the machine's reading of it, in which the
two lines of names are not legible and nothing is said of the plates; and the first volume, which
holds the book's text. Nothing was cut again: the picture, its two masks and its edit are the
files they were.

### The plates that came on 9 December 2026

Sixteen more birds that had no plate got one on 9 December 2026: all from files of Wikimedia Commons that the search by the bird's name had found on 4 December 2026 ("How they were found", above) and whose plain cut could not enter the pack as it was. Each went through the three steps of "The edit", above, before it came in: an examiner, the tool, and a verifier who had not made the masks and was not told what the examiner had thought.

**The files of Wikimedia Commons.** Their renditions are in `fetched.tsv` as they were fetched on 4 December 2026, each once. Their file pages were fetched again on 9 December 2026, each once, and it is that day's page a record quotes and `fetched.tsv` lists: the licence boxes and the categories, the artist, the date and the file history were read on it again, so that a file that had gone or changed in the five days between would have been left out. None had: each file has one version, the upload its page lists. Each record quotes under `read.name` the words of its page that give the card's scientific name: the collection's "New Latin name", or the category the page files the print under. What the print itself is lettered with was read on the scan, which no script reads, and is told below. The pictures the records pin were cut on 9 December by `cut-plate.py` with the cutter's own numbers.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Brahminy Starling (452) | The page: category "Sturnia pagodarum (illustrations)"; the credit is Paul Louis Oudart and Charles Étienne Pierre Motte · Iconographia Zoologica · 1825–1834. The print: the sheet holds two pictures. The large print: 'Le Martin brame, Cridotheres pagadorum.', at the left 'P. Oudart del.' and at the right 'Lithog. de C. Motte.'; written by hand in its upper part 'Vieill. Ga', where the clipping covers the rest. A clipping from another print is pasted at the large print's upper right: one bird on a stump, figure '3.', 'Pl. 334.' above. Written by hand on the mount: 'Temenuchus pagodarum Gm.' and 'Ind. sept. (Ceylon)', and a number (6292). | edited after the cut: the sheet is a mount with two prints, and the cut kept both, the large print of the card's bird and a clipping of another print pasted over its upper right, with a wedge of the scan's paper inside the stump and a speck of foxing beside it: the clipping, the wedge and the speck are taken away in three parts by the bird's and the branch's own masks, and the cut of the bird and its branch stands as it was |
| Brazilian Merganser (616) | The page: New Latin name "Mergus octosetaceus"; category "Mergus octosetaceus (illustrations)"; the credit is Paul Louis Oudart and Charles Étienne Pierre Motte · Iconographia Zoologica · 1825–1834. The print: one print on the sheet. Printed beside the mound a small slanting line about the size, of which 'de Grand' and 'Nat', each with small raised letters after it, can be read; under the picture 'Le Harle du Bresil' and 'Mergus Brasilianus', at the left 'P. Oudart del', at the right 'Litho. de C. Motte' (the point after 'Litho' may be a colon). At the print's upper right 'Vieill. Galerie des Ois.' is written by hand, and 'Pl: 283.' stands under it in black print. Written by hand on the mount: 'Mergus brasiliensis Vieill' with '(Brasil.)', and a number (10732). | edited after the cut: the cut kept the scan's paper where the two legs close it in, a wedge between them, and specks of the print's small lettering under the left end of the mound: both are taken away by the masks of the bird and its mound, in two small regions round those places |
| Eurasian Coot (381) | The page: New Latin name "Fulica atra"; category "Fulica atra (illustrations)"; the credit is François-Nicolas Martinet · Iconographia Zoologica · 1790–1796. The print: one print on the sheet. Lettered on the stone in the picture, right of the bird, 'FOULQUE ou' and a second word that reads 'MOSELLE.' on the scan in hand (its third letter is small and may be an R: the scan does not settle it), and under it three small lines of text ('cet Oiseau a environ dixneuf pouces du', 'bout du bec a celu' with a last letter at the stone's edge, 'des ongles'); 'martinet.' on the stone at the lower left; '199.' at the print's upper right; written by hand on the mount 'Fulica atra L.' with a place in brackets, and a number (10513). | edited after the cut: the cut kept the print's whole scene, a lettered stone behind the bird, grass, water and the bank with the engraver's name, all ending in the print's straight edges: the bird is kept by its own mask with a soft patch of the mossy bank under its feet, and the rest of the scene is taken away |
| Great Eared Nightjar (459) | The page: category "Lyncornis macrotis (illustrations)"; Description "Lyncornis mindanensis = Eurostopodus macrotis, Great Eared-nightjar"; the credit is John Gerrard Keulemans · Catalogue of the Birds in the British Museum · 1892. The print: one print on the sheet; the scan is pale, and thin strokes and points are partly lost on it. Printed at the upper left 'Birds B. M. Vol. XVI.' (the numeral's thin strokes are faint), at the upper right 'Pl. XIII.'; under the picture at the left 'J. G. Keulemans del. et lith.', in the middle 'Lyncornis mindanensis, ♂.', at the right 'Mintern Bros. Chromo.' (the points of these three lines are faint marks); a monogram of interlaced letters stands in the picture at the lower right. | edited after the cut: the cut's window stopped short of the tail's rounded end and cut it off in a straight line, and it kept the painted cream wash and the spray of leaves behind the bird: the cut is made again with the whole scan as the page, which gives the tail whole, and the wash and the leaves are taken away, the bird and the mossy bank it lies on kept by their own masks |
| Great Kiskadee (630) | The page: New Latin name "Pitangus sulphuratus"; category "Pitangus sulphuratus (illustrations)"; the credit is François-Nicolas Martinet · Iconographia Zoologica · before 1804. The print: one print on the sheet, inside a ruled yellow frame. Printed under the frame at the left 'par Martinet' with a small mark after it, under the middle 'Pie-grièche jaune de Cayenne.', above the frame at the left '296.'; written by hand above the frame at the right a line that begins 'Buffon' and ends '247.', on the mount 'Pitangus Sw.' and 'Muscicapa sulphuratus Lin' with '/Bras.' after it, and a number. | edited after the cut: the cut kept the print's ruled yellow frame with the lettering outside it and a wedge of the scan's paper between the right leg, the belly and the twig, and the branch ended straight where the frame cut it: the frame is taken off with a box just inside it, the wedge is taken out by the bird's and the branch's own masks, and the branch fades out at both cut ends |
| Greater Rhea (633) | The page: New Latin name "Rhea americana"; category "Rhea americana (illustrations)"; the credit is Paul Louis Oudart and Charles Étienne Pierre Motte · Iconographia Zoologica · 1825–1834. The print: one print on the sheet. Printed under the picture a small line about the size, 'de Grandeur Naturelle' after a small fraction (1/8, or 1/3: the scan does not settle its lower figure), and 'Le Nandou, Rhea Americana.', at the left 'P. Oudart del', at the right 'Litho de C. Motte' (the points of these two small lines are not sure); at the print's upper right 'Vieill. Galerie d'Ois.' is written by hand before the printed 'Pl. 224.'; written by hand on the mount 'Rhea americana Lth.' with '(Amer. mer.)', and a number (9842). | edited after the cut: the cut kept the print's scale line under the mound and two stains of the paper, a dot above the back and a blot behind the crown: they are taken away by the bird's mask, and the mound fades where its flat base was left |
| Inca Tern (638) | The page: New Latin name "Larosterna inca"; category "Larosterna inca (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: the sheet holds two pictures of the card's bird. The large print: written by hand at its upper right 'Voy. de la Coquille. Pl. 47.' and in its lower right corner '3/4.'; written by hand on the mount under it 'Anous Leach. (Naenia Boie)' and 'Sterna inca Less. (Chili)', and a number. A small clipping is pasted above the large print: one tern on a rock, a small '1' beside it, and the printed caption 'Inca LESS. — Mus. Dresd.' after a number (811, or 841: the scan does not settle its middle digit) and 'Sterna.'. | edited after the cut: the plain cut of the whole mount sheet held a second, small clipping of the same bird, a ragged rim of the large print's tinted paper and a wedge of that paper between the legs: the picture is cut again with a box round the large print's bird and rock, and round the rock and the legs the masks of the bird and its rock stand, which takes the wedge away and keeps the rock's pale band that the boxed cut would lose with the paper |
| Italian Sparrow (515) | The page: New Latin name "Passer italiae"; the credit is Paul Louis Oudart · Iconographia Zoologica · 1825–1834. The print: one print on the sheet. Printed under the picture 'La Fringille à tête marron, Fringilla Italiæ.', at the left 'P Oudart del.', at the right 'Lith. de Demanne, rue d'Enghien, N.º 39' (the o is a small raised letter); written by hand at the print's upper right 'Vieill. Galerie d'Ois.' and after it 'Pl. 63.', and a number on the mount (7269). | edited after the cut: the cut kept the scan's paper where the bird closes it in, a wedge between the legs and a gap between the toes: both are taken away by the masks of the bird and its twig |
| Large-Billed Crow (405) | The page: category "Corvus macrorhynchos (illustrations)"; the credit is Thomas Hardwicke · Illustrations of Indian Zoology · 1833–1834. The print: two figures and no caption on the scan: a whole crow on a branch and, at the upper right, the head of a crow in profile, drawn larger; they do not touch. Three tiny printed marks that the scan's size does not settle: a '2' with a small letter after it between the figures, a '2' with another mark beside the head, and under the branch a note of the size that begins '1/2 Nat'. The file's page names one species for the file. | edited after the cut: the cut kept the sheet's second figure, a larger study of the same crow's head that ends in a cut neck, with the stains on it, and a wedge of the scan's paper between the legs: both are taken away in two parts by the bird's own mask, and the rest of the cut, the bird's outline, the feet and the sketched branch, stands as it was |
| Olive-Backed Sunbird (410) | The page: category "Cinnyris jugularis (illustrations)"; the credit is John Gerrard Keulemans · A monograph of the Nectariniidae, or family of sun-birds · 1880. The print: one print on the sheet: two birds on bamboo. Printed under the picture 'CINNYRIS JUGULARIS.'; a monogram of interlaced letters stands in the picture near its lower edge (not read: the scan's size does not settle it). | edited after the cut: the cut kept the grey wash behind the birds as a cloud with a ragged rim and a wasp beside the bamboo, and it took the male's white outer tail feathers for paper: the wash and the wasp are taken away, the two birds and the bamboo they sit on kept by their own masks, and the bird's own mask stands over the male's tail and over his tongue; pale leaves drawn in the wash's grey went with the wash |
| Paradise Tanager (658) | The page: New Latin name "Tangara chilensis"; category "Tangara chilensis (illustrations)"; the credit is Carl Wilhelm Hahn · Iconographia Zoologica · before 1835. The print: the sheet holds two pictures. The large print: at its upper right 'Ite Lieferung. 3te Tafel.' (the 'te' is small and raised both times), under the bird 'Tanagra Tatao. Linn. Mas.' and 'Die Paradies. Merle. Mann.' (a point on the line stands between 'Paradies' and 'Merle'), and in small letters 'nach der Natur gezeichnet von C.W.Hahn'; a number is written by hand in the lower margin and another on the mount (6927). A small clipping is pasted over the large print's upper left: one bird on a stump, figure '2.', with two pencil notes under it, a number and a name that reads 'Tanagra Talao'. | edited after the cut: the sheet is a mount with two prints, and the cut showed both, the large print of the card's bird and a clipping of a second figure pasted over its upper left, its stump cut straight, and it kept the scan's paper between the legs and stains under the belly: the cut is made again with a box that holds the large print's bird on its sawn branch alone, and the paper and the stains are taken away in a small part round the legs by the bird's and the branch's own masks |
| Pheasant Coucal (323) | The page: New Latin name "Centropus phasianinus"; the credit is artist not named · Iconographia Zoologica · 1796–1808. The print: one picture on the sheet. Printed: 'Tom. 5.' and 'Pl. 223.' at the upper corners, the caption 'Le Coucal Géant.' and 'de l'Imprimerie de Langlois.' under the bird. Written by hand in faint pencil: at the print's lower right a reference that reads 'LeVaillant Ois. d'Afr: V. Tab: 223.' (its capitals and points are not sure), and on the mount 'Polophilus Leach' and 'Centropus phasianus Lath.' with '(N. S. Wales)', and a number. | edited after the cut: the cut kept a wedge of the scan's paper closed in by the tail, the left leg and the branch, which showed as a cream triangle on the card's paper: the wedge is taken away in a small part round it by the bird's and the branch's own masks, and the rest of the cut stands as it was |
| Red-Vented Bulbul (419) | The page: New Latin name "Pycnonotus cafer"; category "Pycnonotus cafer (illustrations)"; the credit is Johann Friedrich Leberecht Reinhold · Iconographia Zoologica · 1796–1808. The print: one print on the sheet, with a slip pasted over its lower right corner. Printed at the print's upper left 'Tome 2', at its upper right 'Planche 107.' (above that, by hand, 'LeVaill. Ois. d'Afr.', its V perhaps a small letter); on the slip 'Fig. 1. Le Curouge.'; written by hand on the mount 'Pycnonotus cafer Lin.' with '(Afr. mer.)', and a number. | edited after the cut: the cut kept the scan's paper as picture between the two legs and inside the curl of a hind claw, the engraved figure number "1" beside the feet and a speck of the print's edge, and the stump ended in the print's straight lower edge: three small parts are taken down to the bird's and the perch's own masks, the stump's cut fades out, and everywhere else the cut stands |
| Sunbittern (689) | The page: New Latin name "Eurypyga helias"; category "Eurypyga helias (illustrations)"; the credit is Paul Louis Oudart and Charles Étienne Pierre Motte · Iconographia Zoologica · 1825–1834. The print: one print on the sheet. Printed at the print's upper right 'Pl. 244.'; under the picture a small line about the size (a fraction 1/2, then 'de Grand' or 'de Gran' and 'Nat', each ending in small raised letters) and 'Le Caurale Phalenoïde, Hélias Phalanoïdes.', at the left 'P. Oudart: del:', at the right 'Litho: de C. Motte'; written by hand on the mount 'Eurypyga Ill', 'solaris Bodd.' with a place after it that reads 'Suriname', and 'helias Pall.', and a number. | edited after the cut: the cut kept what was left of the print's line about the size as a row of marks under the mound, and three specks of the sheet's foxing, under the mound's left end, between the legs and beside the tail: they are taken away by the masks of the bird and its mound, in four small regions round those places |
| Wattled Jacana (702) | The page: New Latin name "Jacana jacana jacana"; category "Jacana jacana (illustrations)"; the credit is François-Nicolas Martinet · Iconographia Zoologica · 1790–1796. The print: one print on the sheet. Printed at the print's upper left 'JACANA ou CHIRURGIEN.', at its upper right '161.'; written by hand on the mount 'Parra Jacana', an author's short name (read as 'Lin.'; not sure) and '(Surin. Brasil)', and a number (10530). | edited after the cut: the cut kept the scan's paper between the legs and two specks of a stain of the sheet, and the mound ended in the print's straight bottom and right edges: the paper and the specks are taken away by the masks of the bird and its mound, the tuft of grass that stood on the mound goes with them (its upright blade was a hard straight line 74 card px long), and the two straight edges fade |
| Zebra Dove (447) | The page: New Latin name "Geopelia striata L."; category "Geopelia striata (illustrations)"; the credit is George Edwards and Johann Michael Seligmann · Iconographia Zoologica · before 1773. The print: the sheet holds two pictures. The large print: at the top 'Tab. XXXI.' and, in German script, 'Die Quergestreifte Taube.'; under the picture at the left 'G. Eduard ad viv. del.' (after a few small characters that the scan does not let one read) and at the right 'I. M. Seligmann fec. et excud.', then 'COLVMBA, fuſca, undulis obſcurioribus tranſverſis notata.' (with the long s) and 'Le PIGEON barré'. A small clipping is pasted over the large print's upper left corner: two doves, numbered 1585 and 1586 (the second digit of both may be a 3: the scan does not settle it), 'CLV.' above. Written by hand on the mount: 'Geopelia Sw.' and 'Columba striata L. (Java)', and a number. | edited after the cut: the cut kept the two small doves of a second print pasted over the sheet's upper left, letters of the caption and both signatures, a painted ground with shrubs and the scan's paper between the legs: they are taken away in five parts by the masks of the dove and its dead tree, the stump's foot fades out, and the two stubs of the left branch that the pasted print cuts off in a straight line fade out before that line, in three small parts more; elsewhere the cut stands |

**What was not taken.** Eight more plates were looked at with these and were not taken then (five of them, the California Scrub-Jay's, the Northern Bobwhite's, the Red-Breasted Meadowlark's, the Plains-Wanderer's and the Purple Heron's, came into the pack later, as their lines say). None of them got a record or a picture with this batch (the California Scrub-Jay's record of its plain cut, which was held back then, stayed as it was), and every leaf among them stayed `waits` in `scenes`. The list says what was so on 9 December 2026.
Since the answers of 11 December 2026 a plate whose painted scene the cutter left out may be edited
after the cut ("Painted scenes", above): the test that refused the Purple Heron's edit holds such a
plate to the bird's mask and to its credit instead, and the sentence of the site's list of credits
that the list quotes no longer ends "; no outline was marked for it".

- the Red-Breasted Meadowlark (card 662), [the plate](https://commons.wikimedia.org/wiki/File:Le%C3%AFstes_militaris_-_1825-1834_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ15800259.tif): the name is not confirmed. The print is lettered "Le Troupiale noir et rouge, Agelaius militaris." (with "P. Oudart delt." and "Lith. de G. Engelmann"); the mount is written by hand "Leïstes militaris L / Cayenne"; the file page of Wikimedia Commons, read on 9 Dec 2026, describes the file as "Leïstes militaris" and has the category "Sturnella militaris". None of these is the card's name, Leistes militaris, letter for letter, or its English name, and no name on record for the card is among them (the one on record is Emberiza militaris). Until 13 December 2026 the pack tied a file whose page gives only an older name in two steps of one kind: the page's words give the species word under another genus (Sturnella militaris does), and a name lettered on the print is a title of the repository's own entry for the species (scripts/species/wikidata.json); the entry for Leistes militaris, Q28919173, has no title at all, so the second step could not be made that way. No printed synonymy and no page of Wikispecies is in hand, so nothing that the pack takes ties the print's name to the card's. Since 13 December 2026 the second step may rest on the page Wikispecies has for the card's bird, and a credit says what such a tie rests on: the page of Wikispecies for Leistes militaris, fetched on 11 December 2026, lists Sturnella militaris, and the plate is in the pack since that day ("The plate whose name is tied through an older name, in the pack since 13 December 2026: card 662", below).
- the Purple Heron (card 415), [the plate](https://archive.org/details/birdsEuropeIVGoul/page/n137/mode/1up): the plate is fit to show only with an edit, and the pack takes a leaf whose painted scene the cutter left out only as the cutter's own picture. With an edit (background removed, edges softened) that a verifier passed, the pack's own test fails on it, test/plates.test.mjs, "what the list of all credits says about the pack is true of it": "a plate whose painted scene was left out, and whose picture is not the cutter's own" (the site's list of credits says of such a plate that "the scene around it was left out as the plate was cut to the card; no outline was marked for it"). The cutter's picture by itself is not fit: the cut kept a block of the far hills and the rocks behind the legs, a wedge of the scan's paper stays under the belly, the white front of the neck is gone with the paper, and the tool's checks read red on it (paint, edges; the straight edge of 52 card px that the edges check measures is the upper edge of the bill and no cut: the block of hills has a straight top of 20 px). Nothing of the pack is changed to let it in. Since then it was answered, on 11 December 2026, that an edited plate of a painted scene may come in, and this plate is in the pack with that edit ("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below).
- the Plains-Wanderer (card 325), [the plate](https://archive.org/details/birdsAustraliav5Goul/page/n327/mode/1up): the plate is fit to show only with an edit, and the pack takes a leaf whose painted scene the cutter left out only as the cutter's own picture. With an edit (background removed, edges softened) that a verifier passed, the pack's own test fails on such a plate, test/plates.test.mjs, "what the list of all credits says about the pack is true of it": "a plate whose painted scene was left out, and whose picture is not the cutter's own" (the site's list of credits says of such a plate that "the scene around it was left out as the plate was cut to the card; no outline was marked for it"). The test's refusal was seen on the Purple Heron (card 415), which is of the same kind; the test was not run with this plate. The cutter's picture by itself is not fit: the tool's checks read red on it (colours, paint), a rectangle is bitten out of the ground where the cutter left out a line of handwriting, scraps of the far scene stay round the forward bird's head and between the standing bird's legs, and the standing bird's white collar is gone with most of its spots. Nothing of the pack is changed to let it in. Since then it was answered, on 11 December 2026, that an edited plate of a painted scene may come in, and this plate is in the pack with that edit ("The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026", below).
- the Greylag Goose (card 143), [the plate](https://archive.org/details/birdsgreatbrita5goul/page/n11/mode/1up): a leaf that waits already cut, its painted scene left out by the cutter, and the pack as it stands cannot take such a leaf through the three steps of the edit, either way. Left as it is, it cannot be passed: the tool's checks read red on the cutter's picture before anything is done (colours, paint), and the tool does not measure such a cut as the cutter made it: it makes its own base cut without the cut's wash, white and left-out rectangles (scripts/plates/style/plate_style.py, base_cut). Edited, it is refused by the pack's own test, test/plates.test.mjs: "a plate whose painted scene was left out, and whose picture is not the cutter's own" (the site's list of credits says of such a plate that "the scene around it was left out as the plate was cut to the card; no outline was marked for it"). Both were seen on the Purple Heron (card 415): its plain cut reads red, and with an edit that a verifier passed, the test refused it. This plate was therefore not edited.
- the American Wigeon (card 575), [the plate](https://archive.org/details/birdsofamericafr06audu/page/n343/mode/1up): a leaf that waits already cut, its painted scene left out by the cutter, and the pack as it stands cannot take such a leaf through the three steps of the edit, either way. Left as it is, it cannot be passed: the tool's checks read red on the cutter's picture before anything is done (colours, paint, edges), and the tool does not measure such a cut as the cutter made it: it makes its own base cut without the cut's wash, white and left-out rectangles (scripts/plates/style/plate_style.py, base_cut). Edited, it is refused by the pack's own test, test/plates.test.mjs: "a plate whose painted scene was left out, and whose picture is not the cutter's own" (the site's list of credits says of such a plate that "the scene around it was left out as the plate was cut to the card; no outline was marked for it"). Both were seen on the Purple Heron (card 415): its plain cut reads red, and with an edit that a verifier passed, the test refused it. This plate was therefore not edited.
- the Blue-Winged Teal (card 578), [the plate](https://archive.org/details/birdsofamericafr06audu/page/n379/mode/1up): a leaf that waits already cut, its painted scene left out by the cutter, and the pack as it stands cannot take such a leaf through the three steps of the edit, either way. Left as it is, it cannot be passed: the tool's checks read red on the cutter's picture before anything is done (colours, paint, edges), and the tool does not measure such a cut as the cutter made it: it makes its own base cut without the cut's wash, white and left-out rectangles (scripts/plates/style/plate_style.py, base_cut). Edited, it is refused by the pack's own test, test/plates.test.mjs: "a plate whose painted scene was left out, and whose picture is not the cutter's own" (the site's list of credits says of such a plate that "the scene around it was left out as the plate was cut to the card; no outline was marked for it"). Both were seen on the Purple Heron (card 415): its plain cut reads red, and with an edit that a verifier passed, the test refused it. This plate was therefore not edited.
- the Northern Bobwhite (card 174), [the plate](https://archive.org/details/bookofbirdscommo00nati/page/n67/mode/1up): the painter, Louis Agassiz Fuertes, died in 1927, less than 100 years ago (the book's record at the Internet Archive: "Fuertes, Louis Agassiz, 1874-1927"; his initials stand in the picture). The plate is in the public domain because the book was published in the United States in 1918, and the pack's notes have a line of the credit for such a plate ("Louis Agassiz Fuertes died in 1927."), but they say that no plate of the pack has it today: "the two records with such a painter are held back", and test/plates.test.mjs fails on a plate of the pack whose record names such a painter (evidence.painter). Bringing it in would mean changing that test, which is the site owner's to decide. Since then the pack has the ground `died-by-1955`, for a plate whose painter died by 1955 and that was published before 1929, and it was answered, on 12 December 2026, that this plate is shown as it is: it is in the pack on that ground as the cutter cut it, with its painted scene out of the picture and not edited after the cut ("The plate that came in on the answer of 12 December 2026: card 174", below).
- the California Scrub-Jay (card 583), [the plate](https://archive.org/details/bookofbirdscommo00nati/page/n38/mode/1up): the painter, Louis Agassiz Fuertes, died in 1927, less than 100 years ago (the book's record at the Internet Archive: "Fuertes, Louis Agassiz, 1874-1927"; his initials stand in the picture). The plate is in the public domain because the book was published in the United States in 1918, and the pack's notes have a line of the credit for such a plate ("Louis Agassiz Fuertes died in 1927."), but they say that no plate of the pack has it today: "the two records with such a painter are held back", and test/plates.test.mjs fails on a plate of the pack whose record names such a painter (evidence.painter). Bringing it in would mean changing that test, which is the site owner's to decide. Since then it was answered, on 10 December 2026, that a plate is in the public domain where everyone who painted it died in 1955 or earlier and it was published before 1929, and, on 11 December 2026, that an edited plate of a painted scene may come in, and this plate is in the pack on that ground, with its painted scene left out and with that edit ("The plates that came in after the answers: cards 216, 326 and 583", above).

### The plates of 10 December 2026

Two things were answered on 10 December 2026: that a plate may stand on the two years of
`died-by-1955` ("The seven grounds", above), and that a file whose page speaks as the holder of
the file may be taken where the plate itself stands on a ground ("A page that speaks as the holder
of the file", above). The files that either lets in were then gone through card by card, for birds
that had no plate, and with them the other files of those birds: where a file with a plain ground
is as good a picture as one that carries a licence, the plain one is the card's plate ("The order
of choice", above). Each is a file of Wikimedia Commons that was found by the bird's name, and what
this section says above of such a record holds for it: it quotes, under `read.name`, the words of
its own file page that give the card's scientific name, its file history was read, and it has a
`grade` and none of the survey's readings. The file pages are as they were fetched on 9 December
2026 and the renditions as they were fetched on 4 or 9 December, each once; the pictures were cut
on 10 December by `cut-plate.py` with the cutter's own numbers, and each was gone through for an
edit ("The edit", above): an examiner, the tool, and a verifier who had not made the masks.

**A sheet with a second figure.** Where a sheet holds the card's bird and another figure, the
plate is taken only where that figure stands apart from the other and the sheet's own caption
names the card's figure or, where the sheet has no such caption, the file's page names the
figures in its own words and the record quotes them under `read.also` ("A credit says what is
not known", above). The edit then keeps the card's figure by its mask, and the other figure is
left out with the scene: the plate's row of the table of edited plates says so, and where the other
figure is another species the record's `also` still names it, because the plate holds it.

**The Bali Starling's (card 448)** is a plate of *Novitates Zoologicae*, volume 19, drawn and put
on stone by Henrik Grønvold ("H. Grönvold del. et lith." under the picture), whose years, 1858 to
1940, the page's Author field gives. The year, 1912, is the page's and the plate's own heading.
The caption's first line names the upper of the sheet's two birds *Leucopsar rothschildi*, the
card's bird, and its second line the lower one, another species, which the page files the sheet
under as well (`also`). The white starling stands before a blue wash: the plain cut took the bird
for paper and kept the wash and the second bird, and the edit keeps the upper bird and its branch
by their masks. The file is small: the pack pins its rendition 500 pixels wide, which gives no
larger picture worth its file.

**The Iberian Magpie's (card 514)** is from L. Howard Irby's *The Ornithology of the Straits of
Gibraltar*: the file is named after the Internet Archive's item of the book, whose record, a row
of the fetch table, gives the title and the year, 1895, which the page's description gives too.
The page's Artist field says "unknown but in old book by Lt Col L Howard Irby". The plate is
signed "A. Thorburn." in the picture and lettered "Litho. W. Greve, Berlin." under it, and prints
the card's scientific name. The credit names Archibald Thorburn, by the name of his page at
Wikimedia Commons, which gives his years, 1860 to 1935, and `credit` in `decisions.json` says why;
that the signature is his is a reading, because no fetched page says in so many words who painted
this plate. W. Greve put the plate on stone and printed it, and no fetched page gives a year of
death under that name: the record says so under `evidence.others`, the credit does not name it,
and that is why the plate stands on the two years and not on the `artist` ground. The file's
history lists two versions, the second a bot's quarter turn, which the record quotes
(`pageSays.turned`: "The file histories were read", above). The edit takes the painted vignette
away and keeps the bird on its oak bough.

**The Black Noddy's (card 273)** is from *The Birds of the Sandwich Islands*, which the page's
Date field puts between 1890 and 1899, drawn and put on stone by Frederick William Frohawk ("F.W.
Frohawk del. et lith." on the plate), whose years, 1861 to 1946, the page's Author field gives.
The plate prints "STERNA HAWAIIENSIS.", which is not the card's name. The file's page says of the
plate "Anous hawaiiensis (Sterna hawaiiensis) (now Anous minutus )" and files it under *Anous
minutus*, the card's scientific name: the tie rests on the file's page alone, the plate is taken
as a race of the card's bird, and its credit says "The plate names this bird Sterna hawaiiensis."
(`printedName`; its line under `species` in `decisions.json`). The edit takes the painted sky and
sea and the painter's monogram away and keeps the bird on its rock, which fades at its foot.

**The White-Tipped Dove's (card 706)** is plate 20 of *The Birds of South America*, in a part
that was issued in 1915 by the page's description, drawn by Henrik Grønvold ("H. Grönvold" in the
picture). The scan is the Biodiversity Heritage Library's, put on Flickr under CC BY 2.0, which
the page's licensing section and the review of the upload say, so the record holds the ground of
the plate and the licence of the scan, and the licence's line of the credit names the library and
says what this site changed, the edit included. The sheet holds two doves. The first caption, "1.
Leptoptila chloroauchenia. Green-naped Dove.", is the lower left one's, and the page gives that
name as *Leptotila verreauxi chlorauchenia*: a race of the card's species, which the page of
Wikispecies for the species lists among its races (a `species` row of the fetch table; the line
under `species` says that the tie rests on Wikispecies and on the file's page). The credit says
"The plate names this bird Leptoptila chloroauchenia." The second dove, "2. Leptoptila callauchen.
Salvadori's Dove.", which the page reads, with a question mark, as another race of the same
species, stands apart on a log and is left out with the vignette; the edit keeps the first by its
mask, with a soft patch of ground under its feet. The scan gives no larger picture worth its
file. In the plate's narrow column this credit is as tall as the tallest the pack had, 321.5
pixels of the 322 the page holds.

**The King Vulture's (card 641)** is a print of the *Iconographia Zoologica* in the Special
Collections of the University of Amsterdam, drawn by Paul Louis Oudart ("P. Oudart del.") and
lithographed by C. Motte ("Litho de C. Motte"). The page's Artist field names both, each in a box
of his own with life dates: Paul Louis Oudart, 1796 to 1860, and Charles Étienne Pierre Motte,
who died in 1836. So the record has both (`names: "linked"`) and the credit names both, as the
Rufous Hornero's does (card 670); the plate stands on the `artist` ground, and its line names
Oudart, who died last. The record first named Oudart alone and said that the page names one
artist, and so did the Crimson Topaz's of its draughtsman: nothing counted the names of a page's
field. `check-fetched.py` now counts the people that field names in a box of their own and
refuses a record that says "one" beside two, and the import refuses "one" beside the life dates
of a second person. A
second file of the bird, a scan that its uploader offers under a licence, may enter since 10
December 2026 as well; the print with the plain ground is the card's plate. The print is lettered
"Le Zopilote dit Roi des Vautours, Gypagus papa.", and the sheet it is pasted on has "Vultur
Papa. Lin. (Amer. merid.)" written by hand. The page gives the print's Latin name as
*Sarcoramphus papa*, the card's scientific name, and the page of Wikispecies for the species gives
"Vultur papa (protonym)" (a `species` row of the fetch table): the print's own name has that
species word under another genus, and the credit says "The plate names this bird Gypagus papa."
The cut took the pale belly and flank for paper together with the drawing on them. In four boxes
that lie wholly inside the bird its own mask stands, so the belly shows in the scan's own cream,
and the outline is the cutter's.

**A card whose plate became another file.** A card has one record. Where the file of a card's
record stays out and another file of the bird is taken, the record is the new file's from then
on, as the American Bittern's is (below). The file that was the record gets a line under `drop`
in `decisions.json` with the reason that is true today, `again` says which file is the card's
now, and the test keeps the line the first import had for the card, so that the first import's
hash can still be proved (`LEFT_THE_FIRST_IMPORT` in `test/plates.test.mjs`). The rows of the
old file leave the fetch table with its record.

**The Black Vulture's (card 32)** is a print of the *Iconographia Zoologica* in the Special
Collections of the University of Amsterdam: Martinet's plate "Vautour du Brésil.", lettered
"Dessiné et gravé par Martinet.", whose years the page's Artist field gives (he died in 1804), so
the plate stands on the `artist` ground. The page gives the print's Latin name as *Coragyps
atratus*, the card's scientific name. The card's plate of the first import was another copy of
the same engraving, a scan from Gallica Digital Library that its page offers under CC BY-SA 4.0
as the uploader's own work, and it was held back for that page ("A licence that asks for
credit", above). Since 10 December 2026 such a file may be taken with the plate's ground and the
licence together; the print with the plain ground is as good a picture and comes first, so it is
the card's plate, and the file that was held is under `drop`. The print draws a yellow frame
round the picture: the edit cuts just inside it and fades the mound the bird stands on, and one
leaf's tip, where the frame cut them. The plant's two upper twigs run into the frame's top as
well. The box ends 18 scan pixels under that edge, to leave out a line that is ruled there, and
each twig ends at the box in a cut one or two card pixels wide. No fade is set for them: the
rules' measure of a straight cut is a run of more than 34 card pixels, and the rules' own fade,
over 28 pixels of the card (63 of the scan), would thin both twigs to below the place where the
berries' stalk leaves the first, about 23 scan pixels under the box's top.

**The Wood Stork's (card 256)** is plate 216 of Audubon's *The Birds of America* in the
University of Pittsburgh's scan, which the page's Source field names. The page's Author field
gives Audubon's years, 1785 to 1851, and its Date field puts the plate between 1827 and 1838: the
plate stands on the `artist` ground. It prints "Wood Ibiss" and "TANTALUS LOCULATOR.", which is
not the card's name today. The page files the plate under *Mycteria americana*, the card's
scientific name, and the page of Wikispecies for the species gives "Tantalus loculator Linnaeus,
1758" among its synonyms (a `species` row of the fetch table; the line under `species` says that
the tie rests on Wikispecies and on the file's page). The credit says "The plate names this bird
Tantalus loculator." A second file of the bird, a library's scan under CC BY 2.0 of a plate of
1903, could stand on a ground too and was not brought: Audubon's plate has the plain ground and
shows the bird as well. The sheet is painted to its edges, and the plain cut kept all of it. The
first masks did not give the whole bird and nothing else, and the plate was to stay out; a
second look at that named one more set of entries, with one of its own for the inner toe and one
for the hind toe's claw of the right foot, and with those the bird is whole, on a soft patch of
its bank.

**The Andean Cock-of-the-Rock's (card 603)** is plate XV of Sclater and Salvin's *Exotic
Ornithology* ("Ex. Orn. XV" on the plate), in the Biodiversity Heritage Library's scan, put on
Flickr under CC BY 2.0, which the page's licensing section and the review of the upload say. The
page's Date field gives 1869 and its tags say that the author died more than 70 years ago, so
the plate stands on `old-publication` with the licence of the scan beside it, and the licence's
line of the credit names the library and says what this site changed. The page's Author field
lists five names of the book, the last of them "Smith, J."; the plate itself prints "J. Smit
lith." and names nobody else as having drawn it, so the credit names J. Smit, as the plate
writes the name (`credit` in `decisions.json` says why). A second file of the bird, a scan that
its uploader offers under a ShareAlike licence, may enter since 10 December 2026 as well; this
one is as good a picture, and CC BY comes before a ShareAlike licence ("The order of choice",
above). The plate prints "RUPICOLA
SANGUINOLENTA.", which is not the card's name. The page tags the plate *Rupicola peruvianus
sanguinolentus* and files it under *Rupicola peruvianus*, the card's scientific name, and the
page of Wikispecies for the species lists *R. p. sanguinolentus* among its races (a `species` row
of the fetch table): the plate is taken as a race of the card's bird, and its credit says "The
plate names this bird Rupicola sanguinolenta." The file's history lists two versions, the second
a bot's quarter turn (`pageSays.turned`). The edit takes the painted vignette away and keeps the
cock on a soft patch of its mound.

**The Crimson Topaz's (card 2032)** is a print of the *Iconographia Zoologica* in the Special
Collections of the University of Amsterdam. The page's Artist field names two people, each in a
box of his own: George Edwards, with the year of his death, 1773, and Johann Michael Seligmann,
1720 to 1762. The print says who did what: "G. Edwards ad viv. del." and "J. M. Seligmann sculps.
et excud. Norimb.". The record has both (`names: "linked"`) and the credit names both, as the
American Redstart's does (card 10), a print of the same two: the plate stands on the `artist`
ground, its line names Edwards, who died last, and its date is "before 1773", because the page's
own date is the collection's bracket, 1700 to 1880. The print is also lettered "Avis mellivora, major, rubra, macroura." and "Le COLIBRI rouge, à
longue-queuë."; "Topaza pella L. (Cayenne)" is written on the sheet by hand, and the page gives
*Topaza pella*, the card's scientific name, as the print's old and its new Latin name. The
card's plate of the first import was a plate of Gould's *Monograph of the Trochilidae*, held
back because its file was changed after the scan was made (the file history's entry for the
current version says "colours and contrasts"); that file is under `drop` now, and this print,
whose file history lists one version, the upload, is the card's plate ("A card whose plate
became another file", above). The print sets the bird in a painted landscape, a far mountain
and a strip of ground with rocks and grass: the edit takes the landscape and what the cut had
kept of the lettering away in strips under the bird and round the stump it perches on, keeps
the stump by a mask of its own and fades its foot; the bird, the branch and its leaves are the
cutter's own cut.

**Their larger pictures.** Five of these plates have the larger picture of their edit ("An edited
plate has the larger picture of its edit", above), each looked at by a reader who had not made
it: the Iberian Magpie's, the Black Noddy's, the King Vulture's, the Wood Stork's and the Andean
Cock-of-the-Rock's. A look kept two out, and their pages draw the card's picture on every
screen: the Black Vulture's, where paper of the scan left in the gap between the legs shows on
white at that size, and the Crimson Topaz's, where paper left in closed gaps between the
leaflets of the branch does. The Bali Starling's scan and the White-Tipped Dove's give no larger
picture worth its file.

### More plates of 10 December 2026

Nine more birds that had no plate got one on 10 December 2026: all from files of Wikimedia Commons whose plain cut could not enter the pack as it was: files that the search by the bird's name had found on 4 December 2026 ("How they were found", above). Each went through the three steps of "The edit", above, before it came in. They are another group than the nine of "The plates of 10 December 2026", above, which were gone through after the two answers of that day. The two groups share the day on which their pictures were cut, and `test/plates.test.mjs` holds them in one list: of the 26 files of 9 and 10 December that `fetched.tsv` has for the eighteen plates, fifteen are of those nine and eleven of these nine.

**The files of Wikimedia Commons.** Their renditions are in `fetched.tsv` as they were fetched on 4 December 2026, each once, but for the Red-Necked Avocet's rendition, fetched on 10 December 2026 and the Scaled Quail's rendition, fetched on 10 December 2026. Their file pages are in `fetched.tsv` as they were fetched on 9 December 2026, each once, on the day the plates of that day came: it is that day's page a record quotes, and the licence boxes and the categories, the artist, the date and the file history were read on it again on 10 December, so that a file that had gone or changed between the day it was found and 9 December would have been left out. None had: each file has one version, the upload its page lists. Each record quotes under `read.name` the words of its page that give the card's scientific name: the collection's "New Latin name", a sentence of the page's description, or the category the page files the print under. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The pictures the records pin were cut on 10 December by `cut-plate.py` with the cutter's own numbers; where a plate was edited after the cut, its picture was made by `plate_style.py`, on 10 December (the Crested Oropendola's, the Hoatzin's, the Muscovy Duck's and the Scaled Quail's) or on 11 December (the Bananaquit's, the Firewood-Gatherer's, the Red-Necked Avocet's, the Southern Screamer's and the Sulu Hornbill's).

The pages of two of these files name an institution as the scan's source: the Biodiversity Heritage Library for the Sulu Hornbill's and for the Firewood-Gatherer's an address at Flickr and one at the Biodiversity Heritage Library, with no institution named in words. Each is the file of Wikimedia Commons: its page states the public domain and no condition (no licence that forbids commercial use or changes, no notice that asks leave), and nothing was asked of those institutions' own hosts. Where the page of one of the nine files of this section has a table of the file's embedded data, it was read too: none has a row on a copyright or on terms of use. The pages of the Sulu Hornbill's and the Bananaquit's files have no such table.

**The Sulu Hornbill's credit** names the one who put the plate on stone. The page's Author field names Daniel Giraud Elliot, who wrote the monograph, and nobody else; its structured data names John Gerrard Keulemans as the print's creator, with the role of illustrator; and the plate itself prints a small line with "Keulemans lith" in it under the picture's left corner and names nobody else as having drawn it. So the credit names John Gerrard Keulemans, by the name the page gives him, as the credit of the Andean Cock-of-the-Rock's plate names the one its plate prints ("The plates of 10 December 2026", above; `credit` in `decisions.json` says why). The plate stands on `old-publication`, on the year of its book and on the page's own statement of its term, so no year of death is counted.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Bananaquit (606) | The page: Description "English: Plate 142. Nectarinia flaveola var . Yellow-bellied Nectarinia (= Certhia flaveola). Modern accepted name (2012) is Coereba flaveola [1] ."; category "Coereba flaveola (illustrations)"; the credit is William Swainson · Zoological Illustrations · 1822. The print: a leaf of a book with one picture; the only lettering on the scan is the number "142" at the lower left under the picture (one reading weighed another middle figure and did not prefer it, and does not settle whether the number is printed or written). No caption and no signature stand on the scan. | edited after the cut: the cut kept scan paper as picture in three closed gaps, between the stem and a leaf at each of the stem's two upper nodes, where it read as part of the stem, and inside the upper foot's loop of toes: the plate is cut again with a smaller hole area of the cutter, which opens these three gaps and nothing else, with no mask and no region; the stem's outline, the small leaf stalk and the two hair-thin claw lines stay (the white vent, throat and tail tips, which the cut took for paper, are left as they are, and so is a sliver of paper under the twig inside the hind claw's curl) |
| Crested Oropendola (623) | The page: Description "English: Cassicus cristatus = Psarocolius decumanus ( Crested Oropendola ) Français : Cassicus cristatus = Psarocolius decumanus ( Cassique huppé )"; category "Psarocolius decumanus (illustrations)"; the credit is William Swainson · A selection of the birds of Brazil and Mexico · 1841. The print: a leaf of a book with one picture, lettered under it "Great-Crested Cassican." and, smaller, "C.cristatus."; at the lower right "32."; in the picture, by the lower end of the branch, two small aslant lines that the readings do not give alike. No artist's or printer's line stands under the picture. | edited after the cut: the cut took most of the bird's pale bill for paper, with its drawn outline, so that a ragged sliver of the bill was left: in a small region round the bill the bird's own mask stands in the cut's place, which brings the bill back whole; everywhere else the cutter's cut stands |
| Firewood-Gatherer (626) | The page: Description "Anumbius annumbi"; category "Anumbius annumbi"; the credit is John Gould · The Zoology of the Voyage of H.M.S. Beagle · 1839. The print: a leaf of a book, wider than high, with one picture; at the top right "Birds Pl" and "22" (a point after the short word is not clearly seen); under the picture a name in two words, of which the second is "major." and the first, a genus word, has a letter in doubt in one reading. No artist's or printer's line stands on the scan. | edited after the cut: the cut took the bird's white throat and the pale outer tail feathers for paper, with the throat's drawn outline, and it kept a sliver of scan paper between the two legs: in one region round the throat and in four that step along the pale tail feathers the bird's own mask stands in the cut's place, which brings both back inside their drawn lines, and one small region clears the paper between the legs; outside these regions the picture is the cutter's own cut |
| Hoatzin (635) | The page: New Latin name "Opisthocomus hoazin"; category "Opisthocomus hoazin (illustrations)"; the credit is Paul Louis Oudart and Charles Étienne Pierre Motte · Iconographia Zoologica · 1825–1834. The print: one print on a mount, lettered under the picture "Le Sasa huppé" and "Sasa cristata"; at the upper right a plate number, "193."; under the picture's corners two small lines, a draughtsman's at the left, in whose name each reading leaves another letter in doubt, and a lithographer's at the right, which ends "Motte."; in the picture a line that gives the size. At the mount's foot, by hand, a name and a place with letters in doubt in both readings, and a number in pencil. | edited after the cut: the cut kept a wedge of scan paper between the legs and specks of the printed lettering beside the stump, and it took part of the white tail tip for paper: from the belly down the bird's own mask and the stump's stand in the cut's place, which clears the paper and the specks, brings the tail tip back inside its drawn outline and lets the stump run out softly before its straight lower end; above the belly the cutter's cut stands, with the crest's fine strands |
| Muscovy Duck (651) | The page: New Latin name "Cairina moschata"; category "Cairina moschata (illustrations)"; the credit is François-Nicolas Martinet · Iconographia Zoologica · 1700–1880. The print: a mount with a large print in a yellow frame line and a small clipping without lettering pasted over the frame's upper right corner; the picture is cut from the large print, whose printed caption is "Le Canard musqué.". Above the frame, at the left, stand "Pl. enlum." by hand and "989." printed; a small printed word on the lower frame line is not readable, and an oval stamp stands under the caption. At the sheet's lower left, by hand, a line of two words that one reading does not settle, and under it "Anas moschata L." with a place between slanted strokes; at the lower right "10682". | edited after the cut: the sheet is a mount with a large print in a yellow frame line and a small engraving pasted over the frame's upper corner, and the cut kept the frame, part of that engraving, a stain of the page and bare paper between the legs, and took the white wing patch's drawing and most of the pale bill for paper: the frame is taken off, the duck is kept by its own mask with the bank it stands on, which brings the wing patch and the bill back, and the bank fades where the frame cut it straight, at the bottom, the right and the left |
| Red-Necked Avocet (332) | The page: New Latin name "Recurvirostra novaehollandiae"; category "Recurvirostra novaehollandiae (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1820–1860. The print: one clipping with two birds and a number printed under each, "989" and "990."; at the mount's foot, by hand, "Recurvirostra rubricollis Tem" and, between slanted strokes, "Nov. Holland."; in pencil "10287". No line names who drew or engraved the print. | edited after the cut: the cut kept the pasted clipping's paper as a ragged rim round the two birds, with the painted water, the whole mound and two printed numbers, and it took parts of the stooping bird's white breast and shoulder for paper: the two birds are kept by their own mask, with a soft patch of the ground under their feet |
| Scaled Quail (219) | The page: New Latin name "Callipepla squamata"; category "Callipepla squamata (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: a mount with two clippings; the picture is cut from the upper one, which has two birds on a turf and under them a printed number that the readings do not give alike. At the mount's foot, by hand, a name in two words, "Callipepla" and "squamata", each followed by an author's short name with a capital in doubt, and "Mexico" between slanted strokes. Under the lower clipping stand the printed number "342." and a small signature that neither reading settles. No line of the upper clipping names who drew or engraved it. | edited after the cut: the sheet is a mount with two clippings, and the cut showed both, the lower one with its painted scene, a corner of its frame and its numbers: the recut takes the upper clipping alone, two birds on their turf, and a small region between the two heads takes away a wedge of the clipping's paper under the right bird's bill; everywhere else the cutter's cut stands (the pale wash of the turf that the cut took for paper is left as it is) |
| Southern Screamer (682) | The page: Description "Chauna torquata"; category "Chauna torquata (illustrations)"; the credit is Nicolas Huet and Jean Gabriel Prêtre · Nouveau recueil de planches coloriées d'oiseaux · 1838. The print: a leaf of a book with one picture; no caption, no plate number and no artist's or printer's line stand on the scan. A patch of small strokes in the grass under the bird is not readable, and neither reading is sure that it is lettering. | edited after the cut: the cutter's window lay so close round this tightly cropped scan that the top of the head stood at its very edge, and the lower rim of the small ground came out as a hard straight line and its left end as a hard upright step: the plate is cut again with the whole scan as the page, and the ground's lower edge and its left end fade to nothing, while the feet stay whole with every claw (the white front of the throat, which the cut takes for paper, is left as it is) |
| Sulu Hornbill (470) | The page: category "Anthracoceros montani"; the credit is John Gerrard Keulemans · A monograph of the Bucerotidæ, or family of the hornbills · 1882 (the page's Author field names Daniel Giraud Elliot, who wrote the book). The print: an opened book: the plate leaf with one picture, and the edge of the facing leaf. Under the picture, in capitals, "LIMONOPHALUS MONTANI."; under its corners two small lines, at the left one with "Keulemans lith" in it (two initials stand before the name, and one reading does not see their points clearly) and at the right "Hanhart imp". Of the facing leaf only the beginnings of a heading and of some fifteen lines show, and they are not readable. | edited after the cut: the cut took the bird's white tail for paper, with the drawing of its feathers, so that the bird ended at its wing tip: in a region round the tail the bird's own mask and its perch's stand in the cut's place, which brings the tail back inside its drawn outline and keeps the far wing's feather that shows under the near wing's tip; everywhere else the cutter's cut stands |

**What was not taken.** Fifteen more plates were looked at with these and were not taken then (thirteen of them, the Spoon-Billed Sandpiper's, the Chiloé Wigeon's, the Masked Lapwing's, the Baya Weaver's, the Rufous-Collared Sparrow's, the Marsh Seedeater's, the Ruddy Turnstone's, the White-Breasted Woodswallow's, the Sarus Crane's, the Whooper Swan's, the Royal Spoonbill's, the Little Egret's and the Spotted Dove's, came into the pack later, the first five each with a fault that its row of the table of edited plates names, as the next section says, the next three once what had kept each out was mended or settled, as "The plates that came in after the answers: cards 113, 354, 562 and 649", above, tells, and the last five as their lines say: the Sarus Crane's plate, cut from another print, is held back to be looked at again, and the site shows nothing of it). None of them gets a record or a picture with this batch. The list says what was so when the batch came in:

- the Ruddy Turnstone (card 562), [the plate](https://commons.wikimedia.org/wiki/File:304_Turn-stone.jpg): the print (plate 304 of The Birds of America, a file of Wikimedia Commons) went through the three steps of "The edit" and is not in the pack, because a leaf of the same bird waits: `scenes` in `decisions.json` has the Ruddy Turnstone's leaf of *The Birds of Australia* as `waits`, cut with its scene left out, and the test refuses a plate of a bird whose leaf waits, in its words "562: its plate waits, and the pack has a plate of the bird". The print can come in once that leaf's row is decided
- the Whooper Swan (card 571), [the plate](https://commons.wikimedia.org/wiki/File:Nederlandsche_vogelen_(KB)_-_Cygnus_cygnus_(490b).jpg): the print (a plate of *Nederlandsche Vogelen*, a file of Wikimedia Commons whose page names the website of the Koninklijke Bibliotheek as the scan's source) went through the three steps of "The edit" and is not in the pack, because its page shows, in the file's embedded data, the row "Copyright holder" with "Koninklijke Bibliotheek Den Haag Nederland", in data that dates itself to 2 November 2012, beside the page's public-domain mark. The page has no licence, no "all rights reserved" and no notice that asks leave. The pack holds the Common Crane's plate of the same book back (card 500), whose data names the same holder and says "all rights reserved". The print can come in once it is decided whether the holder's row alone holds a plate back. Since 13 December 2026 the print is in the pack: such a row holds no plate back, as was answered on 11 December 2026, and the record quotes the row ("The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", below)
- the Marsh Seedeater (card 649), [the plate](https://commons.wikimedia.org/wiki/File:SpermophilaPalustrisHart.jpg): the edit did not hold up twice. After a first mend the picture was found fit; a later, closer look at the same picture found that the small regions which clear scan paper from the gaps that the birds and the vine close take drawing with the paper and end in straight lines: one ends a cleared wedge in a hard upright line about 8 px tall on the card and takes the pale edge of the lower bird's wing feather, another takes a third of the width of the upper bird's left leg. A picture that fails twice is held. One further edit was then named and made (the cutter cuts the plate again with a smaller number of its own in place of those regions, which opens the gaps along their drawn outlines); it mended those places, and a fresh look at that picture found two detached specks of the page's stain kept as picture (one beside the lower bird's tail end, one at the picture's leftmost point) and the corner of the one small region left, which still nicks a stalk's outer edge. The plate stays held.
- the Spoon-Billed Sandpiper (card 432), [the plate](https://commons.wikimedia.org/wiki/File:Eurinorhynchus_pygmaeus_-_1820-1860_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ17400275.tif): the edit did not hold up twice. After a first mend the picture was found fit; a later, closer look at the same picture found that the birds' mask does not end on the drawn line at two places: under the left bird's tail it keeps bare paper of the clipping below the drawn line, with a spur about 8 px deep on the card, and at the top of the gap between the two birds it ends flat, with a see-through slit through the feathers' dark lower line. A picture that fails twice is held.
- the Brazilian Teal (card 617), [the plate](https://commons.wikimedia.org/wiki/File:Querquedula_brasiliensis_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ17600445.tif): which of the sheet's two prints shows the card's bird is not confirmed. The file page of Wikimedia Commons, as it stood on 9 Dec 2026, names the sheet as a whole (New Latin name "Amazonetta brasiliensis"). The print that shows the bird standing is lettered with another name ("981. 982. Novae Hispaniae GM." and "Querq. mexicana BRIS"), and a question mark in pencil stands beside it on the mount; the other print shows a duck on the water, and a bird drawn swimming is not taken out of its water.
- the Chiloé Wigeon (card 618), [the plate](https://commons.wikimedia.org/wiki/File:Mareca_chilo%C3%ABnsis_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ17600335.tif): the edit did not hold up three times. First a region that clears the paper between the left bird's legs was found to take a claw of the lower foot and to end in a hard upright edge; the claws were brought into the bird's mask and the regions ended at drawn outlines. A fresh look at that picture found that the claw of the upper toe of the same bird's raised foot lay outside the mask; one more entry in the bird's prompts brought it in. A third fresh look then found that the two small regions between the legs clear the turfs' own pale washed ground, with the strokes drawn on it, and not scan paper, and end that ground in straight lines (about 2 px on the card each). What is left to do: take the two regions out and let the perch's mask hold the ground between the legs, which needs a point in the perch's prompts at the left bird and a further run of the model.
- the Royal Spoonbill (card 335), [the plate](https://commons.wikimedia.org/wiki/File:Gouldauroyallg.jpg): the file was changed after the scan was made. Its page on Wikimedia Commons, as it stood on 9 Dec 2026, says in the Source field "Present version cropped and levels adjusted by uploader User:Kahuroa", and the file has that one version. A file whose tones or colours somebody changed after the scan is not taken. The bird's plate came into the pack on 13 December 2026 from another source, a leaf of the book at the Internet Archive ("The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", below); this file is not in the pack.
- the Masked Lapwing (card 313), [the plate](https://commons.wikimedia.org/wiki/File:Chettusia_miles_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ17200135.tif): the edit did not hold up twice. First the lower rim of its ground patch was found to be a hard step; the patch was ended higher, and a fresh look at that picture then found that the bird's mask keeps a stub of the far leg's cast shadow, the grey hatching on the ground, at full strength above the patch (about 5 by 4 px on the card). A point in the bird's prompts that lets the stub go was tried once: the new mask let it go and lost the forward foot's three front toes and the rear foot's upper toe with it, so it was not applied. The mend that is left (the point, and an entry of its own for each of those toes) takes a further run of the model and a third look, which the rule for a picture that fails twice does not give.
- the White-Breasted Woodswallow (card 354), [the plate](https://commons.wikimedia.org/wiki/File:Artamus_leucorhynchos_-_1825-1834_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ16400131.tif): the edit did not hold up twice. First a rest of the page's stain was found kept at the branch's lower end and cut flat; small regions took it out, and a fresh look at that picture then found that a region of the first edit takes the tip of the white under-tail coverts where they lie against the tail (a see-through slit, about 24 px of drawn feathers on the card) and that the new regions end the branch in hard steps at the larger size. Each of the three places needs a change of its own, and a picture that fails twice is held.
- the Baya Weaver (card 361), [the plate](https://commons.wikimedia.org/wiki/File:Ploceus_philippinus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ15900041.tif): the edit did not hold up twice. A closer look at the edited picture found the bird's own mask narrower than the bird at the lower tip of the yellow breast, and a hard straight line where the pasted print's scissor cut ends the branch; both were mended, and a fresh look found the mended picture fit. A further fresh look at that picture then found a wedge of the clipping's bare paper at full strength inside the loop that the hind toe, its claw and the branch close (by that look's measure about 5 by 4 px on the card and about 8 by 7 px in the larger picture; a further look counted 17 px of it on the card and 32 in the larger picture). The closer look before the mend had named that paper, and the mend had left it. A picture that fails twice is held. What is left to do (a point that leaves the loop out of the bird's mask, and a small region round it that keeps the claw's outline) takes a further run of the model and a further look, which the rule for a picture that fails twice does not give.
- the Little Egret (card 406), [the plate](https://commons.wikimedia.org/wiki/File:Egretta_garzetta_garzetta_Hardwicke.jpg): the scan cuts the bird: the long plumes of its back run off the file's left edge, so their ends are not in the file, and no edit brings back what a scan does not have. The bird's other plate, a leaf of The Birds of Great Britain, is set aside in the pack already for its painted scene. Since 13 December 2026 the bird has a plate all the same, cut from another print, a plate of *The Birds of Europe* of 1837 that shows the whole bird ("The plate that came in after the answers of 12 December 2026: card 406", below)
- the Sarus Crane (card 427), [the plate](https://commons.wikimedia.org/wiki/File:Grus_antigone_-_1825-1834_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ17300115.tif): the name is not confirmed by the pack's rule. The card's name is Antigone antigone; the file page of Wikimedia Commons, as it stood on 9 Dec 2026, gives "Grus antigone" alone (its description, both of its Latin name fields and the category "Grus antigone (illustrations)"). A page that gives only an older name is tied in two steps (`test/plates.test.mjs`): the second asks for a name lettered on the print itself that is a title of the species' entry in `scripts/species/wikidata.json` (Q28114126), and the print's caption gives a French name and another Latin name, neither of them such a title. Since 12 December 2026 the bird has a plate in the pack's files all the same, cut from another print, a plate of *A History of the Birds of Europe* that is lettered "GRUS ANTIGONE" and whose own file page gives the card's scientific name; that plate is held back to be looked at again, and the site shows nothing of it ("The plates that came in after the answers of 12 December 2026: cards 403, 407, 414 and 427", below)
- the Spotted Dove (card 433), [the plate](https://commons.wikimedia.org/wiki/File:CompanyPainting0718.jpg): the name is not confirmed by the pack's rule. The card's name is Streptopelia chinensis; the file page of Wikimedia Commons, as it stood on 9 Dec 2026, gives "English: Spotted dove" and the category "Spilopelia chinensis (illustrations)", and the word Streptopelia nowhere. A page that gives the species word under another genus is tied in two steps (`test/plates.test.mjs`): the second asks for a name lettered on the plate itself that is a title of the species' entry in `scripts/species/wikidata.json`; the painting is lettered with no name, and the entry for the card's species (Q10821950) holds no title. Since it was answered on 14 December 2026 that a name may be tied through one other page, with every step quoted, the plate is in the pack: its page files it under the species' name in the genus *Spilopelia*, and the page Wikispecies has for the card's scientific name gives that name and the card's for one species, which the credit says ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007", below).
- the Rufous-Collared Sparrow (card 671), [the plate](https://commons.wikimedia.org/wiki/File:Zonotrichia_pileata_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ16000291.tif): the edit did not hold up twice. A closer look at the edited picture found two claw tips lost, scan paper kept inside the loops of claws, and both legs parted from the body by a see-through crack; the mend brought the legs' tops and the two claw tips into the bird's mask and cleared three claw loops, and a fresh look found the mended picture fit. A further fresh look at that picture then found a fourth claw, the upper front claw of the left foot, not treated: the scan paper inside its hook (13 px of the scan, about 2 by 4 px on the card) shows at nearly full strength where the cutter's own cut had it at about half strength or less, and the claw's hooked tip is fainter than in the cutter's own cut, its last pixels nearly gone (by two looks' measures: the paper at 68 to 100 % where the cutter's own cut had twelve of its thirteen pixels at 14 to 54 %; the tip's stroke at 6 to 64 % where the cutter's own cut had 69 to 90 %). The closer look before the mend had named the paper in that claw, and the mend had left it. A picture that fails twice is held. What is left to do (an entry of its own for this claw in the bird's mask, and a small region round it) takes a further run of the model and a further look, which the rule for a picture that fails twice does not give.
- the Greater Snow Goose (card 481), [the plate](https://commons.wikimedia.org/wiki/File:Anser_caerulescens_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ17600151.tif): the name is not confirmed for this card. The card is a race, Anser caerulescens atlanticus; the file page of Wikimedia Commons, as it stood on 9 Dec 2026, gives the species alone ("Anser caerulescens" in its description and in both of its Latin name fields, and the category "Anser caerulescens (illustrations)"), and the word atlanticus stands nowhere on it. A file found by the bird's name is tied by words of its own page that hold the card's scientific name (`test/plates.test.mjs`), and this page has none; the print's own lettering was not found to name the race either.

### The plates cut on 5, 7, 9 and 10 December 2026 that came in on the answers of 11 December 2026

Ten plates that were made by 11 December 2026 and were not in the pack came in on what was answered
on 11 December 2026: seven whose row of the table of edited plates names a fault that stays, two
edited plates of a painted scene, and one whose file was uploaded again after the scan was made.
Each came in as it was made. Before it came in, its picture was made once more from its scan, its
record and its masks, by `cut-plate.py` and `plate_style.py` as they are here, and came out byte for
byte as it was. No mask and no operation was changed, no picture was mended, and none was passed by
a new look.

**Seven plates with a fault that stays.** Each went through the three steps of "The edit", above,
and the last look at it named something small that was not mended. It was answered on 11 December
2026 that these seven are shown as they are. Each plate's row of the table of edited plates ("The
edit", above) says what was done and names the fault:

- the Baya Weaver (361): a fleck of the clipping's bare paper stays inside the curl of the lower
  foot's hind claw (about 5 by 4 pixels of the card)
- the Chiloé Wigeon (618): two small regions between the legs clear the turfs' own pale washed
  ground, which is no scan paper, and end it in straight lines (about 2 pixels of the card each)
- the Ibisbill (402): the scan does not have the very end of the upper wing's tip, which runs into
  the book's fold, and the plate is shown without it
- the Ivory Gull (484): the upper wing's tip is cut short: the mask ends in that feather's bare
  white band, where the scan has no drawn line that says where the feather ends
- the Masked Lapwing (313): a small grey stub of the far leg's painted shadow stays on the ankle,
  above the patch of ground (about 5 by 4 pixels of the card)
- the Rufous-Collared Sparrow (671): the upper front claw of the left foot keeps a speck of paper in
  its hook (about 2 by 4 pixels of the card), and that claw's tip is thinned
- the Spoon-Billed Sandpiper (432): a strip of the clipping's paper a few pixels deep stays under
  the left bird's tail, and where the two birds meet the gap between them ends flat, with a short
  see-through slit

**A plate that comes in so later goes the same way** (answered on 12 December 2026, for the
plates that were shown then). To the import and to the tool it is a plate like any other: its
record pins its edit, `plate_style.py check` makes its picture again byte for byte from its scan,
its record and its masks, and no check of a picture asks less of it. What tells it apart is said
in words. A list like the one above names each plate in a line of its own: "- the", the bird, the
card's number in brackets, a colon and the fault that stays. The list follows a paragraph that
begins, in bold, with a line that counts its plates in a word, as the line of the seven does
(for nine plates: "Nine plates with a fault that stays."), and that says when it was answered
that they are shown as they are ("answered on 12 December 2026"). The plate's row of the table of
edited plates says what was done and names the fault.
`test/plates.test.mjs` reads every such list of this file, however many there are, and fails on a
plate without its fault's sentence, on a count that is not the list's, on a list that does not
say when it was answered, on a bird that is not the card's, on a plate named twice, on a plate
whose record pins no edit and on a plate without its row of the table. The lists are written with
the plates and typed in no test.

Five of the seven are files of Wikimedia Commons that were found by the bird's name ("How they were
found", above), for birds that had no plate: the Baya Weaver (361), the Chiloé Wigeon (618), the
Masked Lapwing (313), the Rufous-Collared Sparrow (671) and the Spoon-Billed Sandpiper (432). What
this section says above of such a record holds for each: it quotes, under `read.name`, the words of
its own file page that give the card's scientific name, its file history was read and has one
version, and it has a `grade` and none of the survey's readings. Their file pages are in
`fetched.tsv` as they were fetched on 9 December 2026 and their renditions as they were fetched on 4
or 10 December 2026, each once. The pictures were cut on 10 December 2026 by `cut-plate.py` with the
cutter's own numbers, and the edits were made on 10 and 11 December 2026 by `plate_style.py`.

**The Masked Lapwing's credit names the one its print is signed by.** The file's page has no artist
or author field, and one line of the sheet names somebody: a printed signature in the lower border
of the large print's frame, at the left, "Martinet.", in slanted letters less than ten pixels tall in
the fetched picture. The record quotes it by itself under `read.artist`, as read on the plate, and the
credit names Martinet in the signature's own word: the signature does not say what he did on the
print, and no fetched page says which Martinet he is, so the credit gives no first name. The plate's
ground, `old-publication`, asks for no year of his. The record first said "artist not named", because
the two readings it was written from did not give every letter of the signature; two more readings of
the scan, made apart, each give the word whole, and the four give one name. "A plate can name nobody"
(above) is for a sheet that has no such line, and `test/plates.test.mjs` holds this credit to the
quoted signature.

The other two had a record that was held back, because the cut loses a pale bird with the paper: the
Ibisbill (402) and the Ivory Gull (484), leaves of books at the Internet Archive. Their pictures
were cut on 7 December 2026 and the edits were made on 7 December 2026: the bird's own mask stands
in the cut's place. Their lines under `held` in `decisions.json` are gone, and each one's line under
`again` says what became of the plate.

**Their larger pictures.** Two of the seven, the Baya Weaver's and the Rufous-Collared Sparrow's,
have the larger picture of their edit, made on 11 December 2026. In it the fault is the same,
larger: on the frame's white it is hard to see, and on a dark ground it shows as a pale fleck in a
claw. The other five (cards 313, 402, 432, 484 and 618) keep the card's picture on a card's page. No
larger picture of theirs was made for the pack and none was looked at, because a larger picture
shows a fault of a mask's edge two to three times as large as the card does ("The larger picture on
a card's page", above). `test/plates-large.test.mjs` names the five with the plates whose larger
picture a look kept out, so a larger picture of one of them comes only by a change of that list,
after a mend and a look.

**Two edited plates of a painted scene.** The Plains-Wanderer (325) and the Purple Heron (415) are
leaves of books at the Internet Archive that `scenes` in `decisions.json` had as `waits`. The cutter
left the painted scene out on 9 December 2026 (the record says `scene`), and the cut was edited on 9
December 2026 ("The edit", above). A plate with both could not come in until it was answered, on 11
December 2026, that it may ("Painted scenes", above). Their rows are `in` now. The record of each
has `scene` and `edit`, its credit says both, its row of the table of edited plates says what the
edit did, and the table of "Painted scenes" says what its rectangle leaves out. Each has the larger
picture of its edit, made on 9 December 2026.

**One file that was uploaded again.** Pesquet's Parrot's plate (322) is a file of Wikimedia Commons
that was found by the bird's name, and its record was held back from the start: the file's history
has two versions, and the entry of the current one says "higher resolution, color, brightness". Such
a file may be shown since 11 December 2026 where its record quotes those words ("Four answers of 11
December 2026", above). The record has them under `pageSays.changed`, with "file history" as their
place, and its line under `held` in `decisions.json` is gone. The picture is the plain cut that the
record pinned, cut on 5 December 2026 by `cut-plate.py`; it was not edited. Its larger picture was
made on 12 December 2026 by `cut-plate.py` from the same scan, with the same numbers.

**What was not taken.** No other plate was looked at with these ten, and none of the ten was left
out.

### The plates that were edited on 11 and 12 December 2026

Eight more plates were made on 11 December and 12 December 2026 for birds that had none: all from files of Wikimedia Commons that the search by the bird's name had found ("How they were found", above). Each went through the three steps of "The edit", above: eight were edited after the cut. Five of them are in the pack. The other three have their records and are held back to be looked at again ("Holding a plate back, and bringing it back", above). The Great Potoo's (card 631): its file's page gives two men in its Author field, Alfred Brehm and Thomas Rymer Jones, the page's title of the book says that the book is from the text of Dr. Brehm, and the print letters nobody as its maker. So nothing that was read says who drew the plate, and the record's ground, which rests on the artist's year, counts Alfred Brehm's. The Spotted Nothura's (card 684): its sheet is a strip with two figures, and the picture shows the left one, under which "major" and a second word are written by hand; the word of the card's species name, "maculosa", is written under the right figure and in the name at the mount's foot. The Strange-Tailed Tyrant's (card 687): in its picture the pale band along the lower edge of the folded wing and the upper end of the pale feather under the tail are see-through inside the bird's outline, where the cutter took the pale feathers for paper. What this section tells of those three plates is how they were made.

**The files of Wikimedia Commons.** Their renditions are in `fetched.tsv` as they were fetched on 4 December 2026, each once, but for the Great Potoo's and the Ruddy Ground Dove's, fetched on 5 December 2026 and the Spotted Nothura's, fetched on 11 December 2026. Two of them are 1920 pixels wide, the widest the pack pins, because the bird is a small figure on a mounted sheet (the Ruddy Ground Dove's and the Spotted Nothura's). Their file pages are in `fetched.tsv` as they were fetched on 11 December 2026, each once: it is that day's page a record quotes, and the licence boxes, the table of the file's embedded data, the categories, the artist, the date and the file history were read on it. Each file has one version, the upload its page lists. Each record quotes under `read.name` the words of its page that give the card's scientific name: the collection's "New Latin name", a line of the page's description, or the category the page files the print under. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The pictures the records pin were cut on 11 December 2026 by `cut-plate.py` with the cutter's own numbers or, for the Horsfield's Bronze-Cuckoo's, the Ruddy Ground Dove's, the Southern Lapwing's, the Spotted Nothura's and the Stork-Billed Kingfisher's, with the settings the record names under `cut`; where a plate was edited after the cut, its picture was made by `plate_style.py`, on 11 December (the Great Potoo's and the Horsfield's Bronze-Cuckoo's) or on 12 December (the Ruddy Ground Dove's, the Southern Lapwing's, the Spotted Nothura's, the Stork-Billed Kingfisher's, the Strange-Tailed Tyrant's and the Tropical Royal Flycatcher's). Beside them the table has, for these plates, species rows: the pages a record quotes for a person's years or for a name of the bird.

**The files under a licence.** One of these files states a licence that asks for credit, CC BY 2.0, beside a mark of the public domain: the Great Potoo's. Its record has a ground beside the licence (`artist`), as the records of the pack's other scans under CC BY 2.0 have, whose pages state a mark of the public domain for the plate beside the scan's licence ("A licence that asks for credit", above); the record holds the licence, the address of its text and whom the page asks to be named (Biodiversity Heritage Library), each in the page's words, and the credit names them.

The table of the file's embedded data was read too, on the page of each of the seven files of this section that has one (the Great Potoo's page has no such table): none has a row on a copyright or on terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Great Potoo (631) | The page: Flickr tags "taxonomy:binomial Nyctibius grandis"; category "Nyctibius grandis"; the credit is Alfred Brehm and Thomas Rymer Jones · Cassell's Book of Birds · c. 1875. The print: a leaf of a book with one picture; under it a plate line that ends "Cassell's Book of Birds", the title "THE TAWNY GOATSUCKER" and, after a long rule, "Nyctibius grandis", and a line on the size; no signature, no monogram and no handwriting was found by either reading | edited after the cut: the cut kept a wedge of the scan's paper between the bird's side and the arch of the stump, and a speck of the printed plate line under the tip of the lowest leaf: the scan is cut again with a smaller `holeArea`, which clears the wedge, and inside a box that ends in the paper between that leaf's tip and the printed line, so that no lettering is in the picture |
| Horsfield's Bronze-Cuckoo (296) | The page: New Latin name "Chrysococcyx basalis"; category "Chalcites basalis"; Old Latin name "Cuculus temminckii"; the credit is Jean Gabriel Prêtre · Iconographia Zoologica · before 1849. The print: one engraved print with one bird, on a tinted sheet pasted on a mount; over the picture, by hand, "Temm. Pl. col. 102."; under it a caption for two figures, whose first half is struck out by hand and whose second half reads "2. C. chalcite, mâle.", and a small figure number beside the bird; at the print's lower left, very small, "Pretre."; on the mount, by hand, "Cuculus Temminckii Gray" with a place, and a number in pencil | edited after the cut: the cut had taken the pale throat, breast and belly with their feather drawing, the pale spots at the tail's edge and the pale surface of the perch for paper: the bird's own mask and the mask of its perch stand in the cut's place, so that both show whole, as the scan has them |
| Ruddy Ground Dove (668) | The page: New Latin name "Columbina talpacoti"; category "Columbina talpacoti (illustrations)"; Old Latin name "Chaemepelia talpacoti"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: a mount with two small pasted slips, each with one bird and one printed figure number ("1424." on the upper, "3379" on the lower) and no name; on the mount, by hand, "Chaemepelia Sw. (Talpacotia Bp.)" and under it a second name that begins "Columba" and ends "Sw. / Brasil. /", and a number in pencil, "9341"; no signature was found by either reading | edited after the cut: the cut kept the scan's bare paper in the gap that the two legs, the belly and the stone close and a fleck of the page at the stone's right tip, and it had taken pale parts of the stone for paper (its upper left, a patch under the left foot's inner toe and a patch under its top line beside a claw of the right foot): the gap and the fleck are cleared inside small boxes, the bird and its stone kept there by their masks, and the stone's own mask stands inside five boxes over those pale parts, which brings them back; everywhere else the cut stands. It has no larger picture: the bird's part of the scan is too small for one by the pack's rule |
| Southern Lapwing (680) | The page: New Latin name "Vanellus chilensis cayennensis"; category "Vanellus chilensis cayennensis"; Old Latin name "Vanellus cayennensis"; the credit is François-Nicolas Martinet · Iconographia Zoologica · before 1804. The print: one engraved print inside a frame of yellow lines; a slip pasted over its upper left corner carries three small birds and the printed numbers "678.", "679." and "680."; under the picture the printed caption "Vanneau armé, de Cayenne."; in the frame's lower band, small, a name whose letters neither reading swears to; on the sheet, by hand, a line at the top right that cites Buffon, at the foot "Belonopterus Reich." and under it a name that ends "cayennensis Gm." with places, and a number in the corner | edited after the cut: the cut ended in straight lines through the crown and through the ground above the feet, showed two birds of a slip that is pasted over the frame's corner, and had taken the white cheek, belly, flank and undertail for paper: the print is cut again from inside its frame, the bird's own mask stands, and the slip, the frame's line and the painted ground are taken away but for a soft patch of ground under the feet; the crest's fine strands stay as the cutter cuts them, with a thin rim of the scan's paper close round them |
| Spotted Nothura (684) | The page: New Latin name "Nothura maculosa"; category "Nothura maculosa"; the credit is artist not named · Iconographia Zoologica · 1820–1860. The print: a strip with two birds, each on a tuft of grass, pasted on a mount; in the picture beside the left bird the figure number "1575.", and a second number beside the right bird; under the left bird, by hand, a name that begins "major", under the right bird "maculosa Tem"; on the mount, by hand, a line that begins "Nothura" and under it "Tinamus maculosa Tem. / Brasil /", and "9902" in pencil; no signature was found by either reading | edited after the cut: the cutter took the bird's white throat and the pale front of its breast for paper, and its window ended through the lowest blades of the grass the bird walks on, so that the ground ended in a straight line: the bird's own mask stands inside a box round the throat and the breast's front, so that they show as the scan has them, and the bottom fades to nothing over 20 pixels of the card, fewer than the rules' 28, because the grass under the feet lies wholly inside 28 pixels of the cut; the bird's own mask keeps the feet and the claws solid. It has no larger picture: the bird's part of the scan is too small for one by the pack's rule |
| Stork-Billed Kingfisher (436) | The page: New Latin name "Pelargopsis capensis"; category "Pelargopsis capensis (illustrations)"; Old Latin name "Halcyon capensis"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: a mount with two pasted prints, each inside a ruled line with a Roman plate number over it ("CCCXCIX." over the upper, "CCCCXXVI." over the lower); the upper print has a line of printed figure numbers under its birds and no name; the lower print has a printed figure number and two lines written by hand; on the mount, by hand, "Pelargopsis Glog." and under it "Halcyon capensis Lin." with a place, and a number in pencil; no signature was found by either reading | edited after the cut: the cut kept a piece of a printed figure number as a speck beside the branch and the end of that number's dash on the front bird's lower toe, and it had taken the white throat of the bird behind for paper: the speck and the dash's end are cleared inside two small boxes of bare paper, and the bird's own mask stands inside a box round the throat, so that the throat shows as the scan has it |
| Strange-Tailed Tyrant (687) | The page: Description "« Muscicapa psalura » = Alectrurus risora"; category "Alectrurus risora"; the credit is Jean Gabriel Prêtre · Nouveau recueil de planches coloriées d'oiseaux · 1838. The print: a leaf of a book with one picture, cut by the scan at both sides; under the picture the printed caption "Gobe-mouche ÿetapa, mâle."; at the lower left a printed name of which "rêtre." is whole and the first letter is cut by the scan's edge; at the top right a number whose last figure the edge cuts; no handwriting | edited after the cut: the cut ended above the tip of the lower tail streamer and kept a wedge of the scan's paper between the two legs: the scan is cut again with the whole scan as the page, so that the streamer ends in its point, and the paper between the legs is cleared, the bird and the cut branch it stands on kept by their masks, with two small boxes for the paper at the wedge's upper end beside the thigh's pale fringe |
| Tropical Royal Flycatcher (695) | The page: Description "Megalophus regius = Onychorhynchus coronatus coronatus"; category "Onychorhynchus coronatus (illustrations)"; the credit is William Swainson · A selection of the birds of Brazil and Mexico · 1841. The print: a cropped leaf with one bird on a twig and two outline drawings under it; neither reading found a letter or a number that it is sure of (one gives strokes on the branch's foot as a guess, the other reads them as the bark's shading) | edited after the cut: the cut kept a second study of the sheet, an outline drawing of the bill with its bristles, as a piece of its own under the bird, and it ended in the cutter's page window, which cut the tips of the crest's topmost feather flat: the scan is cut again with the whole scan as the page, so that the crest ends in its points, and with a larger `minArea`, which leaves that drawing out and keeps the bird and its twig as they were |

**What was not taken.** One more plate was looked at with these and was not taken then (one of them, the Shiny Cowbird's, came into the pack later, as "The plates that came in after the answers: cards 610 and 677", below, tells); none of them got a record or a picture with them:

- the Shiny Cowbird (card 677), [the plate](https://commons.wikimedia.org/wiki/File:Molothrus_bonariensis_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ15800297.tif): after the edit two small faults stay that the tool does not mend together: at the tip of the tail a column of a stain of the page is kept and ends in a straight line, and the top of the stem behind the bird, which the print's frame cuts, ends flat in the picture's first row, where no fade can soften it because the topmost leaf's outline lies in the same rows. The plate came into the pack later with both mended: the twig behind the bird is taken out, its stem with it, and the tail ends at its own tip ("The plates that came in after the answers: cards 610 and 677", below)

### The plates from books that were cut on 11 and 12 December 2026

Three more birds that had no plate have one whose picture was cut on 11 or 12 December 2026: each comes from a leaf of a book at the Internet Archive, of a volume that the pack had plates from already ("A plate from a book at the Internet Archive", above). Each was examined, and looked at beside its scan by a verifier who had not made its masks, as "The edit", above, says, before it came in.

**The leaves.** The picture of each leaf is in `fetched.tsv` as it was fetched on 5 or 11 December 2026, once, when the leaf was found; they are 1,808 to 1,892 pixels wide. The record of each of the two volumes is the `book` row that the fetch table had already (fetched on 4 December 2026). It was read at the Archive again on 11 December 2026, and it had then one field that speaks of rights, the one the plate's record quotes: `possible-copyright-status`, "NOT_IN_COPYRIGHT" (*Avium species novae*, t.2 (1825)); `possible-copyright-status`, "Public domain. The BHL considers that this work is no longer under copyright protection." (*The Birds of Europe*, v.4 (1837)). One more `book` row comes with these plates: the text of the scan of the British Museum's *Catalogue of the Birds*, vol. 27 (1895), fetched on 5 December 2026, which the Greater Flamingo's record quotes.

| plate | the book and the leaf | what the print is lettered with, and what ties it to the card | what became of the cut |
|---|---|---|---|
| Greater Flamingo (138) | *The Birds of Europe*, the volume its record at the Archive calls "v.4 (1837)"; leaf n189 of the scan, from Smithsonian Libraries. The credit is Edward Lear · The Birds of Europe · 1837 | The print: under the picture "FLAMINGO." and, under that, "Phœnicopterus ruber;(Linn" (one dot or two before the bracket closes); under these, at the left, the line of E. Lear, which ends "Lear del et lith.", and at the right the printer's line, which begins "Printed by C" and ends "llmandel."; in the picture's lower left corner a signature in a running hand that ends "Lear del."; and a number in pencil on the margin, of which only the last figure, "7", is sure. The tie: The plate prints Flamingo and Phoenicopterus ruber, which is today the name of another flamingo; the account of the plate in the same volume is headed Common Flamingo, Phoenicopterus ruber, Linn. The British Museum's Catalogue of the Birds (vol. 27, 1895, pp. 12 to 14) enters this very plate, 'Gould, B. Eur. iv. pl. 287 (1837)', under Phoenicopterus roseus, the card's scientific name, in a line of its list of names that begins 'Phoenicopterus ruber, Boie (nec Linn.)': the name as others than Linnaeus used it (all quoted under read.name from the texts of the two scans, as a machine read them). The tie is through a second book. | edited after the cut: the cut took the pale parts of both birds for paper, so that the adult's neck and head were an outline and the young bird's neck a hollow ring, and it kept the grasses, the ground and a strip of the page's paper up to a straight line at the right: the birds' own mask stands in the cut's place, the grasses, the rest of the ground and the paper are taken away, and a soft patch of the painted ground is left under the feet and the lying bird; at the two pointed ends of the gap between the adult's belly and its folded leg the cutter's own cut stands, and the hair-fine last strokes of two hanging plumes are left out. Its credit adds "background removed, edges softened". It has a larger picture for the card's page |
| Red-Legged Partridge (204) | *The Birds of Europe*, the volume its record at the Archive calls "v.4 (1837)"; leaf n81 of the scan, from Smithsonian Libraries. The credit is John Gould and Elizabeth Gould · The Birds of Europe · 1837 | The print: the picture lies on its side on the leaf, and its lines run up the leaf's side: "RED-LEGGED PARTRIDGE." and, under that, "Perdix rubra, (Briſs:)"; in the picture's left corner "Drawn from Nature & on stone by J & E. Gould."; in its right corner the printer's line, which ends "Hullmandel."; on the leaf's lower margin, in pencil, "260". The tie: the print's own words hold the card's English name. | edited after the cut: the cut kept the painted strip of land behind the bird, with its far hills and bushes, and took the white throat for paper: the bird's own mask stands in the cut's place, so that the throat with its drawn front edge is back, the scene is taken away, and a soft patch of the painted ground is left under the feet. Its credit adds "background removed, edges softened". It has a larger picture for the card's page |
| Neotropic Cormorant (653) | *Avium species novae*, the volume its record at the Archive calls "t.2 (1825)"; leaf n328 of the scan, from Smithsonian Libraries. The credit is M. Schmid · Avium species novae · 1825 | The print: under the picture, in one line, "CARBO brasilianus . Mas" and, under that, "Tab .CVI ."; a small cross stands before the name, by hand. No line names who drew or engraved the plate. The tie: The plate prints Carbo brasilianus: the species word of the card's name, Nannopterum brasilianum, under another genus. | edited after the cut: the cut set its window inside the scan's left and right sides and so cut off the hooked tip of the bill and the tips of the tail feathers, which the scan has whole: the plate is cut again with the whole scan as the page, and the bird is whole; that cut still kept rests of the shadow that the plate draws on the ground beside the standing leg, a speck of the page by the head and a strip of the scan's darker edge beside the bill: in six small regions the bird's own mask stands in the cut's place and takes these out; everywhere else the cutter's cut stands. Its credit adds "recut, background removed". It has a larger picture for the card's page |

**What was not taken.** Four more leaves were looked at with these and were not taken then (four of them, the Indian
Peafowl's, the Noisy Miner's, the Red Wattlebird's and the Rufous-Banded Honeyeater's, came into the pack later, the
Indian Peafowl's as its line says, the Red Wattlebird's and the Rufous-Banded Honeyeater's, the
Red Wattlebird's by another print of the bird, as "The plates that were cut on 12 December 2026 and
came in after the answers: cards 285, 329, 338 and 342", below, tells, and the Noisy Miner's, as
"The plate whose name a second book ties, in the pack since 14 December 2026: card 317", below, tells); none of them got a record or
a picture with these:

- the Noisy Miner (card 317), [the leaf](https://archive.org/details/birdsAustraliav4Goul/page/n315/mode/1up): the print was cut and edited (the two birds' pale heads and tail tips brought back, two branch ends softened), and the edited picture was looked at closely twice and found wanting twice: first the bills and the lines under the throats, which were then mended, and then small marks of the page that the picture still keeps as if they were drawn (a dark dot under the lowest leaf, two grey-blue blots, a dozen small dots and two slivers of paper between stalks). A picture that is found wanting a second time is not taken. Each mark would go with a small region over paper alone; the birds themselves are whole and sound.
- the Red Wattlebird (card 329), [the leaf](https://archive.org/details/birdsAustraliav4Goul/page/n231/mode/1up): the print is lettered with the card's scientific name, but the scan does not show the bird whole: its tail runs at full breadth into a straight line near the leaf's right side, where the edge of the next leaf lies over it at the book's gutter, and the tail's end is not on the scan. Nothing is drawn or filled in; another scan of the same plate that shows the tail's end would bring it in.
- the Rufous-Banded Honeyeater (card 338), [the leaf](https://archive.org/details/birdsAustraliav4Goul/page/n215/mode/1up): the print was cut and edited (the white parts of the perched bird brought back, the spray above the birds taken away, the branch's cut end softened), and the edited picture was looked at closely twice and found wanting twice: first the branch's end, the toes and paper left in closed gaps, which were then mended, and then a slit one pixel wide between the perched bird's white under-tail and the leaf across it, and rests of paper in three small gaps by the nest. A picture that is found wanting a second time is not taken. Both birds are whole; in two of the places paper can hardly be told from a drawn stroke.
- the Indian Peafowl (card 403), [the leaf](https://archive.org/details/gamebirdsofindia01hume/page/n135/mode/1up): the book has no plate of this bird. Its account says: "The bird is so well known that we considered it unnecessary to give any separate plate of it ; but a smaller figure of it has been introduced below that of the Burmese Pea-Fowl". That small figure feeds inside the painted scene of the other bird's plate, which is lettered with the other bird's name alone; it does not stand apart, and no printed word names it. A plate of the bird from another book would bring it in. Since 12 December 2026 the bird has a plate all the same, cut from another print, a plate of *A Monograph of the Phasianidae* that shows a cock and a hen on a dead bough ("The plates that came in after the answers of 12 December 2026: cards 403, 407, 414 and 427", below)

### The plates that were cut on 11 December 2026

One more bird that had no plate has one whose picture was cut on 11 December 2026: from a file of Wikimedia Commons whose plain cut could not enter the pack as it was, one that the search by the bird's name had found ("How they were found", above). It went through the three steps of "The edit", above, before it came in.

**The file of Wikimedia Commons.** Its file page is in `fetched.tsv` as it was fetched on 11 December 2026, once: it is that day's page the record quotes, and the licence boxes and the categories, the artist, the date, the file history and the table of the file's embedded data were read on it, so that a file that had gone or changed since it was found would have been left out. It had not: the file has one version, the upload its page lists; the table of its embedded data has no row on a copyright or on terms of use. Its scan is in `fetched.tsv` as it was fetched on 4 December 2026, once. It is the rendition 960 pixels wide. The record quotes under `read.name` the words of its page that give the card's scientific name: a field of the page and the category the page files the print under. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The picture the record pins was cut on 11 December 2026 by `cut-plate.py` with the cutter's own numbers; it was edited after the cut, and that picture was made by `plate_style.py` on 11 December 2026.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Little Tinamou (646) | The page: New Latin name "Crypturellus soui"; category "Crypturellus soui"; the credit is François-Nicolas Martinet · Iconographia Zoologica · before 1804. The print: under the picture "Le Soui ou petit Tinamou, de Cayenne."; above the frame, by hand, "829. Pl. enl." at the left and "Buffon V pag. 226." at the right; a slip pasted over the frame's upper border shows two small birds of another plate, with "CLXXXIV." at its upper right and two small numbers under the birds, of which one digit is not settled. The engraver's name in the frame's lower border, two lines by hand under the plate and a pencilled number are not settled letter for letter. | edited after the cut: the cut had kept the ruled frame round the print, strokes of the lettering beside it, the two small birds of a slip pasted over the frame's top and the painted ground from side to side with its rock, and it had taken the white throat for paper: the bird's own mask stands, which brings the throat back; a soft patch of the ground stays under the feet and everything else is taken away |

**What was not taken.** Ten more plates were looked at with it and were not taken then (six of them, the Black-Crowned Night-Heron's, the Canada Goose's, the Daurian Jackdaw's, the Giant Fish Owl's, the Steppe Eagle's and the Whooper Swan's, came into the pack later, the first by another print of the bird); none of them got a record or a picture with it:

- the Giant Fish Owl (card 457), [the plate](https://commons.wikimedia.org/wiki/File:BuboBlakistoniKeulemans.jpg): the file's page names the bird by an older name alone ("Bubo blakistoni", in its description and in its one category of a species), and the print is lettered with that older name; the card has Ketupa blakistoni. The test takes such a file only where a name lettered on the plate is a title of the entry that `scripts/species/wikidata.json` has for the card's species, and that entry has no title at all, so the test would refuse the record in its words "no name lettered on the plate is a title that the entry of the card's species has". Nothing was cut. The plate can come in once that entry has its titles. Since 13 December 2026 the plate is in the pack, with a note in its record that says how its name is tied (`name-tie-list`; "The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", below)
- the Black-Crowned Night-Heron (card 37), [the plate](https://commons.wikimedia.org/wiki/File:236_Night_Heron_or_Qua_bird.jpg): the file's page lists seven versions in its file history, uploaded between 1 and 8 January 2010 in two sizes of file, and none of the newer ones is a bot's quarter turn. When the plate was looked at, the pack held back a file that was found by the bird's name whose history has more than one version ("The file histories were read", above); since it was answered on 11 December 2026 such a file may be shown where its record quotes what its page says was changed ("Four answers of 11 December 2026", above). No scan was fetched and nothing was cut. The bird's other plate that was found is a leaf of a book that `scenes` in `decisions.json` has as skipped. Since 12 December 2026 the bird has a record all the same, of another print, a plate of *Nederlandsche Vogelen*; that plate was held back to be looked at again and is in the pack since 13 December 2026 ("The plate that was cut on 12 December 2026: card 37", below)
- the Canada Goose (card 60), [the plate](https://commons.wikimedia.org/wiki/File:201_Canada_Goose.jpg): the print (plate 201 of *The Birds of America*, a file of Wikimedia Commons, with a painted scene of rock and reeds and a second goose) was edited after the cut, and the edited picture is not sound in one place: the bird's mask keeps a small rest of a reed leaf at the throat, under the tip of the white cheek (about two pixels on the card, a pale green nub in the larger picture). It is not taken with that rest. A mask of the bird without it would let the plate in. Since then it was answered, on 12 December 2026, that this plate is shown as it is, with the rest of the reed leaf that its row of the table of edited plates names; its record came with that answer, and the plate was held back to be looked at again for another thing, which no kind of note said then; since 13 December 2026 it is in the pack, with what is not known of the print in its credit ("The plates that came in on the answer of 12 December 2026: cards 60, 151, 187 and 220", below).
- the Indian Vulture (card 404), [the plate](https://commons.wikimedia.org/wiki/File:Nicolas_Huet07.jpg): the file is a present-day publisher's remake of an old plate and no scan of the print as it was printed: the page's Source field is the address of a publisher's web shop and the page names no book, no year and no library; the file's embedded data names a person of today as its author and gives the picture a title in today's words; on the picture the old painting stands inside a black border with a band of new type under it. When the plate was looked at, a file that was changed after the scan was made stayed out; since it was answered on 11 December 2026 that keeps no plate out by itself ("Four answers of 11 December 2026", above), and this plate stays out for what its page lacks: a book, a year and a library. Nothing was cut
- the Yellow Bittern (card 446), [the plate](https://commons.wikimedia.org/wiki/File:Ixobrychus_sinensis_Hardwicke.jpg): the sheet shows two herons, and its own lines of type give them two different names, neither of them the card's bird's; the file's page says of the whole sheet that it shows the Yellow Bittern, "adult and young", and does not say which figure is which. A sheet with a second figure is taken only where the sheet's own caption names the card's figure; here it names none, so which bird would be cut is a guess. The left bird's crown and the tip of its bill also end at the scan's upper edge
- the Daurian Jackdaw (card 455), [the plate](https://commons.wikimedia.org/wiki/File:Corvus_(Monedula)_dauricus_(ad)_Fauna_Japonica.jpg): the print (a plate of *Fauna Japonica*, a file of Wikimedia Commons, with a spray of willow leaves and a pale wash painted behind the bird) was edited after the cut, and the edited picture is not sound in one place: a strip of the stump under the wing's lower edge is in no mask and is taken away, so that a thin gap opens between the wing and the stump where the print has them touching (about fourteen by three pixels on the card). It is not taken with that gap. One more entry in the stump's mask at that place would let the plate in. Since it was answered on 12 December 2026 that a plate with a small fault of this kind is shown where the bird is whole and its row of the table of edited plates names what stays, the plate is in the pack as it was made, with that gap ("The plates that came in after the answers of 12 December 2026: cards 431, 442, 455, 479 and 491", below)
- the Great Argus (card 458), [the plate](https://commons.wikimedia.org/wiki/File:Argusianus_argus_argus_Hardwicke.jpg): the plate shows the hen alone: the page's description ends "- female", and the line of type under the picture names a hen too. In this species the cock differs from the hen, and when the plate was looked at a plate that showed only the hen was not taken; since it was answered on 11 December 2026 a plate may show the female alone where its sheet has no other figure, with a credit that says so ("Four answers of 11 December 2026", above). The crest also ends at the scan's upper edge. The bird's other plate that was found is a leaf of a book that `scenes` in `decisions.json` has as skipped
- the Steppe Eagle (card 469), [the plate](https://commons.wikimedia.org/wiki/File:Aquila_nipalensis_nipalensis_Hardwicke.jpg): the plate shows a brown eagle with two pale bands across the closed wing and a pale band at the tail's end, and names the bird by its bands; neither its lines of type nor the file's page say anything of the bird's age. The book that the site's own page of the Steppe Eagle quotes gives the adult as "Almost uniform brown": the banded bird of the plate is the young one, and a plate that shows only the young bird is not taken. Since it was answered on 12 December 2026 that a plate that shows only the young bird is shown where its picture is good and its credit says what it shows, the plate is in the pack, cut again from the whole scan; its credit says that the plate shows a young bird, which was read from its plumage ("The plate that shows a young bird by its plumage alone, in the pack since 14 December 2026: card 469", below)
- the Oilbird (card 655), [the plate](https://commons.wikimedia.org/wiki/File:Steatornis_caripensis_-_1832-1835_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ16700027.tif): a pale strip of the sheet's own paper (a fold of the leaf, or a strip it was mended with) runs across the whole sheet and lies over the bird's tail: where it crosses the tail the drawing is gone and pale paper stands in its place. The strip is inside the bird's own outline, so no cut takes it out, and nothing is painted or filled in a plate: the picture would show a pale band across the tail
- the Whooper Swan (card 571), [the plate](https://commons.wikimedia.org/wiki/File:Nederlandsche_vogelen_(KB)_-_Cygnus_cygnus_(490b).jpg): the print (a plate of *Nederlandsche Vogelen*, a file of Wikimedia Commons) was edited after the cut, and the edited picture is not sound in one place: between the swan's legs one row of the scan's paper is kept above the turf (about twenty pixels long in the larger picture). It is not taken with that row. One change of the edit at that place would let the plate in. One more region of the edit took that row away, and since 13 December 2026 the plate is in the pack ("The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", below)

### The plates that were cut on 12 December 2026: cards 465, 612 and 708

Three more birds that had no plate have one whose picture was cut on 12 December 2026: two from files of Wikimedia Commons that the search by the bird's name had found ("How they were found", above), and one from a leaf of a book at the Internet Archive ("A plate from a book at the Internet Archive", above). Each went through the three steps of "The edit", above, before it came in.

**The files of Wikimedia Commons.** Their file pages are in `fetched.tsv` as they were fetched on 11 December 2026, each once: it is that day's page a record quotes, and the licence boxes and the categories, the artist, the date, the file history and the table of the file's embedded data were read on it, so that a file that had gone or changed since it was found would have been left out. None had: each file has one version, the upload its page lists; the table of the Blue-Grey Tanager's file has the row "Copyright holder" with "Public Domain" and the row "Copyright status" with "Copyright status not set", which name no holder and set no terms; its record holds them under `pageSays.embedded`, as the records of cards 116 and 384 hold the same two rows; the table of the other has no row on a copyright or on terms of use. Their scans are in `fetched.tsv` as the Blue-Grey Tanager's was fetched on 9 December 2026 and the Nicobar Pigeon's was fetched on 10 December 2026. Each is the rendition 960 pixels wide. Each record quotes under `read.name` the words of its page that give the card's scientific name: a field of the page, a sentence of its description, or the category the page files the print under. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The pictures the records pin were cut by `cut-plate.py` with the cutter's own numbers (the plain cut that a record pins beside its edit is of 11 December 2026 for the Blue-Grey Tanager's); where a plate was edited after the cut, its picture was made by `plate_style.py` on 12 December 2026.

**The leaf of a book at the Internet Archive.** The leaf's picture is in `fetched.tsv` as it was fetched on 12 December 2026, once, from the file server the book's record names; the record of the book and the text of its scan are rows the table had already (*Avium species novae*). The record quotes under `read.name` what the plate prints, as it was read on the leaf's picture twice, and the words of a text of the fetch table that carry that name to the card's: each plate's row below says which, and its line under `species` in `decisions.json` tells the steps. The picture the record pins was cut by `cut-plate.py` on 12 December 2026; where a plate was edited after the cut, its picture was made by `plate_style.py` on 12 December 2026.

| plate | what the source gives and the print is lettered with | what became of the cut |
|---|---|---|
| Blue-Grey Tanager (612) | The page: category "Thraupis episcopus"; the credit is William Swainson · A Selection of the Birds of Brazil and Mexico · 1841. The print: under the picture "Blue-shoulder'd Tanager." and under it "T. cana. Sw."; at the leaf's lower left "37."; along the lower end of the stalk the bird sits on, a signature drawn with the picture, of which only the two figures at its end, "34", are settled. | edited after the cut: the cutter's window lay so close round the picture that it ended through the tip of the tail, and the cut kept letters of a signature that is written along the lower end of the stalk the bird sits on: the plate is cut again with the whole scan as the page, which gives the tail whole, and in one region at the stalk's lower end the stalk runs out softly before the signature begins; no painted background was there to take away, and everywhere else the picture is the cutter's own cut |
| Nicobar Pigeon (465) | The page: New Latin name "Caloenas nicobarica"; category "Caloenas nicobarica (illustrations)"; the credit is François-Nicolas Martinet · Iconographia Zoologica · before 1804. The print: above the frame's upper left corner the number "491."; under the frame the title "Pigeon de Nincombar" and a point; a small name inside the frame's lower border, under the colour, is not settled letter for letter. By hand on the print: a short pencil line above the number, not settled, and at the upper right a line in ink that names Buffon with a volume and a page, whose last figure is not settled. By hand on the mount: two lines in ink, the first a genus name with an author's initial that is not settled, the second beginning "Columba nicobarica L." with a region after it; and a pencil number that is not settled. | edited after the cut: the plain cut kept the print's ruled yellow frame with pieces of the lettering round it, and it lost the white of the tail and the pale cere at the bill's base with the paper, so that the tail showed as loose grey strokes and an empty notch parted the upper mandible from the forehead: a box just inside the frame leaves the frame and the lettering out, the white tail and the base of the bill with its cere stand by the bird's own mask, two specks and a pale patch of the page that the cut kept beside the upper foot are taken out with the paper round them, and the branch, which the frame cut straight, fades out at the bottom; no painted background was there to take away |
| Yellow-Headed Caracara (708) | The leaf: [n130](https://archive.org/details/AviumspeciesnovISpix/page/n130/mode/1up); the credit is M. Schmid · Avium species novae · 1838. The print: under the picture three lines: "MILVAGO Ochrocephalus.", "Milan à tête et ventre ocracés" with a point set a little apart, and "Tab. V."; a small cross by hand stands before the first line. The leaf names no draughtsman, engraver or printer. | edited after the cut: the plain cut took the pale cheek under the eye, the pale upper mandible and pale streaks of the thigh feathers for paper, so that the face showed a ragged hole: the plate is cut again from a box round the bird alone, above the printed caption, and with a lower threshold of the cutter, which keeps those parts as the scan has them; no painted background was there to take away, and the bird sits on the one short branch the plate gives it |

**What was not taken.** Twelve more plates were looked at with these and were not taken then (four of them, the Ash-Throated Flycatcher's, the Rifleman's, the Screaming Piha's and the Verdin's, came into the pack later, the Ash-Throated Flycatcher's and the Verdin's each from another source and the Rifleman's with its picture made again, as their lines say); none of them got a record or a picture with these:

- the Ash-Throated Flycatcher (card 16), [the plate](https://commons.wikimedia.org/wiki/File:Bird_lore_(1909)_(14775470403).jpg): the one file that was found, a plate of the magazine *Bird-Lore* of 1909 (a file of Wikimedia Commons), has under "Licensing" only the notice that no known copyright restrictions exist: no public-domain mark and no licence, which the import does not take as a statement of the public domain. The sheet also shows four figures of four species by the page's categories, and the branch of the card's bird runs behind the next figure, so the bird does not stand apart. No scan was cut. Since then the same sheet was taken as a leaf of the volume's scan at the Internet Archive, whose record states no rights, and it was answered, on 12 December 2026, that its plate is shown as it is, with what its row of the table of edited plates names; since 13 December 2026 that leaf is in the pack ("The plates whose source states no rights that came in on 13 December 2026: cards 16 and 700", below), and this file is not
- the Mountain Bluebird (card 170), [the plate](https://commons.wikimedia.org/wiki/File:393_I._Townsend's_Warbler_-_2._Arctic_Blue-bird_-_3._Western_Blue-bird.jpg): the print (plate 393 of Audubon's *The Birds of America*, a file of Wikimedia Commons) is the plate of the pack's line under `drop` for this card, "Shared plate: three species (Townsend's Warbler, Mountain and Western Bluebird).": the sheet shows five birds of those three species on one shrub, and a line about the plate holds for every scan of it. The bird's other file that was found, [a plate of the Pacific railroad reports of 1859](https://commons.wikimedia.org/wiki/File:Sialia_arctica.jpg), has two versions in its file history, the later of 23 March 2006, in another size and by another user: the file was changed after the first upload, and when the plate was looked at the pack held back such a file; since it was answered on 11 December 2026 such a file may be shown where its record quotes what its page says was changed ("Four answers of 11 December 2026", above). No scan was cut
- the Spotted Towhee (card 228), [the plate](https://commons.wikimedia.org/wiki/File:Illustrations_of_ornithology_(1826)_(14748870221).jpg): the file's page lists two versions in its file history: the first upload of 25 September 2015 and the current one of 19 April 2020, entered with the word "Uncrop". That is no bot's quarter turn, and when the plate was looked at the pack held back a file that was changed after its first upload (its line under `drop` for card 233 keeps a file out for an entry with the same word); since it was answered on 11 December 2026 such a file may be shown where its record quotes what its page says was changed ("Four answers of 11 December 2026", above). The bird's other file that was found, [a plate of the magazine *Bird-Lore* of 1912](https://commons.wikimedia.org/wiki/File:Bird_lore_(1912)_(14564141680).jpg), has under "Licensing" only the notice that no known copyright restrictions exist: no public-domain mark and no licence, which the import does not take as a statement of the public domain. No scan was cut
- the Australasian Pipit (card 264), [the plate](https://commons.wikimedia.org/wiki/File:The_birds_of_Australia_(16783340757).jpg): the file's page lists two versions in its file history, the later entered with the words "Replacing image by its original image from Flickr". That is no bot's quarter turn, and when the plate was looked at the pack held back a file that was changed after its first upload; since it was answered on 11 December 2026 such a file may be shown where its record quotes what its page says was changed ("Four answers of 11 December 2026", above). The sheet also shows the card's bird in one painted scene with two birds of another genus, and a toe of one of them runs into its tail. The bird's other file that was found, [a plate lettered for the fern-bird and the pipit](https://commons.wikimedia.org/wiki/File:Bul01BirdP007.jpg), is another scan of the plate of the pack's line under `drop` for this card (the plate "is shared with a fernbird"), and its page gives one licence, the Creative Commons Attribution-Share Alike 3.0 New Zealand, a port that the import's list of licences does not hold. No scan was cut
- the Verditer Flycatcher (card 439), [the plate](https://archive.org/details/centurybirdsfro00Goul/page/n39/mode/1up): the leaf is the plate (two birds on a pale branch on plain paper), and the name printed under them holds neither name of the card: its species word is not the card's. No text in print that could be read gives that printed name as a name of the card's bird: the book's own text is not a row of the fetch table, and neither the four volumes of the British Museum's *Catalogue of the Birds* that were rows of it when the plate was looked at nor any other book text the table then had holds the name for this bird. A name that only Wikispecies ties to the card's, with no step in print, is not taken. The leaf was not cut
- the North Island Kōkako (card 534), [the plate](https://commons.wikimedia.org/wiki/File:History_of_the_birds_of_NZ_1st_ed_p152-2.jpg): the untouched page that the pack's line under `drop` for this card names (that line is about a retouched copy) shows two birds in one painted scene, which the plate letters with two names: by the page's description the card's bird and the South Island bird, another species today. The two stand on one log and touch, the card's bird in front with a foot over the other, so the card's bird does not stand apart. The bird's other file that was found, [a plate of the same two birds](https://commons.wikimedia.org/wiki/File:Bul01BirdP001.jpg), where one lies across the other, gives one licence, the Creative Commons Attribution-Share Alike 3.0 New Zealand, a port that the import's list of licences does not hold. No scan was cut
- the Rifleman (card 537), [the plate](https://commons.wikimedia.org/wiki/File:Xenicus_longipes_%26_Acanthisitta_chloris_Hullmandel.jpg): the page of the print that was found (a file of Wikimedia Commons: a sheet with two birds on one branch) names its figure of the card's bird as "female" and the second bird as another species, the Bushwren: the cock of this bird differs from the hen, and a plate that shows the hen alone, beside another species on a shared branch, is not taken. The bird's other file that was found, [a plate of three wren species](https://commons.wikimedia.org/wiki/File:Bul01BirdP012.jpg), is another scan of the plate of the pack's line under `drop` for this card, "Shared plate: three wren species on blotched paper.", and its page gives one licence, the Creative Commons Attribution-Share Alike 3.0 New Zealand, a port that the import's list of licences does not hold. No scan was cut then. The plate is in the pack since 15 December 2026: it was answered on 12 December 2026 that a bird whose dropped file was never the card's record can have a record of another file of Wikimedia Commons, the picture was made again so that the sheet's other figure is outside it, and the credit says that the plate shows the female and names the sheet's second species ("Three plates for birds whose first file was dropped, in the pack since 15 December 2026: cards 301, 307 and 537", below)
- the Tomtit (card 543), [the plate](https://commons.wikimedia.org/wiki/File:Petroica_macrocephala_%26_Petroica_australis_Hullmandel.jpg): the print that was found, a file of Wikimedia Commons, is a sheet of two species by its page's description (the card's bird and the New Zealand Robin): the robin is the larger figure and covers the limb the card's bird perches on, and the scan shows no printed word that names a figure, so the card's bird neither stands apart nor is named by the sheet. The bird's other file that was found, [a plate of the tomtits and the robins](https://commons.wikimedia.org/wiki/File:Bul01BirdP005.jpg), is another scan of the plate of the pack's line under `drop` for this card, "Shared plate, and the same file is used for the robin (341), which leads." (its caption names the tomtits and the robins), and its page gives one licence, the Creative Commons Attribution-Share Alike 3.0 New Zealand, a port that the import's list of licences does not hold. No scan was cut
- the Rufous-Naped Wren (card 672), [the plate](https://archive.org/details/Iconographieorn00DesMA/page/n438/mode/1up): the leaf is a plate (one bird hanging under a leafy branch on plain paper), and the name it prints holds neither name of the card. The book's own account of the plate lists a second name beside it, with the card's species word, and says that the two are one species; the page of Wikispecies for the card's species, as it was fetched on 12 December 2026, gives that second name as the species' first name. But the page of Wikispecies for the name the plate prints, fetched on the same day, keeps it as a species of its own today, the Rufous-backed Wren, *Campylorhynchus capistratus*, with the type locality "Realejo, Nicaragua", and the book says that the bird it figures is the one from Realejo: by today's names the plate shows another species than the card's scientific name, *Campylorhynchus rufinucha*, whose own page gives the type locality "Veracruz, Mexico" and no race. The pack's `scripts/species/overrides.json` says of this card that it "names the pre-split species; nothing on it picks one": whether a figure of the southern bird may stand for the card is not decided. The leaf was not cut
- the Screaming Piha (card 676), [the plate](https://commons.wikimedia.org/wiki/File:Lipangus_cineraceus_-_1838_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ16600111.tif): no word of the file's page gives the card's scientific name, *Lipaugus vociferans*: its fields name the print by two other Latin names, its categories file it under another bird's name, and the print's own title is an English name that the card's entry in the pack's list of names does not hold. A file found by the bird's name has to quote its own page for the card's scientific name, or tie an older printed name to it, and neither can be done here. No scan was cut. Since it was answered on 14 December 2026 that a name may be tied through one other page, with every step quoted, the plate is in the pack: a name written by hand on its mount is set equal to the card's scientific name by the page of another file of Wikimedia Commons, which the credit says ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007", below)
- the Verdin (card 700), [the plate](https://commons.wikimedia.org/wiki/File:Annals_of_the_Lyceum_of_Natural_History_of_New-York_(1852)_(18409441692).jpg): the one file that was found, a plate of the *Annals of the Lyceum of Natural History of New-York* of 1852 (a file of Wikimedia Commons), has under "Licensing" only the notice that no known copyright restrictions exist: no public-domain mark and no licence, which the import does not take as a statement of the public domain. The sheet also shows two species by the page's categories, as two numbered figures on one forking tree, and the scan has no caption that names the card's figure. No scan was cut. The bird's plate came into the pack on 13 December 2026 from another source, a leaf of a book at the Internet Archive ("The plates whose source states no rights that came in on 13 December 2026: cards 16 and 700", below); this file is not in the pack
- the Yellow Warbler (card 707), [the plate](https://commons.wikimedia.org/wiki/File:95_Yellow-poll_Warbler.jpg): no word of the file's page gives the card's scientific name, *Setophaga petechia*: the page files the plate under the category "Setophaga aestiva (illustrations)", a name that Wikimedia Commons keeps as a species of its own, and the page of Wikispecies for the card's species, as it was fetched on 5 December 2026, lists that name neither among its races nor among its synonyms. The same holds for the bird's two other files that were found, [a second](https://commons.wikimedia.org/wiki/File:35_Children's_Warbler.jpg) and [a third plate](https://commons.wikimedia.org/wiki/File:65_Rathbone_Warbler.jpg) of Audubon's *The Birds of America*, whose pages give the same category alone. A file found by the bird's name has to quote its own page for the card's scientific name, or tie an older printed name to it, and neither can be done here. The pack's `scripts/species/overrides.json` says of this card "so Northern Yellow Warbler (Setophaga aestiva)", the name the three pages file the plates under: whether a plate under that name may stand for the card, whose scientific name is *Setophaga petechia*, is not decided. No scan was cut

### The leaf of a book that was cut on 12 December 2026: card 385

One bird that had no plate has one whose picture was cut on 12 December 2026: it is from a leaf of a book at the Internet Archive ("A plate from a book at the Internet Archive", above). It went through the three steps of "The edit", above, before it came in.

**The leaf of a book at the Internet Archive.** The leaf's picture is in `fetched.tsv` as it was fetched on 11 December 2026, once, from the file server the book's record names; the record quotes, besides, two texts of scans that came into the table with this plate. The record quotes under `read.name` what the plate prints, as it was read on the leaf's picture, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The plate prints neither name of its card: the record quotes the words of a text of the fetch table that carry the printed name to the card's, the plate's row below says which, and its line under `species` in `decisions.json` tells the steps. The bird had a line under `drop` in `decisions.json` for another plate, which stays; a line under `again` says which other plate this one is. The picture the record pins was cut by `cut-plate.py` on 12 December 2026; it was edited after the cut, and its picture was made by `plate_style.py` on 12 December 2026.

| plate | what the source gives and the print is lettered with | what became of the cut |
|---|---|---|
| Eurasian Marsh-Harrier (385) | The leaf: [n153](https://archive.org/details/birdsEuropeIGoul/page/n153/mode/1up); the credit is Edward Lear · The Birds of Europe · 1837. The print: under the picture "MARSH HARRIER." and under it "Circus rufus;" with "(Briſs:)", the bracket with a long s; at the foot of the sheet, left, a line that reads "Lear del et lith" after an initial and, right, "Printed by C." before "Hullmandel."; in the picture, on the ground at the lower left, a signature drawn on the stone that begins "E. Lear"; in a corner a number by hand, 32 as far as its second figure can be told. The print's "Circus rufus;" is not the card's name: two other books carry it to the card's Circus aeruginosus, and the plate's line under species quotes them. | edited after the cut: the plain cut kept a painted bank behind the two birds, stubs of grass stems with a wedge of the scan's paper between two of them and strokes of the artist's signature at the rim of the painted ground: both birds are kept by their own outline, with a soft patch of the painted ground under the feet, and the bank, the stems and the signature are taken away, the bank between the standing bird's wing tip and the dark feathers over its tail in a region of its own, but for a speck of the bank at the point where the two meet and a hair of it along the upper edge of that bird's wing, and the outline stops at the inner side of the dark rim at the base of its tail, and the very end of the point of the left foot's lowest claw fades out with the ground |

### The plate that was edited on 12 December 2026: card 321

One more bird that had no plate got one on 11 December and 12 December 2026, the Peaceful Dove (card 321): from a file of Wikimedia Commons that the search by the bird's name had found ("How they were found", above). It went through the three steps of "The edit", above, before it came in, and was edited after the cut.

**The file of Wikimedia Commons.** Its rendition is in `fetched.tsv` as it was fetched on 11 December 2026, once. It is 1920 pixels wide, the widest the pack pins, because the bird is a small figure on a mounted sheet. Its file page is in `fetched.tsv` as it was fetched on 11 December 2026, once: it is that day's page the record quotes, and the licence boxes, the table of the file's embedded data, the categories, the artist, the date and the file history were read on it. The file has one version, the upload its page lists. The record quotes under `read.name` the words of its page that give the card's scientific name: the collection's "New Latin name" and the category the page files the print under. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The picture the record pins was cut on 11 December 2026 by `cut-plate.py` with the settings the record names under `cut`; the plate was edited after the cut, and its picture was made by `plate_style.py` on 12 December 2026.

The table of the file's embedded data on the file's page was read too: it has no row on a copyright or on terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Peaceful Dove (321) | The page: New Latin name "Geopelia placida tranquilla"; category "Geopelia placida (illustrations)"; Old Latin name "Geopelia tranquilla"; the credit is artist not named · Iconographia Zoologica · 1820–1860. The print: a small clipping with two birds on a twig inside a ruled line, pasted on a mount; over the line the Roman number "CLXVIII", in the picture under the birds the figure numbers "1476_77."; on the mount, by hand, "Geopelia tranquilla Gld." with a place, and "9287." in pencil; no signature was found by either reading | edited after the cut: the cut ended in a flat line through the crown of the bird behind, kept the end of the printed figure numbers where it touches the barred tail, and had taken the white throats of both birds, the pale breast of the bird behind and the white belly of the bird in front for paper: the print is cut again with its top set higher, and the two birds' own masks and the perch's stand in the cut's place, so that the pale parts are whole and the paper between the two tails, where the numbers stood, is clear. It has no larger picture: the bird's part of the scan is too small for one by the pack's rule |

**What was not taken.** Twelve more plates were looked at with these and were not taken then (eight of them, the Kelp Gull's, the White-Throated Magpie-Jay's, the Plumbeous Redstart's, the Horned Guan's, the Bee Hummingbird's, the White-Bellied Woodstar's, the Keel-Billed Toucan's and the Forster's Tern's, came into the pack later, the Plumbeous Redstart's as its line says, the Forster's Tern's by another print of the bird, as its line says,
and the Kelp Gull's, by another print of the bird, as "The plates that were cut on 12 December 2026
and came in after the answers: cards 290, 294, 299 and 523", below, tells); none of them got a
record or a picture with these:

- the White-Throated Magpie-Jay (card 705), [the plate](https://commons.wikimedia.org/wiki/File:Calocitta_formosa_formosa_1838.jpg): the file's own page names the bird only "Calocitta formosa formosa", and the card's scientific name is Cyanocorax formosus; the test for a plate that was found by the bird's name wants words of the page that hold the card's scientific name, or another genus with the card's own species word, and "formosa" is not "formosus"; the print itself letters no name, only a number. Since it was answered on 14 December 2026 that a name may be tied through one other page, with every step quoted, the plate is in the pack: two pages of categories of Wikimedia Commons tie the name its page gives to the card's scientific name, and the credit says that only they do ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007", below)
- the Plumbeous Redstart (card 414), [the plate](https://commons.wikimedia.org/wiki/File:Lahore_to_Y%C4%81rkand_(17821130292).jpg): the leaf is lettered "RUTICILLA FULIGINOSA.", another name than the card's Phoenicurus fuliginosus, and the file's own page only repeats that name and files the leaf under the card's species without a word that the one name is the other; four more pages were read for it (Wikispecies for the species and for the genus, the species' entry at Wikidata, the category at Wikimedia Commons), and none of them has "Ruticilla": a filing alone does not tie a lettered name to the card; another plate of the bird, a painted leaf of 1828 with two birds of two kinds (https://commons.wikimedia.org/wiki/File:Shore-birds-paintings_folioQL674S56_v3_0118.jpg), was read as well: its page describes it as "White capped and plumbeous redstart" and files it under both kinds, the leaf carries handwriting only, and no word says which of the two birds is which. Since 12 December 2026 a category of the file's own page ties a lettered name where no other field of the page gives the card's scientific name, and the credit prints the lettered name ("How a name is tied", above); the plate is in the pack so ("The plates that came in after the answers of 12 December 2026: cards 403, 407, 414 and 427", below)
- the Cocoi Heron (card 620), [the plate](https://commons.wikimedia.org/wiki/File:Avium_Species_Novae_(8423953152).jpg): the leaf is lettered "ARDEA Maguari .", another name than the card's Ardea cocoi, and the file's own page explains that name nowhere: its description is the book's title, it files the leaf under the card's species, and its structured data gives "Ardea maguari" to the Maguari Stork; the page of Wikispecies for Ardea cocoi lists no synonym; beside that the page states CC BY 2.0 alone, names nobody who drew the plate and gives its year only as the span "1824-1825", so that no ground of the plate's own could be read
- the Horned Guan (card 637), [the plate](https://commons.wikimedia.org/wiki/File:Oreophasis_derbianus_-_1700-1880_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ16900065.tif): the print is lettered "De Berg-Schakoe. Penelope Derbyana.", another name than the card's Oreophasis derbianus, and no page that was read explains it: the file's own page gives only "Oreophasis derbianus", and the page of Wikispecies for the species lists no synonym; the mount's handwritten "Oreophasis Gr." and the leaf's own printed paragraph are words of the sheet, not of a page. The bird came into the pack later all the same, with a plate cut from another print, a plate of *The Genera of Birds* ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007", below)
- the Turquoise-Browed Motmot (card 696), [the plate](https://commons.wikimedia.org/wiki/File:Momotus_superciliaris_-_1872_-_Print_-_Iconographia_Zoologica_-_Special_Collections_University_of_Amsterdam_-_UBA01_IZ16700317.tif): on this sheet the print was cut and pasted on its mount in pieces, and about a fifth of the tail, between the printed tail and its two printed shafts, is drawn on an inserted piece in pencil by a later hand; kept, that pencil would show as the bird, and taken out, the tail's rackets would lie apart from the bird
- the Variable Seedeater (card 699), [the plate](https://commons.wikimedia.org/wiki/File:SpermophilaKeulemans.jpg): the leaf holds three birds on one branch, and the file's own page gives two names for them, one of another species (Sporophila bouvronides), without a word on which bird is which; the only figure that can be read on the scan is the "2" beside the lower right bird, which does not stand apart, for painted leaf and no paper lies between it and the bird behind it; the bird that does stand apart, at the top, has no figure by it
- the Forster's Tern (card 126), [the plate](https://commons.wikimedia.org/wiki/File:409_I._Havell%27s_Tern_-_2._Trudeau%27s_Tern.jpg): the print shows two terns of two kinds in one painted scene, titled "Havell's Tern" and "Trudeau's Tern", and which bird is the bird of which title is told only by small figures that cannot be read at the size of the scan; the card's name is lettered nowhere, and neither the file's own page nor the page of Wikispecies for the species says that Havell's Tern is Forster's Tern (a printed list of names that does is quoted in the repository's own record of the species: Coues, Key to North American Birds, 1903, p. 1009). The bird came into the pack later all the same, with a plate cut from another print, a leaf of the octavo *The Birds of America* at the Internet Archive that shows the one tern alone ("The plate whose name the page of another file ties, in the pack since 14 December 2026: card 126", below)
- the Brown Falcon (card 278), [the plate](https://commons.wikimedia.org/wiki/File:A_synopsis_of_the_birds_of_Australia,_and_the_adjacent_Islands_BHL45925279.jpg): the leaf shows no whole bird: a coloured falcon's head in profile and, under it, one leg and foot, lettered "Ieracidea Berigora."; a head and a foot are not cut for a card
- the Kelp Gull (card 299), [the plate](https://commons.wikimedia.org/wiki/File:History_of_the_birds_of_NZ_1st_ed_p276-2.jpg): the scan is a photograph of the opened book taken in dull light, and its whites are grey: the leaf's paper measures about 165, 164, 162 of 255 and the gull's white head about 151, 153, 152, so that the white-headed bird would stand grey on a card; no colour is changed by an edit, and the cutter takes the gulls' pale parts with the leaf's grey; beside that a smaller gull of another species stands half behind the bird, its tail at the bird's breast
- the Bee Hummingbird (card 2001), [the plate](https://commons.wikimedia.org/wiki/File:Calypte_helenae_ampliado.jpg): the file was changed four times after its first version, and none of the changes is a bot's quarter turn: its history reads "Higher res from Biodiversity Heritage Library", "crop excess white", "Commons uses largest size available" and, for the current version, "crop of File:MonographTrochi3Goul 0088.jpg"; when the plate was looked at, a file with more than one version was taken only where every later one is such a turn; since it was answered on 11 December 2026 such a file may be shown where its record quotes what its page says was changed ("Four answers of 11 December 2026", above). The bird came into the pack later all the same, with a plate cut from another file, a plate of *Histoire naturelle des oiseaux-mouches* ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007", below)
- the White-Bellied Woodstar (card 2007), [the plate](https://commons.wikimedia.org/wiki/File:MonographTrochi3Goul_0124.jpg): the plate draws three birds at two hanging flowers, and neither of the two with the red throat patch is drawn whole without a flower: one has its bill inside a flower's lobe, the other a wing tip and the base of its tail behind a flower; the one bird that is whole is the one without the patch, and a picture of that bird alone would show only the hen. The bird came into the pack later all the same, with a plate cut from another book's plate, of *Histoire naturelle des oiseaux-mouches* ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007", below)
- the Keel-Billed Toucan (card 640), [the plate](https://commons.wikimedia.org/wiki/File:Cuvier-54-Ara%C3%A7ari_d%27Azara_et_Toucan_%C3%A0_car%C3%A8ne.jpg): the plate is lettered "(Ramphastos carinatus . Wagl.)" under its lower bird, another name than the card's Ramphastos sulfuratus, and no page that was read explains it: the file's own page names the lower bird "Toucan à carène (Ramphastos sulfuratus)" in its own words without the lettered name, and the page of Wikispecies for the species lists no synonym. The plate came into the pack later ("The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007", below)

### The plates from books that were cut on 12 December 2026 (cards 124, 177, 191, 304, 609 and 660)

Six more birds that had no plate have one whose picture was cut on 12 December 2026: each comes from a leaf of a book at the Internet Archive, of a volume that the pack had plates from already ("A plate from a book at the Internet Archive", above). Each was examined, and looked at beside its scan by a verifier who had not made its masks, as "The edit", above, says, before it came in.

**The leaves.** The picture of each leaf is in `fetched.tsv` as it was fetched on 5 or 11 December 2026, once, when the leaf was found; they are 1,037 to 1,872 pixels wide. The record of each of the four volumes is the `book` row that the fetch table had already (fetched on 4 or 5 December 2026). It was read at the Archive again on 11 December 2026, and it had then one field that speaks of rights, the one the plate's record quotes: `description`, "Copyright 1855 by John Cassin" (*Illustrations of the Birds of California, Texas, Oregon, British and Russian America*); `possible-copyright-status`, "NOT_IN_COPYRIGHT" (*The Birds of America*, v 5 and *The Birds of America*, v 7); `possible-copyright-status`, "Public domain. The BHL considers that this work is no longer under copyright protection." (*The Birds of Australia*, v.7 (1848)). One more `book` row comes with these plates: the text of the scan of the British Museum's *Catalogue of the Birds*, vol. 22 (1893), fetched on 5 December 2026, which the Plain Chachalaca's record quotes.

| plate | the book and the leaf | what the print is lettered with, and what ties it to the card | what became of the cut |
|---|---|---|---|
| Ferruginous Hawk (124) | *Illustrations of the Birds of California, Texas, Oregon, British and Russian America*, whose record at the Archive names no volume; leaf n223 of the scan, from University of Pittsburgh Library System. The credit is William E. Hitchcock · Illustrations of the Birds of California, Texas, Oregon, British and Russian America · 1862 | The print: above the picture "Cassin's Illustrations" at the left and "Plate 26" at the right; under it, in a flowing hand, "The Ferruginous Buzzard." and, under that, "Archibuteo ferrugineus" with "(Lichtenstein)" after it; in the left corner the line of the one who put it on stone, which ends "E. Hitchcock"; in the right corner the printer's line. The tie: The plate prints The Ferruginous Buzzard, Archibuteo ferrugineus (Lichtenstein): another species word than the card's. The book's own list of names under that name holds Archibuteo regalis, Gray (both quoted under read.name): the species word of the card's name, Buteo regalis, under another genus. | edited after the cut: the cut took the pale throats, breasts and bellies of both birds and the upper bird's pale tail for paper, kept tinted paper in the wedge between the two limbs of the branch and ended the right limb straight at the side of its box: the plate is cut again from a box that holds the limb's end and the branch's two left ends, and the masks of the two birds and of their branch stand in the cut's place, so that the pale parts are back in the scan's own cream and the wedge is clear. Its credit adds "recut, background removed". It has a larger picture for the card's page |
| Northern Gannet (177) | *The Birds of America*, the volume its record at the Archive calls "v 7"; leaf n60 of the scan, from Smithsonian Libraries. The credit is John James Audubon · The Birds of America · 1844 | The print: the picture lies on its side on the leaf, and its lines run down the leaf's side: "Common Gannet." in a large flowing hand and, under that, a line that numbers the two birds, "1, Adult male. 2, Young"; in the picture's left corner the line of the one who drew it, which begins "Drawn from Nature by J" and names "Audubon"; in its right corner the printer's line; above the picture "N^o 85." and "Pl. 425.". The tie: The plate prints Audubon's English name, Common Gannet. The account of the plate in the same volume is headed Sula bassana, Linn. (quoted under read.name): the species word of the card's name, Morus bassanus, under another genus. | edited after the cut: the cut kept the painted sea, sand and far rock and took the adult's white body and pale parts of its neck and bill for paper: the two birds' own mask stands in the cut's place with the rock the young bird lies on, the rest of the scene is taken away, a soft patch of the sand is left under the adult's feet, and the rock's lower end is softened. Its credit adds "background removed, edges softened". It has a larger picture for the card's page |
| Purple Gallinule (191) | *The Birds of America*, the volume its record at the Archive calls "v 5"; leaf n178 of the scan, from Smithsonian Libraries. The credit is John James Audubon · The Birds of America · 1842 | The print: the picture lies on its side on the leaf, and its lines run down the leaf's side: "Purple Gallinule" in a large flowing hand and, under that, "Adult Male. Spring Plumage"; in the picture's left corner the line of the one who drew it, which begins "Drawn from Nature by J" and names J. J. Audubon; in its right corner the printer's line; above the picture the number of the part and "Pl. 303.". The tie: the print's own words hold the card's English name. | edited after the cut: the cut kept the whole painted scene, the bank, the water, the far trees and the grass, with rests of the printed caption under it, and took the white feathers under the tail for paper: the bird's own mask stands in the cut's place, so that those feathers with their drawing are back, the scene and the rests of the caption are taken away, and a soft patch of the painted bank is left under the standing foot. Its credit adds "background removed, edges softened". It has a larger picture for the card's page |
| Lesser Frigatebird (304) | *The Birds of Australia*, the volume its record at the Archive calls "v.7 (1848)"; leaf n295 of the scan, from Smithsonian Libraries. The credit is artist not named · The Birds of Australia · 1848 | The print: the picture lies on its side on the leaf with its foot in the book's gutter, and its lettering runs up the leaf's edge there: of the title the scan shows "ARIEL" whole, the word before it and the name after it only in part; a line of small print further up the gutter cannot be read. No line that names who drew the plate can be read on the scan. The tie: The plate's title lies in the book's gutter, and of it the scan shows the word ARIEL whole; the plate's account in the same volume is headed Attagen ariel, Gould, Small Frigate Bird (both quoted under read.name): the species word of the card's name, Fregata ariel, under another genus. | edited after the cut: the cut ended at the edge the cutter found in the shadow of the gutter and so cut the tip of the front bird's longest tail feather off in a straight line, and it took the hinder bird's pale breast and collar for paper: the plate is cut again from a wider box that holds the whole tail, the gutter's paper beside the tip is taken away, and over the breast and collar the bird's own mask stands in the cut's place. Its credit adds "recut, background removed". It has a larger picture for the card's page |
| Black Rail (609) | *The Birds of America*, the volume its record at the Archive calls "v 5"; leaf n217 of the scan, from Smithsonian Libraries. The credit is John James Audubon · The Birds of America · 1842 | The print: the picture lies on its side on the leaf, and its lines run up the leaf's side: "Least Water - Rail." in a large flowing hand and, under that, "1. Adult Male. 2. Young."; in the picture's left corner the line of the one who drew it, which begins "Drawn from Nature by J" and names J. J. Audubon; in its right corner the printer's line; above the picture the number of the part and "Pl. 308.". The tie: The plate prints Audubon's English name, Least Water-Rail. The account of the plate in the same volume is headed Ortygometra jamaicensis, Briss. (quoted under read.name): the species word of the card's name, Laterallus jamaicensis, under another genus. | edited after the cut: the cut kept the whole painted scene behind the two birds, the water, the bank and the grass, with a stain of the page and a printed number above the grass: the two birds are kept with a soft patch of the bank under their feet, and the rest is taken away. Its credit adds "background removed, edges softened". It has a larger picture for the card's page |
| Plain Chachalaca (660) | *Illustrations of the Birds of California, Texas, Oregon, British and Russian America*, whose record at the Archive names no volume; leaf n367 of the scan, from University of Pittsburgh Library System. The credit is William E. Hitchcock · Illustrations of the Birds of California, Texas, Oregon, British and Russian America · 1862 | The print: the picture lies on its side on the leaf, and its lines run up the leaf's side: above the picture "Cassins Illustrations" and "Plate 44"; under it "The Texan Guan" in a large flowing hand and, under that, "Ortalida poliocephala" with an author's name in brackets; in the picture's left corner the line of the one who put it on stone, which begins "On Stone by W^m E" and ends "Hitchcock"; in its right corner the printer's line. The tie: The plate prints The Texan Guan and Ortalida poliocephala (Wagler), which is the name of another bird; the account of the plate in the same book is headed with that name. The British Museum's Catalogue of the Birds (vol. 22, 1893, p. 512) enters this very plate, 'Cassin, Illustr. p. 267, pl. 44 (1862)', under Ortalis vetula, the card's scientific name, in a line of its list of names that begins 'Ortalida poliocephala, Sclat. (nec Wagl.)': the name as others than Wagler used it (all quoted under read.name from the texts of the two scans, as a machine read them). The tie is through a second book. | edited after the cut: the cut kept the painted scene, a bank of grass with far hills and bushes, and a patch of the pale wash above the head: the bird's own mask stands in the cut's place, the scene and the wash are taken away, and a soft patch of the grass is left under the foot and the belly. Its credit adds "background removed, edges softened". It has a larger picture for the card's page |

**What was not taken.** Eight more leaves were looked at with these and were not taken then (two of them, the Ruddy Duck's and the Scarlet Ibis's, came into the pack later, as their lines say); none of them got a record or a picture with them:

- Franklin's Gull (card 127), [the leaf](https://archive.org/details/bookofbirdscommo00nati/page/n83/mode/1up): the plate was cut and edited (the painted grass and water taken away, and the bird's white neck, breast and belly, which the cut had taken for paper, brought back by the bird's own mask), and the edited picture was looked at closely and found sound; a later, closer look found three slits of one scan pixel in the outline of the bird's mask (beside the top of the left leg, at the nape and in the tail's upper edge), which are to be closed before the plate is ever taken. It was not brought in because its painter, Louis Agassiz Fuertes, died in 1927, less than 100 years ago (the title page: "250 PAINTINGS BY LOUIS AGASSIZ FUERTES"; the book's record at the Internet Archive: "Fuertes, Louis Agassiz, 1874-1927"). The plate is in the public domain because the book was published in the United States in 1918, but when the leaf was looked at the pack's notes said that no plate of the pack named such a painter ("the two records with such a painter are held back"), and with this plate in the pack test/plates.test.mjs failed on that sentence of the notes, which it counts. Two more plates of the same book stood out of the pack then, each with that painter: the Northern Bobwhite's (card 174), which was looked at and not taken ("The plates that came on 9 December 2026", above), and the California Scrub-Jay's (card 583), whose record was held back; bringing such a plate in is the site owner's to decide.
- the Greater Prairie-Chicken (card 139), [the leaf](https://archive.org/details/monographtetrao00elli/page/n89/mode/1up): the scan does not show the birds whole: the picture, a cock, a hen and six chicks in a painted scene, fills the leaf to its edges, and at one edge the scan cuts a part of one chick and ends within two or three pixels of the tip of the hen's raised tail. Nothing is drawn or filled in; another scan of the same plate that shows the leaf's margin there would bring it in.
- the Ruddy Duck (card 213), [the leaf](https://archive.org/details/birdsofamericafr06audu/page/n428/mode/1up): two of the print's four birds are drawn swimming: each body ends at the waterline of the painted water, and of their feet only the webs of one show through the water; the two others stand on mossy banks. A swimming bird is not taken out of its water, a strip of water kept under it would be a piece of scene with a cut edge, and no bird of a print is left out to bring the others in; so no picture was made. Another plate of the bird, with no bird on the water, would bring it in. Since 12 December 2026 this leaf is in the pack ("The plates that were cut on 12 December 2026 and mended on an answer of that day: cards 38, 154 and 213", below).
- the Little Grebe (card 407), [the leaf](https://archive.org/details/birdsEuropeVGoul/page/n197/mode/1up): the print is lettered with the card's English name, and both of its birds are drawn swimming: each body ends at the waterline of the painted water, and no foot is drawn. A swimming bird is not taken out of its water, and a strip of water kept under it would be a piece of scene with a cut edge, so no picture was made. Another plate of the bird that shows it standing would bring it in.
- the Smew (card 431), [the leaf](https://archive.org/details/birdsEuropeVGoul/page/n177/mode/1up): the print was cut and edited (the two birds taken out of their painted bank and water, a soft patch of the bank left under them), and the edited picture was looked at closely twice and found wanting twice: first the tip of a claw and a strip of the male's belly, which were then mended, and then the underside of the male's crest, which the picture cuts off in a level line where the print's strokes go on below it. A picture that is found wanting a second time is not taken. Both birds are otherwise whole and sound; the crest would need one more pass with the model that draws the mask.
- the White-Crested Laughingthrush (card 442), [the leaf](https://archive.org/details/centurybirdsfro00Goul/page/n87/mode/1up): the print was cut and edited (the bird's pale crest, throat and breast, which the cut had taken for paper, brought back by the bird's own mask), and the edited picture was looked at closely twice and found wanting twice: first for the paper of the page that stayed in the closed gaps between the toes, which a second cut then cleared but for a hairline, and then for that hairline between two toes of one foot, well under one pixel of a card across, and three smaller rests of the same kind. A picture that is found wanting a second time is not taken. The bird is otherwise whole and sound; the tool has no step that clears the rests, and a word that rests so small may stay would bring the plate in.
- the American Golden-Plover (card 602), [the leaf](https://archive.org/details/birdsofamericafr05audu/page/n279/mode/1up): the print was cut and edited (the two birds on the ground taken out of their painted shore, a soft patch of the sand left under their feet), and the edited picture was looked at closely twice and found wanting twice: first the far leg of the running bird, which showed as a thin, half see-through line and was then mended, and then a small wedge of the leaf's paper closed in between the flying bird's tail and its lower wing, and the painted water between the open mandibles of the right-hand bird. A picture that is found wanting a second time is not taken. All three birds are whole; the wedge and the bill would need one more pass with the model that draws the mask, and its outcome is not sure.
- the Scarlet Ibis (card 674), [the leaf](https://archive.org/details/birdsofamericafr06audu/page/n75/mode/1up): the scan does not show the adult bird whole: its bill runs off the leaf's edge, the scan ends it in a straight line, and the bill's tip is not on the scan; the young bird beside it is whole. Nothing is drawn or filled in; another scan of the same plate, from another copy of the book, that shows the bill whole would bring it in. The bird's plate came into the pack on 14 December 2026 from another source, a file of Wikimedia Commons ("The first plate that rests on a licence alone, in the pack since 14 December 2026: card 674", below); this leaf is not in the pack.

### The leaves of books that were cut on 12 December 2026: cards 395, 619 and 693

Three birds that had no plate have one whose picture was cut on 12 December 2026: each from a leaf of a book at the Internet Archive ("A plate from a book at the Internet Archive", above). Each went through the three steps of "The edit", above, before it came in.

**The leaves of books at the Internet Archive.** Each leaf's picture is in `fetched.tsv` as it was fetched on 11 December 2026 and 12 December 2026, once, from the file server the book's record names; the records quote, besides, two records of books, four texts of scans, one page of a person and one page of Wikispecies that came into the table with these plates. Each record quotes under `read.name` what the plate prints, as it was read on the leaf's picture, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. Two of these plates print neither name of their card: the record quotes the words of a text of the fetch table that carry the printed name to the card's, the plate's row below says which, and its line under `species` in `decisions.json` tells the steps. One of these birds had a line under `drop` in `decisions.json` for another plate, which stays; a line under `again` says which other plate this one is. The pictures the records pin were cut by `cut-plate.py` on 12 December 2026; two of them were edited after the cut, and their pictures were made by `plate_style.py` on 12 December 2026.

| plate | what the source gives and the print is lettered with | what became of the cut |
|---|---|---|
| Clay-Colored Thrush (619) | The leaf: [n472](https://archive.org/details/mobot31753003757629/page/n472/mode/1up); the credit is John Gerrard Keulemans · A Monograph of the Turdidae · 1898–1902. The print: at the top "SEEBOHM," and "THRUSHES," and the plate's number, "LX."; in the picture a printed 2 by the small bird and a printed 1 under the large one; under the picture, left, "J.G.Keulemans lith" and, right, "Hanhart imp"; the caption's first line has "Fig.", "1." and "TURDUS GRAYII." and its second "„ 2. „ CASIUS.". The print's "TURDUS GRAYII." for its first figure is the card's name, Turdus grayi, lettered with two i; the caption's second line names the other figure Turdus casius. The plate's account in the same volume, headed Turdus grayi, lists that name among the names of the same bird ("Turdus casius, Sclater, P. Z. S. 1859, p. 330") and says that the two figures were drawn from a specimen of each, the second "of so-called" T. casius from Panama, as a machine read the page: the sheet shows no second species, so the record names none under `also` and quotes the two passages under `read.name`. | edited after the cut: the plain cut kept the painted wash round both birds, the sheet's second figure with the branch it sits on, a rock, stems, loose leaves and the two printed figure numbers: the card's bird is kept by its own outline, with the branch under its feet, which holds a leaf that lies in its fork behind the left leg, and the two leaves that grow from that branch, each by its outline, and with the drawn lines where two of these parts touch; the wash and everything else are taken away, all but one grey patch of the wash that shows through the branch's fork right of the left leg (about 17 by 7 pixels of the card's picture): the branch's outline holds it, and an outline that lets it go also lets go drawing of the leaf, of the branch and at the feet, so it stays and reads as a pale part of the branch; where the left leg crosses the branch a few pixels are half see-through; and the branch runs out softly at the right, where it goes on behind the twining stems |
| Great Indian Bustard (395) | The leaf: [n130](https://archive.org/details/IllustrationsIn1Gray/page/n130/mode/1up); the credit is Benjamin Waterhouse Hawkins · Illustrations of Indian Zoology · 1830–1832. The print: under the picture, in one line, "EDWARDS'S BUSTARD. OTIS EDWARDSII."; above it at the left "Drawn & lith. by Waterhouse Hawkins." and at the right "Printed by Engelmann & Co."; at the very foot a line that gives the scale as half the natural length. The print's "EDWARDS'S BUSTARD. OTIS EDWARDSII." is not the card's name: a second book enters this plate with Otis nigriceps as another name of its bird, and the last step to the card's Ardeotis nigriceps rests on Wikispecies, as the plate's line under species says. | edited after the cut: the plain cut ended through the dark tip of the tail, kept the scan's paper between the two bands of the cast shadow and took the pale face, bill, neck, breast, belly and upper legs and the pale upper sides of the far foot's toes for paper: the plate is cut again from the whole scan, which gives the tail whole and opens the shadow's gap, and from the head down to just above the shadow, on the three toes of the far foot and on the front of the near foot's middle toe the bird stands by its own outline, which keeps the pale parts with their drawn lines; no painted background was there to take away, and the gap between the far foot's upper two toes, the tip of the gap between its middle and lower toes, the rest of the feet and the cast shadow are the cutter's own cut |
| Tropical Kingbird (693) | The leaf: [n138](https://archive.org/details/AviumspeciesnovIISpix/page/n138/mode/1up); the credit is M. Schmid · Avium species novae · 1825. The print: under the picture the name, "MUSCICAPA furcata .", and under it the plate's number in the work, "Tab. XIX ."; a small cross stands before the name. The print's "MUSCICAPA furcata ." is not the card's name today: the tie is through a second book. | in the pack as the cutter cut it: the three steps found nothing to do |

**What was not taken.** Three more plates were looked at with these and were not taken then (three of them, the House Finch's, the Scissor-Tailed Flycatcher's and the Great Grey Owl's, came into the pack later, as their lines say); none of them got a record or a picture with them:

- the Great Grey Owl (card 479), [the plate](https://archive.org/details/birdsEuropeIGoul/page/n193/mode/1up): the print was cut and edited (the owl's pale breast and the branch's pale top kept inside their own outlines; a patch and specks of the page's tone beside the head and letters of the artist's signature taken away; the scan's paper cleared from the larger gaps), and scan paper stays in the closed gaps between the needles of the two fir sprigs above and under the branch: in 24 gaps of forty scan pixels and more and in 83 smaller ones, about 83 square pixels on the card in all. The tool does not clear them without taking drawing: the cutter tells a closed gap from a pale place of the drawing by its size alone, with one number for the whole plate, and the owl, the branch and its stub have pale places of the same sizes; the needles have no outline of their own, so a rectangle over a gap either leaves the paper along both needles or cuts them. On a plate whose background is removed no rest of scan paper stays in a closed gap, at any size, so the plate is not taken. The owl is whole on the scan; a way to open gaps inside a rectangle alone would bring the plate in. Since it was answered on 12 December 2026 that a plate with a small fault of this kind is shown where the bird is whole and its row of the table of edited plates names what stays, the plate is in the pack as it was made, with the scan's paper in those smallest gaps between the needles ("The plates that came in after the answers of 12 December 2026: cards 431, 442, 455, 479 and 491", below)
- the House Finch (card 151), [the plate](https://archive.org/details/birdsofamericafr03audu/page/n295/mode/1up): the print was cut and edited (the picture cut below the upper cluster of leaves, so that the bird is large enough in it; the white belly brought back inside the bird's own outline; pieces of rootlets beside the stem and the paper inside a claw's loop taken away), and the edited picture was looked at closely twice and found wanting twice: first two pieces of rootlets that a rectangle's side had cut flat, which were then mended, and then the feather tuft of the left leg, which the bird's outline does not hold whole (a step of about four pixels in the larger picture), two small nicks in the right leg's tuft, a slot with square ends in a claw's loop and scan paper half clear in the narrow ends of three gaps. A picture that is found wanting a second time is not taken. The bird is whole on the scan; an outline that holds both tufts would bring the plate in. Since then it was answered, on 12 December 2026, that this plate is shown as it is, and it is in the pack as it was made, with the small faults at the legs that its row of the table of edited plates names ("The plates that came in on the answer of 12 December 2026: cards 60, 151, 187 and 220", below).
- the Scissor-Tailed Flycatcher (card 220), [the plate](https://archive.org/details/birdsofamericafr01audu/page/n307/mode/1up): the print was cut and edited (the white throat, breast and belly brought back with their drawn outline; the paper between the legs, a moth drawn under the bird and a speck of the printed initials taken away), and the edited picture is not sound at the left foot. First it had scan paper in two small closed gaps there, under the leg and inside the arch of the toe that lies along the branch (about eight by three and four by two pixels on the card); when the bird's outline was made again to clear them, the tip of that toe's claw went with the paper (about one pixel on the card), so that the bird is not whole. It is not taken with either fault: on a plate whose background is removed no rest of scan paper stays in a closed gap, and nothing of the bird is given up for it. The bird is whole on the scan; an outline that holds the claw to its tip and leaves the two gaps out would bring the plate in. Since then it was answered, on 12 December 2026, that this plate is shown as it is, and it is in the pack as it was made, with the claw's tip that its row of the table of edited plates names ("The plates that came in on the answer of 12 December 2026: cards 60, 151, 187 and 220", below).

### The plate that was cut on 12 December 2026: card 37

One more bird that had no plate got one on 12 December 2026: from a file of Wikimedia Commons whose plain cut could not enter the pack as it was, a file found by the bird's name in the way of "How they were found", above, on a later day. It went through the three steps of "The edit", above, before it came in. The plate was held back to be looked at again from that day, and the site showed nothing of it: on the edited picture the bird's mask ended short of the black outline of the bill, and the credit named all four people of the book where five other plates of that book in the pack name the first two "and others". It is in the pack since 13 December 2026, with both put right: its picture was made again, with the bill in the cutter's own cut, and was looked at again before it came in, and its credit is worded as the credits of those five plates are.

**The file of Wikimedia Commons.** Its file page and its rendition are in `fetched.tsv` as they were fetched on 12 December 2026, each once: it is that page the record quotes, and the licence box and the categories, the artist, the date and the file history were read on it. The file has one version, the upload its page lists. The record quotes under `read.name` the words of its page that give the card's scientific name. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The picture the record pins was cut by `cut-plate.py` on 12 December 2026 with the cutter's own numbers; it was edited after the cut, and its picture was made by `plate_style.py` on 12 December 2026.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Black-Crowned Night-Heron (37) | The page: Notes "Modern scientific name of bird depicted: Nycticorax nycticorax (Linnaeus, 1758)"; Notes "Latin name as mentioned in book: Ardea, Nycticorax"; the credit is Cornelius Nozeman, Christiaan Andreas Sepp and others · Nederlandsche Vogelen · 1770–1829. The print: above the picture, in one engraved line, "ARDEA, Nycticorax."; no maker's name, no number and nothing by hand stands on the leaf. | edited after the cut: the cut had kept a second study of the sheet, the egg with its shadow, beside the bird and a piece of the printed caption above its head, and had taken the pale throat, the front of the neck, parts of the pale legs and the three thin plumes of the nape for paper: the bird and its branch stand by their own masks everywhere but at the bill, so the egg and the caption are gone and the throat, the neck, the legs and the plumes show as the scan has them (the plumes as one band from the nape down to where their lines part); the bill keeps the cutter's own cut, which has its two black lines whole where the mask would have thinned them, and with it the pale fringe that this cut leaves beside those lines, which shows on a dark ground only; the flat underside of the branch's lichen-grown end fades; the thin stalk of the small leaf between the legs, which the cut had broken a little under its leaf, runs whole from the leaf to the branch |

**What was not taken.** Seven more plates were looked at with it and were not taken then (five of them, the Greater Prairie-Chicken's, the Giant Fish Owl's, the Scarlet Ibis's, the Verdin's and the Whooper Swan's, came into the pack later, as their lines say); none of them got a record or a picture with it:

- the Verdin (card 700), [the leaf](https://archive.org/details/reportonunitedst02unit/page/n814/mode/1up): a plate of three small birds, each on its own twig, from the *Report on the United States and Mexican Boundary Survey*, volume 2, a book at the Internet Archive; the middle figure is the card's bird, lettered "ÆGITHALUS FLAVICEPS". It is not taken for its ground: the book's record at the Internet Archive has no field that speaks of rights, and until 13 December 2026 the pack took a plate from such a source only where its ground rested on a year that was read on the plate itself (`test/plates.test.mjs` held each such plate to that). The record dates the volume 1857, and the plate prints no year. Since it was answered on 13 December 2026 that the year of such a plate may be quoted from the record of its own scanned volume, the leaf is in the pack, with a note in its record that says how its name is tied (`name-tie-list`; "The plates whose source states no rights that came in on 13 December 2026: cards 16 and 700", below).
- the Giant Fish Owl (card 457), [the plate](https://commons.wikimedia.org/wiki/File:BuboBlakistoniKeulemans.jpg): a lithograph by J. G. Keulemans from *The Ibis* of 1884, a file of Wikimedia Commons, with the owl in a vignette of rocks and grass. It is not taken for its name: the print is lettered "BUBO BLAKISTONI." and the file's page gives that name and no other, while the card's scientific name is Ketupa blakistoni. `test/plates.test.mjs` takes a file whose page gives only another name where a name lettered on the plate is a title of the species' entry in `scripts/species/wikidata.json`, and that entry has no title. The page that Wikispecies has for Ketupa blakistoni is headed "Bubo blakistoni Seebohm, 1884" and lists Ketupa blakistoni under its synonymy. The title "Bubo blakistoni" in that entry, or a rule of the test that takes the page of Wikispecies for such a tie, would let the plate in. Since 13 December 2026 the plate is in the pack, with a note in its record that says how its name is tied (`name-tie-list`; "The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", below).
- the Scarlet Ibis (card 674), [the plate](https://commons.wikimedia.org/wiki/File:Red_Curlew.jpg): an etching by Mark Catesby, published in London between 1731 and 1743, a file of Wikimedia Commons from the John Carter Brown Library, lettered "Numenius &c"; its page gives "Scientific name: Eudocimus ruber." It is not taken for its licence: the page offers the file under CC BY-SA 4.0 and states no public domain, so its record stands on the licence, and `test/plates.test.mjs` holds every plate of the pack whose credit names a licence to be one of the scans that the Biodiversity Heritage Library put on Flickr under CC BY 2.0. The import takes the record as it is and lists the file among the ShareAlike files. A rule of the pack that takes a ShareAlike file of Wikimedia Commons, with that line of the test and the sentences of this README on the licensed plates moved, would let the plate in. That line of the test counts the plates under a ShareAlike licence apart since 13 December 2026, and the plate was tried again on that day. It is still not taken: three specs of the site (`src/app/plates/plates.spec.ts`) held every plate of the pack to a ground of its own, with words for that ground in its credit and in its row of the list of credits, and every licensed row of that list to one link to a licence's text; this plate's record rests on its licence alone, and its row has two such links, to the licence of its source and to the licence its picture is offered under. The third of them counts a row's links by what the file of credits holds since 14 December 2026 ("A licence that asks for credit", above), so the row's two links refuse nothing any more. The two others stood as they were until they were written for a plate that has no ground: since 14 December 2026 they hold every plate to what it stands on, a ground or, where its record claims none, its licence ("A licence that asks for credit", above), and the plate is in the pack since that day ("The first plate that rests on a licence alone, in the pack since 14 December 2026: card 674", below).
- the Whooper Swan (card 571), [the plate](https://commons.wikimedia.org/wiki/File:GouldBirdsEuropeVWhistling_Swan.jpg): a lithograph by Edward Lear from John Gould's *The Birds of Europe*, volume 5, a file of Wikimedia Commons, lettered "WHISTLING SWAN." and "Cygnus ferus"; the swan stands on a bank before reeds and water. It is not taken for its name: the file's page gives the bird no scientific name, and the Latin name the print letters is not the card's, Cygnus cygnus. `test/plates.test.mjs` asks a plate that was found by the bird's name to quote words of its own file page that give the card's scientific name, and this page has none. The texts of Gould's two works at the Internet Archive, which `scripts/plates/fetched.tsv` lists, head the bird's account "Cygnus ferus", the later one with Linnaeus's Anas cygnus first among its names, and the page of Wikispecies for Cygnus cygnus gives Anas cygnus as the name the species was first described under. A rule of the test that takes such a tie through a book's text and the page of Wikispecies, or words on the file's page that give the name, would let the plate in. The bird's plate came into the pack on 13 December 2026 from another source, a plate of *Nederlandsche Vogelen* ("The plates that came in on 13 December 2026: cards 335, 457, 500 and 571", below); this print is not in the pack.
- the Greater Prairie-Chicken (card 139), [the leaf](https://archive.org/details/naturalhistoryc2cate/page/n309/mode/1up): the first plate of the Appendix of Mark Catesby's *The Natural History of Carolina, Florida, and the Bahama Islands*, in the edition of 1771, volume 2, a book at the Internet Archive: one grouse with two tufts of feathers at the neck, standing beside the plant Meadia. It is not taken for its name: the leaf bears no lettering (a small mark of two curves in the ground is all two readings found), and the import asks every leaf of a book to quote, under `read.name`, a name that its plate prints. What ties the plate to the card stands in the volume's text and not on the leaf: the facing page heads the bird's account "UROGALLUS minor fuscus, cervicè plumis Alas imitantibus donata", the volume's own catalogue of Linnaean names sets "Tetrao Cupido. L." beside that name, and the page of Wikispecies for Tympanuchus cupido gives Tetrao cupido as the name the species was first described under. A rule of the import that takes, for a leaf whose plate prints no name, the heading of the plate's account in the same volume would let the plate in. Since 12 December 2026 this leaf is in the pack, with a note in its record that says how its name is tied (`name-tie-unlettered`; "The plate that was cut on 12 December 2026 and mended on an answer of that day: card 139", below).
- the Brazilian Teal (card 617), [the plate](https://commons.wikimedia.org/wiki/File:Birds_of_La_Plata_(Plate)_(7789505110).jpg): a plate by Henrik Grönvold from W. H. Hudson's *Birds of La Plata*, volume 2 (1920), a file of Wikimedia Commons (`File:Birds of La Plata (Plate) (7789505110).jpg`, from the Biodiversity Heritage Library's pictures at Flickr), lettered "BRAZILIAN TEAL" and "Querquedula brazilienis (Gm.)"; the drake stands on a bank before painted water, and a second bird swims at the left. It is not taken for two things that `test/plates.test.mjs` asks of a plate found by the bird's name. The file has two versions, twenty minutes apart on 11 September 2015: the first upload, and the current one, which the Flickr review bot entered with the words "Replacing image by its original image from Flickr"; a file with a later version comes in where that version is a bot's quarter turn or where its record quotes what the entry of the current version says was changed ("Four answers of 11 December 2026", above), and this record does neither: by the entry's words the current file is the library's own picture, and nothing on the page speaks of a change to the scan. And the file's page gives the bird no name (its description is the file's name), while the Latin name the plate prints is an older one; the volume's list of illustrations, "BRAZILIAN TEAL, Querquedula brasiliensis, Gm.", and the page of Wikispecies for Amazonetta brasiliensis, which gives Brazilian Teal as the English name, tie the two. A record that quotes the review bot's entry as what the page says of the current version, and a rule that takes such a tie, would let the plate in.
- the Oilbird (card 655), [the plate](https://commons.wikimedia.org/wiki/File:Steatornis_caripensis_Pr%C3%AAtre.jpg): a lithograph of the Nouvelles annales du Muséum d'histoire naturelle after Jean Gabriel Prêtre, lettered "LE GUACHARO." and "Steatornis Caripensis", a file of Wikimedia Commons (`File:Steatornis caripensis Prêtre.jpg`). It is not taken, before any step of the edit, because the file is not the scan as it was made: the data embedded in the file, which its page shows, name an image editor as the software used ("Windows Photo Editor 10.0.10011.16384") and give a change of the file at 13:50 on 23 November 2022, two minutes after the picture's making at 13:48, and the file's one version was uploaded that day. So the file was made on the uploader's machine from a library's page and went through an editor before it was uploaded; the page says nowhere what the editor changed, and nothing read shows that it was a crop alone. A file that was changed after the scan was made may be shown where its record quotes what its page says was changed ("Four answers of 11 December 2026", above); this page says nothing of a change, in its file history or under "Other versions", so a record would have nothing to quote, and the plate was not begun. No other plate is held on the embedded data's software row alone: the Princess Stephanie's Astrapia's (card 326) has the word "lightened" in its file history beside it. The library's own scan of the leaf, brought to Wikimedia Commons as it was made, would be another file and could be read anew; the print also letters "Franke del." beside the name the page gives, which a record on the `artist` ground would have to account for.

### The plates that came in on the answer of 12 December 2026: cards 60, 151, 187 and 220

Four birds that had no plate have one that was made by 12 December 2026 and was not in the pack: two from leaves of books at the Internet Archive ("A plate from a book at the Internet Archive", above) and two from files of Wikimedia Commons that were found by the bird's name ("How they were found", above). Each came in as it was made, on what was answered on 12 December 2026 ("A plate that comes in so later goes the same way", above). Before it came in, its picture was made once more, on 12 December 2026, from its scan, its record and its masks, by `cut-plate.py` and `plate_style.py` as they are here, and came out byte for byte as it was. No mask and no operation was changed, no picture was mended, and none was passed by a new look.

**Two of the four were held back until 13 December 2026.** The Canada Goose's plate (card 60) and the Pied-Billed Grebe's (card 187) came with their records, their masks and their rows, and each was held back to be looked at again: something was not known of it that no kind of note said, so that its credit could not say it ("A credit says what is not known", above). Three kinds of note that were answered on 13 December 2026 say such things, and both plates are in the pack since that day; their pictures and larger pictures came then, each the file its record pins. The Canada Goose's record has two notes. `maker-line-unread` is for the two small lines at the print's foot, of which neither reading gives a letter: the credit names John James Audubon, whom the page's Author field gives, and says "The print's small lettering where a print names its maker could not be read, so the credit names the author its page gives." `sex-not-told` is for the male and the female that the sheet letters with a figure each, of which the picture shows one: the credit says "The sheet letters a male and a female, and nothing that was read says which of the two this picture shows." The Pied-Billed Grebe's record has the note `maker-line-unread` beside its note on the name, for the small engraved word in the frame under its picture: the credit names François-Nicolas Martinet, whom the page's Artist field gives, and says the same sentence with "the artist". Three more things are not known of the two plates, and no note is written for them. The Canada Goose's print also letters ANSER CANADENSIS, which is not the card's scientific name, and no page that was read says what that name is to *Branta canadensis*: the credit says nothing of it, and the record quotes the card's English name as the print letters it. The year of each plate lies inside what its credit gives: 1827–1838, the years in which the whole work came out by its page, for the Canada Goose's, and "before 1804", the year in which its artist died by its page, for the Pied-Billed Grebe's, whose page dates the print by its collection's bracket. And the data embedded in the Pied-Billed Grebe's file name a scanner, an image editor and a change of the file in 2010, seven years before the file came to Wikimedia Commons; the page says nothing more of it and lists one version of the file, and the credit says nothing of it.

**Four plates with a fault that stays.** Each went through the three steps of "The edit", above, and the last look at it named something that was not mended. It was answered on 12 December 2026 that these four are shown as they are. Each plate's row of the table of edited plates ("The edit", above) says what was done and names the fault:

- the Canada Goose (60): a small rest of a reed leaf stays at the throat, under the tip of the white cheek (about two pixels of the card, a pale green nub in the larger picture)
- the House Finch (151): the feather tuft of the left leg is not whole at its upper edge (a step of about four pixels in the larger picture), the right leg's tuft has two small nicks, and a claw's loop and the narrow ends of three gaps keep a rest of scan paper or a hard side
- the Pied-Billed Grebe (187): the faint pale fringe along the front of the lower neck, the breast and the belly is see-through, as the plain cut left it, so that the bird's front outline there is that of its orange feathers; where the nearer leg joins the belly the edit left a flat line about six pixels of the scan long, and the belly's edge has a dent of about three by two pixels of the card
- the Scissor-Tailed Flycatcher (220): the tip of one claw of the left foot ends a little above the branch (about one pixel of the card)

**The leaves of books at the Internet Archive.** Each leaf's picture is in `fetched.tsv` as it was fetched in December 2026, once, from the file server the book's record names. Each record quotes under `read.name` what the plate prints, as it was read on the leaf's picture, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter.

**The files of Wikimedia Commons.** Each file's file page and its rendition are in `fetched.tsv` as they were fetched, each once: it is that page the record quotes, and the licence box and the categories, the artist, the date and the file history were read on it. Each record quotes under `read.name` the words of its page that give the card's scientific name. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The Pied-Billed Grebe's print letters another name than its card's, Grebe de la Louisiane, and its page gives the card's scientific name in a category alone: its record says so in a note of the kind `name-tie-category` ("How a name is tied", above), which quotes that category, and its credit says it.

| plate | what the source gives and the print is lettered with | what became of the cut |
|---|---|---|
| Canada Goose (60) | The page: category "Branta canadensis in art"; Description "Plate 201 of Birds of America by John James Audubon depicting Canada Goose."; the credit is John James Audubon · The Birds of America · 1827–1838. The print: at the top right "PLATE CCI"; under the picture, in script, "Canada Goose", and under it, in small capitals, "ANSER CANADENSIS", which is not the card's scientific name and which no page that was read ties to it, so that the plate's English name, which is the card's, and the page's category tie the plate to the card. A small word after the Latin name, a line under it that letters the two sexes with a figure each, the number of the part at the top left and the two small lines at the foot, which name who drew the plate and who engraved, printed and coloured it, are too small on this scan to be read letter for letter: the credit names the one the page's Author field gives, and who engraved and coloured the plate was not read. | edited after the cut: the plain cut kept the whole painted scene (reeds, bank and dark ground, up to the print's straight edges) and took the throat end of the standing goose's white cheek, with the head's outline there, for paper: the bird's own mask stands, which brings the cheek back whole, keeps a soft patch of the rock under its feet and takes away the rest of the scene, and with the scene the plate's second goose, which is drawn half hidden behind reed blades and cannot be parted from them; a small rest of a reed leaf stays at the throat, under the tip of the white cheek (about two pixels of the card) |
| House Finch (151) | The leaf: [n295](https://archive.org/details/birdsofamericafr03audu/page/n295/mode/1up); the credit is John James Audubon · The Birds of America · 1841. The print: at the top left the number of the part, which ends "40.", and at the top right "Pl. 197."; under the picture, in script, "Crimson-fronted Purple Finch." and under it, small, "Male."; at the foot two small lines, the left with "Drawn from Nature" and after it initials, a name of which one reading gives Audubon and the other only its first two and last two letters for certain, and the letters of two societies, the right with "Printed & Col", "Bowen" and "Philad". The print's "Crimson-fronted Purple Finch." is not the card's name: the tie is through a second book, as the plate's line under `species` says. | edited after the cut: the cutter fitted the whole tall vine, in which the bird is smaller than the rules allow, and took the white of the belly for paper, so that both legs hung free of the body: the cut is made again with a box that begins under the vine's upper cluster of leaves and ends in bare paper above the printed caption, and with the cutter's number for closed gaps made smaller; the bird's own mask stands over the belly and the tops of the legs, small regions clear scan paper that the cut kept between the branch, the leaves and the feet, and what the box cuts runs out softly; three small places at the legs stay as that edit left them: the feather tuft of the left leg is not whole at its upper edge, the right tuft has small nicks, and a claw's loop and the pointed ends of three gaps keep a rest of scan paper or a hard side |
| Pied-Billed Grebe (187) | The page: category "Podilymbus podiceps (illustrations)"; Old Latin name and New Latin name "Podiceps St. Thomae"; Source/Photographer "Buffon IX p. 137 pl. 943"; the credit is François-Nicolas Martinet · Iconographia Zoologica · before 1804. The print: under the picture, engraved, "Grebe, de la Louisiane ."; in the lower band of the frame, at the left, one very small engraved word that neither reading could read; by hand, above the frame at the left "Pl. enlum." and under it the number 943, at the right "Buffon IX pag." and a number of three figures, 13 and a last figure that one reading gives as 7, at the foot "Podiceps", after it faint words in pencil that the two readings do not give alike, and at the lower right a number. The print's French name is not the card's, and the Latin name the page gives is not the card's either: the page gives the card's scientific name in its category alone. | edited after the cut: the plain cut kept the print's ruled frame with bits of the lettering above it and the painted bank and water that run to the frame on three sides, and took the bird's pale parts for paper: the throat with its grey shading, the pale fringe along the front of the neck, the breast and the belly, and the pale feathering over the top of the nearer leg, which left that leg apart from the body: the bird stays with a soft patch of the bank under its feet, and the bird's own mask stands round the head, so that the throat is whole, and over the top of the nearer leg, so that the leg joins the belly; the faint pale fringe along the front of the lower neck, the breast and the belly stays see-through as the plain cut left it, so that the bird's front outline there is that of its orange feathers, where the nearer leg joins the belly the edit left a flat line about six pixels of the scan long, and the belly's edge has a dent of about three by two pixels of the card |
| Scissor-Tailed Flycatcher (220) | The leaf: [n307](https://archive.org/details/birdsofamericafr01audu/page/n307/mode/1up); the credit is John James Audubon · The Birds of America · 1840. The print: at the top left the number of the part, which ends "11.", and at the top right the plate's number, which ends "53."; under the picture, in a flourished script, "Swallow-tailed Flycatcher."; at the foot two small lines, the left with "Drawn from Nature by J" and "Audubon", the right with "Printed & Col", "Bowen" and "Philad", between which stand initials, the letters of two societies and small raised letters that the two readings do not give alike; in the picture, under the tip of a tail feather, two small initials drawn on the stone, the first an "R.". The print's "Swallow-tailed Flycatcher." is not the card's name: the account of that name in the same volume lists Muscicapa forficata among the bird's names, and the page of Wikispecies for the card's Tyrannus forficatus gives that name as the one the species was first described under, as the plate's line under `species` says. | edited after the cut: the plain cut took the white throat, breast and belly for paper together with their drawn outline, and kept scan paper between the legs, a moth drawn below the bird and a speck of the printed initials under the tail: in a region over the bird's head, front and feet and the moth below, the bird's own mask stands with the piece of branch under its feet, which brings the white parts back in the scan's cream, clears the gaps between the legs and between the right leg and the tail and takes the moth away; a second small region takes the speck away, and everywhere else the plain cut stands; the fine bristles at the bill's base are outside the mask and are as the cut left them, and the tip of one claw of the left foot ends a little above the branch |

**Their larger pictures.** Each has the larger picture of its edit for a card's page ("The larger picture on a card's page", above), made from the scan's own pixels by `plate_style.py large`; what stays of a plate, as its row names it, shows there at about twice the size.

### The plates that came in after the answers of 12 December 2026: cards 431, 442, 455, 479 and 491

Five plates came into the pack on 12 December 2026, after it was answered on 12 December 2026, for the plates that were shown then, what makes a plate fit to be shown ("A plate that comes in so later goes the same way", above); these were held to those answers: the Smew's (card 431), the White-Crested Laughingthrush's (card 442), the Daurian Jackdaw's (card 455), the Great Grey Owl's (card 479) and the Qupanuaq's (card 491).

**Five plates with a fault that stays.** Each went through the three steps of "The edit", above, and the last look at it named something small that was not mended. It was answered on 12 December 2026, for the plates that were shown then, that a plate with a small fault of these kinds is shown as it is where its bird is whole; these five were held to that answer and are shown as they are. Each plate's row of the table of edited plates ("The edit", above) says what was done and names the fault:

- the Smew (431): the underside of the standing bird's crest ends in a level line of about 14 pixels of the card where the print's faint strands go on below it, and the finest ends of the crest's strands are not shown (up to 4 pixels of the card)
- the White-Crested Laughingthrush (442): a hairline of the page's paper stays between the first two toes of the right foot (about 1 by 11 pixels of the card), with three smaller specks of the same kind in the feet, and crumbs of the leaves' outlines stay round the twig under the branch
- the Daurian Jackdaw (455): a thin gap opens between the wing's lower edge and the stump, where the print has them touching (about 14 by 3 pixels of the card), and a faint foxing spot of the page stays inside the white breast (about 6 by 5 pixels of the card)
- the Great Grey Owl (479): small wedges of the scan's paper stay in the smallest closed gaps between the needles of the two fir sprigs (about two dozen, a few pixels of the card each), and the first letter of the signature, which is not legible, stays inside the wash of the branch's broken end
- the Qupanuaq (491): a small wedge of the scan's paper stays in the hind-claw loop of the lower bird's right foot (about 3 by 3 pixels of the card), and the thin white edge of one wing feather of the upper bird is half clear

**Where a plate letters another name than its card's** ("How a name is tied", above), its record says in a note which name the plate letters and what ties it, and its credit says the same: the Daurian Jackdaw's (card 455) letters *Corvus (Monedula) daauricus*, and only a category of its file page gives the card's scientific name (`name-tie-category`, which quotes the category "Coloeus dauuricus (illustrations)"); the page's description names the bird in English, "An illustration of a Daurian Jackdaw", and the credit says that the page files the plate under the card's bird.

**One plate found by the bird's name** (card 455). It is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for it: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file page is in `fetched.tsv` as fetched on 9 December 2026 and the rendition as fetched on 5 December 2026, each once; the table of the file's embedded data on the page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Daurian Jackdaw (455) | The page: Description "An illustration of a Daurian Jackdaw"; category "Coloeus dauuricus (illustrations)"; the credit is artist not named · Fauna Japonica · 1842. The print: one picture on the leaf; the caption under it reads "CORVUS (MONEDULA) DAAURICUS (AD).", the species word with a double A; above the picture stand two small printed pieces, the work's name and the plate's number; no line names who drew the plate or put it on stone. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

The Daurian Jackdaw's plate: the plain cut ended in a straight line through the tail and the stump and took the white collar, breast and belly for paper; the edit takes the whole scan as the page, keeps the bird and the mossy stump it stands on by their masks and takes away the willow leaves and the pale wash painted behind the bird.

**A leaf of a book with a painted scene, edited after the cut** (card 431, the Smew's plate). The plate is leaf n177 of volume 5 of *The Birds of Europe* (1837), a book at the Internet Archive that Smithsonian Libraries scanned, and had no record in the pack: the guide lists it among the leaves that were looked at with an earlier batch and not taken then, for the level line under the standing bird's crest. The picture lies on its side on the leaf and is turned for the cut. It shows two birds of the card's kind on a painted bank at the water, neither of them swimming: a white bird standing and a red-headed bird resting in front of it; the plate's lettering names no sex and no age. The plain cut took the white parts of both birds for paper, and with them the standing bird's head, neck, breast and belly, and kept the painted bank, water and rock. The edit lets the two birds' own mask stand, takes the painted scene away and keeps a soft patch of the bank under the resting bird, which fades to nothing on every side. What stays is the level underside of the standing bird's crest, about 14 pixels of the card, where the print's faint strands go on below it; the list above and the plate's row of the table of edited plates name it. The print is lettered "SMEW.", the card's English name, as two readings made apart give it, with one small line of the Latin name of that day under it; no line of the scan names who drew the plate or put it on stone, so the credit names no artist. The plate stands on the ground `printed-by-1849`: the volume's year, 1837, is quoted from the record of the book. The record of the book and the leaf's picture are the ones fetched on 4 December 2026.

**A leaf of a book that was looked at before and not taken** (card 442, the White-Crested Laughingthrush's plate). The plate is leaf n87 of *A Century of Birds from the Himalaya Mountains* (1831), a book at the Internet Archive that Smithsonian Libraries scanned, and had no record in the pack: the guide lists it among the leaves that were looked at with an earlier batch and not taken then, for a hairline of the page's paper between two toes. The plain cut took the white crest, throat and breast for paper and kept the scan's paper between the feet and between the toes. The plate is cut again with a smaller number for such gaps, which clears them but for hairlines, and the bird's own mask stands over the head and the breast, so that crest, throat and breast are back in the scan's own tone. What stays is the hairline between the first two toes of the right foot, three smaller specks and crumbs of the leaves' outlines round the twig; the list above and the plate's row of the table of edited plates name them. The print is lettered "GARRULUS LEUCOLOPHUS.", as two readings made apart give it, which is not the card's name today: the British Museum's *Catalogue of the Birds* (volume 7, 1883) enters this very plate under that name in the account it heads with the card's scientific name, the record quotes the entry and the heading under `read.name` from the text of the Catalogue's scan, and the plate has a line under `species`. The line under the picture at the left names who drew the bird from nature and on stone; both readings give its words alike, and one of them is not sure of the form of the last word's capital, which the record says beside its quote. The credit names Elizabeth Gould, and the plate stands on the ground `artist`: the year of her death is quoted from her page on Wikimedia Commons. The record of the book is the one the pack has had pinned since 4 December 2026, the leaf's picture was fetched on 11 December 2026, and the text of the Catalogue's scan on 5 December 2026.

**A leaf of a book for a bird whose first file was dropped** (card 479, the Great Grey Owl's plate). The plate is leaf n193 of volume 1 of *The Birds of Europe* (1837), a book at the Internet Archive that Smithsonian Libraries scanned, and had no record in the pack: the hand review dropped the bird's first file, a file of Wikimedia Commons whose cut-out kept pale patches of paper with a hard edge, and the guide lists this leaf among the plates that were looked at with an earlier batch and not taken then, for the scan's paper in the gaps between the fir needles. The leaf shows the owl and its branch whole, with paper on every side. The plain cut kept the scan's paper in the closed gaps between the needles of the two fir sprigs, a patch and specks of the page's tone beside the head and letters of the signature beside the branch's broken end. The plate is cut again with a smaller number for such gaps, the owl's pale breast and the branch's pale top stand by their own masks, and small regions take away the patch, the specks and the signature's letters. What stays is the paper in about two dozen of the smallest gaps between the needles and the signature's first letter, which is not legible; the list above and the plate's row of the table of edited plates name them. The print is lettered "GREAT CINEREOUS OWL." and, under it, three small lines of Latin names, the last of them "Surnia cinerea."; in the first two both readings give the same letters and leave a mark or a point open. None of them is the card's name today, and the plate has a line under `species`: the heading of its account in the same volume and two entries of Hartert's *Die Vögel der paläarktischen Fauna*, which has the first of the plate's Latin names as the Lapland race of the card's species and the second among the names of its American race, are quoted under `read.name` from the texts of the two scans. A new line under `again` says why this scan is taken where the first file was dropped. The credit names Edward Lear, whom the plate prints as the one who drew it, and the plate stands on the ground `artist`: the year of his death is quoted from his page on Wikimedia Commons. The record of the book and the two texts are the ones the pack has had pinned since 4 and 5 December 2026; the leaf's picture was fetched on 11 December 2026.

**A leaf of a book with two birds of one kind** (card 491, the Qupanuaq's plate). The plate is leaf n469 of volume 7 of the octavo edition of *The Birds of America* (1844), a book at the Internet Archive that Smithsonian Libraries scanned, and had no record in the pack. It shows two birds of the card's kind on bare twigs, which the plate's own line under its title numbers as an adult male and a young female. The plain cut took the white breast, belly and under-tail feathers of both birds for paper, so that both ended below in a ragged bite. Inside small regions over those undersides the birds' own mask now stands and shows them whole in the scan's own cream, joined by the branch's own mask where a belly lies on the branch; one small region takes the scan's paper out of the loop of a claw, and everything else is the plain cut as it was. What stays is a small wedge of paper in the loop of another claw and the half-clear white edge of one wing feather; the list above and the plate's row of the table of edited plates name them. The print is lettered with the part's and the plate's numbers, "N^o 97." and "Pl. 484.", and with the title Harris' Finch, of which both readings give every letter and leave a small dot at its end open; that is not the card's name today, and the plate has a line under `species`: the heading of its account in the same volume and the entry of the British Museum's *Catalogue of the Birds* for this plate, in the account headed with the card's scientific name, are quoted under `read.name` from the texts of the two scans. The credit names John James Audubon, whom the plate prints as the one who drew it from nature, and the plate stands on the ground `us-before-1929`: the volume was published in the United States in 1844, as its record and its title page say. The record of the book and the two texts are the ones the pack has had pinned since 4 and 5 December 2026; the leaf's picture was fetched on 12 December 2026.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Smew (431) | The record of the book: creator "Gould, John, 1804-1881"; date "1837"; the credit is artist not named · The Birds of Europe · 1837. The print: the picture lies on its side on the leaf, and its lines run up the leaf's side: the title in open capitals, "SMEW.", and under it one small line with the Latin name of that day and its author in brackets (both readings give its letters alike; its last point is not settled); a number in pencil in the margin; no line names who drew the plate or put it on stone. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| White-Crested Laughingthrush (442) | The record of the book: creator "Gould, John, 1804-1881"; date "1831"; the credit is Elizabeth Gould · A Century of Birds from the Himalaya Mountains · 1831. The print: one picture on the leaf; the name under it, in capitals, reads "GARRULUS LEUCOLOPHUS."; at the left under the picture the line that names who drew the bird from nature and on stone (one of two readings is not sure of the form of the last word's capital), at the right the printer's line. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |
| Great Grey Owl (479) | The record of the book: creator "Gould, John, 1804-1881"; date "1837"; the credit is Edward Lear · The Birds of Europe · 1837. The print: under the picture the title, "GREAT CINEREOUS OWL.", and under it three small lines of Latin names, the last of them "Surnia cinerea."; in the first two both readings give the same letters and leave a mark or a point open; at the left the line that names who drew the plate, at the right the printer's line; in the picture, along the branch's broken end, a signature drawn on the stone; a number in pencil on the leaf. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |
| Qupanuaq (491) | The record of the book: creator "Audubon, John James, 1785-1851" and "Bowen, John T., ca. 1801-1856?, lithographer"; date "1840"; the credit is John James Audubon · The Birds of America · 1844. The print: above the picture, left and right, the number of the part and the plate's number, "N^o 97." and "Pl. 484."; under the picture the title in a large flourished hand, Harris' Finch (a small dot after it, inside the end flourish, is not settled), and under it one small line that numbers the two birds, an adult male and a young female; a small figure stands beside each bird; at the lower left the line that names who drew the birds from nature, at the lower right the line of the one who put them on stone, printed and coloured them. | edited after the cut (background removed): the table of "The edit", above, has its row |

### The plates that came in after the answers: cards 610 and 677

Two plates came into the pack on 12 December 2026, after the answers this chapter tells of: the Blue-Black Grassquit's (card 610) and the Shiny Cowbird's (card 677).

**Two plates found by the bird's name** (card 610 and card 677). Each is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for each: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file pages are in `fetched.tsv` as fetched on 11 December 2026 and the renditions as fetched on 4 or 11 December 2026, each once; the table of the file's embedded data on each page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Blue-Black Grassquit (610) | The page: New Latin name "Volatinia jacarina"; category "Volatinia jacarina (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: one sheet of the collection: a coloured print of a single black bird on a branch, cut out of its plate and pasted on a mount, with yellow frame lines left at its right and at its bottom; under the frame the engraved caption "3. Moineau, de Cayenne ." and in the picture, under the bird's tail, an engraved "3."; above the picture a line by hand in brown ink that begins "Buffon IV pg. 19" and goes on "Pl. 22", each number ending in one more figure that the scan does not settle; at the mount's lower right corner a number in pencil whose first figure is in doubt; no scientific name, no English name and no name of anyone who drew or engraved the print is lettered. | edited after the cut (edges softened): the table of "The edit", above, has its row |
| Shiny Cowbird (677) | The page: New Latin name "Molothrus bonariensis"; category "Molothrus bonariensis (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: one print of one bird on a branch with a leafy twig, in a frame of ruled lines; under the picture it is lettered "Le Tangavio, de Buénos - ayres ."; above the frame a hand has written "Pl. enl. 710." and "Buffon. V pag. 5."; the print names no maker. | edited after the cut (recut, background removed, edges softened): the table of "The edit", above, has its row |

The Blue-Black Grassquit's plate: The branch ends at the left in a straight cut, where the print itself was cut out of its sheet; one fade at the left softens that end, and nothing else is changed. Two specks of the page stay, each a few pixels of the card: a grey one between the legs and a pale one between two toes. A nub of about 1 by 3 pixels of the card stays at the breast's outline.

The Shiny Cowbird's plate: The cutter's crop to the page inside the box cut off the end of the tail and a strip of the branch's lower end, and the cut kept a leafy twig that stands behind the bird and is no part of what it stands on. The picture is cut again with the box itself as the page; regions round the twig take out its leaves, its bud and its stem, and where the stem met the bird's back, its underside and the branch, the bird's mask and the branch's mask part it from them; three small regions take out specks of a stain of the page above the tail, at the tail's tip and under the branch, all but a rest of one stain's rim there; and the branch fades at the bottom, where the print's frame cuts it. The bird and the branch are untouched; where the stem crossed the branch, the branch's drawn outline is a little thinner than beside it. A cream rest of one stain's rim stays under the branch's left end, about 4 by 2 pixels of the card.

### The plates that were cut on 12 December 2026: cards 230 and 499

Two more birds that had no plate have one whose picture was cut on 12 December 2026: each from a file of Wikimedia Commons that is not of the first import. The Squacco Heron's is a file that the search by the bird's name had found ("How they were found", above). The Black-Necked Grebe's is a file that the plate survey itself had picked for its bird and graded below what the pack takes ("Where the first 403 plates come from", above): its record is held to the same rules as the files found by the bird's name, with a `grade` and none of the survey's readings. Each went through the three steps of "The edit", above, before it came in.

**The files of Wikimedia Commons.** Their file pages are in `fetched.tsv` as they were fetched on 12 December 2026, each once: it is that day's page a record quotes, and the licence boxes and the categories, the artist, the date, the file history and the table of the file's embedded data were read on it, so that a file that had gone or changed since it was found would not have been taken. None had: each file has one version, the upload its page lists; the table of the Squacco Heron's file has the rows "Copyright holder" with "Koninklijke Bibliotheek Den Haag Nederland", "Online copyright statement" with "www.kb.nl", "Usage terms" with "all rights reserved" and "Copyright status" with "Copyrighted": they are about the file, the holder they name is the library the scan comes from, and the plate's own ground decides ("Four answers of 11 December 2026", above); its record holds them under `pageSays.embedded`; the page of the other has no table of embedded data. Their scans are in `fetched.tsv` as the Squacco Heron's was fetched on 4 December 2026 and the Black-Necked Grebe's was fetched on 11 December 2026. The Squacco Heron's is the rendition 960 pixels wide and the Black-Necked Grebe's the rendition 1920 pixels wide. Each record quotes under `read.name` the words of its page that give the card's scientific name: a field of the page or the category the page files the print under. The Squacco Heron's print letters another Latin name than its card's, "ARDEA RALLOIDES.": its record has the note `name-tie-page` ("How a name is tied", above), with the name as both readings give it and the field of the page that gives the bird the card's scientific name. The Black-Necked Grebe's print letters "PODICEPS AURITUS", and no field of its page gives the card's scientific name: only the category the page files the print under ties it to the card's bird, and its record says so in the note `name-tie-category` ("How a name is tied", above). The record also quotes two passages of the British Museum's *Catalogue of the Birds*, volume 26, from the text of that volume's scan, a row the fetch table had already: the Catalogue lists the name as Audubon used it, with the number the page gives this plate, under the American Eared Grebe, which it keeps as a species beside its *Podicipes nigricollis*. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The pictures the records pin were cut by `cut-plate.py` on 12 December 2026 with the cutter's own numbers; each was edited after the cut, and its picture was made by `plate_style.py` on the same day.

| plate | what the source gives and the print is lettered with | what became of the cut |
|---|---|---|
| Squacco Heron (230) | The page: Notes "Modern scientific name of bird depicted: Ardeola ralloides (Scopoli, 1769)"; Notes "Latin name as mentioned in book: Ardea Ralloides"; the credit is Cornelius Nozeman, Christiaan Andreas Sepp, Jan Christiaan Sepp and Martinus Houttuyn · Nederlandsche Vogelen · 1770–1829. The print: the name above the picture, in open capitals: "ARDEA RALLOIDES."; nothing else is lettered on the plate's face. | edited after the cut: the plain cut took the white feathers of the flank under the wing for paper, and the small bank the bird stands on ended in a straight line at the bottom: the flank stands by the bird's own mask inside four rectangles that lie wholly inside the bird, so that no outline changes, and the bank's lower edge fades out; pale streaks of the bank's sand that the cut took for paper stay as the cut has them; no painted background was there to take away, and everywhere else the picture is the cutter's own cut |
| Black-Necked Grebe (499) | The page: category "Podiceps nigricollis (illustrations)"; the credit is John James Audubon · The Birds of America · 1827–1838. The print: under the picture, in large script, "Eared Grebe." and under it, in small capitals, "PODICEPS AURITUS" with a point or a comma after it; under these one very small line on the two figures, read by the shapes of its words only; above the picture the number of the part and the plate's number, whose last two signs one reading doubts; close under the picture's two lower corners one very small line each, read by the shapes of their words only. | edited after the cut: the plain cut kept the print's painted scene as a straight-sided block with pieces of the printed lettering under it, and took the young bird's white throat, breast and belly for paper: both birds stand by their own masks, the young bird's front in the scan's own pixels, and the painted scene is taken away but for a soft patch of the bank under the two birds; round the adult's crown the picture keeps the cutter's own cut, which holds the fine strands of its crest; where that strip of the cut ends behind the nape, a tick of its pale fringe two pixels of the card wide stays |

**What was not brought.** One more plate was looked at with these and is not in the pack; it gets no record and no picture:

- the Snowy Egret (card 223), [the plate](https://commons.wikimedia.org/wiki/File:242_Snowy_Heron_or_White_Egret.jpg): the print (plate 242 of Audubon's *The Birds of America*, a file of Wikimedia Commons that the plate survey itself had picked for the bird and graded below what the pack takes) is a painted scene that reaches the edges of the picture, with the white bird against dark reeds and a grey sky. The plain cut keeps the scene as a block and takes the white neck, back and wing for paper. Two edits were tried, and neither gives a picture the pack takes. With the scene taken away and the bird kept by its own mask on a small patch of the bank, the edit tool's measure of a dark rim round the bird stayed above its limit of 0.30 in three tries (0.42, 0.38 and 0.34): the dark hatching with which the plate itself shades the white neck and breast, and the dark between the fine plumes of the tail, stand as a dark edge once the scene is gone, and a mask drawn further in would cut the bird's own outline and its toes. With the scene kept inside one oval, the bird reaches from the painting's left edge almost to its right, so that no oval inside the painting holds it: one leg and foot stand outside the oval, and the ground under the other foot is more than half faded

### The plate that came in for a bird whose first file was dropped: card 39

One plate came into the pack on 13 December 2026, after it was answered on 12 December 2026 that a bird whose dropped file was never the card's record can have a record of another file of Wikimedia Commons than the dropped one ("The hand review", below): the Black-Necked Stilt's (card 39).

**One plate found by the bird's name, for a bird whose first file the hand review dropped** (card 39). The review dropped the survey's file of the bird, The game birds of California (Pl. 11) (6714573923).jpg, in these words: "Another species leads: an avocet shares the plate and is as prominent as the stilt. The plate is also credited on Commons to the book's authors, not to an artist." That file was never the card's record, and the bird had no record in the pack. This plate is another file of Wikimedia Commons, and its line under `again` says why the reason of the drop does not hold for it: "Another plate: a print in the Iconographia Zoologica of the University of Amsterdam's Special Collections, a file of Wikimedia Commons whose file history lists one version, the upload. It shows the stilt alone, and its page names who drew it and who printed it, each with a year of death, as the print itself letters them." What this chapter says of the record of a file found by the bird's name holds for it: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (its line under `again` has what was found), and it has a `grade` and none of the survey's readings. The file page is in `fetched.tsv` as fetched on 11 December 2026 and the rendition as fetched on 9 December 2026, each once; `check-fetched.py` finds no row of the file's embedded data on the fetched page that speaks of a copyright.

**The print letters another name than the card's.** Its line under `species` says what ties the two: "The print is lettered Himantopus nigricollis at the end of its title line (quoted under read.name as it was read on the scan), which is not the card's name today. The file's page gives that name as the print's old Latin name and Himantopus mexicanus, the card's scientific name, as its new one, and files the print under Himantopus mexicanus (illustrations) (all three quoted under read.name). That the printed name is an earlier name of the card's bird rests on the file's page alone: the page of Wikispecies for the species, as it was fetched on 12 December 2026, does not list the name. The credit says which name the plate prints."

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Black-Necked Stilt (39) | The page: New Latin name "Himantopus mexicanus"; Old Latin name "Himantopus nigricollis"; category "Himantopus mexicanus (illustrations)"; the credit is Paul Louis Oudart and Charles Étienne Pierre Motte · Iconographia Zoologica · 1825–1834. The print: under the title at the left "P[.] Oudart del[.]"; under the title at the right "Lith. de C[.] Motte" (a point in square brackets is one that neither reading of the scan settled); the Latin name at the end of the print's title line: "Himantopus nigricollis". | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

The Black-Necked Stilt's plate: The plain cut took the white of the throat, the front of the neck, the breast and the belly for paper, and with it the lower end of the breast's outline and the breast's feather drawing, and it kept the second picture that is pasted beside the print and specks of the printed line under the mound: the recut raises the cutter's own number for the least size of a piece, which leaves the pasted picture out, the bird's own mask stands from the head to the thigh feathers, the wing tips and the under-tail feathers, three regions in bare paper under the mound take the printed line away, and both legs from the thigh feathers' lower ends to the feet, the feet and the mound with its grass stay as the cutter cut them, with the gap between the legs clear as it was. The plate passed two looks by eyes that had not made it. The second, of 12 December 2026, named what it let pass, and the plate's row of the table of edited plates names it too: the mound's own drawn underside is crisp over 52 card px (scan x 416..527; the scan's edge is as crisp, no ground patch, edges check 22); a detached tip of a grass blade left of the left tuft (scan 231..241, 871..882; 3 by 5 card px); a rest of lettering of 3 scan px at opacity 15 of 255 or less (379..380, 980..981); 1 to 2 card px of paper inside the mask at the wing tips' notch and at the top of the gap between wing and tail.

**The day of the cut is not on record.** Nothing that came with the plate names the day on which its picture was made. The picture is cut from the rendition, which was fetched on 9 December 2026, and it is the picture that the look of 12 December 2026 passed: it was made by 12 December 2026, and the lists that name the plates by the day of their cut name this one so.

### The plate that came in on the answer of 12 December 2026: card 174

One bird that had no plate has one that was made by 12 December 2026 and was not in the pack: one from a leaf of a book at the Internet Archive ("A plate from a book at the Internet Archive", above). It came in as it was made, on what was answered on 12 December 2026. Before it came in, its picture was made once more, on 12 December 2026, from its scan and its record, by `cut-plate.py` as it is here, and came out byte for byte as it was. No setting of a cut was changed, no picture was mended or edited, and none was passed by a new look.

**One cut that leaves the painted scene out and waited.** It is a leaf of the list of painted scenes ("Painted scenes", above): the cutter had cut it before so that its scene is not in the picture, and it waited there, cut and not in the pack, with what was to be looked at first in its row of `scenes` in `decisions.json`. It was looked at as it was cut, and it was answered on 12 December 2026 that it is shown so. It was not edited after the cut: the picture is the cutter's own, made with the settings its row held, the record says `scene`, and the credit says that the painted scene was removed. Its row of `scenes` now says `in`, with the batch (4), and it has its row in the table of the rectangles that a cut leaves out ("Painted scenes", above). What stays of each plate, as it is shown:

- the Northern Bobwhite (174): the rock, the leaves and flowers and a second quail behind the rock stay, a leaf at the right and the outermost leaf at the left end in a straight line where the cut's box ends, and the rectangle that leaves the painter's initials out leaves a square corner in the ground under the tail

**The leaf of a book at the Internet Archive.** The leaf's picture is in `fetched.tsv` as it was fetched in December 2026, once, from the file server the book's record names. The record quotes under `read.name` what the plate prints, as it was read on the leaf's picture, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The Northern Bobwhite's record has a note of the kind `name-tie-book` ("How a name is tied", above): the page letters the bird Bobwhite, and the text of the same book heads its account "BOBWHITE (Colinus virginianus)", the card's scientific name.

| plate | what the source gives and the print is lettered with | what became of the cut |
|---|---|---|
| Northern Bobwhite (174) | The leaf: [n67](https://archive.org/details/bookofbirdscommo00nati/page/n67/mode/1up); the credit is Louis Agassiz Fuertes · The Book of Birds · 1918. The print: two pictures on the page, one above the other; in the lower left corner of the lower picture, which is the card's, three painted initials of which both readings are sure of the last, an F, and which the cut leaves out; under the lower picture, at the left, "RUFFED GROUSE" and under it "BOBWHITE"; at the foot of the page "54". | cut so that its painted scene is not in the picture, and not edited after the cut; the cut leaves out one rectangle: the painter's three initials in the paint, in the ground under the tail; the rock, the leaves and flowers and a second quail behind the rock stay, a leaf at the right and the outermost leaf at the left end in a straight line where the cut's box ends, and the rectangle that leaves the painter's initials out leaves a square corner in the ground under the tail |

**Its larger picture.** A larger picture for a card's page ("The larger picture on a card's page", above) was made of it from the scan's own pixels by `cut-plate.py --large` and came in with it; it was taken out of the pack again when it was looked at ("The larger pictures that were looked at after their plates came in on the answer of 12 December 2026: cards 151, 174 and 220", below), and the plate keeps the card's picture alone.

### The larger pictures that were looked at after their plates came in on the answer of 12 December 2026: cards 151, 174 and 220

Every plate named here came in on what was answered on 12 December 2026, with a larger picture for a card's page ("The larger picture on a card's page", above). What was answered on was the card's picture. The larger picture was made on 12 December 2026, later than that, and when the plate came in it had not been looked at. Each of these larger pictures was looked at on 12 December 2026, after its plate had come in, by someone who had not made it (a fresh run of a language model that was given the scan, the cut, the record with its masks, the card's picture, the larger picture and the questions, and nothing of what anyone thought of the plate): the larger picture at its own size on white, on the card's paper and on a dark ground, beside the card's picture and the scan, and closer at every foot, the bill's tip and the tail's end, at every end of a kept perch, plant or ground, at every side of every region of an edit, at every place inside the bird that is not fully opaque, and along the picture's own four edges. It was said of each whether the bird is whole, whether anything is drawn, filled or recoloured, and what shows on white at the picture's own size that the eye takes for a fault. Whoever brought the plates in then looked at each larger picture at its own size on the same three grounds as well, and saw nothing else.

**What stays in the pack** (cards 151 and 220). In each the bird is whole and nothing is drawn, filled or recoloured, and what the plate's row names shows on white at the picture's own size only if it is looked for, or not at all:

- the House Finch (151): the steps at the leg tufts do not show on white. The lower end of the lowest leaf does: where the drawing fades into the paper, the cut ends it in a frayed line about 93 pixels wide, with teeth of 4 to 10 pixels. That end is the cutter's own and no mask's, the card's picture has it smaller, and drawing the card's picture in its place would not take it away: it was weighed and let stand
- the Scissor-Tailed Flycatcher (220): the hair-thin bristles at the bill's base and the wisps of the throat's edge end at the mask, and the white marks of the tail are see-through; on white at the picture's own size none of that shows

**What was taken out again** (card 174). The Northern Bobwhite's plate is the cutter's cut with its painted scene left out, and it was not edited after the cut. Its larger picture, 644 by 439 pixels, shows at nearly twice the size what the card's picture has small: the square corner that the rectangle left out over the painter's initials leaves in the ground under the tail, two ruler-straight sides of 71 and 23 pixels that meet in a right angle; a leaf that ends flat on the picture's right edge over 29 pixels; and the top of the rock, whose pale paint the cut's threshold breaks into specks over a band of about 150 by 60 pixels. On white at the picture's own size the square corner is the first thing the eye meets. The card's picture has all three at its own size and was answered on with them; the larger picture was not. So the plate keeps the card's picture alone: its record has no `large`, the file is not in `large/`, and its page draws the card's picture on every screen, as the page of every plate without a larger picture does. Both birds are whole in it, and nothing was drawn, filled or recoloured. The larger picture is the cutter's own, and `cut-plate.py --large` makes it again byte for byte (49,242 bytes, SHA-256 `00b072903ca1e370b750d205eeaa456a4589863889227cf1f511c505efa7789f`): it comes back with its line in the record, once it is answered that the plate may be drawn at that size.

### The plates that were cut on 12 December 2026 and mended on an answer of that day: cards 38, 154 and 213

Three plates came into the pack on 12 December 2026, on what was answered that day: the Black-Headed Gull's (card 38), the Inca Dove's (card 154) and the Ruddy Duck's (card 213). Each is the plate of a bird that had none. The cutter's plain cut of each was looked at on 12 December 2026, and what was answered of it that day is told with the plate, below; each then went through the three steps of "The edit", above, and the picture in the pack is the edited one, made by `plate_style.py` on 12 December 2026.

**One print whose gull had a see-through neck and underside** (card 38, the Black-Headed Gull's plate). The plate is a print of the Iconographia Zoologica at the Special Collections of the University of Amsterdam, a file on Wikimedia Commons: one gull with its dark hood, standing on a rock. The cutter's plain cut took the white face, neck, breast, belly, thighs and tail of the gull and the white edge under its wing for paper, so that the ground showed through the bird there, and its window ended through the tip of the wing. It was answered on 12 December 2026 that the plate comes in once the neck is mended. The edit cuts the plate again with the right side of its window on the paper beyond the wing's tip, lets the bird's own mask stand inside two rectangles round the white parts, so that they are solid again in the scan's own colours, and lets the two straight ends of the rock, at the left and at the bottom, fade to nothing over 13 pixels of the card; the plate's row of the table of edited plates says what was done. The print is lettered "La Mouette rieuse .", the bird's French name and not a name of the card: the file's page gives the print the card's scientific name in its field New Latin name, "Chroicocephalus ridibundus", and the record says so in a note (`name-tie-page`, "How a name is tied", below). The page names François-Nicolas Martinet as the artist and gives 1804 as the year of his death, and the credit names him as the page does; the print's own signature, in very small script on the lower band of its frame, was read twice and by neither reading letter for letter. The page gives the print no year of its own ("between 1700 and 1880"), and the credit says before 1804. The file's page and its rendition are in `fetched.tsv` as they were fetched on 12 December 2026.

**One leaf of a book whose standing bird had a see-through throat** (card 154, the Inca Dove's plate). The plate is a leaf of Daniel Giraud Elliot's *The New and Heretofore Unfigured Species of the Birds of North America* (volume 2, 1869), a book at the Internet Archive: two doves, one standing on a twig and one sitting on its nest on a trunk with wild roses. The cutter's plain cut took the standing dove's pale lores, chin and throat and the white outer feathers under its tail for paper, so that the ground showed through the bird there. It was answered on 12 December 2026 that the plate comes in once the throat is mended. The edit lays three small rectangles over those parts, in which the bird's own mask stands, so that they are solid again in the scan's own colours. No pixel outside the rectangles differs from the plain cut, and nothing of the print's background was taken away: the credit's words for this operation are the tool's, background removed, and the plate's row of the table of edited plates says what was done. The pale tinted ground that the print has round the trunk stays as the cut left it, with the cut's own edge; the list of plates with a fault that stays, below, names it. The print is lettered "SCARDAFELLA INCA.", which is not the card's name today: the page that Wikispecies has for Columbina inca, the card's scientific name, lists Scardafella inca among the earlier names of the species, and the record says so in a note (`name-tie-list`, "How a name is tied", below). The small line under the picture's left corner, which names the draughtsman, was read twice and not for certain letter for letter; the record of the book names Elliot as an artist of its plates, the credit names him, and a second note says that the print's line could not be read for certain (`maker-unsure`). The leaf's picture is in `fetched.tsv` as it was fetched on 11 December 2026, once, from the file server the book's record names; the record of the book and the page of Wikispecies came into the table with this plate.

**One leaf of a book whose birds had see-through cheeks and undersides** (card 213, the Ruddy Duck's plate). The plate is a leaf of John James Audubon's *The Birds of America* (volume 6, 1843), a book at the Internet Archive: four ducks in one group, a male standing on a rock, a brown bird standing on a bank and two birds swimming between them; the print's line under the title, "1, Male. 2, Female. 3, Young", names what they are. The cutter's plain cut took the white cheeks of the standing male and of the black-capped swimming bird, the standing male's barred breast and belly and the brown standing bird's chin, breast, belly and flank for paper, so that the ground showed through the birds there. It was answered on 12 December 2026 that the plate comes in once these are mended. The edit lays fifteen small rectangles over those parts, in which the birds' own mask stands, so that they are solid again in the scan's own colours. No pixel outside the rectangles differs from the plain cut, and nothing of the print's background was taken away: the credit's words for this operation are the tool's, background removed, and the plate's row of the table of edited plates says what was done. The two swimming birds stay on their water: the strip of painted water and the two banks are kept as the cut has them, with the cut's own edge at the bottom and at the right, and the print's small initials, "W.H.", stay under the water; the list of plates with a fault that stays, below, names both. The print is lettered "Ruddy Duck", the card's name. The record of the book dates the work 1840; the volume's own title page, as the text of its scan has it, gives 1843, and that is the year of the credit. The leaf's picture is in `fetched.tsv` as it was fetched on 11 December 2026, once, from the file server the book's record names; the record of the book and the text of its scan are the ones the table has had pinned since 4 December 2026.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Black-Headed Gull (38) | The page: New Latin name "Chroicocephalus ridibundus"; category "Chroicocephalus ridibundus (illustrations)"; the credit is François-Nicolas Martinet · Iconographia Zoologica · before 1804. The print: above the frame's upper left corner the printed number, "970."; under the picture, engraved in italic, the name, "La Mouette rieuse ."; on the frame's lower band a signature in very small script, which the scan does not give letter for letter; by hand, a note in pale ink over the number, a reference to Buffon at the upper right, a pencilled word under the name, two lines in brown ink at the sheet's lower left, the lower with "Larus ridibundus L" and "/ Eur. sept. /", and a number in the lower right corner. | edited after the cut (recut, background removed, edges softened): the table of "The edit", above, has its row |
| Inca Dove (154) | The record of the book: creator "Elliot, Daniel Giraud, 1835-1915, artist"; date "1869"; the credit is Daniel Giraud Elliot · The New and Heretofore Unfigured Species of the Birds of North America · 1866–1869. The print: under the picture, in open shaded capitals, the name, "SCARDAFELLA INCA."; under the picture's two corners one small line each, of the draughtsman and of the lithographers as it seems, which the scan's size does not give letter for letter; a faint mark of two signs under the name and a small mark in the bark of the trunk's broken end, neither of them read. | edited after the cut (background removed): the table of "The edit", above, has its row |
| Ruddy Duck (213) | The record of the book: creator "Audubon, John James, 1785-1851"; date "1840"; the credit is John James Audubon · The Birds of America · 1843. The print: at the top of the leaf the number of the part, ending "80.", at the left and the plate's number, ending "399.", at the right; under the picture, small, "W.H." and under it the title in large script, "Ruddy Duck", with one line under it, "1, Male. 2, Female. 3, Young"; under the picture's corners the line of the draughtsman, beginning "Drawn from Nature by", and the line of the lithographer; in the picture a printed figure beside each of the four birds. | edited after the cut (background removed): the table of "The edit", above, has its row |

**Three plates with a fault that stays.** Each came in with what the cutter's plain cut had left beside the parts that were mended: it was answered on 12 December 2026 that these three are shown as they are once their see-through parts are solid. Each plate's row of the table of edited plates ("The edit", above) says what was done and names the fault:

- the Black-Headed Gull (38): the rock that the gull stands on ends in the cut's own two straight lines, at the bottom (about 325 pixels of the card) and at the left (about 80), each softened over 13 pixels only and with a square corner between them, and at the lower right the rock's pale ledge is ragged where the cutter took it for paper
- the Inca Dove (154): the print's pale tinted ground stays round the trunk and its leaves and ends in the cut's own edge, under the trunk in a nearly level line about 50 pixels of the card long, with a loose blot beside the forked twig and a frayed block beside the sitting dove's tail; the upper rose lost half of its pink to the cut
- the Ruddy Duck (213): the strip of painted water that the two swimming birds sit on ends in the cut's own nearly straight line at the bottom (about 285 pixels of the card) and in a hard edge at the right, the small initials of the print stay under the water, and a strip of paper about 5 by 2 pixels of the card stays at the top of the gap between the standing male's legs

### The plate that was cut on 12 December 2026: card 250

One more bird that had no plate has one whose picture was cut on 12 December 2026: from a file of Wikimedia Commons that is not of the first import. It is a file that the plate survey itself had picked for its bird and graded below what the pack takes ("Where the first 403 plates come from", above): its record is held to the same rules as the files found by the bird's name, with a `grade` and none of the survey's readings. It went through the three steps of "The edit", above, before it came in.

**The file of Wikimedia Commons.** Its file page is in `fetched.tsv` as it was fetched on 12 December 2026, once: it is that day's page the record quotes, and the licence boxes and the categories, the artist, the date, the file history and the table of the file's embedded data were read on it, so that a file that had gone or changed since it was found would not have been taken. It had not: the file has one version, the upload its page lists; the page has no table of embedded data. Its scan is in `fetched.tsv` as it was fetched on 11 December 2026. It is the rendition 960 pixels wide. The record quotes under `read.name` the words of its page that give the card's scientific name: the category the page files the print under. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The picture the record pins was cut by `cut-plate.py` on 12 December 2026 with the cutter's own numbers; it was edited after the cut, and its picture was made by `plate_style.py` on the same day.

| plate | what the source gives and the print is lettered with | what became of the cut |
|---|---|---|
| Whooping Crane (250) | The page: category "Grus americana (illustrations)"; the credit is John James Audubon · The Birds of America · 1827–1838. The print: under the picture one line: in large script "Hooping Crane", then in small capitals "GRUS AMERICANA", then two small words on the bird's age and sex that one reading reads by their shapes only; above the picture, at the right, "PLATE CCXXVI", and at the left the number of the part, whose second figure is not settled; under the picture's two lower corners one very small line each, not readable letter for letter. | edited after the cut: the plain cut kept the print's painted scene as a straight-sided block and took the white bird for paper, so that the body, the neck, the breast and the thigh showed the ground through them: the bird stands whole by its own mask, in the scan's own pixels, and the painted scene is taken away, with its trees, its water, its bank and the two small alligators the plate paints at the bird's bill and foot; no patch of the bank is kept, because its edge would have cut through the alligator that lies under the standing foot |

### The plates that came in after the answers of 12 December 2026: cards 420 and 421

Two plates came into the pack on 12 December 2026, after it was answered on 12 December 2026, for the plates that were shown then, what makes a plate fit to be shown ("A plate that comes in so later goes the same way", above); these were held to those answers: the Red-Wattled Lapwing's (card 420) and the Rhinoceros Auklet's (card 421).

**Two plates with a fault that stays.** Each went through the three steps of "The edit", above, and the last look at it named something small that was not mended. It was answered on 12 December 2026, for the plates that were shown then, that a plate with a small fault of these kinds is shown as it is where its bird is whole; these two were held to that answer and are shown as they are. Each plate's row of the table of edited plates ("The edit", above) says what was done and names the fault:

- the Red-Wattled Lapwing (420): the tail's end, which lies along the frame's inner line in the print, ends straight for about 12 pixels of the card, a sliver of the scan's paper stays between the mandibles at the gape (about 12 pixels of the card long and 1 to 2 across), and a notch of under 3 pixels stands where the upper outline of the white tail base meets the back
- the Rhinoceros Auklet (421): the white plumes' free end is shown about 2 pixels of the card shorter than the print has it, without its last hair; the faint last dabs of the white tuft under the belly's end (about 3 pixels) are not shown; the bare paper under the belly's end, between the tuft, the stone's corner and the tail's base, ends upright at its left for about 11 pixels of the card, which shows on a dark ground only; and the gap of the slightly open bill is half clear in its inner part (about 11 by 6 pixels of the card), as the cutter's own cut leaves it

**Where a plate letters another name than its card's** ("How a name is tied", above), its record says in a note which name the plate letters and what ties it, and its credit says the same: the Red-Wattled Lapwing's (card 420) letters *Vanneau armé, de Goa*, and the plate's own file page gives it the card's scientific name (`name-tie-page`, which quotes the field New Latin name, "Vanellus indicus").

**Two plates found by the bird's name** (card 420 and card 421). Each is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for each: it quotes, under `read.name`, the words of its own file page that name the card's bird, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file pages are in `fetched.tsv` as fetched on 9 December 2026 and the renditions as fetched on 4 or 9 December 2026, each once; the table of the file's embedded data on each page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Red-Wattled Lapwing (420) | The page: New Latin name "Vanellus indicus"; category "Vanellus indicus (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: under the picture the printed caption, "Vanneau armé, de Goa.", which names the bird in French (both readings, sure); two small slips with other birds are pasted over the sheet's upper left corner, each with printed numbers, and cover the place above the frame at the left; by hand, in ink, a line above the frame at the right that points to a book, its page and its plate, and three lines on the lower margin that give older Latin names of the bird; a number in the lower right corner; no line names who drew or engraved the print. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Rhinoceros Auklet (421) | The page: New Latin name "Cerorhinca monocerata"; category "Cerorhinca monocerata (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: the sheet is a mount that carries three small prints, each on its own slip; the picture is cut from the print at the upper left, which has the printed number "404." under it; a line written by hand on that slip names a book, and a word in brackets written by hand on the mount, "(Alca)", stands over a line by hand that names the species; the other two prints have their own printed numbers, "23." and "2706_7."; no line names who drew or engraved the print. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

The Red-Wattled Lapwing's plate: the plain cut kept the print's ruled frame, two pasted slips with small birds from other prints and specks of the handwriting, showed the white of the neck's band, the breast, the belly, the wing and the tail's base see-through, and kept the mound as a block that the frame ends in straight lines; the edit lets the bird's own mask stand, which makes the white solid and takes the frame, the slips, the handwriting and the mound's block away, and it keeps a soft oval patch of the mound under the feet, whose rim is soft on every side and which ends faintly at the mound's own outline at its top and upper right.

The Rhinoceros Auklet's plate: the plain cut kept the strip of painted water under the stone, which ended in straight cuts, and a patch of the scan's paper between the two legs, and it took for paper the white of the face round the eye, the white plumes that hang from it and the cream belly; the edit lets the bird's own mask stand over the face and its plumes and, with the mask of the stone it stands on, from the breast down, which brings the white and the cream back solid in the scan's own tone and clears the water and the paper between the legs, and it lets the flat base of the stone run out softly.

### The plate that was cut on 12 December 2026 and mended on an answer of that day: card 139

One plate came into the pack on 12 December 2026, on what was answered that day: the Greater Prairie-Chicken's (card 139). It is the plate of a bird that had none. The cutter's plain cut of it was looked at on 12 December 2026, and what was answered of it that day is told with the plate, below; it then went through the three steps of "The edit", above, and the picture in the pack is the edited one, made by `plate_style.py` on 12 December 2026.

**One leaf that letters no name** (card 139, the Greater Prairie-Chicken's plate). The plate is the first of the Appendix of Mark Catesby's *The Natural History of Carolina, Florida, and the Bahama Islands*, in the edition of 1771, volume 2, a book at the Internet Archive: one grouse with two tufts of feathers at the neck, standing on a mound of earth beside a flowering plant. The leaf bears no lettering: two readings of the scan found no title, no caption, no number and no signature, only a small engraved mark in the ground. Until this plate came in, the leaf stood in this guide's list of the leaves that were not taken, for its name; that item now says that the leaf is in the pack. It was answered on 12 December 2026 how a name is tied where the plate letters none: the record carries the note `name-tie-unlettered` and quotes, from the volume's own text as a machine read it, the heading of the bird's account on the page that faces the plate and the line of the volume's catalogue of Linnaean names that sets Tetrao Cupido beside that heading; the page of Wikispecies for Tympanuchus cupido gives Tetrao cupido as the name the species was first described under. The cutter's plain cut ended the mound in straight lines at the bottom and at both sides, kept the plant beside the bird, and took pale parts of the breast for paper. It was answered on 12 December 2026 that the plate comes in with its lower end cut in the shape of an ellipse, and that cutting the plant away was worth trying. The edit does both: the plant and the dark soil round it are taken away, the bird stands by its own mask, with the breast solid in the scan's own colours, and the earth under its feet is kept inside an oval that fades to nothing all round; the plate's row of the table of edited plates says what was done and names the small things that stay. The record of the book gives the year of this edition, "1771", and names "Catesby, Mark, 1683-1749" as its creator: the plate stands on the ground `printed-by-1849`, which asks for no year of death, and the credit names Mark Catesby, whom the volume's title leaf names; the leaf itself names nobody.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Greater Prairie-Chicken (139) | The record of the book: creator "Catesby, Mark, 1683-1749"; date "1771"; the credit is Mark Catesby · The Natural History of Carolina, Florida, and the Bahama Islands · 1771. The print: the leaf has no title, no caption, no number and no signature, as both readings found; one small engraved mark of two curves set back to back stands in the ground beside the bird's left foot, and the same mark again, larger and faint, in the dark ground at the lower left: neither a word nor a number. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

### The leaf of a book that was cut on 12 December 2026: card 238

One more bird that had no plate has one whose picture was cut on 12 December 2026: from a leaf of a book at the Internet Archive ("A plate from a book at the Internet Archive", above). It went through the three steps of "The edit", above, before it came in.

**The leaf of a book at the Internet Archive.** The leaf's picture is in `fetched.tsv` as it was fetched on 12 December 2026, once, from the file server the book's record names; the record of the book and the text of its scan are rows the table had already (*Reports of Explorations and Surveys*). The record quotes under `read.name` what the plate prints, as it was read on the leaf's picture, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter. The plate prints neither name of its card: the record quotes the words of a text of the fetch table that tie the plate to the card's bird, the plate's row below says which, and its line under `species` in `decisions.json` tells the steps. The Vaux's Swift's leaf has two figures of two kinds of bird, and its picture was cut from a box around the upper one (`box`, in pixels of the page), with the cutter's own numbers; the table of the books' cuts, above, has its row. The picture the record pins was cut by `cut-plate.py` on 12 December 2026; it was edited after the cut, and its picture was made by `plate_style.py` on the same day.

| plate | what the source gives and the print is lettered with | what became of the cut |
|---|---|---|
| Vaux's Swift (238) | The leaf: [n628](https://archive.org/details/reportsofexplora10unit/page/n628/mode/1up); the credit is artist not named · Reports of Explorations and Surveys · 1858–1859. The print: above the ruled frame, at the left, the line of the survey, whose letters both readings give and two of whose points are not settled, and at the right "Birds", one long rule and "Plate XVIII"; nothing under the frame and nothing inside it: no name of a bird, no number of a figure, no line of a maker. The tie: the plate letters no name of a bird; the volume's list of illustrations gives Plate XVIII, Fig. 2, as Chaetura vauxii, Dekay, and calls it the upper figure (quoted under read.name from the text of the scan, as a machine read it): the card's scientific name, Chaetura vauxi, in another spelling of the species word. | edited after the cut: the plain cut took the white throat and breast for paper, so that the ground showed through the bird, and it ended the branch the bird clings to in a straight line at the left and at the bottom: the bird and the branch stand by their own masks inside two boxes, a small one under a large one, round the head, the chin, the throat and the breast, and the branch's two cut ends fade, the upper one over 16 pixels of the card and not 28, because the two upper claws lie 13 pixels of the card from that end and at 28 the branch under them was half clear; everywhere else the picture is the cutter's own cut; the sheet's second bird, a larger swift on a rock below, is not in the picture |

### The plates that came in after the answers of 12 December 2026: cards 403, 407, 414 and 427

Four plates came into the pack on 12 December 2026 and 13 December 2026, after it was answered on 12 December 2026, for the plates that were shown then, what makes a plate fit to be shown ("A plate that comes in so later goes the same way", above); these were held to those answers: the Indian Peafowl's (card 403), the Little Grebe's (card 407), the Plumbeous Redstart's (card 414) and the Sarus Crane's (card 427).

**One of the four is held back.** The Sarus Crane's plate (card 427) has its record, its mask and its rows here, and is held back to be looked at again (its line under `held` in `decisions.json`): the page of the plate's file gives the date between 1871 and 1881 and names volume 9 of the work and plate 707. The year of that volume was read on no fetched page, and it may be later than those years, so the year in the credit and the ground that rests on it are not shown to be true of this plate. While a plate is held back its picture is not in the pack, its card keeps its silhouette and no credit of it is shown: what this section says of this plate's credit and of its fault that stays is what holds once it is in the pack.

**Four plates with a fault that stays.** Each went through the three steps of "The edit", above, and the last look at it named something small that was not mended. It was answered on 12 December 2026, for the plates that were shown then, that a plate with a small fault of these kinds is shown as it is where its bird is whole; these four were held to that answer, and the three that are in the pack are shown as they are. Each plate's row of the table of edited plates ("The edit", above) says what was done and names the fault:

- the Indian Peafowl (403): the hair-fine barb ends of the train's fringe beside the cock's legs are trimmed (hairs under half a pixel of the card wide, at most 4 pixels from the kept edge), the scan's paper stays in two closed gaps between the faint leaves (about 5 by 5 and 5 by 7 pixels of the card), the wash under the fern ends at about a third of full opacity over 15 pixels, soft to the eye, the bough's right spike lacks its pale tip (10 pixels, with a loose half-clear piece of 6 beside it), and crumbs of one to three pixels stay: loose barb ends under the train's edge, a bridge of paper tone between the bough's left tip and the train, a faint streak under the hen's belly, the rest of a faint leaf, dashes of a tendril and of a stem, and faded specks of the wash right of the bough's foot
- the Little Grebe (407): a triangle of paper between the sitting bird's breast, the reeds' foot and the water stays about four fifths opaque (12 by 7 pixels of the card), a bit of paper stays in the reeds' foot (6 by 7 pixels), slivers of paper stay between the tuft's blades (2 pixels wide, up to 25 long), the pale wedge at the sitting bird's tail end is as the cut has it (10 by 5 pixels), one pale pixel stands at the sitting bird's bill tip, the bank's own lobed outline at its lower left end stays faintly visible where it ends (over about 14 pixels of the card), and the outermost tips of the tuft's blades, 4 pixels of the card, are not in the picture
- the Plumbeous Redstart (414): the hair-fine bristles at the upper bird's bill are not in the picture (under one pixel of the card thick, up to 10 long), a pinhole of 2 by 2 pixels stands at the tip of the upper bird's hind claw, a slit and a nick of 3 by 3 pixels each in the fading sand beside the lower bird's wing tip, a notch of 2 by 3 pixels between the sand's top and the upper bird's left leg, the mound's top rim runs level for 11 pixels at its left end, where it fades, and a pale rim of the wash, one pixel tall, lies on the sand's top between the legs
- the Sarus Crane (427): the bill's dark lower contour line is not in the picture (about 19 pixels of the card long and half a pixel thick; the bill keeps its shape and its tip), the short bristles at the nape and under the chin end at the mask's outline (up to 3 pixels of the card), the hair tip of the drooping plume and the last half pixel of the left hind claw are not held, a tooth of about 3 by 2 pixels stands in the underside's outline, a pale rim about one pixel wide runs along the back and the breast (seen on dark only), and a red pebble of the drawn ground shows half faded in the upper rim of the patch (about 15 by 6 pixels)

**Where a plate letters another name than its card's** ("How a name is tied", above), its record says in a note which name the plate letters and what ties it, and its credit says the same: the Little Grebe's (card 407) letters *Colymbus minor*, and the plate's own file page gives it the card's scientific name (`name-tie-page`, which quotes the field Notes, "Modern scientific name of bird depicted: Tachybaptus ruficollis (Pallas, 1764)"); the Plumbeous Redstart's (card 414) letters *Ruticilla fuliginosa*, and only a category of its file page ties it to the card's bird (`name-tie-category`, which quotes the category "Phoenicurus fuliginosus"); the Sarus Crane's (card 427) letters *Grus antigone*, and the plate's own file page gives it the card's scientific name (`name-tie-page`, which quotes the field Flickr tags, "taxonomy:binomial Antigone antigone taxonomy:common Sarus crane").

**One plate found by the bird's name** (card 403). It is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for it: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file page is in `fetched.tsv` as fetched on 12 December 2026 and the rendition as fetched on 12 December 2026, each once; the table of the file's embedded data on the page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Indian Peafowl (403) | The page: Description "Pavo Cristatus"; category "Pavo cristatus (illustrations)"; the credit is Joseph Wolf and J. Smit · A Monograph of the Phasianidae · 1872. The print: under the picture the name in capitals, "PAVO CRISTATUS .", the card's scientific name (both readings, sure); at the left a tiny line that names who drew the plate and put it on stone, at the right the printers' line. | edited after the cut (recut, background removed, edges softened): the table of "The edit", above, has its row |

The Indian Peafowl's plate: the plain cut ended above the end of the drawing and cut the bough's foot flat, dropped the train's two lowest feather tips, kept the page's toned paper as picture under the cock's belly and round its legs, under the tip of the bough and in the closed gaps of the creeper, and took the hen's white face and the edge of her belly for paper; the plate is cut again in a window that reaches below the drawing, with a smaller number for such gaps, which opens the creeper's gaps, and a smaller least size for a piece, which keeps the train's tips; regions clear the paper round the legs and under the bough's tip up to the outlines of the birds and the bough and take away two loose pieces of the faint leaves, four small regions make the hen's white face, flank and belly solid by her own mask, and the bough's foot fades out at the picture's lower edge, and the wash under the fern runs out softly a little above it, over 40 pixels of the card and not 28, because the fern's rim lies 9 to 15 pixels of the card above the picture's lowest point and a fade of 28 left it more than half opaque where the cut ends it.

**A file found by the bird's name whose embedded data name a holder of a copyright** (card 407, the Little Grebe's plate). The plate is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), a library's picture of a plate of *Nederlandsche Vogelen*, and had no record in the pack. The file's history lists one version. The table of the file's embedded data has the rows "Copyright holder", with "National Library of The Netherlands", and "Usage terms", with "All rights reserved": the holder they name is the library that took the picture of the plate and gave it to Wikimedia Commons, and the page marks the file as in the public domain. A row of a file's embedded data that names a holder of a copyright is about the file and holds no plate back, as was answered on 11 December 2026; the record quotes both rows as the page has them (`pageSays.embedded`, and under `read.rights` with a note on whose the rows are), and no other row of the table speaks of a copyright or of terms of use. The page names four people as the book's authors, each with the year of death, the last of them 1811, and the plate is shown on that ground (`artist`). The print is lettered "COLYMBUS, Minor.", a name the bird had before the card's; the page's notes give both names, "Latin name as mentioned in book: Colymbus Minor" and "Modern scientific name of bird depicted: Tachybaptus ruficollis (Pallas, 1764)", and the note of the record says so (the paragraph above). The plain cut kept the tall reeds behind the two birds, with bare paper of the page shut in between their blades, and ended the bank in a straight line. The reeds are taken away by the birds' own mask and the mask of the bank: both birds stay whole on the bank with its pool and the grass tuft beside the sitting bird, which stays on its water; the reeds' feet, the bank's lower edge and the tuft's outer tips fade out. What stays of small things is named in the plate's row of the table of the edited plates.

**A file found by the bird's name whose page states a licence that asks for credit, and whose lettered name a category ties** (card 414, the Plumbeous Redstart's plate). The plate is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), a library's scan of plate XV of *Lahore to Yārkand* (1873), and had no record in the pack: the guide lists it among the plates that were looked at with an earlier batch and not taken then, because a filing alone did not tie the lettered name to the card. The file's history lists one version, and the table of its embedded data has no row that speaks of a copyright or of terms of use. Its page states a licence that asks for credit, CC BY 2.0, beside a mark of the public domain; the record has a ground beside the licence (`old-publication`), as the records of the pack's other scans under CC BY 2.0 have ("A licence that asks for credit", above), and it holds the licence, the address of its text and whom the page asks to be named (Biodiversity Heritage Library), each in the page's words, and the credit names them. The print is lettered "RUTICILLA FULIGINOSA", a name the bird had before the card's; the page files the picture under a category that is the card's scientific name, *Phoenicurus fuliginosus*, and no other field of the page gives that name: the note of the record says so ("How a name is tied", above). No line of the sheet names who drew the plate; the page's tags name the draughtsman, "artist:name John Gerrard Keulemans", and the credit names him from that tag. The plain cut took the upper bird's white rump and the white base of its tail for paper, so that the tail's dark end stood apart from the body, kept a pale wash and grass stems behind the upper bird and ended the mossy mound in a ragged rim. The two birds' own mask and the mask of the mound they stand on are kept: the rump, the tail's base and the throat show whole, the wash, the stems and the specks are gone, and the mound fades to nothing at its sides and its underside, while its top ends at its own drawn outline. What stays of small things is named in the plate's row of the table of the edited plates.

**A file found by the bird's name whose page states a licence that asks for credit** (card 427, the Sarus Crane's plate). The plate is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), a library's scan of a plate of *A History of the Birds of Europe*, and had no record in the pack. The file's history lists one version, and the table of its embedded data has no row that speaks of a copyright or of terms of use. Its page states a licence that asks for credit, CC BY 2.0, beside a mark of the public domain; the record has a ground beside the licence (`old-publication`), as the records of the pack's other scans under CC BY 2.0 have ("A licence that asks for credit", above), and it holds the licence, the address of its text and whom the page asks to be named (Biodiversity Heritage Library), each in the page's words, and the credit names them. The print is lettered "SARUS CRANE" and under it "GRUS ANTIGONE", a name the bird had before the card's; the note of its record says what ties that name to the card (the paragraph above). The plain cut lost the white cap of the crown, the edge of the pale upper neck and parts of the pale plumes at the rear with the paper, and kept the painted ground with its stone, its tuft of grass and a far strip, part of a monogram and a mark of the fraction in a ragged tear. The bird's own mask now stands at the head and upper neck and from the plumes down, which makes those parts solid and takes the scene and the page's marks away, also between the legs and under the belly, and a soft patch of the ground is kept under the feet. What stays of small things is named in the plate's row of the table of the edited plates.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Little Grebe (407) | The page: Notes "Modern scientific name of bird depicted: Tachybaptus ruficollis (Pallas, 1764)"; Notes "Latin name as mentioned in book: Colymbus Minor"; the credit is Cornelius Nozeman, Christiaan Andreas Sepp, Jan Christiaan Sepp and Martinus Houttuyn · Nederlandsche Vogelen · 1770–1829. The print: above the picture, in one engraved line of open letters, "COLYMBUS, Minor." (both readings, sure); the readings found no other lettering on the scan. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Plumbeous Redstart (414) | The page: category "Phoenicurus fuliginosus"; Names "NameFound:Ruticilla fuliginosa NameConfirmed:Ruticilla fuliginosa"; the credit is John Gerrard Keulemans · Lahore to Yārkand · 1873. The print: above the picture, at the top right, "Plate XV"; under the picture, in bold capitals, "RUTICILLA FULIGINOSA", with a full point that stands a little apart (both readings, sure); no line names who drew or printed the plate. | edited after the cut (background removed): the table of "The edit", above, has its row |
| Sarus Crane (427) | The page: Flickr tags "taxonomy:binomial Antigone antigone taxonomy:common Sarus crane"; category "Grus antigone (illustrations)"; the credit is John Gerrard Keulemans · A History of the Birds of Europe · 1871–1881. The print: under the picture the title in thin capitals, "SARUS CRANE", and under it in smaller capitals "GRUS ANTIGONE", each with a full point that stands a little apart (both readings, sure); above the title a fraction, "1/6"; at the lower left a very small pale line that says who drew the plate and put it on stone, and at the lower right the printers' line, "Mintern Bros. imp." (both readings, sure); a number, "707", in the sheet's upper left corner; a monogram drawn in the picture at the lower left. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

### The plates that were cut on 12 December 2026 and came in after the answers: cards 285, 329, 338 and 342

Four plates came into the pack on 12 December 2026, after the answers this chapter tells of: the Eastern Whipbird's (card 285), the Red Wattlebird's (card 329), the Rufous-Banded Honeyeater's (card 338) and the Southern Cassowary's (card 342).

**One of the four was held back until 14 December 2026.** The Eastern Whipbird's plate (card 285) came with its record, its mask and its rows, and was held back to be looked at again: something was not known of it that no kind of note said, so that its credit could not say it ("A credit says what is not known", above). Under the bird the print letters a name of two words; the first is the genus of the card's name, and the second is read with a doubt in its first letter and is not the species word of the card's name. A kind of note that was answered on 14 December 2026 says such a thing (`name-word-unsure`), and the plate is in the pack since that day; its picture and its larger picture came then, each the file its record pins. The record has that note beside its note on the maker's line: it holds the word that was read, as both readings give it, and the words of the plate's page that give the card's scientific name, and the credit says: "The plate letters this bird Psophodes and a second word, which could not be read for certain and is not the second word of this card's scientific name; the page of this plate gives it this card's scientific name." The second word is written nowhere, in the note or in what the record quotes as read on the plate.

**Two plates found by the bird's name** (card 329 and card 342). Each is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for each: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file pages are in `fetched.tsv` as fetched on 9 December 2026 and the renditions as fetched on 9 December 2026, each once; the table of the file's embedded data on each page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Red Wattlebird (329) | The page: New Latin name "Anthochaera carunculata"; category "Anthochaera carunculata (illustrations)"; the credit is S. Stone · Iconographia Zoologica · 1789. The print: one picture on a sheet that is pasted on a mount. Under the picture the engraved title "Wattled Bee Eater." and under it a publication line that begins "London Published as the Act directs", gives the year 1789 and ends with the publisher's name, "Debrett"; between the two a very small faint line that neither reading settles; in the sheet's top right corner two lines by hand that name a voyage and a page; on the mount, by hand, "Anthochaera carunculata Lath." with a place after it, and a number in pencil, "2063". | edited after the cut (recut, background removed): the table of "The edit", above, has its row |
| Southern Cassowary (342) | The page: New Latin name "Casuarius casuarius"; category "Casuarius casuarius (illustrations)"; Old Latin name "Casuarius emeu"; the credit is Paul Louis Oudart and Charles Étienne Pierre Motte · Iconographia Zoologica · 1825–1834. The print: a print pasted on a mount. Above the picture at the right the number "Pl. 225." and over it a line by hand that names a work; under the ground a small printed line on the size, which ends "de Grandeur Naturelle"; under the picture the title "Le Casoar casqué Casuarius galeatus", at the left "P. Oudart del" and at the right a line that begins "Litho de C" and ends "Motte"; on the mount by hand "Casuarius emeu Lth. /Ceram/" and in pencil "9840". | edited after the cut (recut): the table of "The edit", above, has its row |

The Red Wattlebird's plate: the plain cut kept scan paper in two closed gaps, between the two crossing stems of the branch and between the belly, the leg and the branch, and the ground showed through the front of the breast and the lower edge of the belly; the plate is cut again with a smaller number for the holes the cutter fills, which clears both gaps, and the bird's own mask stands in two regions, over the front of the breast and over the belly above the legs, so that both are solid in the scan's own cream; a notch in the pale feathers under the base of the tail, beside the stem, stays as the cutter has it; the print letters the bird "Wattled Bee Eater.", which is not the card's name, so the record has the note `name-tie-page` ("How a name is tied", below): the field "New Latin name" of the plate's own page gives the card's scientific name, and the credit says which name the plate letters.

The Southern Cassowary's plate: the scan shows the print on its mount with the lettering round the picture, and the cut was made again inside the picture, so that the whole bird stands on its small patch of painted ground with nothing of the sheet beside it; nothing of the picture itself was taken away; under the picture the print letters the bird "Le Casoar casqué Casuarius galeatus", another name than the card's, so the record has the note `name-tie-page` ("How a name is tied", below): the field "New Latin name" of the plate's own page gives the card's scientific name, and the credit says which name the plate letters.

The Eastern Whipbird's plate (card 285) is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below): the lower one of two uncoloured pictures on a leaf of Silvester Diggles's *Companion to Gould's Handbook; or, Synopsis of the Birds of Australia*, in a scan of the Biodiversity Heritage Library that was put on Flickr under CC BY 2.0. Its page states that licence beside a mark of the public domain for the plate, and the record has a ground beside the licence (`old-publication`, on the page's date, 1877), as the records of the pack's other scans under CC BY 2.0 have ("A licence that asks for credit", above); it holds the licence, the address of its text and whom the page asks to be named (Biodiversity Heritage Library), each in the page's words, and the credit names them. The upper picture of the leaf is another bird, which the print letters "SPHENOSTOMA CRISTATA"; it is not in the cut, and the record names it under `also` (Psophodes cristatus, the name under which the page files the leaf beside the card's own), since the sheet holds it. The file page and the rendition are in `fetched.tsv` as fetched on 11 December 2026, each once; the file history lists one version, the upload, and the page has no table of embedded data. The credit names Silvester Diggles, whom the page's field "Author" names with John Gould. The print's own small signature, by the grass under the bird, says who put the picture on stone, and of it two readings give only the word "Lith" alike, so the record holds the note `maker-unsure` ("A credit says what is not known", above). Under the bird the print letters a name that begins "PSOPHODES", the card's genus, and whose second word both readings leave in doubt in its first letter; it is not the card's species word. What ties the plate to the card is its page: the field "Flickr tags" ends "Psophodes crepitans Psophodes olivaceus", and the page files the leaf under the category "Psophodes olivaceus (illustrations)"; the record quotes both under `read.name`. The plate went through the three steps of "The edit" (above) before it came in: the cut is made again on the same box as a whole, so that the tail's end and the crest are not cut off, and the bird's own mask stands over the pale parts that the cutter took for paper (the cheek patch, the place between eye and bill, the bars of the flank, the lower breast and belly, the outer vane of the lowest tail feather and a streak at the tail's base), which show in the scan's own cream.

The Rufous-Banded Honeyeater's plate (card 338) comes from a leaf of a book at the Internet Archive: leaf n215 of the scan of John Gould's *The Birds of Australia*, "v.4 (1848)" by the record of the book, from Smithsonian Libraries, a volume that the pack had three plates from already ("A plate from a book at the Internet Archive", above). The leaf's picture is in `fetched.tsv` as it was fetched on 4 December 2026, and the record of the book and the text of its scan are the `book` rows that the table had. The print is lettered "ENTOMOPHILA ALBOGULARIS: Gould.", the species word of the card's name under another genus, so the plate has a line under `species` in `decisions.json` that says what ties it to the card's bird: the account of the plate in the same volume gives the first description of that name by its journal, its part and its page, and the page that Wikispecies has for the card's species, which volunteers write, cites the same; the record quotes both under `read.name`, and the page of Wikispecies comes with the plate as a `species` row, fetched on 12 December 2026. The plate went through the three steps of "The edit" (above) before it came in: the cut was made again; the picture keeps the perched bird, its branch with the leaves, and the nest that hangs from the branch with the second bird at it, and leaves out a spray of leaves that neither bird touches; where the edit clears the tinted paper, in the gaps between the leaves, the twigs and the nest and round the perched bird's white parts, two masks of the scan, of the bird and of the perch, say what stays; the birds, the branch, its leaves and the nest are the scan's own pixels.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Eastern Whipbird (285) | The page: Flickr tags "Coach Whip Bird Eastern Whipbird Psophodes crepitans Psophodes olivaceus"; category "Psophodes olivaceus (illustrations)"; the credit is Silvester Diggles · Companion to Gould's Handbook; or, Synopsis of the Birds of Australia · 1877. The print: one leaf with two uncoloured pictures, one bird above the other, each with a name in capitals and a small line under it. Under the upper bird "SPHENOSTOMA CRISTATA" and "Crested wedge bill"; under the lower bird, the one that is cut, a name that begins "PSOPHODES" and whose second word is read with a doubt on its first letter, and under it a faint small line that cannot be read; in the lower picture, by the grass, a small signature of two lines, the second of which begins "Lith". | edited after the cut (recut, background removed): the table of "The edit", above, has its row |
| Rufous-Banded Honeyeater (338) | The record of the book: creator "Gould, John, 1804-1881"; date "1840"; volume "v.4 (1848)"; the credit is John Gould and Henry Constantine Richter · The Birds of Australia · 1848. The print: a page of a book with one picture. Under the picture the title "ENTOMOPHILA ALBOGULARIS: Gould.", at the lower left "J. Gould and H.C. Richter del et lith" and at the lower right "C. Hullmandel Imp."; the letterpress of the leaf's other side shows through faintly. | edited after the cut (recut, background removed, edges softened): the table of "The edit", above, has its row |

### The plates that came in on 13 December 2026: cards 335, 457, 500 and 571

Four plates came into the pack on 13 December 2026: the Royal Spoonbill's (card 335), the Giant Fish Owl's (card 457), the Common Crane's (card 500) and the Whooper Swan's (card 571). Each of the four was made and looked at before that day and was not taken then, for something outside its picture that the lists of what was not taken, above, and the list of the plates that were held back said; none of those things keeps a plate out any more, and each of the four comes in as it was made. Each went through the three steps of "The edit" (above) before it came in, each has the larger picture of its edit, which was looked at with it, and each plate's row of the table of edited plates says what was done and what its last look let stand.

**Two plates of *Nederlandsche Vogelen* whose files' embedded data name a holder of a copyright** (card 500 and card 571). Each is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), a library's picture of a plate of the book. The table of each file's embedded data names the library that gave the picture as the holder of a copyright: the Common Crane's has the rows "Copyright holder", with "Koninklijke Bibliotheek Den Haag Nederland", "Online copyright statement", with "www.kb.nl", "Usage terms", with "all rights reserved", and "Copyright status", with "Copyrighted"; the Whooper Swan's has the row "Copyright holder", with the same words, and no other row that speaks of a copyright. Such a row is about the file and holds no plate back, as was answered on 11 December 2026 ("Four answers of 11 December 2026", above): each record quotes its rows as the page has them (`pageSays.embedded`), and each page marks the file as in the public domain. Each page names four people as the book's authors, each with the year of death, the last of them 1811, and both plates are shown on that ground (`artist`). The Common Crane's record is the one the pack had: the file is one of the twenty that came first, it was held back from the start for those rows, and its line under `held` in `decisions.json` is gone; its file page and its rendition are the rows `fetched.tsv` had of them, of 4 December 2026. The Whooper Swan's file page is in `fetched.tsv` as fetched on 9 December 2026 and its rendition as fetched on 4 December 2026, each once, and its file history lists one version. The Common Crane's print is lettered "GRUS CINEREA." above the bird, and the Whooper Swan's "ANAS CYGNUS." with "TAB. I." beside it (each read on the scan on 13 December 2026, in one reading): each is a name the bird had before the card's. Each page's field Notes gives the card's scientific name ("Modern scientific name of bird depicted: Grus grus (Linnaeus, 1758)" and "Modern scientific name of bird depicted: Cygnus cygnus (Linnaeus, 1758)"), which the record quotes under `read.name`; neither record has a note on the name, as the records of the book's plates that came before such notes have none, so neither credit says which name the print letters. Neither print letters who made it.

**One file found by the bird's name whose page gives an older name alone** (card 457). The Giant Fish Owl's plate is a lithograph by John Gerrard Keulemans from *The Ibis* of 1884, a file of Wikimedia Commons. Its page gives the bird the name "Bubo blakistoni", in its description and in its one category of a species, and the print is lettered "BUBO BLAKISTONI."; the card has *Ketupa blakistoni*. The record has the note `name-tie-list` ("How a name is tied", above): the page that Wikispecies has for the card's bird, which volunteers write, lists the name the plate letters (it is headed "Bubo blakistoni Seebohm, 1884" and has the card's name under its synonymy), and the credit says which name the plate letters and what ties it. The note holds the two readings of the lettering, which agree letter for letter, and the words of Wikispecies that the record quoted already; nothing was read anew for it. The page of Wikispecies comes with the plate as a `species` row, fetched on 12 December 2026, and the plate's line under `species` in `decisions.json` says the same of the tie in words. The file page is in `fetched.tsv` as fetched on 11 December 2026 and the rendition as fetched on 4 December 2026, each once; the file history lists one version, and the table of the file's embedded data has no row that speaks of a copyright. The edit is a fade of the ground's lower edge and nothing else.

**A leaf of a book whose birds the cutter could not take out of their painted scene** (card 335). The Royal Spoonbill's plate is leaf n207 of the scan of John Gould's *The Birds of Australia*, "v.6 (1848)" by the record of the book, from Smithsonian Libraries, a book at the Internet Archive. The list of painted scenes had the leaf as `skipped`, because the shaded white of the two birds goes with the painted sky; its row now says `in`, with its batch, as the row of a plate whose scene an edit took away does ("Painted scenes", above): the record has that edit, whose operation keeps the birds' mask, and does not say `scene`. The print is lettered "PLATALEA REGIA: Gould.", the card's own scientific name. At the lower right stands the printer's small line, and no line that names who drew the plate can be read at the lower left of the scan, so the credit says "artist not named" and the plate stands on its year (`printed-by-1849`), as the Lesser Frigatebird's plate of the same book does (card 304). The leaf's picture is in `fetched.tsv` as fetched on 12 December 2026, and the record of the volume as a `book` row of that day. A file of Wikimedia Commons of the same bird was looked at with an earlier batch and is not this plate ("More plates of 10 December 2026", above): it is not in the pack.

| plate | what the page or the record of the book gives, and what the print is lettered with | what became of the cut |
|---|---|---|
| Royal Spoonbill (335) | The record of the book: creator "Gould, John, 1804-1881"; date "1840"; volume "v.6 (1848)"; the credit is artist not named · The Birds of Australia · 1848. The print: a page of a book with one upright picture, two white spoonbills before a painted scene. Under the picture the title "PLATALEA REGIA: Gould." (both readings; the point that ends it is faint); at the lower right a small faint line of the printer's, whose weak letters the two readings do not give alike; at the lower left no line can be read on the scan. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Giant Fish Owl (457) | The page: Description "Bubo blakistoni"; category "Bubo blakistoni"; Author "J G Keulemans"; Source "Ibis 1884"; the credit is John Gerrard Keulemans · Ibis · 1884. The print: one picture, an owl on mossy ground with its prey under one foot. Under the picture, in the middle, "BUBO BLAKISTONI." (both readings, sure); at the left "J.G.Keulemans lith" (both readings, sure), and at the right the printer's line, which both readings give as a name that ends "anhart" and the word "imp", with a doubt in its first letter and in its last point; in the picture, at the foot of a tuft of grass, a small knot of strokes that neither reading makes a letter of. | edited after the cut (edges softened): the table of "The edit", above, has its row |
| Common Crane (500) | The page: Notes "Modern scientific name of bird depicted: Grus grus (Linnaeus, 1758)"; the credit is Cornelius Nozeman, Christiaan Andreas Sepp, Jan Christiaan Sepp and Martinus Houttuyn · Nederlandsche Vogelen · 1770–1829. The print: one bird on a patch of sand and turf. Above the bird, in open capitals, "GRUS CINEREA." (one reading, of 13 December 2026); nothing is lettered under the picture. | edited after the cut (recut, edges softened): the table of "The edit", above, has its row |
| Whooper Swan (571) | The page: Notes "Modern scientific name of bird depicted: Cygnus cygnus (Linnaeus, 1758)"; category "Cygnus cygnus (illustrations)"; the credit is Cornelius Nozeman, Christiaan Andreas Sepp and others · Nederlandsche Vogelen · 1770–1829. The print: one bird on a turf. At the top right, in open capitals, "ANAS CYGNUS." and beside it "TAB. I." (one reading, of 13 December 2026); nothing is lettered under the picture. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

The pictures: the Whooper Swan's was cut on 10 December 2026, and the Giant Fish Owl's and the Royal Spoonbill's on 12 December 2026; the Common Crane's plain cut is of 5 December 2026, and its edit, which cuts the plate again, of 11 December 2026.

### The plates whose source states no rights that came in on 13 December 2026: cards 16 and 700

Two plates came into the pack on 13 December 2026, each a leaf of a book at the Internet Archive whose record has no field that speaks of rights: the Ash-Throated Flycatcher's (card 16) and the Verdin's (card 700). Until that day the pack took such a plate only where the year of its ground was read on the plate itself. Since it was answered on 13 December 2026 that the year may also be quoted from a field of the record of the plate's own scanned volume, where no line read on the plate holds a later year ("What a ground can have beside it", above), each of the two stands on the year of its volume, and its credit says "The source states no rights in its record of the book.". Each went through the three steps of "The edit" (above) before it came in and has the larger picture of its edit, which was looked at with it; each plate's row of the table of edited plates says what was done and what its last look let stand.

**A leaf of a journal whose print bears an earlier year under the signature** (card 16). The Ash-Throated Flycatcher's plate is leaf n21 of the scan of *Bird-Lore*, "v. 11 (1909)" by the record of the book, from Smithsonian Libraries. The record of the book says nothing of rights (`pageSays.rights`: `"none"`), so the plate stands on its year and its place (`us-before-1929`): the year, 1909, is quoted under `read.date` from the record's field "volume", and the place under `read.publishedIn` from its field "publisher", "New York City : Macmillan Co.". The print itself bears a year: "- 1908 -" under the painter's brush signature, the year the picture was signed, which the record quotes as read on the plate (both readings give it); it is not later than the volume's. The sheet shows four birds of four kinds, each with a figure beside it, over a legend of four lines; the card's bird is the third, "3. ASH-THROATED FLYCATCHER", and the cut is made from a box round it. The credit names Bruce Horsfall, whose signature the print bears; no fetched page gives his years, and the ground does not rest on them. The leaf's picture and the record of the volume are in `fetched.tsv` as fetched on 12 December 2026, each once. A file of Wikimedia Commons of the same sheet was looked at with an earlier batch ("The plates that were cut on 12 December 2026: cards 465, 612 and 708", above) and is not in the pack.

**One plate with a fault that stays.** The Ash-Throated Flycatcher's plate went through the three steps of "The edit", above, and the last look at it named something small that was not mended. It was answered on 12 December 2026, for the plates that were shown then, that a plate with a small fault of these kinds is shown as it is where its bird is whole; this plate was shown then and is shown as it is. Its row of the table of edited plates ("The edit", above) says what was done and names the fault:

- the Ash-Throated Flycatcher (16): under the faded end of the branch a rounded shape stays that may be the branch's thick end or the top of the next figure; flecks stay at the belly's edge, a pale twig stub at the back and a bit of paper in the twig's loop

**A leaf of a report whose plate prints no year and names nobody** (card 700). The Verdin's plate is the second of three figures on leaf n814 of the scan of the *Report on the United States and Mexican Boundary Survey*, "v.2" by the record of the book, from Boston Public Library. The record of the book says nothing of rights; it dates the volume 1857 (its field "date", quoted under `read.date`) and gives Washington as its publisher's place (`read.publishedIn`), and the plate, which prints no year, stands on them (`us-before-1929`). No line of the sheet names who drew the plate or put it on stone, and the credit says "artist not named". The figure is lettered "ÆGITHALUS FLAVICEPS", a name the bird had before the card's, *Auriparus flaviceps*. The record has the note `name-tie-list` ("How a name is tied", above): the page that Wikispecies has for the card's bird, which volunteers write, lists that name as the one the species was first described under ("Ægithalus flaviceps (protonym)"), and the credit says which name the plate letters and what ties it. The note holds the two readings of the lettering, which give the name alike, and the words of Wikispecies that the record quoted already; nothing was read anew for it. The plate's line under `species` in `decisions.json` says the same of the tie in words, and that the volume's own lists give the figure under another genus, as *Paroides flaviceps*. The sheet's two other birds stand on twigs of their own and are not in the cut. The leaf's picture, the record of the volume, the text of its scan and the page of Wikispecies are in `fetched.tsv` as fetched on 12 December 2026, each once. A file of Wikimedia Commons of the same bird was looked at with an earlier batch ("The plates that were cut on 12 December 2026: cards 465, 612 and 708", above) and is not in the pack.

| plate | what the record of the book gives and the print is lettered with | what became of the cut |
|---|---|---|
| Ash-Throated Flycatcher (16) | The leaf: [n21](https://archive.org/details/birdlore111909nati/page/n21/mode/1up); the credit is Bruce Horsfall · Bird lore · 1909. The print: in the picture the figures "1", "2", "3" and "4" beside its four birds, and at the lower right the painter's brush signature, whose fourth letter both readings give as drawn like an E and read C, with "- 1908 -" under it; under the picture a legend of four lines, the third "3. ASH-THROATED FLYCATCHER". | edited after the cut (edges softened): the table of "The edit", above, has its row |
| Verdin (700) | The leaf: [n814](https://archive.org/details/reportonunitedst02unit/page/n814/mode/1up); the credit is artist not named · Report on the United States and Mexican Boundary Survey · 1857. The print: at the head a line that names the survey, in which both readings doubt one letter, then "BIRDS" and the plate's number, "Pl. XV."; beside the three figures "Fig.1.", "Fig. 2." and "Fig. 3."; under them one line of three names, the second "ÆGITHALUS FLAVICEPS" with a "2." before it (both readings, sure). No line names who drew the plate or put it on stone. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

### The print that became the Laughing Kookaburra's plate on 13 December 2026: card 303

The Laughing Kookaburra's plate (card 303) is another file since 13 December 2026, by the way of "A card whose plate became another file" (above). The card's plate of the first import was an illustration from *The Zoological Miscellany* of 1815, a file of Wikimedia Commons that was held back because it was changed after the scan was made: its page says "Cropped and colour-corrected from BHL original" in the field "Other versions". Its credit would also have named the one the page's Author field gives, where the print's own small line names another, whose name could not be read on that file. That file is under `drop` in `decisions.json` now, with the reason that is true today; its two rows left the fetch table with its record; the card left the list of the files whose page says that they were changed; and the line the first import had for the card is kept in the test (`LEFT_THE_FIRST_IMPORT` in `test/plates.test.mjs`), where the first import's list, its hash and its counts were renewed for this card alone.

**The print.** The card's plate is plate 663 of the *Planches enluminées d'histoire naturelle*, of 1765 to 1783, a file of Wikimedia Commons whose file history lists one version, the upload; `again` in `decisions.json` says which print is the card's. Its file page and its rendition are in `fetched.tsv` as they were fetched on 11 and on 9 December 2026, each once. The print is one picture in a ruled yellow frame, a kingfisher on a cut stump with two twigs. Above the frame it is lettered "663.", under the frame "Martin-pêcheur, de la Nouvelle Guinée.", and in the frame's lower band, small, at the left, one name: both readings of the scan give the eight letters of "Martinet" and leave open whether the first is a capital. The page's Author field says "François-Nicolas Martinet (c. 1760-1800) engraved the print", and the credit names him, the one the print letters. The print letters no Latin name: the description of its own page gives *Dacelo novaeguineae*, the card's scientific name, and the record says so in a note (`name-tie-page`, "How a name is tied", above), so the credit says "The plate letters this bird Martin-pêcheur, de la Nouvelle Guinée, and the page of this plate gives it this card's scientific name." The plate stands on the ground `before-1870`, with the years the page's Date field gives, "1765-1783 (probably before 1780)".

**The picture** was made on 12 December 2026 and went through the three steps of "The edit" (above). The plain cut kept the print's ruled frame with the printed number above it and the small printed name on its lower band, and took the insides of the tail's white tips for paper, so that the ground showed through them. The edit takes the frame away with the number and the name, keeps the tips of the tail, which lie over the frame's left band, by the bird's own mask, lets the stump's end at the bottom and the two twigs' ends at the right, which the frame cut straight, fade out, and lets the bird's own mask stand in the tail's tips, so that they are solid in the paper's own tone. A first edit had left the tips see-through and was sent back once; this is the mend. The record's `why` said that the drawn rims of the tips stay as the cut has them; under the bottom fade a stretch of the lower-left tip's rim is fainter than the plain cut has it, and the record says so since the plate came in, with the measure: at scan 199 to 230 across and 1050 to 1082 down, 284 of the 1,056 pixels are clear in the picture and 266 in the plain cut, 512 solid against 462. The plate's row of the table of edited plates names what stays and the width of the bottom fade, 18 pixels of the card. The plate has the larger picture of its edit, which was looked at with it on white, on dark and on red, beside the scan.

### The plate whose name is tied through an older name, in the pack since 13 December 2026: card 662

One plate came into the pack on 13 December 2026 after two things were answered on that day: that the second step of an older name may rest on the page Wikispecies has for the card's bird ("The plates found by the bird's name", below), and that a credit says what the tie of a name rests on (`name-tie-older`, under "How a name is tied", above). It is the Red-Breasted Meadowlark's (card 662), a file of Wikimedia Commons that the search by the bird's name found ("How they were found", above). It was looked at with the plates of 9 December 2026 and was not taken then, because nothing that the pack took tied its name to the card's ("The plates that came on 9 December 2026", above).

**The print and its names.** The print is a sheet of the collection Iconographia Zoologica; its file page and its rendition are in `fetched.tsv` as they were fetched on 9 and on 4 December 2026, each once. Under the picture it is lettered "Le Troupiale noir et rouge, Agelaius militaris.", with a small line at the left, of which both readings of the scan give "Oudart del", and one at the right, of which both give "Lith", "de G" and "Engelmann"; the mount it is pasted on is written by hand "Leïstes militaris L". The file's page gives the print's New Latin name as "Sturnella militaris" and files it under the category "Sturnella militaris"; its Old Latin name there is "Leïstes militaris". The card's scientific name, Leistes militaris, is nowhere on the page, and the name the print letters, Agelaius militaris, is not there either.

**What the tie rests on.** It has two steps, and the plate's line under `species` in `decisions.json` tells both. That the print shows the bird its page names rests on the file's page. That the page's name is an earlier name of the card's bird rests on Wikispecies, which volunteers write: the page it has for Leistes militaris, a `species` row of `fetched.tsv` as it was fetched on 11 December 2026, has under its synonyms "Sturnella militaris (Linnaeus, 1758)", and the same list ends with the line "see discussion re Leistes defilippii sometimes called S. militaris." The record quotes both under `read.name` and in its note. The name the print itself letters is in no list that was read: that it is a name of the same bird is a judgement, which rests on its species word and on the page's word for this print. The entry that `scripts/species/wikidata.json` has for the card's species has no title of an article, so no name lettered on the print could be held to it.

**What the credit says.** The credit names Paul Louis Oudart and Godefroy Engelmann the Elder, the two the print letters as its makers, each with the year of death the page's Artist field gives (1860 and 1839). It gives the name the print letters, "The plate names this bird Agelaius militaris.", and after it the sentence of the record's note, in the wording for a note that names another bird: "The page of this plate names it Sturnella militaris, which Wikispecies, which volunteers write, lists for this card's bird and says was also used for another bird, Leistes defilippii." It does not say that the print's own name was found in a list.

**The picture** was cut on 12 December 2026 and went through the three steps of "The edit" (above). The plain cut kept paper of the scan in the closed gap between the stump and its side twig, and a brown stain of the page that touches the bird's leg. It was cut again with a smaller size for a gap, which opens that one, and in a small region round the stain only the bird's mask is kept, which takes the stain away. Two small things stay, and the plate's row of the table of edited plates names both: the faintest tips of the thin twig on the stump are not kept, as in the plain cut, and a faint see-through spot stays in the pale wood of the branch's broken end, as the plain cut had it. The plate had no painted scene.

### The plate that keeps its scene inside an oval: card 208

One more bird that had no plate has one: the Ring-Billed Gull (card 208), from a file of Wikimedia Commons that is not of the first import and was found by the bird's name. The cutter's plain cut was looked at on 12 December 2026, and it was answered that day that the throat be mended and that the scene's edges be an ellipse. The plate then went through the three steps of "The edit", above, and the picture in the pack is the edited one.

**The file of Wikimedia Commons.** The plate is a print of John James Audubon's *The Birds of America*: two gulls, an adult and a young bird, on a bank with two shells before a grey sky. Its file page and its scan, the rendition 960 pixels wide, are in `fetched.tsv` as they were fetched on 11 December 2026, one row each. The record quotes under `read.name` the words of its page that give the card's scientific name, the category the page files the print under; it has a `grade` and none of the survey's readings. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter.

**The print letters another name than the card's.** It is lettered Larus canus, and the card's bird is Larus delawarensis. The record has a note of the kind `name-tie-category` ("How a name is tied", above), which quotes the category the file's page files the print under, "Larus delawarensis (illustrations)", and nothing else: the credit says that the plate's page files it under the card's bird.

**Two small lines of the print could not be read on the scan.** Under the picture's two lower corners the print has one small line each, where such a print names its makers. Both were looked at on the scan the plate was cut from, the rendition 960 pixels wide, and neither of two readings of that scan, made apart, reads a word of either line for certain. The record has a second note, of the kind `maker-line-unread` ("A credit says what is not known", above), which says where the two lines stand and what each of the two readings made of them, with no name, and quotes the Author field of the file's page, "John James Audubon (1785–1851)", for the one the credit names: the credit says "The print's small lettering where a print names its maker could not be read, so the credit names the author its page gives." No larger rendition of the file was read, nor the file itself, so whether the two lines are readable on a larger rendition is not known.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Ring-Billed Gull (208) | The page: Author "John James Audubon (1785–1851)"; Date "between 1827 and 1838"; Source "University of Pittsburgh"; category "Larus delawarensis (illustrations)"; the credit is John James Audubon · The Birds of America · 1827–1838. The print: above the picture "PLATE CCXII" and a part number; under it the name in English, "Common Gull", and in Latin, "LARUS CANUS", with a word for each bird, "Adult" and "Young"; under the picture's two lower corners one line each in very small type, where such a print names its makers: neither of two readings of the scan, made apart, reads a word of either line for certain. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

**The scene stays inside an oval.** Both gulls stand on the bank. By rule 3 of the style's rules ([style/RULES.md](style/RULES.md)) a scene that must stay stays inside one ellipse. The shell that lies on the bank between the birds reaches lower than the lowest claw, so a patch of ground no taller than a quarter of the birds' height either cuts the shell or leaves the adult's feet in the air: the bank stays inside a ground of the kind `oval`, the record's one ground, and the tool's `ground` check holds it in the way rule 3 gives for an oval. The scene's edge is an ellipse that is solid in its middle and fades to nothing all round, the bottom too. The plate's row of the table of edited plates says what was done: the plain cut kept the painted scene as a hard square, a grey sky behind the two gulls and a bank with two shells under their feet, and took the adult's pale breast for paper, so that the ground showed through the bird: the sky is taken away round both birds and between them, and the shell at the scene's right edge goes with it, because it reaches to the scene's straight edge; the bank stays under the four feet inside an oval that is solid in its middle and fades to nothing all round, with the shell that lies on it between the birds, and the adult's breast is solid again from the bird's own mask in the scan's own colours; the young bird's right toes stand at the oval's right rim, where the ground has nearly faded, and a faint strip of sky stays inside the oval's upper rim.

A look by eyes that had not made the plate passed it on 12 December 2026 and let pass what the row above names, and one thing more: the foot of the kept shell fades with the oval's rim.

**The day of the cut is not on record.** Nothing that came with the plate names the day on which the cutter made its picture. That picture is cut from the rendition, which was fetched on 11 December 2026, and it was there before the edit that this look passed on 12 December 2026: it was made by 12 December 2026, and the lists that name the plates by the day of their cut name this one so.

### The plate that keeps its scene inside an oval: card 210

One more bird that had no plate has one: the Roseate Spoonbill (card 210), from a file of Wikimedia Commons that is not of the first import and was found by the bird's name. The cutter's plain cut was looked at on 12 December 2026, and it was answered that day that the background be an ellipse round the bird, and that the green grass behind it be cut away if that is possible. The plate then went through the three steps of "The edit", above, and the picture in the pack is the edited one.

**The file of Wikimedia Commons.** The plate is a print of John James Audubon's *The Birds of America*: one spoonbill on a bank, before grass, water, a far shore and sky. Its file page and its scan, the rendition 960 pixels wide, are in `fetched.tsv` as they were fetched on 11 December 2026, one row each. The record quotes under `read.name` the words of its page that give the card's scientific name, the category the page files the print under; it has a `grade` and none of the survey's readings. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter.

**Two small lines of the print could not be read on the scan.** Under the picture's two lower corners the print has one small line each, where such a print names its makers. Both were looked at on the scan the plate was cut from, the rendition 960 pixels wide, and neither of two readings of that scan, made apart, reads a word of either line for certain. The record has a note of the kind `maker-line-unread` ("A credit says what is not known", above), which says where the two lines stand and what each of the two readings made of them, with no name, and quotes the Author field of the file's page, "John James Audubon (1785–1851)", for the one the credit names: the credit says "The print's small lettering where a print names its maker could not be read, so the credit names the author its page gives." No larger rendition of the file was read, nor the file itself, so whether the two lines are readable on a larger rendition is not known.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Roseate Spoonbill (210) | The page: Author "John James Audubon (1785–1851)"; Date "between 1827 and 1838"; Source "University of Pittsburgh"; category "Platalea ajaja (illustrations)"; the credit is John James Audubon · The Birds of America · 1827–1838. The print: above the picture "PLATE CCCXXI"; under it the name in English, "Roseate Spoonbill", with a name in Latin and a line on the bird's sex and age that were not read for certain; under the picture's two lower corners one line each in very small type, where such a print names its makers: neither of two readings of the scan, made apart, reads a word of either line for certain. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

**The scene stays inside an oval.** The bird stands on the bank. By rule 3 of the style's rules ([style/RULES.md](style/RULES.md)) a scene that must stay stays inside one ellipse. The bank has to show under both feet, and the feet alone reach lower than a quarter of the bird's height, which is the most a patch of ground may be: the bank stays inside a ground of the kind `oval`, the record's one ground, and the tool's `ground` check holds it in the way rule 3 gives for an oval. The scene's edge is an ellipse that is solid in its middle and fades to nothing all round, the bottom too. One edge inside the oval does not fade: behind the legs the bank's own upper outline stays as a slanted line, where the grass behind the bank was taken away. It is a line that the scene draws, which rule 3 does not count as a side of the scene, and the tool's check of the oval is green with it; on a dark ground it shows as a hard edge. The plate's row of the table of edited plates says what was done: the plain cut kept the whole painted scene as a hard square, sky, far shore, water, grass and bank, and took the white base of the neck for paper, so that the ground showed through the bird: the scene is taken away, the grass behind the bird too, also in the gaps under the neck, under the belly, between the legs and between the right leg and the tail; the bird stays by its own mask, which makes the neck solid in the scan's own colours, and the bank stays under both feet inside an oval that is solid in its middle and fades to nothing all round; of the thin hanging ends of the breast plumes, which the print draws over the grass, the longer ones stay and show pale and soft, while one dim strand and the three shortest ends are not shown; three small ticks of dark grass sit on the outline at the shoulder and the neck, and the right hind toe lies where the ground has nearly faded.

A first look, by eyes that had not made the plate, sent it back on 12 December 2026 for one thing: the hanging ends of the breast plumes had gone with the grass. The plate got its one mend for that, and a second look passed it on 12 December 2026 and let pass what the row above names.

**The day of the cut is not on record.** Nothing that came with the plate names the day on which the cutter made its picture. That picture is cut from the rendition, which was fetched on 11 December 2026, and it was there before the edit that a first look saw on 12 December 2026: it was made by 12 December 2026, and the lists that name the plates by the day of their cut name this one so.

### The plate that was cut on 12 December 2026 and mended on an answer of that day: card 222

One more plate came into the pack on what was answered on 12 December 2026: the Snow Bunting's (card 222). It is the plate of a bird that had none. The cutter's plain cut of it was looked at on 12 December 2026, and what was answered of it that day is told with the plate, below; it then went through the three steps of "The edit", above, and the picture in the pack is the edited one, made by `plate_style.py` on 12 December 2026.

**One file whose pale bird the cut had lost with the paper** (card 222, the Snow Bunting's plate). The plate is a watercolour by Magnus Peter Körner for Sven Nilsson's *Skandinaviens fåglar*, a file of Wikimedia Commons from Lund University Library: one bunting, standing on a twig that the sheet has in pencil outline only. The sheet has no lettering; the file's page names the bird in its own words, "Plectrophenax nivalis, by Magnus Körner". The cutter's plain cut took the white of the face, the throat, the breast, the belly and the feathers under the tail for paper and lost both legs and feet with it, so that what was left read as a piece torn from a page. It was answered on 12 December 2026 that the plate comes in if the bird is cut out so that nothing of the page shows. The edit lets the bird's own mask stand in the cut's place: the bird is whole, in the scan's own colours, and the sheet's paper is gone, and with it the pencilled twig, so that the bird stands free; the plate's row of the table of edited plates says what was done and names the two flecks of paper that stay at the claws. The page dates the drawing 1840 and names its maker, whose year of death, 1864, is quoted from the page of his category on Wikimedia Commons: the plate stands on the ground `artist`. The page's licensing box dedicates the file to the public domain; the record quotes that sentence as the page's statement, and the credit names no licence. The file's embedded data name an image editor as the software used, "Adobe Photoshop CC 2015 (Windows)", and a change of the file on 20 September 2019; the file has one version, uploaded on 28 April 2024, and the page gives the library's own portal as its source. That reads as the library's picture as the library made it, years before it came to Wikimedia Commons, and nothing on the page says that it was changed after the scan was made; it is not the case of the Oilbird's file (card 655, told above), which went through an editor on the day it was uploaded. The card's bird has a line under `drop` in `decisions.json`, which names the file the review saw under `file` and speaks of the white birds, more than one, of that file, and the card never was a plate of the first import; a line under `again` says why this picture, found later by the bird's name, comes in all the same (the next paragraph has both lines). The file's page and its rendition are in `fetched.tsv` as they were fetched on 12 December 2026, and the page of the maker's category came into the table with this plate.

**One plate found by the bird's name, for a bird whose first file the hand review dropped** (card 222). The review dropped the survey's file of the bird, Plectrophenax nivalis extract.jpg, in these words: "Pale bird lost with the paper: the white birds are ghosted and torn in the cut-out." That file was never the card's record, and the bird had no record in the pack. This plate is another file of Wikimedia Commons, and its line under `again` says why it comes in: "A file of Wikimedia Commons that was found later by the bird's name: a watercolour by Magnus Peter Körner for Sven Nilsson's Skandinaviens fåglar, from Lund University Library, with one bird on its sheet. The line under "drop" speaks of "the white birds" of the file the review saw. The plain cut of this sheet loses the bird's white parts and its legs with the paper, the fault that line names. The plate was edited after the cut: the bird's own mask stands, so the bird shows whole, as the scan has it, without the pencilled twig it stands on."

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Snow Bunting (222) | The page: Description "Plectrophenax nivalis, by Magnus Körner"; category "Plectrophenax nivalis (illustrations)"; the credit is Magnus Peter Körner · Skandinaviens fåglar · 1840. The print: no lettering stands on the sheet, as both readings found: no title, no number, no signature and nothing by hand; one or two faint smears at the sheet's lower edge show no stroke of a letter. | edited after the cut (background removed): the table of "The edit", above, has its row |

### The plates that were cut on 12 December 2026 and came in after the answers: cards 290, 294, 299 and 523

Four plates came into the pack on 12 December 2026, after the answers this chapter tells of: the Green Pygmy-Goose's (card 290), the Grey Warbler's (card 294), the Kelp Gull's (card 299) and the Black Robin's (card 523).

**Two plates found by the bird's name** (card 299 and card 523). Each is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for each: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file pages are in `fetched.tsv` as fetched on 11 or 12 December 2026 and the renditions as fetched on 4 or 12 December 2026, each once; the table of the file's embedded data on each page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Kelp Gull (299) | The page: New Latin name "Larus dominicanus"; category "Larus dominicanus (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1820–1860. The print: a mount with one pasted slip, a small figure of one gull, coloured by hand, that was cut out of its printed sheet close round the bird. On the slip, beside the legs, one printed line, "883. dominicanus LICHT."; on the mount a line by hand that begins "Larus dominicanus", with a wavy stroke and a question mark above the name, and a number in pencil in the corner, and two readings do not give the end of that line or the number alike. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Black Robin (523) | The page: Description "1. Miro traversi (=Petroica traversi); 2. Traversia lyalli (=Xenicus lyalli); 3. Bowdleria rufescens"; category "Petroica traversi"; the credit is John Gerrard Keulemans · Extinct Birds · 1907. The print: a leaf with one picture that holds four birds of three kinds in one painted scene, each with a small printed number beside it. Above the picture "EXTINCT BIRDS" at the left and "PLATE 5" at the right; under it three names, each with its number: at the left "1. MIRO TRAVERSI", the black bird's, with "(FOUR-FIFTHS NATURAL SIZE)" under it, in the middle "2 & 2A. TRAVERSIA LYALLI ♂ ♀" and at the right "3. BOWDLERIA RUFESCENS"; in the picture's lower right corner a monogram of the one who drew it, whose middle letter two readings leave in doubt, and beside it a library's faint stamp. | edited after the cut (background removed): the table of "The edit", above, has its row |

The Kelp Gull's plate: the plain cut took the gull's white head, neck, breast, belly and tail for paper, so that the ground showed through them, and kept shreds of the pasted slip's cut edge round the bird; the edit lets the bird's own mask stand, so that the white parts are solid in the slip's own cream with their drawn outline, takes away the slip's paper round the bird and the printed line beside the legs, and keeps the mound under the feet as a soft patch of ground that fades to nothing on every side; under the tail and the belly the mask ends at the slip's cut edge, just outside the faint drawn outline.

The Black Robin's plate: the plain cut was a straight-sided block of the sheet's painted scene round the black bird, with the bill of another kind of bird at its right side and the printed number of the figure on the log between the feet; the edit takes the whole scene away and keeps the bird alone by its own mask, with nothing under its feet, because the printed number lies on the log there, and with the mask's edge not drawn in, so that the thin hind claws stay whole.

The Green Pygmy-Goose's plate (card 290) comes from a leaf of a book at the Internet Archive: leaf n23 of the scan of John Gould's *The Birds of Australia*, "v.7 (1848)" by the record of the book, from Smithsonian Libraries, a volume that the pack had plates from already ("A plate from a book at the Internet Archive", above). The leaf's picture is in `fetched.tsv` as it was fetched on 4 December 2026, and the record of the book is the `book` row that the table had. The print is lettered "NETTAPUS PULCHELLUS: Gould.", the card's own scientific name. The hand review had dropped the bird's first file because it is a digitally enhanced copy; the leaf is a library's scan, which shows the plate as it is printed, and the card has a new line under `again` in `decisions.json` that says so ("The hand review", below). The small line under the picture's lower left corner names the two who drew the plate, and the record quotes of it what two readings give alike, "Gould and H" and "Richter del". The plate went through the three steps of "The edit" (above) before it came in: the plain cut had taken the white breast and belly of the standing bird and the white breast and face of the lying bird for paper, so that the ground showed through both, and had kept the bank, the tall grass and a strip of water as a ragged patch of the painted scene; both birds are kept by their own mask, which makes their white parts solid in the scan's own cream, the scene is taken away, and a soft patch of sand stays under the standing bird's feet. The lying bird has no ground under it.

The Grey Warbler's plate (card 294) comes from a leaf of a book at the Internet Archive that the pack had no plate from: leaf n240 of the scan of Walter Lawry Buller's *A History of the Birds of New Zealand*, "1888" by the record of the book, from Naturalis Biodiversity Center ("A plate from a book at the Internet Archive", above). The leaf's picture is in `fetched.tsv` as it was fetched on 12 December 2026; the record of the book and the text of its scan come with the plate as two `book` rows, fetched on 9 and 12 December 2026. The plate shows two cuckoos and, apart from them, the small warbler; its caption letters the warbler "GREY WARBLER" and, under that, "GERYGONE FLAVIVENTRIS", which is not the card's name, Gerygone igata. What ties the two is the plate's own book: its account of the bird has the heading with the lettered name and says that the card's name is a synonym of it, and the record holds both passages in a note of the kind `name-tie-book` ("How a name is tied", above), quoted from the text of the book's scan, as a machine read it. The small line close under the picture's lower left corner names the one who drew the plate and put it on stone; the record quotes of it the name alone, "J.G.KEULEMANS", which two readings give alike, and the credit names John Gerrard Keulemans. The plate went through the three steps of "The edit" (above) before it came in: the cut was made again on a wider window, so that the grub in the bird's bill and the twig under its feet are not cut off; the painted scene round the bird is taken away, also between the legs and the twig and between the throat and the twig; the bird stays with its grub and the stretch of twig it stands on, whose two ends fade out. Nothing of either cuckoo is in the picture; the record names the cuckoo under `also`, by the name the caption letters under it, "EUDYNAMIS TAITENSIS.", since the sheet holds it. The list of painted scenes had this leaf as `skipped`, not for its scene but as a plate that shows several species, and it had not been cut; now that the warbler is cut out alone, its row there says `in`.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Green Pygmy-Goose (290) | The record of the book: creator "Gould, John, 1804-1881"; date "1840"; volume "v.7 (1848)"; the credit is John Gould and Henry Constantine Richter · The Birds of Australia · 1848. The print: a page of a book with one picture, bound on its side: two pygmy geese on a sandy bank before tall grass and a strip of water, one standing in side view and one lying behind it. Under the picture the title "NETTAPUS PULCHELLUS: Gould."; at the lower left a small line that names who drew the plate, of which both readings give "Gould and H" and "Richter del"; at the lower right a small faint line of the printer's, whose weak letters the scan does not settle. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Grey Warbler (294) | The record of the book: creator "Buller, Walter Lawry, 1838-1906. (NL-LeOCL)13330440X" and "Keulemans, J.G. (Johannes Gerardus), 1842-1912. (NL-LeOCL)069626324"; date "1888"; volume "1"; the credit is John Gerrard Keulemans · A History of the Birds of New Zealand · 1888. The print: a page of a book with one picture: two long-tailed cuckoos on a mossy branch in a painted scene, and at the right, apart from them, a small grey warbler leaning from a twig with a grub in its bill. Under the picture a caption in two halves: at the left the cuckoo's two names, at the right "GREY WARBLER" and under it "GERYGONE FLAVIVENTRIS"; in the middle below a line on the size; close under the picture's lower left corner the small line with the name of Keulemans, who drew it and put it on stone, and at the lower right the printer's line, whose weak letters two readings do not give alike. | edited after the cut (recut, background removed, edges softened): the table of "The edit", above, has its row |

### The plate that came in after the answers of 12 December 2026: card 406

One plate came into the pack on 13 December 2026, after it was answered on 12 December 2026, for the plates that were shown then, what makes a plate fit to be shown ("A plate that comes in so later goes the same way", above); this one was held to those answers: the Little Egret's (card 406).

**One plate with a fault that stays.** It went through the three steps of "The edit", above, and the last look at it named something small that was not mended. It was answered on 12 December 2026, for the plates that were shown then, that a plate with a small fault of this kind is shown as it is where its bird is whole; this one was held to that answer and is shown as it is. The plate's row of the table of edited plates ("The edit", above) says what was done and names the fault:

- the Little Egret (406): the hair-fine outer ends of the loose back plumes, which the print draws out into the sky's wash, are not in the picture, and the bird ends softly at the dense edge of its plumes (at the tail's end up to about 28 pixels of the card, mostly 6 to 16, and above the back up to about 8); the last 2 to 3 pixels of the breast plume's tip and a row of the forehead's outline (1 pixel tall, about 12 long) are not in the picture either, in the loop of the right foot's hind claw a patch of about 5 by 3 pixels is part-clear (the claw's white underside lies outside the bird's outline there and shows through the sand at about a third of its strength), the back's outline has a step of about 2.5 pixels and a dent of about 2 pixels behind it, the grey shadow of the grasses' feet stays on the sand inside the oval (about 87 by 27 pixels, fading with the oval), the oval's lower rim is a little ragged on dark alone (about 50 pixels long; at its lower left end, over about 13 pixels, it runs out within four rows, with faint grey tufts under it; under the oval's middle, over about 25 pixels, it falls a little more steeply than beside it and is still soft), the bill's upper outline has a step of under one pixel, and the two outer toes of the left foot step by under one pixel where the small region that keeps their claws whole ends across them

**Where a plate letters another name than its card's** ("How a name is tied", above), its record says in a note which name the plate letters and what ties it, and its credit says the same: the Little Egret's (card 406) letters *Ardea garzetta*, and the page Wikispecies has for the card's bird lists that name (`name-tie-list`, which quotes "Ardea garzetta").

**One plate found by the bird's name** (card 406). It is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for it but for its first point: its file page has no words that give the card's scientific name, so `read.name` quotes the plate's own lettering alone and the name is tied by the note named above, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file page is in `fetched.tsv` as fetched on 12 December 2026 and the rendition as fetched on 12 December 2026, each once; the table of the file's embedded data on the page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Little Egret (406) | The page: the file's name "GouldBirdsEuropeIVLittle Egret.jpg" (the page gives the bird no other name, and the print's own lettering ties it); the credit is Edward Lear · The Birds of Europe · 1837. The print: under the picture, in spaced capitals, "LITTLE EGRET.", and under it "Ardea garzetta" with an author's short name in brackets (both readings, the letters sure); in the picture, at the lower left, on the ground, a name in small capitals with a year under it; under the picture's corners two very small lines, a draughtsman's at the left and a printer's at the right; by hand, in pencil, a number up the left margin. | edited after the cut (recut, background removed, edges softened): the table of "The edit", above, has its row |

The Little Egret's plate: the plain cut lost the white bird with the toned paper and kept only its legs and feet on a strip of ground with grasses; the cut is made again with a lower threshold so that the pale sand under the feet stays whole, the bird stands by its own outline from the bill's tip to the claws (a mask from the style tool's own mask step, a model that only says where the bird is and draws nothing), the painted sky with a very small bird flying far off, the grasses behind the legs, the printed title, the signature on the ground and the pencil number are taken away, and a soft oval of the sand stays under the feet.

### The plate that keeps its scene inside an oval: card 61

One more bird that had no plate has one: the Canvasback (card 61), from a file of Wikimedia Commons that is not of the first import and was found by the bird's name. The cutter's plain cut was looked at on 12 December 2026, and it was answered that day that the scene round the birds be cut or blurred in the shape of an ellipse, so that it is no square. The plate then went through the three steps of "The edit", above, and the picture in the pack is the edited one.

**The file of Wikimedia Commons.** The plate is a print of John James Audubon's *The Birds of America*: three ducks before a bay with a far town, one of them swimming. Its file page and its scan, the rendition 960 pixels wide, are in `fetched.tsv` as they were fetched on 11 December 2026, one row each. The record quotes under `read.name` the words of its page that give the card's scientific name, the category the page files the print under; it has a `grade` and none of the survey's readings. What the print itself is lettered with was read on the scan, which no script reads: it was read twice, and a piece of lettering stands in quotation marks below only where both readings give it letter for letter.

**The print letters another name than the card's.** It is lettered Canvas backed Duck, and the card's bird is Aythya valisineria. The record has a note of the kind `name-tie-category` ("How a name is tied", above), which quotes the category the file's page files the print under, "Aythya valisineria (illustrations)", and nothing else: the credit says that the plate's page files it under the card's bird.

**Two small lines of the print could not be read on the scan.** Under the picture's two lower corners the print has one small line each, where such a print names its makers. Both were looked at on the scan the plate was cut from, the rendition 960 pixels wide, and neither of two readings of that scan, made apart, reads a word of either line for certain. The record has a second note, of the kind `maker-line-unread` ("A credit says what is not known", above), which says where the two lines stand and what each of the two readings made of them, with no name, and quotes the Author field of the file's page, "John James Audubon (1785–1851)", for the one the credit names: the credit says "The print's small lettering where a print names its maker could not be read, so the credit names the author its page gives." No larger rendition of the file was read, nor the file itself, so whether the two lines are readable on a larger rendition is not known.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Canvasback (61) | The page: Author "John James Audubon (1785–1851)"; Date "between 1827 and 1838"; Source "University of Pittsburgh"; category "Aythya valisineria (illustrations)"; the credit is John James Audubon · The Birds of America · 1827–1838. The print: above the picture "PLATE CCCI" and a part number; under it the name in English, "Canvas backed Duck", with a name in Latin, a line that numbers the three figures and a line on the view behind them that were not read for certain; under the picture's two lower corners one line each in very small type, where such a print names its makers: neither of two readings of the scan, made apart, reads a word of either line for certain. | edited after the cut (recut, background removed, edges softened): the table of "The edit", above, has its row |

**The scene stays inside an oval.** One of the three ducks swims. By rule 7 of the style's rules ([style/RULES.md](style/RULES.md)) a swimming bird stays in its water, and the water stays inside an oval; by rule 3 a scene that must stay stays inside one ellipse. The three ducks fill the scene from side to side, so the oval is wider than the birds together and taller than a patch of ground may be: it is a ground of the kind `oval`, the record's one ground, and the tool's `ground` check holds it in the way rule 3 gives for an oval. The scene's edge is an ellipse that is solid in its middle and fades to nothing all round, the bottom too. The plate's row of the table of edited plates says what was done: the plain cut kept the painted scene as a hard square, a bay with a far town, water, a rock and a bank, and took the pale sky for paper but for a ragged rest of cloud: the plate is cut again so that the sky is whole, and the scene then stays only inside one oval that is solid in its middle and fades to nothing all round, with the three ducks whole by their own masks; the swimming duck stays on its water, and what the print draws of it under the water, its legs and feet, stays with the water and fades with it; the bank between the legs of the duck at the left stays with that duck.

A first look, by eyes that had not made the plate, sent it back on 12 December 2026 for one thing: a strip of the swimming duck's black tail lay outside the bird's outline and let the ground show through. The plate got its one mend for that, one entry more in the bird's mask, 34 pixels of the scan. A second look passed it on 13 December 2026 and let pass what the row above names: the swimming duck's legs and feet, which the print draws through the water, fade with the water, and the bank between the left duck's legs stays with that duck. A third look, of 13 December 2026, found nothing else against the picture and left one question for a person: whether feet that the print shows through the water are the bird's or the water's. The plate is in the pack with that question open.

**The record's word for the edit.** The record of the edit named its outcome `remove-background` when it was first written. Its operations are a new cut and a removed background, and the import takes an edit whose operations include a new cut under the outcome `recut` alone, so the record says `recut` (answered on 13 December 2026). Nothing else of the record changed for it, no operation, no mask, no box of the oval and no word of the reason, and the tool makes the picture and the larger picture with that word as it made them before, byte for byte. The credit's words follow the operations and not that word.

**The day of the cut is not on record.** Nothing that came with the plate names the day on which the cutter made its picture. That picture is cut from the rendition, which was fetched on 11 December 2026, and it was there before the edit that a first look saw on 12 December 2026: it was made by 12 December 2026, and the lists that name the plates by the day of their cut name this one so.

### The plates that came in after the answers: cards 372, 433, 628, 637, 640, 643, 661, 676, 686, 705, 2001 and 2007

Twelve plates came into the pack on 14 December 2026, after the answers this chapter tells of: the Common Myna's (card 372), the Spotted Dove's (card 433), the Grassland Sparrow's (card 628), the Horned Guan's (card 637), the Keel-Billed Toucan's (card 640), the Limpkin's (card 643), the Red-Billed Scythebill's (card 661), the Screaming Piha's (card 676), the Squirrel Cuckoo's (card 686), the White-Throated Magpie-Jay's (card 705), the Bee Hummingbird's (card 2001) and the White-Bellied Woodstar's (card 2007). Their pictures were made and looked at on 12 and 13 December 2026. The Common Myna's and the Spotted Dove's were made with two plates that came into the pack without them ("The plates that came in after the answers of 12 December 2026: cards 420 and 421", above). The Common Myna's picture was made again on 13 December 2026, before the plate came in: a see-through row parted the left leg from the belly at its top, where a tuft of the belly's feathers lay outside the bird's mask, and the picture and the larger picture were made anew with one more entry of that mask and looked at afresh; the plate's row of the table of edited plates names every rest that this look let pass.

**Six plates found by the bird's name** (card 637, card 643, card 661, card 686, card 2001 and card 2007). Each is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below), and what that chapter says of such a record holds for each: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file pages are in `fetched.tsv` as fetched on 9 or 11 December 2026 and the renditions as fetched on 4, 9 or 11 December 2026, each once; the table of the file's embedded data on each page has no row that speaks of a copyright or of terms of use.

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Horned Guan (637) | The page: Description "Oreophasis derbianus"; category "Oreophasis derbianus"; the credit is David William Mitchell · The Genera of Birds · 1849. The print: A coloured plate, cut close to the picture: one bird on a strip of ground with grass, pale hills and sky behind it. Above the picture it is lettered "PENELOPINÆ." in open capitals, and under the picture "OREOPHASIS" in sloping capitals; under that stands a line of small sloping letters, the species word of the card's name with a capital and after it the letters G, R and Gray, which could not be read letter for letter at the scan's size and is not quoted, and under it a short rule. The scan shows no plate number and no line on who drew or printed the plate. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Limpkin (643) | The page: category "Aramus guarauna (illustrations)"; Description "Plate 377 of Birds of America by John James Audubon depicting Scolopaceus Courlan."; the credit is John James Audubon · The Birds of America · 1827–1838. The print: Plate 377 of John James Audubon's The Birds of America, a whole sheet with one picture. Its lettering was read on a rendition of the file 1920 pixels wide, larger than the one the picture is cut from. Above the picture it is lettered "PLATE CCCLXXVII" at the right and, at the left, the number "76" after an N with a small raised o. Under the picture stands a title of two words in engraved script, whose second word is "Courlan" (of its first word one of the two readings marks a letter as in doubt), and under the title the Latin name in small capitals, "ARAMUS SCOLOPACEUS", followed by a short word in italic that neither reading settles. Two small lines under the lower corners of the picture are read by the outlines of their words only, and nothing of them is quoted. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Red-Billed Scythebill (661) | The page: Description "« Dendrocolaptes procurvus » = Campylorhamphus trochilirostris ( Red-billed Scythebill )"; the credit is Alcide Dessalines d'Orbigny · Voyage dans l'Amérique méridionale · 1847. The print: A coloured plate of one bird with a long, curved bill, perched on a short piece of a cut branch, on cream paper. The scan is cut close around the figure and carries no lettering at all: no name of a bird, no number and no line of a maker. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |
| Squirrel Cuckoo (686) | The page: category "Piaya cayana (illustrations)"; Structured data, depicts "depicts Squirrel Cuckoo"; Description "Hoflößnitz, Eckhout: Bild 73: Tingacu"; the credit is Albert Eckhout · 1653–1659. The print: A painting, not a print, in a file 500 pixels wide: one bird on a branch of a bare tree, with clouds and a river landscape behind it. In the sky above the bird one word is painted in red capitals with a dark shadow, "TINGAÇV"; whether a point follows it is not settled. On the upper edge stand two faint signs by hand that could not be read. The painting carries no caption, no signature and no date. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Bee Hummingbird (2001) | The page: Description "Calypte helenae = Mellisuga helenae"; category "Mellisuga helenae (illustrations)"; the credit is Louis Victor Bevalet · Histoire naturelle des oiseaux-mouches · 1877. The print: a coloured plate of Mulsant and Verreaux's book on the hummingbirds, as its page at Wikimedia Commons has it: two birds on a flowering vine with a nest, one of them with a red head and throat. It is lettered "CALYPTA HELENAE" in capitals under the picture, with a point after it, and "VII" in pencil at the upper right corner. Under the vine at the right stands the maker's line in script, which begins "L. Bev" and ends "t. d."; two readings give the same letters between, each with one letter in doubt and not the same one, so the line is not quoted whole. Under the title a faint small line in italics, in brackets, begins "(Passiflora"; its second word was not read for certain. The plate letters no year, no number in print and no word on the sex or the age of its birds. | edited after the cut (background removed): the table of "The edit", above, has its row |
| White-Bellied Woodstar (2007) | The page: Description "Acestura mulsanti = Chaetocercus mulsanti"; category "Chaetocercus mulsant"; the credit is Louis Victor Bevalet · Histoire naturelle des oiseaux-mouches · 1877. The print: A coloured plate of a book: one hummingbird with a red-violet throat, perched on the stem of a plant with red hanging flowers and one large leaf. Under the picture the sheet is lettered "ACESTURA MULSANTI" in roman capitals and, under that, with the plant's name in small italics in brackets, which begins "Bois"; in the picture, at the lower left, a small script line names the maker and ends "d.", and not every letter of the name in it could be read for certain; "XLV" is written by hand in pencil at the top right corner. The sheet has no printed number, no line of a printer and no word on the bird's sex or age. | edited after the cut (background removed): the table of "The edit", above, has its row |

The Horned Guan's plate: The plain cut kept the painted scene, the ground with its grass and rests of the pencilled hills, and took the white breast, the belly and the white band of the tail for paper, so that the card's paper showed through the bird. The edit takes the scene away and lets the bird stand by its own mask, with its white parts solid in the scan's own white; a soft patch of the plate's own ground is kept under the feet and the belly, an oval with no straight side.

The Limpkin's plate: The plain cut kept the painted scene behind the bird, rests of the sky, the water, the hills and the green bank, as a block with straight sides. The edit takes the scene away and lets the bird stand by its own mask, which opens the space between the two legs, between the belly and the lifted foot and between the two limbs of the folded leg; a soft patch of the bank is kept under the standing foot, an oval with no straight side.

The Red-Billed Scythebill's plate: The plain cut's window ended short of the tail's tip and cut the tail off in a straight line, and the cut took the bird's white throat for paper, so that the card's ground showed through it. The picture is cut again from the whole scan, which brings the tail's tip back, and in a small region round the throat the bird's own mask is kept, which makes the throat solid in the scan's own white. The branch the bird stands on stays as the cutter cut it; the scan's paper inside the loops of the claws under the branch stays too.

The Squirrel Cuckoo's plate: The plain cut kept the painted sky, the landscape, the tree's trunk and the painted word above the bird as picture, and took the bird's white underside for paper. The edit keeps the bird by its own mask, which makes its throat, breast and belly and the white tips of its tail solid, and the one branch it sits on with its twigs, the hair-thin ones at their mask's full width so that they stay joined to the branch; everything else is taken away, and the branch fades to nothing where it leaves the trunk.

The Bee Hummingbird's plate: The plain cut took the white throat and breast of the bird on the stem, the lower white tip of its tail and the white breast of the bird on the flower for paper, so that the card's ground showed through the two birds. In three small regions round those parts the birds' own mask is kept, which makes them solid in the scan's own white; everywhere else the picture is the plain cut's, with the vine, its leaves, the flower and the nest as the cutter cut them.

The White-Bellied Woodstar's plate: The plain cut kept the whole plant the bird perches on, a thorny stem with leaves, a spray of hanging flowers and one very large leaf, so that the bird filled under a third of the picture's box, and it took the white chin under the bill for paper. The edit takes the plant away and keeps the bird on the piece of stem under its feet, which runs out to nothing at both ends; the chin is made solid by the bird's own mask, and the rest of the bird is as the cutter cut it. The card draws the bird one and a quarter times its size in the scan.

**One file under a licence that asks for credit** (card 628). It is the Grassland Sparrow's plate, a file of Wikimedia Commons that the search by the bird's name found: plate 30 of the birds in "The zoology of the voyage of H.M.S. Beagle", a scan that the Biodiversity Heritage Library offers under CC BY 2.0. The record holds the plate's own ground and the licence together, as the records of "A licence that asks for credit" (above) hold theirs: the ground is `old-publication`, on the year of the page's date field, "1841", and the licence stands with the address of its text and the library as the one it asks to be named, in the page's own words ("This file is licensed under the Creative Commons Attribution 2.0 Generic license."). The plate letters nobody: two readings, made apart, found the plate's number and the bird's name on the leaf and no line of an artist or of a printer. The page's Author field lists six people of the whole work, "Bell, Thomas; Darwin, Charles; Gould, Elizabeth; Gould, John; Owen, Richard; Waterhouse, G. R.", and its category names one of them for the book's part on birds, "The Zoology of the Voyage of H.M.S. Beagle. Part 3. Birds. 1838–1841 (John Gould)"; the credit names him, and the record's note says that no signature and no maker's line was found on the leaf and that the page does not say who drew the plate (`maker-not-lettered`; "A credit says what is not known", above). The plate is lettered with an older name, "Ammodramus xanthornus."; the page gives that name and the card's as two tags side by side, and the record's note says how the name is tied ("How a name is tied", above).

**One file under a ShareAlike licence, the pack's first** (card 640). It is the Keel-Billed Toucan's plate, a file of Wikimedia Commons that the search by the bird's name found: plate 54 of the birds in a book that the page names, "Le règne animal distribué d'après son organisation". The page gives the file as the work of the account that put it there ("Own work", by "Rvalette") and states its licence in the holder's own words, CC BY-SA 3.0; the plate itself is old enough to stand on a ground of its own, `printed-by-1849`: the page gives the edition the plate is of and its year, "seconde édition de 1828", and a plate that was in print by 1849 needs nobody's year of death. The year is quoted from the page's description; its date field holds the day the file was put there. The ground is that one and not `artist` because the print letters two makers and the year of one of them was read nowhere: the page says who drew the plate, "Planche N°54 dessinée par Edouard Traviés", and his page at Wikimedia Commons, a `person` row of `fetched.tsv`, gives his death in 1876; the print letters an engraver beside him, "Guyard sc.", and no fetched page gives a year of death under that name, while the `artist` ground asks for a year of everyone the plate prints as its artist. The record holds the ground and the licence together, the credit names the one who drew the plate, the account as the page prints it and the licence with its version and its address, and this site's picture is offered under CC BY-SA 4.0 ("A licence that asks for credit", above, says why and how); the import writes the picture's files into the list of the files that are offered under a ShareAlike licence. The sheet shows two kinds of bird and four figures of bones. The card's bird is the lower figure: the caption's left half ends "CARÈNÉ . (Ramphastos carinatus . Wagl.)", and the page says "-en bas : Toucan à carène (Ramphastos sulfuratus)"; the record's note says how that name is tied ("How a name is tied", above), and the credit gives the name the plate is lettered with. The upper figure is another kind, "-en haut : Araçari d'Azara (Pteroglossus azara)", and is outside the picture. The print's line for who drew it was not read alike by two readings and is quoted nowhere, so the record does not stand on `died-by-1955` either, which would quote the print's own lettering for its makers; the credit names the one who drew the plate alone, by the page's word. The page's year is the edition's; the plate letters no year, and no other fetched page gives the year in which this plate was printed. Since 14 December 2026 the record says both things in notes, and the credit says each ("A credit says what is not known", above): that the date in the credit is the edition's and that the plate's public-domain ground rests on it (`year-of-the-work`), and that the print letters "Guyard sc." for its engraver, whom no page that was read names (`maker-lettered-not-named`).

**One file whose own page names another bird** (card 676). It is the Screaming Piha's plate, a file of Wikimedia Commons: a print of the Iconographia Zoologica, plate 2 of Swainson's book on the flycatchers by its page, an engraving with the bird coloured, mounted on a larger sheet. Its ground is `artist`: the page's Artist field links two names to persons with life dates, "William Swainson (1789–1855)" and "William Home Lizars (1788–1859)", and the one who died last died in 1859; the print's own two small maker lines were not read for certain, so the record has the note for that and the credit names the two the page gives. The print is lettered "GREY PIHA" under the picture and has no Latin name in print; on the mount two names are written by hand, "Lathria cinerea Swains." in pencil and "Lipangus cineraceus" in ink (two readings, made apart, give both). The file's own page has no word of the card's names: it names the print "Lipangus cineraceus", gives "Muscicapa caerulescens" as its Latin name today and files it under "Fraseria caerulescens", other scientific names than the card's. What ties the print to the card's bird is the page of another file of Wikimedia Commons, fetched, a picture of the same subject from the same book by its page: its description says that Lathria cinerea is Lipaugus vociferans, the Screaming Piha. No fetched page says in so many words that the two files show one plate. Since it was answered on 14 December 2026 that a name may be tied through one other page, the record says this tie in a note (`name-tie-other-file`; "How a name is tied", above): the name written by hand as two readings give it, the names the file's own page gives the plate, and the other page's words, and that page is a row of the fetch table. The credit says both things: that a name written by hand on the mount is set equal to the card's scientific name by the page of another file, and which other names the page of this file gives.

**One file whose page has the card's English name and not its scientific name** (card 705). It is the White-Throated Magpie-Jay's plate, a file of Wikimedia Commons that the search by the bird's name found: a coloured plate of one bird on a short log, from the "Nouveau recueil de planches coloriées d'oiseaux" by its page. Its ground is `artist`: the page's Author field links two names to persons with life dates, "Nicolas Huet (1770–1830)" and "Jean Gabriel Prêtre (1769–1849)", and the one who died last died in 1849; which of the two drew the plate the page does not say, and the credit names both. The plate letters no name of a bird and no maker, only a number that two readings, made apart, do not give alike. What ties it to the card is its page: the Description, "« Garrula gubernatrix » = Calocitta formosa formosa (Subspecies of White-throated Magpie-Jay) - adult male", gives the card's English name, and the page files the plate under "Calocitta formosa (illustrations)". The card's scientific name, Cyanocorax formosus, stands nowhere on that page. Two category pages of Wikimedia Commons, both fetched, tie the two scientific names: the page's category is filed under the category of Cyanocorax formosus, and that category's page lists Calocitta formosa as a synonym. Since it was answered on 14 December 2026 that a name may be tied through one other page, the record says this tie in a note (`name-tie-page-name`; "How a name is tied", above): the name the page gives, Calocitta formosa, in the page's own words, the category the page files the plate under, the category that one is filed under, and the words of that category's page for both names; the two pages of categories are rows of the fetch table. The credit says that the plate letters no name of a bird, which name its page gives, and that only categories of Wikimedia Commons tie that name to the card's scientific name.

**One print that letters the bird in French** (card 372). It is the Common Myna's plate, a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", below): a print of the Iconographia Zoologica, from the Special Collections of the University of Amsterdam, which its page dates 1700–1880. What that chapter says of such a record holds for it: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. Its file page is in `fetched.tsv` as fetched on 9 December 2026 and its rendition as fetched on 4 December 2026, each once; the table of the file's embedded data has no row that speaks of a copyright or of terms of use. Its ground is `old-publication`, on the last year of the page's date, and no line of the print names who drew or engraved it, so the credit says "artist not named". Under the picture the print has a printed caption that names the bird in French, "Merle , des Philippines.", as two readings, made apart, give it; the page gives the print the card's scientific name in its field New Latin name, "Acridotheres tristis". The record came with the note that says this tie (`name-tie-page`; "How a name is tied", above), and the credit says which name the plate letters and that the plate's page gives the card's scientific name.

**One file whose page files the bird under another genus** (card 433). It is the Spotted Dove's plate, a file of Wikimedia Commons that the search by the bird's name found: a painting on plain paper, which its page dates 1800 and gives to an unknown author. Its ground is `before-1870`: the page gives the year and states that the author died more than 100 years ago, and the credit says "artist not named". The sheet has no printed line and letters no name of a bird: by hand, in brown ink up the right margin, it has a number, "No. 85", as two readings, made apart, give it. What ties it to the card is its page: the Description, "Spotted dove", gives the card's English name, and the page files the picture under "Spilopelia chinensis (illustrations)". The card's scientific name, Streptopelia chinensis, stands nowhere on that page. The page Wikispecies has for the card's scientific name, fetched, is headed Spilopelia chinensis and lists Streptopelia chinensis among that species' synonyms. Since it was answered on 14 December 2026 that a name may be tied through one other page, the record says this tie in a note (`name-tie-page-name`; "How a name is tied", above): the name of the page's category, Spilopelia chinensis, and the words of that page of Wikispecies for both names; the page is a row of the fetch table. The credit says that the plate letters no name of a bird, which name its page gives, and that Wikispecies gives that name and the card's scientific name for one species.

| plate | what the page says and the print is lettered with | what became of the cut |
|---|---|---|
| Common Myna (372) | The page: New Latin name "Acridotheres tristis"; category "Acridotheres tristis (illustrations)"; the credit is artist not named · Iconographia Zoologica · 1700–1880. The print: under the picture the printed caption, "Merle , des Philippines.", which names the bird in French (both readings, sure); above the frame at the left the printed number "219."; by hand, in ink, above the frame at the right a line that points to a book and its page, and on the sheet's lower margin the Latin name with a short note of a region in slanting strokes; a number in pencil in the lower right corner; no line names who drew or engraved the print. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |
| Grassland Sparrow (628) | The page: Flickr tags "taxonomy:binomial Ammodramus xanthornus taxonomy:binomial Ammodramus humeralis"; the credit is John Gould · The Zoology of the Voyage of H.M.S. Beagle · 1841. The page calls the leaf an illustration of the book's part 3 (Birds), with the page number Birds Pl. 30, and names six people as the authors of the whole work. Its description is a machine's misreading of the lettering. Its tags also name the MBLWHOI Library, Woods Hole. The file has one version, uploaded on 11 September 2015, and the page shows no table of embedded data. Beside the licence and the public-domain statement, the page's structured data gives two values for the copyright status, copyrighted and public domain. The print: A plate of a book, with one picture on the leaf: a small bird on blades of grass. It is lettered "Ammodramus xanthornus." under the picture and, in one line at the upper right, "Birds", "Pl" and "30"; the points after those three are faint in the scan and are not quoted. The leaf has no line of an artist or of a printer, no slip, no stamp and no handwriting. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |
| Keel-Billed Toucan (640) | The page: Description "-en bas : Toucan à carène (Ramphastos sulfuratus)"; category "Ramphastos sulfuratus (illustrations)"; the credit is Édouard Traviès · Le règne animal distribué d'après son organisation · 1828. The page gives the file as the own work of the account Rvalette, with the date 23 April 2013, and states the licence in the holder's own words and nothing else of rights. Its file history lists one version, the upload of 27 April 2013 by the same account. The table of the file's embedded data has four rows, none on a copyright or on terms of use; one names a photo program. The page names no institution. It files the sheet also under the upper bird, "Pteroglossus azara illustrations", and under beaks and bones of Piciformes. The print: One leaf of a book with one engraved, coloured plate: two birds, each on a cut log, and four small figures of bones, each with a figure number; the card's bird is the lower one, figure "1". Above the picture, at the left, a heading that ends "ÈGNE ANIMAL." (its first letter is blurred), at the right "Oiseaux." and "Pl. 54"; under the picture, at the left, a line whose name is blurred in the scan and that ends "del .", at the right "Guyard sc."; the caption is one line in two halves: at the left, after a head that is blurred, "CARÈNÉ . (Ramphastos carinatus . Wagl.)", at the right "3. ARACARI D'AZARA (Pteroglossus Azaræ Vieill.)"; at the foot a printer's line that ends "Rémond imp.". | edited after the cut (recut): the table of "The edit", above, has its row |
| Screaming Piha (676) | The page: Old Latin name "Lipangus cineraceus"; New Latin name "Muscicapa caerulescens"; category "Fraseria caerulescens"; category "Lathria in Iconographia Zoologica"; category "Swainson - Flycatchers"; the credit is William Swainson and William Home Lizars · Iconographia Zoologica · 1838. The page names the print Lipangus cineraceus (its Description and its old Latin name), gives Muscicapa caerulescens as its new Latin name with the Dutch name Blauwgrijze vliegenvanger, and files it under the categories Lathria in Iconographia Zoologica, Fraseria caerulescens, Swainson - Flycatchers and William Home Lizars; no word of it gives this card's scientific or English name. Its Artist field names William Swainson and William Home Lizars without saying who drew and who engraved. It gives the medium as Print, the size as 27,51 by 21,17 cm and the accession number as Box 67: 166.02.087. Its file history lists one version, of 1 March 2017, and it has no field of other versions; the file's embedded data name a scanner (Zeutschel Omniscan 12) and a program (Adobe Photoshop CS4 Windows, with a file change date of 11 May 2010), and no row of them speaks of a copyright. The print: A sheet of the Iconographia Zoologica of the Special Collections of the University of Amsterdam: one engraved print pasted on a mount, which its page dates 1838 and cites as plate 2 of Swainson's book on the flycatchers. The print is lettered "PLATE 2." above the picture and "GREY PIHA" under it, and has no Latin name in print; of the two tiny signature lines under the picture's corners the two readings give only "del" at the left and "sc" at the right, and not the names before them. By hand, a line in ink across the top of the print begins "Swainson, the Flycatcher" and has "the Natur. Library"; on the mount stand, in ink under the print, "Lathria. Sw" and "Lipangus cineraceus", with "Cayenne" at the end of that second line, and in pencil along the left margin "Lathria cinerea Swains."; a number in pencil at the mount's lower corners is not read alike. | edited after the cut (background removed): the table of "The edit", above, has its row |
| White-Throated Magpie-Jay (705) | The page: Description "« Garrula gubernatrix » = Calocitta formosa formosa (Subspecies of White-throated Magpie-Jay) - adult male"; category "Calocitta formosa (illustrations)"; the credit is Nicolas Huet and Jean Gabriel Prêtre · Nouveau recueil de planches coloriées d'oiseaux · 1838. The page describes the plate as « Garrula gubernatrix » = Calocitta formosa formosa, an adult male of a subspecies of the White-throated Magpie-Jay; it gives Nouveau recueil de planches coloriées d'oiseaux as the source, with a link to a volume at the Internet Archive, 1838 as the date, and Nicolas Huet (1770–1830) and Jean Gabriel Prêtre (1769–1849) as the authors, without saying who of the two did what. It states the public domain for a scan of a work whose author died more than 100 years ago, with a notice that a United States public domain tag must be included as well, and the page has none. The card's scientific name, Cyanocorax formosus, is not on the page. The file history has one version, of 15 June 2012; the file's embedded data have four rows, none on a copyright or on terms of use, and one of them names the program Microsoft Windows Photo Gallery. The print: A coloured plate of one bird with a tall crest and a long tail, standing on a short sawn log on plain paper; faint lines of the text printed on the other side of the leaf show through. The print letters no name, no title and no signature: only a number in sloping figures at the top right corner, "4[3]", where the 4 is sure and the square brackets mark a figure that the scan's right edge cuts and that the two readings take for a 3 (whatever followed it lies beyond the edge), and under the log a measure line without letters or figures. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |
| Spotted Dove (433) | The page: Description "Spotted dove"; category "Spilopelia chinensis (illustrations)"; the credit is artist not named · 1800. The print: the sheet is a painting on plain paper and has no printed line; by hand, in brown ink up the right margin, a number, "No. 85" (both readings); no name of a bird and no line that names who painted it. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

**Twelve plates with a fault that stays.** Each went through the three steps of "The edit", above, and something small was named that was not mended. It was answered on 12 December 2026 that a plate is shown with so small a rest. Each plate's row of the table of edited plates ("The edit", above) says what was done and names the fault:

- the Common Myna (372): the faintest outer hatching of the white feathers under the tail (a sliver about 30 pixels of the card long and 2 to 3 across) and the wispy ends of the white belly's lowest strokes (about 28 pixels wide, 1 to 4 tall) lie outside the bird's outline and are not shown, the tail's upper corner, which lies against the print's frame in the scan, ends upright for about 14 pixels of the card, the white under the tail ends 1 to 3 pixels short of its last hatching in a flat step 10 to 17 pixels long, a crumb of the sprig's stem stays at the back's outline (about 2 by 2 pixels), flecks of the scan's paper stay in the loops of five claws (the largest about 4 by 4 pixels) and a sliver of it stays in the bill's gape (about 13 by 2 pixels), the dark right edge of the right leg's upper part and of the thigh (about 1 pixel by 17), a line of rust wash along the lower breast (about 1.5 pixels by 21) and a wash under the branch (about 2 pixels by 12) lie outside the outlines and are not shown, a half-clear sliver of the scan's paper stays along the branch's lower left edge (about 1 pixel by 11) and the tip of the first spike of the branch's stub is short by about 1.5 pixels
- the Spotted Dove (433): a notch stays in the pale lower edge of the white under the tail (about 4 by 2 pixels of the card), a dent in the bill's lower edge at its base (2 by 1), and a step of one pixel in the belly's lower outline, where a region's side crosses it
- the Grassland Sparrow (628): the top of the tall blade of grass is the blunt end of the cut, 3 pixels of the card across, with four pale specks beside it; it reads as the blade's tip
- the Horned Guan (637): two small rests stay, seen only when the picture is enlarged: at the edge of the tail's white band thirteen pinholes of one pixel and the band's top hairline, see-through over about 6 pixels of the card and under one pixel thick, and a faint rest of a grass tuft in the left rim of the oval of ground
- the Keel-Billed Toucan (640): three small rests stay: a pale crescent between a claw and the log (about 6 by 2 pixels of the card), a tuft of the plate's own yellow wash past the breast's outline (about 4 pixels of the card), and a rim of the paper's tone one pixel wide that shows on a dark ground only
- the Limpkin (643): the gap the plate draws between the two mandibles is open as in the scan, and a pale speck of about 1 pixel of the card stays under the lower claw of the lifted foot; both are seen only when the picture is enlarged
- the Red-Billed Scythebill (661): the scan's paper stays inside the four loops of the claws under the branch, 3 to 12 pixels of the card each; they read as pale claws
- the Screaming Piha (676): a little half-clear paper stays between the bristles at the bill's base and a pale rest of 2 to 3 pixels between the two wing tips, and the cut took the light upper side of the branch with the paper, which shows on a dark ground only
- the Squirrel Cuckoo (686): three small rests stay: a shoulder of a few pixels of the scan in the tail's lower left outline, where the scan gives no clear line, a pale lobe where two twigs cross (about 4 by 6 pixels of the card), and two white tips at the tail's right edge that look a little ragged in the larger picture
- the White-Throated Magpie-Jay (705): three small rests stay, seen only when the picture is enlarged: a cream fleck in the hollow of the crest (about 4 pixels of the card), paper between the half-clear bristles under the bill's base (about 8 by 3 pixels of the card), and a white sliver under one pixel along the tail's lower edge that the cut leaves out
- the Bee Hummingbird (2001): three small rests stay, seen only when the picture is enlarged: the upper white tips of the tail of the bird on the stem are a little see-through at their outline (about 5 pixels of the card), loose rests of the pale vine stay beside it (a tendril's arc, tips of the flower's filaments), and under the breast of the bird on the flower the stubs of the flower's filaments end in a straight edge of about 5 pixels, where the lower side of a region crosses them
- the White-Bellied Woodstar (2007): two small rests stay, each seen only when the picture is enlarged ten times: the solid white of the chin ends 1 to 2 pixels of the scan inside its faint drawn underline, and the pale rim round the stem steps in by 1 to 2 pixels of the scan at two places

**What the credits of these plates say is not known** ("A credit says what is not known", above). Each of eleven of the twelve records has a note of a kind that was answered on 14 December 2026, or of an older kind that a rule of that day lets it have; each note is written from what was read for the plate when its picture was made, and no word of a record's credit changed with it:

- the Grassland Sparrow's (628), the Horned Guan's (637) and the Red-Billed Scythebill's (661) have the note `maker-not-lettered` without a role: no signature and no maker's line was found on the scan, the credit names the one the page names (a category of the page for the Grassland Sparrow's, "The Zoology of the Voyage of H.M.S. Beagle. Part 3. Birds. 1838–1841 (John Gould)"; the Author field for the two others, "David William Mitchell (1813–1859)" and "in Alcide Dessalines d'Orbigny"), and the page does not say who drew the plate
- the Squirrel Cuckoo's (686) has `maker-not-lettered` with the role author, because the page's Author field names the painter, and `picture-of-a-painting`: the file is taken from an article of 2009, which the page names as its source
- the Limpkin's (643) has `maker-line-unread`, for the two small lines under the picture's lower corners, which neither of the two readings read letter for letter, and `year-of-the-work`: the credit's date, 1827–1838, is the span of the whole work
- the Horned Guan's (637) has `year-of-the-work` too: its year, 1849, is the volume's
- the Bee Hummingbird's (2001) and the White-Bellied Woodstar's (2007) have `maker-unsure`, whose two readings hold the one word of the maker's line that both readers read alike, "d.", and `two-years-on-page`: the page's Date field has 1877, and its Source field ends with another year, 1861
- the Screaming Piha's (676) has `maker-unsure`, as its record came with it, for the two small lines under the picture's corners, of which the two readings give "delt" or "del" at the left and "sc" at the right and no name, and `name-tie-other-file`: the name written by hand on the mount, Lathria cinerea, which the page of another file of Wikimedia Commons sets equal to Lipaugus vociferans
- the White-Throated Magpie-Jay's (705) has `name-tie-page-name`: its page names the bird Calocitta formosa, and two pages of categories of Wikimedia Commons tie that name to Cyanocorax formosus
- the Spotted Dove's (433) has `name-tie-page-name`: its page files the picture under Spilopelia chinensis, and the page Wikispecies has for Streptopelia chinensis gives that name and the card's for one species
- the Keel-Billed Toucan's (640) has `name-tie-page` and `maker-unsure`, as its record came with them (the print's line on who drew it was not read alike), `year-of-the-work`: the credit's year, 1828, is the edition's, and the plate's ground rests on it; and `maker-lettered-not-named`: the print letters "Guyard sc." for its engraver
- the Common Myna's (372), the twelfth, has `name-tie-page` alone, as its record came with it: the print letters *Merle, des Philippines*, and the plate's own file page gives it the card's scientific name; its record has no note of a kind of 14 December 2026

### The plate of a species on the card of a race, in the pack since 14 December 2026: card 530

One plate came into the pack on 14 December 2026: the New Zealand Fairy Tern's (card 530). The card's bird is a race, *Sternula nereis davisae*, the race of New Zealand. The plate is leaf n123 of the scan of the seventh volume of John Gould's *The Birds of Australia*, "v.7 (1848)" by the record of the book, from Smithsonian Libraries, a book at the Internet Archive, and it is lettered with the species alone, "STERNULA NEREIS: Gould.", as two readings, made apart, give it. The book's account of the plate in the same volume calls the bird the Australian Little Tern and gives its range on the coasts of Australia alone; of which race the two birds drawn are is not said in print there. Such a plate stayed out: the list of painted scenes had this very leaf as `skipped`, with the reason "The plate shows a subspecies, or the card is one. It was not cut." It was answered on 13 December 2026 that the card of a race may show a plate of its species, where the credit says what is known and what is not. The record says it in a note (`race-not-told`; "A credit says what is not known", above), with the name the print letters as both readings give it, and the credit says that the print letters the species alone and shows that species, and that nothing that was read says which race the painted bird is. The plate's line under `species` in `decisions.json` says what ties it to the card: the plate prints the name of the species of which the card's bird is a race.

**The credit and the ground.** The small line under the picture's lower left corner names who drew the plate and put it on stone, "Gould and H·C·Richter del et lith." (without its first initial, whose point one reading leaves in doubt), so the credit names John Gould and Henry Constantine Richter, and the plate stands on the ground `artist`: the year of death of each, 1881 and 1902, is quoted from the person's page on Wikimedia Commons, which `fetched.tsv` lists. The line at the lower right names the printer, "C. Hullmandel Imp.", who is no maker of the picture. The leaf's picture is in `fetched.tsv` as fetched on 4 December 2026, and the record of the volume is the `book` row that the Green Pygmy-Goose's plate of the same volume has (card 290).

**The row of the list of painted scenes.** The row of the leaf says `in` now, with its batch, as the row of a plate whose scene an edit took away does ("Painted scenes", above): the record has that edit, whose operation keeps the birds' mask, and does not say `scene`. The sentence of that chapter that counts the rows by their state counts it among the plates that are in, and one row less among those that were not cut for what was known of the plate.

**The picture.** The sheet is a page of the book with one picture, bound on its side: two terns on a low bank of sand and stones before water and a far shore, one standing upright in side view and one stooping with its bill to the ground. The plain cut took the white bodies and the pale parts of the wings of both terns for paper, so that the ground showed through both birds, and kept the bank, the water and the far shore as an uneven patch of the painted scene. The edit keeps both birds by their own masks, takes the scene away and keeps a soft oval of the ground under each bird. A fresh look sent the first picture back for the tails, whose shaded part right under the wing's edge lay outside the mask; the mask was mended by seven entries more of its prompts and nothing else, and a fresh look passed the mended picture on 13 December 2026. The larger picture was made again from the mended record.

**One plate with a fault that stays.** The plate went through the three steps of "The edit", above, and its looks named small things that were not mended. It was answered on 12 December 2026 that a plate is shown with so small a rest. Its row of the table of edited plates ("The edit", above) says what was done and names each:

- the New Zealand Fairy Tern (530): a wedge of dark rock in shadow, within about 11 by 16 pixels of the card, stays inside the mask between the stooping bird's legs and reads as shadow over its patch; a soft lighter band of 17 by 5 card pixels lies where the patch's rim fades under that bird's belly; along the lower edge of the stooping bird's wing, just left of the tail's base, four pixels of the card are faintly see-through (213 to 238 of 255 opaque, at 375 to 377 across and 277 to 279 down); a notch of about 3 by 2 pixels of the card sits in the lower edge of the upright bird's tail; a stroke of the sea's shadow of about 7 by 1 pixels of the card stays under its second tail feather; and the tips of two claws of the upright bird, a pixel of the card each, lie outside the mask, one shown by the patch of ground and one at half opacity; and three small things more stay, each given with its size on the card: at the base of the stooping bird's tail, right under the wing, the mask begins the tail's underside short of where the scan's cream begins (about 12.5 by at most 2.9 pixels, with a step of 1.2), where the tail's tone runs into the sea's; between the middle and the lowest tail feather of the upright bird a sea-toned wedge stays inside the mask (13 by 1.4 pixels); and a notch sits in the upright bird's belly edge (3.7 by 1.2 pixels)

| plate | what the record of the book gives and the print is lettered with | what became of the cut |
|---|---|---|
| New Zealand Fairy Tern (530) | The leaf: [n123](https://archive.org/details/birdsAustraliav7Goul/page/n123/mode/1up); the credit is John Gould and Henry Constantine Richter · The Birds of Australia · 1848. The print: under the picture, in the middle, the title "STERNULA NEREIS: Gould."; at the lower left the small line that names who drew the plate and put it on stone, of which both readings give "Gould and H·C·Richter del et lith."; at the lower right the printer's line, "C. Hullmandel Imp."; no plate number and no handwriting. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

### The plate whose name the page of another file ties, in the pack since 14 December 2026: card 126

One plate came into the pack on 14 December 2026: the Forster's Tern's (card 126). It is leaf n137 of the scan of the seventh volume of John James Audubon's octavo *The Birds of America* at the Internet Archive, from Smithsonian Libraries, the volume that the plates of cards 19, 177 and 491 are from: the record of the book and the text of its scan were rows of the fetch table already, and the picture of the leaf is a new row, fetched on 12 December 2026. Its picture was made and looked at on 12 and 13 December 2026.

**The credit and the ground.** The small line under the picture's lower left corner begins "Drawn from Nature by" and has the name Audubon in it, and the line under the lower right corner names Bowen of Philadelphia, who put the plate on stone, printed and coloured it. The credit names John James Audubon, whom the record of the book names as its creator, as the credits of the volume's three other plates in the pack do, and the plate stands on the ground `us-before-1929`, as they do: the volume's title page gives 1844, and the record of the book New York and Philadelphia, both quoted. The leaf letters "Adult" under its title, and the record says nothing of it, as the records of the volume's other plates say nothing of such a word.

**The name.** The leaf's title is "Havells Tern", as both readings give it, letter for letter and without an apostrophe; neither name of the card is on the print. The account of the plate in the same volume names the bird "Tern, Sterna Havelli, Aud. Orn. Biog., vol. v. p. 122." and nowhere *Sterna forsteri*, and the page of Wikispecies for the species lists no earlier name, so no text of a book and no list could tie the name. What ties it is the page of another print at Wikimedia Commons, a sheet of the Iconographia Zoologica: its field "Old Latin name" gives "Sterna havellii" and its field "New Latin name" gives "Sterna forsteri". The book writes the name with one "i" at its end and that page with two. The record says all of it in a note `name-tie-book-other-file` ("How a name is tied", above), whose three quotes are of the text of the book's scan and of those two fields, and the credit says: "The plate letters this bird Havells Tern, and its own book names it Sterna Havelli. The page of another file of Wikimedia Commons, which volunteers write, gives Sterna havellii, which differs from the book's name by one letter at its end, as an older name of the bird it names by this card's scientific name; the tie rests on that one page." The page of that other file is a `file` row of the fetch table without a card, as it was fetched on 12 December 2026. The credit does not say that the two prints are one plate: no page that was read says so, and the other file's picture was not looked at. The plate has no line under `species`: the note stands in its place.

**The picture.** The sheet is a page of the book, bound on its side, with one picture: a tern standing on a rock before water and a far shore. The plain cut lost the tern's head with its bill, its throat, breast, belly and tail and patches of its pale grey back with the cream paper, and kept the rock, the water, the far shore and the two small printed capitals under the picture. The edit lets the bird stand by its own mask, so that the whole bird shows in the scan's own colours, the white belly and the white chin up to their drawn lines; the scene and the capitals are taken away, and a soft patch of the rock's top stays under the feet. The bird's white parts are the cream of the leaf's paper, as the print leaves them. The plate has the larger picture of its edit, which the fresh look that passed the plate looked at as well.

**One plate with a fault that stays.** The plate went through the three steps of "The edit", above: its first making was sent back once, for two places where the mask stopped short of the white underside, and mended, and the fresh look that passed the mended picture let small things pass that were not mended. It was answered on 12 December 2026 that a plate is shown with so small a rest. Its row of the table of edited plates ("The edit", above) says what was done and names each:

- the Forster's Tern (126): two small specks of the page's paper stay, one in the notch between the wing tips and one in the tail's fork (8 by 2 pixels of the card between the wing tips, 9 by 2.5 in the tail's fork), and with them a corner at the chin and a strip of rock of 1 by 4 pixels between the legs

| plate | what the record of the book gives and the print is lettered with | what became of the cut |
|---|---|---|
| Forster's Tern (126) | The leaf: [n137](https://archive.org/details/birdsofamericafr07audu/page/n137/mode/1up); the credit is John James Audubon · The Birds of America · 1844. The print: Above the picture a number of the part, ending "87.", at the left and the plate's number, "Pl.434", at the right; under the picture, very small, two capitals, and under them the title in large script, "Havells Tern", with one word under it, "Adult"; under the picture's corners the line of the draughtsman, which begins "Drawn from Nature by" and has the name "Audubon" in it, and the line of the lithographer, which has "Bowen, Philad" in it | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

### The plate whose name the list spells with one letter more, in the pack since 14 December 2026: card 596

One plate came into the pack on 14 December 2026: the Western Screech-Owl's (card 596). It is leaf n144 of the scan of volume 1 of Daniel Giraud Elliot's *The New and Heretofore Unfigured Species of the Birds of North America* (1869), a book at the Internet Archive that Smithsonian Libraries scanned; the Inca Dove's plate (card 154) is a leaf of its second volume. The record of this volume is a new `book` row of the fetch table, fetched on 12 December 2026; the picture of the leaf was fetched on 4 December 2026 and the page of Wikispecies for the card's scientific name on 11 December 2026. Its picture was made and looked at on 12 and 13 December 2026.

**The credit and the ground.** The very small line under the picture's left corner says that it was drawn from nature by J. Wolf, with a place and a year after the name, of which both readings give London and doubt the year's third figure; the line under the right corner is the printers', "Bowen & Co lith. & col. Philada.". The credit names Joseph Wolf, and the plate stands on the ground `artist`: the record of the book names him among its artists with his years, "Wolf, Joseph, 1820-1899, artist". The year of the credit, 1869, is the volume's, from the record of the book.

**The name.** The print is lettered "SCOPS KENNICOTTI.", as two readings made apart give it letter for letter, with one "I" at its end: a name the bird had before the card's *Megascops kennicottii*. The page of Wikispecies for the card's scientific name lists the name as "Scops kennicottii", with two. So the record's note `name-tie-list` gives both, the lettered name and the list's spelling ("How a name is tied", above: a tie through a list is letter for letter, and one letter more or less at the end of such a name is told), and the credit says: "The plate letters this bird Scops Kennicotti, and Wikispecies, which volunteers write, lists for this card's bird the name Scops kennicottii, which differs from the plate's by one letter at its end." The record came with the note as it was before that rule, without the list's spelling, which the import then took because the lettered name is the beginning of the listed one. The plate has no line under `species`: the note stands in its place.

**The row of the list of painted scenes.** The row of the leaf said that the bird cannot be taken out of its painted scene whole: an owl on a dead pine inside an oval of sky, with a grey fir forest behind its lower half. It says `in` now, with its batch, as the row of a plate whose scene an edit took away does ("Painted scenes", above): the record has that edit, whose operation keeps the bird's mask, and does not say `scene`, because the cutter left nothing out. The sentence of that chapter that counts the rows by their state counts it among the plates that are in, and one row less among those that were cut and are not shown.

**The picture.** The plain cut kept the painted fir forest and its mist as a block behind the owl's lower half, with ragged rests of them beside the trunk. The edit keeps the owl and the wood of the dead pine it perches on (the trunk, its side limb and the bough under the feet) by their own masks and takes the forest, the mist and the pine's five needle sprays away, because nothing parts the thin needles from the paint between them; the trunk's foot fades out over 40 pixels of the card. The masks are drawn with a softer edge than the tool's own: the tool's check for a rim of removed paint round what is kept (`halo`) is green on this plate only with that softer edge, and reads 0.307 against its bound of 0.30 at the tool's own edge, as the mend's own report says. The plate has the larger picture of its edit, which the fresh look that passed the plate looked at as well.

**One plate with a fault that stays.** The plate went through the three steps of "The edit", above: its first making, which kept the mist under the bough inside an oval, was sent back once, for the oval's size and for rests between the needles, and made anew without mist and oval, and the fresh look that passed the second making let small things pass that were not mended. It was answered on 12 December 2026 that a plate is shown with so small a rest. Its row of the table of edited plates ("The edit", above) says what was done and names each:

- the Western Screech-Owl (596): a half-solid notch of forest paint of about 3 by 5 pixels stays between the leg and the toe right of it, needle bases of about 11 by 4 pixels stay on the bough's tip, the side limb's foot ends round and soft (about 14 pixels wide), a pale wisp of about 5 by 3 pixels at the front of the leg is kept half solid, and the owl's outline is softer than the tool's own all round (a ring that is part-clear, nowhere below half); the trunk's pale left rim is frayed in two places where the cutter took its highlight for paper (about 3 by 13 and 4 by 25 pixels of the card), with a faint broken line of the outline beside it (1 by 10), the snag's white left highlight is see-through with a thin faint line of 1 pixel beside it, the bough's lower left end is rounded and soft, 24 pixels across and nearly straight for 12, with a wisp of 4 pixels and a reddish rest of a needle of 3, a tooth of 2 by 5 pixels stands under the bough and a spur of 2 on the lower twig, a clear notch of 3 by 3 pixels lies under the wisp at the leg, rests of mist of 3 by 2 and 2 by 2 pixels stay in the corners of the gap under the belly, and the upper limb's upper edge is bumpy by 1 pixel

| plate | what the record of the book gives and the print is lettered with | what became of the cut |
|---|---|---|
| Western Screech-Owl (596) | The leaf: [n144](https://archive.org/details/newheretoforeun1elli/page/n144/mode/1up); the credit is Joseph Wolf · The New and Heretofore Unfigured Species of the Birds of North America · 1869. The print: Under the picture, in open shaded capitals, "SCOPS KENNICOTTI." (both readings, sure); under the picture's corners two very small lines, at the left one that says the picture was drawn from nature by J. Wolf in London, with a year, and at the right the printers' line, "Bowen & Co lith. & col. Philada." (both readings give the letters; the points are not all settled); a monogram drawn in the picture at the foot of the trunk | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

### The plate that shows a young bird by its plumage alone, in the pack since 14 December 2026: card 469

One plate came into the pack on 14 December 2026: the Steppe Eagle's (card 469). It is the plate of a bird that had none: a print of the first volume of *Illustrations of Indian Zoology* (1830–1832), a file of Wikimedia Commons. It stands in the list of what was not taken in "The plates that were cut on 11 December 2026", above, because it shows only the young bird; that item now says that the plate is in the pack. Its picture was cut again from the whole scan and edited on 12 December 2026, after it was answered on that day that a plate that shows only the young bird is shown where its picture is good and its credit says what it shows. The credit had no words then for an age that nothing that was read gives, and the plate waited for the kind of note that has them (`age-from-plumage`; "A credit says what is not known", above).

**What the plate shows.** The print shows a brown eagle with two pale bands across the closed wing and a pale band at the tail's end. It is lettered "WHITE BANDED EAGLE." and under it "AQUILLA BIFASCIATA", as two readings made apart give the two lines letter for letter; a third small line gives a scale, a place and a date. None of its lines has a word of an age, and neither have the words in which the file's page names the card's bird, its field Description, "Aquila nipalensis nipalensis (Subspecies of Steppe Eagle )". So the record's note `age-from-plumage` says that the plate shows a young bird, with the two readings and the page's words, and the credit says: "The plate shows a young bird, which was read from its plumage because neither the plate nor its page says so." The note names no book and no feature of the plumage.

**The name.** The plate letters another name than its card's ("How a name is tied", above): *Aquilla bifasciata*, with two L. The plate's own file page gives it the card's scientific name, in the words of its field Description that are quoted above, so the record's note `name-tie-page` gives the lettered name, and the credit says: "The plate letters this bird Aquilla bifasciata, and the page of this plate gives it this card's scientific name."

**The credit and the ground.** The page's Author field names Thomas Hardwicke (1757–1835), whose book the plate is from, and nobody else. Under the picture the print has two small lines: the sloping one at the far left ends "by W Hawkins" in both readings of the scan, which were made apart on 13 December 2026 (the scan's edge cuts the line's first word, of which the letters "ith" stand, the end of the word for putting a drawing on stone), and the one at the right is the printing firm's. The plate names nobody else as its maker. The credit names W. Hawkins, as the plate writes the name ("`maker-unsure`", above: a credit names the one the plate prints as its maker), and `decisions.json` has the plate's line under `credit`. No year of his death was read: the plate stands on the ground `before-1870`, on the years of its volume, 1830 to 1832, which the page's date field gives, and on the page's own statement of its term. The firm that printed the plate is no artist of it.

**One plate found by the bird's name** (card 469). It is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", above), and what that chapter says of such a record holds for it: it quotes, under `read.name`, the words of its own file page that name the card's bird, its file history was read (one version, the upload its page lists), and it has a `grade` and none of the survey's readings. The file page is in `fetched.tsv` as fetched on 9 December 2026 and the rendition as fetched on 4 December 2026, each once; the table of the file's embedded data on the page has no row that speaks of a copyright or of terms of use.

**One plate with a fault that stays.** The plate went through the three steps of "The edit", above, and the fresh look that passed its picture, at the card's size and in the larger picture, let small things pass that were not mended; a second reading of the picture found one small rest more, which the row names as well. It was answered on 12 December 2026, for the plates that were shown then, that a plate with a small fault of these kinds is shown as it is where its bird is whole; this plate was held to that answer and is shown as it is. Its row of the table of edited plates ("The edit", above) says what was done and names each:

- the Steppe Eagle (469): a wedge of the scan's paper stays inside the loop of the left foot's upper claw (about 5 by 4 pixels of the card, seen on dark only), a hairline above the gap between the legs, where the scan has the leg's pale edge, is part-clear (under 1 pixel of the card by about 7, at 112 to 171 of 255 on the card and down to 40 of 255 in the larger picture), and the outline steps by about half a pixel of the card at the tail's left edge and at the log's underside, where a region's side crosses it

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Steppe Eagle (469) | The page: Description "Aquila nipalensis nipalensis (Subspecies of Steppe Eagle )"; category "Aquila nipalensis (illustrations)"; the credit is W. Hawkins · Illustrations of Indian Zoology · 1830–1832. The print: under the picture the title, "WHITE BANDED EAGLE.", and under it "AQUILLA BIFASCIATA", with two L (both readings, sure); a third small line gives a scale, a place and "March 1802"; at the far left a small sloping line that ends "by W Hawkins" (both readings), whose first word the scan's edge cuts; at the right the line of the firm that printed the plate. | edited after the cut (recut, background removed): the table of "The edit", above, has its row |

The Steppe Eagle's plate: the plain cut ended the tail's pale tips in a straight line at the page window, took the log's sawn end, the wing's pale edge and parts of the tail's tips for paper, and kept the scan's paper between the legs and beside the right leg; the edit cuts again from the whole scan, lets the bird's and the log's own masks stand at those three places, which makes them solid, and clears the two gaps and a fleck under the wing tip along the bird's outline. The plate has the larger picture of its edit.

### The plate whose name a second book ties, in the pack since 14 December 2026: card 317

One plate came into the pack on 14 December 2026: the Noisy Miner's (card 317). It comes from a leaf of a book at the Internet Archive: leaf n315 of the scan of John Gould's *The Birds of Australia*, "v.4 (1848)" by the record of the book, from Smithsonian Libraries, a volume that the pack had plates from already ("A plate from a book at the Internet Archive", above). The leaf's picture is in `fetched.tsv` as it was fetched on 4 December 2026, and the record of the book is the `book` row that the table had. The leaf stands in the list of what was not taken in "The plates from books that were cut on 11 and 12 December 2026", above, where its picture was found wanting twice; it was made anew after that, on 12 December 2026, and waited for a kind of note that says how its name is tied.

**The name.** The print is lettered "MYZANTHA GARRULA", as two readings made apart give the two words letter for letter, with the short names of the two who named the bird after them: a name that is no name of the card's bird today. A second book of the same author, his *Handbook to the Birds of Australia* of 1865, has the bird under the heading "MYZANTHA GARRULA, Vig. and Horsf.", lists this plate there by its book, its volume and its number ("Myzantha garrula, Gould, Birds of Australia, fol., vol. iv. pl. 76."), and gives under the same heading the name Latham gave the bird, "Gracula melanocephala", whose species word is the card's, and the card's genus in an older spelling. The record quotes those lines under `read.name` from the text of that book's scan, as a machine read it, which is a `book` row that the table had. The card's name as it is written today, *Manorina melanocephala*, stands in neither book. So the record's note `name-tie-other-book` ("How a name is tied", above) gives the lettered name and Latham's name with the three passages, and the credit says: "The plate letters this bird Myzantha garrula. A second book lists this plate under that name, beside the name Gracula melanocephala, whose second word is the second word of this card's scientific name. This card's scientific name as it is written today stands in neither book." The plate keeps its line under `species` in `decisions.json`, which says what the tie rests on as the note does. That the listed plate is this plate, and that Latham's name is the card's bird, are judgements of the words quoted; no work on the birds' names was read beyond the two books.

**The credit and the ground.** The small line at the picture's lower left names the two who made the plate, and the record quotes of it what two readings give alike, "Gould and" and "Richter del et lith."; the line at the lower right is the printer's. The credit names John Gould and Henry Constantine Richter, and the plate stands on the ground `artist`: the year of death of each is quoted from the person's page at Wikimedia Commons, a row of the fetch table (1881 and 1902).

**The picture.** The plate went through the three steps of "The edit" (above) before it came in: the cut was made again with a smaller hole area, which clears the scan's paper from the closed gaps between the leaves, the stems and the birds; the birds' own mask stands round the two tail tips and over the pale foreheads, faces and throats, and it makes the white belly of the upper bird and the white belly and under-tail of the lower one solid, which the plain cut had taken for paper, so that the ground showed through both birds; the two branch ends at the right, which the cut's window ended in a straight line, fade out. The birds, the spray and its flowers are the scan's own pixels. The plate has the larger picture of its edit.

**One plate with a fault that stays.** The plate went through the three steps of "The edit", above, and the fresh look that passed its picture, at the card's size and in the larger picture, let small things pass that were not mended. It was answered on 12 December 2026, for the plates that were shown then, that a plate with a small fault of these kinds is shown as it is where its bird is whole; this plate was held to that answer and is shown as it is. Its row of the table of edited plates ("The edit", above) says what was done and names each:

- the Noisy Miner (317): of the spray's cream blossoms only their stamen dots are left and one bud with its stalk is gone, both since the plain cut; some grey specks of the page of about one pixel of the card, a nick of about two pixels of the card at the lower bird's forehead, a half see-through step of 1 by 3 pixels of the card at the base of its bill and partly see-through highlights on three toes stay; under the upper bird's lower bill a ragged lobe of the chin of about 5 by 3 pixels of the card stays with a pinhole in it, pinholes of under a pixel sit on the lower rim of the lower bird's tail, and a hairline along the leaf on its under-tail is half see-through

| plate | what the record of the book gives and the print is lettered with | what became of the cut |
|---|---|---|
| Noisy Miner (317) | The record of the book: creator "Gould, John, 1804-1881"; date "1840"; volume "v.4 (1848)"; the credit is John Gould and Henry Constantine Richter · The Birds of Australia · 1848. The print: a page of a book with one picture: two birds on a leafy, flowering spray, the upper one in side view, the lower one head down with a leaf across its body. Under the picture the title "MYZANTHA GARRULA" with the short names of the two who named the bird after it, at the lower left the line that names Gould and Richter and ends "del et lith." and at the lower right, in the shadow of the gutter, the printer's line, of which two letters stay in doubt in both readings; the letterpress of the leaf's other side shows through faintly. | edited after the cut (recut, background removed, edges softened): the table of "The edit", above, has its row |

### The first plate that rests on a licence alone, in the pack since 14 December 2026: card 674

One plate came into the pack on 14 December 2026: the Scarlet Ibis's (card 674). It is the plate of a bird that had none: Mark Catesby's etching of the "Red Curlew", published in London between 1731 and 1743, a file of Wikimedia Commons from the John Carter Brown Library that the search by the bird's name found. It stands in the list of what was not taken in "The plate that was cut on 12 December 2026: card 37", above, where its line tells what kept it out. The plate came into the pack once before, on 13 December 2026, with four others, and was taken out again on that day, because two specs of the site and a browser test held every plate of the pack to a ground of its own; they hold every plate to what it stands on since 14 December 2026 ("A licence that asks for credit", above), and the plate comes in as it was made. It went through the three steps of "The edit" (above) before it came in, it has the larger picture of its edit, which was looked at with it, and its row of the table of edited plates says what was done and what its last look let stand.

**The first plate that stands on a licence alone, and the second picture under a ShareAlike licence** (card 674). The plate's page offers the file under CC BY-SA 4.0 and states no public domain, so the record claims no ground and stands on the licence ("A licence that asks for credit", above): it holds the licence, the address of its text and whom the page gives as the one the file comes from (John Carter Brown Library, in the page's field Collection and in its category), each in the page's words, and under `licence.freer` which other pictures of the bird were found and why none of them was taken. The credit names the library and the licence, with the link to its text, says what this site changed (cut to the card, background removed, edges softened) and says that this adapted picture is offered under CC BY-SA 4.0, the very licence its scan is under; the picture and its larger picture are two rows of `share-alike.txt`, after the two rows of the Keel-Billed Toucan's plate (card 640). The credit states no ground, under the plate and in the bird's row of the list of credits, and names the licence in the ground's place. What the page says of the plate itself is in the record in words (`evidence.read`): its Author field links Mark Catesby to his years, 1683–1749, and its Description says that the illustrations "were etched by the author from his own drawings". The import takes a ground beside a licence only where the page states the public domain, and this page does not.

**The name.** The print letters a genus and no species, "Numenius &c", under the picture, and "T 84" at the upper right, as two readings made apart give both; the page's own words give the species (Description "Scientific name: Eudocimus ruber." and the category "Eudocimus ruber (illustrations)"), which the record quotes under `read.name`, with the lettering as it was read on the plate. The plate letters another name than its card's ("How a name is tied", above), and the plate's own file page gives it the card's scientific name in a field that is no category, so the record has the note `name-tie-page` with the lettering, and the credit says: "The plate letters this bird Numenius &c, and the page of this plate gives it this card's scientific name."

**One plate found by the bird's name** (card 674). It is a file of Wikimedia Commons that the search by the bird's name found ("The plates found by the bird's name", above), and what that chapter says of such a record holds for it: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, its file history was read (one version), and the table of the file's embedded data has no row that speaks of a copyright. The file page and the rendition are in `fetched.tsv` as fetched on 12 December 2026, each once. The larger picture is the scan's own pixels at their own size (563 by 935).

**One plate with a fault that stays.** The plate went through the three steps of "The edit", above, and the fresh look that passed its picture, at the card's size and in the larger picture, let two small things pass that were not mended. It was answered on 12 December 2026, for the plates that were shown then, that such a plate comes in as it was shown, with the fault that stays named in its row. The plate's row of the table of edited plates names them:

- the Scarlet Ibis (674): the last one or two pixels of the scan of five claw tips are faded to a fifth or a third, and the left foot's hind toe and inner toe lie above the patch's upper rim

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Scarlet Ibis (674) | The page: Description "Scientific name: Eudocimus ruber."; category "Eudocimus ruber (illustrations)"; Author "Mark Catesby (1683–1749)"; the credit is Mark Catesby · 1731–1743. The print: one leaf with one engraved picture inside a plate mark. At the top right "T 84" (both readings, sure); under the picture, at the left, in engraved script, "Numenius &c" (both readings, sure); in the picture's lower right corner a small cipher that both readings give with a doubt; across the foot of the scan a band of the library's, which is no part of the print; the letterpress of the leaf's other side shows through, the wrong way round. | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

The Scarlet Ibis's picture was cut on 12 December 2026. The plate has the larger picture of its edit.

### Three plates for birds whose first file was dropped, in the pack since 15 December 2026: cards 301, 307 and 537

Three plates came into the pack on 15 December 2026, each a file of Wikimedia Commons for a bird whose first file the hand review dropped ("The hand review", below): the Korimako's (card 301), the Little Pied Cormorant's (card 307) and the Rifleman's (card 537). They came in by what was answered on 12 December 2026, by which the Black-Necked Stilt's plate was the first to come in ("The plate that came in for a bird whose first file was dropped: card 39", above): a bird whose dropped file was never the card's record can have a record of another file of Wikimedia Commons than the dropped one, where its line under `drop` names the dropped file under `file` and a line under `again` says why the reason of the drop does not hold for the other file. No test's rule was changed for the three: what came in is data of the hand review, three lines under `again` and, for the Rifleman, the name of the dropped file.

**Three plates found by the bird's name, each for a bird whose first file the hand review dropped** (cards 301, 307 and 537). None of the three dropped files was ever its card's record, and none of the three birds had a record in the pack. What this chapter says of the record of a file found by the bird's name holds for each of the three: it quotes, under `read.name`, the words of its own file page that give the card's scientific name, and it has a `grade` and none of the survey's readings; `check-fetched.py` counts one version in the file history of each of the three fetched file pages and finds no row of a file's embedded data there that speaks of a copyright. Each of the three stands on the ground `old-publication`, by the date its page gives and the page's own statement of its term. The file pages are in `fetched.tsv` as fetched on 11 December 2026, the Korimako's and the Rifleman's renditions as fetched on 9 December 2026 and the Little Pied Cormorant's rendition as fetched on 12 December 2026, each once.

**The Korimako's plate** (card 301). The review dropped the survey's file of the bird, Kari Mako (Korimako) Mahurangi N.Z. by Charles Heaphy.jpg, in these words: "Reads badly at card size: a faded watercolour whose plant leaves pale blotches behind the bird." This plate is another file, and its line under `again` says why the reason of the drop does not hold for it: "Another plate: an engraving of one bird on a cut stump on plain paper, a print in the Iconographia Zoologica of the University of Amsterdam's Special Collections, a file of Wikimedia Commons whose file history lists one version, the upload. It is no watercolour, and nothing lies behind the bird." The print letters another name than the card's: its one printed line is the engraved title under the picture, "Certhia melanura", as two readings made apart give it. The file's own page gives the card's scientific name in a field of its own (New Latin name "Anthornis melanura") and files the print under "Anthornis melanura (illustrations)", and the record quotes both under `read.name`, with the title as it was read on the plate. So the record has the note `name-tie-page` ("How a name is tied", above), and the credit says: "The plate letters this bird Certhia melanura, and the page of this plate gives it this card's scientific name." The record as it was made gave the title under `printedName`, the form of before 12 December 2026, and quoted, besides, the page that Wikispecies has for the card's bird; that page is no row of the fetch table, where the plate has two rows, its file page and its rendition, so the quote is not in the record, and the record has no line under `species`: the note stands in the line's place. No line of the print names who drew or engraved it and the file's page has no artist or author field, so the credit says "artist not named", and the record quotes the lettering that was read on the plate. The picture is the cutter's own, with no settings and no edit. It passed two looks by eyes that had not made it; the second, of 12 December 2026, named what it let pass: three pale strips of the perch taken with the paper (the branch's highlight under the lower foot, scan 554..565,747..760; a cream wedge at the stump's base, scan 410..417,1016..1033, about 3 by 9 card px; a hair slit at scan 381..384,1029..1041), the half-clear pale inside of the upper foot's middle claw, and moss strand tips under 3 card px.

**The Little Pied Cormorant's plate** (card 307). The review dropped the survey's file of the bird, Leucocarbo carunculatus, Microcarbo melanoleucos brevirostris.jpg, in these words: "Another species leads: the main bird is a larger shag, the card's bird the small one behind it." This plate is another file, and its line under `again` says why the reason of the drop does not hold for it: "Another plate: a small print of one bird on a stump, pasted on a sheet of the Iconographia Zoologica of the University of Amsterdam's Special Collections, a file of Wikimedia Commons whose file history lists one version, the upload. It shows the card's bird alone, with no other shag on the sheet." The small print letters a number alone, "2308.", in its lower left corner, and two lines are written by hand on the mount, as two readings made apart give them: the record quotes the upper one, "Microcarbo Bp."; the lower one names a species with an author and a region, both readings have a doubt in one of its letters, and it is not quoted. The file's own page gives the card's scientific name with the word of a race after it (New Latin name "Microcarbo melanoleucos brevirostris") and files the print under "Microcarbo melanoleucos brevirostris (illustrations)": the record quotes both under `read.name`, which is what ties a file found by the bird's name to its card. The record has no note on the name: the print letters no name of a bird, and the kind for such a print whose page gives another name is refused where the page's own words hold the card's scientific name, as they do here. The race that the page names is a race of the card's own species, and the credit says nothing of it. The record as it was made quoted, besides, the page that Wikispecies has for the card's species; that page is no row of the fetch table, where the plate has two rows, so the quote is not in the record, and the record has no line under `species`. No line names who drew or engraved the print and the file's page has no artist or author field, so the credit says "artist not named". The plate was edited after the cut, and the table of "The edit", above, has its row.

**The Rifleman's plate** (card 537). The review's line under `drop` for the bird, "Shared plate: three wren species on blotched paper.", named no file. The file that was dropped is the plate survey's file of the bird, NZ Wrens.jpg: the survey's list of the plates it proposed names that file for the card, as it names, for each of the five other cards whose line under `drop` names its file, the very file the line names. The name stands under `file` of the card's line since 15 December 2026, and the review's words are as they were. This plate is another print, and its line under `again` says why it comes in: "Another print than the one the review dropped: a plate of The zoology of the voyage of the H.M.S. Erebus & Terror, in a file of Wikimedia Commons that is cut close round the plate's two figures. The card's bird is the lower figure, alone on its piece of branch; the other figure, a bird of another kind higher on the same branch, is outside the picture." The file's page names it a plate of *The zoology of the voyage of the H.M.S. Erebus & Terror*, with the date 1844. The scan is cut close round the sheet's two figures and letters nothing, as two readings made apart found: no title, no number, no signature and no handwriting. The page names the two figures in its own words, the card's bird as "« Acanthisitta chloris » = Acanthisitta chloris ( Rifleman ) - female" and the other as "« Acanthisitta longipes » = Xenicus longipes ( Bushwren )"; the record quotes the first under `read.name` and the second under `read.also`, so the credit names the sheet's second species, which is not in the picture.

**The first credit of the pack that says that a plate shows the female** (card 537). The page calls the plate's figure of the card's bird the female, the sheet has no other figure of that bird, and the scan letters no word for her. So the record says `"shows": "female"` and quotes the page's words under `read.shows` ("Four answers of 11 December 2026", above), and the credit has the sentence "The plate shows the female." The plate stands in the list of what was not taken in "The plates that were cut on 12 December 2026: cards 465, 612 and 708", above, where its line says that a plate that shows the hen alone, beside another species on a shared branch, was not taken; the picture was made again since, with the other figure outside it, and the credit says what the plate shows.

**Whom the Rifleman's credit names.** The scan letters nothing, so no line of the print names a maker. The credit names Charles Joseph Hullmandel, whom the page's Author field gives with his years (1789–1850), and the record quotes that field. The page does not say what he did for this picture, so the record has the note `maker-not-lettered` in its form without a role, and the credit says: "No signature and no maker's line was found on the picture. The credit names the one its page names, and that page does not say who drew it." The plate stands on its year of publication and on its page's own statement of its term, and no year of death is counted for its ground.

**Two plates with a fault that stays.** The Little Pied Cormorant's and the Rifleman's plates went through the three steps of "The edit", above, and the fresh look that passed each picture, at the card's size and in the larger picture, let small things pass that were not mended. It was answered on 12 December 2026, for the plates that were shown then, that such a plate comes in as it was shown, with the fault that stays named in its row. Each of the two plates' rows of the table of edited plates names them:

- the Little Pied Cormorant (307): specks of the sheet's foxing that the cutter keeps beside the bird, in the plain cut too (under the tail at scan 844-851,1807-1814, 15 card px; over the tail's base at 893-913,1759-1766, 4 to 7 card px each; a pale blob at the breast's edge at 1209-1225,1707-1728, 39 and 11 card px), the belly-stump gap half clear along its rim, and the upper white throat see-through as in the plain cut (reads white on the site's papers)
- the Rifleman (537): a speck of a berry and the tip of the other figure's hind claw inside the faded right edge, both faint; the lower part of the berries' stalk on the right leaf's margin, 2 to 3 pixels of the card wide; a tooth of 3 pixels of the card at the branch's lower edge; steps of 1 to 2 pixels where the region's sides cross the leaf and the bill; two faint flecks in the belly where the region's bottom side runs, each about 3 by 2 pixels of the card, at 179 and 192 of 255 at their lowest

| plate | what the page gives and the print is lettered with | what became of the cut |
|---|---|---|
| Korimako (301) | The page: New Latin name "Anthornis melanura"; category "Anthornis melanura (illustrations)"; Date "between 1786 and 1789"; no artist or author field; the credit is artist not named · Iconographia Zoologica · 1786–1789. The print: the engraved title under the picture, "Certhia melanura" (both readings, sure), and nothing else in print; three lines written by hand on the leaf are not quoted. | the plain cut, not edited |
| Little Pied Cormorant (307) | The page: New Latin name "Microcarbo melanoleucos brevirostris"; category "Microcarbo melanoleucos brevirostris (illustrations)"; Date "between 1820 and 1860"; no artist or author field; the credit is artist not named · Iconographia Zoologica · 1820–1860. The print: the printed number "2308." in the lower left corner of the small print that is pasted on the mount, and on the mount, by hand, "Microcarbo Bp." (both readings); a second line by hand and a number in pencil are not quoted. | edited after the cut (recut, edges softened): the table of "The edit", above, has its row |
| Rifleman (537) | The page: Description "« Acanthisitta chloris » = Acanthisitta chloris ( Rifleman ) - female" and "« Acanthisitta longipes » = Xenicus longipes ( Bushwren )"; category "Acanthisitta chloris (illustrations)"; Author "Charles Joseph Hullmandel (1789–1850)"; Source "The zoology of the voyage of the H.M.S. Erebus & Terror"; Date "1844"; the credit is Charles Joseph Hullmandel · The zoology of the voyage of the H.M.S. Erebus & Terror · 1844. The scan: no lettering (both readings). | edited after the cut (background removed, edges softened): the table of "The edit", above, has its row |

**The days of the cuts.** Nothing that came with the Korimako's or the Little Pied Cormorant's plate names the day on which its picture was made: each is the picture that a look of 12 December 2026 passed, so each was made by that day. The Rifleman's picture was made on 13 December 2026, after a first look had sent it back once for the flat ends of a twig and of the branch's tip; a second, fresh look passed the mended picture. The lists that name the plates by the day of their cut name the three together, as cut by 13 December 2026. The Korimako's plate has a larger picture from its scan's own pixels, and each of the two edited plates has the larger picture of its edit.

## The American Bittern's wider scan

The plate survey picked a scan of Audubon's plate of the American Bittern (card 4, the file
"Botaurus lentiginosus (Audubon).jpg") that ends at the bottom through the tip of one of the
bird's claws, and the cut of it lost the legs. Wikimedia Commons has a wider scan of the same
plate, "337 American Bittern.jpg" (plate 337 of *The Birds of America*), in which both birds are
whole. The record of card 4 is of that file now.

- Its file page and its rendition, 960 pixels wide, were fetched on 5 December 2026, each once and
  by its own address, and are the card's two rows of `fetched.tsv`; the rows of the first file are
  gone from the table, because no record rests on them any more.
- It is held to the rules of a file found later ("The plates found by the bird's name", above),
  and `test/plates.test.mjs` counts it among those: the record quotes, under `read.name`, the
  words of the file page that give the card's scientific name (the category "Botaurus lentiginosus
  (illustrations)"), its file history lists one version, and it has a `grade` and none of the
  survey's readings. It differs from the twenty in one thing: its bird had a plate before.
- The credit is the new page's: the artist with his dates, the work from the page's category
  "The Birds of America", the page's date ("between 1827 and 1838"), and the University of
  Pittsburgh, which the page's Source field names as where the scan comes from. The first file's
  page named nobody for the scan, and its date field was a sentence about the engraving; the hand
  review's correction of that date (`credit` in `decisions.json`) went with the file.
- `picture` is what the cutter makes of the new rendition with no settings, and the plate's
  `edit` begins with a `recut` ("The edit", above).
- The plate left the list of the first import in `test/plates.test.mjs`, and the hash over that
  list was renewed for this card alone.

## The hand review

`decisions.json` is the record of looking at every pick of the survey beside its source scan:
every pale or white bird, every "usable" pick, and every credit with no year or no named artist. A
second pass looked at every cut-out for lines and patches of paper left from the scan, and at
every Artist field. Its outcome is in `records.json`, and the test holds the two to each other.

- `held`: the plates that are held back (above). The import reads this section and `scenes`, and
  no other.
- `scenes`: the 90 plates from books at the Internet Archive whose bird stands in a painted scene,
  each by its card and its leaf: `in` where the plate is in the pack, cut with its scene left
  out or with its scene taken away by an edit after the cut, `skipped` where it is not, with the
  reason ("Painted scenes", above). It is not part
  of the survey's review; it is here because the import reads it.
- `drop`: the 57 plates left out for good, each with the reason: a plate shared with other species
  on which the card's bird does not lead, or whose scan is already used for another card (17); a
  cut-out that kept a line or a patch of paper from the scan (16); a Commons file that is a
  retouched or restored copy (6); a pale bird lost with the paper (5); the wrong or a doubtful
  species (2); a plate that reads badly at card size (2); a licence ground the file page does not
  show (2); a photograph of an album page with no artist and no date (1); and three files that
  were found later, for birds without a plate (3). Six such files stood here until 10 December
  2026 because no ground held for them: the artist died after 1925 and the book came out after
  1885 and not in the United States. The ground of the two years carries such a plate, and three
  of the six are in the pack on it ("The plates of 10 December 2026", above). The other three
  stay out for another reason, which each line now gives: a file that was changed after the scan
  was made (Thekla's Lark's), a plate on which a bird of another species lies before the card's
  bird (the Mediterranean Shearwater's), and a plate whose printed name is not confirmed as the
  card's bird (the Rufescent Tiger-Heron's). And three files of the first import (3) are here
  because they are no longer the card's plate: the Black Vulture's and the Crimson
  Topaz's since that day and the Laughing Kookaburra's since 13 December 2026, each of which was the card's
  record, held back, until another print took its place ("The plates of 10
  December 2026" and "The print that became the Laughing Kookaburra's plate on 13 December 2026: card 303", above). No plate listed here may
  be in the pack, and a bird listed here has a record only under `again`. A line can name the file
  that was dropped, under `file`, where that file was never the card's record: the review's words
  stay as they are, and three of them name another file in brackets (an untouched scan that exists).
- `again`: the birds under `drop` that have a plate after all, from a book at the Internet
  Archive or from another file of Wikimedia Commons than the one that was dropped. For the Black
  Vulture, the Crimson Topaz and the Laughing Kookaburra that is another file than the one the first import had. A bird
  whose dropped file was never the card's record can have a record of another file of Wikimedia
  Commons as well (answered on 12 December 2026): its line under `drop` then names the dropped
  file under `file`, and the test fails on a record of that file, on a line that names no file and
  on a card of the first import that comes this way; the Black-Necked Stilt's plate (card 39) is the
  first that came in so, and three more came in so on 15 December 2026, the Korimako's (card 301), the
  Little Pied Cormorant's (card 307) and the Rifleman's (card 537), whose line under `drop` names its
  dropped file since that day ("Three plates for birds whose first file was dropped, in the pack since 15 December 2026: cards 301, 307 and 537", above). What was dropped was a file of Wikimedia Commons; the record is of another scan of the
  plate, or of another plate. Each entry says why the reason for the drop does not hold for it
  (the library's scan keeps no paper in its cut; the octavo edition gives the species a plate of
  its own; the leaf is as the library scanned it and no retouched copy; the plate is another one,
  which shows the bird of the card, prints who drew it or is a print with nothing behind its bird; the plate was edited after the cut,
  so that the white parts its cut loses show as the scan has them), or that it holds again
  and the plate is held back.
- `regrade`: "good" picks that are only "usable".
- `credit`: credits corrected against the file page: a book, a year, an artist, a ground.
- `artists`: who a scan's Artist field names, for the `artist` ground (above), the name to print,
  and where each person's year of death was read.
- `books`: book names the survey had shortened; the credit prints the title as the page writes it.
- `species`: plates that are kept although the name on them is not the card's, and what ties
  each to its bird (above); and one whose figure has the card's name at the head of its account
  in the book, the Moltoni's Warbler's (card 168), with the later work that names that very
  figure as the bird.
- `also`: plates that show a second species beside the card's bird; the credit says which.

## The strings

The option's name, the text of the note that opens when it is chosen,
the credit's words, the sentence that a plate's painted scene was left out, the four paragraphs
of the list of credits (the first is two strings), the six grounds, the three sentences a ground
can have beside it, the sentence about a name that was first another bird's, the seven about a
licence (four forms of the credit's line, "cut to the card", "painted scene removed" and the
sentence about the licence a picture is offered under), and the line of an edited plate with its
four words
are in `strings.json`, under `strings`. `add-strings.py` appends any that are missing to the
`Other` sheet of `i18n/template.xlsx`, runs `scripts/transform/sync-i18n-sheets.py` to copy them
into every language's workbook, and regenerates `src/assets/data/i18n/*.json`. It adds nothing
that is already there, so it can be run again after `master` has changed a workbook; `--check`
only reports.

Some strings come with translations, under `translations` in the same file, one section per
language. The script writes each into its workbook's `Translated` cell if that cell is empty, and
never changes a cell that has a text: a translator who words one better in the workbook keeps their
wording. A string without a translation shows in English until a translator fills it in. Today
every string of the feature is translated in nine languages (German, Danish, Spanish, French,
Japanese, Dutch, Polish, Portuguese, Ukrainian), except where the word is the same as the English
one; no native speaker has read those translations. Lithuanian and Turkish are still in English.
The strings about a licence (the four forms of the credit's line, "cut to the card", "painted
scene removed", the sentence about the licence a picture is offered under and the list's paragraph) came later and without
translations, and show in English in every language. So does the sixth ground, CC0.
So do the six about a plate that was edited after the cut: the line "Edited for Wingsearch:
{what}", the four things that can have been done ("recut", "frame removed", "background removed",
"edges softened", which are the words `style/plate_style.py` writes into a record and the import
into a credit) and the first paragraph of the list of credits, which says since then what was
done to some plates and how.
And so do the three that came with the painted scenes: the sentence that a plate's painted scene
was removed, the sentence about such plates that follows the first paragraph of the list of
credits, and the list's last paragraph, which was reworded.
"Upscaled for Wingsearch", the line an enlarged picture's credit gains, has no translation in any
language either: it is a row of every workbook, for a translator to fill.
The names of artists, works, libraries and sources are not strings: they are printed as the record
has them, in every language.

When a string is reworded, its old wording has to leave the workbooks, or translators keep being
shown a row nothing uses, and the old translations go on saying the old thing. A wording that the
default branch's workbooks never had leaves by taking the twelve workbooks and the language files
as the default branch has them and running the script again. A wording they have is listed under
`retired` in `strings.json`, with why: the script takes its row out of the template and out of
every language's workbook, with whatever was written in it, and `test/plates.test.mjs` fails
while a language file still has it or the app still shows it. The first paragraph of the list of
credits went that way when it stopped being true ("... and is otherwise shown as it was drawn"):
its new wording is a new row, and its nine translations were not carried over.
So did the list's last paragraph, which said that plates from books whose bird stands in a
painted scene are held back for now, when the first of them came in. A translation of an old
wording is never carried over to the new one: it would say what the old sentence said.
Five wordings went that way on 9 December 2026, when the pack became able to take a picture
under a ShareAlike licence of an older version, a person's own picture and an edited licensed
picture: the note's first paragraph and the list's first paragraph, which both said "plates from
old bird books, all in the public domain"; the list's paragraph about a licence, which said that
nothing but the cut was done to such a picture; the credit's line, which had "cut to the card"
in it as fixed words and "a scan" for every source; and "This cut picture is offered under the
same licence.", which is untrue of a source under an older version. The note's paragraph had nine
translations, which went with it. Its new wording, the list's two and the credit's lines show in
English in every language until a translator has them.

`{plates}` and `{birds}` in a string are where the site puts a number, `{institution}` and
`{source}` where it puts a name, `{artist}` and `{year}` a name and a year of death, `{licence}`
and `{author}` a licence's name (the link to its text) and whom the licence asks to be named,
`{title}` the title a page gives a picture,
`{what}` what was done to an edited plate or, in a licence's line, everything this site changed. A translation may move them and must keep each;
`test/plates.test.mjs` fails on one that does not, and the site prints the English line in the
place of one that lost a name.
