# The map of recorded sightings

A tool that turns a file of counts (how many records of a bird each half-degree square of the world holds)
into a map for the bird's page: the map base that the filled maps use, and hexagons on it, darker for more
records. It is built and tested on **made-up counts**; the file it is made for has not been seen.

Standard library of Python 3.9 or later. No package, no request to any host.

## The one command

    python3 -I sightings.py <the zip, or its table> --keys keys.tsv --map <folder> --out <folder> \
            --date "<date>" --doi <DOI> --licence "<licence>" [--index <the site's index of its pages>]

`--map` is the folder with `base.svg`, `areas.json` and `frames.json` (`scripts/bird-side/map`). It writes
`REPORT.md`, `birds.tsv`, `no-card.tsv` and, for each card of `--cards` (five by default, `all` for every
card), `<bird>.svg`, `<bird>.html`, `<bird>.json`, and `seen.css`. The head of `sightings.py` says what each is.

`<bird>` is the bird's name in small plain letters with hyphens (`swainsons-hawk`, `kakapo`), the way the site
names its pages. With `--index` (`src/assets/data/bird-side/index.json`) a bird that has a page gets the name the
site gave it. What the index says is read as a name only: anything else is refused.

A broken file is refused with one plain sentence and the number of the line (exit 2); nothing is written.
So is an index that is not one, a `--cards` that names no cards, and a folder for `--out` that holds a file
the command did not write. What an earlier run of the command left in the folder is taken away before
anything is written, so the folder holds what the last run wrote and nothing else.
A download without `--date`, `--doi` and `--licence` gets its report and no map (exit 3): a map carries its credit.

## The files

| File | What it does |
|---|---|
| `sightings.py` | the command: reads, plans, draws, reports |
| `sightings_read.py` | reads the file (zip or table, either form), checks it, joins every line to a card |
| `sightings_grid.py` | the projection; the hexagons, fixed in the map's units; how wide a hexagon is for a frame |
| `sightings_rule.py` | **every number of the rule**: the steps of shade and their colours, what is not drawn, the frame, the fallback |
| `sightings_land.py` | the map's files; which named area a point lies in |
| `sightings_words.py` | every word that stands with a map, and the text a screen reader is given |
| `sightings_draw.py` | the picture (SVG) and the piece of a page it stands in |
| `made_up.py` | a seeded maker of made-up counts in the file's shape (five birds; a large file to time the reading) |
| `test_sightings.py` | the tests |
| `red_run.py` | shows every test red with each fault planted for it (some tests have several); `TEST-RED.txt` is its last account |
| `keys.tsv` | the table of keys the tests read (a copy of the one the request was made from) |
| `sample/page_copy.py` | puts a bird's piece into a copy of its handed-over page, to look at |
| `sample/sheet.py` | one page with each bird's map of today beside its map of sightings |
| `sample/shoot.cjs` | pictures of local pages in a headless browser, and what was measured on them |
| `sample/measures.py` | what `shoot.cjs` measured, as one page of text |

## The tests

    BIRD_MAP_DIR=<the map's folder> python3 -I test_sightings.py
    BIRD_MAP_DIR=<the map's folder> python3 -I red_run.py -o TEST-RED.txt

The tests also read the birds' lists for their filled maps (`../record/map` beside the map's folder, or
`BIRD_MAP_LISTS`) and the filled maps' own rule (`../build/tools/map_rule.py`, or `BIRD_MAP_RULE`): the frame
of a map of sightings is held to that rule.

## What a map from made-up counts looks like

Its file's name, or its zip's comment, says "made-up". Every picture drawn from such a file carries a band
with the words "Made-up counts, not data", its heading and its text for a screen reader say the same, and its
credit keeps the places of the date, the DOI and the licence open. `made_up.py` refuses to write a file whose
name does not say so.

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
