# The map of recorded sightings

A bird's page can show where the bird has been reported since 2000: the map base that the range maps use,
and hexagons on it, darker for more records. The counts come from GBIF, as a download that the site's
owner makes (how many records of a bird each half-degree square of the world holds).

This folder holds the tool that draws the maps, the one way they come into the repository, the check that
holds the repository to it, and the maps' records. [RULES.md](RULES.md) says what a map rests on and what
it may say. The page's side of it, one frame for a bird's two maps, is in `src/app/bird-sightings/`, and
`CLAUDE.md` has a section on it ("The map of recorded sightings").

**727 of the 747 cards have such a map**, from the downloads of 9 and 10 December 2026: three files of
counts, read as one by one run over every card. 18 cards fall back by the rule, and 2 are a race of a
species. (They were 724 until 12 December 2026, when three own names that had waited were settled and
joined.) The tool's own tests, and the frame's, are made on made-up counts, which never come in.

Standard library of Python 3.9 or later. No package. Nothing here asks GBIF, `doi.org` or any other host
for anything, in a command, a test or a check.

## From a request to the site, in order

**0. The request.** The counts are asked for in GBIF's SQL for downloads, and the tool writes the request:

    python3 -I -B scripts/bird-side/sightings/sightings_request.py --json                  # the full request
    python3 -I -B scripts/bird-side/sightings/sightings_request.py --other-names --json    # the request that follows it

A person sends it; the tool sends nothing. The request asks for every bird **by its name** (`species IN
(…)`): the names are the ones the table of names marks as asked ("How a line finds its card" below). The
full request asks every card's own name and a few beside; the request that follows it asks the names GBIF
files a card's bird under that are not the card's own, and no name of the full one. `--cards 95,99` writes
either request for those cards alone, which is how a name that is marked later is asked: the first two
downloads are the full request's and the one that follows it as the table stood then, and the third is
`--cards 22,707,526 --other-names`, the three names that were marked or left unasked after them. The text is the request the tool's first download was made from, with
two changes. It asked for records whose status is `PRESENT`; in a download a record's status is `DETECTED`
or `NOT_DETECTED` (the two words were read in a download that counted its records by their status), so
the word is `DETECTED`. And it asked for the birds by the numbers of the table of keys, which a download's
keys are not.

A download comes as two files: `gbif-<key>.zip`, the counts, and `gbif-<key>.meta.json`, GBIF's own record
of the download, saved as it came. Keep both outside the repository.

**1. Draw every bird's map** (from the repository's top folder; `<run>` is a new folder outside it):

    python3 -I -B scripts/bird-side/sightings/sightings.py gbif-<key>.zip --meta gbif-<key>.meta.json \
        --keys scripts/bird-side/sightings/keys.tsv --map scripts/bird-side/map \
        --index src/assets/data/bird-side/index.json --cards all --out <run>

**The file of the request that follows the full one is read with it**, as one: name both files, the full
run's first, and a record for each in the same order (`--meta` twice; or no `--meta`, where each record
lies beside its file under the download's own name):

    python3 -I -B scripts/bird-side/sightings/sightings.py gbif-<key>.zip gbif-<second key>.zip \
        --keys scripts/bird-side/sightings/keys.tsv --map scripts/bird-side/map \
        --index src/assets/data/bird-side/index.json --cards all --out <run>

The file of a later request that follows is named after them, in the order the downloads were made: the
run of 10 December 2026 read three files as one.

The files have to be of one shape. **A name's lines are read from one file**: the tool refuses two files
that both hold lines of one name, in a sentence that names the name and both files, because a square's
records of that name would be counted twice. (It does not take the newer file's lines in the older one's
place: which of two files is the newer is not something a file says.) A card whose lines came under two
names, one in each file, has its squares added up, as under two names in one file.
Lines that carry no name are held the same way by their key: two files that both hold lines of one key
without a name are refused, with the key and both files named.

