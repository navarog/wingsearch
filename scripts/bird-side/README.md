# scripts/bird-side: the part about the bird at the end of a card's page

A bird's page ends with a part called "The bird": the bird itself, in ten sections in one order
(among them its size and look, its habitat, its food, its nesting, its range on a map, its conservation
status and its names) and then the sources, after everything the card says. This folder holds those pages as they were made, the record of where
every word of them comes from, and the one tool that brings them into the repository.

**The rule: every statement has its record.** A sentence, a number, a word under an icon, a place on
the map: each is tied to what it rests on, and a visitor finds that behind the small "i" beside it.

- **Wikipedia** is said in the pages' own words. A line names the article's revision and the place of
  the sentence it rests on, and the record keeps the SHA-256 of that sentence, not the sentence.
  Wikipedia's own words stand only in a block marked "Wikipedia · CC BY-SA 4.0", with the link.
- **Wikidata** gives the conservation status and a few figures, each with the item it was read from.
  Where its item gives a bird no status with a reference, the page says so in the build's fixed words,
  in a tile of its own, and states none; `check.py` takes such a page in the build's form alone.
  `test_check.py` makes such a page in memory once for each wording in which the build says what was read
  for the status, read from the build when the test runs, and tries its faults of such a page on each.
- **Old books** in the public domain give passages, figures and pictures: the words given as a book's
  are the book's own, proved letter for letter against the scan.
- **The card** gives what the game prints: the card's own word, in a tile, and a value of the card where a
  line of the page's own names one among its grounds. `check.py` holds the card's word to the site's card
  data. Of such a line it asks nothing about the words, which a second reader read; it holds the line's
  record to a value it reads in the site's card data (the nest type or the name, and no other), to the
  passage the build writes for that value as the card data has it today, and to being the card's alone, and
  the page to the card's block in the line's box and the card's line among its sources.
- **An open data set** (AnAge, CC BY 3.0) gives the number of one cell of a bird's row, set into a fixed
  pattern of this site's words that names the data set ("AnAge lists 1 clutch a year."). Pages have such
  lines since the batch of 12 December 2026.

A bird's page can also show a **map of recorded sightings**, in one frame with the range map of this
part. That map rests on a sixth kind of source, counts of records that GBIF gives out as a download, and
it is not made with the pages: it has a tool, a way in, a check, a record and rules of its own, in
[sightings/](sightings/README.md). Its record keeps the DOI of the download, its date, its licence, the
SHA-256 of the file of counts and the bird's key at GBIF; the licence to expect is non-commercial, the
credit under a map says that this site uses the counts for no commercial purpose, and that has to stay
true ([sightings/RULES.md](sightings/RULES.md)). 727 of the 747 cards have such a map, from the downloads of
9 and 10 December 2026.

A test fails on a statement without a line of the record, a line without a statement, a changed word,
a text that is neither, and a line that no second reader has read on the words it has today.

## The pages are made elsewhere and come in by one command

A page is made by the build in `build/` (`build/page/sections.py`, Python, standard library) **where
its pinned sources are**: the articles and the items as they were fetched, and the scans of the books.
Those are never in a repository. There the page is checked against its sources, read, and passed, and
what is handed over is a folder: the build, the pages (one HTML file each, with everything inside), each
bird's list for the map, the map base, and the record.

```bash
python3 -I scripts/bird-side/take-in.py <hand-over>           # takes it in, says what changed, runs the check
python3 -I scripts/bird-side/take-in.py <hand-over> --check   # writes nothing; exit 1 when it would change a file
```

`take-in.py` copies the files of the build that the repository keeps, cuts the record into a file for
each bird, cuts every page into its pieces (`pieces.py`: every byte of a page goes into exactly one
piece, and the pieces put together must give the handed-over page byte for byte), makes the part's style
sheet for the site, writes `taken-in.json` (every file it wrote, with its SHA-256) and takes out every
file of its folders that the hand-over does not give. Then it says what changed, bird by bird, and runs
`check.py`.

**No file it writes is changed by hand.** That is everything under `build/`, `map/`, `record/`,
`src/assets/data/bird-side/` and `src/assets/bird-side/`, and `borders.json`, `RULES-SECTIONS.md`,
`taken-in.json`, the three `bird-side-signs` fonts and the two licence texts beside them in
`src/assets/fonts/`. `npm run test:data` holds each to its SHA-256. To change a sentence, a figure, a
place of a map or the look of a page, change it in the build where the sources are, have the page read
again, and take the new hand-over in.

