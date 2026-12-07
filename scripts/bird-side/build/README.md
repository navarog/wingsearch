# How the twenty bird pages are made and tested

Everything here is Python 3 (standard library only, run with `-I`) and Node (no module). Nothing here makes
a request to another host.

| Folder | What it holds |
|---|---|
| `page/` | `make.py` (writes the pages and the record), `specs/` (what each page says, statement by statement, with the doubts noted while writing), `page.css` and four small sheets a page gets only when it needs them (`page-more.css`, `page-long.css`, `page-fit.css`, `page-lines.css`), `fonts/`, `icons/` and `icons.json`, `labels-approved.txt` (the page's own words), `pictures-read.json` (a second reader's verdict on every line that describes or credits a picture), `paper-colours.json`, the two lists of Wikidata's figures (`wikidata-records.json`, `wikidata-figures.json`), the tests and the red runs (below), and the job files of the pictures and measures. |
| `data/` | The proved data of the twenty birds in one form, the Wood-Pigeon's length (`_compare.json`), what was read of Wikidata for a weight (`wikidata/`, `wikidata-twenty.json`). |
| `tools/` | The tools that make and prove the data (`booktext.py`, `build_data.py`, `proof.py`, `scan.py`, `second.py`, `second_merge.py`, the lists `books.json`, `works.json`, `sources.json`, `in/`); the passages added for the pages (`add_picks.py`, `add_picks_2.py` to `_4.py`; each names its birds at its head), and likewise the pictures and icons (`add_figures_*.py`, `add_icon*.py`: kept as the record of how each was taken or cut, not run again here); the map (`map_build.py` with `map_borders.py` and `map_fit.py`, `map_rule.py`, `test_map.py`, `test_map_lists.py`, `test_borders.py`, the red runs, `map_count.py`, `map_samples.py`); that the map draws no line between two areas (`map_seams.py` and `test_seams.py` for the base alone, `page_maps.py`, `page_maps.mjs` and `test_page_maps.py` for the map inside each page, their red runs, `shoot_maps.mjs`; `map_sheets.py` and `picture_diff.mjs` make and compare pictures for looking at; `border_words.py` lists the texts of the pages that still speak of a border or a line; `box_sentence.mjs` measures in a browser whether a reader sees the first sentence of the box "About this map", `box_sentence_red_run.py` shows that measure red); what is handed to second readers and taken back (`readings.py`, `checks.py`, `pictures.py`); Wikidata (`wikidata_read.py`, `wikidata_hold.py`, `wikidata_figures.py`, `wikidata_weight.py`); the browser (`shoot.mjs`, `keys.mjs`, `pop_scroll.mjs`, `figure_fit.mjs`, `figure_lines.mjs`; `closed.sh` starts a command where no network can be reached); `paper_colour.py`, `fontcheck.py`, `sources_md.py`, `doubts_md.py`. |
| `figures/` | The pictures on the pages, with `figures-made.json`. |
| `second/` and the other `second-*` folders | The second readings: cut-outs of the page pictures with the words given and the answers; the plain sentences with their passages; the reasons why a place is not drawn; every map fill against the book's words; the "read for it, and not found" notes; whose a measure is; the food pictures against their words. Each round is a file `<kind>-<round>.json` with its `-result.json`; a later round holds only what changed since the one before. `second/briefs/` holds what the readers were told (but for the names of the tools they worked with, which are put in plain words). |
| `sources/` | The pinned source files (text layers, scan data, page pictures, item pages); `tools/sources.json` lists every one with its address, size and SHA-256. |
| `natural-earth/` | The six files of Natural Earth the map base is built and tested from (public domain), under the names they were kept by. `../map/areas.json` holds the address, size and SHA-256 of the five the base is built from (`sources`: the four that give the shapes; `borders.disputed_areas`: the fifth); the sixth, the disputed areas at 1:10m, is read by `tools/test_borders.py` only and is pinned in `../map/RULE.md` ("The source"). |

## To run

