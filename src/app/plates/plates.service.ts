import { HttpClient } from '@angular/common/http'
import { Injectable, InjectionToken, inject } from '@angular/core'
import { Observable, of } from 'rxjs'
import { catchError, map, shareReplay } from 'rxjs/operators'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { phrase } from '../phrase'
import PlateFrames from '../page-plate/plate-frames.json'
import { PLATES } from '../store/asset-packs'

/**
 * Why a plate is in the public domain. `scripts/plates/import-plates.py` decides which applies.
 * `cc0` is another kind than the five before it: not the age of a plate, but its maker's own word
 * that they gave up their rights in the picture. `died-by-1955` rests on two years that were read:
 * everyone who painted or drew the plate died in 1955 or earlier, and the plate was published
 * before 1929; the credit prints both years. `made-by-1849` is for a drawing or a painting whose page
 * tells of no print and no publication of it: its page states the public domain and gives the year,
 * or the span of years, in which it was made, 1849 or earlier.
 */
export type PlateGround = 'artist' | 'before-1870' | 'us-before-1929' | 'old-publication' | 'printed-by-1849' | 'cc0' | 'died-by-1955'
  | 'made-by-1849'

/**
 * What the cutter left out of a plate for this site besides the paper around the picture.
 * `removed`: the bird stood in a painted scene, and the scene behind it is not shown. The import
 * gives it to the plates whose record says so, and to no other. It is another thing than `edited`,
 * which is what was done to a picture after it was cut.
 */
export type PlateScene = 'removed'

/**
 * A licence that asks for credit, where the page of a plate's scan, or of a person's own picture,
 * states one. The site owner allows Creative Commons Attribution, with or without ShareAlike, and
 * nothing with NC or ND; `scripts/plates/import-plates.py` holds the records to that.
 */
export interface PlateLicence {
  /** Its short name and its version: "CC BY" and "2.0" */
  name: string
  version: string
  /** The address of the licence's text */
  url: string
  /** Whom the licence asks to be named, as the page names them */
  author: string
  /** `picture` where the licence is of a person's own picture; a scan that a library or another holder offers otherwise */
  of?: 'picture'
  /** The title the page gives the picture, where it gives one */
  title?: string
  /** The copyright notice the page carries, as it is written there, where it carries one */
  notice?: string
  /**
   * For a ShareAlike licence: the licence under which this site offers its own picture, which is a
   * changed one (it was cut to the card). The import gives it by a rule: the newest version where
   * the text of the source's version allows a later one.
   */
  offered?: { name: string, version: string, url: string }
}

/**
 * A `which-figure` note in its form for a sheet that letters more than two names, or shows more
 * figures than it letters names (answered on 16 December 2026): one more form of that kind, so it
 * is a type of its own beside `PlateNote`, in whose list the kind stands once. A credit's notes
 * and the sentence of a note take either type.
 */
export type FigureByNames = { kind: 'which-figure', figure: string, by: 'names', birds: string, kinds: string }

/**
 * A note of a plate's credit, as the import writes it from the plate's record. `another-bird`: the
 * plate's own page says that it shows another bird than the card's, and `bird` is that bird in
 * the page's words. `scan-cuts-figure`: the scan ends before the bird does, and `part` is what
 * lies beyond its edge. `sex-from-plumage`: the plate shows the female alone, which was read from
 * her plumage because nothing says it. `maker-unsure`: the print's own line names its maker and
 * was not read for certain, so the credit names whom the page names, and `role` is what the page
 * says that one is. `year-not-known`: the year's place in the credit says it, and no sentence.
 * The four kinds that begin `name-tie` say how a name is tied where the plate letters another
 * name than the card's: `name` is the name the plate letters, and the kind says what ties it to
 * the card's bird: the list of names Wikispecies has for the bird (`name-tie-list`), the words of
 * the plate's own page (`name-tie-page`), a category of that page alone (`name-tie-category`),
 * or the plate's own book (`name-tie-book`). `name-tie-unlettered` is for a leaf of a book that
 * letters no name at all: `name` is then the name its own book gives the bird, which the list of
 * Wikispecies ties to the card's bird.
 * Three kinds came on 13 December 2026. `sex-not-told`: the sheet letters a male and a female, and
 * nothing that was read says which of the two the picture shows. `maker-line-unread`: the print
 * has a line where such a print names its maker, of which nothing could be read, so the credit
 * names whom the page names, and `role` is what the page says that one is; in the kind's second
 * form (answered on 14 December 2026) the line is the engraver's or the lithographer's, beside a
 * line that was read and names who drew the plate, and `craft` says whose it is. `name-tie-older`: the
 * print letters a name that is in no list that was read (the credit gives it as `printedName`);
 * the plate's own page gives it an older name, `older`, which Wikispecies lists for the card's
 * bird; and `another` is there where Wikispecies says that the older name was also used for
 * another bird.
 * Two kinds came on 14 December 2026, for who made the picture where the print says nothing.
 * `maker-not-lettered`: no signature and no line that names its maker was found on the picture, so
 * the credit names whom the page names; `role` is what the page says that one is, and it is left
 * out where the page names them without saying what they did. `picture-of-a-painting`: the file
 * is a picture of a painting, taken from a later publication that its page names as its source,
 * and the page names nobody who made that picture.
 * Two more of that day are for a year that is not shown to be the plate's own.
 * `year-of-the-work`: the date in the credit is that of the volume, of the edition or of the
 * whole work the plate is from, which `of` names, and the plate's own year was read nowhere;
 * `rests` is there where the plate's public-domain ground rests on that date, and `lettered`
 * where the plate letters a year of its own which two readings do not give alike: the sentence
 * then says that, in the place of "was not read".
 * `two-years-on-page`: the plate's page gives a second year, `other`, beside the one the credit
 * shows, and nothing that was read says which of the two is the plate's.
 * And two are for a name that one other page ties, where the plate's own page does not give this
 * card's scientific name. `name-tie-page-name`: the plate letters no name of a bird; its page
 * names the bird `name`, and `by` says what ties that name to this card's: Wikispecies, or
 * categories of Wikimedia Commons. `name-tie-other-file`: `name` is written by hand on the
 * print's mount, the page of another file of Wikimedia Commons sets it equal to this card's
 * scientific name, and the plate's own page gives the names in `gives`.
 * `maker-lettered-not-named`: the print letters, in `line`, somebody who had a hand in the plate
 * and whom the credit does not name, because no page that was read names that one; `did` is what
 * the line's word says that one did.
 * `race-not-told`: this card's bird is a race, the print letters the species alone, `name`, and
 * nothing that was read says which race the painted bird is; in the kind's second form (answered
 * on 14 December 2026) the print letters the species under an older name, `older`, which
 * Wikispecies lists for the species.
 * `name-tie-book-other-file` (answered on 14 December 2026) is for a leaf of a book: the print
 * letters `name`, which is no name of this card; its own book names the bird `book`; and the page
 * of one other file of Wikimedia Commons gives the book's name as an older name of the bird it
 * names by this card's scientific name. `older` is there where that page spells the book's name
 * with one letter more or less at its end, and is the page's spelling. In the kind's second form
 * the print letters no name of a bird, only its number: the note has `number`, the number in the
 * print's own words, and no `name`.
 * `name-tie-pieces` (answered on 14 December 2026) is for a file whose own page names no bird: the
 * title under the picture spells this card's scientific name, and two readings doubt some of its
 * letters. `pieces` are the pieces that both readings give letter for letter, in their order,
 * with ` … ` where a doubted letter stands, and `source` is what the page of one other file of
 * Wikimedia Commons, which gives the name in full, gives as its own source.
 * `maker-from-other-file` (answered on 14 December 2026) is for a file whose own page names no
 * artist and whose maker's line could not be read: the credit's artist and the year of that
 * artist's death are from the page of one other file of Wikimedia Commons, and `source` is what
 * that page gives as its own source.
 * `name-tie-book-list` (answered on 14 December 2026) is for a leaf of a book whose name is tied in
 * two steps: `name` is the name the plate letters, and `earlier` the earlier name that the plate's
 * own book gives the bird, which Wikispecies lists for the card's bird.
 * `maker-years-by-name` (answered on 14 December 2026) is for a print that letters its maker in a
 * short form, where the years in the credit are those of a person's page that lists that form as
 * another name: `name` is the lettered name and `did` what the line's word says that one did.
 * `drawer-not-lettered` (answered on 14 December 2026) is for a print that letters who put it on
 * stone or engraved it, and nobody as having drawn it: `did` is what the line's word says that
 * one did, and `coloured` is there where quoted words say that the print was coloured.
 * `name-tie-inferred` (answered on 14 December 2026) is for a file whose page ties the lettered
 * name, `name`, to the card's bird by a category and by structured data that says of itself that
 * it was inferred; `another` is another bird that the same data names under the lettered name.
 * `initials-not-read` (answered on 14 December 2026) is for a print that bears small initials which
 * two readings do not give alike: `where` says in plain words where on the print they stand, and
 * no letter of them is given.
 * `name-tie-other-file-category` (answered on 15 December 2026) is for a leaf of a book that letters
 * an English name, `name`, and no scientific name: one category of the page that Wikimedia Commons
 * has for a picture of the same leaf ties it to the card's bird, and nothing in print that was read.
 * `author-not-credited` (answered on 15 December 2026) is for a credit that names nobody: the
 * author field of the plate's own page names `author` and the page says that this one is
 * `called`, in the page's own words, and does not say what they did for this plate. `noLettering`
 * (answered on 17 December 2026) says that two readings of the scan found no lettering, so that
 * the sentence, in a second wording, has no word of a small line of the print.
 * `which-figure` (answered on 15 December 2026) is for a sheet that shows birds of more than one
 * kind: `figure` is the figure the picture shows, in the record's word (upper, lower, left or
 * right), and `by` what that rests on, the order of the print's two lines or the words of the
 * file's own page.
 * In its form for a sheet of more than two names or more figures than names (answered on 16
 * December 2026; `FigureByNames`, a type of its own) `by` is `names`, the order of the
 * names and of the figures, `figure` is the place of the figure as two readers give it ("middle
 * left"), and `birds` and `kinds` are how many birds the sheet shows and of how many kinds.
 * `maker-or-direction` (answered on 15 December 2026) is for a print that letters one maker,
 * `maker`, whom the credit names, where the plate's own book says that its stones were drawn
 * either by that maker or under that maker's direction; `assistant` is there where the book's
 * quoted words thank an assistant, whom no credit names.
 * A name that the plate's own book ties (`name-tie-book`) has `under` where that book does not
 * have the card's scientific name and its list of names gives the card's species word under
 * another genus and in another spelling (answered on 15 December 2026): the name as the text of
 * the book's scan has it.
 * A sheet of a male and a female (`sex-not-told`) has `by: 'book'` where the sheet letters neither
 * word and it is the plate's own book that says that the plate figures a male and a female
 * (answered on 15 December 2026).
 * `other-kind-left-out` (answered on 15 December 2026) is for a sheet that shows the card's bird
 * under one title, `title`, and a bird of another kind under a title of its own, `other`, where
 * the picture shows the bird of the first title alone.
 * A name that only a category of the file's page ties (`name-tie-category`) has `title` where the
 * plate letters a title beside that name that is spelled otherwise than the card's name
 * (answered on 15 December 2026): the title as the plate spells it.
 */
export type PlateNote =
  | { kind: 'another-bird', bird: string }
  | { kind: 'scan-cuts-figure', part: string }
  | { kind: 'sex-from-plumage' }
  | { kind: 'sex-not-told', by?: 'book' }
  | { kind: 'maker-unsure', role: string, fitsNone?: boolean }
  | { kind: 'maker-line-unread', role?: string, craft?: string }
  | { kind: 'year-not-known' }
  | { kind: 'name-tie-list', name: string, listed?: string }
  | { kind: 'name-tie-page', name: string }
  | { kind: 'name-tie-category', name: string, title?: string }
  | { kind: 'name-tie-book', name: string, under?: string, english?: string, index?: boolean }
  | { kind: 'name-tie-unlettered', name: string }
  | { kind: 'name-tie-older', older: string, another?: string }
  | { kind: 'maker-not-lettered', role?: string }
  | { kind: 'picture-of-a-painting' }
  | { kind: 'year-of-the-work', of: string, rests?: boolean, lettered?: boolean }
  | { kind: 'two-years-on-page', other: string }
  | { kind: 'name-tie-page-name', name: string, by: 'wikispecies' | 'categories' }
  | { kind: 'name-tie-other-file', name: string, gives: string[] }
  | { kind: 'maker-lettered-not-named', line: string, did: string }
  | { kind: 'race-not-told', name: string, older?: string, lettered?: string }
  | { kind: 'name-tie-book-other-file', book: string, older?: string } & ({ name: string } | { number: string })
  | { kind: 'age-from-plumage', age: 'young' }
  | { kind: 'name-word-unsure', word: string, which?: string }
  | { kind: 'name-tie-other-book', name: string, older: string }
  | { kind: 'name-tie-pieces', pieces: string, source: string }
  | { kind: 'maker-from-other-file', source: string }
  | { kind: 'name-tie-book-list', name: string, earlier: string, listed?: string }
  | { kind: 'maker-years-by-name', name: string, did?: string, by?: string, called?: string }
  | { kind: 'drawer-not-lettered', did: string, coloured?: boolean }
  | { kind: 'name-tie-inferred', name: string, another?: string }
  | { kind: 'initials-not-read', where: string }
  | { kind: 'name-tie-other-file-category', name: string }
  | { kind: 'year-with-file-time' }
  | { kind: 'file-data-software', rows?: string, file?: string }
  | { kind: 'name-tie-catalogue', name: string, first: string, other: string }
  | { kind: 'year-in-a-span', from: string, to: string, who: string }
  | { kind: 'maker-by-signature', name: string }
  | { kind: 'dedication-beside-ground', holder: string }
  | { kind: 'licence-version-described', stated: string, described: string }
  | { kind: 'maker-lines-in-doubt', did: string }
  | { kind: 'maker-by-page-lines-unread', did: string }
  | { kind: 'year-plate-or-volume' }
  | { kind: 'one-figure-of-several', figure: string, figures: string, legend?: string }
  | { kind: 'author-not-credited', author: string, called: string, noLettering?: boolean }
  | { kind: 'which-figure', figure: string, by: 'order' | 'page' }
  | { kind: 'maker-or-direction', maker: string, assistant?: true }
  | { kind: 'other-kind-left-out', title: string, other: string }
  | { kind: 'part-of-work-not-named', rests?: boolean }
  | { kind: 'ages-not-told' }
  | { kind: 'volume-margins-cropped', says: string }
  | { kind: 'maker-not-a-person' }
  | { kind: 'date-of-the-album' }
  | { kind: 'name-tie-catalogue-plate', name: string, first?: string, card?: string, volume?: string, under?: string }
  | { kind: 'printed-name-cut-off', heading: string, says: string, plate: string }
  | { kind: 'maker-line-cut-off' }
  | { kind: 'stone-by-a-firm', firm: string }
  | { kind: 'name-tie-figure-number', page: string, number: string, race: string }
  | { kind: 'maker-by-title-words' }
  | { kind: 'year-by-the-works-category' }
  | { kind: 'file-data-terms-of-use', library: string, under: string }
  | { kind: 'maker-initial-unsure' }
  | { kind: 'no-known-restrictions' }
  | { kind: 'signature-in-doubt', where: string, as: string, pieces?: string, by?: string }
  | { kind: 'copyright-line-in-print' }
  | { kind: 'firm-lettered-alone', firm: string }
  | { kind: 'sex-by-book-entry', name: string }
  | { kind: 'record-rights-fields', date: string, region: string }
  | { kind: 'author-no-maker', years: string, after: string }
  | { kind: 'english-name-ties', name: string, latin: string }
  | { kind: 'colourist-not-told' }
  | { kind: 'name-tie-account', name: string }
  | { kind: 'source-scan-licence', licence: string, library: string }
  | { kind: 'second-line-not-read', line: string, where: string }
  | { kind: 'second-figure-not-named', where: string }
  | { kind: 'sex-sign-not-quoted', where: string }
  | { kind: 'file-put-back', versions: string }
  | { kind: 'lettering-not-quoted' }
  | { kind: 'figure-by-page-note', figure: string }
  | { kind: 'sex-and-age-not-said' }
  | { kind: 'name-tie-species-file', lettered: string, filed: string, says: string }
  | { kind: 'english-name-lettered', name: string, latin: string }
  | { kind: 'year-by-library-record', doubted: string }
  | { kind: 'name-then-wider', name: string, split: string, drawn?: string }
  | { kind: 'colourists-not-named', group: string }