**A newer hand-over** is taken in by the same command. The repository is then as that hand-over gives
it, and a second run changes nothing. Read what the command says changed; where it says that the fixed
words of the pages changed, run `add-labels.py` (below); once a language has a pages memory
(`i18n/tm/<code>.pages.jsonl`), run `npm run i18n` as well, because each such language's file names
the birds whose page has a text of the memory, and a batch changes which those are; then
`npm run test:data`, and `npm run
build-pages && npm run test:e2e`. A file of a hand-over that the tool neither takes nor knows to leave
stops it before it writes anything: somebody has to say which it is (`TAKE` and `LEFT` in the tool).
A `*` in a name of those two lists stands for one name and never reaches into a folder below
(`build/page/sections/links/*.json` is a file a bird in that folder, and nothing below it), so a kind
of file that a later batch brings in a folder of its own is asked about and never passed in silence;
only a folder that is left whole is named with `**`. And a third list, `NEVER`, stands over `TAKE`: a file that a name of `TAKE` fits is
refused all the same when it is a book's text layer or scan record, a picture of a book's page,
anything in a folder of pinned sources or a layer of the map's source. `test_take_in.py` plants a file
of each of those kinds among the files that are taken, and a page's picture and a folder of sources
where neither list speaks, and requires each refusal.

A hand-over that lacks a file the repository keeps of a build is refused as well. **The build's list of
people is one of those files**: `build/tools/in/people.json` and a file a person in the folder beside
it, the makers and writers with the year of death of each. The build reads it for the name of the one who
signed an account, where the record of a book's leaf names a signer, and the check loads the build: without
the list it stops as soon as a leaf's record names one. A hand-over is asked for the list once the
repository holds a file of it (`ONCE_KEPT` in the tool), since until a hand-over has brought it the
repository's own pages, given out again, are a hand-over without it.

**So it is, since the eleventh build, with the build's record of plain sentences and the tool that reads
it**: `build/page/sections/plain/`, a file a page, and `build/tools/sections_plain.py`. A file of the record
holds a second reader's word on a line of the page's own wording that holds a short sentence (five to
seven words) which also stands in ANOTHER bird's article: the line's place and key, the article, the
sentence's place and its count of words, never the sentence. The build's checker and its check of a
hand-over load the tool and let such a sentence through where the record says the line was read "true";
a hand-over made on an earlier list has neither the tool nor a file of the record. Each of the two names
is asked of a hand-over once the repository holds a file of its own, and what a name asks is one file of
its kind: the record follows the hand-over, a file a page, and a page's file that a later hand-over does
not give is taken out with everything else it does not give.

## Where things lie

| | |
|---|---|
| `take-in.py`, `pieces.py` | the way in, and how a page is cut into its pieces and put together again |
| `taken-in.json` | every file the way in wrote, with its SHA-256, and the SHA-256 of every page as handed over |
| `check.py` | holds the repository's pages to their record, with no source at hand (its head says what) |
| `test_check.py` | plants faults in memory, one after the other, and fails when the check does not name one, at its place where it has one |
| `test_take_in.py` | makes a hand-over of the repository's own pages in a folder of temporary files and holds the way in to it and to changed copies |
| `with-sources.py` | the checks that need the pinned sources; run by hand where they are (below) |
| `site-maps.py` | the build's measure of a map's pixels, on pictures the site's browser test takes of the site's own page; it answers the measure's one costly question, which paths hold a point, sooner than the build's tool and the same |
| `test_site_maps.py` | holds that answer of `site-maps.py` to the build's own |
| `add-labels.py` | adds the fixed words of the pages, and of the maps of recorded sightings, to the translation workbooks and makes the language files again |
| `game-icons-license.txt` | the licence file of the collection the food icons are from, as it was fetched |
| `record/facts/<bird>.tsv` | **the record**: every statement of the bird's page, one line for each thing it rests on |
| `record/texts/<bird>.tsv` | every other text of the page that is not a fixed word, with what it is made from |
| `record/pages/<bird>.html` | the page's skeleton: the handed-over page with a name in the place of each piece. After the names of its style sheets it keeps, as written, the one rule the build's generator gives a page whose title has a long word (`TITLE_RULE` in `build/page/sections.py`); the rule is for the title in the handed-over page's own frame, and no file the site serves has it |
| `record/map/<name>.json` | the bird's list for the map: the places, each with what it rests on |
| `map/` | the map base (`base.svg`), its areas and frames, and the rule of the map (`RULE.md`) |
| `borders.json` | how the base fills each place where maps of the world differ |
| `RULES-SECTIONS.md` | the rule of a page in sections, in full |
| `sightings/` | the map of recorded sightings: the tool that draws it from a download of GBIF's counts, its way in (`sightings_take_in.py`), its check, its records and its rules. **Not a folder of `take-in.py`'s**: that tool neither writes nor takes out a file of it, or of `src/assets/data/bird-sightings/`, which the site serves from it |
| `build/` | the build as handed over: generator, checker, planted faults, specs, second readings, the approved fixed words, icons, the pictures cut from the books, the proved passages, the books and volumes that later birds brought, the list of ties with the two files it is made from, the list of people, the tools. `build/README-SECTIONS.md` says what is where |

