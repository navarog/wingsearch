# scripts/bird-side: the bird side of a card's page

A few birds' pages end with a part called "The bird": what old books say about the bird itself, after
everything the card says. Fun facts beside a picture from the book, what it eats, how it is built,
where it lives, its names, and the sources. This folder holds what that part says and the record of
where every word of it comes from.

**The rule: every statement has its record.** A sentence, a number, a word under an icon, a name in a
list: each is tied to the passage of a book it rests on, the passage is proved letter for letter
against the scan of the book, and a test fails when a statement has no passage, a passage no
statement, or a word was changed. Nothing is written into the page by hand, and nothing reaches a
visitor that is not in the record. A visitor sees the passage behind the small "i" beside a statement.

## Where things lie

| | |
|---|---|
| `specs/<genus-species>.json` | what a bird's page says: each statement and the passages it rests on, the pictures and their lines, the icons, the rows of the ruler; and `doubts`, what a maintainer should know before changing it |
| `data/<genus-species>.json` | the passages: the words as the scan's text layer has them, where they stand (book, leaf, lines), the words as the page shows them with every difference from the text layer listed, the headings they stand under, the numbers with their units |
| `data/_compare.json` | the same for the Wood-Pigeon, whose length every ruler shows for comparison |
| `data/proved.json` | the SHA-256 of each data file as it was proved against the scans; written by `proof.py --record`, never by hand |
| `works.json`, `books.json` | the books (author, title, year, imprint, why the copy is in the public domain) and their scans at the Internet Archive |
| `sources.json` | every outside file the data and the pictures stand on: address, SHA-256, size and the time (UTC) it was fetched. The files themselves are not in the repository (the text layers are large) |
| `pictures.json` | the pictures in `src/assets/bird-side/`: which box of which fetched page picture each is, its size and SHA-256, why it is in the public domain |
| `icons.json`, `icons/` | the food icons as they were fetched from the game-icons collection (CC BY 3.0, `icons/license.txt`), each with its author, its address, the time it was fetched and the path the page draws |
| `labels.txt` | the site's own words on that part of the page: headings, the names of columns and buttons, what the page says about itself. Everything else a visitor reads is a statement or a text made from the lists |
| `add-labels.py` | adds the rows of `labels.txt` that the translation workbooks lack, and makes the language files again (needs the transform group of `scripts/requirements.txt`) |
| `readings/` | the second readings: of every plain sentence against its passages, of every line about a picture against the picture, of every "read for it, and not found" note against the pages it names |
| `record/FACTS.tsv` | **the record**: every statement of every page, one line for each passage it rests on, with the passage, the book, the page, the files and their SHA-256, the link to the page in the scan |
| `record/PAGE-TEXTS.tsv` | every other text of a page that is not a label, with what it is made from |
| `make.mjs`, `check.mjs` | the generator and the check (below) |
| `proof/` | the proof against the scans (below) |

