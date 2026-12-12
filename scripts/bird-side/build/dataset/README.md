# dataset/: a row of an open data set as a source of a bird's page (AnAge)

A page may show a number that stands in one cell of AnAge, the table of life-history figures of the Human Ageing
Genomic Resources (Build 15 of 3 July 2023, under CC BY 3.0): the adult weight, the longest life on record, the
clutch, the incubation, the clutches a year, maturity. Nobody writes such a line. Each is a fixed pattern filled with
the cell's own number ("AnAge lists an adult weight of 392 g."), and a test holds every line to its pattern and its
cells.

The archive is in no folder of the build and in no repository. It is downloaded once from
`https://genomics.senescence.info/species/dataset.zip`, and its place is given to every tool by an argument; a tool
refuses a file of which one byte is not the pinned one. Nothing in this folder makes a request, and nothing in it
loads the build's own code: it stands by itself, on Python's standard library.

The generator of the pages (`page/sections.py`) calls this folder for a statement of the kind `ds`
(`{"id": "anage-weight", "ds": "weight"}`: the spec gives no words), and the checker (`page/test_sections.py`) holds
such a line with this folder's own check. The archive's place is given to both in `ANAGE_ARCHIVE`. No page shows a
line while its pattern has not been read and found true (`anage_read.py`).

## The files, one line each

| File | What it is |
|---|---|
| `README.md` | this guide |
| `anage.pin.json` | the pin: the archive's address, the time of each request, bytes and SHA-256 of the archive and of its two members, the release's name and date, the licence with the page and the line that state it, the host's own sentences on its copyright, what the host asks as a credit |
| `anage.py` | reads the archive, holds it to the pin, finds a bird's row by its scientific name, letter for letter (`check`, `row`) |
| `anage_rule.py` | the rule: the six facts and their columns, the fourteen patterns, when no line is made, how a figure is written, the words behind a line's “i” and in a page's sources |
| `anage-words-approved.txt` | every fixed word of the rule, one on a line: the patterns, the counted things, the words of the box and of the sources |
| `anage-patterns-read.json` | each pattern with its SHA-256 and the verdict of its second reader, held to the words the verdict was given on (as handed over: every verdict is “not read yet”) |
| `anage_read.py` | the patterns as a reader is given them, and the readers' verdicts (`hand`, `take`, `show`, `fresh`): a sheet a pattern with ten lines drawn by a seed, each with its cells; a verdict counts on the words it was given on and on no others |
| `anage_record.py` | the record of a line in the 36 columns of the build's record, and the check that reads every recorded cell anew and gives each faulty line one word |
| `anage_stands.py` | where a line may stand on a page that exists: only where the page has no figure of that kind and no sentence that may state the thing; how a page's figure and AnAge's stand to each other |
| `anage_table.py` | the tables for all cards of the site (`make`, `check`): each card's row, cells and lines, the cards without a row, the record, the sheet for the translation, the counts |
| `test_anage.py` | the tests, 42 of them |
| `red_run_anage.py` | the planted faults, 42 of them: each must turn one test red, and no other |

Section 2 of the build's rules (`RULES-SECTIONS.md`) says what this kind of source is; `tools/test_dataset.py` holds
that section to this folder, and the pages' side of the kind with it.

## The commands

From the build's folder, with the places of the three files that are not in it:

    A=<the archive, dataset.zip>
    L=<the saved page https://genomics.senescence.info/legal.html>
    D=<the saved page https://genomics.senescence.info/download.html>

    python3 -I -B dataset/anage.py check --archive $A --legal $L --download $D
    python3 -I -B dataset/anage.py row --archive $A "Podiceps nigricollis"

The patterns for their readers, and the readers' answers (a pattern is read once, by a reader in a fresh context
who is given its sheet and nothing else; `--seed` draws the same ten lines again):

    python3 -I -B dataset/anage_read.py hand --archive $A --out <a folder for the fourteen sheets>
    python3 -I -B dataset/anage_read.py take <pattern> yes|no --reason "<the reader's reason>" --round <number> --seed <the sheet's seed>
    python3 -I -B dataset/anage_read.py show
    python3 -I -B dataset/anage_read.py fresh        # after a pattern's words have changed: its verdict is “not read yet” again

