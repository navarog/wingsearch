# Recorded sightings: what a map rests on, and what it may say

The part "The bird" of a bird's page rests on four kinds of source: old books, Wikipedia, Wikidata and the
game card (`scripts/bird-side/RULES-SECTIONS.md`, section 2). The map of recorded sightings rests on a
**fifth: counts of records that GBIF gives out as a download.** These are its rules. Where a rule is held
by code the line says by which: **I** the way in refuses the run (`sightings_take_in.py`), **C** the check
is red (`sightings_check.py`, which `npm run test:data` runs), **T** a test of the tool or of the site.

## 1. The source

- **One download.** The site's owner asks GBIF for the counts and downloads the answer: a file of counts
  (how many records of a species each half-degree square holds, in how many different years) and GBIF's own
  record of the download. Every map of the site is drawn from that one file. (I, C: all records name one
  file of counts, one DOI, one licence)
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
| the bird's key | the key or keys under which GBIF counts the species, from `keys.tsv` |

and of the map: the frame, every drawn hexagon with its count, what was left out and what lies beyond the
picture, and every sentence under the map. A record without the SHA-256, the DOI, the date or the licence
is not taken in. (I, C)

The file of counts and GBIF's record of the download are **not** in the repository.

## 3. The licence, and that this site is non-commercial

- GBIF states one licence for a download: the strictest among the datasets whose records it counts. With
  records under CC BY-NC 4.0 in the request, that is the licence to expect.
- **The credit under every map names the download as GBIF asks** ("GBIF.org (date) GBIF Occurrence
  Download https://doi.org/…"), **names the licence as the download states it**, with its address, and says
  "This site uses the counts for no commercial purpose." (T; C: the credit is the record's own)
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