It reads the date, the DOI and the licence from each download's own record, so nobody types them, and
writes into `<run>`: `REPORT.md`, `birds.tsv` (a line for each of the 747 cards), `joined.tsv` (every name
and key a card's lines came under), `no-card.tsv` (the lines of no card, by key and name), and for
each bird that gets a map `<bird>.json` (its record), `<bird>.html` (the piece of a page), `<bird>.svg`
(the picture alone), and `seen.css`. `REPORT.md` says how every line found its card: the lines joined by
their name and by their key alone, the cards without a line, the cards found under another name than their
own, the names that came under two keys, the lines that are counted apart and why, the lines whose name is
no card's, and, where the table has such columns, the records by licence and by kind. It also has the table
of what the pages will show:

| What the page shows | |
|---|---|
| both views, Sightings first | a bird that has the part "The bird" and gets a map |
| Range only | a bird that has the part and gets no map |
| Sightings alone | a bird without the part that gets a map |
| neither | a bird without the part and without a map |

It stops with one plain sentence, and writes nothing, on a file that is not what it reads (with the number
of the line), and on a record of the download

- that lacks `key`, `doi`, `license`, `created` or `status`;
- whose `status` is not a finished download's (`FINISHED` in `sightings_download.py`: `SUCCEEDED`, the
  word that was read in the record of a finished download; the sentence prints the word the record has);
- whose `key` is not the key in the name of the file of counts;
- whose licence is none the tool has a name for (`LICENCES` there: CC0 1.0, CC BY 4.0 and CC BY-NC 4.0,
  the three the request asks records under);
- that does not hold its own request (`request.sql`): two sentences of every map rest on the request, the
  heading's "since 2000" and what is said of eBird's records, and they are held to it;
- whose request does not count from 2000 on, or leaves eBird's dataset out while the maps' words count it
  (or the other way round);
- whose request names eBird's dataset in a way that is not read as leaving it out. It is read as left out
  where the request says `datasetkey <> '<the key>'` (as the request the tool was made for does), `!=`,
  `NOT datasetkey = '<the key>'` or `datasetkey NOT IN (…)`, and by no other mention: a request for
  eBird's records alone names the dataset too.

Nothing else of the request is held. It is read as text, by no reader of SQL: a condition that is written
and undone elsewhere in the request is not seen.

eBird's records are counted. For a download whose request left them out there is `--without-ebird`, and
every map then says "eBird's records are not counted."; that sentence is not on the approved list, so
such a run is not taken in until the list has it.
Without `--meta` the three values are given as `--date`, `--doi` and `--licence`; a download with none of
them gets its report and no map, because a map carries its credit. Such a run holds nothing of the record:
not the key, not the status, not the request.

**2. Take the run in:**

    python3 -I -B scripts/bird-side/sightings/sightings_take_in.py <run> --check     # says what would change, writes nothing
    python3 -I -B scripts/bird-side/sightings/sightings_take_in.py <run>

`sightings_take_in.py` is **the one way in, and no file it writes is changed by hand**: each bird's record
(`record/<bird>.json`), the file the site serves for the bird and the list of the birds
(`src/assets/data/bird-sightings/`), and `taken-in.json`, which names every file with its SHA-256.
It takes out what an earlier run of its own left and this run does not give, and a second run changes nothing.
It refuses the run whole, saying why bird by bird, when

- a record says that its counts are made up, or does not name the SHA-256 of the file of counts, the DOI,
  the date or the licence, of its first file or of a further one, or does not say which keys the file gave
  for the bird's lines and which names they came under;
- a record has a field that a record does not keep: it names a download by its DOI and a file of counts by
  its SHA-256, never by the download's key at GBIF or by a file's name;
- a record's lines came under a name that the table of names joins for a region alone and the record does
  not say so, or the other way round;
- a bird is no card of the site;
- a piece is not what its record makes again, byte for byte, with the repository's map (`sightings.again()`);
- a text of a piece is neither a line of `labels-approved.txt` nor one of the record's named texts
  (`left-out`, `beyond`, `hexagon`, `credit`);
- the markup holds anything the site's lists do not let in (the lists are `scripts/bird-side/check.py`'s,
  as they are), or a line that is not the coast's;
- a bird with fewer than eight drawn hexagons has a map;
- the run's table and its records do not fit, or the records do not all name the same file or files.