/** One plate's entry in `assets/data/plates.json`, keyed there by card id. */
export interface PlateCredit {
  artist: string
  /** The book or series the plate comes from, where it is known */
  work?: string
  /** A year, a span of years, or what is known instead: `c. 1800`, `before 1851`, `18th century` */
  year: string
  /** What the source is called: "Wikimedia Commons", "Internet Archive", or a library */
  source: string
  /** Who the scan comes from, where the scan's page names them: a library, a museum, or the citation one asks for */
  scan?: string
  /** The scan's own page at that source: a file page, or the leaf of a book */
  page: string
  /** Why the plate is in the public domain. A plate that rests on its licence alone has none. */
  ground?: PlateGround
  /** On the ground `made-by-1849`: which of the two the sheet is, as its page says it. The line about the ground says it. */
  made?: 'drawing' | 'painting'
  /**
   * For the `artist` ground and for `died-by-1955`: who died last of those who drew the plate, and
   * when, which the line about the ground names. Beside a ground that rests on a
   * year: the artist who is known to have died less than 100 years ago, which the credit then says.
   */
  last?: string
  died?: number
  /**
   * `none` where the source's record of the book says nothing about rights at all; `notice` where
   * all it says of rights is a copyright notice of long ago, of the year in `noticeYear`. The
   * credit says either.
   */
  rights?: 'none' | 'notice'
  noticeYear?: number
  /**
   * A name that the plate's book gives the bird and that was first given to another bird: the
   * credit says so, because a reader who looks the name up finds the other bird.
   */
  nameOfAnother?: string
  /**
   * The name the plate itself prints for its bird, where that is an older name or the name of a
   * race and not the card's: the credit says it.
   */
  printedName?: string
  /**
   * What the plate shows of its bird where that is not what the card brings to mind and the sheet
   * letters no word for it: the female alone. The credit says it in a sentence of its own.
   */
  shows?: 'female'
  /**
   * What is not known of the plate, or is so of it and has to be said: each note has its kind, and
   * the one thing of the record that its sentence gives. The credit says each in a sentence of its
   * own, after everything else. None for most plates.
   */
  notes?: (PlateNote | FigureByNames)[]
  /** The licence the scan's page states, beside the ground or in its place */
  licence?: PlateLicence
  /** Scientific names of other species drawn on the same plate */
  also?: string[]
  /** The plate's painted scene was left out when it was cut to the card. The credit says so. */
  scene?: PlateScene
  /**
   * What this site did to the picture after it was cut to the card, in the fixed words of the tool
   * that did it (`scripts/plates/style/plate_style.py`) and in its order. None for most plates.
   */
  edited?: string[]
  /**
   * Where the plate has a larger picture for a card's page: `scan` where it is cut from the scan
   * with more of the scan's pixels, `upscaled` where the scan had too few and an upscaler enlarged
   * the cut. The credit says the second.
   */
  large?: 'scan' | 'upscaled'
}

export type PlateCredits = Record<string, PlateCredit>

/** Where the plates are: which cards have one, each picture's address, and the file of credits. */
export interface PlatePack {
  /** The cards that have a plate, by id. In the bundle, so asking costs no request. */
  cards: Record<string, unknown>
  picture: (id: number) => string
  /**
   * The larger picture of a card's plate, for the card's page on a screen with more device pixels
   * than CSS pixels: the bird's box and nothing around it. Only a plate whose credit says it has
   * one (`large`) has one. Nothing but the page's plate asks for it.
   */
  larger?: (id: number) => string
  /** `{ plates: { "<id>": PlateCredit } }` */
  credits: string
  /**
   * How tall the frame of each card's plate is on the card's page (`page-plate/plate-frame.ts`):
   * one character for each card of `cards`, in the order of their ids. In the bundle, because the
   * page has to know it before any file is here. A pack without it shows each picture whole.
   */
  frames?: string
  /** `{ boxes: { "<id>": [left, top, width, height] } }`: where the bird is in each picture. Fetched with the credits. */
  boxes?: string
}

/**
 * The plates the site has. The index is the `plates` entry of `extra-assets.json`, the pictures are
 * `assets/cards/birds-plates/<id>.webp` and the credits `assets/data/plates.json`. The specs put a
 * stand-in pack of two plates in its place. The frames' heights and the file of boxes are written
 * by `scripts/plates/plate-boxes.mjs`.
 */
export const PLATE_PACK = new InjectionToken<PlatePack>('the plates the site has', {
  providedIn: 'root',
  factory: () => ({
    cards: (ExtraAssets as Record<string, Record<string, unknown>>)[PLATES] ?? {},
    picture: id => `assets/cards/birds-${PLATES}/${id}.webp`,
    larger: id => `assets/cards/birds-${PLATES}/large/${id}.webp`,
    credits: 'assets/data/plates.json',
    frames: PlateFrames.heights,
    boxes: 'assets/data/plate-boxes.json',
  }),
})

/**
 * The grounds in words. These are keys of the `Other` translation sheet. A ground says what is
 * true of the plate; where that was read is in the plate's record (`scripts/plates/records.json`),
 * and the credit names the source beside it.
 */
export const GROUND_TEXT: Record<PlateGround, string> = {
  artist: phrase('Public domain: the artist died more than 100 years ago'),
  'before-1870': phrase('Public domain: made before 1870, and the source states that its artist died more than 100 years ago'),
  'us-before-1929': phrase('Public domain: published in the United States before 1929'),
  // One string, as every text of the interface is: a text put together from pieces is not found by the test that reads them.
  // eslint-disable-next-line max-len
  'old-publication': phrase('Public domain: published more than 140 years ago, and the source states that its author died more than 70 years ago'),
  // The year of the artist's death was read nowhere, and the year of printing settles it: someone in
  // print by 1849 was 16 or older then, and nobody is known to have lived past 122 (1849 - 16 + 122).
  'printed-by-1849': phrase('Public domain: printed by 1849, so its artist cannot have died after 1955, which is more than 70 years ago'),
  // The maker's own word, in the text of CC0 1.0: they waive all their rights in the picture.
  cc0: phrase('Public domain: its maker waived all rights in it (CC0 1.0)'),
  // Two years that were read, and the line prints both: who died last of those who painted or drew
  // the plate, and when; and the year, or the span of years, in which the plate was published. One
  // string with its three places (`groundFill()`), which a translation puts where its grammar wants them.
  // eslint-disable-next-line max-len
  'died-by-1955': phrase('Public domain: {artist} died in {died}, more than 70 years ago, and the plate was published in {year}, before 1929'),
  // A drawing whose page tells of no print of it: the date in the credit is when it was made, as its page gives it, and
  // the arithmetic is that of a plate in print by 1849 (whoever made a sheet by 1849 was 16 or older then: 1849 - 16 + 122).
  // A sheet that is a painting has a line of its own, `GROUND_TEXT_PAINTING`.
  // eslint-disable-next-line max-len
  'made-by-1849': phrase('Public domain: a drawing, dated by when it was made, as its page gives it; made by 1849, so whoever made it cannot have died after 1955, which is more than 70 years ago'),
}

/** The line of the ground `made-by-1849` for a sheet that is a painting: a key of the `Other` translation sheet like the lines above. */
// eslint-disable-next-line max-len
export const GROUND_TEXT_PAINTING = phrase('Public domain: a painting, dated by when it was made, as its page gives it; made by 1849, so whoever made it cannot have died after 1955, which is more than 70 years ago')

/**
 * The words of a credit's ground, as a key of the translation sheet: the ground's line, and for a painting on
 * the ground `made-by-1849` the painting's; nothing for a plate that rests on its licence alone.
 */
export const groundKey = (credit: PlateCredit): string | undefined =>
  credit.ground === 'made-by-1849' && credit.made === 'painting' ? GROUND_TEXT_PAINTING : GROUND_TEXT[credit.ground]

/**
 * What the credit of a plate whose painted scene was left out says, under the artist's name and in
 * the list of all credits: keys of the `Other` translation sheet. Wingsearch is the site's name and
 * stays as it is. No other plate's credit has this line; a plate that was edited after the cut has
 * a line of its own (`EDITED_LINE`, below), after the line where its scan is from.
 */
export const SCENE_TEXT: Record<PlateScene, string> = {
  removed: 'Edited for Wingsearch: painted scene removed.',
}

/**
 * The same thing as the brackets of a licence's line say it, after "cut to the card": a key of the
 * `Other` translation sheet, and the words the import writes into the list of ShareAlike files.
 */
export const SCENE_CHANGED: Record<PlateScene, string> = {
  removed: phrase('painted scene removed'),
}

/**
 * That sentence in the reader's language, or nothing for a plate whose scene was not left out. And
 * nothing for a picture under a licence that asks for credit: what this site changed in such a
 * picture is said once, in the licence's own line (`changedWords()`).
 */
export const sceneWords = (credit: Pick<PlateCredit, 'scene' | 'licence'>, words: (text: string) => string): string =>
  credit.scene && !credit.licence && SCENE_TEXT[credit.scene] ? words(SCENE_TEXT[credit.scene]) : ''

/**
 * The facts a ground can have beside it, each a sentence of its own after the ground and a key of
 * the `Other` translation sheet. The first: the plate is from a book whose record at the source
 * says nothing about rights, so the plate stands on the years that were read and on nothing the
 * source says. The second is the same kind of record with one line about rights in it, a
 * copyright notice of long ago ("Copyright 1855 by John Cassin"): the credit does not call that
 * "no rights", it says what the record holds; the year goes where the braces are. The third: the
 * ground rests on a year of publication, and the artist is known to have died less than 100 years
 * ago; the name and the year go where the braces are.
 *
 * A fourth sentence stands in the same place and is about the bird's name, not about the ground:
 * the plate's book gives the bird a scientific name that was first given to another bird, so a
 * reader who looks that name up finds the other one. The name goes where the braces are, and it is
 * a scientific name, the same in every language.
 */
export const RIGHTS_NONE = phrase('The source states no rights in its record of the book.')
export const RIGHTS_NOTICE = phrase('The source notes a copyright of {year} in its record of the book and says nothing else about rights.')
export const ARTIST_DIED = phrase('{artist} died in {year}.')
export const NAME_OF_ANOTHER = 'The book names this bird {name}, a name that was first given to another bird.'
/**
 * A fifth sentence, in the same place: the plate itself prints another name under its bird than
 * the card has, an older name or the name of a race, and the credit says which, so that a reader
 * who sees that name on the plate knows that it was seen. The name goes where the braces are.
 */
export const PRINTED_NAME = 'The plate names this bird {name}.'
/**
 * A sixth sentence, in the same place: the plate shows the female alone, on a sheet that has no
 * other figure of the bird and letters no word for her. A sheet that letters the word has it in
 * the name the plate prints, and the fifth sentence says it.
 */
export const SHOWS_FEMALE = phrase('The plate shows the female.')
/**
 * The sentences of a credit's notes: what is not known of the plate, or is so of it and has to be
 * said. They stand last, in the order the record has its notes. One sentence a kind; where a
 * sentence has braces, the note gives what goes there: the other bird in the words of the plate's
 * page, the part of the bird that lies beyond the scan's edge, what the page says the named
 * person is, the name the plate letters, the older name the plate's page gives. The note that a
 * plate's year is not known has no sentence: the credit says "year not known" where the year stands.
 */
export const NOTE_ANOTHER_BIRD = phrase('The page of this plate says that it shows another bird than this card\'s: {bird}.')
export const NOTE_SCAN_CUTS_FIGURE = phrase('The scan ends before the bird does, and what is beyond its edge is not shown: {part}.')
export const NOTE_SEX_FROM_PLUMAGE =
  phrase('The plate shows the female alone, which was read from her plumage because neither the plate nor its page says so.')
export const NOTE_MAKER_UNSURE =
  phrase('The print names its maker in a line that could not be read for certain, so the credit names the {role} its page gives.')
/**
 * The second wording of that sentence (answered on 15 December 2026), with the same place: for a
 * line of which the letters both readings are sure of fit none of the names the credit gives.
 * The page's field names the people of the book and does not say who made this plate, and the
 * sentence says that what was read for certain of the print's line is none of their names. It
 * gives no letter of the line and names nobody as the maker.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_UNSURE_FITS_NONE = phrase('The print names its maker in a line that could not be read for certain, so the credit names the {role} its page gives; the letters that two readings of that line are both sure of fit none of the names in the credit.')
/**
 * Two more of what is not known (answered on 13 December 2026): the sheet letters a male and a
 * female and nothing says which the picture shows; and the print has lettering where such a print
 * names its maker, of which nothing at all could be read, where the sentence above is for a line
 * of which a piece was read.
 */
export const NOTE_SEX_NOT_TOLD =
  phrase('The sheet letters a male and a female, and nothing that was read says which of the two this picture shows.')
export const NOTE_MAKER_LINE_UNREAD =
  phrase('The print\'s small lettering where a print names its maker could not be read, so the credit names the {role} its page gives.')
/**
 * The second wording of that kind (answered on 14 December 2026), for a print whose line on who
 * drew it was read: the lettering that could not be read is a second line, where such a print
 * names who engraved it or put it on stone, and the word for that one goes where the braces are.
 * The credit names the one the print letters as having drawn the plate, and no page.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_LINE_UNREAD_BESIDE = phrase('Beside the line that names who drew it, the print has small lettering where such a print names its {craft}. The name in it could not be read for certain and is not given, so the credit names only the one who drew the plate.')
/**
 * How a name is tied, where the plate letters another name than the card's: the name the plate
 * letters goes where the braces are, and each sentence says what ties that name to the card's
 * bird and nothing more: a list of names that volunteers write, the words of the plate's own
 * page, a category of that page and nothing else, or the plate's own book. The last is for a
 * plate that letters no name: the name is the one its own book gives the bird.
 */
export const NOTE_NAME_TIE_LIST =
  phrase('The plate letters this bird {name}, a name that Wikispecies, which volunteers write, lists for this card\'s bird.')
export const NOTE_NAME_TIE_PAGE =
  phrase('The plate letters this bird {name}, and the page of this plate gives it this card\'s scientific name.')
export const NOTE_NAME_TIE_CATEGORY =
  phrase('The plate letters this bird {name}, and the page of this plate files it under this card\'s bird.')
export const NOTE_NAME_TIE_BOOK =
  phrase('The plate letters this bird {name}, and its own book also gives it this card\'s scientific name.')
export const NOTE_NAME_TIE_UNLETTERED =
  phrase('The plate bears no name. Its book names the bird {name}, which Wikispecies, written by volunteers, lists for this card\'s bird.')
/**
 * The second wording of a name that a list of names ties (answered on 13 December 2026): for a
 * list that spells the name with one letter more or less at its end than the plate letters it.
 * The lettered name goes where the first braces are and the list's spelling where the second
 * are, so that the credit says what the tie rests on letter for letter.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_LIST_SPELLED = phrase('The plate letters this bird {name}, and Wikispecies, which volunteers write, lists for this card\'s bird the name {listed}, which differs from the plate\'s by one letter at its end.')
/**
 * A name tied in two steps (answered on 13 December 2026): the print letters a name that is in no
 * list that was read, which the credit gives in the sentence of a printed name, and this sentence
 * says what the two pages say and no more: the plate's own page gives it an older name, which
 * goes where the first braces are, and Wikispecies lists that name for the card's bird. It does
 * not say that the print's own name was found in a list. The kind has its one sentence in a
 * second wording, for a note that names another bird: Wikispecies also says that the older name
 * was used for that bird, whose name goes where the second braces are.
 */
export const NOTE_NAME_TIE_OLDER =
  phrase('The page of this plate names it {older}, which Wikispecies, which volunteers write, lists for this card\'s bird.')
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_OLDER_ALSO = phrase('The page of this plate names it {older}, which Wikispecies, which volunteers write, lists for this card\'s bird and says was also used for another bird, {another}.')
/**
 * Who made the picture, where the print says nothing (answered on 14 December 2026). Two readings
 * found no signature and no line of a maker on the picture, so the credit names the one its page
 * names: with what the page says that one is, where it says so, and in a second wording where the
 * page names them and does not say what they did. And a picture of a painting that was taken from
 * a later publication: the page names that publication, and nobody who made the picture of the
 * painting.
 */
export const NOTE_MAKER_NOT_LETTERED =
  phrase('No signature and no maker\'s line was found on the picture, so the credit names the {role} its page gives.')
// eslint-disable-next-line max-len
export const NOTE_MAKER_NOT_LETTERED_UNSAID = phrase('No signature and no maker\'s line was found on the picture. The credit names the one its page names, and that page does not say who drew it.')
// eslint-disable-next-line max-len
export const NOTE_PICTURE_OF_A_PAINTING = phrase('The picture shows a painting and comes from a later publication, which its page names as its source; the page names nobody who made this picture of the painting.')
/**
 * A year that is not shown to be the plate's own (answered on 14 December 2026). The date in the
 * credit is that of the volume, of the edition or of the whole work the plate is from, as its page
 * gives it: the site puts in which of the three. A second wording is for a plate whose
 * public-domain ground rests on that date, and says so. A third wording is for a plate that
 * letters a year of its own which two readings do not give alike (answered on 14 December 2026):
 * it says so in the place of "was not read", and gives no figure of that year. And a page that
 * gives two years: the one the credit shows and another, which the site puts in.
 */