What the site serves is made from these and committed: `src/assets/data/bird-side/<bird>.json` (the
part's markup and its boxes, fetched when the bird's page is opened), `index.json` beside it (which
birds have the part, by scientific name), and in `src/assets/bird-side/` the pictures, the part's style
sheet (`part.css`) and the lands of the map (`map-base.svg`, one file for every bird). The component is
`src/app/bird-side/`. It writes no word and decides nothing about a bird.

## The checks, and where each runs

| | runs | needs |
|---|---|---|
| `check.py`: the files, the page from its pieces, the texts against the record, the readings, the sources' marks, the map's drawing and strokes, the markup, the order | `npm run test:data`; in the workflow, the job `bird-pages`, in its part `others` | `python3` |
| the build's own `test_map.py`, `test_page_maps.py`, `test_borders.py` (but for its one test that reads Natural Earth's layers) | inside `check.py` | `python3` |
| `test_check.py`: every planted fault is named, by a finding of its kind that names its statement, its text or its file where it changes one | `npm run test:data`; in the workflow, the job `bird-pages`, a share of the list of faults in each of its parts `faults-k-of-n` (`--part k/n`), every fault in one of them | `python3` |
| `test_take_in.py`: the way in takes the repository's own pages as they are, names what a changed hand-over changes and refuses what it must | `npm run test:data`; in the workflow, the job `bird-pages`, in its part `others` | `python3` |
| `test_site_maps.py`: which paths hold a point, as `site-maps.py` answers it, is what the build's own tool answers, on rings made up for the test and on the base's own, and the build's function finds the same edges with either | `npm run test:data`; in the workflow, the job `bird-pages`, in its part `others` | `python3` |
| `test/bird-side.test.mjs`: the four above and `test_with_sources.py` below, and the site's frame (the app's lists are the check's, a map's style among them, the break points, the fonts, the fixed words, the service worker's lists) | `npm run test:data`; in the workflow the five run in the job `bird-pages`, which runs the file as parts side by side (`test/ci-bird-pages-parts.test.mjs` holds the parts to running each check once), and the frame's checks with the other data tests | |
| `tools/card-pages/bird-side.test.mjs`: the build serves the repository's files and fetches none ahead of time | `npm run test:pages`, in the workflow | a build |
| `e2e/bird-side.spec.ts`: the part as a browser draws it, against the record and against the handed-over page; `site-maps.py` on pictures of every bird's map | `npm run test:e2e`, in the workflow | a build, `python3` |
| `with-sources.py`: the generator makes the same files from the pinned sources; the build's checker reads every line against the sentence it rests on; nothing of Wikipedia's whole in what the build makes and in what is about to be committed (`--scrub <git ref>`); the build's planted faults (`--red`) | by hand, and in `npm run test:data` where `BIRD_SIDE_SOURCES` is set | the pinned sources |
| `test_with_sources.py`: the step `--scrub` of `with-sources.py` on a made-up world of two birds: a line that the build's record of plain sentences lets through is let through where the build's check knows the line and nowhere else, a file that is what the take-in makes is not read a second time, a file of the site's own is read by its new lines | `npm run test:data`; in the workflow, the job `bird-pages`, in its part `others` | `python3` |
| the one test of `test_borders.py` that reads Natural Earth's layers | by hand: `NATURAL_EARTH_DIR=<folder>` with either of the two above | the layers (49 MB) |

```bash
npm run test:data                                                    # what the workflow runs, in its job data-checks and the parts of bird-pages
BIRD_SIDE_SOURCES=<folder> NATURAL_EARTH_DIR=<folder> python3 -I scripts/bird-side/with-sources.py --scrub origin/master
```

`BIRD_SIDE_SOURCES` is the hand-over's `build/sources`. Without it the workflow cannot see whether a
line is true to Wikipedia's sentence (the sentence is not here) or the key of a second reading (it
holds the grounds); it holds every line to the SHA-256 of the page that was passed where those are.

**Those hashes are in `taken-in.json`, a file of this repository.** They hold a page against every
change that leaves that file alone. A change that rewords a statement in the bird's file, in its line
of the record, in the build's spec and in the `line` of its second reading, and puts the hashes right,
passes `check.py`. So a pull request that changes `taken-in.json` or a file it lists, and is no take-in
of a hand-over, is for its reader to refuse, or to run `with-sources.py` on where the pinned sources
are: the generator then makes other files than the repository has, and the build's checker reads the
reading's key.

## The map