**3. Look at every map, then commit.** No test knows a bird's range: a map that draws another bird under
the card's name passes every check. For the downloads of 9 and 10 December 2026 the look was this, made on
the run's own pictures (`<run>/<bird>.svg`) before the run was taken in:

- every picture on sheets of 24, each under its card's number, its bird's name and its hexagons and records;
- first the maps whose records lie furthest from the lands that the bird's range map fills (a share by
  numbers, from the map base's lands: it decides nothing, it is the order of the look), and the maps whose
  frame a small far group of hexagons decides, which the run's report lists;
- where a picture raised a question, the lands the bird's records lie in, read from its record (`where`);
- each map of a name that the table joins by a person's yes or for a region, by itself and large, against
  what `scripts/species/overrides.json` says of the bird.

A map that plainly draws another card's bird waits: its name's cell in `names.tsv` is set to
`to be confirmed` with a source that says which look found what, the tool's tests follow, and the run is
made again. One map did (the American Flamingo's, above), until its name was joined for the Americas alone.
A few light hexagons far from a range (a stray
bird, a zoo, a cage bird that got out, a name that older lists used more widely) are what recorded sightings
look like, and such a map was kept. The look was made by a language model, from pictures and tables, and by
no person.

`npm run test:data` holds every file to its hash and to the rule (`sightings_check.py`, through
`test/bird-sightings.test.mjs`), and reads the records and the served files as plain data: which birds they
name, what a record may say, every hexagon inside its frame, the credit, no map from a name that waits, the
legend's line of a name joined for a region, and no stroke but the coast's.

**4. The browser tests.** The frame's own tests (`e2e/map-two-views.spec.ts`) answer their pages with
made-up maps, whatever the build holds. `e2e/sightings-maps.spec.ts` holds the build's own pages, on birds it
chooses by rule from the build's lists, so that another download changes the birds and no line of it.
Some tests of other files spoke of a bird's page as it was while no bird had a map: of a part that is its
record's texts and no other, of a part that is the passed page element for element, of a page without the
part that has no `app-bird-side`. Each says what is so with a map since the first maps came in, and
`e2e/README.md` names them, under the frame's tests. They go by the lists, so a later download that gives a
bird a map, or takes one away, should change none of them; a test that is added and needs a page without a
map answers the request for the list with an empty list.

**When the map base changes** (a later hand-over of the bird pages can bring another), the pieces no
longer are what their records make, and the check says so. The records do not change:

    python3 -I -B scripts/bird-side/sightings/sightings_take_in.py --again

makes every piece again from the records that are here. `--none` takes every map of sightings off the site.

## Which bird gets a map

Every number is in `sightings_rule.py`, each written once. A square counts when it has reports from at
least two different years (`MIN_YEARS`). A bird gets a map when at least **eight** hexagons are drawn
(`MIN_HEXAGONS`) and they hold at least 50 records (`MIN_RECORDS`); a bird under either has none, and its
page shows no chip for one. The site reads the outcome from the list of the birds, never a number.

## Made-up counts

They are for the tests and for pictures, and never reach the site.

- `made_up.py` writes made-up counts in the file's shape. Its file's name, or its zip's comment, says
  "made-up"; every picture drawn from such a file carries a band with the words "Made-up counts, not
  data", its heading and its text for a screen reader say the same, and its record says `made_up`.
- The way in refuses such a record, the check names a made-up piece that is planted in the data, and
  `tools/card-pages/bird-sightings.test.mjs` fails on a build that holds one.
- `made_up_site.py <folder>` makes the files the browser tests answer a page with (eight birds: both
  maps, the range alone, the sightings alone, and eight and seven hexagons). It writes only into a folder
  outside every repository and every build, and refuses any other; the folder is its own, and it stops
  before it writes anything where `site/` or `run/` holds a file that no run of its own wrote. The band is a rectangle and a line of
  text inside the picture, which no page of the site can hold, so those files have the piece without it
  and the tests lay the words over every such map themselves (`e2e/made-up-sightings.ts`).

## The files

| File | What it does |
|---|---|
| `sightings.py` | the command: reads, plans, draws, reports; `again()` makes a bird's piece from its record alone |
| `sightings_read.py` | reads the file or files (zip or table, either form), checks them, joins every line to a card by its name; reads the table of names |
| `sightings_region.py` | the regions a name can be joined for, as boxes in whole and half degrees, each edge with its reason |
| `sightings_request.py` | writes the request, and the request that follows it; sends nothing |
| `sightings_names.py` | for the cards a run found no line for: the names of GBIF's own list that could be theirs; joins nothing |
| `sightings_download.py` | reads the download's own record: the date, the DOI, the licence, and what is held of the request |
| `sightings_grid.py` | the projection; the hexagons, fixed in the map's units; how wide a hexagon is for a frame |
| `sightings_rule.py` | **every number of the rule**: the steps of shade and their colours, what is not drawn, the frame, the fallback |
| `sightings_land.py` | the map's files; which named area a point lies in |
| `sightings_words.py` | every word that stands with a map, and the text a screen reader is given |
| `sightings_draw.py` | the picture (SVG) and the piece of a page it stands in |
| `sightings_site.py` | the rule the way in and the check go by, and the file the site serves |
| `sightings_take_in.py` | the one way in |
| `sightings_check.py` | holds the repository to what the way in wrote |
| `labels-approved.txt` | the fixed words: the frame's own first, then every word the tool writes under a map, each a row of the translation workbooks (`../add-labels.py` adds them); last, the legend's line for each name that is joined for a region alone, which is a name and a place; `../add-labels.py` makes a row of it as of the others |
| `taken-in.json`, `record/` | what was taken in: every file with its SHA-256, and each bird's record |
| `keys.tsv` | the 747 cards, each with its scientific name and the number Wikidata states as its "GBIF taxon ID" (see "The table of keys") |
| `names.tsv` | the table of names: every name a line may carry for a card, where it comes from, whether a request asks for it and whether a line under it is the card's |
| `made_up.py`, `made_up_site.py`, `made-up-lists/` | made-up counts, for tests and pictures |
| `test_sightings.py`, `test_take_in.py` | the tests of the tool, and of the way in and the check |
| `red_run.py` | shows every test of the two files red, each with a fault planted for it |
| `sample/` | puts a piece into a copy of a handed-over page, and takes pictures of local pages, to look at |

## How a line finds its card

**By its name.** A line of the file carries a key (`specieskey`) and a name (`species`). The name decides:
the table of names, `names.tsv`, has a row for every name a line may carry for a card, and a line whose
name stands there is that card's. **A key's form never stops the reading.** In a download a key is a code
of capital letters and figures, and on some lines a whole number; either is kept as text, as the file
wrote it, and a bird's record keeps the keys its lines came under and the names. A line whose name is no
card's (or a table without the column `species`) goes by its key where that is a number the table of keys
has; the report says how many lines were joined that way, and every other line is counted as no card's
(`no-card.tsv`, by key and name). A name under two keys, and a card whose lines came under two names, are
said in the report; their squares are added up.

`names.tsv` has, for each row:

| Column | |
|---|---|
| `card_id`, `scientific_name` | the card, as the table of keys has it |
| `name` | a name a line may carry: two or three words |
| `kind` | what the name is to the card (below) |
| `asked` | `yes`: the full request asks for it. `follow-up`: a request that follows the full one does. `no`: no request does |
| `joined` | whether a line under the name is the card's: `yes`; `no`; `to be confirmed`; `confirmed on <day>` (the day of a person's yes, or the day a card's own name that waited was settled by the card's printed name against the checklist: the source says which) |
| `region` | empty, or the one region the name is joined for (`sightings_region.py`) |
| `source` | where the name comes from: a file of this repository, or a document that was read, with the statement. No name is written from memory |