// eslint-disable-next-line max-len
export const NOTE_YEAR_OF_THE_WORK = phrase('The date in the credit is that of the {of} the plate is from, as its page gives it; when the plate itself was printed was not read.')
// eslint-disable-next-line max-len
export const NOTE_YEAR_OF_THE_WORK_GROUND = phrase('The date in the credit is that of the {of} the plate is from, as its page gives it, and the plate\'s public-domain ground rests on it; when the plate itself was printed was not read.')
// eslint-disable-next-line max-len
export const NOTE_YEAR_OF_THE_WORK_LETTERED = phrase('The date in the credit is that of the {of} the plate is from, as its page gives it; the plate letters a year of its own, which two readings do not give alike.')
// eslint-disable-next-line max-len
export const NOTE_TWO_YEARS_ON_PAGE = phrase('The page of this plate gives a second year, {other}, beside the one in the credit, and nothing that was read says which of the two is the plate\'s own.')
/**
 * A name that one other page ties (answered on 14 December 2026). The plate letters no name of a
 * bird, its page names the bird in other words than this card's scientific name, and one other
 * source gives both names for one bird: Wikispecies, or, in a second wording, categories of
 * Wikimedia Commons. And a print whose caption is no name of this card's bird: a name written by
 * hand on its mount is set equal to this card's scientific name by the page of another file, and
 * the plate's own page gives other names, which go where the second braces are. That sentence
 * does not say that the two files show one plate: no page says so.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_PAGE_NAME = phrase('The plate letters no name of a bird. Its page names the bird {name}, and Wikispecies, which volunteers write, gives that name and this card\'s scientific name for one species.')
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_PAGE_NAME_CATEGORIES = phrase('The plate letters no name of a bird. Its page names the bird {name}, and only categories of Wikimedia Commons, which volunteers keep, tie that name to this card\'s scientific name.')
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_OTHER_FILE = phrase('The print\'s caption is no name of this card\'s bird. A name written by hand on its mount, {name}, is set equal to this card\'s scientific name by the page of another file of Wikimedia Commons; the page of this plate gives other names: {names}.')
/**
 * A maker whom the print letters and the credit does not name (answered on 14 December 2026). The
 * print's line goes where the first braces are, as it was read, and what its word says that one
 * did where the second are. The credit names the one the plate's page gives.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_LETTERED_NOT_NAMED = phrase('The print letters "{line}" for its {did}. No page that was read names that one, and the credit names the one the page of this plate gives.')
/**
 * The card of a race with a plate of its species (answered on 13 December 2026). What is known:
 * the print letters the species alone, whose name goes where the braces are, and shows it. What
 * is not: which race the painted bird is.
 */
// eslint-disable-next-line max-len
export const NOTE_RACE_NOT_TOLD = phrase('The print letters the species alone, {name}, and shows that species. This card is one race of it, and nothing that was read says which race the painted bird is.')
/**
 * The second wording of that kind (answered on 14 December 2026), for a print that letters the
 * species alone under an older name of it. The older name goes where `{older}` is and the name
 * the species has today where `{name}` is. What ties the two is the list of names that
 * Wikispecies has for the species, and the sentence says so; the race is still not known.
 */
// eslint-disable-next-line max-len
export const NOTE_RACE_NOT_TOLD_OLDER = phrase('The print letters the species alone, under an older name, {older}, which Wikispecies, which volunteers write, lists for {name}, and shows that species. This card is one race of it, and nothing that was read says which race the painted bird is.')
/**
 * An older name on a print from a book that only the page of another file ties (answered on
 * 14 December 2026). The name the print letters goes where the first braces are and the name its
 * own book gives the bird where the second are. The page of one other file of Wikimedia Commons
 * gives the book's name as an older name of the bird it names by this card's scientific name, and
 * the sentence says that the tie rests on that page. It does not say that the two files show one
 * plate, and not that the print's own name was found in a list: no page says either. A second
 * wording is for a page that spells the book's name with one letter more or less at its end: the
 * page's spelling goes where the third braces are.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_OTHER_FILE = phrase('The plate letters this bird {name}, and its own book names it {book}. The page of another file of Wikimedia Commons, which volunteers write, gives that name as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.')
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED = phrase('The plate letters this bird {name}, and its own book names it {book}. The page of another file of Wikimedia Commons, which volunteers write, gives {older}, which differs from the book\'s name by one letter at its end, as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.')
/**
 * The same tie for a leaf that letters no name of a bird, only its number (the kind's second form,
 * answered on 14 December 2026). The plate's number, in the print's own words, goes where the first
 * braces are, and the name that the text of its own book gives the bird of that plate where the
 * second are. Like the first form's, the sentence says that the tie rests on the one page of another
 * file, and neither that the two files show one plate nor anything of a list. Its second wording is
 * for a page that spells the book's name with one letter more or less at its end.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER = phrase('The plate letters no name of a bird, only its number, {number}. The text of its own book names the bird of that plate {book}. The page of another file of Wikimedia Commons, which volunteers write, gives that name as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.')
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER_SPELLED = phrase('The plate letters no name of a bird, only its number, {number}. The text of its own book names the bird of that plate {book}. The page of another file of Wikimedia Commons, which volunteers write, gives {older}, which differs from the book\'s name by one letter at its end, as an older name of the bird it names by this card\'s scientific name; the tie rests on that one page.')
/**
 * A bird's age that rests on its plumage alone (answered on 12 December 2026): the plate shows a
 * young bird, and neither the print's lettering nor the plate's page has a word of an age. The
 * sentence says what the plate shows and that nothing says so, and names no book and no feature
 * of the plumage. It has no place: the one age such a note can give today is the young bird's.
 */
export const NOTE_AGE_FROM_PLUMAGE =
  phrase('The plate shows a young bird, which was read from its plumage because neither the plate nor its page says so.')
/**
 * A lettered name of which one word was not read for certain (answered on 14 December 2026): the
 * print letters two words under the bird, the first of which is the first word of the card's
 * scientific name. A credit gives no name that was not read for certain, so the sentence gives
 * the word that was read, says that a second word stands there and that it is not the second word
 * of the card's name, and says what ties the plate: its own page gives it the card's name.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_WORD_UNSURE = phrase('The plate letters this bird {word} and a second word, which could not be read for certain and is not the second word of this card\'s scientific name; the page of this plate gives it this card\'s scientific name.')
/**
 * A name that a second book ties (answered on 14 December 2026), for a plate from a book: the
 * print letters a name that is no name of the card's bird today, and one other book lists the
 * plate by its own work under a heading with that name, beside a name whose species word is the
 * card's. The lettered name goes where the first braces are and that other name where the second
 * are. The sentence says what the second book says and that the card's name as it is written
 * today stands in neither book; it does not say that the older name is the card's bird.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_OTHER_BOOK = phrase('The plate letters this bird {name}. A second book lists this plate under that name, beside the name {older}, whose second word is the second word of this card\'s scientific name. This card\'s scientific name as it is written today stands in neither book.')
/**
 * A title that was read only in pieces (answered on 14 December 2026), on a file whose own page
 * names no bird. The pieces that both readings give letter for letter go where the first braces
 * are, and what the page of the other file gives as its source where the second are. The
 * sentence spells no letter that was read with a doubt, and it does not say that the two files
 * show one plate: it says where the name in full is from, and what that page says of itself.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_PIECES = phrase('The title under the picture was read only in part: {pieces}. The page of this scan names no bird. The name in full is from the page of another file of Wikimedia Commons, which volunteers write; that page gives its source as {source}.')
/**
 * A maker whom the page of another file names (answered on 14 December 2026), on a file whose
 * own page names no artist and whose line under the picture could be read in neither of two
 * readings. What the page of the other file gives as its source goes where the braces are. The
 * sentence says where the credit's artist and the year of death are from; it does not say that
 * the two files show one plate.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_FROM_OTHER_FILE = phrase('The page of this scan names no artist, and the line under the picture where such a print names who drew it could not be read. The credit\'s artist and the year of that artist\'s death are from the page of another file of Wikimedia Commons, which volunteers write; that page gives its source as {source}.')
/**
 * A name tied in two steps through the plate's own book and a list of names (answered on
 * 14 December 2026). The name the plate letters and the earlier name that its own book gives the
 * bird go where the braces are. The sentence says what the book gives and what the list has, and
 * that neither the plate nor its book has the card's scientific name.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_LIST = phrase('The plate letters this bird {name}. Its own book gives {earlier} as the bird\'s earlier name, and Wikispecies, which volunteers write, lists that name for this card\'s bird; neither the plate nor its book has this card\'s scientific name.')
/**
 * A maker's years that rest on a name (answered on 14 December 2026), for a leaf of a book. The
 * name the print letters goes where the first braces are and what the line's word says that one
 * did where the second are. The sentence says where the years are from and that no page of the
 * plate's book says that the lettered one and the person of that page are one person.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_YEARS_BY_NAME = phrase('The plate letters {name} as its {did}. The years in the credit are those that Wikimedia Commons, which volunteers write, gives for the person the credit names, whose page there lists the lettered name as another name of that person; no page of the plate\'s book says that the two are one person.')
/**
 * A print that letters who put it on stone or engraved it, and nobody as having drawn it
 * (answered on 14 December 2026). What the line's word says that one did goes where the braces
 * are. The sentence says that who drew the picture is not said; it does not say that the
 * lettered one drew it.
 */
// eslint-disable-next-line max-len
export const NOTE_DRAWER_NOT_LETTERED = phrase('The plate letters its {did} and nobody as having drawn it; who drew the picture is not said.')
/**
 * The same for a note that says that the print was coloured: words quoted with the note say so,
 * and nothing that was read says who coloured it.
 */
// eslint-disable-next-line max-len
export const NOTE_DRAWER_NOT_LETTERED_COLOURED = phrase('The plate letters its {did} and nobody as having drawn it; who drew the picture and who coloured the print is not said.')
/**
 * A name that a category and inferred data tie (answered on 14 December 2026), for a file of
 * Wikimedia Commons. The name the plate letters goes where the braces are. The sentence says that
 * the page files the print under the card's bird, that its structured data says so and says of
 * itself that it was inferred, and that no page that was read says the tie in a sentence.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_INFERRED = phrase('The plate letters this bird {name}. The page of this plate files it under this card\'s bird, and its structured data, which says of itself that it was inferred, says that it shows that bird; no page that was read says in a sentence that the lettered name is this card\'s bird.')
/**
 * The same for a note that names another bird: the same structured data names that bird under
 * the lettered name. Its name, as the data has it, goes where the second braces are.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_INFERRED_ALSO = phrase('The plate letters this bird {name}. The page of this plate files it under this card\'s bird, and its structured data, which says of itself that it was inferred, says that it shows that bird; the same data also names another bird, {another}, under the lettered name, and no page that was read says in a sentence that the lettered name is this card\'s bird.')
/**
 * Small initials that two readings do not give alike (answered on 14 December 2026). Where on the
 * print they stand goes where the braces are, in plain English words. The sentence says that the
 * initials are there, that they are not quoted, and that whose they are is not known.
 */
// eslint-disable-next-line max-len
export const NOTE_INITIALS_NOT_READ = phrase('The plate bears small initials {where}. Two readings do not give them alike, so they are not quoted here, and whose they are is not known.')
/**
 * A name that one category of the page of another file of the same leaf ties (answered on
 * 15 December 2026), for a leaf of a book. The name the print letters goes where the braces are.
 * The sentence says that the tie is one category of a page that volunteers write, for a picture of
 * the same leaf, and that nothing in print that was read gives the bird the card's name.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_OTHER_FILE_CATEGORY = phrase('The plate letters this bird {name} and no scientific name. What ties it to this card\'s bird is one category: the page that Wikimedia Commons, which volunteers write, has for a picture of this same leaf of the book is filed under this card\'s scientific name. Nothing in print that was read gives the bird this card\'s name.')

/**
 * A year that the page gives with the day and the hour of the file's own data (answered on 14
 * December 2026): the date field of the plate's page holds one year together with a day and an
 * hour, and that day and hour are those of the data stored in the picture file, which the page
 * shows in a table. Only the year is the page's word for the plate. The sentence says so, and
 * that the plate's own year was read nowhere else; it has no place, and gives no day and no hour.
 */
// eslint-disable-next-line max-len
export const NOTE_YEAR_WITH_FILE_TIME = phrase('The page of this plate gives its year with a day and an hour that are those of the data stored in the picture file; the plate\'s own year was read nowhere else.')

/**
 * A file whose embedded data name a program, an image editor for one, while its page says nothing
 * of a change to the picture (answered on 13 December 2026). The rows of those data that the
 * record quotes go where the braces are, each as its name and its value in the page's own words
 * ("Software used: …", a time, a keyword). The sentence says what the data name and that the page
 * says nothing of a change, and no more: not that the picture was changed, and not that it was not.
 */
export const NOTE_FILE_DATA_SOFTWARE =
  phrase('The page of this plate shows data stored in the picture file ({rows}) and says nothing of a change to the picture.')
/**
 * The same kind's second wording (answered on 16 December 2026), for a file whose page shows no
 * table of the data stored in it: the words by which the file's own data name a program, which
 * go where the braces are, were read from the file itself. It says nothing more than the first
 * wording does: not that the picture was changed, and not that it was not.
 */
// eslint-disable-next-line max-len
export const NOTE_FILE_DATA_SOFTWARE_FILE = phrase('The data stored in the picture file name {file}; they were read from the file itself, since the page of this plate shows no table of them, and that page says nothing of a change to the picture.')

/**
 * A name that a printed catalogue's list of names ties, against the page of the scan (answered on
 * 14 December 2026). The print letters a name that is no name of the card ({name}, as two readings
 * give it alike); one printed catalogue has a name of the print in one list of names with a second
 * name ({first}), which the page Wikispecies has for the card's scientific name gives as the name
 * the species was first described under; and the page of the scan names another species for the
 * print ({other}). The sentence says each, and that the catalogue is quoted as a machine read its
 * scan, that the last step rests on Wikispecies, and that no present-day authority was asked. It
 * does not say that the print shows this card's bird for certain.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_CATALOGUE = phrase('The plate letters this bird {name}. A printed catalogue of bird names has a name of this print in one list of names with {first}, which Wikispecies gives as the name this card\'s species was first described under. The page of the scan names another species for the print, {other}. The catalogue is quoted as a machine read its scan, the last step rests on Wikispecies, which volunteers write, and no present-day authority was asked.')

/**
 * A year that the page gives only as a span (answered on 14 December 2026). The date field of the
 * plate's page dates the print between two years ({from}, {to}), and nothing that was read gives
 * the one year. The credit's first line then shows "before" a year, which is the year the page
 * gives for the death of one it names as an artist ({who}). The sentence says so; it does not call
 * that year a year of the print.
 */
// eslint-disable-next-line max-len
export const NOTE_YEAR_IN_A_SPAN = phrase('The page of this plate dates the print only between {from} and {to}, and the one year is not known. The year in this credit is no year of the print: it is the year the page gives for the death of {who}, whom it names as an artist.')

/**
 * A maker whom the drawing's own signature names where the page names nobody (answered on 14
 * December 2026). The artist field of the plate's page names no one; the drawing is signed, and
 * the word of the signature that two readings both give goes where the braces are; the credit
 * names the one of that name whose own page at Wikimedia Commons the record quotes for who that
 * person was and for the year of death. It is the reverse of the note for a picture that bears
 * no signature.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_BY_SIGNATURE = phrase('The page of this plate names no one who drew it. The drawing is signed {name}, and the credit names the one of that name whose own page at Wikimedia Commons was read for who that was and for the year of death.')

/**
 * A dedication by the holder beside the plate's own ground (answered on 14 December 2026). The
 * page of the plate states that the institution the file comes from ({holder}) has dedicated it
 * to the public domain. The plate stands on a ground of its own, which the credit gives in its
 * own line, and not on that dedication: the sentence says both.
 */
// eslint-disable-next-line max-len
export const NOTE_DEDICATION_BESIDE_GROUND = phrase('The page of this plate states a dedication to the public domain (CC0) by {holder}, the institution the file comes from. The plate does not stand on that dedication: it stands on its own ground, which this credit gives.')

/**
 * A licence that the page's box and the review state while the description names another version
 * (answered on 14 December 2026). The page of the plate states the licence in its licence box
 * ({stated}), the review of the upload says that this licence was confirmed at the place the file
 * came from, and the description that came with the file names another version ({described}). The
 * credit gives the licence of the box and of the review, and the sentence says so; it does not say
 * which of the two the scan's maker meant.
 */
// eslint-disable-next-line max-len
export const NOTE_LICENCE_VERSION_DESCRIBED = phrase('The page of this plate states {stated} in its licence box, and the review of the file there says that this licence was confirmed at the place the file came from. The description that came with the file names another version, {described}. This credit gives the licence of the box and of the review.')