The proof and the tests read the scans' text layers and page pictures, and refuse a file whose SHA-256 is
not the listed one.

    export BIRD_SIDE_SOURCES=<this folder>/sources

    python3 -I page/make.py                 the twenty pages, FACTS.tsv, PAGE-TEXTS.tsv, the side-by-side table, the candidates, the map lists
    python3 -I page/test_facts.py           the record test: 24 tests
    python3 -I page/test_checks.py          whose a measure is; which picture stands under which word: 4 tests
    python3 -I page/test_pages.py           the food icons, words that do not belong on a page, the paper colours: 9 tests
    python3 -I tools/test_map.py            the map's rule: 33 tests
    python3 -I tools/test_map_lists.py      the twenty map lists: 14 tests
    python3 -I tools/test_wikidata_read.py  what is read of Wikidata's item pages holds no markup: 4 tests
    python3 -I tools/test_borders.py        the places where it is not settled whose land it is, each built as borders.json says: 51 tests
    MAP_SEAMS_PORT=<port> tools/closed.sh python3 -I -B tools/test_seams.py        the base draws no line between two areas and leaves no seam: 8 tests, four on pictures
    PAGE_MAPS_PORT=<port> tools/closed.sh python3 -I -B tools/test_page_maps.py    the same for the map inside each of the twenty pages: 8 tests, three on pictures
    python3 -I tools/border_words.py        the texts of the pages that still speak of a border or a line, held against the doubt that lists them

    python3 -I page/red_run.py <file>       the record test red on changed copies, then green; likewise
    python3 -I page/red_run_2.py <file>     red_run_3.py, red_run_4.py and red_run_5.py (each plants its own faults
                                            and names the words the tests must answer with)
    python3 -I page/red_run_6.py <file>     the first sentence of the box "About this map", changed in nine ways
    python3 -I tools/map_red_run.py <file>        the map tests on two changed copies of the rule
    python3 -I tools/map_red_run_lists.py <file>  the list tests on nineteen changed copies of a list
    python3 -I tools/borders_red_run.py <file>    every case of borders.json built another way than the file says
    MAP_SEAMS_PORT=<port> tools/closed.sh python3 -I -B tools/seams_red_run.py <file> [--was <tools> <map> "<words>"]
                                                  the seam tests on a base as it was (the tools and the map folder of
                                                  that time) and on five changed copies of the tools, then green
    PAGE_MAPS_PORT=<port> tools/closed.sh python3 -I -B tools/page_maps_red_run.py <file>
                                                  the tests of the maps inside the pages on five changed copies of a
                                                  page (a stroke put back in three ways, a seam left open in two),
                                                  then green; writes ../map/PAGE-SEAMS*.txt and .json
    BOX_SENTENCE_PORT=<port> tools/closed.sh python3 -I -B tools/box_sentence_red_run.py <file>
                                                  is the first sentence of the box "About this map" shown to a
                                                  reader who opens the box? The measure of box_sentence.mjs on six
                                                  changed copies of a page, then on the twenty pages

    SHOOT_PORTS=<lo>-<hi> node tools/shoot.mjs <port> page/shots-job.json      pictures and shots/measured.json
    SHOOT_PORTS=<lo>-<hi> node tools/shoot.mjs <port> page/sweep-job.json      measures at 32 widths
    SHOOT_TEXT_SIZE=20 ... page/text-size-job.json                              the same with larger text (20, 24)
    node tools/figure_fit.mjs <port> page/figures-job.json                      every large figure on one line?
    node tools/figure_lines.mjs <port> <out.json> ../mock/*.html                the same, by another measure

The picture tests and their red runs start a headless browser (the Chromium headless shell that Playwright
keeps in the home cache, driven over a port of this machine; no module). Every host name is mapped to nothing
in it; it is best started where no network can be reached at all. `tools/closed.sh <the command>` does that:

    unshare -rn sh -c 'ip link set lo up; exec unshare -U --map-user=1000 --map-group=1000 "$@"' closed <the command>

The second `unshare` is needed. Inside the first the user is root, the tools start Chromium without
`--no-sandbox`, and Chromium does not start as root: with `unshare -rn sh -c 'ip link set lo up; <the command>'`
alone every picture test ends with "the browser did not start". The second makes the user a plain one again,
inside the same closed network. The same holds for every tool here that starts the browser (`shoot.mjs`,
`shoot_maps.mjs`, `page_maps.mjs`, `box_sentence.mjs`, `pop_scroll.mjs`, `keys.mjs`, `figure_fit.mjs`,
`figure_lines.mjs`).
With `-I` Python does not read `PYTHONDONTWRITEBYTECODE`; `-B` beside it keeps the folders free of
`__pycache__`.

`make.py` writes into the folder above this one when this folder is called `build` and stands beside
`mock/`; `MOCK_OUT_DIR` names another folder. `NOT_ON_A_PAGE=<file>` gives `test_pages.py` a list of
patterns (one on a line) that no page may hold, beside the paths of a machine it always looks for.

## What holds a page

The record test holds every text of a page. A statement has its line in `FACTS.tsv`; every other text has
its line in `PAGE-TEXTS.tsv`, which says what it is made from, and the test makes it again from that. The
page on the disk must be, byte for byte, what `make.py` makes today. What a script cannot judge is held by
a second reader's recorded verdict, and the test fails when a text has changed since it was read: a plain
sentence against its passages, a reason why a place is not drawn, a map fill against the book's words, a
"read for it, and not found" note, a line about a picture, whose a measure is, a food picture under its word.

Three things are the same on every page by rule of the generator: a row of the ruler names the sex its
figure is of, made from the label of the entry in the data; the note under "How heavy" where no weight was
found is one sentence; and a box that rests on a passage running over two pages cites both.

A page is still written for one of three forms (the key `sheet` of its spec: `page-more.css`, `page-long.css`,
or neither). With the form go the way a range is drawn on the ruler, where a figure of Wikidata's is held, and how
a long figure (two ends, or a word beside it) is kept on one line with its unit: fitted to its column
(`page-fit.css`) or set smaller (`page-long.css`). The two browser measures hold that on every page.

## To change a page

A page says only what its spec says (`page/specs/<scientific name>.json`), and a spec can only point at
entries of the proved data. A new passage: add it to the bird's picks (first and last words of the stretch
as the text layer has them, and every difference the picture of the page shows), run
`build_data.py "<scientific name>"`; cut it out for the second reading with `second.py`; take the answer in
with `second_merge.py`. A changed sentence, reason, note or fill: `readings.py state` says what has no
reading as it stands, `readings.py hand <kind> <round>` writes the hand-out, `readings.py merge` takes the
answers in. A new label of the page's own: `make.py` lists what it saw in `page/labels-seen.txt`; the test
passes only when `page/labels-approved.txt` holds it.

## The map

The base (`../map/base.svg`, with `areas.json` and `frames.json`) draws the land with the coast as its only
line and no line between two areas; a page's map is the base and a few rules that fill areas, made by
`tools/map_rule.py` from the bird's list (`../map/birds/`). The base stands inside every page, once. Where
it is not settled whose land a place is, `../borders.json` says with which area the place is filled; the
owner can turn a line there and rebuild.

The base is rebuilt with `BIRD_MAP_DIR=<this folder>/../map python3 -I tools/map_build.py` (without
`BIRD_MAP_DIR` it writes into `../../out/map`); it reads `natural-earth/` beside `tools/`, or the folder
`NATURAL_EARTH_DIR` names, and `../borders.json`, or the file `BIRD_MAP_BORDERS` names. It gives the same
bytes every time.

Every page's box "About this map" begins with one sentence, `MAP_DRAWS_NO_BORDERS` of `page/make.py`; the
record test holds it in its own words, `MAP_BOX_BEGINS` (rule 15 of `../RULES.md`). To change the sentence,
change both. The test also holds that the sentence's element is `<p class="mapnote" data-source="site">` and
carries nothing more; what a style sheet does with it, it does not hold: `tools/box_sentence.mjs` measures
in a browser, on every page at 1280x800 and 390x844, that a reader who opens the box sees the sentence, first
and whole (no suite runs it). `tools/border_words.py` reads the
pages for every text that speaks of a border or a line and fails when the doubt that lists them
(`page/doubts-general.json`) and the pages do not agree.
