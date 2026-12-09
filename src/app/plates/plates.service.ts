import { HttpClient } from '@angular/common/http'
import { Injectable, InjectionToken, inject } from '@angular/core'
import { Observable, of } from 'rxjs'
import { catchError, map, shareReplay } from 'rxjs/operators'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { phrase } from '../phrase'
import PlateFrames from '../page-plate/plate-frames.json'
import { PLATES } from '../store/asset-packs'

/** Why a plate is in the public domain. `scripts/plates/import-plates.py` decides which applies. */
export type PlateGround = 'artist' | 'before-1870' | 'us-before-1929' | 'old-publication' | 'printed-by-1849'

/**
 * What the cutter left out of a plate for this site besides the paper around the picture.
 * `removed`: the bird stood in a painted scene, and the scene behind it is not shown. The import
 * gives it to the plates whose record says so, and to no other. It is another thing than `edited`,
 * which is what was done to a picture after it was cut.
 */
export type PlateScene = 'removed'

/**
 * A licence that asks for credit, where the page of a plate's scan states one. The site owner
 * allows Creative Commons Attribution, with or without ShareAlike, and nothing with NC or ND;
 * `scripts/plates/import-plates.py` holds the records to that.
 */
export interface PlateLicence {
  /** Its short name and its version: "CC BY" and "2.0" */
  name: string
  version: string
  /** The address of the licence's text */
  url: string
  /** Whom the licence asks to be named, as the scan's page names them */
  author: string
  /** The licence asks that a changed picture is offered under the same licence, and the cut plate is */
  sameLicence?: boolean
}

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
  /**
   * For the `artist` ground: who died last of those who drew the plate, and when, which the line
   * about the ground names. Beside a ground that rests on a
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
}

/**
 * What the credit of a plate whose painted scene was left out says, under the artist's name and in
 * the list of all credits: keys of the `Other` translation sheet. Wingsearch is the site's name and
 * stays as it is. No other plate's credit has this line; a plate that was edited after the cut has
 * a line of its own (`EDITED_LINE`, below), after the line where its scan is from.
 */
export const SCENE_TEXT: Record<PlateScene, string> = {
  removed: 'Edited for Wingsearch: painted scene removed.',
}

/** That sentence in the reader's language, or nothing for a plate whose scene was not left out. */
export const sceneWords = (credit: Pick<PlateCredit, 'scene'>, words: (text: string) => string): string =>
  credit.scene && SCENE_TEXT[credit.scene] ? words(SCENE_TEXT[credit.scene]) : ''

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
 * The line of a plate whose scan is under a licence that asks for credit, in English: a key of the
 * `Other` translation sheet. It names the licence, whose name is the link to its text, and whom
 * the licence asks to be named, and says that the picture is not the scan as it was: every plate
 * was cut to the card. The same line stands under a card's plate and in the list of all credits.
 */
export const LICENCE_LINE = 'Adapted (cut to the card) from a scan by {author} under {licence}.'

/** What follows that line where the licence asks that a changed picture is offered under the same licence. */
export const SAME_LICENCE = 'This cut picture is offered under the same licence.'

/** "CC BY 2.0": the words of the link to the licence's text. */
export const licenceName = (licence: PlateLicence): string => `${licence.name} ${licence.version}`

/**
 * The words before and after the licence's name in that line, which is a link and so cannot be
 * part of a text. A translation that has lost the place of the licence or of the name is not
 * used: the credit a licence asks for would be short of one of them.
 */
export const licenceWords = (licence: PlateLicence, translated: string, sameLicence: string): [string, string] => {
  const whole = (text: string) => text.split('{licence}').length === 2 && text.split('{author}').length === 2
  const [before, after] = (whole(translated) ? translated : LICENCE_LINE).split('{licence}')
  // A function, because a name is not a pattern: "$&" in one would otherwise be read as one.
  const named = (text: string) => text.replace('{author}', () => licence.author)
  return [named(before), named(after) + (licence.sameLicence ? ` ${sameLicence}` : '')]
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
export const editedLine = (credit: Pick<PlateCredit, 'edited'>, words: (text: string) => string): string => {
  if (!credit.edited?.length)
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
 * The sentences that follow a plate's ground, in the reader's language: "Louis Agassiz Fuertes
 * died in 1927." beside a ground that rests on a year, and what the source's record of the book
 * says about rights where it gives no statement of them: nothing, or a copyright notice of long
 * ago; and last, that the book's name for the bird was first given to another bird. None for most
 * plates. `words` is the translation; one that has lost the place of a name or of a year is not
 * used, because the sentence would lose it.
 */
export const groundFacts = (credit: PlateCredit, words: (text: string) => string): string[] => {
  const facts: string[] = []
  if (credit.ground !== 'artist' && credit.last && credit.died) {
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
export const sceneInEnglish = (credit: Pick<PlateCredit, 'scene'>, words: (text: string) => string, elsewhere: boolean): boolean =>
  elsewhere && !!sceneWords(credit, words) && sceneWords(credit, words) === sceneWords(credit, text => text)

export const licenceInEnglish = (licence: PlateLicence, translated: string, sameLicence: string, elsewhere: boolean): boolean =>
  elsewhere &&
  licenceWords(licence, translated, sameLicence).join('{licence}') === licenceWords(licence, LICENCE_LINE, SAME_LICENCE).join('{licence}')

export const editedInEnglish = (credit: Pick<PlateCredit, 'edited'>, words: (text: string) => string, elsewhere: boolean): boolean =>
  elsewhere && !!editedLine(credit, words) && editedLine(credit, words) === editedLine(credit, text => text)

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