/**
 * Small lines of a print that were each read with a letter in doubt, beside the line of the one the
 * credit names (answered on 14 December 2026). The print letters who painted or drew it in a line
 * that was read, and the credit names that one. It also letters others who had a hand in it, an
 * engraver or a printer ({did}, in the import's words), in small lines of which each was read with
 * one letter in doubt. The credit names nobody from those lines, and the sentence says so; it gives
 * no letter of a name.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_LINES_IN_DOUBT = phrase('Beside the line of the one this credit names, the print letters its {did} in small lines that were each read with a letter in doubt. The credit names nobody from those lines.')

/**
 * A maker named by the page where the print's own small lines were not read (answered on
 * 14 December 2026). The print has two small lines under its picture, where such a print names
 * who drew it and who engraved it. No letter of one was read, and of the other only its word for
 * who did what ({did}, in the import's words), with letters of its name in doubt. Who drew the
 * plate is said by the plate's own page and by nothing read on the print: the credit names that
 * one, and the sentence says so; it gives no name from the print.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_BY_PAGE_LINES_UNREAD = phrase('The print has two small lines under its picture, and neither was read for certain; one of them is its {did}\'s. The credit names the one whom the page of this plate names as having drawn it.')
/**
 * A year of which the page does not say what it is the year of (answered on 15 December 2026):
 * the date in the credit is the one in the date field of the plate's page, which names the work
 * and a volume of it and does not say whether the year is the plate's own or its volume's; the
 * print letters no year. The sentence says those three things and has no place. It does not say
 * that the plate was printed in that year.
 */
// eslint-disable-next-line max-len
export const NOTE_YEAR_PLATE_OR_VOLUME = phrase('The date in the credit is the one its page gives; that page does not say whether it is the year of the plate itself or of the volume the plate is in, and the print letters no year.')
/**
 * One numbered figure of a sheet of several (answered on 15 December 2026): the print numbers its
 * figures and letters each in a legend, and the picture is one of them alone. The figure's number
 * goes where the first braces are and the number of figures the legend numbers where the second
 * are. The sentence says which figure of how many the picture is, that the others are lettered
 * with other names, and that it was not read which of them are races of the card's bird and which
 * are of another kind. It does not say of any other figure that it is, or is not, the card's bird.
 */
// eslint-disable-next-line max-len
export const NOTE_ONE_FIGURE_OF_SEVERAL = phrase('This picture is figure {figure} of the {figures} on its sheet; the print letters the others with other names, and it was not read which of them are races of this card\'s bird and which are another kind of bird.')
/**
 * What the page says of the one its author field names, where the credit names nobody (answered
 * on 15 December 2026). The name that field gives goes where the first braces are and the page's
 * own words for what that one is where the second are. The sentence says that the page does not
 * say what that one did for this plate, that a small line on the print, which two readings take
 * for a printer's line, was not read for certain, and that who drew the bird is not known. It
 * never says that the named one drew, engraved, lithographed or printed the plate, or that they
 * did not.
 */
// eslint-disable-next-line max-len
export const NOTE_AUTHOR_NOT_CREDITED = phrase('The page of this plate names {author} as its author and describes that one as "{called}"; it does not say what that one did for this plate. A small line on the print, which two readings take for a printer\'s line, could not be read for certain. Who drew the bird is not known.')
/**
 * Which figure of a sheet is the card's bird, and what that rests on (answered on 15 December
 * 2026), for a sheet that shows birds of more than one kind. The record's word for the figure the
 * picture shows goes where the braces are. The first sentence is for a print that letters two
 * names on two lines without figure numbers: it says that the figure is taken for the card's bird
 * by the order of the two lines alone, and never that it is the card's bird. The second is for a
 * print whose lettering does not say which figure is which, where the file's own page does. Both
 * say that the other bird is not in the picture.
 */
// eslint-disable-next-line max-len
export const NOTE_WHICH_FIGURE = phrase('The sheet shows two birds of two kinds and letters a name for each, on two lines without figure numbers. The picture shows the {figure} bird, which is taken for this card\'s bird by the order of the two lines alone: no word that was read says which figure is which. The other bird is not in the picture.')
// eslint-disable-next-line max-len
export const NOTE_WHICH_FIGURE_PAGE = phrase('The sheet shows birds of two kinds, and its lettering does not say which figure is which. The picture shows the {figure} bird, which the page of this plate names as this card\'s bird. The other bird is not in the picture.')
/**
 * The third wording of which figure of a sheet is the card's bird (answered on 16 December 2026),
 * for a sheet that letters more than two names, or shows more figures than it letters names,
 * without figure numbers. It has three places: for how many birds the sheet shows, for how many
 * kinds they are of, and for where the figure of the picture stands on the sheet. It says that
 * the figure is taken for the card's bird by the order of the names and of the figures alone,
 * and never that it is the card's bird; and it ends as the two other wordings end.
 */
// eslint-disable-next-line max-len
export const NOTE_WHICH_FIGURE_NAMES = phrase('The sheet shows {birds} birds of {kinds} kinds and letters their names without figure numbers. The picture shows the {figure} bird, which is taken for this card\'s bird by the order of the names and of the figures alone: nothing else on the sheet says which figure is which. The other birds are not in the picture.')
/**
 * A book that says its stones were drawn by the lettered maker or under that maker's direction
 * (answered on 15 December 2026). The maker's name, as the print letters it, goes where the braces
 * are. Both sentences say that whose hand drew the stone of this plate is not said; the second is
 * for a book whose quoted words thank an assistant beside the maker. Neither names an assistant.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_OR_DIRECTION = phrase('The print letters {maker} as its maker, and the credit names that one. The plate\'s own book says that its stones were drawn either by that maker or under that maker\'s direction, so whose hand drew the stone of this plate is not said.')
// eslint-disable-next-line max-len
export const NOTE_MAKER_OR_DIRECTION_ASSISTANT = phrase('The print letters {maker} as its maker, and the credit names that one. The plate\'s own book says that its stones were drawn either by that maker or under that maker\'s direction, and thanks that maker and an assistant, so whose hand drew the stone of this plate is not said.')
/**
 * The second wording of a name that the plate's own book ties (answered on 15 December 2026), for
 * a book that does not have the card's scientific name: its list of names gives the species word
 * of that name under another genus and in another spelling. The lettered name goes where the
 * first braces are and the name of the list, as the text of the scan has it, where the second
 * are. The sentence says that the list was read in the text of the scan as a machine read it and
 * that the printed page itself was not read.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_UNDER = phrase('The plate letters this bird {name}. The list of names in its own book\'s account of the bird has {under}: the species word of this card\'s scientific name, under another genus and in another spelling. The list was read in the text of the scan as a machine read it; the printed page itself was not read.')
/**
 * The second wording of a sheet of a male and a female (answered on 15 December 2026), for a sheet
 * that letters neither word: the plate's own book says that the plate figures a male and a female,
 * and nothing that was read says which bird is which. The sentence has no place.
 */
// eslint-disable-next-line max-len
export const NOTE_SEX_NOT_TOLD_BOOK = phrase('The plate\'s own book says that the plate figures a male and a female. The sheet letters neither word, and nothing that was read says which bird is which.')
/**
 * A bird of another kind that the sheet shows under a title of its own and that is not in the
 * picture (answered on 15 December 2026). The title the sheet letters for the card's bird goes
 * where the first braces are, and the title of the other bird where the second are. The sentence
 * says that the other bird was left out of the picture; it does not say which bird of today's
 * lists that title means.
 */
// eslint-disable-next-line max-len
export const NOTE_OTHER_KIND_LEFT_OUT = phrase('The sheet shows this card\'s bird under the title {title} and, under a title of its own, {other}, a bird of another kind. That bird was left out of this picture.')
/**
 * The second wording of a name that only a category of the file's page ties (answered on 15
 * December 2026), for a plate that letters a title beside that name which is spelled otherwise
 * than the card's name. The lettered name goes where the first braces are and the title, as the
 * plate spells it, where the second are. The sentence does not say that the title and the card's
 * name are one name: no page that the note quotes says so.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_CATEGORY_TITLE = phrase('The plate letters this bird {name}, with the title {title}, and the page of this plate files it under this card\'s bird.')

/**
 * A year from the page, whose part of the work the page does not name (answered on 15 December
 * 2026). The year in the credit is the one the plate's own page gives in its date field; the page
 * names the work and, in words, no volume, part or plate number of it, and none is lettered on
 * the scan. The
 * sentence says that, and that which part of the work the plate came out in was not read. It
 * has no place and names no part. A second wording is for a plate whose public-domain ground
 * rests on that year, and says so in the words the date of a volume, an edition or a whole work
 * says it.
 */
// eslint-disable-next-line max-len
export const NOTE_PART_OF_WORK_NOT_NAMED = phrase('The year in the credit is the one its page gives; that page names, in words, no volume, part or plate number of the work, and none is lettered on the scan, so which part of the work the plate came out in was not read.')
// eslint-disable-next-line max-len
export const NOTE_PART_OF_WORK_NOT_NAMED_GROUND = phrase('The year in the credit is the one its page gives, and the plate\'s public-domain ground rests on it; that page names, in words, no volume, part or plate number of the work, and none is lettered on the scan, so which part of the work the plate came out in was not read.')

/**
 * A sheet whose own legend names two birds of one kind that differ by age (answered on 15 December
 * 2026): the legend under the picture, as two readings give its words alike, names an adult bird
 * and a young one, and which bird of the picture is which was not read for certain. The sentence
 * says that, and that this card names no age and no sex. It has no place, and it does not say
 * which bird is the adult and which the young one.
 */
// eslint-disable-next-line max-len
export const NOTE_AGES_NOT_TOLD = phrase('The sheet shows two birds, by its own legend an adult and a young one. This card names no age and no sex, and which bird is which was not read for certain.')

/**
 * A library's record of the book that says some of its plates have cropped margins, and not
 * which (answered on 15 December 2026), for a leaf of a book. The sentence gives the record's own
 * words on the margins, in its one place, and says that the record does not say which plates, so
 * that whether this plate is one of them is not known. It says neither that this plate is
 * cropped nor that it is not.
 */
// eslint-disable-next-line max-len
export const NOTE_VOLUME_MARGINS_CROPPED = phrase('The library\'s record of the scanned book says: "{says}". It does not say which plates, so whether this plate is one of them is not known.')

/**
 * An artist's line that is no person's name (answered on 16 December 2026): the name in the credit
 * is the name the author field of the plate's page gives for whoever drew the unsigned sheets of an
 * album. The sentence has no place and names nobody: it says whose name the credit gives, that it
 * is not the name of a known person, and that who drew this sheet is not known. To whom the sheets
 * were attributed before is not the page's own attribution, and no credit says it.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_NOT_A_PERSON = phrase('The artist\'s name in this credit is the name its page gives for whoever drew the unsigned sheets of an album; it is not the name of a known person, and who drew this sheet is not known.')

/**
 * A date that is the span of years of an album (answered on 16 December 2026): the page's date
 * field gives a span of two years, which the title of the album ends with, and no reading of the
 * sheet found a year on it. The sentence has no place and gives no year. It says nothing of a
 * print or of a publication: the sentences for a year of a volume, an edition or a whole work say
 * when a plate was printed, and are not said of a drawing.
 */
// eslint-disable-next-line max-len
export const NOTE_DATE_OF_THE_ALBUM = phrase('The date in the credit is the span of years its page gives for the album the sheet is from; the year in which this sheet was drawn was read nowhere.')

/**
 * A name tied through a printed catalogue that enters the very plate (answered on 17 December 2026),
 * for a leaf of a book on which no name was read: a printed catalogue cites the plate's own work,
 * volume and plate under the name its own book gives the plate, under the heading of one species,
 * and the list of names under that heading has a name that Wikispecies gives as the one the card's
 * species was first described under. `{name}` is the name the plate is entered under and `{first}`
 * that first name. The sentence does not say that the catalogue's plate is this plate for certain:
 * it says what the catalogue enters, that it is quoted as a machine read its scan, on what the last
 * step rests, and that no present-day authority was asked.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_CATALOGUE_PLATE = phrase('A printed catalogue enters this plate under {name}, the name its own book gives it, in the list of names under the heading of one species. The same list has {first}, which Wikispecies gives as the name this card\'s species was first described under. The catalogue is quoted as a machine read its scan, the last step rests on Wikispecies, which volunteers write, and no present-day authority was asked.')

/**
 * A printed name that the scan cuts off (answered on 17 December 2026), for a leaf of a book: the
 * scan ends above the foot of the plate's title, and what is left of its letters settles no word.
 * `{heading}` is how the leaf of text beside the plate is headed (its scientific name and, where it
 * has one, its English name), `{says}` the words by which that leaf speaks of its plate, in the
 * book's own words, and `{plate}` the number the book's list of plates gives that name. The
 * sentence gives no letter of the cut title, and says that the title was not read. How the name
 * reaches the card's bird is said by another note.
 */
// eslint-disable-next-line max-len
export const NOTE_PRINTED_NAME_CUT_OFF = phrase('The scan cuts off the name printed under this plate, and what is left of its letters settles no word. The leaf of text beside the plate in its own book is headed {heading} and says of its plate: “{says}” The book\'s list of plates has that name as plate {plate}. The book is quoted as a machine read its scan, and the plate\'s own title was not read.')

/**
 * A maker's line that the scan cuts off (answered on 17 December 2026), for a leaf of a book: the
 * scan ends in the plate's lower margin and cuts off the small line where the plates of the book
 * name who drew them and put them on stone. The sentence has no place and names nobody: not the
 * book's author either, whom no line of this print was read to name as the one who drew it.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_LINE_CUT_OFF = phrase('The scan ends in the plate\'s lower margin and cuts off the small line where the plates of this book name who drew them and put them on stone. No letter of it could be read, so the credit names no artist.')

/**
 * The second wording of a name tied through a printed catalogue that enters the very plate (answered
 * on 17 December 2026): for a leaf that letters the name itself, where the list of names under the
 * catalogue's one heading holds the card's scientific name. `{name}` is the name the plate letters,
 * under which the catalogue enters it, and `{card}` the card's scientific name. The sentence does not
 * say that the catalogue's plate is this plate for certain: it says that the plate bears no number and
 * where its number is from, that the catalogue is quoted as a machine read its scan, and that no
 * present-day authority was asked. A name that was first given to another bird is said by the credit's
 * own sentence for that (`NAME_OF_ANOTHER`).
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_CATALOGUE_PLATE_LETTERED = phrase('The plate letters this bird {name}. A printed catalogue enters this plate under that name in the list of names under the heading of one species, and the same list has {card}, this card\'s scientific name. The plate bears no number: its number is from its volume\'s list of plates. The catalogue is quoted as a machine read its scan, and no present-day authority was asked.')

/**
 * The third wording of a name tied through a printed catalogue that enters the very plate (answered
 * on 17 December 2026): for a leaf that letters the name itself and bears no number, whose volume's
 * list of plates gives it none either. `{name}` is the name the plate letters, `{card}` the card's
 * scientific name, which the catalogue's list holds, and `{volume}` the volume of the plate's work
 * that the catalogue's line cites, as the title page of the plate's own book letters it. The
 * sentence does not say that the catalogue's plate is this plate: it says that the plate bears no
 * number and that the number of the plate the catalogue cites was held against none.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_CATALOGUE_PLATE_VOLUME = phrase('The plate letters this bird {name}. A printed catalogue has that name in the list of names under the heading of one species and cites this plate\'s work there, with its volume {volume}; the same list has {card}, this card\'s scientific name. The plate bears no number, and the number of the plate that the catalogue cites was held against none. The catalogue is quoted as a machine read its scan, and no present-day authority was asked.')

/**
 * A firm that the plate letters as having put it on stone and coloured it (answered on 17 December
 * 2026), for a leaf of a book on the ground of a painter who died by 1955. `{firm}` is the firm's
 * name as the record of the book gives it. The sentence names nobody of the firm and gives the firm
 * no year: it says that no year of death was read for the firm, that who of the firm worked on the
 * stone was read nowhere, and that the plate therefore does not stand on the ground of makers who
 * died more than 100 years ago.
 */
// eslint-disable-next-line max-len
export const NOTE_STONE_BY_A_FIRM = phrase('The plate also letters the imprint of a firm, {firm}, which put it on stone and coloured it. No year of death was read for the firm, which has none, and who of the firm worked on this stone was read nowhere; so the plate does not stand on the ground of makers who died more than 100 years ago.')

