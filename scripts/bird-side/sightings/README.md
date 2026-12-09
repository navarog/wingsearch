# The map of recorded sightings

A bird's page can show where the bird has been reported since 2000: the map base that the range maps use,
and hexagons on it, darker for more records. The counts come from GBIF, as one download that the site's
owner makes (how many records of a bird each half-degree square of the world holds).

This folder holds the tool that draws the maps, the one way they come into the repository, the check that
holds the repository to it, and the maps' records. [RULES.md](RULES.md) says what a map rests on and what
it may say. The page's side of it, one frame for a bird's two maps, is in `src/app/bird-sightings/`, and
`CLAUDE.md` has a section on it ("The map of recorded sightings").

**No bird has such a map yet**: the download has not been made. The tool, the way in and the frame are
built and tested on made-up counts, which never come in.

Standard library of Python 3.9 or later. No package. Nothing here asks GBIF, `doi.org` or any other host
for anything, in a command, a test or a check.

## From a download to the site, in order

A download comes as two files: `gbif-<key>.zip`, the counts, and `gbif-<key>.meta.json`, GBIF's own record
of the download, saved as it came. Keep both outside the repository.

**1. Draw every bird's map** (from the repository's top folder; `<run>` is a new folder outside it):

    python3 -I -B scripts/bird-side/sightings/sightings.py gbif-<key>.zip --meta gbif-<key>.meta.json \
        --keys scripts/bird-side/sightings/keys.tsv --map scripts/bird-side/map \
        --index src/assets/data/bird-side/index.json --cards all --out <run>

It reads the date, the DOI and the licence from the download's own record, so nobody types them, and
writes into `<run>`: `REPORT.md`, `birds.tsv` (a line for each of the 747 cards), `no-card.tsv`, and for
each bird that gets a map `<bird>.json` (its record), `<bird>.html` (the piece of a page), `<bird>.svg`
(the picture alone), and `seen.css`. `REPORT.md` has the table of what the pages will show:

| What the page shows | |
|---|---|
| both views, Sightings first | a bird that has the part "The bird" and gets a map |
| Range only | a bird that has the part and gets no map |
| Sightings alone | a bird without the part that gets a map |
| neither | a bird without the part and without a map |

It stops with one plain sentence, and writes nothing, on a file that is not what it reads (with the number
of the line), and on a record of the download

- that lacks `key`, `doi`, `license`, `created` or `status`;
- whose `status` is not a finished download's (`FINISHED` in `sightings_download.py`: the word was written
  from memory and has not been read in GBIF's documents; the sentence prints the word the record has, and
  that constant is the one line to change);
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
  the date or the licence;
- a bird is no card of the site;
- a piece is not what its record makes again, byte for byte, with the repository's map (`sightings.again()`);
- a text of a piece is neither a line of `labels-approved.txt` nor one of the record's named texts
  (`left-out`, `beyond`, `hexagon`, `credit`);
- the markup holds anything the site's lists do not let in (the lists are `scripts/bird-side/check.py`'s,
  as they are), or a line that is not the coast's;
- a bird with fewer than eight drawn hexagons has a map;
- the run's table and its records do not fit, or the records are not all of one download.

**3. Look**, then commit. `npm run test:data` holds every file to its hash and to the rule
(`sightings_check.py`, through `test/bird-sightings.test.mjs`).