The tests, and the planted faults (the tests on changed copies; a minute or two):

    ANAGE_ARCHIVE=$A ANAGE_LEGAL_PAGE=$L ANAGE_DOWNLOAD_PAGE=$D python3 -I -B dataset/test_anage.py
    python3 -I -B dataset/red_run_anage.py --archive $A --legal $L --download $D --work <a folder for the copies>

Without `--work` the copies are made in a new folder of the system's and taken away at the end. One test runs the
commands and writes their tables into a folder of its own, which it takes away again: in the place `ANAGE_WORK`
names, or in the system's when it is not set (the planted faults set it to their `--work`).

The tables for every card (`--coverage` is a table with one line a card: id, kind, set, name, scientific, page,
parts_missing; `--records` is the folder of the pages' records, a file a page):

    python3 -I -B dataset/anage_table.py make  --archive $A --coverage <cards.tsv> --records <folder> --out <folder>
    python3 -I -B dataset/anage_table.py check --archive $A --coverage <cards.tsv> --records <folder> --out <folder>

## What a line is, in short

- **A bird's row** is the row of class Aves whose `Genus` and `Species` together are the bird's scientific name,
  letter for letter. No row, no fact: nothing is guessed for a name of three words, for a name that AnAge has under
  another genus, or for two rows of one name.
- **No line** from a row rated “low” or “questionable”, from an empty cell, or from a number of eggs, clutches or
  days with a fraction.
- **The figure** is the cell's own number with every digit, in the column's unit. No span is made of one number.
- **A second unit** stands in brackets after the cell's own number where one of two fixed sums gives it, and
  nowhere else: a maturity whose days are a whole multiple of 365 says the whole years ("730 days (2 years)"), and
  a weight of 1,000 g or more says the kilograms, to three digits that count, with the word "about" ("38,925 g
  (about 38.9 kg)"). Nothing else is rounded or turned into another unit. The check makes both sums by itself.
- **The part** of each fact is said in one table of the rule (`anage_rule.FACTS`): the weight in Its size, the
  longest life in Conservation (a record is not a fun fact by itself), the other four in Nesting.
- **The longest life** says “in the wild” or “in captivity” as `Specimen origin` does (neither for “unknown”), and
  “at least” when `Sample size` is “tiny” or “small”.
- **The place of a line** is “release, key, column” (`ds:anage:15:<HAGRID>:<column>`). A new build of AnAge shuffles
  its keys, so a pin of another build refuses every line.
- **A row's references** are numbers of a list that this site does not hold; the box behind a line's “i” says so.
- **A `Source` that names a person** (“…, pers. comm.”) is written “a personal communication” in the record. No
  page shows that cell.
- **A pattern is read once.** While a pattern has no verdict “true” on the words it has today, the record of its
  lines says “not read yet”, and the checker of the pages lets no page show one.
- **The credit**: the name AnAge, its build and day, its address as a link, the licence's name and a link to it.
  The host's own sentences on what it asks, and on its copyright, are kept in the pin. The line of a page's sources
  ends with the holder of that copyright, by the name the host's page gives (`anage_rule.SOURCES_HOLDER`): the
  licence asks who passes the work on for the author's name where it is supplied (CC BY 3.0 Unported, section 4(b),
  read in its own text on 10 Dec 2026). It also asks that a changed work says that it was changed (section 3(b)):
  a figure in a second unit stands in brackets after the cell's own number, and the same line of the sources says
  that this site worked it out.
- **On a page that exists** a line stands only where the page has no figure of that kind. The page's record is read
  for that: its figures, by their unit and the words of their statement's id, and its sentences, with nets of words.
  A net proves nothing: a page can state the thing in words no net has. What the nets catch is held back and listed
  for a person (`DIFFERS.tsv`); before a page shows a line, a person reads the part it would stand in. The
  generator holds a new page by the same reading: it refuses a `ds` statement where the page has a figure of the
  kind, or a sentence that a net caught, and names what the page has.