/**
 * A figure of a page of several that the number printed beside it ties to its bird (answered on 17
 * December 2026), on a file whose own page names no bird. `{page}` is the page's number, `{number}`
 * the number the print letters beside the figure, and `{race}` the name by which the text of that
 * number names the bird: the card's scientific name with the name of a race after it, which the
 * print breaks over two lines. The sentence does not say that the bird drawn is of that race: the
 * credit names the card's bird.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_FIGURE_NUMBER = phrase('The page of this scan names no bird: the scan is page {page} of its book. Beside the figure the print letters the number {number} alone; the text of that number on the same page names the bird {race}, the name of a race of this card\'s species, broken over two lines, and the book\'s table of its birds gives that name with that page. The credit names the card\'s bird and does not say the race.')

/**
 * A maker whom the words of the book's title name, where the figure bears no signature (answered on
 * 17 December 2026), on a file whose page gives the book's title in its Description. The sentence
 * has no place: the credit's first line names the one it speaks of. It does not say that this
 * figure is signed, and it does not say that no other figure of the page is.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_BY_TITLE_WORDS = phrase('The figure bears no signature. The credit names the one whom the book\'s title, as the page of this scan gives it, names for the book\'s drawings; the page\'s author field names the one who wrote the book before that one.')

/**
 * A year that the page of the scan does not give (answered on 17 December 2026): it is the year of
 * the book by the page of its category at Wikimedia Commons and by the record of a scan of a copy
 * of it at the Internet Archive. The sentence has no place: the year stands in the credit's first
 * line. It does not say which printing of the book the scan shows.
 */
// eslint-disable-next-line max-len
export const NOTE_YEAR_BY_THE_WORKS_CATEGORY = phrase('The page of this scan gives no date. The year in the credit is the one that the page of the book\'s category at Wikimedia Commons and the record of a scan of a copy of the book at the Internet Archive give for the book; which printing of the book the scan shows was not read.')

/**
 * What the data inside a scan's file say of a provider and of terms of use (answered on 16 December
 * 2026). `{library}` is the library that the file's data name as its provider, its source and its
 * author, which the credit names as where the scan comes from, and `{under}` the names of the two
 * rows of the data that hold an address, each in quotation marks. The sentence does not say what
 * stands at the addresses, and neither that the library allows the use nor that it does not.
 */
// eslint-disable-next-line max-len
export const NOTE_FILE_DATA_TERMS_OF_USE = phrase('The data inside the scan\'s file name {library} as the file\'s provider, its source and its author, and hold two addresses on that library\'s site, under the words {under}. The plate is shown on the ground its credit names.')

/**
 * A maker's line of which one initial was not read for certain (answered on 17 December 2026): the
 * print's small line names the maker with two initials before the name, and neither of two readers
 * read the second for certain. The sentence has no place and gives no initial: the credit's first
 * line has the maker's name, which is the name of the one whom the record of the book names with
 * both initials.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_INITIAL_UNSURE = phrase('The print\'s small line names the maker as the one who drew the plate and put it on stone. Of the two initials before the name in that line, the second could not be read for certain. The credit names the maker whom the record of the book names with both initials.')

/**
 * A file whose page says of rights only that no copyright restrictions are known (answered on 15
 * December 2026): the page states neither the public domain nor a licence, and the plate is shown on
 * the ground of a publication in the United States before 1929 because the record of the volume it
 * is from gives its year and its place of publication. The sentence has no place. It says what the
 * page says of rights and what it does not, and why the plate is shown: not that the plate is free
 * of rights everywhere, and not who holds any.
 */
// eslint-disable-next-line max-len
export const NOTE_NO_KNOWN_RESTRICTIONS = phrase('The page of this scan says of rights only that no copyright restrictions are known: it does not say that the plate is in the public domain, and it names no licence. The plate is shown because the record of the volume it is from gives its year and its place of publication, in the United States before 1929.')

/**
 * The second wording of the kind for one numbered figure of a sheet of several (answered on 17
 * December 2026): for a note that has what the plate's legend calls the picture's figure (`legend`),
 * as two readings give that line alike. `{figures}` is how many figures the legend numbers,
 * `{figure}` the printed number of the figure that was cut out, and `{legend}` the words of the
 * legend's line for that number, as they are lettered. The sentence says how many figures the plate
 * shows, by which printed number the card's bird is the one that was cut, and what the legend calls
 * it. It says nothing of the other figures: the names of the plate's other birds stand in the
 * credit's own line where the record has them.
 */
// eslint-disable-next-line max-len
export const NOTE_ONE_FIGURE_OF_SEVERAL_LEGEND = phrase('The plate shows {figures} numbered figures of birds. This card\'s bird is the one the print numbers {figure}, the figure that was cut out for this picture; the plate\'s legend calls it “{legend}”.')

/**
 * A signature, or a maker's word, on the picture that two readings do not give whole or alike
 * (answered on 17 December 2026), in its first form, for a signature that was not read (`as`:
 * `not-read`). `{where}` is where on the picture the signature stands, in the note's plain words.
 * The sentence says where the signature stands, that two readings of the scan did not read it for
 * certain, that it is not quoted, and that the credit names nobody. It gives no letter of the
 * signature and never says whose it is.
 */
// eslint-disable-next-line max-len
export const NOTE_SIGNATURE_IN_DOUBT = phrase('The picture bears a signature {where}. Two readings of the scan, made apart, did not read it for certain, so it is not quoted, and the credit names nobody.')

/**
 * The third wording of a name that the plate's own book ties (answered on 17 December 2026), for a
 * plate that letters an English name of its time and no scientific name, where the text of its own
 * volume gives the plate's figures under the card's English name and calls the bird by either
 * English name. `{name}` is the name the plate letters and `{english}` the card's English name, as
 * the site's card bears it. The sentence says that the book's scientific name for the bird is under
 * another genus and that neither the plate nor its book has this card's scientific name: it gives
 * no scientific name and does not say that the book's scientific name is the card's bird. It says
 * that the book is quoted as a machine read its scan.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_ENGLISH = phrase('The plate letters this bird {name}. Its own book gives the plate\'s figures under this card\'s English name, {english}, and calls the bird by either name. The book\'s scientific name for the bird is under another genus, and neither the plate nor its book has this card\'s scientific name. The book is quoted as a machine read its scan.')

/**
 * What the print itself says of rights and of its publisher beside the record of its book (answered
 * on 17 December 2026), for a plate from a journal on the ground of a publication in the United
 * States before 1929 whose book record states no rights: the print of the journal's number that the
 * plate is in carries a copyright line of the volume's year, as a machine read its scan, and the
 * volume's own title page prints another publisher than the record names. The sentence has no
 * place. It does not say who holds a right, that the line is in force, or that it is not.
 */
// eslint-disable-next-line max-len
export const NOTE_COPYRIGHT_LINE_IN_PRINT = phrase('The record of this plate\'s book states no rights. The print of the journal\'s number that the plate is in carries a copyright line of the volume\'s year, as a machine read its scan. The record of the book names one publisher, and the volume\'s own title page prints another; both give a place in the United States.')

/**
 * A firm that the print letters as its one maker, and nobody who drew the bird (answered on 17
 * December 2026): the print letters one line of a maker, a firm, with what the firm did to the
 * print, and no line names who drew the bird. `{firm}` is the firm's name as the record of the
 * plate's book gives it. The sentence says that the credit says artist not named and that who drew
 * the bird is not known: not who of the firm worked on the print, and not that the firm drew the
 * bird.
 */
// eslint-disable-next-line max-len
export const NOTE_FIRM_LETTERED_ALONE = phrase('The print letters one line of a maker: a firm, {firm}, which put it on stone and coloured it. It letters nobody who drew the bird, so the credit says artist not named, and who drew the bird is not known.')

/**
 * The sex of the bird by the entry of the book's own explanation of the plates (answered on 17
 * December 2026): the print letters no word of a sex, and the record says that the plate shows the
 * female because the explanation of the plates in the plate's own volume gives the specimen figured
 * under the lettered name as a female. `{name}` is the name the plate letters. The sentence says
 * that the entry is taken for this plate's by the lettered name and not by the plate's number, and
 * that the book is quoted as a machine read its scan.
 */
// eslint-disable-next-line max-len
export const NOTE_SEX_BY_BOOK_ENTRY = phrase('The print letters no word of a sex. The record says that the plate shows the female because the explanation of the plates in its own volume gives the specimen figured under the name the plate letters, {name}, as a female. The entry is taken for this plate\'s by the lettered name and not by the plate\'s number, and the book is quoted as a machine read its scan.')

/**
 * The fourth wording of a name that the plate's own book ties (answered on 17 December 2026), for a
 * plate that letters a story's name for its bird and no scientific name, where the index of its own
 * book sets that name beside one scientific name. `{name}` is the name the plate letters. The
 * sentence says that the text of the scan, as a machine read it, has that scientific name with a
 * slip in the genus, that the picture of the index's leaf prints it as this card's scientific name,
 * and that this printed line was read once: no script reads a picture, and the one reading is the
 * note's.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_INDEX = phrase('The plate letters this bird {name} and no scientific name. The index of its own book sets that name beside one scientific name, which the text of the scan, as a machine read it, has with a slip in the genus. The picture of the index\'s leaf prints it as this card\'s scientific name; that printed line was read once.')

/**
 * The second wording of a signature that two readings do not give whole or alike (answered on 17
 * December 2026), for the form in which both readings give pieces of the signature letter for
 * letter and each doubts other letters. `{where}` says where on the picture the signature stands.
 * The sentence gives no letter of the signature. It says on which words the credit's name rests:
 * the text of the plate's own book, as a machine read its scan, and the record of that book. It
 * does not say that the signature is the credited one's.
 */
// eslint-disable-next-line max-len
export const NOTE_SIGNATURE_IN_DOUBT_PIECES = phrase('The picture bears a signature {where}. Two readings of the scan, made apart, give pieces of it alike, letter for letter, and each doubts other letters, so it is not given whole. That the picture is by the one the credit names rests on the text of the plate\'s own book, as a machine read its scan, and on the record of that book.')

/**
 * What the record of a book says its statement of rights rests on (answered on 17 December 2026):
 * the record of the plate's book states that the book is not in copyright, and says in further
 * fields that this rests on a notice of copyright that was seen, with its stated date, and for
 * which region it is said. `{date}` is the stated date and `{region}` the region, each as the
 * record's field has it. The sentence says that the plate itself is shown on the ground its credit
 * names. It does not say who entered the fields, that the statement is right, or that it is not.
 */
// eslint-disable-next-line max-len
export const NOTE_RECORD_RIGHTS_FIELDS = phrase('The record of this plate\'s book states that the book is not in copyright. It says in further fields that this rests on a notice of copyright that was seen, with the stated date {date}, and that it is said for the region {region}. The plate itself is shown on the ground its credit names.')

/**
 * An author of the book who died later than the ground counts, and who is no maker of the plate
 * (answered on 17 December 2026): the record of the plate's book names the book's author beside the
 * painter, with the author's years. `{years}` is those years, as the record's field has them, and
 * `{after}` the last year of death that the plate's ground takes for those who made it. The
 * sentence says that by the book's title page the author wrote the book and its illustrations in
 * colour are the painter's, that nothing that was read says that the author drew or painted for the
 * book, and that the ground counts those who painted or drew the plate. It does not say that the
 * author had no hand in the pictures for certain.
 */
// eslint-disable-next-line max-len
export const NOTE_AUTHOR_NO_MAKER = phrase('The record of this plate\'s book names the book\'s author beside the painter, with the author\'s years, {years}: the author died later than {after}. By the book\'s title page, as a machine read it, the author wrote the book and its illustrations in colour are the painter\'s. Nothing that was read says that the author drew or painted for the book, and the plate\'s ground counts those who painted or drew the plate.')

/**
 * A plate tied to its card by the card's English name, whose own volume gives the bird of that name
 * another scientific name (answered on 17 December 2026). `{name}` is the name the print letters, which
 * is the card's English name, and `{latin}` the scientific name that the text of the plate's own
 * volume gives the bird of that name. The sentence says that the name ties the plate to its card,
 * that the volume calls the bird one of two races of one species, that the card's scientific name
 * stands nowhere in the volume and that no page that was read says that the volume's name is the
 * card's bird. It does not say that the volume's name is the card's bird, or an older name of it.
 */
// eslint-disable-next-line max-len
export const NOTE_ENGLISH_NAME_TIES = phrase('The print letters this bird {name}, which is this card\'s English name, and that name is what ties the plate to its card. The text of the plate\'s own volume gives the bird of that name another scientific name than this card\'s, {latin}, and calls it one of two races of one species. This card\'s scientific name stands nowhere in that volume, as a machine read its scan, and no page that was read says that the volume\'s name is this card\'s bird.')

/**
 * The third wording of a signature that two readings do not give whole or alike (answered on 17
 * December 2026), for the form in which the two readings differ. `{where}` says where on the
 * picture the signature stands. The sentence gives no letter of the signature. It says on which
 * words the credit's name rests: lines of the text of the plate's own book, as a machine read its
 * scan, which name the credited one, while the record of that book does not. It does not say that
 * the signature is the credited one's.
 */
// eslint-disable-next-line max-len
export const NOTE_SIGNATURE_IN_DOUBT_DIFFER = phrase('The picture bears a signature {where}. Two readings of the scan, made apart, do not give it alike, so no letter of it is quoted. The credit\'s name rests on lines of the text of the plate\'s own book, as a machine read its scan, which name that one; the record of that book does not.')

/**
 * The fourth wording of a name tied through a printed catalogue that enters the very plate (answered
 * on 17 December 2026), for a leaf that letters a name in another language and a number, and no Latin
 * name. `{name}` is the name the plate letters and `{under}` this card's scientific name, the heading
 * under which a second book and a printed catalogue each enter the plate by its work, its number and
 * its caption. The sentence says that both books give another volume's number than the record of the
 * scan, that they are quoted as a machine read their scans, and that no present-day authority was
 * asked. It does not say that the books' plate is this plate for certain.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_CATALOGUE_PLATE_BOOKS = phrase('The plate letters this bird {name}, and no Latin name. A second book and a printed catalogue each enter this plate, by its work, its number and its caption, under this card\'s scientific name, {under}; both give another volume\'s number than the record of the scan. They are quoted as a machine read their scans, and no present-day authority was asked.')

/**
 * The fourth wording of a signature, or a maker's word, that two readings do not give whole or
 * alike (answered on 17 December 2026), for one small word where such a print names its maker.
 * `{where}` says where on the print the word stands. One of two readings gives the word for
 * certain and the other doubts one letter of it, so the sentence does not quote it. It says on
 * which page's words the credit's name rests: the record of the plate's book, which names that one
 * as the maker of its plates. It does not say that the word is the credited one's name.
 */
// eslint-disable-next-line max-len
export const NOTE_SIGNATURE_IN_DOUBT_WORD = phrase('The print bears one small word {where}, where such a print names its maker. One of two readings of the scan, made apart, gives it for certain and the other doubts one letter of it, so the word is not quoted. The credit names the one whom the record of the plate\'s book names as the maker of its plates.')

/**
 * One more wording of a date that is a volume's, an edition's or a whole work's (answered on 17
 * December 2026), for a year of which the record does not say what it is the year of: the record of
 * the scanned volume gives one year for a work that was issued in parts and does not say whether it
 * is the year of this volume or of the beginning of the work. The sentence has no place. It says
 * that the year in which the plate itself was printed was read nowhere, and that the plate's ground
 * holds under every year that was read.
 */
// eslint-disable-next-line max-len
export const NOTE_YEAR_OF_THE_WORK_NOT_SAID = phrase('The year in the credit is the one the record of the scanned volume gives. The record does not say whether it is the year of this volume or of the beginning of the work, which was issued in parts, and the year in which the plate itself was printed was read nowhere. The plate\'s ground holds under every year that was read.')

/**
 * The second wording of a lettered name of which one word was not read for certain (answered on 17
 * December 2026), for a second name of two words that the plate letters under its title. `{word}` is
 * its second word, which is the second word of this card's scientific name. The first word was not
 * read for certain, is not the first word of this card's scientific name, and is given nowhere. The
 * second name ties nothing: another note of the record says what ties the plate to its card.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_WORD_UNSURE_SECOND = phrase('Under its title the plate letters a second name of two words. Its second word is {word}, the second word of this card\'s scientific name; its first word could not be read for certain, is not the first word of this card\'s scientific name, and is not given.')

/**
 * The second wording of a maker's years that rest on a name (answered on 17 December 2026), for a
 * picture that is signed with a name alone. `{name}` is the signature as two readings vouch for it,
 * and `{called}` the name by which the Introduction of the plate's own book names the author of its
 * plates, as a machine read its scan. The name and the years in the credit are those of one person's
 * page at Wikimedia Commons. It never says that the one who signed is the one the credit names.
 */
// eslint-disable-next-line max-len
export const NOTE_MAKER_YEARS_BY_SIGNATURE = phrase('The picture is signed {name}, and the Introduction of its book, as a machine read its scan, names {called} as the author of its plates. The name and the years in the credit are those that Wikimedia Commons, which volunteers write, gives for the painter; no page of the plate\'s book says that the two are one person.')