What the app reads is made from these and committed: `src/assets/data/bird-side/<genus-species>.json`
(one file per bird, fetched when the bird's page is opened), `src/assets/data/bird-side/index.json`
(which birds have a bird side, by scientific name) and the pictures in `src/assets/bird-side/`. The
component is `src/app/bird-side/`.

## The tools

```bash
node scripts/bird-side/make.mjs           # writes the pages' files and the record from specs/ and data/
node scripts/bird-side/make.mjs --check   # writes nothing; fails when a file is not what it would write
node scripts/bird-side/check.mjs          # holds the pages to the record; prints what does not hold
npm run test:data                         # runs that check (test/bird-side.test.mjs), and plants faults to see it fail
```

Node only: no package, no request. `check.mjs` reads the pages as the app is given them and does not
take the generator's word for them; its head lists what it checks. `test/bird-side.test.mjs` runs it on
the repository and then on faults it plants itself, one for each thing the record is there to catch (a
statement without a line, a line without a statement, a changed word, a text outside every mark, a text
changed under each kind of mark, a description of a picture, a bar wider than its number, a note that
says what is not so, a picture or an icon that is not the recorded file, an outside file without the
time of its fetching, a word written into the template, a text set by a binding, a word a stylesheet
writes with `content`, and more). A planted fault that the check does not find fails the test.
`e2e/bird-side.spec.ts` holds the page as a browser draws it to the same record.

The proof against the scans is the one step that needs the books:

```bash
BIRD_SIDE_SOURCES=<folder> python3 -I scripts/bird-side/proof/proof.py            # proves every data file
BIRD_SIDE_SOURCES=<folder> python3 -I scripts/bird-side/proof/proof.py --table    # one line per passage
BIRD_SIDE_SOURCES=<folder> python3 -I scripts/bird-side/proof/proof.py --record   # and writes data/proved.json
```

`<folder>` (or `proof/sources/`, which git ignores) holds the files of `sources.json` under the names
that file gives them: fetch each from its address. A file is read only when its SHA-256 is the listed
one, so a scan that was changed since is refused and not read. Python's standard library only. The head
of `proof.py` lists the rules: the quoted words stand on the named page of the scan character for
character; the words a page shows differ from the text layer only where the data file says so; the page
number, the heading, the figure of a number and its conversion are what the scan gives.

CI has no scans. It holds each data file to `data/proved.json` instead: a data file that was changed
after it was proved fails `npm run test:data` until it is proved again.

## Adding a bird

1. **The book.** A scan at the Internet Archive of a copy that is in the public domain. Add the work to
   `works.json` (with the imprint as the title page has it, and the ground) and the volume to
   `books.json`.
2. **The files.** Fetch the scan's text layer (`_djvu.xml`), its scan data (`_scandata.xml`), the
   Archive's record of the item and the picture of every page you quote, and add each to `sources.json`
   with its address, SHA-256, size and the time it was fetched. **A file without that line does not go
   in**, and neither does anything made from it: the check fails on one.
3. **The passages.** Write `data/<genus-species>.json`: for each passage the words exactly as the text
   layer has them and where they stand. Read each against the picture of its page; where the text layer
   is wrong, list the difference (the scan wins over its text layer). Run `proof.py` until nothing is
   refused, then `proof.py --record`.
4. **The page.** Write `specs/<genus-species>.json`. A statement is one of five kinds: `say` (a short
   plain sentence, with the passages it rests `on`), `quote` and `word` (the book's own words, which must
   stand in the passage letter for letter), `number` (the book's figure; a conversion is the figure times
   a stated factor), `none` (that a thing was read for and not found, with what was read). **No sentence
   may say more than its passages.** Where a passage is about one form, one sex or one specimen, the
   page says whose it is.
5. **The pictures.** A picture is a part of a fetched page picture, cut out and made smaller, nothing
   else changed: no drawing, no retouching, nothing made by a model. Put the WebP in
   `src/assets/bird-side/` and record it in `pictures.json` (the file it was cut from with its
   fetching, the box, the size, the SHA-256, the ground). An icon is a file of the game-icons collection
   as it was fetched, recorded in `icons.json` with its author; the page draws its path unchanged. Bars
   and rulers are drawn by code from the books' numbers.
6. **The second readings.** Every plain sentence is read against its passages by a reader who is given
   nothing else, and the answer is recorded in `readings/plain-sentences.json`; the same for every line
   that describes or credits a picture (`readings/pictures.json`) and for every "read for it, and not
   found" note (`readings/not-found.json`). A sentence that is changed by one letter counts as not read.
7. **The labels.** A word of the page's frame that is not yet in `labels.txt` goes there, and
   `scripts/bird-side/add-labels.py` then adds its row to the `Other` sheet of `i18n/template.xlsx`, to
   every language's workbook and to every language file. It only adds, so it can be run again: when
   another branch has changed the workbooks, take that branch's workbooks and language files and run it
   once more. A label names a part or says what the page did; it says nothing about a bird. The books'
   words are not translated.
8. `node scripts/bird-side/make.mjs`, then `npm run test:data`. Then `npm run build-pages && npm run
   test:e2e`: the browser tests take their birds from `index.json`, so the new bird is tested without a
   line of its own.

To change a sentence, change it in its spec, have it read again, and run `make.mjs`. The test fails
until all three are done.

A bird is known by its scientific name, as the card data has it. When a regenerated card list changes
that name, the check fails until the spec follows.

## What no machine checks

- **That a plain sentence says no more than its passages.** That is a reading, and the record holds
  each reading with its verdict. The plain sentences and the descriptions of the pictures were written
  with a language model, and the second readings in `readings/` were made by a language model that was
  given only the words and what they rest on. No person has read them all. The words given as a book's
  are the book's own, and that is proved by a script.
- **What the short lines beside a passage say about the book.** Whose words a passage is ("Words of
  T. H. Potts, as Buller transcribes him."), which form of the bird the book speaks of, what a number is
  of ("Length, of a good-sized female"), how a book is cited and on what ground a picture is in the
  public domain. They come from the free fields of the data files (`of`, `by`, `label`), from
  `works.json` and from `pictures.json`. The test holds each to its line of `record/PAGE-TEXTS.tsv`, so
  none can change unseen; but `proof.py` does not prove these fields (its head says so), and
  `readings/` holds no second reading of them. They were written with a language model, like the plain
  sentences. A person who changes one reads it against the heading the passage stands under and the
  page of the scan.
- **The differences between a scan's text layer and the picture of its page.** They were read on the
  picture; each data file says which were found.
- **That a picture is the part of the page its record names.** The check holds the file to the recorded
  SHA-256 and size; the box is there for a person to compare. No tool of the repository makes the cut.
- **That a book is right.** These are books of 1853 to 1914. The page says so above its first line and
  names the book behind every statement; it does not say what is known today.

## Licences and credit

The books are in the public domain; `works.json` has the ground for each. The pictures are parts of
their plates and figures, credited under each picture and in the sources of the page; where a book does
not name who drew a figure, the page says that. The food icons are by Delapouite and Lorc, from
[game-icons.net](https://game-icons.net), under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/);
the page names them and links both, and draws each icon's path unchanged, in the page's ink.