**A name belongs to exactly one card**, and the tool refuses a table that says otherwise, naming both
cards. The kinds, and where each comes from:

| Kind | The name | Its source |
|---|---|---|
| `card` | the card's own scientific name | `keys.tsv`; where the name waits for a yes, the species' review speaks of it, or it is joined for a region, a second ground that says why; where it was settled, a ground that says how and who chose (below) |
| `earlier-request` | a name the tool's first request asked a card by | that request's own list |
| `species-of-race` | the first two words of a card's name of three: the whole species of a card that is one race of it | `keys.tsv` |
| `wikidata-taxon-name`, `wikidata-alias`, `wikidata-synonym` | the taxon name of the card's item at Wikidata, an English alias of it that is a scientific name, or the taxon name of an item it names as a synonym | the statement, with the item, its revision and the day it was read |
| `gbif-list` | the name GBIF's own list of names files the bird under, tied to the card by that list alone | the list, and the day a person confirmed it |
| `ebird` | the name eBird's taxonomy has for the card's bird | `scripts/species/ebird-match.json` |
| `old-book` | a name an old book prints for the card's bird | where the name is printed, and every step that ties it to the card's bird (below) |

Which names are asked and joined:

- A card's own name is asked by the full request. It is joined, with one exception.
  **Where the repository's review of the species (`scripts/species/overrides.json`) says that a card's
  printed name is another bird's today, or names a species as it was before a split, and GBIF's list of
  names holds another name of that split, the card's own name waits for a person's yes**: its lines would
  draw another bird, or a part of the card's bird. Its cell says `to be confirmed`, its lines are read and
  counted apart, and they give the card no square until the cell says `confirmed on` and the day. Such a card
  has a map only from another name of its bird that the table joins.
  Two names wait: `Tyto alba` (the Barn Owl, card 22) and `Setophaga petechia` (the Yellow Warbler, 707).
  Each row's source quotes the review's words and says which other name of the split GBIF's list holds. For
  both the review names the card's bird of today (`Tyto furcata`, `Setophaga aestiva`); that name is a row
  of the kind `ebird`, and it has its own yes, answered on 10 December 2026: its cell says `confirmed on
  2026-12-10`, a request that follows the full one asks for it, and the card's map is drawn from its lines.
  The card's own name goes on waiting beside it: its lines stay counted apart, and no square of them is
  drawn.
  **A name that waited so can be settled by the card's printed name against the checklist**, as answered on
  12 December 2026. Where a card prints a species as it was before a split, every species of the split is
  the card's bird, so the lines under the card's own name are the card's. Two names were settled so, and
  each cell says `confirmed on 2026-12-12`. Each row keeps the review's words, and a ground of its own says
  how the name was settled, gives the species of the split as the checklist has them (a code, the category
  and the two names of each), and says who chose: a language model, and no person held the choice.
  `Anthus novaeseelandiae` (the Australasian Pipit, 264) is joined for "Australia, Tasmania and New Zealand"
  alone, because the name also holds squares in other lands. What GBIF files under the
  other name of the split (`Anthus australis`) is in no download: a request that follows the full one would
  ask for it.
  `Campylorhynchus rufinucha` (the Rufous-Naped Wren, 672) is joined whole: its lines lie on the lands of
  the card's bird, from Mexico to Costa Rica, but for stray squares. The checklist gives the name itself
  to one of the split's three wrens, and what GBIF files under the names of the two others
  (`Campylorhynchus humilis`, `Campylorhynchus capistratus`) is in no download. The map is thin south of
  Mexico; whether those two names hold what it lacks there was not checked. A request that follows the full
  one would ask for those two names.
  A fifth name the review speaks of, `Cinnyris jugularis` (the Olive-Backed Sunbird, 410), is joined: GBIF's
  list holds neither of the two names that were split from it, so the name is the card's whole bird there,
  and the row's source says so.
  **A card's own name under which the look at its map found another card's bird is joined for one region
  alone.** One is: `Phoenicopterus ruber` (the American Flamingo, 601). The maps of the first downloads had
  its hexagons in Africa and Europe as well as in the Americas, and the flamingo of Africa and Europe is
  another card's bird (the Greater Flamingo, 138, `Phoenicopterus roseus`): GBIF files birds of both cards
  under the one name. The review of the species says nothing of it, and the name itself was never in doubt:
  the checklist has the American Flamingo as a species of its own. The name waited (`to be confirmed`) until
  it was settled by the card's printed name against the checklist, as answered on 12 December 2026. It is
  joined for "the Americas" alone: its squares elsewhere are counted apart, and the other card's map is drawn
  from the lines of its own name. The row's source says which look, where the hexagons lay, which card the
  other bird is and how the name was settled, with the checklist's own code, category and name for each of
  the two birds, and holds no count of a download. It also says who chose: a language model, and no person
  held the choice.
  The request asks for a name that waits, or that is joined for a region, as for any card's own name: it is
  the request that ran.
