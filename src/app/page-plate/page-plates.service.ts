import { HttpClient } from '@angular/common/http'
import { Injectable, InjectionToken, inject } from '@angular/core'
import { Observable, of } from 'rxjs'
import { catchError, map, shareReplay } from 'rxjs/operators'
import ExtraAssets from '../../assets/data/extra-assets.json'

/** Why a plate is in the public domain. */
export type PlateGround = 'artist' | 'before-1870' | 'us-before-1929' | 'old-publication'

/** One plate's entry in the credits file, keyed there by card id. */
export interface PlateCredit {
  artist: string
  /** The book or series the plate comes from, where it is known */
  work?: string
  /** A year, a span of years, or what is known instead: `c. 1800`, `before 1851` */
  year: string
  /** What the source is called: "Wikimedia Commons", or a library */
  source: string
  /** The scan's own page at that source: the page the picture was cut from */
  page: string
  ground: PlateGround
  /** For the `artist` ground: the artist who died last, and when */
  last?: string
  died?: number
  /** Scientific names of other species drawn on the same plate */
  also?: string[]
}

/** A card's plate: the picture and who made it. The page never shows the one without the other. */
export interface Plate {
  picture: string
  credit: PlateCredit
}

/** Where the plates are: which cards have one, each picture's address, and the file of credits. */
export interface PlatePack {
  /** The cards that have a plate, by id. In the bundle, so asking costs no request. */
  cards: Record<string, unknown>
  picture: (id: number) => string
  /** `{ plates: { "<id>": PlateCredit } }` */
  credits: string
}

/** The pack's name in `extra-assets.json`, and in the folder of its pictures. */
const PACK = 'plates'

/**
 * The plates the site has. The index is the `plates` entry of `extra-assets.json`, the pictures are
 * `assets/cards/birds-plates/<id>.webp` and the credits `assets/data/plates.json`. A build without
 * that entry has no plate for any card and never asks for the other two.
 */
export const PLATE_PACK = new InjectionToken<PlatePack>('the plates the site has', {
  providedIn: 'root',
  factory: () => ({
    cards: (ExtraAssets as Record<string, Record<string, unknown>>)[PACK] ?? {},
    picture: id => `assets/cards/birds-${PACK}/${id}.webp`,
    credits: 'assets/data/plates.json',
  }),
})

/** "John Gould · The Birds of Europe · 1837": names, titles and years, so the same in every language. */
export const creditLine = (credit: PlateCredit): string =>
  [credit.artist, credit.work, credit.year].filter(Boolean).join(' · ')

/**
 * The grounds in words. Like `Source` and `Also on the plate`, these are rows of the `Other`
 * translation sheet that come with the plates themselves: the site has no plate without them.
 */
export const GROUND_TEXT: Record<PlateGround, string> = {
  artist: 'Public domain: the artist died more than 100 years ago',
  'before-1870': 'Public domain: made before 1870, and the source states that its artist died more than 100 years ago',
  'us-before-1929': 'Public domain: published in the United States before 1929',
  'old-publication': 'Public domain: published more than 140 years ago, and the source states that its author ' +
    'died more than 70 years ago',
}

/** "(Edward Lear, 1888)" after the `artist` ground, nothing after the others. */
export const groundDetail = (credit: PlateCredit): string =>
  credit.ground === 'artist' && credit.last ? ` (${credit.last}, ${credit.died})` : ''

/**
 * Whether there is a plate for a card, and what its credit is: the one question the card's page asks.
 * The plate belongs to the page, not to the card's art, so the answer does not depend on which
 * pictures the visitor has chosen for the cards.
 */
@Injectable({ providedIn: 'root' })
export class PagePlates {
  private http = inject(HttpClient)
  private pack = inject(PLATE_PACK)

  private file: Observable<Record<string, PlateCredit>> | null = null

  /** The credits, fetched the first time a card with a plate is opened and kept for the session. */
  private credits(): Observable<Record<string, PlateCredit>> {
    if (!this.file)
      this.file = this.http.get<{ plates: Record<string, PlateCredit> }>(this.pack.credits).pipe(
        map(file => file?.plates ?? {}),
        // Without the credits there is no plate. Forgetting the failure lets the next card ask again.
        catchError(() => {
          this.file = null
          return of({})
        }),
        shareReplay(1),
      )
    return this.file
  }

  /** The card's plate with its credit, or `null`: at once for a card without one, and with no request. */
  plateOf(id: number): Observable<Plate | null> {
    if (!this.pack.cards[id])
      return of(null)
    return this.credits().pipe(
      map(credits => credits[id] ? { picture: this.pack.picture(id), credit: credits[id] } : null),
    )
  }
}
