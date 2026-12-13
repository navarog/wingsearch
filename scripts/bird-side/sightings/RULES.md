# Recorded sightings: what a map rests on, and what it may say

The part "The bird" of a bird's page rests on five kinds of source: old books, Wikipedia, Wikidata, the
game card and a row of an open data set (`scripts/bird-side/RULES-SECTIONS.md`, section 2). The map of
recorded sightings rests on a **sixth: counts of records that GBIF gives out as a download.** These are its rules. Where a rule is held
by code the line says by which: **I** the way in refuses the run (`sightings_take_in.py`), **C** the check
is red (`sightings_check.py`, which `npm run test:data` runs), **T** a test of the tool or of the site.

## 1. The source

- **One request's downloads.** The site's owner asks GBIF for the counts and downloads the answer: a file
  of counts (how many records of a species each half-degree square holds, in how many different years) and
  GBIF's own record of the download. The tool writes the request (`sightings_request.py`) and a person
  sends it. A request that follows the full one asks further names of the same birds; its file is read with
  the full one's as one, and **a name's lines lie in one file**: the tool refuses two files that share a
  name, or a key whose lines carry no name, so that no record is counted twice. (T) Every map of the site is drawn from those files, and every
  record names each of them: by its SHA-256, its DOI, its date and its licence. (I, C: all records name
  the same file or files)
- **Nothing is asked of GBIF by a program of the repository**: not by the tool, not by a test, not by a
  check, and no check opens the DOI's address. (T: the tool's files make no request)
- **A count, never a record.** The file holds numbers by square. No observer, no date of a sighting, no
  place finer than the square, and no picture comes with it, and none is shown.
- **Whose records count** is what the download's request says. eBird's records are counted. A download
  whose request left them out says so on every map, and the tool refuses a record of the download whose
  request and whose words do not agree, a record that does not hold its request, and a request that names
  eBird's dataset in a way it does not read as leaving it out. (T)

## 2. What the record keeps

Each bird that has a map has a record, `record/<bird>.json`, and the map is made from the record alone.
The record keeps, of the source:

| | |
|---|---|
| the DOI of the download | as GBIF's record of the download gives it |
| the date of the download | the day GBIF's record says the download was made |
| the licence | by its name and its address, as GBIF's record states it for the download |
| the SHA-256 of the file of counts | so that every map can be tied to the bytes it was drawn from |
| the keys and the names of the bird's lines | the keys the file of counts gave for the bird's lines, as text (a download's key is a code), and the names those lines came under |
| every further file | where the lines came from several files read as one: each further file with its SHA-256, DOI, date and licence, and which of the files gave this bird's lines |
| a name's region | where a name the lines came under is the bird's in one region alone: the name and the region |

and of the map: the frame, every drawn hexagon with its count, what was left out and what lies beyond the
picture, and every sentence under the map. A record without the SHA-256, the DOI, the date or the licence,
of its first file or of a further one, is not taken in, and neither is one that does not say which keys and
which names its lines came under, or that says another thing of a name's region than the table of names.
(I, C)

**A record names a download by its DOI and a file of counts by its SHA-256, and by nothing else.** The key
GBIF gives a download and the names of its two files are in the run's own report, which stays with whoever
made the run, and in no record, no served file and not in `taken-in.json`. (T) A record that has a field
beside the ones named here is not taken in. (I, C)

The numbers of `keys.tsv` are not in the record: they are Wikidata's statements, and a download's keys are
not those numbers.

The file of counts and GBIF's record of the download are **not** in the repository.

## 3. The licence, and that this site is non-commercial

- GBIF states one licence for a download: the strictest among the datasets whose records it counts. With
  records under CC BY-NC 4.0 in the request, that is the licence to expect.
- **The credit under every map names the download as GBIF asks** ("GBIF.org (date) GBIF Occurrence
  Download https://doi.org/…"), **names the licence as the download states it**, with its address, and says
  "This site uses the counts for no commercial purpose." Where the bird's lines came from two downloads,
  the credit has that sentence for each, with each download's own licence. (T; C: the credit is the
  record's own)
- **That sentence has to stay true.** Wingsearch is a fan site without advertising and without anything
  for sale. A change that makes the site commercial takes the maps of a download under a non-commercial
  licence off the site first (`sightings_take_in.py --none`).
- The tool has a name for three licences (CC0 1.0, CC BY 4.0, CC BY-NC 4.0) and stops at a download that
  states another. A fourth is added only once its text has been read for what it asks.

## 4. What a map says

- **It is not a range map, and says so**: "This map shows where the bird has been reported since 2000. It
  is not a range map: empty land can simply mean that nobody reported a sighting there." The range map,
  from books, is the other view of the same frame.
- **Every text under a map is a fixed word or a named text of the record.** The fixed words are the lines
  of `labels-approved.txt`; the named texts are what was left out, what lies beyond the picture, how wide a
  hexagon is, and the credit. Nothing else is said, and no sentence about a bird is written by hand. (I, C)
- **A map whose records are filed under a name that is the bird's in one region alone says so in its
  legend**: "records filed under T. guttata, Australia only", the name by its first letter and its second
  word, and the region's short word. The line is a fixed word of `labels-approved.txt`, and a piece carries
  it exactly when its record says the name and the region. (I, C)
- **A bird gets a map from eight drawn hexagons on** (and fifty records); a bird under that has none, and
  its page offers none. The numbers are in `sightings_rule.py`, each once. (I, T)
- **A map draws the coast and hexagons, and no border.** No line stands between two countries: no element
  of a map has a stroke but the coast's. (I, C, and `e2e/map-two-views.spec.ts` in a browser)
- **A piece is what its record makes, byte for byte**, with the repository's own map. (I, C)
- **The markup is what the site lets in for the part "The bird"**: the lists of `scripts/bird-side/check.py`
  as they are. No list is widened for a map of sightings. (I, C)

## 5. Made-up counts

The tool is tried on made-up counts. Every picture drawn from them says "Made-up counts, not data", and
their records say `made_up`. **A made-up map is never on the site**: the way in refuses such a record (I),
the check names a made-up piece planted in the data (C), and a build that holds one fails its tests (T).

## 6. How a line finds its bird

- **By its name.** A line of the file is joined to a card by the name it carries (`species`), through the
  table of names (`names.tsv`). A download's key is a code, and its form never stops the reading. Only a
  line whose name is no card's goes by its key, where the key is a number of the table of keys; the report
  says how many. (T)
- **A name belongs to exactly one card**, and every row of the table says where its name comes from: a file
  of this repository or a document that was read, with the statement. No name is written from memory. (T:
  a table that gives a name to two cards is refused, with both cards named)
- **A name that only GBIF's list of names, or only eBird's taxonomy, ties to a card is joined by a
  person's yes**, which is one changed cell of the table (`confirmed on` and the day). Until then its
  lines are counted apart under the card it is proposed for, and no map is drawn from them. (T)
- **So is a card's own name that the repository's review of the species says is another bird's today, or
  a part of the card's bird**, where GBIF's list holds another name of the split: the row quotes the
  review's words, and no square is drawn from the name's lines until a person has said yes, or until the
  name is settled by the card's printed name against the checklist (below). Such a card has a map only from
  another name of its bird that a person confirmed, and then from that name's lines alone. (T)
- **So is a name of an old book that Wikispecies alone ties to the card's bird.** Every name of an old
  book says where it is printed (the Internet Archive's item, the leaf and the words read there) and every
  step of its tie with its place; a source without the leaf and its words is refused. (T)
- **A card that prints a species as it was before a split has every species of that split as its bird.**
  Where such a name was settled by the card's printed name against the checklist, the lines under the
  card's own name are the card's: whole where they lie on the lands of the card's bird, and for one region
  alone where the name also holds squares elsewhere. The row keeps the review's words and says how the name
  was settled, and that a language model chose and no person held the choice. What GBIF files under another
  name of the split is the card's bird too, and is drawn only once a request has asked for that name. (T)
- **The lines of a whole species are not the lines of a card that is one race of it.** They are counted
  apart, and such a card has no map. (T)
- **A name can be the card's in one region alone.** The region is boxes in whole and half degrees, every
  edge with its reason (`sightings_region.py`); the tool's tests hold it to named places inside and outside
  and to the coast of the map base. A square of the name outside the region is counted apart and is never
  drawn or added to the card's numbers. An island so close to the coast that it lies in a square of the
  coast's own box is in; no edge lies on the border of a state, and nothing of a region is drawn. (T)
- **A card's own name can be such a name.** Its row then says why, in a second ground of its source: a
  card's own name is the card's bird everywhere unless something that was read says otherwise, and a table
  whose row names a region for a card's own name without that ground is refused. (T)
- **A card's own name under which a look at the maps found another card's bird is joined for the region of
  the card's own bird alone**, once the name itself is settled by the card's printed name against the
  checklist. The row says which look, whose bird the other is and how the name was settled, and that a
  language model chose and no person held the choice. The other card's map is drawn from the lines of its
  own name alone. (T)
- **A card's own name that holds two groups of the checklist, of which the card's bird is one, is joined
  for the lands of the card's group alone.** The row says which groups, by the checklist's code, category
  and names, why the card's bird is the one, and who chose. Over land the edge between the two lies in a gap
  of the name's own squares, and the edge's reason says how wide the gap is. (T)
- **No box of a region lies across the meridian of 180 degrees.** A region that reaches over it has a box
  on each side; a record at 180 degrees exactly is counted with the square that begins at 180 west. (T)
- **Inside a region every line of the name is drawn, whatever bird it was**, and outside it none is: a
  region parts two birds by where their records lie, and says nothing of a single record. (the guide, "What
  the rule does not stop")
- **What is counted apart is said**: the report names the card, the name, the lines and the records of
  every such group, and why. Nothing of a file is dropped unsaid.
