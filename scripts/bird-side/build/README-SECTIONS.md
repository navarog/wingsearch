# The bird side in sections: how the twenty pages are made and tested

This build is the build of the twenty bird pages on the map base that draws no border (the first layout), with
files added. The twenty pages of the first layout are made by `page/make.py` as before, byte for byte.
`README.md` tells of that build; this file tells of what is added, and, under "What was changed in the first
layout's files", of the two files of that build that this copy changes.

Everything added is Python 3 (standard library only, run with `-I`) and Node (no module). Nothing here makes
a request to another host: the pages rest on files that were fetched once and are pinned by size and SHA-256.

## The files added

| File | What it is |
|---|---|
| `page/sections.py` | The generator of a page in sections. It reads a page's spec, the proved data of the books, the pinned Wikipedia revision and the pinned Wikidata item, and writes the page with its record. It uses `make.py` (the box behind an “i”, the bars, the rulers, the food pictures, the map with its box, the fonts) and changes nothing of it. |
| `page/sections.css` | What is new on a page in sections: how the parts stand (a phone first, two columns at a desk's width), the tiles of a part, the block of Wikipedia's own words with its licence mark, the status, the top bar with its “×”, the mark “Wikipedia” in a map's legend, the area a finger gets, and a dark theme. Read after `page.css`. |
| `page/sections/specs/<scientific name>.json` | What a page says, statement by statement: each line with the passage, sentence or statement it rests on; the map's places that rest on a sentence of Wikipedia's (`map_wikipedia`); the line under the map; what the article says of the status (`also` in the status tile, `status_read`); why the page is laid out so (`why`, two lines); facts not shown (`candidates`); what was looked for and not found (`not_found`: a plain note where the whole article has nothing of the kind; with `"stands": true` and `what` where the article has the thing in a list, a table, a caption or its box, and the page then says “Not shown:”); the doubts noted while writing (`doubts`). |
| `page/sections/links.json` | The links out, as the live site makes them: the bird's code at eBird, its name at All About Birds, its article at Wikipedia. |
| `page/sections/readings.json`, `page/sections/readings/<scientific name>.json` | A second reader's verdict on every line of ours, every note, every title or name a spec gives, every place of a map that rests on Wikipedia and every sentence about a status that is not shown. A reading keeps the line, the SHA-256 of the very words read (the line and its grounds), where the grounds stand, and the reader's note with rows of Wikipedia's words cut short; it does not keep the grounds. `readings.json` holds the first three birds, the folder one file for each of the other seventeen. |
| `page/sections/status-means.json` | The five lines that say what a Red List status means, as a second reader read them, each with its SHA-256. |
| `page/sections/icon-readings.json` | Each picture held against the word it would stand under, by a reader who saw the picture before the word. |
| `page/sections/rewritten.json` | The first wordings of the first three pages that measured close to Wikipedia's sentences, with their measures, and what stands in their place: the examples the test of the measure runs on. |
| `page/sections/labels-approved.txt` | The pages' own fixed words (headings, labels, fixed lines). A title or a name a spec gives is not on this list: it is read by a second reader and measured, and it has a row of its own in `PAGE-TEXTS.tsv` (mark `name`). `labels-seen.txt` is written by the generator. |
| `page/sections/fonts/` | Two font files of the site's own family that hold the Latin Extended letters (“ā”), taken from the site's repository (SIL Open Font License 1.1, `tools/fonts/Jost-OFL.txt`), and `fonts.json`: every font file of the build with its SHA-256 and the characters it holds, written by `tools/sections_fonts.py` and never by hand. A page carries the two files only when it has a letter the Latin files lack. |
| `page/test_sections.py` | The checker. Its head says what it holds. |
| `page/test_sections_fonts.py` | Holds `fonts.json` against the font files themselves. The one test that needs a module (fontTools, with brotli); its head says how to run it with uv, offline. |
| `page/red_run_sections.py` | The checker on changed copies: each planted change must be red (or refused by the generator), and an unchanged copy green. It runs on a base of a few pages made by the same generator (`SECTIONS_ONLY`, `SECTIONS_OUT_DIR`); a fault that needs a page the base lacks is skipped and said so. `red/RED-SECTIONS.txt` is the last record on the base of five pages, `red/RED-SECTIONS-RWB.txt` that of the one fault that needs the Red-winged Blackbird’s page. |
| `tools/sections-sources.json` | The pinned files the twenty pages rest on: address, when fetched, bytes, SHA-256, the revision read in the file. |
| `tools/sections_pin.py` | Takes a fetched file into `sources/sections/` and writes its line of the list. It fetches nothing. |
| `tools/wikipedia_read.py` | Reads a pinned article: its revision, its sections, paragraphs and sentences (`wp:<section>/p<n>/s<n>`), without notes of references (`read`). `rest` gives what stands outside the sentences: the items of lists, the rows of tables and of the box, the captions, each with its section. A page cites sentences only; `rest` is what a “not found” note is held against. |
| `tools/wikidata_entity.py` | Reads a pinned item: a statement's value, its label, its references, the revision. |
| `tools/overlap.py` | The measure of how close a line is to a sentence: the longest run of words they share, the share of the line's words inside shared runs of three words or more, and the share of its words that stand in the sentence in the same order. |
| `tools/sections_readings.py` | `hand-out <round> [slug…]` writes what a second reader is given (only what is not yet read true on its present words; for a “not found” note the whole article, lists and tables too); `merge <round> [slug…]` takes the answers back; `keep [file…]` writes a record of readings in the form that keeps no grounds. |
| `tools/sections_scrub.py` | Says which rows of five words of a bird's article stand in the notes of its spec, and writes nothing; with `--write` it cuts them out. |
| `tools/sections_handover.py <folder>` | Reads every text file of a folder that is to be handed over, but the pinned articles: no sentence of Wikipedia's whole (outside a marked block of a page, and but for a short sentence of another bird's article in a line that a second reader has read: `tools/sections_plain.py`; the same inside a book's own passage that a second reader has read), no path of a machine. `HANDOVER_NOT_READ` names files of the folder that are another's (a reviewer's notes) and are left out; the record says so. |
| `tools/sections_plain.py` | The record of plain sentences (`page/sections/plain/<Scientific name>.json`): `hand-out <round> <slug…>` writes, for the pages named, every line that holds a sentence of five to seven words of another bird's article and has no reading on its present words; `merge <round> [slug…]` takes the answers into the record (a key is read once: a second answer is refused); `check` holds every file of the record against the lines as they stand today; `hand-out-passages <round> <slug…>` and `merge-passages <round> [slug…]` do the same for a book's own passage of a page that holds such a sentence (the passage whole, the words marked; its entries stand under `passages` in the page's file, and `check` holds them against the page's data file). It holds the one function that the checker and `tools/sections_handover.py` ask before they name such a sentence. |
| `tools/sections_texts.py` | The texts of the pages for the translation line, their word counts beside the first layout's, and what each page shows of Wikipedia's own words. |
| `tools/sections_status_count.py` | For a report: how many sentences of the pinned articles speak of a status by the generator's pattern, how many a spec names, which stand beside the status. Places and counts only. |
| `tools/sections_fonts.py` | Writes `page/sections/fonts/fonts.json` from the font files' own character maps; `--check` holds the list on the disk against the files. Needs fontTools, with brotli; it is run when a font file is added, not to build a page. |
| `tools/sections_seams.py` | The base's own measure of lines and seams (`tools/map_seams.py`), on the frame of each page's map: two widths, two palettes, three pixel densities. Needs a browser. |
| `tools/sections_jobs.py`, `tools/sections_walk_read.py`, `tools/sections_keys_read.py` | The first writes the browser's jobs for every page of a folder (the walk at 390 and 1280 px, light and dark; 33 widths from 320 to 1920 px); the second reads what the browser measured and says every fault in a line (exit 1 on one); the third does the same for the keyboard and touch walk and the walk of the boxes. |
| `tools/sections_browser_chain.sh` | Every browser test of the pages, one after the other, each without a network: the walk, the widths, the keyboard and touch, the boxes that scroll, the map inside a page, the base's seams, the frames of the pages' maps. |
| `tools/sections_first_layout.sh` | Makes the first layout anew with this build, holds it byte for byte against the first layout as it was, and runs its own suites (`red/FIRST-LAYOUT.txt`). No browser. |
| `dataset/` | A fifth kind of source, a row of an open data set (AnAge): the pin of its release (`anage.pin.json`), the reader of the pinned archive (`anage.py`), the rule that makes a line of a cell by a fixed pattern (`anage_rule.py`), the record's lines and their check (`anage_record.py`), the reading of a page's record for what the page has already (`anage_stands.py`), the patterns as a second reader is given them and the readers' verdicts (`anage_read.py`, `anage-patterns-read.json`), the approved fixed words, and its own tests (`test_anage.py`, `red_run_anage.py`). It loads nothing of the build; `dataset/README.md` says what each file is. The archive is no file of the build: `ANAGE_ARCHIVE` names its place. |
| `tools/test_dataset.py`, `tools/red_run_dataset.py` | The build's part of the fifth kind, on made-up pages in copies of the build: a page of a bird with a row shows its lines and the checker holds it; the checker refuses it while a pattern is unread; each refusal of the generator; the packet, the sheet for translation, the hand-over. The second plants a fault for each test of the first. |
| `tools/shoot_sections.mjs` | The browser: pictures (a page whole or in parts, light or dark, a box open, an enlargement) and measures (what runs beyond the edge, lines cut, contrast, the area a finger gets of everything that can be tapped, by a hit test, what the page asked for). |

## To run

    export BIRD_SIDE_SOURCES=<this folder>/sources

    python3 -I page/sections.py                the twenty pages: ../sections/<slug>.html, ../sections/map/, ../FACTS.tsv, ../PAGE-TEXTS.tsv
    python3 -I page/sections.py --only "<Scientific name>"     one page, with a record of its own (FACTS-<slug>.tsv), for the writer of a page
    python3 -I page/test_sections.py           the checker
    python3 -I page/red_run_sections.py <file> the checker on changed copies, then on an unchanged one
    python3 -I tools/sections_texts.py <de.json> <fr.json>               TEXTS-TO-TRANSLATE.tsv, TRANSLATION.md, WORDS.md (the files of the birds' names from Wikidata, one a language)
    python3 -I tools/sections_readings.py hand-out <round> [slug…]       what is not yet read; `merge <round> [slug…]` takes answers back
    python3 -I tools/sections_handover.py <folder>                       before a folder is handed over

`sections.py` writes into the folder above this one; `SECTIONS_OUT_DIR` names another. `SECTIONS_ONLY` (names
of birds, with commas) makes the generator, the checker and the red run go by those birds alone.
`SECTIONS_ICONS_UNREAD=1` lets a page be built while a picture is not yet read against its word (the checker
stays red for it). `SECTIONS_LET_CLOSE=1` lets a line that is close to Wikipedia's words be built, for the
red run alone. `NOT_ON_A_PAGE=<file>` gives the checker a list of patterns (one on a line) that no page may
hold, beside the paths of a machine it always looks for.

**A line of a data set** (`{"id": "anage-weight", "ds": "weight"}` in a spec; `RULES-SECTIONS.md`, section 2) is made
of the bird's row in the pinned archive of AnAge, which lies in no folder of the build: `ANAGE_ARCHIVE` names its
place, and the generator, the checker and the red run refuse a page with such a line without it. A build whose
pages show no such line needs neither the archive nor the folder `dataset/`.

**Where the map base is.** The map is drawn by the build's own `tools/map_rule.py` on the base in the folder
`map` beside this build (`../map`: `base.svg`, `areas.json`, `frames.json`), where `make.py` looks for it
too. `BIRD_MAP_DIR` names another base and `BIRD_MAP_TOOLS` another folder of map tools; the generator
refuses a map rule that strokes more than the coast.

**The twenty pages of the first layout** are made into the folder `MOCK_OUT_DIR` names (here:
`../first-layout`), so that the two records do not overwrite each other. The build's own suites then need to
be told where those pages and their map lists are:

    export MOCK_OUT_DIR=<this folder>/../first-layout BIRD_MAP_DIR=<this folder>/../map
    python3 -I page/make.py
    python3 -I page/test_facts.py ; python3 -I page/test_checks.py ; python3 -I page/test_pages.py
    python3 -I tools/test_map.py ; python3 -I tools/test_wikidata_read.py
    MAP_BIRDS=$MOCK_OUT_DIR/map/birds python3 -I tools/test_map_lists.py
    NATURAL_EARTH_DIR=<folder of the Natural Earth layers> python3 -I tools/test_borders.py      (reads ../borders.json)
    python3 -I tools/border_words.py $MOCK_OUT_DIR/mock

A browser is run without a network, with the server it reads from inside the same command:

    unshare -rn sh -c 'ip link set lo up; unshare -U --map-user=1000 --map-group=1000 env SHOOT_PORTS=<lo>-<hi> node tools/shoot_sections.mjs <port> <jobs.json>'

(the inner `unshare` gives the browser an ordinary user again, so that it keeps its sandbox; `tools/closed.sh`
of the build does the same). `tools/keys.mjs` and `tools/pop_scroll.mjs` of the first build are run on the
twenty pages in the same way, and so are the build's picture tests of the map:

    MAP_SEAMS_PORT=<port> python3 -I -B tools/test_seams.py                       the base itself
    PAGE_MAPS_PORT=<port> PAGE_MAPS_PAGES=<this folder>/../sections MAP_BIRDS=<this folder>/../sections/map python3 -I -B tools/test_page_maps.py

All of it in one go, with what was measured read into a few lines (`WALK.txt`, `WIDTHS.txt`, `KEYS.txt`):

    SHOOT_PORTS=<lo>-<hi> tools/sections_browser_chain.sh <folder that holds sections/> <folder for the proofs> [half]
    tools/sections_first_layout.sh <this folder> <the first layout as it was> <record>

**The records of the last runs** are in `red/`: `CHECKER.txt` (the checker on the twenty pages), `RED-SECTIONS.txt`
and `RED-SECTIONS-RWB.txt` (the planted faults), `FIRST-LAYOUT.txt` (the first layout made anew, and its suites), `BROWSER-CHAIN.txt` with
`WALK.txt`, `WIDTHS.txt` and `KEYS.txt` (the browser tests), `WIDTHS-TEXT-20.txt` and `WIDTHS-TEXT-24.txt` (the
same widths with the browser's text size at 20 and 24 px: measured, not held), `WIDTHS-FINE.txt` (two pages
with two notes in their sources, every 2 px from 431 to 479 px and at twelve more widths), `PAGE-MAPS.txt` with `PAGE-MAPS-IN-THE-PAGES.txt` and
`PAGE-MAPS-ALONE.txt` (the picture test of each page's map, and the pixels it compared), `SEAMS.txt` and
`SEAMS-SECTIONS.txt` (the base's seams; the frames of the pages' maps), `FONTS.txt`, `HANDOVER.txt`.
On 6 Dec 2026, when the build was frozen for the batches with 23 pages, these were made again on the 23 pages:
`CHECKER.txt`, `BROWSER-CHAIN.txt` with `WALK.txt`, `WIDTHS.txt` and `KEYS.txt`, `PAGE-MAPS.txt` with its two,
`SEAMS.txt`, `SEAMS-SECTIONS.txt`, `RED-SECTIONS.txt`, `RED-SECTIONS-RWB.txt`, `FIRST-LAYOUT.txt`, `FONTS.txt`,
`HANDOVER.txt`; new are
`RED-SECTIONS-NEW-BIRDS.txt` (the planted faults on two birds after the twenty) and `RED-TOOLS.txt` (the faults
planted in the batch's tools). The others are as the build of the twenty left them. A batch writes the records of
its own runs beside the build, not here (`README-BATCH.md`).

`tools/border_words.py` is made for the first layout's pages: on a page in sections it lists the word “line”
where a line of text or of a ruler is meant.

## What was changed in the first layout's files

Two files of the first layout's build were changed for the pages in sections, and nothing else of it; the first
layout's twenty pages were the same bytes with and without those changes. On 6 Dec 2026 two more things changed,
on a ruling and for a page without a map (`red/FIRST-LAYOUT.txt` says which files of the first layout are other
bytes now: six, all the Trumpeter Swan's):

- **A word filled by a ruling.** `map/ruled-words.json` (beside the build) lists a book's words that the map fills by
  a ruling in place of the rule of names: "interior North America" fills Canada and the United States (main part),
  each whole, and not the continent. `tools/map_rule.py` reads the list; the first layout's map list of the
  Trumpeter Swan, its page and its rows of the records changed with it.
- **`tools/test_page_maps.py`** leaves a page that holds no map out of its measure and names it (a page in
  sections whose article names no land of the map's set has a Range with lines and no map). A page that lost the
  map its list asks for is still red: there are then fewer pages with a map than lists.

The two earlier changes:

**`tools/page_maps.py`** (the reader of a map inside a page, which `tools/test_page_maps.py` runs). Before,
its test of the map inside the whole page was red on every page in sections, and the fault was the test's:

1. `light_only(css)` is new: it takes the blocks `@media (prefers-color-scheme: dark) { … }` out of a style
   sheet, counting braces. The loop that collects the map's colours now reads `rules(light_only(css))`. Before,
   it read every rule of the page and kept the last value, which on a page with a dark theme is the dark one,
   while the test's browser draws the light page: every pixel was called wrong.
2. A kind `plain` is new, for a land that a sentence of Wikipedia's takes out of a map (“not here”): a rule
   `fill:var(--map-land,#…)` on named areas is read as that kind, and `measure_picture` expects the land's own
   colour there. Where the whole world is filled (the path of the coast is painted) and single lands are left
   plain, the reader takes the fill as the world's.
3. The check of the map's markup lets a rule of a map set `fill:var(--map-land,#…)` as well as
   `fill:var(--map-<kind>)`. Before, it called that rule “more than a fill”.

**`tools/map_rule.py`** (the rule that turns a bird's list into the map's style): a bird's list may carry
`not_here` (areas left plain), and a fill may carry `source: wikipedia`; `painted()` and `paint_plan()` say
which path gets which kind. A list without these two keys gives the bytes it gave before.

## What holds a page

A page in sections is held as a page of the first layout is: every text stands in an element that says what
it is, a statement has its line in `FACTS.tsv`, every other text its line in `PAGE-TEXTS.tsv`, and the page
on the disk must be what the generator makes today. On top of that:

- a line that rests on Wikipedia is read anew from the pinned revision by the test, at the place the record
  names, and the sentence there must have the SHA-256 the record keeps; a figure must stand in its sentence
  with its unit and its hedge;
- no file of the record holds a sentence of Wikipedia's: not `FACTS.tsv`, not the readings, not a spec's
  notes (a sentence of five to seven words of another bird's article is let through in a line that a second
  reader has read "true" for it, and is printed: `RULES-SECTIONS.md`, section 2; so is one inside a book's own
  passage that a second reader has read);
- a value of Wikidata's must stand in the pinned item with a reference of its own; a statement without one
  is never shown, nor one whose own source is a work this site links and never copies;
- the status is Wikidata's with its year; every sentence of the article that speaks of a status is shown
  beside it or named in the spec and read;
- a line of ours is refused by the generator when it measures close to a sentence of the article, whatever
  it rests on, and so is a title or a name; Wikipedia's own words stand only in a block that carries the
  licence mark and a link to the revision, and a block is a part of a sentence, never the whole of it; a
  figure shown in Wikipedia's words in quotation marks has the line “Wikipedia’s words.” under it;
- a title or a name a page gives of its own has its row in `PAGE-TEXTS.tsv` (mark `name`), and a row its
  title;
- a note “Looked for, and not found” is held against the whole pinned article, lists, tables, captions and
  box too: where the article has the thing, the generator refuses the note unless it says “Not shown:” and
  where the thing stands; each note has a line of its own in the sources;
- the map's credit in the sources says whose words the map is drawn from: the books', or the books' and
  Wikipedia's;
- the box behind an “i” names the place of Wikipedia's sentence and links it, and does not show it; no
  sentence of the pinned revision stands whole on a page outside a marked block, no paragraph at all, and
  the words of Wikipedia's that a page shows are counted and held under a limit;
- every line of ours, every figure with what the page says it is, every “not found” note, every note under a
  ruler, under food pictures or under a map, every title or name a spec gives and every place of a map that
  rests on Wikipedia has a second reader's “true” on its present words;
- a picture stands under a food word only on a reader's “fits” or “stand-in”; a stand-in is named in words;
- the map is drawn on the base without borders: no stroke but the coast's; the box “About this map” begins
  with the sentence that says so; a place that rests on Wikipedia is marked in the legend; one line under
  the map says what it is filled from and where it differs from the lines under it;
- the top bar is only an “×”;
- every character of a page stands in a font file the page carries.

`RULES-SECTIONS.md`, beside this build, is the rule in full.