**4. The browser tests.** The frame's own tests answer their pages with made-up maps and do not change.
Some tests of other files speak of a bird's page as it is while no bird has a map: of a part that is its
record's texts and no other, of a part that is the passed page element for element, of a page without the
part that has no `app-bird-side`. They go red with the first maps and have to say what is so then;
`e2e/README.md` names them, under the frame's tests.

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
| `sightings_read.py` | reads the file (zip or table, either form), checks it, joins every line to a card |
| `sightings_download.py` | reads the download's own record: the date, the DOI, the licence, and what is held of the request |
| `sightings_grid.py` | the projection; the hexagons, fixed in the map's units; how wide a hexagon is for a frame |
| `sightings_rule.py` | **every number of the rule**: the steps of shade and their colours, what is not drawn, the frame, the fallback |
| `sightings_land.py` | the map's files; which named area a point lies in |
| `sightings_words.py` | every word that stands with a map, and the text a screen reader is given |
| `sightings_draw.py` | the picture (SVG) and the piece of a page it stands in |
| `sightings_site.py` | the rule the way in and the check go by, and the file the site serves |
| `sightings_take_in.py` | the one way in |
| `sightings_check.py` | holds the repository to what the way in wrote |
| `labels-approved.txt` | the fixed words: the frame's own first, then every word the tool writes under a map; each is a row of the translation workbooks (`../add-labels.py` adds them) |
| `taken-in.json`, `record/` | what was taken in: every file with its SHA-256, and each bird's record |
| `keys.tsv` | the 747 cards with their keys at GBIF (a copy of the table the request was made from; see "Where the keys are from") |
| `made_up.py`, `made_up_site.py`, `made-up-lists/` | made-up counts, for tests and pictures |
| `test_sightings.py`, `test_take_in.py` | the tests of the tool, and of the way in and the check |
| `red_run.py` | shows every test of the two files red, each with a fault planted for it |
| `sample/` | puts a piece into a copy of a handed-over page, and takes pictures of local pages, to look at |

## Where the keys are from

`keys.tsv` is, byte for byte, the table the request for the download was made from. A key
(`gbif_taxon_id_on_wikidata`) is the statement "GBIF taxon ID" of the bird's item at Wikidata
(`wikidata_item`; Wikidata's statements are CC0). It was read from Wikidata and not from GBIF: from copies
of the items that were at hand when the request was written, and no request was made for the table.
**The day those copies were fetched and the query they came from are written down nowhere in this
repository** (`scripts/species/wikidata.json`, which holds other statements of the cards' species at
Wikidata, says both of its own data and holds no such id).

Of the 747 cards 742 have one key, two have two (the Spotted Sandpiper and the Lesser Spotted Woodpecker;
both keys are asked for, and a square under both is added up) and three have none (the Northern Goshawk and
the Neotropic Cormorant, whose items have no such statement, and the Green Pheasant, which has no item);
the request asks for those three by name, and the tool finds them by name.
**No key was checked against GBIF**: whether it is the key GBIF files the species' records under. A key that
GBIF treats as a synonym brings no lines, and that bird has no map; the run's report lists the cards
without a line.

## The tests

    python3 -I -B scripts/bird-side/sightings/test_sightings.py
    python3 -I -B scripts/bird-side/sightings/test_take_in.py
    python3 -I -B scripts/bird-side/sightings/sightings_check.py
    python3 -I -B scripts/bird-side/sightings/red_run.py -o <a file for its account>

`npm run test:data` runs the first three (`test/bird-sightings.test.mjs`); the last is run by hand after a
change to the tool, and ends with 1 when a test stays green under a fault of its own.
The tests read the repository's map (`scripts/bird-side/map`, or `BIRD_MAP_DIR`), the birds' lists for
their range maps (`scripts/bird-side/record/map`, or `BIRD_MAP_LISTS`) and the range maps' own rule
(`scripts/bird-side/build/tools/map_rule.py`, or `BIRD_MAP_RULE`): the frame of a map of sightings is held
to that rule.

## What is assumed of the file

- The first form's columns: `specieskey, species, lat_cell, lon_cell, records, years, datasets`; the square's
  south-west corner is `lat_cell / 2`, `lon_cell / 2` degrees.
- The second form's column `cell`: a code such as `E010N52A`. How the degrees and the letter are read is an
  assumption, written out in `sightings_read.cell_square`, with a switch for each (`--cell-degrees`,
  `--cell-letters`); the report says what the file itself shows of it.
- One line for a key and a square. A square under two keys of one card is added up.

## What the rule does not stop

One far square with reports from two different years is drawn, and the frame goes round every drawn hexagon.
So a few far records can widen a bird's frame and its hexagons, until fewer than eight are left and the bird has
no map. `REPORT.md` names every bird for which a small far group (hexagons that touch no other group and hold
under 1% of the drawn records together) decides the frame, the width or the outcome; `birds.tsv` has the
numbers. `sightings_rule.far_groups` is where it is worked out; nothing is left out by it.
