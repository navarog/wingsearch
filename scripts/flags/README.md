# scripts/flags/ — flag pictures, and where each is from

`src/assets/icons/i18n/` holds a flag for a language: two files a code, `<code>.webp` and
`<code>.jpg`. This folder holds the record of the flags that came in with their source, and the
script that keeps the record and makes the pictures.

| | |
|---|---|
| `flags.json` | the record: one entry a flag, and under `before` the codes of the flag files that were in the folder before there was a record |
| `flags.mjs` | holds the record to the files (`--check`), to the fetched pages and files (`--check <folder>`), and makes the pictures (`make <folder>`). Node and nothing else, but for `make` and for making the pictures again, which start ImageMagick. It asks no server for anything |

**A build ships the flag of every language of the site's list, and no other.** The language
picker draws `assets/icons/i18n/<code>.webp` for every language of `i18n/languages.json`, and
every visitor's service worker fetches those files by itself. A flag that is here before its
language is in the list is copied by no build: `angular.json` leaves its files out of both of
its copies of `src/assets`, by a line of its own in each (`"icons/i18n/<code>.*"`). `test/languages.test.mjs` holds both
sides: it fails on a build that would copy the flag of a language that is not in the list, and,
once the language is in the list, until the flag's two lines are out of `angular.json`. No build
copies a `.jpg`.

## The flags that have an entry

