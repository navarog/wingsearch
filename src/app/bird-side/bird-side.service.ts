import { DOCUMENT } from '@angular/common'
import { HttpClient } from '@angular/common/http'
import { Injectable, InjectionToken, Injector, inject } from '@angular/core'
import { Observable, forkJoin, of, race, timer } from 'rxjs'
import { catchError, map, shareReplay } from 'rxjs/operators'
import Index from '../../assets/data/bird-side/index.json'
import { BirdTexts, TEXTS_WITHIN } from './bird-texts.service'

/**
 * The part about the bird itself at the end of a card's page, as `scripts/bird-side/take-in.py` writes
 * it into `assets/data/bird-side/<bird>.json`: the markup of a page that was made, read and passed
 * where its sources are. Nothing here, and nothing in the component, knows a word of a bird.
 */
export interface BirdSide {
  /** The bird's scientific name. */
  bird: string
  /** The name of the bird's files. */
  slug: string
  /** The classes of the style sheets that only some pages have. */
  sheets: string[]
  /**
   * The site's own words in the part, as the page has them: the ones that go through the translation.
   * Every other text of a part is the bird's own page, and English here: a language's translations
   * of those texts are a file of their own (`BirdTexts`).
   */
  labels: string[]
  /** The part: ten sections, from "The bird" to the sources. */
  part: string
  /** The boxes behind the small "i" of the statements, one after the other. */
  boxes: string
}

/**
 * Which birds have the part: their scientific names, each with the name of its file. The card ids
 * are positions in the card list and move when a bird is added to it; the scientific name stays.
 */
export const BIRD_SIDES = new InjectionToken<Record<string, string>>('the birds that have a bird side', {
  providedIn: 'root',
  factory: () => Index.birds,
})

/** The part's own style sheet, a file made with the pages. */
export const PART_SHEET = 'assets/bird-side/part.css'
/** The map base: the lands of the world with their coast, one file for every bird. */
export const MAP_BASE = 'assets/bird-side/map-base.svg'

/**
 * Puts the part's style sheet into the document, once, and says when it is there. A token, so that a
 * spec can stand in for it: the spec's page has no such file to load.
 */
export const PART_SHEET_LOADER = new InjectionToken<() => Observable<boolean>>('how the bird side’s style sheet is loaded', {
  providedIn: 'root',
  factory: () => {
    const document = inject(DOCUMENT)
    return () => new Observable<boolean>(done => {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = PART_SHEET
      link.addEventListener('load', () => { done.next(true); done.complete() })
      // A sheet that did not arrive is taken out again, so that the next page can ask anew.
      link.addEventListener('error', () => { link.remove(); done.next(false); done.complete() })
      document.head.appendChild(link)
    })
  },
})

/**
 * The part about the bird of a card's page. The list of the birds that have one is part of the bundle
 * (a name and a file name each), so for every other bird the answer is `null` at once and nothing is
 * asked for. A bird's own file is fetched when its page is opened, and with the first of them the
 * part's style sheet; the map base when a map comes near the screen. Each is kept for the session.
 *
 * In a language that has texts of the bird's part, the bird's texts in that language are asked for
 * with its file (`BirdTexts`), and the part is handed out once they have answered: it is first drawn
 * in the language, and not in English and then again. Without them the part is the English part, and
 * it is that, too, when they have not answered `TEXTS_WITHIN` after they were asked for: the part is
 * then drawn in English, and its texts change where they stand when the file comes.
 */
@Injectable({ providedIn: 'root' })
export class BirdSideService {
  private http = inject(HttpClient)
  private birds = inject(BIRD_SIDES)
  private loadSheet = inject(PART_SHEET_LOADER)
  // Asked for when a part is: a map of recorded sightings needs the style sheet and no language.
  private injector = inject(Injector)
  private asked = new Map<string, Observable<BirdSide | null>>()
  private sheet$: Observable<boolean> | null = null
  private base$: Observable<string | null> | null = null

  has(scientificName: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.birds, scientificName)
  }

  /**
   * The part of the bird with this scientific name, or `null`: for a bird without one, and when its
   * file or the style sheet cannot be had. A part is never handed out without its sheet: it would be
   * drawn as bare text, and laid out anew when the sheet came.
   */
  sideOf(scientificName: string): Observable<BirdSide | null> {
    if (!this.has(scientificName))
      return of(null)
    let side = this.asked.get(scientificName)
    if (!side) {
      const file = this.http.get<BirdSide>(`assets/data/bird-side/${this.birds[scientificName]}.json`).pipe(catchError(() => of(null)))
      side = forkJoin([file, this.partSheet()]).pipe(
        map(([bird, sheet]) => {
          // A page without the part is the page as it was; the next page opened asks again.
          if (!bird || !sheet)
            this.asked.delete(scientificName)
          return bird && sheet ? bird : null
        }),
        shareReplay(1),
      )
      this.asked.set(scientificName, side)
    }
    // In English, and for a bird the language has no texts of, the answer is there at once and no clock is started.
    const texts = race(this.injector.get(BirdTexts).ask(this.birds[scientificName]), timer(TEXTS_WITHIN).pipe(map(() => null)))
    return forkJoin([side, texts]).pipe(map(([bird]) => bird))
  }

  /**
   * The part's style sheet, put into the document once: whether it is there. A map of recorded sightings
   * is set by its rules too, also on the page of a bird that has no part.
   */
  partSheet(): Observable<boolean> {
    if (!this.sheet$) {
      this.sheet$ = this.loadSheet().pipe(
        map(there => {
          if (!there)
            this.sheet$ = null
          return there
        }),
        shareReplay(1),
      )
    }
    return this.sheet$
  }

  /** The map base as it was fetched, or `null` when it cannot be had; the next map asks again. */
  mapBase(): Observable<string | null> {
    if (!this.base$) {
      this.base$ = this.http.get(MAP_BASE, { responseType: 'text' }).pipe(
        catchError(() => {
          this.base$ = null
          return of(null)
        }),
        shareReplay(1),
      )
    }
    return this.base$
  }
}
