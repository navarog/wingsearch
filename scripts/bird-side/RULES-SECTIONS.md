# The bird side in sections: how a fact gets onto a page

These are the rules the twenty pages in sections were built by, and that `build/page/sections.py` and
`build/page/test_sections.py` hold. They are the rules of the first three pages (Peregrine Falcon, Wrybill,
Sri Lanka Frogmouth) with the nine decisions as ruled on 5 December 2026 (S1 to S9) and the second reader's
notes 15 to 22 built in; section 13 lists what changed. Where a rule is held by code, the line says by which:
**G** the generator refuses to build the page, **T** a test of the checker is red, **R** a second reader's
recorded verdict, without which T is red. A rule with none of the three letters is a rule of writing and is
held by nothing but the writer; section 12 lists those. The counts on the twenty pages are in
`BUILD-REPORT.md`.

## 1. What a page is

A page has parts in one order: the lead, Its size, Habitat, Food, Nesting, Behaviour, Range, Conservation, Fun
facts, Its names; then the links out and the sources. (G, T)

- The **lead** is the page's own: the one thing the bird is known for, under a title of its own ("The
  dive", "The bill", "The acorn store", "The crossed bill").
- A part has **one to four tiles**; Fun facts has one to three facts. A tile is one of: a line (with at most
  one smaller line under it), a figure or two, a ruler, a row of food pictures, the status, a block of
  Wikipedia's own words. In Range the map counts as one tile, and so does the note that stands in its
  place; a line of the Range stands beside it, and the checker asks for one (section 10). What the game card prints stands as a dashed
  line beside the tiles and is not counted: a part that would hold nothing but the card's line is no part,
  and is left out (it then shows the line of section 6). Until 9 Dec 2026 a part had two tiles or more; a
  part with one sourced fact now stands with that one. (G, T)
- A part's heading is a heading (`h2`), one per part, and carries no sign (S5). A part may carry its own
  title ("Size and look", "Where it lives"); the row of names at the top lists the parts as titled and
  stays (S8). (T)
- **The top bar of a page is only an "×" on the right.** (T)
- Nesting shows the eggs in a clutch as a figure, a line on the eggs, a line on the nest, and the card's
  nest type named as the card's. A Nesting of one tile shows what there is: the clutch, or one line with
  the note that no number of eggs was found; the card's nest type stands beside it. Conservation shows the status, the year of the source Wikidata names for
  it, what the status means, and that it was read from Wikidata alone. Range shows the map. (T)
