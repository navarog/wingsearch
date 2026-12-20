# scripts/

Everything here is a maintainer tool. None of it runs during `npm start`, `npm run
build-pages`, or in CI — the app ships the committed JSON under `src/assets/data/` and, from
`fonts/`, five committed font files (the icon font, the two with Jost's Ukrainian letters, the
font of the Japanese texts and the font of the languages' names),
and those committed files are the only contract between this directory and the app. So a
broken script here cannot break the site, and nothing here needs to be fast, hermetic, or
free. The one exception is `images/index-extra-assets.sh`, which CI runs into a temp file to
check that it still reproduces the committed `extra-assets.json`. [bird-art/](bird-art/) is
not run by a build either, but it is covered by the tests, which run it on pictures they draw
themselves. And [bird-side/](bird-side/)
has a check that CI runs, in plain Python, to hold the part about the bird of the cards' pages to its record.

[docs/](docs/) is run by a data test as well, on the two guide files, and [ci/](ci/) on the log
of a run that the test makes up. So is [i18n/](i18n/), which needs Node and nothing else: a data
test runs its two tools with `--check`, to hold the translation memory to the workbooks and the
language files to the memory. Two tools of that folder are the scripts here that a build runs:
`i18n/sheets.mjs` is the last step of two builds (below), and
`i18n/pages.mjs` (`npm run i18n:pages`, with which `npm start` and the build scripts begin) makes
a language's texts of the part about the bird from its pages memory. No language has such a
memory, and it then writes nothing. And [flags/](flags/): a data test runs its check, which needs
Node and nothing else, to hold the flag pictures to the record of where each is from.
And [art-wanted/](art-wanted/): a data test runs its script, which needs Node and nothing else, to
hold the list of the birds for which no free painted plate was found, which is a file of the app's
bundle.

Python 3.12, dependencies in [requirements.txt](requirements.txt):

```bash
python3 -m pip install -r scripts/requirements.txt
```

## [transform/](transform/) — spreadsheets → `src/assets/data/`

The card data lives in Excel, edited by hand, and two notebooks turn it into the JSON the
app imports. This is the only path by which card data changes.

| | |
|---|---|
| `wingspan-card-list.xlsx` | sheets `Birds`, `Hummingbirds`, `Goals` |
| `wingspan-note-list.xlsx` | sheets `Bonus`, `Birds` (native names, notes), `Parameters`. `Birds` is taken **by position**: row N is the bird with id N, so its rows stand in the order of the sorted birds, and the notebook stops at a row that does not carry its bird's name |
| `wingspan-bonuscard-list.xlsx` | **read by nothing.** Superseded by the `Bonus` sheet above; kept because it is the older source of record |
| `json-transformer.ipynb` | → `master.json`, `hummingbirds.json`, `bonus.json`, `general.json`, `goals.json`, `parameters.json` |
| `language-to-json.ipynb` | `i18n/*.xlsx` → `src/assets/data/i18n/<lang>.json`, by running the two tools of [i18n/](i18n/) (below); it reads no workbook itself any more and needs `node` |
| `sync-i18n-sheets.py` | brings `i18n/*.xlsx` back in line with the card data |
| `de-asia-bonus-cards.py` | one correction of `i18n/de.xlsx`, kept as a script because a workbook cannot be merged: the eleven German bonus cards of the Asia expansion get their appendix entry in `Note` and a points line in `VP` only where one was read on a German card. Safe to run again; `--check` writes nothing |
| `align-with-english.py` | writes the lines of `i18n/aligned-with-english.json` into the workbooks: translated points lines whose numbers follow the English card because no printed card of the language was read (the first were the Photographer's in German, Lithuanian and Portuguese). One cell each, every other part of the workbook kept. Safe to run again; `--check` writes nothing, and a cell that somebody changed since stops it |
| `run.py` | runs a notebook's code cells without Jupyter |

Open them in Jupyter to edit, or run them headless:

```bash
scripts/transform/run.py json-transformer
scripts/transform/sync-i18n-sheets.py --check   # report translation-sheet drift
scripts/transform/sync-i18n-sheets.py           # fix it
scripts/transform/run.py language-to-json
```

Run the sync whenever card data is regenerated, and before the language notebook: the
translation sheets are keyed by card id and maintained by hand, so they do not follow when a
bird is renumbered, and the app then shows one bird's translation under another bird's name
with nothing looking wrong anywhere. Its docstring explains each thing it fixes.

Both resolve their paths from the repo root, so either way of running them, from any
directory inside the checkout, reads and writes the same files.

Two things to know before touching card data: card **ids are positional** and load-bearing
(URL segments, i18n keys, art filenames), so inserting a row renumbers every later card;
and `json-transformer.ipynb` is verified to reproduce all six JSON files byte-identically
from the committed spreadsheets under the pinned pandas. Both are spelled out in
[CLAUDE.md](../CLAUDE.md#data-pipeline), which is the document to read first.

## [i18n/](i18n/) — the translation memory and the language files

A language's texts go through three files, and two tools make the second and the third:

```
i18n/<code>.xlsx  ──import.mjs──▶  i18n/tm/<code>.jsonl  ──build.mjs──▶  src/assets/data/i18n/<code>.json
```

```bash
npm run i18n                          # both, for every language
node scripts/i18n/import.mjs --check  # write nothing; fail where a memory is not what its workbook says
node scripts/i18n/build.mjs --check   # write nothing; fail where a file is not what its memory builds
```

| | |
|---|---|
| `import.mjs` | reads the workbooks into the memory: a line for every cell that holds a text, and nothing of a line that did not come from a workbook is touched |
| `build.mjs` | builds the language files from the memory, and beside each text that is not printed says who wrote it (`m`, `c`); `--tm <folder> --out <folder>` builds another folder of memories somewhere else |
| `rulings.mjs` | a language's translated rulings (`i18n/tm/<code>.rulings.jsonl`) as the file the site asks for when a ruling is first shown (`src/assets/data/rulings/<code>.json`); `build.mjs` writes it |
| `pages.mjs` | a language's texts of the part "The bird" of a card's page (`i18n/tm/<code>.pages.jsonl`) as a file a bird (`src/assets/data/bird-texts/<code>/<bird>.json`), which the site asks for with the bird's page. The files are **not committed**: `npm run i18n:pages` makes them, and `npm start` and the build scripts begin with it. `--check` writes nothing; `--texts` lists the English texts a line can be written for. It refuses a memory over its cap, a translation without the tags of its English text, and a line for the source's own words, for a fixed word or for a figure. `build.mjs` reads the same memory to name, in the language file, the birds that have a file |
| `add-page-strings.py` | adds the three sentences of the note on a part that is shown in a machine's translation to the `Other` sheet of every workbook (`src/app/bird-side/bird-texts-words.ts` has them). It only adds, so it can be run again after a merge. Needs the transform group of `requirements.txt` |
| `memory.mjs` | the memory's format: the header, a line's fields and their order, the order of the lines |
| `site.mjs` | what a language file holds, and which line of the memory each of its texts is |
| `workbook.mjs` | reads a workbook's cells with Node alone (a workbook is a zip of XML) |
| `sheets.mjs` | writes a workbook of every text of each language, for readers, into a built site (`<built site>/translations/<code>.xlsx`): a row a text, with its English text, who wrote it and a link to the form for a better translation. The last step of `npm run build-pages` and `npm run build-preview`; `--check` writes nothing and says which workbook of a folder is not the one made here; `--out <folder> [codes]` writes into another folder |

They are plain Node with no package to install and make no request. The workbook is where a
printed text is changed; the memory and the language file follow by `npm run i18n`, and all
three are committed. `test/i18n-files.test.mjs` holds the three to each other in both
directions, so a workbook changed without the tools being run, and a memory or a language file
changed by hand, each fail `npm run test:data`.

`sheets.mjs` is, with `pages.mjs`, a script of this directory that the site's build runs. The workbooks it
makes are for readers and are in no commit; nothing reads one back, and `import.mjs` refuses one.
`test/i18n-sheets.test.mjs` holds its rows to the built language files and to the lines of the
memory the builder takes. It reads two records of other directories, `count/strings.json` and
`plates/strings.json` (`BROUGHT`): a label that is, word for word, a translation one of them
brings says so in its row's note, because the memory knows such a label only as the translators'
own. A new record with a `translations` block is added to that list, and the test fails until it
is.

Every script of this directory that adds rows to the workbooks ends with
`transform/run.py language-to-json`, which runs these two tools. **After a merge that leaves a
conflict in a workbook, a memory or a language file**, take one side's workbooks whole (a
workbook cannot be merged) with that side's memories and language files, bring the other side's
rows in with the script that adds them, and run `npm run i18n`.

No language has a line by a machine, a rulings memory, a pages memory or a list of texts that stay
English (`i18n/tm/<code>.english.jsonl`) yet; [i18n/README.md](../i18n/README.md) says what each is.

## [rulings/](rulings/) — official rulings

Ingests answers from the publisher's FAQ pages and turns them into the `rulings` and
`additionalRulings` fields on each card. Several stages call an LLM; **none of them run in
the build**. The committed JSON in this directory is the output, reviewed by a human, and
the app only ever sees what the notebook wrote from it.

```
fetch_stonemaier.py   FAQ pages       -> stonemaier-comments.json
propose.py            comment threads -> proposals.json      -> rows in rulings.tsv
apply_decisions.py    a review's decisions file -> "review" fields in proposals.json
audit.py              general rulings -> applicability.json   (which cards a rule reaches)
curate.py             a card's list   -> curation.json        (merge, reorder, rewrite)
general_map.py        regex candidates for each general ruling; imported by the notebook
corpus.py             shared reading of rulings.tsv and the comment threads
refresh.sh            all of the above, in order, incrementally
drafted.py            which rows a record shows to be drafted with a language model, and
                      which to be edited with one; imported by the notebook, which writes
                      them as `modelDrafted` and `modelEdited`
add-strings.py        the words of the note beside a ruling -> the translation workbooks
```

`rulings.tsv` is the corpus: no header, tab-separated, `id / general / specific / text /
source`. Row order within a card is its display order on the site.

One command does a full pass, and is safe and free to re-run when nothing is new:

```bash
export AWS_PROFILE=...            # Bedrock, for the judging and curation stages
scripts/rulings/refresh.sh --dry-run     # report what each stage would do
scripts/rulings/refresh.sh               # do it; leaves the diff for you to review
```

Putting that command on a monthly cron is the one part of this repo where automation earns
its keep — Stonemaier answers new FAQ comments continuously and nobody notices for months.
[.github/AUTOMATION.md](../.github/AUTOMATION.md) §5 has the workflow, not installed.

The site says beside every ruling that its text is a summary, and, where `drafted.py` finds a
record that a language model worded the text, one sentence more: that it was drafted with a
model, for a ruling that came with this pipeline, or that it was edited with one, for a
ruling that stood in the file before it and whose words have changed since
(`before-pipeline.json` is the record of that file, by ruling id). A row that `propose.py` or
`curate.py` wrote is found from `proposals.json` and `curation.json`. A text edited
afterwards in a commit that names a model as co-author is found only from
`model-edits.json`, which `drafted.py --record` writes from git's history (the whole
history, not a shallow clone); `drafted.py --check` fails, and `npm run test:data` with it,
on a record whose text has changed since. The script's docstring has the three grounds and
the rule for the two sentences.

`proposals.json` and `curation.json` are review queues, not caches: anything the model was
unsure of stays in them marked pending, so hedging can never silently publish or delete a
ruling. Read [domain-knowledge.md](rulings/domain-knowledge.md) before changing any of
this — it is fed to the model as prompt context, so an error in it is a prompt bug that
produces wrong rulings, not merely stale documentation.

To work through `proposals.json` without hand-editing it, record each verdict elsewhere and
export a decisions file (the format is in the script's docstring), then:

```bash
python3 scripts/rulings/apply_decisions.py decisions.json --dry-run   # check, write nothing
python3 scripts/rulings/apply_decisions.py decisions.json             # set accept / reject
```

It checks the whole file before writing anything, refuses an accept with no ruling text or
with markup the site cannot render, and ends by printing what the next `refresh.sh` would
append to `rulings.tsv`. It publishes nothing itself. Note that `propose.py --recheck`
rewrites every entry it re-judges as `pending`, so it undoes decisions applied this way. Its test is
`PYTHON=<python with requirements.txt> npm run test:data`.

## [species/](species/) — each bird's real species

Maps every card to an eBird species code, an All About Birds page where the guide has
one, and a Wikipedia article per language, for the links in the card detail dialog.
`species-links.py` writes `src/assets/data/species/<language>.json` and the review
record `ebird-match.json`, which says for every card which species it got and how.

```bash
scripts/species/species-links.py --taxonomy eBird_taxonomy_v2025-4.csv --taxonomy-url <where it came from>
scripts/species/species-links.py --taxonomy ... --fetch-wikidata --user-agent "<who you are, how to reach you>"
scripts/species/species-links.py --taxonomy ... --old-taxonomy eBird_Taxonomy_v2021.csv
```

Without `--fetch-wikidata` the script reads the committed `wikidata.json` and makes no
request, which is all a regeneration needs. Refreshing that file is rare and sends one
query to Wikidata's query service in your name: the script has no User-Agent of its own
and stops unless you pass `--user-agent`, because the Wikimedia Foundation User-Agent
Policy asks scripts to identify their operator and Wikidata's robots.txt disallows the
query service (`/sparql`) for every robot. Run it once, by hand.

The taxonomy CSV is Cornell's free download and is not committed; the file name, URL and
SHA-256 it was built from are in `ebird-match.json`. Hand decisions, each with its reason,
are in `overrides.json` -- read it before adding one. The output is keyed by the card's
scientific name, not its id, because ids move when a bird is inserted. Run it again
whenever card data is regenerated: a card whose scientific name changed loses its links
until it does, and `test/species-links.test.mjs` fails.

## [images/](images/) — card art

Bulk tools for preparing card art, all operating on the gitignored `new_assets/`. They
need ImageMagick, `cwebp` and OpenCV, and are the least load-bearing thing here.

| | |
|---|---|
| `psd-to-png.sh` | flatten PSDs |
| `organize-birds.py` | fuzzy-match filenames to card names, rename to `<id>.png` |
| `process-silhouettes.py` | cut out and normalise silhouettes |
| `flip-horizontal.sh` | mirror art so birds face the same way |
| `webp.sh` | bulk PNG/JPG → WebP |
| `index-extra-assets.sh` | regenerate `extra-assets.json` (every pack the site has) and `src/ai-pack/pictures.json` (the pack only a local build has) from the `.webp` files; checked in CI by `test/extra-assets.test.mjs` |
| `ai-bird-art/` | made the AI-generated pictures in `src/assets/cards/birds-diffusion/`, which the public site does not have (a local build does: `npm run start:ai-pack`); has its own `requirements.txt` |

One tool here is of another kind. `pwa-icons.mjs` makes every picture of the site's logo: the
icons of the installed app (the manifest's four and the `apple-touch-icon` for iOS) and the tab's
icon, `src/favicon.ico`. It makes them from one drawing, `logo.svg` beside it: it reads the
drawing's shapes and draws them itself. An icon of the installed app is the shapes on the
drawing's own ground, which is also the manifest's `background_color`. The tab's icon is the
shapes on nothing, so that a tab strip, light or dark, shows beside them, with an outline about
them in the drawing's light colour, which is what tells the brown bird from a dark strip. It
needs Node and nothing else, and gives the same bytes on every machine:

```bash
node scripts/images/pwa-icons.mjs           # writes the five icons into src/assets/icons/pwa/, and src/favicon.ico
node scripts/images/pwa-icons.mjs --check   # writes nothing; names a file that is not what it makes
```

Run it after a change of the drawing or of the tables at its top, and commit the files;
`test/pwa-icons.test.mjs` holds them to what it makes. `logo.svg` is a plain drawing (rects,
circles and paths in flat colours) and the script stops at anything else in it. It was drawn as
code by an AI model for this site in December 2026; it is original work, not modelled on the
game's art or logo or on another brand; the site's owner chose it on 9 Dec 2026.
`logo-before.json` lists, by SHA-256, the files of the logo the site had before; the tests fail
on one of them under `src` or in a build.

`share-picture.mjs` makes the picture that a shared link to the site shows,
`src/assets/ogimage.jpg` (1200 by 630 pixels): the logo's mark, the site's name, the line "Search
every Wingspan card" and, small, "An unofficial fan site", on the logo's own ground. The mark is
the drawing's shapes, drawn by the functions of `pwa-icons.mjs` at the drawing's own size, with
no square and no outline about them. The words are type in two of the site's own faces
(`src/assets/fonts`). Type has to be set by something, so this script starts the browser of the
tests (`@playwright/test`), hands it one page that holds the mark and the fonts as data, and fails
if the page asked for an address: nothing comes from outside the repository.

```bash
node scripts/images/share-picture.mjs           # writes src/assets/ogimage.jpg
node scripts/images/share-picture.mjs --check   # writes nothing; says what is wrong with the file that is there
```

Run it after a change of the drawing, of a face it sets or of the tables at its top, and commit
the file. The mark's pixels are the same on every machine and the letters are the browser's, so
a file is held to a new run by bounds and not by its bytes: the script's comments say what was
measured for them and what they do not see. `test/share-picture.test.mjs` holds what the file's
bytes and the script's page show without a browser, and `tools/card-pages/share-picture.test.mjs`
(in `npm run test:pages`) has the script draw the picture anew and holds the build's file to it.

## [flags/](flags/) — flag pictures, and where each is from

`src/assets/icons/i18n/` holds a flag for a language, two files a code. The language picker
draws the flag of every language of the site's list, and a build ships those and no other.
Twelve were there before there was a record. The others are for languages that are being added,
and each is made from the file "Flag of <country>" of Wikimedia Commons, whose page states that
it is in the public domain; until its language is in the list, `angular.json` keeps such a flag
out of every build. [flags/README.md](flags/README.md) has the detail.

| | |
|---|---|
| `flags.json` | the record: for each flag the country, the file's page on Wikimedia Commons, what that page states about the file's rights, quoted, the file that was fetched (address, time, size, SHA-256) and the two pictures made of it; and the codes of the twelve from before |
| `flags.mjs` | `--check` holds the record to the files (Node and nothing else; `test/flags.test.mjs` runs it), `--check <folder>` also to the fetched pages and files, and `make <folder>` makes the pictures with ImageMagick: 80 px high, a lossless `.webp` and a `.jpg`. It asks no server for anything |

## [plates/](plates/) — the historical plates

The art pack behind "Historical plates" in the "Bird display" select: public-domain plates from
old bird books, one per bird that has one. [plates/README.md](plates/README.md) has the detail.

| | |
|---|---|
| `records.json` | the record of every plate: its credit, the source and its page, the scan's page and who the scan comes from, the two files it was fetched as, the ground on which it is in the public domain, what that rests on, the words of a fetched page for each thing the site shows, and the picture's hash |
| `fetched.tsv` | every file that was fetched for the pack: address, time, size and SHA-256 |
| `check-fetched.py` | given a folder that holds the fetched files, finds every row of the table and every passage a record quotes. No network request |
| `import-plates.py` | checks every record and its picture and refuses a plate whose record lacks what its ground needs or the page's words for what it shows; writes `src/assets/data/plates.json`, then runs `images/index-extra-assets.sh`. Reads nothing but the record, the list of plates held back, the pictures and the card data. No network request |
| `decisions.json` | `held`: the plates that have a record and are held back, each with the reason; the import takes their pictures out. And the hand review of the plates the plate survey proposed: plates left out and why, regrades, corrected credits, who each scan's Artist field names |
| `strings.json`, `add-strings.py` | the feature's interface strings with the translations that came with them, and the script that adds both to the translation workbooks; safe to run again |
| `plate-boxes.mjs`, `webp-alpha.mjs` | measures where the bird is in every picture of the pack, from the file's own bytes, and writes `src/assets/data/plate-boxes.json` and `src/app/page-plate/plate-frames.json`, with which a card's page frames the bird. Node only: no package, no browser, no network request. Run after the import; `test/plate-boxes.test.mjs` holds both files to the pictures |

`test/plates.test.mjs` holds pictures, records, the fetch table, credits and index to each other in CI, and runs the import there.

## [fonts/](fonts/) — the icon font, and the letters Jost does not have

`subset-material-icons.py` makes `src/assets/fonts/material-icons.woff2`: Material Icons with
only the icons listed in `src/assets/fonts/material-icons.list`, which are the ones the site
draws. To add an icon, add its name to the list and run it on the package's file, from the
repository's root (the package goes into a temporary folder, so nothing is left in the tree):

```bash
dir=$(mktemp -d) && (cd "$dir" && tar -xzf "$(npm pack --silent material-icons@1.13.14)")
scripts/fonts/subset-material-icons.py "$dir/package/iconfont/material-icons.woff2"
scripts/fonts/subset-material-icons.py --check "$dir/package/iconfont/material-icons.woff2"   # write nothing, compare
```

It needs the `fonttools` and `brotli` of `requirements.txt`, at exactly those versions, so that
the same list always gives the same file, byte for byte; it stops if it finds others. It also
writes the file's SHA-256 and the icons' names into `src/assets/fonts/README.md`, which says
what the file is and how it differs from the package's. `test/icon-font.test.mjs` fails when a
template asks for an icon that is not in the list, or the file does not hold exactly the list.

`jost-ukrainian.py` makes `src/assets/fonts/jost-ukrainian-wght-normal.woff2` and
`-italic.woff2`: the six Ukrainian letters Є І Ї є і ї, which Jost lacks, made from Jost's own
glyphs (І і Ї ї are its I i Ï ï, Є є are its Э э turned half a turn). It draws nothing: it holds
no outline of its own, and copies or turns outlines that are in Jost. It reads the files of the
`@fontsource-variable/jost` package from a folder you give it and fetches nothing. Run with the
same pinned fontTools and brotli it gives the same two files byte for byte, and
`test/fonts.test.mjs` compares the committed files with the SHA-256 their README rows carry.
What each letter is made of, the licence's conditions and the two commands are in
[src/assets/fonts/README.md](../src/assets/fonts/README.md).

`script-subset.py` makes the font of a script that the site's text families do not hold, for the
languages that `script-faces.json` names for it: today `noto-sans-jp-ja-wght.woff2`, Noto Sans JP
with the characters of the site's Japanese texts, every kana a visitor types, and no others. `language-names.py` makes
`site-language-names.woff2`, the few characters of the languages' own names that are in such a
script, for the language picker. `script_faces.py` is what the two share. Both read the files of
an npm package from a folder you give them and fetch nothing, draw nothing (each compares every
glyph it wrote with the package's before it writes the file), and with the same pinned fontTools
and brotli give the same file byte for byte; `--check` writes nothing. `test/fonts.test.mjs` says
when a file has to be made again: a text has a character that its script's file lacks. The
record's fields, the commands and what a new script's first language brings are in
[src/assets/fonts/README.md](../src/assets/fonts/README.md), "The fonts of other scripts".

## [docs/](docs/) — the lines of the two guide files

`sentence-lines.mjs` rewrites `CLAUDE.md` and `e2e/README.md` one sentence a line, and a
sentence of more than 200 characters one part a line, so that two pull requests that add to
the same paragraph change different lines and git can merge both. It changes line breaks and
nothing else: run it with `npm run docs:lines` after a change to either file.
`test/docs-lines.test.mjs` runs it in CI and fails when it would change a file.

## [ci/](ci/) — what a run of the workflow took

`slow-browser-tests.mjs` lists the browser tests of a run of the workflow that took longest,
from the run's log alone: no checkout of the run's commit, no build, no browser, no package.

```bash
gh run view <run id> --log > run.log
node scripts/ci/slow-browser-tests.mjs run.log            # --over=<seconds> for another line than a minute
```

It prints each job's tests and their minutes, every test of a minute or more with its job, and
each file's tests on one screen that came to two minutes or more together. Run it when a shard
has become slow, after a pull request that adds a browser test with a loop in it, and before
the number of shards is changed; `e2e/README.md` ("How long a test may take") says what to do
about a slow test. The workflow never runs it. `test/slow-browser-tests.test.mjs` holds it to
a log the test makes up.

## [search/](search/) — the typo set

`typo-fixture.mjs` writes `src/app/store/typo-search.fixture.json`, which
`typo-search.spec.ts` uses to hold the name suggestions to a measured hit rate: 1152
misspellings of 180 card names in eleven languages (a dropped, doubled or swapped letter, a
neighbouring key, a wrong vowel, a missing space or hyphen, a spelling-by-ear slip), each with
the card it was meant to find, and 146 control queries. Plain Node, no dependencies, and
deterministic, so `node scripts/search/typo-fixture.mjs --check` tells you whether
regenerated card data has moved it. If it has, regenerate it in the same commit and expect
the spec's floors to move with it.

`typo-search.controls.json` beside it is *not* generated by this script: it is what each
control query returned before suggestions existed, and is the reference the spec compares
against. Regenerating it to make a failing spec pass defeats the point of it.

## [bird-side/](bird-side/) — the bird itself, at the end of a card's page

The part "The bird" at the end of a bird's page: the bird itself in ten sections, each statement
with what it rests on. The pages are made and checked where their pinned sources are (the articles of
Wikipedia, the items of Wikidata, the scans of old books), which are never in a repository, and come in
whole by one command: `take-in.py <hand-over>` copies the build, cuts every page into the pieces the
site serves (`src/assets/data/bird-side/`, `src/assets/bird-side/`) and the record of every statement
(`record/`), and no file it writes is changed by hand. `check.py` holds the pages to that record and
`test_check.py` plants faults to see it fail; both run in CI, inside `npm run test:data`
(`test/bird-side.test.mjs`), with plain Python, no package and no request. `site-maps.py` is run by the
browser tests on pictures of each map. `with-sources.py` needs the pinned sources and is run by hand,
and so is `add-labels.py`, which adds the fixed words of the pages to the translation workbooks and
needs the spreadsheet packages. **Every statement needs its record**:
[bird-side/README.md](bird-side/README.md) has the rule, the checks and where each runs.

[bird-side/sightings/](bird-side/sightings/) is the map of recorded sightings that a bird's page can
show in one frame with its range map: `sightings.py` draws every bird's map from one download of GBIF's
counts, which the site's owner makes (no program here asks GBIF for anything), and
`sightings_take_in.py <run>` is the one way the maps come into the repository
(`bird-side/sightings/record/`, `src/assets/data/bird-sightings/`). The tool's tests, the way in's and
`sightings_check.py` run in CI, inside `npm run test:data` (`test/bird-sightings.test.mjs`), in plain
Python on made-up counts, which never come in. No bird has a map yet.
[bird-side/sightings/README.md](bird-side/sightings/README.md) is the guide, and `RULES.md` beside it
says what a map rests on.

## [bird-art/](bird-art/) — pictures players sent

`bird-art.mjs` is the way a bird picture that a player sent through the issue form gets into
`src/assets/cards/birds-community/`, and its credit into `src/assets/data/community-art.json`.
`check` makes the part of the review that can be measured, `import` takes a plain background
out, fits the picture to the card and writes the WebP and its record in one step, `preview`
draws the picture on the built site's own card, `remove` is a take-down and `rename` changes
the credited name. [bird-art/README.md](bird-art/README.md) has the commands, what each row of
the review means, what a stranger's name, link and file are held to, and what the script
cannot see.

Plain Node and the smoke tests' browser (`npx playwright install chromium`), which decodes and
encodes the pictures: no Python, and no dependency the repository did not have. Every command
works on local files and asks no server for anything. `test/bird-art.test.mjs` holds the pack's
pictures, their records and the card data to each other, and `e2e/bird-art.spec.ts` runs the
commands on shapes it draws when it runs.

The form itself is `.github/ISSUE_TEMPLATE/bird-art.yml`. `form.mjs` reads the issues it makes,
so the two are one contract (the fields' ids, labels, order and kinds, the two licences, the
three boxes), and `test/bird-art-form.test.mjs` fails when one side changes without the other.
`issue-form.mjs` is that test's reader of the form: the repository has no YAML library, so the
form is written in a small part of YAML and the reader refuses the rest.

## [card-page/](card-page/) — the words of a card's page

`strings.py` is the one change a card's page makes to the translation workbooks, as a script that
can be run again on a newer `master`: it adds the row `Loading…` (the line of the sign a page shows
while it waits for its pictures and fonts) to the `Other` sheet of `i18n/template.xlsx`, takes the
row `Back to {name}` out of the template and of every language's workbook (the bar of a card's
page had one control then, its cross, and nothing read that row any more; its way out is the one
word `Back` now, a row of the new look), has
`transform/sync-i18n-sheets.py` copy the new row into every workbook and regenerates the language
JSON. It was the first script here that takes a row out (`bird-display/strings.py` is the
second, by this one's function): the others only add, and the sync never
removes, so a row the site no longer shows would otherwise be asked of every translator for good.
It stops at a row somebody has translated. `--check` writes nothing.
`test/card-page.test.mjs` fails while the page's words lack a row or the row that went is back.

## [bird-display/](bird-display/) — the words of the bird display

`strings.py` is the one change that the display a visitor starts with, the historical plates,
makes to the translation workbooks, as a script that can be run again on a newer `master`: it
adds the row `The painted birds are plates from old bird books, not the game's art.` (the line
at the foot of every page, before the footer's "Plate credits" button) to the `Other` sheet of
`i18n/template.xlsx`, takes the row `You just selected a hidden asset pack! 🥚` out of the
template and of every language's workbook (the note about a picture pack is headed by the
pack's name, and nothing reads that row any more), has `transform/sync-i18n-sheets.py` copy the
new row into every workbook and regenerates the language JSON. It works by the functions of
`card-page/strings.py` and `daily/add-strings.py`, stops at a row somebody has translated, and
writes no translation. `--check` writes nothing.
`test/bird-display.test.mjs` fails while the footer's line lacks a row or the row that went is back.

## [art-wanted/](art-wanted/) — the birds for which no free painted plate was found

`art-wanted.mjs` writes `src/app/art-wanted/art-wanted.json`, the list of the cards for which no
free painted plate was found: the cards' ids, and each card's English name by its id. The page of a
card of the list that has no historical plate has a sign under the card that asks for hand-made art,
and the list's ids are part of the site's bundle. With a file, `node scripts/art-wanted/art-wanted.mjs <list.tsv>`,
it takes a new list (tabs between the columns, a first line that names them, the ids in the
column `card_id`, and in a column `name`, where there is one, each card's English name): it
refuses an id that is no bird's or hummingbird's card, a name that is not the card's, a list
whose first line is a card's row and a list with no row, and leaves out a card that has a plate.
`--mend` writes the list again as the tree stands, after an import of plates or after card data
was made again: without the cards that have a plate, and with an entry whose name is another
card's now moved to that card. `--check` writes nothing and names each fault, and `--count`
prints how many cards carry the sign. Plain Node, no package, no request;
`test/art-wanted.test.mjs` runs it on the committed list and on changed copies.
The same test holds every bird's and every hummingbird's card to one of three, a historical plate,
a place on the list or a record of the plates that is held back, names each card that has none, and
lets a card pass whose plate is held back and which is not on the list: such a card shows its
silhouette without the sign until its plate comes back or a new list names it.

`add-strings.py` is the one change the sign makes to the translation workbooks, as a script that
can be run again on a newer `master`: it adds the sign's words, which it reads from
`src/app/art-wanted/art-wanted.ts`, to the `Other` sheet of `i18n/template.xlsx`, has
`transform/sync-i18n-sheets.py` copy the row into every workbook and regenerates the language
JSON. `--check` writes nothing.

## [new-version/](new-version/) — the text of the line that says which version a page is

The page's foot says in its last line which version of the site the page is, by the stamp of its
build (`tools/site-stamp.mjs` makes the stamp, and the build's commands hand it to the builder).
`strings.json` has the one text of that line, `Version {stamp}`, with a note for its translator,
and `add-strings.py` puts it into the `Other` sheet of `i18n/template.xlsx`, has
`transform/sync-i18n-sheets.py` copy it into every language's workbook and regenerates the
language JSON; `--check` writes nothing and says what is missing. The work is
`plates/add-strings.py`'s, which it loads. It only adds a row and writes no translation, so on a
newer `master` take the workbooks, `i18n/tm/*.jsonl` and `src/assets/data/i18n/*.json` from
`master` again and run it once more. `test/new-version.test.mjs` fails while the text has no row.

## [look/](look/) — the words of the new look

`strings.json` lists the texts the site's new look says that the site had no row for, each with
a note for its translator, and `add-strings.py` puts the ones a workbook lacks into the `Other`
sheet of `i18n/template.xlsx`, has `transform/sync-i18n-sheets.py` copy them into every
language's workbook and regenerates the language JSON; `--check` writes nothing and says what is
missing. The work is `plates/add-strings.py`'s, which it loads. It only adds rows and writes no
translation, so on a newer `master` take the workbooks, `i18n/tm/*.jsonl` and
`src/assets/data/i18n/*.json` from `master` again and run it once more. The rows are there
before the pages that show them, so that the changes that draw the new look add none of their
own. `test/look-words.test.mjs` fails while a string has no row.

## [fan-art/](fan-art/) — the words of a bird's "Fan art" part

`add-strings.py` puts the strings of the "Fan art" part of a bird's page into the `Other` sheet
of `i18n/template.xlsx`, has `transform/sync-i18n-sheets.py` copy them into every language's
workbook and regenerates the language JSON; `--check` writes nothing and says what is missing.
`list-strings.mjs` is where it gets them: what the part's template hands to the translation and
the sentences of `src/app/fan-art/fan-art-words.ts`. It only adds rows and writes no
translation. `test/fan-art-section.test.mjs` fails while a string has no row. Both need Node
22.18 or newer, which runs the part's TypeScript as it is.

## [bird-page-forms/](bird-page-forms/) — the words of the links to the bird page forms

`add-strings.py` puts the strings of the two places of a bird's page that lead to an issue form
(the block of a bird without the part "The bird", and the line after that part) into the `Other`
sheet of `i18n/template.xlsx`, has `transform/sync-i18n-sheets.py` copy them into every
language's workbook and regenerates the language JSON; `--check` writes nothing and says what is
missing. `list-strings.mjs` is where it gets them: what the two templates of
`src/app/bird-page-forms/` hand to the translation. It only adds rows and writes no translation.
`test/bird-page-forms.test.mjs` fails while a string has no row. Both need Node 22.18 or newer.

## [daily/](daily/) — the daily puzzle's schedule and words

`pin-schedule.mjs` writes `src/app/daily/daily-schedule.pinned.json`: the bird of each of the
next 1700 puzzles of Birdle, as a number per day and not as a name, which
`daily-schedule.spec.ts` holds the schedule to. Run it when the card data gains or loses a bird
(after giving a new bird its date in `ADDED_LATER` of `daily-schedule.ts`). It refuses to move a
day that players have seen or will see within 30 days; `--check` writes nothing.

`hints.mjs` writes `src/app/daily/daily-hints.json`: for every card that can be a day's bird, the
sentence Birdle shows as its first hint, which is the card's printed flavour text with the bird's
own name taken out, and for each such bird the languages whose own flavour text can be the hint.
The rule is typed in the script, and so is the list of the cards that get no sentence
(`NO_SENTENCE`), each with why; the script words no sentence itself and stops at a card that is in
neither. Run it after a change of the card data or of a language's file; `--check` writes nothing,
and `--tables <folder>` writes the changed texts, the cards without a sentence and a row for each
language as tables for a reader. `test/daily-hints.test.mjs` holds the file to the script and the
sentences to a reading of its own. It needs Node and nothing else.

`add-strings.py` puts the page's sentences into the `Other` sheet of `i18n/template.xlsx`, has
`transform/sync-i18n-sheets.py` copy them into every language's workbook and regenerates the
language JSON. `list-strings.mjs` is where it gets them: the sentences as the code has them
(`src/app/daily/daily-words.ts`). It only adds rows and writes no translation, so to change or
drop a sentence, take the workbooks and `src/assets/data/i18n/*.json` from `master` again and
run it once more. `test/daily-words.test.mjs` fails while a sentence has no row. Both need
Node 22.18 or newer, which runs the page's TypeScript as it is.

## [languages/](languages/) — the words of the language picker and of the note on a translation

`add-strings.py` puts every text of `src/app/language-words.ts` into the `Other` sheet of
`i18n/template.xlsx`, has `transform/sync-i18n-sheets.py` copy the new rows into every
language's workbook and regenerates the language JSON; `--check` writes nothing and says what
is missing. The work is `daily/add-strings.py`'s, which it loads. It only adds rows and writes
no translation, and `test/interface-words.test.mjs` fails while a text has no row. It needs
Node 22.18 or newer, which reads the TypeScript file as it is.