/**
 * The third wording of a race that was not told (answered on 17 December 2026), for the card of a
 * species whose plate letters the card's scientific name and, after it, the name of a race. `{name}`
 * is the name as the plate letters it. The page of today's list of the species' races does not have
 * the lettered race, so the sentence says that which race of today the plate's bird is was read
 * nowhere. It never says which race it is and never calls the race the card's bird.
 */
// eslint-disable-next-line max-len
export const NOTE_RACE_NOT_TOLD_LETTERED = phrase('The plate letters this bird {name}: this card\'s scientific name and, after it, the name of a race. Which race of today the plate\'s bird is was read nowhere.')

/**
 * A colourist who is not told (answered on 17 December 2026): the plate's own book says that its
 * plates were printed as lithographs and coloured by one of two colourists, and does not say which
 * of the two coloured this plate; neither is lettered on it. The sentence names nobody, and never
 * says which of the two coloured this plate.
 */
// eslint-disable-next-line max-len
export const NOTE_COLOURIST_NOT_TOLD = phrase('The book says that its plates were printed as lithographs and coloured by one of two colourists, and does not say which of the two coloured this plate. Neither is lettered on it.')

/**
 * What the plate's own account says of the lettered name, beside the tie by a list of names
 * (answered on 17 December 2026): the account in the plate's volume is headed with the lettered
 * name, says that the bird is the species described under the card's scientific name and lists
 * that name, and takes the lettered name wider than the card's bird. It was read as a machine read
 * a scan. The sentence never says that the lettered name is this card's bird alone.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_ACCOUNT = phrase('The plate\'s own account in the same volume is headed {name}, the name the plate letters. It says that the bird is the species that was described under this card\'s scientific name, lists that name among its names, and holds the lettered name to be wider than this card\'s bird. The account was read in the text of a scan of the volume as a machine read it; the printed page itself was not read.')

/**
 * What the record of the scan that a file's page links says of a licence, beside the plate's own
 * ground (answered on 17 December 2026): the page of the file states the public domain and no
 * licence, and the record of the scan it links, at the Internet Archive, states a licence for the
 * scan and names the library the scan is from. The sentence says no more: not who holds a right,
 * and neither that the licence binds the plate nor that it does not.
 */
// eslint-disable-next-line max-len
export const NOTE_SOURCE_SCAN_LICENCE = phrase('The page of this plate states the public domain and no licence. Its Source field links a scan of the volume at the Internet Archive, and the record of that scan states the licence {licence} for the scan and names {library} as the library the scan is from. The plate is made from the file of Wikimedia Commons alone, and its ground rests on what that file\'s own page gives.')

/**
 * A second small line under the picture that two readings do not give for certain, beside a
 * maker's line that is read (answered on 17 December 2026): the print letters its maker, whom the
 * page names as its author and whom the plate's own account names by the same surname; a second
 * small line was not read for certain. The sentence gives no letter of that line, names nobody
 * from it, and never says whose line it is.
 */
// eslint-disable-next-line max-len
export const NOTE_SECOND_LINE_NOT_READ = phrase('Under the picture the print letters “{line}”. The page of this plate names the one this credit names as its author, and the plate\'s own account in the same volume, read as a machine read its scan, names the one who took the drawing by the same surname. A second small line stands {where}. Two readings of the scan, made apart, did not read it for certain, so nothing of it is quoted, and the credit names nobody from it.')

/**
 * A small second figure in the painted scene, with no lettering beside it, of which nothing that
 * was read says what it is (answered on 17 December 2026). The sentence says that the sheet has
 * the figure, that nothing that was read says what it is, and that the record names no second
 * species. It never says what the figure is, and never that it is the same bird.
 */
// eslint-disable-next-line max-len
export const NOTE_SECOND_FIGURE_NOT_NAMED = phrase('Beside the bird of this picture the sheet has a small second figure {where}, with no lettering beside it. Nothing that was read says what that figure is, and this record names no second species.')

/**
 * A small sign after the printed title whose form two readings do not settle (answered on
 * 17 December 2026). The sentence says that a small sign stands there, that its form was not
 * settled and it is not quoted, what the plate's own account says of the birds and of the
 * drawing, and that the record says nothing of a sex. It never says that the bird is a male.
 */
// eslint-disable-next-line max-len
export const NOTE_SEX_SIGN_NOT_QUOTED = phrase('A small sign stands {where}. Two readings of the scan, made apart, did not settle its form, so it is not quoted. The plate\'s own account in the same volume, read as a machine read its scan, says that the birds that died turned out to be males and that the drawing was taken from one of them. This record says nothing of a sex.')

/**
 * A file whose page lists more than one version, where the entry of the current version says in
 * words that it is the first one again (answered on 17 December 2026). The sentence says how
 * many versions the page lists, that the current one is by its own entry the first again, and
 * that no sentence of the page says that the picture itself was changed. It names no account.
 */
// eslint-disable-next-line max-len
export const NOTE_FILE_PUT_BACK = phrase('The page of this plate lists {versions} versions of its file. By its own entry in the file history the current one is the first version again, with the first one\'s size. No sentence of the page says that the picture itself was changed.')

/**
 * A credit that names nobody because nothing of the scan could be quoted (answered on
 * 17 December 2026): two readings of the scan, made apart, found no lettering on it. The
 * sentence says so, that nothing is quoted and that the credit therefore names nobody. It
 * speaks of the scan and never says that the print itself bears no lettering.
 */
// eslint-disable-next-line max-len
export const NOTE_LETTERING_NOT_QUOTED = phrase('The scan that this plate is made from was read for lettering twice, apart, and each reading found none: the scan shows no line that names a maker. Nothing is quoted, and the credit therefore names nobody.')

/**
 * The second wording of `author-not-credited` (answered on 17 December 2026), for a plate whose
 * scan shows no lettering: it says whom the page names as its author and as what, that the page
 * does not say what that one did for this plate, and that who drew the bird is not known. It
 * has no word of a small line of the print: two readings of the scan found none.
 */
// eslint-disable-next-line max-len
export const NOTE_AUTHOR_NOT_CREDITED_NO_LETTERING = phrase('The page of this plate names {author} as its author and describes that one as "{called}"; it does not say what that one did for this plate. Who drew the bird is not known.')

/**
 * Which figure of a sheet is the card's bird, by a note laid on the picture (answered on
 * 17 December 2026): the sheet shows birds of more than one kind, the scan bears no caption that
 * names any of them, and the page of the plate says which figure is which only in notes laid on
 * the picture. `figure` is the half of the sheet (upper, lower, left or right) in which the box
 * of the card's note lies. The sentence says that this rests on the page alone.
 */
// eslint-disable-next-line max-len
export const NOTE_FIGURE_BY_PAGE_NOTE = phrase('The sheet shows birds of more than one kind, and the scan bears no caption that names any of them. Which figure is this card\'s bird is said by the page of this plate alone, in a note laid on the picture: the box of that note lies in the {figure} half of the sheet.')

/**
 * Neither the scan nor what was read on the page says the sex or the age of the bird drawn
 * (answered on 17 December 2026). The sentence says so and says no sex and no age.
 */
// eslint-disable-next-line max-len
export const NOTE_SEX_AND_AGE_NOT_SAID = phrase('Nothing lettered on the scan and nothing that was read on the page of this plate says the sex or the age of the bird drawn.')

/**
 * A name tied by the page's one category of a bird and by the site's own species file (answered
 * on 17 December 2026): the plate letters another name than its card's, its page gives this
 * card's scientific name nowhere and files the plate under one category of a bird, of the
 * species that the site's own species file takes for this card. `lettered` is the title and the
 * name the plate letters, `filed` the species the page files the plate under, and `says` what
 * the species file says of this card's scientific name, in its own words. The sentence says
 * what speaks against the tie, and never that the lettered name is this card's bird.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_SPECIES_FILE = phrase('The plate letters this bird {lettered}. The page of this plate files it under {filed}, which the site\'s own species file takes for this card\'s bird. Against that tie: this card\'s scientific name stands nowhere on that page; of that name the species file says “{says}”; and one category alone ties the lettered name to that species, a category of a wiki that volunteers write.')

/**
 * A print that letters this card's own English name, on a page that names no bird (answered on
 * 19 December 2026): `name` is the English name as the plate letters it and `latin` the other
 * Latin name the plate letters beside it, of which one word was read with a doubt. The English
 * name is what ties the plate to this card: the page of the plate gives it no name of a bird
 * (it holds neither name of the card, and a tag that is a word for birds or one word of the
 * card's English name names no one bird by itself), and no page that was read gives this
 * card's scientific name for the plate. The sentence says so, and never that the other Latin name is this card's bird, which bird it means or how old
 * it is. Such a credit has no `printedName`: this sentence gives the other Latin name.
 */
// eslint-disable-next-line max-len
export const NOTE_ENGLISH_NAME_LETTERED = phrase('The plate letters this card\'s English name, {name}, and that name is what ties the plate to this card. Beside it the plate letters another Latin name, {latin}, of which one word was read with a doubt. The page of this plate gives it no name of a bird: its fields, its tags and its categories hold neither this card\'s English name nor its scientific name, and a tag that is a word for birds or one word of this card\'s English name names no one bird by itself. No page that was read gives this card\'s scientific name for the plate.')

/**
 * A year that the library's record of the volume gives, where the title page of that volume
 * prints no year and the plate's own page gives the year with a mark of doubt (decided on 18 and
 * 19 December 2026). The plate's ground rests on that year, so the sentence says where the year
 * is from. `{doubted}` is the page's own words for the year, with their mark of doubt. It does
 * not say that the plate was scanned from the volume whose record gives the year: it speaks of
 * the volume that the plate's page names.
 */
// eslint-disable-next-line max-len
export const NOTE_YEAR_BY_LIBRARY_RECORD = phrase('The year in the credit is from the library\'s record of the volume that this plate\'s page names, and the plate\'s public-domain ground rests on it. The title page of that volume prints no year, and this plate\'s page gives the year with a mark of doubt, as {doubted}. The library\'s record does not say whether its year is that of this volume or of the whole work.')

/**
 * A name that the plate's own book takes wider than this card's bird is taken today (decided on
 * 23 December 2026). `{name}` is the name the plate letters, which the record's note on the tie
 * through its own book gives as well; `{split}` is the species that Wikipedia says has been
 * separated from this card's species, in the article's words. It says that which of the two the
 * painted bird is was read nowhere, and never which of them it is.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_THEN_WIDER = phrase('The plate\'s own book names this bird {name} and takes that name wider than this card\'s bird is taken today: Wikipedia, which volunteers write, says that {split} has since been separated from this card\'s species. Which of the two the painted bird is was read nowhere.')

/**
 * The same where the record also gives what the book says its figure is drawn from: one sentence
 * more. `{drawn}` is that in plain words, as the record has it; it names no person and no bird.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_THEN_WIDER_DRAWN = phrase('The plate\'s own book names this bird {name} and takes that name wider than this card\'s bird is taken today: Wikipedia, which volunteers write, says that {split} has since been separated from this card\'s species. Which of the two the painted bird is was read nowhere. The book says that {drawn}.')

/**
 * Those to whom a book says the colouring of its plates was entrusted, whom it names only together
 * (answered on 23 December 2026). `{group}` is the book's own words for those people, as the
 * record has them. It gives none of them a name, and never says who of them coloured this plate.
 */
// eslint-disable-next-line max-len
export const NOTE_COLOURISTS_NOT_NAMED = phrase('The book says that its plates are coloured by hand and that their colouring was entrusted to {group}. It names none of them, does not say who of them coloured this plate, and none is lettered on it.')

/**
 * A name tied in two steps through the plate's own book and a list of names has a second wording
 * (answered on 15 December 2026), with a third place: for an earlier name whose second word the
 * book spells with one letter more or less than the list does. The list's spelling goes there.
 * The sentence says besides that the book spells the name's second word otherwise than the list
 * does and that the two are taken for one word.
 */
// eslint-disable-next-line max-len
export const NOTE_NAME_TIE_BOOK_LIST_SPELLED = phrase('The plate letters this bird {name}. Its own book gives {earlier} as the bird\'s earlier name, and Wikispecies, which volunteers write, lists {listed} for this card\'s bird; the book spells the name\'s second word otherwise than the list does, by one letter, and the two are taken for one word. Neither the plate nor its book has this card\'s scientific name.')

/**
 * The sentence of one note and what fills its place, or null for a note that has no sentence. One
 * sentence has a second place: the wording of a name tied in two steps that names another bird.
 * A maker whom the print does not letter has a second wording too, without a place: for a note
 * that gives no role, because the page does not say what the one it names did. And so has the
 * date of a volume, an edition or a whole work: for a note that says that the plate's ground
 * rests on that date, and a third for a note that says that the plate letters a year of its own
 * which two readings do not give alike. A name that the plate's page gives has a second wording for a tie that goes
 * by categories, and the sentence of a name that another file's page ties has a second place, for
 * the names the plate's own page gives. So has the sentence of a maker whom the print letters and
 * the credit does not name: for what the line's word says that one did. And so has the sentence
 * of an older name that the page of another file ties: for the name the plate's own book gives.
 * Its second wording, for a page that spells that name with one letter more or less, is the one
 * sentence with a third place, for the page's spelling. A name that a list of names ties has a
 * second wording with a second place too: for a list that spells the name with one letter more
 * or less at its end, whose spelling goes there. A maker's line that was not read for certain
 * has a second wording, with the same place: for a note that says that the letters both readings
 * are sure of fit none of the names in the credit.
   * What the page says of the one its author field
 * names has a second place as well: for the page's words for what that one is. Which figure of
 * a sheet is the card's bird has a second wording: for a choice that rests on the file's own
 * page, where the first rests on the order of the print's two lines, and a third with three
 * places: for a sheet of more than two names, where the choice rests on the order of the names
 * and of the figures. A book that says its stones
 * were drawn by the lettered maker or under that maker's direction has a second wording too: for
 * a book whose quoted words thank an assistant. And a name that the plate's own book ties has a
 * second wording with a second place: for a name of the book's list under another genus. And a
 * sheet of a male and a female has a second wording: for a sheet that letters neither word, where
 * the plate's own book says it. And a name that only a category of the file's page ties has a
 * second wording with a second place: for a title the plate letters beside the name.
 */