- A part with nothing sourced is not written, and the page says so in its place: the part's heading and one
  fixed line (section 6). The Range and the Conservation part stand on every page, because each has words
  of its own where its source has nothing (a note in the map's place, section 10; "Wikidata gives no status
  with a reference", section 2). Two thin parts may stand as one under one of the two places in the order,
  under a title of the page's own ("Where it lives" for the Range with what there is of the habitat); the
  part that carries the other names it in the spec (`"with": ["habitat"]`), and no line is then shown for
  the part so named (section 6). (G, T)
- **A bird may come without a page in the first layout, and without a book** (ruled on 6 Dec 2026). Its
  page is then held to its card as the twenty are to theirs: the spec's bird is the card's scientific name,
  its name the card's English name, its address the name in small letters with hyphens. A page without a
  book is made from Wikipedia in this site's own words, from Wikidata and from the card; it shows no
  picture from a book, and its map is section 10's. (G, T)
- **A thin page is built and shown** (9 Dec 2026: a page with what there is beats no page). No number of
  statements is asked of a page; until then a page had 26 or more, and a bird with fewer was set aside.
  **The least a page must have** is the lead and one more part, each holding a statement that rests on a
  pinned source: a sentence of the pinned article, a statement of the pinned item (the status read from
  Wikidata counts), a passage of a book. What the game card prints does not count, and neither does a note
  of what was looked for and not found, nor a line made of a row of a data set (section 2). For a page with less the generator ends with the words "SET ASIDE",
  and the bird is listed (`tools/batch_aside.py`), not shown. Every rule on copied words, on a statement's
  record and on its second reading holds for a thin page as for any other; a measure of copied words keeps
  its number (a page whose article is short shows fewer of Wikipedia's own words, or none). (G, T)

## 2. Every line has its own source, in pinned bytes

A page rests on five kinds of source and on nothing else. Every statement of a page has at least one line in
`FACTS.tsv`, with the source in the form that file had for the first layout's pages, and thirteen more columns
for the new kinds (`part`, `source_kind`, `source_revision`, `licence`, `sentence_sha256`, `sentence_words`,
the five columns of the measure of section 4, `shown_as`, `second_reader`).
A line that rests on a row of a data set is kept in the same columns, and no column is added for it: its
`source_kind` is `dataset`, its `kind` is `ds`, and its `entry` is the place of the cell,
`ds:anage:<build>:<key>:<column>`.

| Source | What a line may take from it | What the record keeps | Held |
|---|---|---|---|
| An old book (public domain) | a passage of the proved data: its exact words in quotation marks, a figure turned into metric as on the first layout's pages, or the fact in our words | book, printed page, leaf, the passage, the file of the text layer and its SHA-256 | T: the passage is the passage of the proved data |
| Wikipedia (CC BY-SA 4.0) | a fact, in our own short words; a figure with its unit, its span and its hedge; never a sentence, never a paragraph; its own words only as section 4 says | the article, the revision number, the place of the sentence (`wp:<section>/p<n>/s<n>`), **the SHA-256 of the sentence and the number of its words, not the sentence** (S9), the pinned file and its SHA-256, the licence | T: the sentence is read anew from the pinned revision at that place and must have the recorded hash; a figure must stand in it with its unit and its hedge |
| Wikidata (CC0) | the value of a statement that carries a reference of its own, in Wikidata's own label | item, property, value, the reference as Wikidata gives it, the revision | G, T: the value stands in the pinned item with a reference |
| The game card | what the card prints (the nest type), named as the card's | the site's own data file and its commit | T |
| A row of an open data set (AnAge, CC BY 3.0) | the number of one cell, set into a fixed pattern of this site's words that names the data set; the cell's own number with every digit, in the column's unit, and after it in brackets the same number in a second unit where a fixed sum gives it; never a figure the cell does not hold, never a word the cells do not say | the data set, its release, the row's key and the column (`ds:anage:<build>:<key>:<column>`), the cell and the five cells that qualify it, each with its column, the archive and the member with their SHA-256, the licence | G, T: every recorded cell is read anew from the pinned archive and must be the cell at that place; the line must be what its pattern makes of its cells |

- **Pinned** means: each file was fetched once, is listed in `build/tools/sections-sources.json` with its
  address, the time of the request, its bytes and its SHA-256, and the test refuses a file that is not the
  listed one. A line whose sentence is no longer in the file is red; so is a file with one byte changed. (T)
- **No file of the record holds a sentence of Wikipedia's** (S9). The pinned articles themselves are the
  only place where the sentences stand; they stay in the build's sources and are never part of a page or of
  what goes into a repository. `FACTS.tsv` keeps place and hash. The record of the readings keeps the line,
  the SHA-256 of what was read, where its grounds stand, and the reader's note with every row of five words
  of the article cut to three. The notes of a spec (`why`, `candidates`, `doubts`, `status_read`) are held
  the same way (`build/tools/sections_scrub.py` cuts, the test refuses). A failing test names the place of
  a sentence and its first four words. (T; `build/tools/sections_handover.py` reads a whole folder for it.)
- **A short sentence that another bird's article has too** (answered on 16 Dec 2026). A sentence of five, six
  or seven words that also stands in ANOTHER bird's article is no finding where a second reader has read the
  place and the record says that the line is a plain statement of fact in common words and rests on the
  page's own ground. From eight words on, and for a sentence of the page's own bird's article, both measures
  stay strict, word for word as they are. The record is `build/page/sections/plain/<Scientific name>.json`, a
  file a page: for each line that was read, its place in the page's spec, the SHA-256 of its present words
  and ground, the article and the sentence's place and count of words (never its words), and the readings.
  A line is let through, and with it what the build itself made of the line under the same item (the line
  as the record of the readings keeps it, a reader's note of that item, the rows and the elements a run
  makes of it), where the last reading of its present words is "true"; a line that was changed after it was
  read is a finding again. A place that cannot be tied to such a line stays a finding, but for a place of a
  book's own passage (the next point). The rule on quoted
  words (its two kinds: words that an article itself sets as a quotation from the Cornell Lab, shown in a
  box or a figure; a sound written out in letters under a footnote to the Lab) stands whole beside this rule
  and is held on every hand-over by its own two readings; no reading of this record stands for it. Each place
  let through is printed and counted. No line is worded so as to meet this rule. (T;
  `build/tools/sections_plain.py` holds the one function that the checker's test and
  `build/tools/sections_handover.py` both ask.)
- **The same sentence inside a book's own passage** (answered on 16 Dec 2026). A sentence of five, six or
  seven words of ANOTHER bird's article that stands inside a passage which a page holds as a book's own words
  is no finding where a second reader has read the passage and the record says so, one reader's word a
  passage. The passage is an entry of the page's data file of the kind `quotation` that is proved against its
  book and was read a second time against the scan, whether a part of the page shows it or not. The reader is
  given the passage whole, with two marks around the words, and the credit that a page prints under it, and
  says whether the marked words are a plain statement of fact in common words. The record is the page's file
  of `build/page/sections/plain/`, under "passages": the passage's id, the place of the words in the passage
  as the page shows it, the SHA-256 of the passage's present words and that place, the article and the
  sentence's place and count of words (never its words, and no word of the passage), and the readings. A
  place of the passage is let through, and with it what the build made of the passage or keeps of it under
  the page's name and the passage's id, where the last reading of its present words is "true"; a passage
  that was changed after it was read is a finding again, and so is the same passage on another page, which
  has no reading of its own. A line of the page's own wording never follows a passage: a statement or a
  candidate that rests on the passage and holds the words is a finding until it is read as a line. The
  passage itself is never worded again, cut or dropped, and none is chosen or left out so as to meet this
  rule; a passage that was not read "true" stays a finding. Each place let through is printed and counted.
  (T; the same one function of `build/tools/sections_plain.py`.)
- A **Wikidata statement without a reference** is never shown. (G)
- A Wikidata statement **whose own reference is a work this site links and never copies** is not shown
  either (the Cornell Lab's sites, and the printed forerunner of one of them) (S6). (G)
- A **count that Wikidata gives with a fraction** (a "litter size" of 4.5) is not shown, neither as a figure
  nor in a line: it is by its look a mean, the item does not say so, and a page cannot say "on average" with
  a source. A whole number may stand as a count (the Red Junglefowl's clutch of 6). (G, T)
- The **conservation status** is Wikidata's value, with the year its reference names, always; the page
  says in words that it was read from Wikidata and not from the Red List. The year is one of three kinds, and
  the line says which: the Red List's edition, the year a source was published, or the year Wikidata looked
  it up. (G, T)
- **Where the item gives no status with a reference** (ruled on 6 Dec 2026), Conservation says so in the
  status's place, as a "looked for, and not found" note: "Wikidata gives no status with a reference." and,
  under it, "Looked for on Wikidata alone; this site has not read the Red List itself." The
  note has its "i" and its reader like every other; its ground is the item's own statements of a status as
  the pinned copy has them (none, or one without a reference). The generator refuses the note where the
  item has a status with a reference, and on such a page refuses a line of ours that states a status from
  the article: a status is Wikidata's or it is not shown. (G, T) None of the twenty-three pages is one.
  On such a page a sentence may be known as one that speaks of a status by a word that stands in it in its
  plain sense, and speak of none (a population that is said to be extirpated from a land). The row of
  `status_read` that names it may say so, `"speaks_of_no_status": true`: the sentence is still named and
  still read, and its second reader is asked whether it speaks of no status and of no listing of the bird.
  The generator takes the word only on a page that shows no status, only with the value true, and only of
  a sentence that holds neither the word "IUCN" nor the words "Red List" (answered on 14 Dec 2026) and
  does hold a word such a sentence is known by. (G, R, T)
- **When a pinned sentence of the article states another status, or a newer year, both are shown, each with
  its source** (S3): the status tile carries a second line, "Wikipedia's article: …", in our own words, with
  its "i". Nothing is corrected silently. How it is held: the generator finds every sentence of the article
  that speaks of a status (the IUCN, the Red List, a category's name, "listed as …"); each must either be
  what the second line rests on, or be named in the spec (`status_read`, with the reason: the same status
  and no year; a country's list, not the Red List; not about this bird). For every sentence named and not
  shown a second reader is asked one question: does this sentence state no other Red List status of the bird
  and no newer year? Only "true" passes. (G, R, T) The words such a sentence is known by were widened after
  the second reading of the twenty ("at risk", "special concern", "extirpated", "considered endangered", a
  status word beside an Act, a list or a committee): a country's listing had gone past the first pattern.
- **A listing that is not the Red List's** goes one of two ways. A listing by a country's own body that
  stands today is shown beside the status, as the second line (Canada for Sprague's Pipit, the Bobolink and
  the Peregrine Falcon; Singapore for the Red Junglefowl). A listing of a state, a province or an island
  group, a listing that has ended, and a listing under an "if" is at most an ordinary line of the part
  (California for Swainson's Hawk; the list of the United States that the Peregrine left in 1999), and is
  named in `status_read` either way.
- **What a status means** is one fixed line per status, in this site's own words, the same on every page
  (S4). The five lines were read once more by a second reader for truth and plainness; the record
  (`build/page/sections/status-means.json`) holds each line's SHA-256, and the test is red when a line is
  changed and not read again. (R, T) They have no pinned source: the Red List was not read.
- **Nothing of the Cornell Lab's sites** is on a page but links: no text, no figure, no map, no picture. (T:
  their names stand only inside the links out.)

**The fifth kind: a row of an open data set** (taken in on 9 Dec 2026). The data set is AnAge, the table of
life-history figures that the Human Ageing Genomic Resources keep. Its rule, its pin, its readings and its own
tests are the folder `build/dataset/`, which stands by itself; `build/dataset/README.md` says what each file is.
At the points below, T is a test of that folder (`dataset/test_anage.py`, run with the pinned archive) or a test
of the checker, which holds every such line of a page against the archive again.

- **A data set is pinned** as every other source is: the address of the archive and of the page that offers it,
  the time of each request, the bytes and the SHA-256 of the archive and of each member, the release's own name
  and date, the licence with the page and the line that state it, and what the host asks as a credit. The pin is
  a file of its own (`dataset/anage.pin.json`) and not a line of `tools/sections-sources.json`, because the
  archive is no file of the build: it lies outside, and every tool is given its place (`ANAGE_ARCHIVE`). A tool
  refuses an archive of which one byte is not the pinned one. (G, T) The archive is never handed over:
  `build/tools/sections_handover.py` refuses a folder that holds it, or a file out of it, outside a folder
  `sources`. (T)
- **The place of a line is "release, key, column".** AnAge says of its keys: "As previously, the release of a new
  build means that HAGRID numbers were reshuffled." So a line names the build it was read in, a pin of another
  build refuses every line, and no line is carried from one build to the next: each is made again. (G, T)
- **A bird's row** is the row of class Aves whose `Genus` and `Species` together are the bird's scientific name,
  letter for letter. No row, no fact: a name of three words, a name that AnAge has under another genus and two
  rows for one name give nothing. The row's common name is not looked at. (G, T)
- **Six facts, each from the column that names it, each in one part:** the adult weight (`Adult weight (g)`) in
  Its size; the longest life on record (`Maximum longevity (yrs)`) in Conservation (section 7); and in Nesting
  the clutch (`Litter/Clutch size`), the incubation (`Gestation/Incubation (days)`), the clutches a year
  (`Litters/Clutches per year`) and maturity (`Female maturity (days)`, `Male maturity (days)`). No other column
  is read, and the part of each fact stands in one table of the rule (`dataset/anage_rule.py`, `FACTS`). (G, T)
- **A line is a fixed pattern filled with the cell's own number.** Nobody writes it and nobody judges it: the
  patterns are listed, letter for letter, in `dataset/anage-words-approved.txt`, and a test holds every line to its
  pattern and its cells. The figure is the cell's number with every digit, in the column's unit. After it, in
  brackets, the same number stands in a second unit where a fixed sum gives it, and nowhere else: whole years
  where a number of days is a whole multiple of 365 ("730 days (2 years)"), and from 1,000 g kilograms to three
  digits that count, with the word "about" ("38,925 g (about 38.9 kg)"). Nothing else is rounded, nothing else is
  turned into another unit, and no span is made of one number. (T)
- **Nothing is said that the cells do not say.** No "on average", no "usually"; a sex only where the column names
  one. The longest life says "in the wild" or "in captivity" as `Specimen origin` does, and neither when that cell
  says "unknown"; it says "at least" when `Sample size` is "tiny" or "small". (T)
- **A row rated "low" or "questionable"** in `Data quality` gives no line at all. (G, T)
- **A count with a fraction** (a clutch of 4.5) gives no line, as for Wikidata: it is by its look a mean, and the
  file does not say so. (G, T)
- **The record keeps the cells:** the fact's own cell and the five that qualify it, each with its column
  (`Specimen origin`, `Sample size`, `Data quality`, `Source`, `References`). The test reads each of them anew
  from the pinned archive. A `Source` cell that names a person ("…, pers. comm.") is kept as "a personal
  communication": neither the record nor the page names the person. (T)
- **A row's references are numbers of a list that this site does not hold.** The line stands as AnAge's own
  figure, and the box behind its "i" says so: "AnAge cites the references for this entry by number. This site has
  not read them." The box shows the cell with its column, the release and its licence, and links AnAge and the
  licence; the list of sources names the release once, with who keeps it and with the holder of its copyright by
  the name the host's page on its terms gives (the licence asks for the author's name where it is supplied, and
  asks that a changed work says so: a figure in a second unit stands in brackets, and the line of the sources says
  that this site worked it out); the top of the page names AnAge among
  "Facts from". (T)
- **How a page asks for such a line.** Its spec names the fact and gives no words:
  `{"id": "anage-weight", "ds": "weight"}`, as a line of its own or as the smaller line under a line (section 1).
  The generator refuses such a statement where it carries words, grounds or a hedge, where its id is not
  `anage-<fact>`, in another part than the fact's, for a bird without a row, for a fact of which the rule makes
  no line, and in a tile of another kind: no figure, bar or ruler is made of a number of the data set (section 8).
  The lines of the data set do not count for the least a page must have (section 1): a part that holds
  nothing but such a line is not the part that the least asks for beside the lead. (G)
- **Section 3 for this kind:** a second reader reads each pattern once, and not each line. The reader is given
  the pattern, the name of its column and ten lines drawn by a seed, each with the cells it is made of
  (`dataset/anage_read.py hand`), and answers yes or no with a reason (`dataset/anage_read.py take`). The file
  `dataset/anage-patterns-read.json` keeps the verdict with the SHA-256 of the pattern's words as they were
  read: a pattern whose words have changed since is unread again. No page shows a line whose pattern has no
  "true" on the words it has today. (R, T)
- **Section 5 for this kind:** a figure of the data set stands only where the page has no figure of that kind
  from a book, from Wikipedia or from Wikidata, and no sentence that states the thing in words. Where it cannot be
  told whether the page has one, the line is held back as well: the generator refuses it and names what the page
  has. Beside such a line a page keeps no note that a weight or a clutch was looked for and not found (section 6),
  and in Nesting the data set's line of a clutch stands where the figure or the note would (section 1). (G, T)
  The page's sentences are read for that with nets of words, and a net proves nothing: the writer who asks for
  such a line reads the part of the page it stands in (section 12).
- **No page that landed before 9 Dec 2026 shows such a line.** A page that has landed keeps its bytes; which of
  those pages could take a line, and which figures of theirs differ from AnAge's, is listed for a person to read
  and is decided line by line.

## 3. A second reader for every line of ours

A script can tell that a sentence stands in a file. It cannot tell that our line says what the sentence says.
So every line in our own words, every figure with what the page says it is ("How long: 34–58 cm"), every
"looked for, and not found" note, every note under a ruler, under food pictures or under a map, every title
and name a page's spec gives (the title of a part, the name of a ruler's row, the words before a book's
quotation or over a block), **every place of a map that rests on Wikipedia, and every sentence about a status
that a page does not show** is given to a second reader with the words it rests on and nothing else. A title
or a name is read against the statements it stands over, and has its row in `PAGE-TEXTS.tsv` (mark "name"):
on the page it carries the same mark as the build's fixed words, but it is no fixed word and not on the
approved list. (T) The reader answers true, doubt or false. Only "true"
passes, and the verdict is held to the very words read, by their SHA-256: when the line changes, or a word of
its grounds, the line is unread again. (R, T)

The reader is a fresh model call with no tools and no memory of the writing; it is given the line, its
grounds and the one question. A reader's doubt is not argued with: the line is written again until its
grounds carry it, or it is dropped.

A line that rests on a row of a data set (section 2) is not a line of ours in this sense: nobody wrote it. What
is ours is its pattern, and each pattern is read once, with ten lines it makes; the line itself is held to its
pattern and its cells by a test.

What the readers caught on the seventeen new pages was of the same few kinds as on the three: a hedge lost
("often", "usually", "may", "can", "only", "estimated"), a thing added that the source does not name, a
stronger verb than the source's ("keeps to" for "prefers"), a plural the grounds did not carry, and a line
about the map that said less land than the map fills. `BUILD-REPORT.md` has the counts, bird by bird.

## 4. Wikipedia's words: the measure, the threshold, what happens over it

A line is ours when it says a fact in our own short words. `build/tools/overlap.py` measures every line of
ours against each sentence of the article. Words are compared in lower case, without punctuation.

- **Longest shared run**: the longest run of words that stands in both, word for word.
- **Share in runs**: the share of the line's words that lie inside shared runs of three words or more.
- **Share in order**: for a line of eight words or more, the share of its words that stand in the sentence in
  the same order, with other words between them or not. It catches the short line that follows a sentence
  closely without a long run (a first wording of the Frogmouth's roost measured: run 3, share in runs 0.30,
  share in order 0.70).

**A line is close when its longest shared run is 5 words or more, or its share in runs is 0.6 or more, or
(from eight words) its share in order is 0.7 or more.** Each sentence is measured by itself and the nearest
counts. A close line is refused by the generator. (G, T) The writer then does one of two things:

1. writes it again, until it is not close; or
2. shows the words as Wikipedia's: in a block of their own, in quotation marks, that carries the mark
   "Wikipedia · CC BY-SA 4.0" and a link to the very revision (S2); the record says "Wikipedia's own words,
   in a block marked CC BY-SA 4.0" for it. A block holds a part of one sentence, never the whole of
   one, and at most 40 words, and stays in English in every language (S7). (G, T) A part, because the record
   and the sheet for translation hold a block's words too, and no file but the pinned article holds a
   sentence (S9; a short sentence that another bird's article has too is the one case apart, section 2).
3. A figure that Wikipedia writes in words ("three or four, rarely five") stands in quotation marks like a
   book's, with the line **"Wikipedia's words."** right under it: the sources say that words in quotation
   marks are a book's unless the page marks them as Wikipedia's. (G, T)

**What is measured** (the second and third are new with the twenty):

- every line that rests on Wikipedia, against the sentences it cites (G) and against every sentence of the
  article (T);
- **every line that rests on a book, on Wikidata or on the card as well**, against every sentence of the
  article: a line of the page's own may not run along the article by chance or by habit (G, T). The line
  under a map's legend is the first layout's; where that line itself is close, the spec words it anew and it
  is read again;
- **every title and every name** (the title of a part, the name over a figure, the name of a ruler's row,
  the words before a quotation, a note), against every sentence of the article, by the same three measures
  with one difference: the share in runs counts only from five words, since a name of three or four words
  that a sentence has too is a name and not a copy. (G, T: `sections.label_measure`.)

Three lines on each side of the threshold, as measured on the first three pages
(`build/page/sections/rewritten.json` keeps the first wordings that were over it, as the test's examples):

| | The line | Longest shared run | Share in runs | |
|---|---|---|---|---|
| over | "Older names: the duck hawk in North America, the black-cheeked falcon in Australia." | 6 | 0.86 | written again |
| over | "The nest is a small pad of moss, lined with down and covered outside with lichen and bark." | 7 | 0.72 | written again |
| over | "As a rule, only those that breed in Arctic climates travel far for the winter." | 5 | 0.33 | written again |
| under | "In the past it has also been called the duck hawk (North America) and the black-cheeked falcon (Australia)." | 4 ("the black cheeked falcon") | 0.53 | stands |
| under | "It usually strikes prey in mid-air, with a clenched foot; the blow stuns or kills." | 4 ("with a clenched foot") | 0.44 | stands |
| under | "Its feathers have the colours of dried leaves, and it roosts quietly on a branch: hard to see." | 4 ("of dried leaves and") | 0.39 | stands |

**A word or two under a food picture** ("pigeons and doves", "waterfowl") and **a land's name in the map's
legend** ("New Zealand", "Otago") are Wikipedia's exact words, as a book's are on the first layout's pages:
they are shown as a statement of the kind "exact words", in quotation marks, and the measure does not apply
to them. A land's name is at most 6 words; a row of lands that one sentence names one after the other, at
most 20. (G)

**The box behind an "i" names the place of Wikipedia's sentence and never shows it** (S9). For a line that
rests on Wikipedia the box says: "Wikipedia, “Peregrine falcon”, section “Speed”, paragraph 1, sentence 4, as
the article stood on 28 November 2026.", then "The sentence is not copied here. Wikipedia's text is under CC
BY-SA 4.0." and a link to that very revision at the section. For a figure the box adds how the figure is
written there ("The figure stands there as “184 km/h”"): the number, its unit and its hedge, at most 8 words.
(G, T) A book's passage is still shown in its box: the books are public domain.

**A figure keeps its hedge.** The generator knows these words of a sentence as hedges and refuses a figure
that drops one: about (around, roughly, approximately), nearly (almost, close to), over (more than), up to
(reaches, as many as, as much as, as long as, as large as, as heavy as, as high as), usually (generally,
typically), under (less than). A hedge the generator does not know ("at least", "fewer than", "greater
than") is kept in the name over the figure, which a second reader holds against the sentence.

**No sentence of Wikipedia's stands whole on a page, and no paragraph.** Held on the page as it lies on the
disk, boxes and all, against every sentence of the pinned revision, cited or not (T):

- outside a marked block, no sentence of five words or more stands whole;
- no paragraph has all its sentences on a page, a marked block counted (a word or two that head a list,
  shorter than five words, are no paragraph);
- no text of a box, a note or the sources shares a run of five words with a sentence;
- **a name in its own place is left out of these two measures, and nothing else is** (10 Dec 2026; two halves
  had met it): the title of a book in a citation of that book, the article's title in a citation of the
  article, and the card's name where the page prints it as the bird's name (at the head, and in the page's
  title). Each is set by its source and by no writer, and an article that names the same book, or the bird,
  shares those words by need. The same words anywhere else (a line, a note, a box, the citation of another
  source) are measured as before, and so is everything else a citation holds;
- **the words of Wikipedia's a page shows are few**: at most 80 words and at most 5% of the words of the
  article's text, counted twice: as the generator knows them (the block, the words under food pictures, the
  names in the map's legend, how figures are written), and in the page's own text (every word that stands in
  a row of five or more which a sentence of the article has too; a book's passage that meets one by chance
  is counted as well, the names of the point before in their places are not). On a short article 5% is 20 to 40 words: the writer spends them on the figures that
  matter and says the rest in a line. One line more is left out of the second count, there and nowhere else
  (answered on 14 December 2026): the line the generator prints in a box from the reference of a statement of
  Wikidata's (“Wikidata names its source: …”). Its words are Wikidata's name for a source; the same words in any
  other place of the box or of the page are counted.

**How a reader is told which words are under which licence.** Three places, and they say the same:
the block itself carries the mark and the link to the revision; every box behind an "i" that rests on
Wikipedia says that the sentence is not copied and that Wikipedia's text is under CC BY-SA 4.0, with the link
to the revision; and the sources end with one line. On a page with a block: "Words in a box marked “Wikipedia
· CC BY-SA 4.0” are Wikipedia's own and stay under that licence; so do the few words of Wikipedia's quoted
behind an “i”, in the map's legend, under a food picture or as a figure. Words in quotation marks are an old book's own,
unless the page marks them as Wikipedia's; the books are in the public domain. Every other line is this
site's own wording of a fact. Wikipedia's sentences are not copied here: an “i” names the place in the
article and links to it." On a page without a block the line begins with the books' words, then says that
the few words of Wikipedia's quoted in those four places are Wikipedia's own, under CC BY-SA 4.0, and goes on
as above from "Every other line" (in that order, so that "every other line" leaves out both). The
sentence on the books' words is new (note 19): a page quotes a book in quotation marks, and "every line is
this site's own wording" was too round. "Or as a figure" names the fourth place where a few words of
Wikipedia's stand (a figure in the article's own words, with "Wikipedia's words." under it). A page that
rests on no book leaves the sentence on the books' words out: it would speak of quotation marks the page
does not have. That makes four fixed forms of the line (with a block or without, with a book or without),
and the generator picks by what the page holds. (G, T)

## 5. Which source wins

Two sources that disagree are both kept, and both are shown: one on the page's face, the other in the box
behind its "i" under "Another source" (or, where the difference is itself worth a reader's eye, in a small
line right under the figure). Both have their lines in `FACTS.tsv`; the second says "another source's figure,
in the box of …". Which stands on the face:

1. **A figure of the living bird** (a length, a weight, a clutch, days on the eggs, a count of birds): the
   newest source that states it with a unit. On the twenty pages this is nearly always Wikipedia's sentence;
   a measured specimen in an old book is one bird, and stands behind. Where only a book has the clutch, the
   book's words stand as the figure, in quotation marks.
2. **The status**: Wikidata's, always; what the article states otherwise beside it (section 2).
3. **What only one source has** stands as that source's, and the line names it when it is old: "An 1873
   book says …".
4. **Where the old book knows more** (a measured bill, what the bird was called, who first described it),
   the book stands on the face.
5. **A number carries its unit, and a span stays a span.** "34–58 cm", "usually 3–4 eggs", "about 12–26°":
   the hedge of the source is part of the figure and may not be dropped. (T)
6. **Sources that disagree about one thing and cannot be ranked are all shown as what they are.** The
   Peregrine's dive has three speeds in one article: the page sets all three on one ruler, each row named
   for its kind, and says under it that they do not agree.

Every disagreement met while writing a page is kept in its spec (`doubts`), with how it stands on the page.

**A figure of a data set goes the narrower way** (section 2): it is not set beside a figure of the same kind
from a book, from Wikipedia or from Wikidata, neither on the face nor behind an "i". Where the page has the
figure, the data set's is not shown at all; a pair that differs is listed for a person to read.

## 6. When nothing sourced exists for a part

The part is **not written, and the page says so in the part's place**: the part's heading, and under it
one fixed line, letter for letter:

> Not written yet: no free source was found for this part.

The line is one constant of the generator (`UNWRITTEN`) and one line of the approved labels, so that it
goes to translation as every fixed label does. It says nothing of the bird. It carries no "i", it is no
statement of the record and is not counted as one, and the part holds nothing else. The part's section
carries the mark `data-unwritten="<part>"` and not the mark of a part that stands (`data-top`), so that a
script can tell the two apart; the row of names at the top leads only to the parts that stand. The line
stands once for each part of the one order that the page is without, never in a part that stands, and never
for the Range or the Conservation part, which have words of their own (section 1). A part that stands as
one with another under a title of the two (`"with"`, section 1) shows no line: what there is of it stands
under that title, and the line's words would not be true of it. No page says of a missing part that it
will come: no "TBD", no "coming soon", no other word of promise. (G, T)

**After the line stands the link to the form on which anyone can propose the part.** The page itself
does not write it: a page asks for nothing and links only to the listed hosts, and the site's frame adds
the link by its own function. The section carries the form's file name for it
(`data-propose="bird-page-correction.yml"`); the form's file name and its address stand in one constant of
the generator (`PROPOSE`), and the address is written into no page. (G, T)

What was looked for and not found is still said **once, in the sources**, each on a line of its own:
"Looked for, and not found: a wingspan." Each has an "i", and the box behind it says what was read for it
(the article's revision, the item's revision, the book's pages). These notes are of single things inside a
part that stands (a weight, a wingspan, the number of eggs); the fixed line is of a whole part. (T)

**"Not found" is said of the whole article, not of its sentences.** The reader of the article cuts its
running text into sentences and cites nothing else; a weight that stands in a list of measurements or in a
table is in the article all the same, one click from the page. So a note of a weight or a wingspan is held
against everything the pinned article shows: its sentences, and every item of its lists, every row of its
tables and of its box, every caption (`tools/wikipedia_read.py`, `rest`). Where the article has the thing,
the note may not say "not found". It says **"Not shown:"**, what, and where the article has it ("Wikipedia
gives it only in a list of measurements, which this page does not cite."). The generator refuses the wrong
form either way, and the test reads the pinned bytes anew. (G, T) Four of the twenty pages have such a note.

**The kind of a note is one of a list, never a free word.** The generator holds a note against the article
by the words of its kind, and it has words for three kinds: a **weight**, a **wingspan**, a **clutch** (the
number of eggs). A note of any other kind is refused, unless the kind stands in
`page/sections/reader-only-kinds.json`: the short list of kinds that are the reader's alone, each with the
reason why no list of words can find it or rule it out. Today it holds one: **threats** (a threat to the
bird, or whether its numbers rise or fall). A kind in other words ("the weight", "body mass") is refused
with the list of kinds, so that a note cannot slip past the search by its name. A kind is added to either
list by whoever has the generator open, never by a writer. (G, T) The twenty use: weight (five notes),
wingspan (four), threats (two). Two more kinds are the generator's own and stand where their part is: the
**map** (section 10) and the **status** (section 2).

Why one line in the part's place, where until 9 Dec 2026 the part was left out. The reason for leaving it
out was that a line "nothing on X yet" in the middle of a page reads as a promise and as a hole, and that a
child reads it as a fact about the bird. That reason no longer decides, for three reasons. A page may now
be thin (section 1), and a thin page that silently lacks most of its parts tells its reader nothing of
what is missing or why. The line that stands now is not a sentence about the bird: it is the same on every
page, it says only that the part is not written and that no free source was found, and it is followed by
the way to propose the part. And its words were put to the owner of the site and stand as agreed. What the
old reason still holds is the rest: no sentence fills a gap, nothing is promised, and the account of a
search for a single thing stays in the sources. A second reader checks each "not found" note against the
article, the item and the passages; the article is given whole, with its lists, tables, captions and box,
and the reading is held to the SHA-256 of that text. (R)

## 7. Fun facts

One to three on a page (until 9 Dec 2026 two or three). A fun fact is a fact from a source like any other line: it has its "i", its line in
the record and a second reader's "true". It is picked by this rule, in this order:

1. **True of this species**, and said so by the source. Not of its family, not of one continent's birds.
2. **Surprising to someone who knows nothing of the bird**: a thing done, counted or dated that a reader
   would repeat. A record ("the oldest known lived 19 years") is not, by itself. So the longest life on
   record that a data set lists (section 2) is no fun fact: it stands in Conservation.
3. **Short**: one sentence of ours, at most one smaller line under it.
4. **Not said elsewhere on the page.** What the bird is known for is the lead, not a fun fact.
5. **A guess of an old writer is told as a guess**, with the writer's year, or left out.

Candidates that were weighed and not shown stay in the page's spec with the reason (`candidates`).

## 8. Figures are pictures of quantity

A figure is shown large with its unit, and where two or more figures share a unit they stand on one ruler,
drawn by code from the numbers: a bar as long as its figure, a fainter end where the source gives a span,
ticks with numbers under them. (T: a bar is as wide as its figure.) A ruler of shares ends at 100. Where a
ruler is narrower than its six numbers need, it shows the first and the last alone (the lines between
stay). The ruler's own width decides, in rem, not the page's in px, so that the rule holds in a narrow
column and when the reader's text is set larger; the generator reckons what the numbers need from the two
widest that stand side by side (a class `ax-…` on the ruler, a container query in `sections.css`). A large
figure does not outgrow its tile either: it is capped at 17.5 % of the tile's width, which changes nothing at
the usual text size from 320 px up. Rows of a
ruler are named for what they are, and a name is read by the second reader (section 3) and measured (section
4). Where a part shows a span, one line says what the fainter end means ("Where a source gives two figures,
the fainter end of a bar or a line shows the larger."): once in a part, under the first ruler that has one.
"Fainter", not "paler": in the dark theme that end is the darker one, and the word must be true of both
(note 18; T). The pages add no chart of another kind, no row of cards and no table for a reader.

A page may be its bird's own inside these rules: a ruler of male and female, of then and now, of the bird
against its bill; a big figure with a plain name. Never a fact without a source for the sake of a nicer
page.

## 9. Pictures

No picture on a page is drawn for it, and none is made by a model. A page shows only what the build already
holds: a figure cut from a public-domain book, with its credit; the licensed icons of the food pictures; bars,
rulers and the map, which code draws from numbers.

An icon stands under a food word only where a reader, shown the picture **before** the word and asked what
it shows, then said that it fits the word or is a fair stand-in for it. A stand-in is named in words under
the pictures ("A shrimp stands for “minute crustaceans” …"). (G, R, T: the record is
`build/page/sections/icon-readings.json`; a later bird's new pairs are in a file of its own,
`build/page/sections/icon-readings/<Scientific name>.json`.) A food whose picture does not fit is said in a line.

A bird after the twenty gets a figure only from its own book, where the leaves of its account hold one and its
ground for the public domain holds; otherwise the page has no picture and opens with its lead (B4). The lines
that describe or credit the figure are held against it by a reader who sees it (section 15).

**No heading carries a sign** (S5).

## 10. The map

One map system, the one of the first layout's pages, on the base that draws no border: the only line on a
map is the coast. (G: the generator refuses a map rule that strokes more than the coast. T: no stroke but the
coast's; the base inside the page is the base's bytes.) **The box that the button "About this map" opens
begins with: "This map draws no borders. A filled area shows where the book places the bird, not whose land
it is."** The build's page generator writes the sentence there; the generator of the pages in sections
refuses a page whose box of that id does not begin with it, and the test reads that very box. (G, T)

**The fills come from the books**, as on the first layout's pages: each is a place a book names, in the
book's words, read by a second reader there. **And a sentence of Wikipedia's that names a land the map has
may add a fill or take one away** (S1):

- The spec names the land's area, the kind (lives, breeds, winters, all year, or **not here**), the sentence,
  and the land's name exactly as the sentence writes it. The generator refuses a name that does not stand in
  the sentence. (G)
- In the legend the place stands under its kind, after the book's places, in quotation marks, with the mark
  **"Wikipedia"** and an "i" that names the sentence's place. "Not here" is a kind of its own with a line of
  its own: the land is left plain, as if no book had filled it. (T) For the Peregrine Falcon that takes New
  Zealand out of the world a book's one word fills.
- A sentence adds or takes away; it does not say the book's map once more. The generator refuses a fill on
  a land the book's map already shows with that kind, a fill that would paint over the whole of a book's
  fill, and a "not here" on a land no book fills. (G)
- Every such place is read by a second reader, who is given the sentence and this line: "On the map the area
  “New Zealand” is left unfilled and listed under “Not here” (the bird is missing there), for these words of
  Wikipedia's: “New Zealand”." Only "true" passes. (R, T) Two things the readers are for: that the sentence
  says of this land what the kind says (breeds, winters, is missing), and that the area is the land named.
- **A place may name a second sentence for its reader** (answered on 14 Dec 2026). A place rests on one
  sentence and shows its words of it. Where that sentence names its lands and does not say what they are (a
  list that follows a sentence on where the bird lives: "These lands include …"), the spec names on the
  place one sentence that stands before it in the same paragraph and says so (`"sentence_before": "wp:…"`).
  The place's reader is given it as a second ground, after the place's own sentence, and the place's line
  says so; the reader holds whether the two together say of the land what the map does with it. Nothing of
  it is shown: the page, its map and its record of facts are what they are without it, and no word of the
  article is added to a page. The second ground is a part of what the reading is held to, as every ground
  is: a place that gains it is read once more. A second sentence never adds a land: every land of a place
  stands in the place's own sentence. The generator refuses it on a book's fill, on a land that is "not
  here" and on a page of the first twenty, and refuses a sentence that is none of the pinned revision, the
  place's own, of another paragraph or after the place's own, and more than one. (G, R, T)
- Where a sentence changes the map, the line under the legend (the first layout's, which may say "and no
  other land") is worded anew and read again; its reader is given the legend and the map in words.
- The box "About this map" says, after its first sentence, what a place marked "Wikipedia" is.
- The credit of the map in the sources says whose words it is drawn from: "from the books' words" where
  the map is the books' alone, "from the books' words and, where the legend says so, from Wikipedia's" where
  a sentence fills or clears a land. (T)
- **Which named lands are filled** (ruled by the owner, 6 Dec 2026): **a land
  the sentence names as a place of the bird is filled whole; a part of a land fills the land whole, as a
  book's part does; a land named as an end of the bird's range is filled when it joins the map's other fills
  and not when it would stand apart; a land named with a hedge, or for a cut-off population, is not
  filled.** The spec says for each place by which clause it is filled (`rule`: "named", "part" or "end").
  Where the words before the land's name in its sentence tell a part ("northern", "parts of", "most of"), an
  end ("south to", "as far as", "from") or a hedge ("reported in", "isolated", "vagrant"), the generator
  refuses a place that does not say its clause: the writer has to look at the words and choose, or take the
  fill out. (G, T) Whether the clause said is the right one, the second reader holds: each place's reader
  is given the clause with the sentence. The reader of a place, and of a line that speaks of the map, is
  also given the rule in the words it was put in, with what its clause on an end means and where that
  clause stops (`map/ruled-words.json`, the answer `an end that joins`): a land named as where the range
  ends is filled when it joins the map's other fills, and the end of a range in a season or of a journey
  is a limit and is not drawn. Among the twenty, ten pages have a place that says its clause (nine
  where such a word stands near, each "named" where the word is meant of another land, and the Swainson's
  Hawk's since Brazil); of the 23 pages, twelve. One map of the twenty
  was changed for the rule: the one fill that the rule asked for there, Brazil on the Swainson's Hawk's map
  (its sentence says "southern Brazil"; filled whole, clause "part"), was made on the owner's answer of
  6 Dec 2026 and read by a second reader with the line under the map, which now says so. The limit spoken
  of here is one of a journey and of where a bird goes in a season beyond its range: a land that a sentence
  names as where the range in which the bird breeds, or the range in which it winters, ends is an end,
  filled under that word of the legend when it joins the map's other fills (answered on 16 Dec 2026).
- **A page that rests on no book** has a map only from sentences: each place is a land the map's set has,
  named in a sentence of the article, marked "Wikipedia". Its box "About this map" begins: "This map draws
  no borders. A filled area shows where a sentence of Wikipedia’s places the bird, not whose land it is.",
  and its credit in the sources reads "drawn by this site from Wikipedia’s words, as the legend says". Where
  no sentence names such a land, **Range has its lines and no map**, and the sources say once: "Looked for,
  and not found: a land that the map can fill." with what was read; the generator holds that note against
  the names of the map's areas in the whole article and refuses it where one stands there. (G, T)
- **A word that a ruling fills.** One kind of word the rule of names fills too far: a part of a continent
  named by the continent. `map/ruled-words.json` lists such words with the areas a ruling fills for them.
  Today it holds one: "interior North America" fills Canada and the United States without Alaska and
  Hawaii, each whole (ruled on 6 Dec 2026, for the Trumpeter Swan). A second reader of such a place is given
  the ruling and judges by it; the line under the map says which lands are filled for the words. (R, T)
- Nothing is read from a map of someone else's.

**Under every map one line says what the map is filled from and where it still differs from the lines under
it.** (G: a range without that line is not built. R, T: the line is a note; its reader is given the fills,
the lines of the range and the map in words.) Three of the twenty:

- Peregrine Falcon: "The map is filled from a book of 1903 that calls the bird cosmopolitan. New Zealand is
  left plain for a sentence of Wikipedia's; the other lands the first line below names as missing are not
  taken out."
- Trumpeter Swan: "Canada, the United States without Alaska and Hawaii, and Ontario are filled from a 1903
  book. Alaska is marked for words of Wikipedia's: the most pairs breed there. Mexico, where the bird is
  counted as gone, is not filled."
- Sri Lanka Frogmouth: "The map is filled from a book of 1895 and shows Sri Lanka alone. The Western Ghats of
  India, named in the line below, are not drawn." (No sentence names a land the map has as an area of its
  own: the Western Ghats are a mountain range.)

**The picture test of a map inside a page** (`build/tools/test_page_maps.py`, the first layout's) is run on
the pages in sections as they stand. It was mended for them in this build's copy (note 15): it reads the
light theme's colours for a light browser (the pages in sections carry a dark theme, whose rules came last
in the style and were taken for the map's colours), and it knows a land left plain. `README-SECTIONS.md`
says exactly what changed.

## 11. Links out, and what a page asks for

The links out are the live site's own, made the same way: eBird by the bird's code, All About Birds by its
name where the live site links it, Wikipedia by the article. They are links and nothing more; nothing of
those sites was read. (T: a link goes only to a listed host; the names of the Cornell Lab's sites stand
nowhere but in the links.)

A page is one file. It asks for nothing: no script, no font or picture from another address. (T; and
measured in a browser that can reach no host: each page asked for its own file and nothing else.)

**Every character of a page stands in a font file the page carries.** `build/page/sections/fonts/fonts.json`
lists every font file of the build with its SHA-256 and the characters it holds. **The list is written by
`build/tools/sections_fonts.py` from the files' own character maps and never by hand** (note 16): the
checker of the pages is standard library only and cannot open a compressed font file, so it goes by the
list, and a test of its own (`build/page/test_sections_fonts.py`, which needs fontTools) reads the files
anew and is red when the list claims a character a file does not hold. The generator refuses a character no
file holds, and a page that needs more than the Latin files carries the site's own Latin Extended files of
the same family as well, each with the range it serves. (G, T) The two further files are the site's own
(`src/assets/fonts/` of its repository, unchanged), under the SIL Open Font License 1.1; the licence's text
is `build/tools/fonts/Jost-OFL.txt` (note 21).

Light and dark: a page follows the reader's setting. The dark colours of the bars and the map are steps of
the same four hues, measured against the dark land and the dark sea. A picture from a book keeps its own
light paper.

**An "i" has 40 px to be touched**, also where one stands right under another: a smaller line under a line
is set 16 px below it, and a line in brackets under a place of a map's legend has 20 px under it (note 22;
measured in the browser on every page at every width from 320 to 1920 px, see `BUILD-REPORT.md`).

## 12. What no code holds

- Which of two sources stands on the face (section 5). The spec says it, the record keeps both, and the
  second reader sees both; no test ranks sources.
- That a fun fact is surprising, and that a candidate was rightly left out: the writer's judgement, with the
  reason kept in the spec.
- That the lead is what the bird is known for. A second reader holds that its title is true of what stands
  under it, not that it is the right choice.
- That a line is good English for a child of ten. The second reader judges truth, not style.
- What a Red List status means: five fixed lines of this site's own, read by a second reader for truth and
  plainness, with no pinned source (section 2).
- That Wikipedia's sentence is itself true. A page says what the article says in a revision of a stated day;
  where an old book says otherwise, both are shown.
- That every sentence of an article which speaks of a status was found. The generator finds them by words
  (section 2); a sentence that states a status in other words is found only by the writer.
- That a land a sentence names should be drawn. The rule of section 10 says which; the generator holds it
  where the words before the name tell (a part, an end, a hedge), and the reader holds each place chosen
  with its clause. That a land the writer left out should have been filled, no code and no reader sees.
- That a "threats" note is true: the kind is the reader's alone (section 6).
- That no sentence of a page states what a line of the data set states (section 2). The generator reads the
  page's own statements with nets of words; a sentence in words no net has is found only by the writer who
  asks for the line.

## 13. What changed since the three pages

| | Ruling or note | What the build does now |
|---|---|---|
| S1 | a sentence may add a fill or take one away | section 10 |
| S2 | the licence mark on a block and once in the sources | as built for the three (section 4) |
| S3 | Wikidata's status always; another status or a newer year of the article beside it | section 2 |
| S4 | the five lines of what a status means are the site's to word | worded anew, read, held by hash (section 2) |
| S5 | no signs beside the headings | as built (sections 1, 9) |
| S6 | a Wikidata figure whose source is a link-only work is not shown | as built (section 2) |
| S7 | a block of Wikipedia's words stays English | as built (section 4) |
| S8 | the length and the row of part names stay | as built (section 1) |
| S9 | the box names the place; the record keeps place and hash | sections 2, 4 |
| top bar | only an "×" on the right | section 1 |
| 15 | the picture test of a map in a page | mended in this copy (section 10) |
| 16 | the font list | written by the tool, held by a test (section 11) |
| 17 | titles and names measured | section 4 |
| 18 | the word for the end of a bar | "fainter" (section 8) |
| 19 | the line on whose words are whose | allows for a book's words (section 4) |
| 20 | the record kept the sentences | no longer (S9) |
| 21 | the font files' licence | said as the build has it (section 11) |
| 22 | an "i" right under another | 16 px between the two lines, 20 px under a line in brackets of a legend (section 11) |

After the second reading of the twenty pages (its findings by number):

| | Finding | What the build does now |
|---|---|---|
| 1 | "not found" where the article has the thing in a list or a table | a note is held against the whole article; "Not shown:" where the article has it (section 6) |
| 2 | Wikidata's "litter size" shown as a clutch, a mean among them | only a whole number is shown as a count; one with a fraction is refused (section 2) |
| 3 | Wikipedia's words as a figure, in quotation marks, unmarked | the line "Wikipedia's words." under such a figure (section 4) |
| 4 | a country's listing that the pattern let through | the pattern is wider; the rule for listings is in section 2 |
| 6 | the map's credit said "from the books' words" on every page | two forms (section 10) |
| 7 | titles and names in no file of the record | each has its row in `PAGE-TEXTS.tsv`, mark "name" (section 3) |
| 8 | two "i" of one running line, one under the other | each "not found" note on a line of its own, 20 px under it (section 6) |
| 9 | larger text on a narrow phone | the ruler and the large figures go by their own width (section 8) |
| 11 | a block that was a whole sentence | a block is a part of a sentence (section 4) |

## 14. What changed before the batches (6 Dec 2026)

The generator was opened once more before it is frozen for the batches. What changed on the twenty pages is
listed in the report of that work, file by file and line by line; the rules it changed:

| | Ruling or note | What the build does now |
|---|---|---|
| B1 | a bird without a book | a page from Wikipedia, Wikidata and the card; a map from sentences alone, or Range without a map; since 9 Dec 2026 shown also when it is thin (sections 1, 10) |
| B5 | no status with a reference on Wikidata | a note in the status's place (section 2) |
| N14 | the sheet for translation held a label its page does not show | the sheet is made from what the page shows; a test holds every row against its page |
| N15 | "in the same sentence" (Lewin's Honeyeater) | "which stands beside it"; and "about half the bird's length" for "smaller than half", which the figures do not carry |
| N16 | the kind of a "not found" note was a free word | one of a list (section 6) |
| N17 | "…" after a block where only the full stop follows | dots only where words of the sentence follow |
| N18 | "In 1978 Canada counted the bird as endangered." | "It was named endangered in Canada in 1978. In December 2017 … declared it no longer at risk." |
| N19 | the licence line named three places of Wikipedia's quoted words | four: "or as a figure" (section 4) |
| N20 | a planted fault with a wrong name | named for what it does; the reader's plant added |
| D3 | which lands a sentence fills | one rule, the owner's since 6 Dec 2026, and the clause in the spec (section 10); the one fill it asked for on the twenty, Brazil for Swainson's Hawk, is made |
| D5 | stand-in pictures under four food words | the pictures in hand were tried by a reader who saw them first; what changed is in the report |
| D7 | "interior North America" filled the continent | a word filled by a ruling (section 10) |

## 15. What the first three birds after the twenty added (6 Dec 2026)

Three birds were made with the batch's tools before the build was frozen: one with a heading in a known book
(European Robin), one whose account was found by reading (Wedge-Tailed Eagle), one without a book (Pacific
Sea-Eagle). What they showed that no rule held yet, and what holds it now:

| What was met | What the build does now |
|---|---|
| The map of a bird after the twenty is filled from its book by its writer; for the twenty the first layout's reader had read each fill, for a new bird nobody had | every fill from a book is an item of the second reading: the area, what it holds, the book's words and the rule of names (section 10); the checker is red while one lacks its "true" |
| The lines about a figure (its description, its credit, a note) of a new bird were read by no one who saw the figure | a reader of pictures in a fresh context holds each line against the cut, its page and its four quarters (`workshop/picture.py hand`, `merge`); the generator refuses a page whose lines were not agreed to as they stand, and a test holds it (section 9) |
| A passage of a book could stand on a page without its second reading against the page's picture: the data file said "not read a second time" and nothing refused it | the generator refuses the statement; a test holds every row of the record that rests on a book, and behind it the list of the answers (`tools/in/second-reading/`), part by part, for the words as they are today |
| An item's statement whose only reference is "imported from Wikimedia project" or a "Wikimedia import URL" | no source of its own (section 2): the value is not shown, and a status so referenced counts as "none with a reference" |
| A statement whose value is a file (a range map, an image, a sound) | never shown: the file is someone else's, and nothing is read from a map of someone else's (section 10) |
| The look in the held books found the bird's own heading, and under it a catalogue's entry: older names, plumage, measures, one line of where it is found | no account (section 1): the bird is written without a book, and its data file says which leaves were read and what stands there. A heading set as a numbered line ("3. Haliaetus pelagicus.") is now found by the look |
| A page with fewer statements than 26 | until 9 Dec 2026 not built. Now built and shown; a page with less than the least a page must have (section 1) is not built, and `tools/batch_aside.py` lists the bird and moves its spec out of the build |
| A page that has landed must stay the bytes that landed while batches are added | `tools/batch_landed.py`: one list of hashes a half; the checker holds every landed page against it, and a half proves its own pages (`tools/batch_prove.sh`) |
| "Two or three clutches" could not stand as a figure | the unit `clutches` |
| A figure "per bird" whose sentence says "eagles", not "birds" | the unit `birds` is found in the sentence also as the plural of the last word of the bird's own name (`sections.unit_words`) |
| A bird without a book could be given a picture, or a figure from another bird's account | the generator refuses a `hero` on a page that rests on no book, and a figure that does not stand on a leaf of the bird's own passages (B4) |
| A statement of a bird without a book that names a passage of a book | refused in plain words (it ended in a traceback) |
| The reader of the note "Looked for, and not found: a land that the map can fill" was not given the map's set, and the generator's search by the set's exact names misses another spelling ("Hokkaidō"), another name ("Quebec"), a name over two areas ("Korea") and a land's adjective ("Russian rivers") | the reader is given the names of the set's 742 areas with the note, and its instruction says what counts (`workshop/reader-system.txt`); on the planted page the reader doubted the note until those names too were struck from the planted article |
| The readers of the two status sentences on a page without a status had no instruction | `workshop/reader-system.txt` says what such an item asks |
| A page without a map made the measure of the maps inside the pages fail, and the checker counted a map among the Range's tiles that was not there | `tools/test_page_maps.py` leaves such a page out and names it (a page that lost the map its list asks for is still red); the checker counts the note that stands in the map's place |
| The note under the food pictures says "not yet read" until the pictures are read, and changes when they are | one more round of second readings after `workshop/icons.py merge` (the checker is red until then) |
| Brazil on the Swainson's Hawk's map (section 10) | filled on the owner's answer of 6 Dec 2026; the list of the twenty's hashes was written again with the Hawk's page and map list |
| A note of "not found" written without one of its keys (`kind` where `what` belongs) ended in a traceback | refused in the generator's own sentence, which names the key and the kinds; the planted faults now count a traceback as no refusal (found by a second reading) |
| A book that sets an account's name over its later pages ("TREE-PIPIT." over the page after "THE TREE-PIPIT."): the chooser took that line for the next heading and cut the account after its first page | the chooser goes on under such a line and writes into each passage below it what the line is (`heading_note`), which the proof asks for (found by a second reading) |
| The tool that takes a writer's two lines under the map into one (`workshop/integrate.py`) took the second it found, whatever map the page draws, and had no test | it takes the line for the map as the page draws it and refuses what it cannot decide; tested, with planted faults (found by a second reading) |

What no code holds of these (to section 12): whether a band of a book's page is a figure of this bird and what
lettering stands on the cut (the builder's eye; the reader of pictures comes after); which passages of an account
are kept, and whose description a passage is (the builder's reading on the page's picture; the proof and the
second reading hold the words, not the choice); whether what stands under a heading is an account or a
catalogue's entry (the builder reads the leaves and says what stands there).
