import { HttpClient } from '@angular/common/http'
import { Injectable, InjectionToken, inject } from '@angular/core'
import { Observable, of } from 'rxjs'
import { catchError, map, shareReplay } from 'rxjs/operators'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { phrase } from '../phrase'
import { PLATES } from '../store/asset-packs'

/** Why a plate is in the public domain. `scripts/plates/import-plates.py` decides which applies. */
export type PlateGround = 'artist' | 'before-1870' | 'us-before-1929' | 'old-publication'

/** One plate's entry in `assets/data/plates.json`, keyed there by card id. */
export interface PlateCredit {
  artist: string
  /** The book or series the plate comes from, where it is known */
  work?: string
  /** A year, a span of years, or what is known instead: `c. 1800`, `before 1851`, `18th century` */
  year: string
  /** What the source is called: "Wikimedia Commons", or a library */
  source: string
  /** Who the scan comes from, where the scan's page names them: a library, a museum, or the citation one asks for */
  scan?: string
  /** The scan's own page at that source: a file page, or the leaf of a book */
  page: string
  ground: PlateGround
  /** For the `artist` ground: the artist who died last, and when */
  last?: string
  died?: number
  /** Scientific names of other species drawn on the same plate */
  also?: string[]
}

export type PlateCredits = Record<string, PlateCredit>

/** Where the plates are: which cards have one, each picture's address, and the file of credits. */
export interface PlatePack {
  /** The cards that have a plate, by id. In the bundle, so asking costs no request. */
  cards: Record<string, unknown>
  picture: (id: number) => string
  /** `{ plates: { "<id>": PlateCredit } }` */
  credits: string
}

/**
 * The plates the site has. The index is the `plates` entry of `extra-assets.json`, the pictures are
 * `assets/cards/birds-plates/<id>.webp` and the credits `assets/data/plates.json`. The specs put a
 * stand-in pack of two plates in its place.
 */
export const PLATE_PACK = new InjectionToken<PlatePack>('the plates the site has', {
  providedIn: 'root',
  factory: () => ({
    cards: (ExtraAssets as Record<string, Record<string, unknown>>)[PLATES] ?? {},
    picture: id => `assets/cards/birds-${PLATES}/${id}.webp`,
    credits: 'assets/data/plates.json',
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
}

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

/** "(Edward Lear, 1888)" after the `artist` ground, nothing after the others. */
export const groundDetail = (credit: PlateCredit): string =>
  credit.ground === 'artist' && credit.last ? ` (${credit.last}, ${credit.died})` : ''

/**
 * The credits of the historical plates. About 109 kB (9 kB gzipped), so like the species links the
 * file is not in the bundle: it is fetched the first time something shows a credit, which is a
 * card's page that shows its plate or the credits list, and kept for the session.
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