type NotePlace = { place: string, fill: string }
type NoteSentence = { text: string, place?: string, fill?: string, second?: NotePlace, third?: NotePlace }
const noteSentence = (note: PlateNote | FigureByNames): NoteSentence | null => {
  if (note.kind === 'file-data-software' && note.file !== undefined)
    return { text: NOTE_FILE_DATA_SOFTWARE_FILE, place: '{file}', fill: note.file }
  if (note.kind === 'name-tie-older' && note.another !== undefined)
    return { text: NOTE_NAME_TIE_OLDER_ALSO, place: '{older}', fill: note.older, second: { place: '{another}', fill: note.another } }
  if (note.kind === 'maker-line-unread' && note.craft !== undefined)
    return { text: NOTE_MAKER_LINE_UNREAD_BESIDE, place: '{craft}', fill: note.craft }
  if (note.kind === 'maker-unsure' && note.fitsNone)
    return { text: NOTE_MAKER_UNSURE_FITS_NONE, place: '{role}', fill: note.role }
  if (note.kind === 'author-not-credited' && note.noLettering) {
    // eslint-disable-next-line max-len
    return { text: NOTE_AUTHOR_NOT_CREDITED_NO_LETTERING, place: '{author}', fill: note.author, second: { place: '{called}', fill: note.called } }
  }
  if (note.kind === 'maker-not-lettered' && note.role === undefined)
    return { text: NOTE_MAKER_NOT_LETTERED_UNSAID }
  if (note.kind === 'name-tie-inferred' && note.another)
    return { text: NOTE_NAME_TIE_INFERRED_ALSO, place: '{name}', fill: note.name, second: { place: '{another}', fill: note.another } }
  if (note.kind === 'drawer-not-lettered' && note.coloured)
    return { text: NOTE_DRAWER_NOT_LETTERED_COLOURED, place: '{did}', fill: note.did }
  if (note.kind === 'year-of-the-work' && note.of === 'volume or work')
    return { text: NOTE_YEAR_OF_THE_WORK_NOT_SAID }
  if (note.kind === 'year-of-the-work' && note.lettered)
    return { text: NOTE_YEAR_OF_THE_WORK_LETTERED, place: '{of}', fill: note.of }
  if (note.kind === 'year-of-the-work' && note.rests)
    return { text: NOTE_YEAR_OF_THE_WORK_GROUND, place: '{of}', fill: note.of }
  if (note.kind === 'part-of-work-not-named' && note.rests)
    return { text: NOTE_PART_OF_WORK_NOT_NAMED_GROUND }
  if (note.kind === 'name-tie-page-name' && note.by === 'categories')
    return { text: NOTE_NAME_TIE_PAGE_NAME_CATEGORIES, place: '{name}', fill: note.name }
  if (note.kind === 'race-not-told' && note.older !== undefined)
    return { text: NOTE_RACE_NOT_TOLD_OLDER, place: '{name}', fill: note.name, second: { place: '{older}', fill: note.older } }
  if (note.kind === 'name-tie-list' && note.listed !== undefined)
    return { text: NOTE_NAME_TIE_LIST_SPELLED, place: '{name}', fill: note.name, second: { place: '{listed}', fill: note.listed } }
  if (note.kind === 'name-tie-book-list' && note.listed !== undefined)
    // eslint-disable-next-line max-len
    return { text: NOTE_NAME_TIE_BOOK_LIST_SPELLED, place: '{name}', fill: note.name, second: { place: '{earlier}', fill: note.earlier }, third: { place: '{listed}', fill: note.listed } }
  if (note.kind === 'name-tie-catalogue-plate' && note.under !== undefined)
    return { text: NOTE_NAME_TIE_CATALOGUE_PLATE_BOOKS, place: '{name}', fill: note.name, second: { place: '{under}', fill: note.under } }
  if (note.kind === 'name-tie-catalogue-plate' && note.card !== undefined && note.volume !== undefined)
    // eslint-disable-next-line max-len
    return { text: NOTE_NAME_TIE_CATALOGUE_PLATE_VOLUME, place: '{name}', fill: note.name, second: { place: '{card}', fill: note.card }, third: { place: '{volume}', fill: note.volume } }
  if (note.kind === 'name-tie-catalogue-plate' && note.card !== undefined)
    return { text: NOTE_NAME_TIE_CATALOGUE_PLATE_LETTERED, place: '{name}', fill: note.name, second: { place: '{card}', fill: note.card } }
  if (note.kind === 'one-figure-of-several' && note.legend !== undefined) {
    // eslint-disable-next-line max-len
    return { text: NOTE_ONE_FIGURE_OF_SEVERAL_LEGEND, place: '{figure}', fill: note.figure, second: { place: '{figures}', fill: note.figures }, third: { place: '{legend}', fill: note.legend } }
  }
  if (note.kind === 'name-tie-book-other-file' && 'number' in note) {
    const places = { place: '{number}', fill: note.number, second: { place: '{book}', fill: note.book } }
    return note.older === undefined ? { text: NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER, ...places }
      : { text: NOTE_NAME_TIE_BOOK_OTHER_FILE_NUMBER_SPELLED, ...places, third: { place: '{older}', fill: note.older } }
  }
  if (note.kind === 'name-tie-book-other-file' && note.older !== undefined)
    // eslint-disable-next-line max-len
    return { text: NOTE_NAME_TIE_BOOK_OTHER_FILE_SPELLED, place: '{name}', fill: note.name, second: { place: '{book}', fill: note.book }, third: { place: '{older}', fill: note.older } }
  if (note.kind === 'name-then-wider' && note.drawn !== undefined)
    // eslint-disable-next-line max-len
    return { text: NOTE_NAME_THEN_WIDER_DRAWN, place: '{name}', fill: note.name, second: { place: '{split}', fill: note.split }, third: { place: '{drawn}', fill: note.drawn } }
  if (note.kind === 'name-tie-category' && note.title !== undefined)
    return { text: NOTE_NAME_TIE_CATEGORY_TITLE, place: '{name}', fill: note.name, second: { place: '{title}', fill: note.title } }
  if (note.kind === 'sex-not-told' && note.by !== undefined)
    return { text: NOTE_SEX_NOT_TOLD_BOOK }
  if (note.kind === 'name-tie-book' && note.under !== undefined)
    return { text: NOTE_NAME_TIE_BOOK_UNDER, place: '{name}', fill: note.name, second: { place: '{under}', fill: note.under } }
  if (note.kind === 'name-tie-book' && note.english !== undefined)
    return { text: NOTE_NAME_TIE_BOOK_ENGLISH, place: '{name}', fill: note.name, second: { place: '{english}', fill: note.english } }
  if (note.kind === 'name-tie-book' && note.index)
    return { text: NOTE_NAME_TIE_BOOK_INDEX, place: '{name}', fill: note.name }
  if (note.kind === 'signature-in-doubt' && note.as === 'pieces')
    return { text: NOTE_SIGNATURE_IN_DOUBT_PIECES, place: '{where}', fill: note.where }
  if (note.kind === 'signature-in-doubt' && note.as === 'differ')
    return { text: NOTE_SIGNATURE_IN_DOUBT_DIFFER, place: '{where}', fill: note.where }
  if (note.kind === 'signature-in-doubt' && note.as === 'word')
    return { text: NOTE_SIGNATURE_IN_DOUBT_WORD, place: '{where}', fill: note.where }
  if (note.kind === 'name-word-unsure' && note.which === 'second')
    return { text: NOTE_NAME_WORD_UNSURE_SECOND, place: '{word}', fill: note.word }
  if (note.kind === 'maker-years-by-name' && note.by === 'signature')
    return { text: NOTE_MAKER_YEARS_BY_SIGNATURE, place: '{name}', fill: note.name, second: { place: '{called}', fill: note.called } }
  if (note.kind === 'race-not-told' && note.lettered === 'race')
    return { text: NOTE_RACE_NOT_TOLD_LETTERED, place: '{name}', fill: note.name }
  if (note.kind === 'maker-or-direction' && note.assistant)
    return { text: NOTE_MAKER_OR_DIRECTION_ASSISTANT, place: '{maker}', fill: note.maker }
  if (note.kind === 'which-figure' && note.by === 'page')
    return { text: NOTE_WHICH_FIGURE_PAGE, place: '{figure}', fill: note.figure }
  if (note.kind === 'which-figure' && note.by === 'names')
    // eslint-disable-next-line max-len
    return { text: NOTE_WHICH_FIGURE_NAMES, place: '{figure}', fill: note.figure, second: { place: '{birds}', fill: note.birds }, third: { place: '{kinds}', fill: note.kinds } }
  switch (note.kind) {
    case 'another-bird': return { text: NOTE_ANOTHER_BIRD, place: '{bird}', fill: note.bird }
    case 'scan-cuts-figure': return { text: NOTE_SCAN_CUTS_FIGURE, place: '{part}', fill: note.part }
    case 'sex-from-plumage': return { text: NOTE_SEX_FROM_PLUMAGE }
    case 'sex-not-told': return { text: NOTE_SEX_NOT_TOLD }
    case 'maker-unsure': return { text: NOTE_MAKER_UNSURE, place: '{role}', fill: note.role }
    case 'maker-line-unread': return { text: NOTE_MAKER_LINE_UNREAD, place: '{role}', fill: note.role }
    case 'name-tie-list': return { text: NOTE_NAME_TIE_LIST, place: '{name}', fill: note.name }
    case 'name-tie-page': return { text: NOTE_NAME_TIE_PAGE, place: '{name}', fill: note.name }
    case 'name-tie-category': return { text: NOTE_NAME_TIE_CATEGORY, place: '{name}', fill: note.name }
    case 'name-tie-book': return { text: NOTE_NAME_TIE_BOOK, place: '{name}', fill: note.name }
    case 'name-tie-unlettered': return { text: NOTE_NAME_TIE_UNLETTERED, place: '{name}', fill: note.name }
    case 'name-tie-older': return { text: NOTE_NAME_TIE_OLDER, place: '{older}', fill: note.older }
    case 'maker-not-lettered': return { text: NOTE_MAKER_NOT_LETTERED, place: '{role}', fill: note.role }
    case 'picture-of-a-painting': return { text: NOTE_PICTURE_OF_A_PAINTING }
    case 'year-of-the-work': return { text: NOTE_YEAR_OF_THE_WORK, place: '{of}', fill: note.of }
    case 'two-years-on-page': return { text: NOTE_TWO_YEARS_ON_PAGE, place: '{other}', fill: note.other }
    case 'name-tie-page-name': return { text: NOTE_NAME_TIE_PAGE_NAME, place: '{name}', fill: note.name }
    // eslint-disable-next-line max-len
    case 'name-tie-other-file': return { text: NOTE_NAME_TIE_OTHER_FILE, place: '{name}', fill: note.name, second: { place: '{names}', fill: note.gives.join(', ') } }
    // eslint-disable-next-line max-len
    case 'maker-lettered-not-named': return { text: NOTE_MAKER_LETTERED_NOT_NAMED, place: '{line}', fill: note.line, second: { place: '{did}', fill: note.did } }
    case 'race-not-told': return { text: NOTE_RACE_NOT_TOLD, place: '{name}', fill: note.name }
    // eslint-disable-next-line max-len
    case 'name-tie-book-other-file': return { text: NOTE_NAME_TIE_BOOK_OTHER_FILE, place: '{name}', fill: note.name, second: { place: '{book}', fill: note.book } }
    case 'age-from-plumage': return { text: NOTE_AGE_FROM_PLUMAGE }
    case 'name-word-unsure': return { text: NOTE_NAME_WORD_UNSURE, place: '{word}', fill: note.word }
    // eslint-disable-next-line max-len
    case 'name-tie-other-book': return { text: NOTE_NAME_TIE_OTHER_BOOK, place: '{name}', fill: note.name, second: { place: '{older}', fill: note.older } }
    // eslint-disable-next-line max-len
    case 'name-tie-pieces': return { text: NOTE_NAME_TIE_PIECES, place: '{pieces}', fill: note.pieces, second: { place: '{source}', fill: note.source } }
    case 'maker-from-other-file': return { text: NOTE_MAKER_FROM_OTHER_FILE, place: '{source}', fill: note.source }
    // eslint-disable-next-line max-len
    case 'name-tie-book-list': return { text: NOTE_NAME_TIE_BOOK_LIST, place: '{name}', fill: note.name, second: { place: '{earlier}', fill: note.earlier } }
    // eslint-disable-next-line max-len
    case 'maker-years-by-name': return { text: NOTE_MAKER_YEARS_BY_NAME, place: '{name}', fill: note.name, second: { place: '{did}', fill: note.did } }
    case 'drawer-not-lettered': return { text: NOTE_DRAWER_NOT_LETTERED, place: '{did}', fill: note.did }
    case 'name-tie-inferred': return { text: NOTE_NAME_TIE_INFERRED, place: '{name}', fill: note.name }
    case 'initials-not-read': return { text: NOTE_INITIALS_NOT_READ, place: '{where}', fill: note.where }
    case 'name-tie-other-file-category': return { text: NOTE_NAME_TIE_OTHER_FILE_CATEGORY, place: '{name}', fill: note.name }
    case 'year-with-file-time': return { text: NOTE_YEAR_WITH_FILE_TIME }
    case 'file-data-software': return { text: NOTE_FILE_DATA_SOFTWARE, place: '{rows}', fill: note.rows }
    // eslint-disable-next-line max-len
    case 'name-tie-catalogue': return { text: NOTE_NAME_TIE_CATALOGUE, place: '{name}', fill: note.name, second: { place: '{first}', fill: note.first }, third: { place: '{other}', fill: note.other } }
    // eslint-disable-next-line max-len
    case 'year-in-a-span': return { text: NOTE_YEAR_IN_A_SPAN, place: '{from}', fill: note.from, second: { place: '{to}', fill: note.to }, third: { place: '{who}', fill: note.who } }
    case 'maker-by-signature': return { text: NOTE_MAKER_BY_SIGNATURE, place: '{name}', fill: note.name }
    case 'dedication-beside-ground': return { text: NOTE_DEDICATION_BESIDE_GROUND, place: '{holder}', fill: note.holder }
    // eslint-disable-next-line max-len
    case 'licence-version-described': return { text: NOTE_LICENCE_VERSION_DESCRIBED, place: '{stated}', fill: note.stated, second: { place: '{described}', fill: note.described } }
    case 'maker-lines-in-doubt': return { text: NOTE_MAKER_LINES_IN_DOUBT, place: '{did}', fill: note.did }
    case 'maker-by-page-lines-unread': return { text: NOTE_MAKER_BY_PAGE_LINES_UNREAD, place: '{did}', fill: note.did }
    case 'year-plate-or-volume': return { text: NOTE_YEAR_PLATE_OR_VOLUME }
    // eslint-disable-next-line max-len
    case 'one-figure-of-several': return { text: NOTE_ONE_FIGURE_OF_SEVERAL, place: '{figure}', fill: note.figure, second: { place: '{figures}', fill: note.figures } }
    // eslint-disable-next-line max-len
    case 'author-not-credited': return { text: NOTE_AUTHOR_NOT_CREDITED, place: '{author}', fill: note.author, second: { place: '{called}', fill: note.called } }
    case 'which-figure': return { text: NOTE_WHICH_FIGURE, place: '{figure}', fill: note.figure }
    case 'maker-or-direction': return { text: NOTE_MAKER_OR_DIRECTION, place: '{maker}', fill: note.maker }
    // eslint-disable-next-line max-len
    case 'other-kind-left-out': return { text: NOTE_OTHER_KIND_LEFT_OUT, place: '{title}', fill: note.title, second: { place: '{other}', fill: note.other } }
    case 'part-of-work-not-named': return { text: NOTE_PART_OF_WORK_NOT_NAMED }
    case 'ages-not-told': return { text: NOTE_AGES_NOT_TOLD }
    case 'volume-margins-cropped': return { text: NOTE_VOLUME_MARGINS_CROPPED, place: '{says}', fill: note.says }
    case 'maker-not-a-person': return { text: NOTE_MAKER_NOT_A_PERSON }
    case 'date-of-the-album': return { text: NOTE_DATE_OF_THE_ALBUM }
    // eslint-disable-next-line max-len
    case 'name-tie-catalogue-plate': return { text: NOTE_NAME_TIE_CATALOGUE_PLATE, place: '{name}', fill: note.name, second: { place: '{first}', fill: note.first } }
    // eslint-disable-next-line max-len
    case 'printed-name-cut-off': return { text: NOTE_PRINTED_NAME_CUT_OFF, place: '{heading}', fill: note.heading, second: { place: '{says}', fill: note.says }, third: { place: '{plate}', fill: note.plate } }
    case 'maker-line-cut-off': return { text: NOTE_MAKER_LINE_CUT_OFF }
    case 'stone-by-a-firm': return { text: NOTE_STONE_BY_A_FIRM, place: '{firm}', fill: note.firm }
    // eslint-disable-next-line max-len
    case 'name-tie-figure-number': return { text: NOTE_NAME_TIE_FIGURE_NUMBER, place: '{page}', fill: note.page, second: { place: '{number}', fill: note.number }, third: { place: '{race}', fill: note.race } }
    case 'maker-by-title-words': return { text: NOTE_MAKER_BY_TITLE_WORDS }
    case 'year-by-the-works-category': return { text: NOTE_YEAR_BY_THE_WORKS_CATEGORY }
    // eslint-disable-next-line max-len
    case 'file-data-terms-of-use': return { text: NOTE_FILE_DATA_TERMS_OF_USE, place: '{library}', fill: note.library, second: { place: '{under}', fill: note.under } }
    case 'maker-initial-unsure': return { text: NOTE_MAKER_INITIAL_UNSURE }
    case 'no-known-restrictions': return { text: NOTE_NO_KNOWN_RESTRICTIONS }
    case 'signature-in-doubt': return { text: NOTE_SIGNATURE_IN_DOUBT, place: '{where}', fill: note.where }
    case 'copyright-line-in-print': return { text: NOTE_COPYRIGHT_LINE_IN_PRINT }
    case 'firm-lettered-alone': return { text: NOTE_FIRM_LETTERED_ALONE, place: '{firm}', fill: note.firm }
    case 'sex-by-book-entry': return { text: NOTE_SEX_BY_BOOK_ENTRY, place: '{name}', fill: note.name }
    // eslint-disable-next-line max-len
    case 'record-rights-fields': return { text: NOTE_RECORD_RIGHTS_FIELDS, place: '{date}', fill: note.date, second: { place: '{region}', fill: note.region } }
    // eslint-disable-next-line max-len
    case 'author-no-maker': return { text: NOTE_AUTHOR_NO_MAKER, place: '{years}', fill: note.years, second: { place: '{after}', fill: note.after } }
    // eslint-disable-next-line max-len
    case 'english-name-ties': return { text: NOTE_ENGLISH_NAME_TIES, place: '{name}', fill: note.name, second: { place: '{latin}', fill: note.latin } }
    case 'colourist-not-told': return { text: NOTE_COLOURIST_NOT_TOLD }
    case 'name-tie-account': return { text: NOTE_NAME_TIE_ACCOUNT, place: '{name}', fill: note.name }
    // eslint-disable-next-line max-len
    case 'source-scan-licence': return { text: NOTE_SOURCE_SCAN_LICENCE, place: '{licence}', fill: note.licence, second: { place: '{library}', fill: note.library } }
    // eslint-disable-next-line max-len
    case 'second-line-not-read': return { text: NOTE_SECOND_LINE_NOT_READ, place: '{line}', fill: note.line, second: { place: '{where}', fill: note.where } }
    case 'second-figure-not-named': return { text: NOTE_SECOND_FIGURE_NOT_NAMED, place: '{where}', fill: note.where }
    case 'sex-sign-not-quoted': return { text: NOTE_SEX_SIGN_NOT_QUOTED, place: '{where}', fill: note.where }
    case 'file-put-back': return { text: NOTE_FILE_PUT_BACK, place: '{versions}', fill: note.versions }
    case 'lettering-not-quoted': return { text: NOTE_LETTERING_NOT_QUOTED }
    case 'figure-by-page-note': return { text: NOTE_FIGURE_BY_PAGE_NOTE, place: '{figure}', fill: note.figure }
    case 'sex-and-age-not-said': return { text: NOTE_SEX_AND_AGE_NOT_SAID }
    // eslint-disable-next-line max-len
    case 'name-tie-species-file': return { text: NOTE_NAME_TIE_SPECIES_FILE, place: '{lettered}', fill: note.lettered, second: { place: '{filed}', fill: note.filed }, third: { place: '{says}', fill: note.says } }
    // eslint-disable-next-line max-len
    case 'english-name-lettered': return { text: NOTE_ENGLISH_NAME_LETTERED, place: '{name}', fill: note.name, second: { place: '{latin}', fill: note.latin } }
    case 'year-by-library-record': return { text: NOTE_YEAR_BY_LIBRARY_RECORD, place: '{doubted}', fill: note.doubted }
    // eslint-disable-next-line max-len
    case 'name-then-wider': return { text: NOTE_NAME_THEN_WIDER, place: '{name}', fill: note.name, second: { place: '{split}', fill: note.split } }
    case 'colourists-not-named': return { text: NOTE_COLOURISTS_NOT_NAMED, place: '{group}', fill: note.group }
    default: return null
  }
}