A map shows where the bird lives on a base that draws the coast and **no national border**: an area is
filled or it is not, and no line stands between two areas. `map/RULE.md` has the rule. The base is built
from four layers of Natural Earth (public domain), which are not in the repository; `map/areas.json`
pins each under `sources` by its address, its size and its SHA-256. `check.py` runs the build's tests
of the rule, of every page's map and of the base's borders; `e2e/bird-side.spec.ts` counts the pixels of
every bird's map as the site draws it (`site-maps.py`), and holds every element of a map to having no
stroke but the coast's and the rings round small areas.

## The fixed words

The site's own words in a part (a section's name, "Close", "About this map") are the lines of
`build/page/sections/labels-approved.txt`. The words of the maps of recorded sightings, and of the frame
a page shows a bird's two maps in, are the lines of a second list, `sightings/labels-approved.txt`. Each
line of either is a row of the `Other` sheet of every translation workbook and of every language file:

```bash
python scripts/bird-side/add-labels.py           # adds the rows the workbooks lack, makes the language files again
python scripts/bird-side/add-labels.py --check   # writes nothing; says what is missing
```

It needs the transform group of `scripts/requirements.txt`. It only adds, so it can be run again: the
workbooks are binary and do not merge, so after a merge that brings other rows, take the other side's
workbooks and language files and run it once more. A page's own texts, its titles among them, are
no rows, and are English in every language that has no translation of them. A translation is no
sentence of the site's own: the site shows one only in the place of a text that the take-in wrote,
finds it by that text, and it is changed in the language's pages memory (`i18n/tm/<code>.pages.jsonl`,
built by `scripts/i18n/pages.mjs`) and never in a file of this folder. No language has such a memory
today.

## What never comes into the repository

A pinned article of Wikipedia, or any whole sentence of one outside a marked block (but, since the
eleventh build, a short sentence of five to seven words that stands in ANOTHER bird's article, in a line
of the page's own wording that a second reader has read as a plain statement of fact in common words:
the build's record of plain sentences says which lines); an item of Wikidata
as it was fetched; a scan, a text layer or a page picture of a book, beyond the pictures cut from them
(`build/figures/`); a layer of Natural Earth; a path of a machine. `take-in.py` refuses such a file by
its name, `test/bird-side.test.mjs` holds the folders to the same names, and `with-sources.py --scrub`
reads what the repository's build is and makes, whole, and every other file that is about to be
committed, beside the pinned articles.

## Licences

- **Wikipedia's words**, in the marked blocks of a page and nowhere else: CC BY-SA 4.0, credited on the
  page with the article, its revision and the licence's address.
- **Wikidata**: CC0.
- **The books** and the pictures cut from their pages are in the public domain; `build/tools/works.json`,
  the records of `build/tools/in/works/` (one file a book, for books that `works.json` does not hold;
  not every one of them is quoted by a page),
  `build/figures/figures-made.json` and the records of `build/figures/made/` (one file a picture) give
  the ground for each, and a page says it in its sources.
  `docs/credits.md`, the page of credits that the front README links to, names every book a page
  quotes, and `test/bird-side-books.test.mjs` holds its list to the pages' own Sources and each book to
  its record. Where a page's Sources name, after a book's writer, who signed an account that the page
  quotes of the book, the list's item of the book names the signer too, and the same test holds the name
  to the records of the book's leaves (`build/tools/in/scans/`) and to the build's people.
- **AnAge's figures**, on the pages that have a line of that data set: CC BY 3.0, credited on the page
  with the build, the entry and the licence's address. The front README's part on licences, its
  sentence on what the page of credits names, and that page each name the data set, and
  `test/bird-side-books.test.mjs` holds them to it while a page has such a line.
- **The food icons** are from the game-icons collection, by Delapouite and Lorc, under CC BY 3.0.
  `build/page/icons.json` names each icon's author and address, `game-icons-license.txt` is the
  collection's own licence file as it was fetched, and a page draws each icon's path unchanged and
  credits it in its sources.
- **The map base** is made from Natural Earth, which is in the public domain.
- **The counts of recorded sightings** are GBIF's, under the licence GBIF states for the download they
  come from, which every map's credit names with the download's DOI and date
  ([sightings/RULES.md](sightings/RULES.md)). The maps are in `src/assets/data/bird-sightings/`, each
  with its record in `sightings/record/`.
- **The signs' fonts** are made from Source Code Pro and Cantarell, under the SIL Open Font License
  (`src/assets/fonts/README.md`).

## What no machine checks

That a plain sentence says no more than what it rests on is a reading. The pages' own sentences were
written with a language model and each was read against its ground by a second reader, also a language
model, that was given only the words and the ground; the record holds each reading with its verdict,
and the check fails on a line whose words changed since. `build/README-SECTIONS.md` and
`RULES-SECTIONS.md` say what else was read by whom, and what was not.