- A name of the card's Wikidata item is joined. It is asked, in a request that follows the full one, where
  GBIF's list of names holds it (the row's source says so, with the day of the list); the others are not
  asked.
- **A name tied to its card by GBIF's list alone, or by eBird's taxonomy alone, is joined by a person's
  yes and in no other way.** Until then its cell says `to be confirmed`: its lines are read, counted apart
  in the report under the card the name is proposed for, and give the card no square and no map. The yes
  is one changed cell, `confirmed on` and the day.
- **A name of an old book says where it is printed and how it is tied to the card's bird.** A ground of
  its source reads `printed for the bird in <the book> (Internet Archive, <the item>, leaf <its number>:
  "<the words>"); <the tie>`. The leaf is the leaf of the book's scan at the Internet Archive. The words
  are the scan's text as a machine read it, letter for letter with its misreadings, or, for a name that
  was read on the picture of its page, the line as it was read there; either is cut after 200
  characters. The tie is a chain of steps from the printed name to the card's own name, each with its
  place: a later book whose account takes the one name under the other (the item, the leaf, and one or
  two lines read on that leaf: the line that enters the plate or the earlier name, and the account's
  heading or another of its lines; where the later name stands further down the leaf, the quoted lines
  show the account and not that name), a page of Wikispecies (its title, its revision and the words), the
  form of a name (a name of three words is a race of the species its first two words name), or the
  statement of the card's item at Wikidata that gives the name as an original combination or a synonym
  (both items' revisions and the days they were read). The tool refuses a source that names a book
  without a leaf and its words.
  **Where every ground of such a name has a step that Wikispecies alone gives, the name waits for a
  person's yes** (`to be confirmed`), like a name that one list alone ties to its card; the tool's test
  names the names that do. The others are joined. No request asks for a name of an old book, so no line
  of a download carries one yet. Nobody has held a chain to the books themselves: each place was read in
  the scan's text or on the picture of its page.
- **The whole species of a race is asked and never joined.** Where a card is one race of a species (a name
  of three words), the request asks for the species, because a download has no lines under a race's name;
  the lines are counted apart, and the card gets no map: a line of the species is not a line of the race.
  Where the species is another card's own name, it is that card's and is not asked for the race.
- **A name can be joined for a region alone.** GBIF files the Australian Zebra Finch under a name that
  also holds another finch, of the Lesser Sundas, and introduced birds elsewhere; the name is the card's
  inside "mainland Australia and Tasmania" and nowhere else. Squares of the name outside the region are
  read, counted apart in the report ("outside the card's region") and never drawn or added to the card's
  numbers. The legend of such a map has one line more, `records filed under T. guttata, Australia only`:
  the name by its first letter and its second word, and the region's short word. A region is boxes in whole
  and half degrees, each edge with its reason, in `sightings_region.py`; nothing of it is drawn.
  **A card's own name can be joined for a region alone as well.** Its row's source then says why in a second
  ground, after ` | `, as the source of an own name that waits does; the tool refuses a table whose row names
  a region for a card's own name without it.
  The regions, each with the short word its line says:

  | Region | Short word | What its boxes hold |
  | --- | --- | --- |
  | `mainland Australia and Tasmania` | Australia | the mainland with the islands in its coast's own squares, and Tasmania |
  | `the Americas` | the Americas | the Americas as the map base draws them (its area `un-americas`): North, Central and South America with Greenland, the Caribbean, the Galapagos Islands, the Falkland Islands, South Georgia and the South Sandwich Islands; Hawaii and Easter Island are out |
  | `Australia, Tasmania and New Zealand` | Australia and New Zealand | the first region's boxes, the islands of the strait between the mainland and Tasmania, New Zealand's main islands with the islands to their south, and the Chatham Islands |
  | `South-East Asia, New Guinea and Australia` | South-East Asia to Australia | South-East Asia as the map base has it (its area of South-Eastern Asia, from Myanmar to the Philippines and East Timor), New Guinea with the islands off it as far as 154 east, and the first region's boxes; Bougainville and the islands beyond it are out |

  **The legend's line of a name that is joined for a region is a fixed word of `labels-approved.txt`**, one
  line for each such name, and `../add-labels.py` makes a row of the translators' sheets of it as of every
  line of the list. The first region's line is such a row; the lines of the names that were joined for a
  region after it are no rows yet, and the script's next run makes them rows. No language has translated
  one: every language shows it as it is written, a name and a place.

  **A card's own name that holds two groups of the checklist is joined for the lands of the card's group
  alone.** One is: `Mirafra javanica` (Horsfield's Bushlark, 297). The checklist has the name as one
  species with two groups, one from Africa to India and one from South-East Asia to Australia, and GBIF
  files both under it; the card, of the Oceania expansion, prints the name the bird had as the second
  alone. As answered on 12 December 2026 the name is joined for "South-East Asia, New Guinea and Australia"
  alone, and its squares from Africa to India are counted apart. The name never waited: its cell goes on
  saying `yes`, and the second ground of its source says why it is narrowed, with the checklist's code,
  category and names for the species and its two groups, and that a language model chose and no person
  held the choice. Over land the region's west edge lies in a gap of the name's own squares, 12.5 degrees
  wide, which the edge's reason states; where a box cannot follow a border over land (the north of Myanmar,
  the north of Vietnam) it holds a strip of India, of Bangladesh and of China, where the name has no square.

  **No box lies across the meridian of 180 degrees.** A square's longitude runs from 180 west to the square
  that ends at 180 east, so a region that reaches over the meridian has a box that ends at 180 east and
  another that begins at 180 west (the Americas have the Aleutian Islands on both sides of it, and New
  Zealand the Chatham Islands beyond it). The tool
  refuses a box whose edges do not run from west to east inside the world, and a record at 180 degrees
  exactly is counted with the square that begins at 180 west.

**GBIF's own list of names** is a small download (a line for every name GBIF files records of birds under:
`specieskey, species, genus, family, records`). With it and a run's folder,

    python3 -I -B scripts/bird-side/sightings/sightings_names.py <the list> --run <run> --out <a table>