| code | the flag of | the file's page on Wikimedia Commons | its licence boxes are named | picture |
|---|---|---|---|---|
| `bg` | Bulgaria | [File:Flag of Bulgaria.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Bulgaria.svg) | Public domain | 133 × 80 |
| `cs` | Czech Republic | [File:Flag of the Czech Republic.svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_Czech_Republic.svg) | Public domain | 120 × 80 |
| `el` | Greece | [File:Flag of Greece.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Greece.svg) | Public domain | 120 × 80 |
| `et` | Estonia | [File:Flag of Estonia.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Estonia.svg) | Public domain | 126 × 80 |
| `fi` | Finland | [File:Flag of Finland.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Finland.svg) | Public domain | 131 × 80 |
| `hu` | Hungary | [File:Flag of Hungary.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Hungary.svg) | Public domain | 160 × 80 |
| `id` | Indonesia | [File:Flag of Indonesia.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Indonesia.svg) | Public domain | 120 × 80 |
| `it` | Italy | [File:Flag of Italy.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Italy.svg) | Public domain | 120 × 80 |
| `ko` | South Korea | [File:Flag of South Korea.svg](https://commons.wikimedia.org/wiki/File:Flag_of_South_Korea.svg) | Public domain | 120 × 80 |
| `lv` | Latvia | [File:Flag of Latvia.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Latvia.svg) | Public domain | 160 × 80 |
| `nb` | Norway | [File:Flag of Norway.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Norway.svg) | Public domain | 110 × 80 |
| `pt-BR` | Brazil | [File:Flag of Brazil.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Brazil.svg) | Public domain | 114 × 80 |
| `pt-PT` | Portugal | [File:Flag of Portugal.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Portugal.svg) | Public domain, PDM | 120 × 80 |
| `ro` | Romania | [File:Flag of Romania.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Romania.svg) | Public domain | 120 × 80 |
| `sr` | Serbia | [File:Flag of Serbia.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Serbia.svg) | Public domain | 120 × 80 |
| `sv` | Sweden | [File:Flag of Sweden.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Sweden.svg) | Public domain | 128 × 80 |
| `zh-Hans` | People's Republic of China | [File:Flag of the People's Republic of China.svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_People's_Republic_of_China.svg) | Public domain, PD-PRC-exempt | 120 × 80 |
| `zh-Hant` | Republic of China | [File:Flag of the Republic of China.svg](https://commons.wikimedia.org/wiki/File:Flag_of_the_Republic_of_China.svg) | Public domain, PD-ROC-exempt, PD-PRC-exempt | 120 × 80 |
| `th` | Thailand | [File:Flag of Thailand.svg](https://commons.wikimedia.org/wiki/File:Flag_of_Thailand.svg) | Public domain | 120 × 80 |
| `hi` | India | [File:Flag of India.svg](https://commons.wikimedia.org/wiki/File:Flag_of_India.svg) | Public domain | 120 × 80 |

`test/flags.test.mjs` holds this table to the record.

A flag stands for a country and a language is not one, so which flag a language gets is a
choice: here it is the flag of the country the language is named after, and for the two kinds of
Portuguese the flag of Brazil and the flag of Portugal. The `pt` file from before the record shows
Portugal's flag as well. Korean is named after Korea, which is two states today; its flag here is
South Korea's. Chinese is written in two forms and is named after no one state: Chinese in
simplified characters has the flag of the People's Republic of China, whose usage its texts
follow, and Chinese in traditional characters the flag of the Republic of China (Taiwan), whose
usage its texts follow.

## The twelve from before

`da de en es fr ja lt nl pl pt tr uk` were in the folder before the record. No file of the
repository says where they are from, so the record lists their codes under `before` and says
nothing else of them. They are 80 or 81 px high. The script's check leaves them alone, and fails
on a flag file whose code is neither there nor an entry.

**That list never grows.** `test/flags.test.mjs` names the twelve codes and holds each of the
twenty-four files to being the file it was, by its SHA-256. So a flag cannot come in by a word
under `before`, and no other picture can come in under one of these codes: a flag that comes in,
or a new picture of one of the twelve, comes in with an entry that says where it is from.

## Where a flag is from, and on what ground

Each flag is the file "Flag of <country>" of Wikimedia Commons, in the form it was uploaded in,
which for all of these is an SVG. The file's page was fetched and read first, then the file, each
once, by its own address.

**A flag comes in only where its page states that the file is in the public domain, or under
CC0.** That is held in two ways:

- `rights.named` is what the page's licence boxes are called in the field they carry for programs
  (`licensetpl_short`). Every box has to be one of `Public domain`, `PDM` (Creative Commons' Public
  Domain Mark) or `CC0`, or one of the two boxes of the next point. A page with a box of any
  other name is out, also where it has a public-domain box beside it.
- **Two boxes more count, by their names and by nothing wider: `PD-PRC-exempt` and
  `PD-ROC-exempt`.** Each quotes an article of a copyright law, of the People's Republic of China
  or of the Republic of China, by which that law does not apply to such a work, and closes with a
  sentence of its own: "This work is from any of the items above and is in the public domain in
  mainland China and possibly other jurisdictions.", and "This work is from any of the items
  above and is in the public domain in Taiwan administered by the Republic of China and possibly
  other jurisdictions." Such a box states public domain in its own words, as the boxes of three
  pages of the record do that say a law exempts a flag; what differs is its name for programs.
  It counts where three things hold, and the script holds each: the longer name the box carries
  for programs (`licensetpl_long`) begins with "Public domain"; `rights.states` quotes the
  sentence the box closes with, and that sentence has the words "public domain"; and every other
  box of the page is `Public domain`, `PDM`, `CC0` or the other of the two. The entry says the
  longer name and the closing sentence under `rights.exempt`, by the box's name, and the check
  holds both to the fetched page: the name letter for letter, the sentence as the paragraph the
  box closes with. It is no pattern: a box of a third name, one that begins as these two do
  among them, keeps the file out, and `test/flags.test.mjs` names the entries that have such a
  box, so that the next one is looked at.
- `rights.states` quotes the page's own words, word for word, and some of them have to say
  "public domain" or "CC0".

A page that states another licence, or nothing that can be read, gets no entry. No licence box
of the twenty pages names a licence, and each page states public domain in its own words.

### What a page's structured data says

Below its description a file page has a part headed "Structured data": statements about the
file in the form Wikidata uses, which volunteers and programs fill in apart from the page's own
text. Two of its lines are about rights, "copyright status" and "copyright license".
`rights.structured` quotes the values of both, in the page's order, with an empty list where the
page has no such line, and `--check <folder>` holds them to the page.

- Twelve pages say "public domain" under "copyright status" and have no line "copyright license":
  `el fi hu id it nb pt-BR pt-PT ro sv zh-Hans th`.
- Estonia's, South Korea's and India's page and the page of the Republic of China's flag have neither line.
- Bulgaria's, the Czech and Latvia's page say "copyrighted, dedicated to the public domain by
  copyright holder" and "released into the public domain by the copyright holder". That is
  another ground than their licence boxes give, which say that the flag cannot be copyrighted or
  that a law exempts it. Bulgaria's page also says "public domain" there.
- **Serbia's page says two things under "copyright status": "copyrighted, dedicated to the public
  domain by copyright holder" and "copyrighted".** Its licence box says that the file is in the
  public domain by Serbia's law, and its "copyright license" line says "released into the public
  domain by the copyright holder". So the page states public domain three ways and "copyrighted"
  once, and nothing on it says which of the two values counts.

A value there that says neither public domain nor CC0 does not keep a flag out by itself, and is
never passed in silence: `--check` says it at every run, and `test/flags.test.mjs` names `sr` as
the one entry with such a value, so that a second fails there until it was looked at. Whether a
flag stays with such a line on its page is for the site's owner to say.

That part of a page can be plainly wrong. On the day it was fetched, Latvia's page listed there,
among what its file depicts, a flag that is not Latvia's, and named another country as the one
the file is a symbol of. The file is Latvia's flag.

## How to read an entry

```json
{
  "code": "it",
  "country": "Italy",
  "page": { "title": "File:Flag of Italy.svg", "address": "https://commons.wikimedia.org/wiki/…", "fetched": "…Z", "bytes": 0, "sha256": "…" },
  "rights": { "named": ["Public domain"], "states": ["…"], "also": ["…"], "structured": { "copyright status": ["public domain"], "copyright license": [] } },
  "file": { "address": "https://upload.wikimedia.org/wikipedia/commons/…", "fetched": "…Z", "bytes": 0, "sha256": "…", "width": 1500, "height": 1000 },
  "pictures": { "width": 120, "height": 80, "webp": { "bytes": 0, "sha256": "…" }, "jpg": { "bytes": 0, "sha256": "…" } }
}
```

- `page` is the file's page as it was fetched: its title, its address, the time of the request
  (UTC), and the size and SHA-256 of what came.
- `rights.states` is what the page states about the file's rights. Each string is a run of the
  page's words as they stand there. Where a box reprints a law at length, the entry quotes the
  box's first words, the item of the law that names flags or state symbols, and the box's
  conclusion, each as a string of its own.
- `rights.also` is what the page says beside that statement, word for word: notices about laws
  other than copyright. Nineteen of the twenty pages carry the box "This image shows a flag, a
  coat of arms, a seal or some other official insignia. The use of such symbols is restricted in
  many countries. These restrictions are independent of the copyright status." The Czech and the
  Estonian page say that "in some instances the use" of the file "might be regulated by other
  laws", the Czech page and the page of the People's Republic of China's flag have a second box
  about symbols that some nations prohibit by law, and
  some pages have a note of their own (Hungary's on the law about the use of flags, Sweden's on
  the law about the flag in a trademark). None of them is a condition of a licence, so none keeps
  a flag out; they are on record so that whoever shows a flag has read them. `--check <folder>`
  fails on a box that a page sets as a notice and of which the entry quotes nothing. Six pages
  set a tip on how to show the flag with a border in a box of the same kind; that is no notice,
  and no entry quotes it.
- `rights.structured` is the two lines about rights of the page's structured data (above).
- `file` is the file itself: its address, which the page names as its original file, the time of
  the request, its size and SHA-256, and the width and height the file says it has.
- `pictures` is what was made of it: the size, and each of the two files by its size in bytes and
  its SHA-256.

A person writes the code, the country, the two addresses, the page's title and the page's words.
`make` writes everything that is measured, and never a word of a page.

Some statements are about one country's law ("in the public domain in Brazil", "in Finland",
"in Indonesia", "in the Republic of Korea (South Korea)", "in mainland China", "in Taiwan administered by the Republic of China") and the record quotes them as they stand. Latvia's box quotes the law's list of
works that are not protected and has the words "Public domain" only as its name. The page of
Portugal's flag is headed "The factual accuracy of this file is disputed", which is about how the
flag is drawn and not about its rights; the record does not quote it.

## The pictures

- 80 px high, and as wide as the file's own proportions make that, to the nearest pixel.
- The whole flag and nothing else: no border, no rounded corner, no shadow, nothing drawn on it.
- `<code>.webp` is lossless: it is the scaled picture pixel for pixel. The twelve from before are
  lossy WebP. For a flag of a few flat colours the lossless file is also the smaller one (Norway's
  is 88 bytes, and was 832 as a lossy file of quality 95), so the kind was not matched.
- `<code>.jpg` is quality 95 with no chroma subsampling. Nothing of the site reads it: the
  picker draws the `.webp`, and no build copies a `.jpg`. It is here because the flags from
  before stand in both forms.

**ImageMagick makes them, and no model draws or changes a pixel.** `convert` draws the SVG with
librsvg at the smallest whole multiple of the file's own size that is at least 1,280 px high, on
white, and averages that down to 80 px high (`-scale`: each pixel is the plain average of the
drawn pixels it covers, which leaves no halo at an edge). The record's `tool` names the versions
that made the files: ImageMagick 6.9.13-60 with librsvg 2.59.2, libwebp 1.2.4 and
libjpeg-turbo 2.1.4.

Before a file is drawn the script reads it for anything that could run or reach another file
while it is drawn (a script, a handler, a picture, a foreign object, an entity, an import, a link
or a style's address that leaves the file) and stops at one. It also stops at a file that does
not cover its whole ground, whose picture would show the white it is drawn on.

## Commands

```bash
node scripts/flags/flags.mjs --check            # the record against the files of the repository
node scripts/flags/flags.mjs --check <folder>   # and against the fetched pages and files
node scripts/flags/flags.mjs make <folder>      # make the pictures, fill in what is measured
```

`--check` needs Node and nothing else, and `npm run test:data` runs it (`test/flags.test.mjs`,
which also plants faults in copies and fails on one that is not found): every entry has both its
files, each the size its entry gives and the file its entry pins, and no flag file is in the folder
without an entry.

The fetched pages and files are not in the repository. `<folder>` is wherever they are kept:

```
<folder>/pages/<name>.html    the file's page, <name> as in its address without ".svg"
<folder>/files/<name>.svg     the file
<folder>/requests.tsv         one line a request, after a line of headings: time_utc, address, status, bytes
```

`--check <folder>` knows a fetched file by its SHA-256, looks every quoted word up on its page,
reads the names of the page's licence boxes, its notices and the two lines of its structured
data, and makes every picture again and compares the bytes. A page that has structured data
which the script's reader cannot read is named, and is not taken for a page without the two
lines. It makes them again only where the
machine's ImageMagick and its three libraries are the versions the record names; with others it
says so and compares no picture. Where the record itself is not in order it names what is wrong
there and leaves the fetched files alone, and a folder that is not there is named too.
`FLAGS_FETCHED=<folder> npm run test:data` runs it in the last two tests of
`test/flags.test.mjs`, which are skipped without the variable: one for the pages and the files,
and one for the pictures, which is also skipped, with the two versions in its reason, on a
machine whose ImageMagick is not the record's.

The pictures are drawn in a scratch folder that the script makes among the temporary files and
takes away again, whatever stops it. ImageMagick leaves a link there for every SVG it reads,
which is why it is handed that folder as its own; the test of the pictures looks at what a run
leaves among the temporary files, which is nothing.

## Adding a flag

1. Fetch the file's page on Wikimedia Commons and read what it states about the file's rights,
   down to the end of its part "Structured data". If every licence box is public domain or CC0,
   or one of the two boxes that count by name with what such a box has to say (above),
   write an entry: the code, the country, the page's title and address, `rights` in the page's
   words, and the address of the original file as the page names it. A page whose structured
   data says something else than public domain is a question for the site's owner first.
2. Fetch that file. Put the page, the file and a line for each request into a folder as above.
3. `node scripts/flags/flags.mjs make <folder>`, which stops at a quoted word that is not on the
   page, at a licence box of another name, at a notice of which nothing is quoted and at a line
   of the structured data that is not the entry's.
4. Add a line to `CAME_IN` in `test/flags.test.mjs`: the code, the country and the mark of what
   was read on the page, which the failing test prints. Add a row to the table above. An entry
   whose page has one of the two boxes that count by name gets its line in `WITH_AN_EXEMPT_BOX`
   there as well, with the names of those boxes as the page gives them.
5. Where the flag's language is not in `i18n/languages.json` yet, add the line
   `"icons/i18n/<code>.*"` to the `ignore` list of each of the two copies of `src/assets` in
   `angular.json`, so that no build ships the flag; `test/languages.test.mjs` fails until both
   are there. (The line names no kind of picture: `test/bird-art.test.mjs` holds those lists to
   leaving out no `.webp` by name, for the pictures players send.) Whoever adds the language to
   the list takes the two lines out again, and the same test fails until they have.

Nothing here makes a request: fetch one address at a time, and the page before its file.

## What nothing here checks

- That a statement on a page of Wikimedia Commons is right. Volunteers write those pages; the
  record says what the page stated on the day it was fetched.
- Without the fetched pages, that an entry's words are its page's. No check can tell them from
  other words then: an entry that quoted "This file is not in the public domain." would pass
  `--check`, which looks for the two words. So `test/flags.test.mjs` holds a mark of each
  entry's words as they were when they were held to the pages, and a word that is changed,
  added or taken out fails there until `--check <folder>` was run and the mark put right.
- That an entry quotes everything its page says about rights and use. `--check <folder>` holds
  the licence boxes, the boxes a page sets as notices and the two lines of the structured data.
  A note in a page's running text (Estonia's, Hungary's, Sweden's and Serbia's page have one) is
  in the record because someone read the page.
- The two programs by a linter: `npm run lint` reads `src/` and no `.mjs` file.
- That a flag is drawn as its country's law draws it. The pictures are what the fetched files
  draw.
- How a flag reads at the size something will show it in. At about 24 px wide Serbia's arms are a
  blot, Bulgaria's and Hungary's stripes are close in colour and differ in their order, and a
  flag with a white edge (Bulgaria, the Czech Republic, Estonia, Finland, Indonesia) has no edge
  on a white ground.