/**
 * What the credit of a plate says where the larger picture of the plate was enlarged by an
 * upscaler: a key of the `Other` translation sheet. Under the page's plate it is said where that
 * picture is the one drawn, and in the credits list for every such plate.
 */
export const UPSCALED = 'Upscaled for Wingsearch'

/** "John Gould · The Birds of Europe · 1837": names, titles and years, so the same in every language. */
export const creditLine = (credit: PlateCredit): string =>
  [credit.artist, credit.work, credit.year].filter(Boolean).join(' · ')

/**
 * What follows "Scan:" where the scan's page names who made the scan, in English: a key of the
 * `Other` translation sheet. The two names go where the braces are, in the order a language wants.
 */
export const SCAN_VIA = phrase('{institution}, via {source}')

/**
 * The words around the source's name in that line, which is a link and so cannot be part of a
 * text: "Biodiversity Heritage Library, via " before it and whatever a language has after it.
 * A translation that has lost one of the two places is not used: the line would lose a name.
 */
export const scanWords = (credit: Pick<PlateCredit, 'scan'>, translated: string): [string, string] => {
  const whole = (text: string) => text.split('{source}').length === 2 && text.split('{institution}').length === 2
  const [before, after] = (whole(translated) ? translated : SCAN_VIA).split('{source}')
  return [before.replace('{institution}', credit.scan), after.replace('{institution}', credit.scan)]
}

/**
 * The line of a picture that is under a licence that asks for credit, in English: four keys of the
 * `Other` translation sheet, for a scan and for a person's own picture, each without a title and
 * with the title its page gives it. The line names the licence, whose name is the link to its
 * text, and whom the licence asks to be named, and says what this site changed: every picture was
 * cut to the card, and what was done after the cut follows in the same brackets. The same line
 * stands under a card's plate and in the list of all credits.
 */
export const LICENCE_LINES = {
  scan: {
    plain: phrase('Adapted ({what}) from a scan by {author} under {licence}.'),
    titled: phrase('Adapted ({what}) from "{title}", a scan by {author}, under {licence}.'),
  },
  picture: {
    plain: phrase('Adapted ({what}) from a picture by {author} under {licence}.'),
    titled: phrase('Adapted ({what}) from "{title}", a picture by {author}, under {licence}.'),
  },
}

/** What was done to every picture of the pack, the first thing in the brackets of that line: a key of the sheet. */
export const CUT_TO_THE_CARD = phrase('cut to the card')

/**
 * What follows that line where the licence is a ShareAlike one: the licence under which this site
 * offers its own, changed picture, whose name is the link to that licence's text. It is named, and
 * never called "the same licence": the picture of a source under an older version goes out under
 * the newest.
 */
export const OFFERED_UNDER = phrase('This adapted picture is offered under {licence}.')

/** "CC BY 2.0": the words of the link to the licence's text. */
export const licenceName = (licence: Pick<PlateLicence, 'name' | 'version'>): string => `${licence.name} ${licence.version}`

/** The key of the line for a licence: by whose work it is of, and by whether its page gives a title. */
export const licenceKey = (licence: PlateLicence): string =>
  LICENCE_LINES[licence.of === 'picture' ? 'picture' : 'scan'][licence.title ? 'titled' : 'plain']

/**
 * Everything this site changed in a licensed picture, as the brackets of its line say it, in the
 * order it was done: "cut to the card", a painted scene that the cut left out, and what was done
 * after the cut, in the tool's fixed words and order. The import writes the same words into the
 * list of ShareAlike files (`changed_words()` in scripts/plates/import-plates.py).
 */
export const changedWords = (credit: Pick<PlateCredit, 'edited' | 'scene'>, words: (text: string) => string): string =>
  [CUT_TO_THE_CARD, ...(credit.scene && SCENE_CHANGED[credit.scene] ? [SCENE_CHANGED[credit.scene]] : []), ...credit.edited ?? []]
    .map(word => words(word)).join(', ')

/** The words of a licence's line around its links, which cannot be part of a text. */
export interface LicenceWords {
  /** Up to the name of the licence, which is the link to its text */
  before: string
  /** After that name: the rest of the sentence, the copyright notice, and the next sentence up to the offered licence's name */
  after: string
  /** After the name of the offered licence, which is a link too; nothing for a licence without ShareAlike */
  end: string
}

/**
 * The words of a licensed picture's line around the two names that are links: the licence's, and
 * for a ShareAlike licence the name of the licence this site's picture is offered under. `words`
 * is the translation. One that has lost a place is not used: the credit a licence asks for would
 * be short of a name, of the title or of what was changed.
 */
export const licenceWords = (credit: Pick<PlateCredit, 'licence' | 'edited' | 'scene'>, words: (text: string) => string): LicenceWords => {
  const licence = credit.licence
  const key = licenceKey(licence)
  const places = ['{licence}', '{author}', '{what}', ...(licence.title ? ['{title}'] : [])]
  const whole = (text: string, needed: string[]) => needed.every(place => text.split(place).length === 2)
  const translated = words(key)
  const [before, after] = (whole(translated, places) ? translated : key).split('{licence}')
  // In one pass, and by a function: a name or a title is not a pattern ("$&" in one would otherwise
  // be read as one), and braces that stand in one are its own letters and no place of the sentence.
  const values: Record<string, string> = { what: changedWords(credit, words), title: licence.title ?? '', author: licence.author }
  const filled = (text: string) => text.replace(/\{(what|title|author)\}/g, (_, place: string) => values[place])
  // A copyright notice is the page's own words and is kept as it is written.
  const notice = licence.notice ? ` ${licence.notice}${/[.!?]$/.test(licence.notice) ? '' : '.'}` : ''
  if (!licence.offered)
    return { before: filled(before), after: filled(after) + notice, end: '' }
  const offered = words(OFFERED_UNDER)
  const [lead, end] = (whole(offered, ['{licence}']) ? offered : OFFERED_UNDER).split('{licence}')
  return { before: filled(before), after: `${filled(after)}${notice} ${lead}`, end }
}

/**
 * The line of a plate that this site edited after it was cut to the card, in English: a key of the
 * `Other` translation sheet. What was done goes where the braces are.
 */
export const EDITED_LINE = 'Edited for Wingsearch: {what}'

/**
 * What can have been done, in the tool's fixed words and its order: each a key of the `Other`
 * translation sheet. The import writes them into a plate's credit from the operations of its
 * record, and `test/plate-style.test.mjs` holds this list to the tool's and the import's.
 */
export const EDITED_WORDS = ['recut', 'frame removed', 'background removed', 'edges softened']

/**
 * "Edited for Wingsearch: background removed, edges softened", in the reader's language, under a
 * card's plate and in the list of all credits; nothing for a plate that was not edited. `words` is
 * the translation; a line that has lost the place of what was done is not used, because the credit
 * would then say that a plate was edited and not how.
 */
export const editedLine = (credit: Pick<PlateCredit, 'edited' | 'licence'>, words: (text: string) => string): string => {
  // What was done to a picture under a licence is said in the licence's line, once.
  if (!credit.edited?.length || credit.licence)
    return ''
  const translated = words(EDITED_LINE)
  const what = credit.edited.map(word => words(word)).join(', ')
  // A function, because a translation is not a pattern: "$&" in one would otherwise be read as one.
  return (translated.split('{what}').length === 2 ? translated : EDITED_LINE).replace('{what}', () => what)
}

/** "(Edward Lear, 1888)" after the `artist` ground, nothing after the others. */
export const groundDetail = (credit: PlateCredit): string =>
  credit.ground === 'artist' && credit.last ? ` (${credit.last}, ${credit.died})` : ''

/**
 * What fills the places of the line about a plate's ground. Only the line of `died-by-1955` has
 * places: who died last of those who painted or drew the plate, the year of that death, and the
 * year, or the span of years, in which the plate was published, as the credit's first line has it.
 */
export const groundFill = (credit: PlateCredit): { [name: string]: string | number } | undefined =>
  credit.ground === 'died-by-1955' ? { artist: credit.last ?? '', died: credit.died ?? '', year: credit.year } : undefined

/** Whether a translation of a ground's line has each place of that line exactly once; so has every line without places. */
const groundWhole = (credit: PlateCredit, translated: string): boolean =>
  Object.keys(groundFill(credit) ?? {}).every(place => translated.split(`{${place}}`).length === 2)

/**
 * The line about a plate's ground, in the reader's language, with what follows it (`groundDetail()`),
 * under a card's plate and in the list of all credits; nothing for a plate that rests on its licence
 * alone. `words` is the translation. The line of `died-by-1955` has three places, and a translation
 * that has lost one of them is not used: the credit would then leave out the name or a year that
 * the ground rests on.
 */
export const groundLine = (credit: PlateCredit, words: (text: string) => string): string => {
  const key = groundKey(credit)
  if (!key)
    return ''
  const fill = groundFill(credit) ?? {}
  const translated = words(key)
  // A function, because a name is not a pattern: "$&" in one would otherwise be read as one.
  return (groundWhole(credit, translated) ? translated : key)
    .replace(/\{(\w+)\}/g, (place, name: string) => name in fill ? String(fill[name]) : place) + groundDetail(credit)
}

/**
 * Whether that line is English inside another language, for the element that shows it: the language
 * has no row for it (`inEnglish`, the lookup's own answer), or its translation lost a place and was
 * not used.
 */
export const groundInEnglish = (credit: PlateCredit, words: (text: string) => string, inEnglish: (text: string) => boolean): boolean => {
  const key = groundKey(credit)
  return !!key && (inEnglish(key) || !groundWhole(credit, words(key)))
}

/**
 * The sentences that follow a plate's ground, in the reader's language: "Louis Agassiz Fuertes
 * died in 1927." beside a ground that rests on a year, and what the source's record of the book
 * says about rights where it gives no statement of them: nothing, or a copyright notice of long
 * ago; then that the book's name for the bird was first given to another bird, which name the
 * plate itself prints, that the plate shows the female, and last the sentences of the credit's
 * notes, which say what is not known. None for most plates. `words` is the translation; one that
 * has lost the place of a name or of a year is not used, because the sentence would lose it.
 */
export const groundFacts = (credit: PlateCredit, words: (text: string) => string): string[] => {
  const facts: string[] = []
  // The lines of `artist` and of `died-by-1955` name the one who died last themselves.
  if (credit.ground !== 'artist' && credit.ground !== 'died-by-1955' && credit.last && credit.died) {
    const translated = words(ARTIST_DIED)
    const whole = translated.split('{artist}').length === 2 && translated.split('{year}').length === 2
    facts.push((whole ? translated : ARTIST_DIED).replace('{artist}', credit.last).replace('{year}', String(credit.died)))
  }
  if (credit.rights === 'none')
    facts.push(words(RIGHTS_NONE))
  if (credit.rights === 'notice' && credit.noticeYear) {
    const translated = words(RIGHTS_NOTICE)
    facts.push((translated.split('{year}').length === 2 ? translated : RIGHTS_NOTICE).replace('{year}', String(credit.noticeYear)))
  }
  if (credit.nameOfAnother) {
    const translated = words(NAME_OF_ANOTHER)
    // A function, because a name is not a pattern: "$&" in one would otherwise be read as one.
    facts.push((translated.split('{name}').length === 2 ? translated : NAME_OF_ANOTHER).replace('{name}', () => credit.nameOfAnother))
  }
  if (credit.printedName) {
    const translated = words(PRINTED_NAME)
    facts.push((translated.split('{name}').length === 2 ? translated : PRINTED_NAME).replace('{name}', () => credit.printedName))
  }
  if (credit.shows === 'female')
    facts.push(words(SHOWS_FEMALE))
  // What is not known of the plate, last and in the record's order. A translation that has lost
  // the place of what the note gives is not used: the sentence would lose it.
  for (const note of credit.notes ?? []) {
    const sentence = noteSentence(note)
    if (!sentence)
      continue
    const translated = words(sentence.text)
    if (!sentence.place)
      facts.push(translated)
    else if (!sentence.second)
      facts.push((translated.split(sentence.place).length === 2 ? translated : sentence.text).replace(sentence.place, () => sentence.fill))
    else {
      // Two places, or three: a translation is used only where it has each of them once.
      const more = sentence.third ? [sentence.second, sentence.third] : [sentence.second]
      const whole = [sentence.place, ...more.map(next => next.place)].every(place => translated.split(place).length === 2)
      facts.push(more.reduce((text, next) => text.replace(next.place, () => next.fill),
        (whole ? translated : sentence.text).replace(sentence.place, () => sentence.fill)))
    }
  }
  return facts
}

/** One of those sentences as a template shows it: its words, and whether they are English inside another language. */
export interface GroundFact {
  words: string
  english: boolean
}

/**
 * `groundFacts()` for a template, which marks what is English inside another language. In another
 * language (`elsewhere`) a sentence is English where it came out as the English one: the language
 * has no row for it, or its translation lost a place and was not used.
 */
export const shownGroundFacts = (credit: PlateCredit, words: (text: string) => string, elsewhere: boolean): GroundFact[] => {
  const english = groundFacts(credit, text => text)
  return groundFacts(credit, words).map((sentence, at) => ({ words: sentence, english: elsewhere && sentence === english[at] }))
}

/**
 * Whether a line of a credit is English inside another language (`elsewhere`), for the element that
 * shows it: the line came out as the English one, because the language has no row for it or its
 * translation lost a place and was not used. A line of which a language has one part and not
 * another is marked as neither.
 */
export const sceneInEnglish = (
  credit: Pick<PlateCredit, 'scene' | 'licence'>, words: (text: string) => string, elsewhere: boolean,
): boolean =>
  elsewhere && !!sceneWords(credit, words) && sceneWords(credit, words) === sceneWords(credit, text => text)

export const licenceInEnglish = (
  credit: Pick<PlateCredit, 'licence' | 'edited' | 'scene'>, words: (text: string) => string, elsewhere: boolean,
): boolean => {
  const said = (lookup: (text: string) => string) => Object.values(licenceWords(credit, lookup)).join('|')
  return elsewhere && !!credit.licence && said(words) === said(text => text)
}

export const editedInEnglish = (
  credit: Pick<PlateCredit, 'edited' | 'licence'>, words: (text: string) => string, elsewhere: boolean,
): boolean => elsewhere && !!editedLine(credit, words) && editedLine(credit, words) === editedLine(credit, text => text)

/**
 * The credits of the historical plates. Like the species links the file is not in the bundle: it
 * is fetched the first time something shows a credit, which is a card's page that shows its plate
 * or the credits list, and kept for the session.
 */
@Injectable({ providedIn: 'root' })
export class PlatesService {
  private http = inject(HttpClient)
  private pack = inject(PLATE_PACK)

  private file: Observable<PlateCredits> | null = null

  /** Every credit, by card id. */
  credits(): Observable<PlateCredits> {
    if (!this.file)
      this.file = this.http.get<{ plates: PlateCredits }>(this.pack.credits).pipe(
        map(file => file?.plates ?? {}),
        // Without the credits there is no plate and no list. Forgetting the failure lets the next card ask again.
        catchError(() => {
          this.file = null
          return of({} as PlateCredits)
        }),
        shareReplay(1),
      )
    return this.file
  }
}