writes, for every card the run found no line for, the card's names that the list holds and the list's
names in the card's genus that are no card's, each with its records. It is a proposal for a person to
read: it joins nothing and changes no table.

## The table of keys

`keys.tsv` is, byte for byte, the table the tool's first request was made from. Its number
(`gbif_taxon_id_on_wikidata`) is the statement "GBIF taxon ID" of the bird's item at Wikidata
(`wikidata_item`; Wikidata's statements are CC0). It was read from Wikidata and not from GBIF: from copies
of the items that were at hand when that request was written, and no request was made for the table.
**The day those copies were fetched and the query they came from are written down nowhere in this
repository** (`scripts/species/wikidata.json`, which holds other statements of the cards' species at
Wikidata, says both of its own data and holds no such id).

**These numbers are Wikidata's statements and not the keys of a download.** A download's `specieskey` is a
code, or a number of another kind, so no request asks by them any more and a line is not looked up by
them first. The table stays as the list of the cards with their scientific names, which the table of names
is held to, and as what a line without a card's name falls back on.
Of the 747 cards 742 have one number, two have two (the Spotted Sandpiper and the Lesser Spotted
Woodpecker) and three have none (the Northern Goshawk and the Neotropic Cormorant, whose items have no such
statement, and the Green Pheasant, which has no item).

## The tests

    python3 -I -B scripts/bird-side/sightings/test_sightings.py
    python3 -I -B scripts/bird-side/sightings/test_take_in.py
    python3 -I -B scripts/bird-side/sightings/sightings_check.py
    python3 -I -B scripts/bird-side/sightings/red_run.py -o <a file for its account>

`npm run test:data` runs the first three (`test/bird-sightings.test.mjs`); the last is run by hand after a
change to the tool, and ends with 1 when a test stays green under a fault of its own.
The tests' files are made up (`made_up.py`): the five birds with the numbers of the table of keys, the same
birds with codes for keys and with a case of every way a line can find or miss its card (`codes`), the
file of a request that follows it (`follow-up`), a table without squares (`probe`) and a list of names
(`names-list`).
The tests read the repository's map (`scripts/bird-side/map`, or `BIRD_MAP_DIR`), the birds' lists for
their range maps (`scripts/bird-side/record/map`, or `BIRD_MAP_LISTS`) and the range maps' own rule
(`scripts/bird-side/build/tools/map_rule.py`, or `BIRD_MAP_RULE`): the frame of a map of sightings is held
to that rule. They also read the repository's review of the species the cards name
(`scripts/species/overrides.json`, or `BIRD_SPECIES_REVIEW`), which the table of names is held to.

## What is assumed of the file

- The first form's columns: `specieskey, species, lat_cell, lon_cell, records, years, datasets`; the square's
  south-west corner is `lat_cell / 2`, `lon_cell / 2` degrees.
- The second form's column `cell`: a code such as `E010N52A`. How the degrees and the letter are read is an
  assumption, written out in `sightings_read.cell_square`, with a switch for each (`--cell-degrees`,
  `--cell-letters`); the report says what the file itself shows of it.
- One line for a key, a name and a square. A square under two keys or two names of one card is added up.
- A table without squares (no `lat_cell` and `lon_cell`, no `cell`) that counts its records by a column such
  as `license` or `basisofrecord` is read for its names and its counts: the report and the tables are
  written, and no map.

## What the rule does not stop

**A card's own name can hold more than the card's bird, or less of it.** The table holds a card's own
name back only where the repository's review of the species says that the name is another bird's today or
a part of the card's bird, and GBIF's list holds another name of the split (the names above: two wait, and
two were settled by the card's printed name against the checklist). A name that was settled so is the
card's bird and can still be a part of it alone: the Rufous-Naped Wren's map and the Australasian Pipit's
are drawn from the lines under the card's own name, and what GBIF files under the other names of the split
is on neither map until a request asks for those names. A split
that the review does not speak of, a name under which GBIF files a second bird, or a bird whose records
GBIF files under a name the table lacks is not seen by anything here: the map is drawn from the lines of
the names the table joins, whatever they hold. `joined.tsv` has, for every card, the lines and the records
that came under each name, and `sightings_names.py` proposes names for the cards that got no map for want
of lines of their own; nothing compares a map with where the bird lives. That look is a person's, map by
map, before a map is taken in, and what it finds is one changed cell of the table: the American Flamingo's
own name waited by it, and is joined for the Americas alone since (above).

**A region does not say which bird a record was.** Inside a region every line of the name is drawn, whatever
bird it was: a bird that was kept and got out is drawn like a wild one, and a bird of the other kind that
strayed into the region, or was filed there by mistake, is drawn too. Outside the region nothing of the name
is drawn, also where the card's bird did stray there. A region is boxes of whole squares: it holds the sea
between its lands as well, and it is as good as the reasons of its edges, which `sightings_region.py` has
beside each edge and the tool's tests hold to the map base.

**A line without a name goes by its key, whatever the table says of the card's name.** A name that waits
for a yes is held back by the name. A file without the column `species`, or a line whose cell there is
empty, has no name to wait for: such a line is joined by a number of the table of keys, also for a card
whose own name waits, and gives the card a square. A line without a name in one file and a named line of
the same bird in another are added up, and the report then lists an empty name among the names the card's
lines came under. A download as GBIF writes it has a name on every line, and `REPORT.md` says how many
lines were joined by their key alone, so a run with such lines shows it.

One far square with reports from two different years is drawn, and the frame goes round every drawn hexagon.
So a few far records can widen a bird's frame and its hexagons, until fewer than eight are left and the bird has
no map. `REPORT.md` names every bird for which a small far group (hexagons that touch no other group and hold
under 1% of the drawn records together) decides the frame, the width or the outcome; `birds.tsv` has the
numbers. `sightings_rule.far_groups` is where it is worked out; nothing is left out by it.
