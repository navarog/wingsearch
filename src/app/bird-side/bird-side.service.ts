import { HttpClient } from '@angular/common/http'
import { Injectable, InjectionToken, inject } from '@angular/core'
import { Observable, of } from 'rxjs'
import { catchError, shareReplay } from 'rxjs/operators'
import Index from '../../assets/data/bird-side/index.json'

// What a bird's page says about the bird itself, as `scripts/bird-side/make.mjs` writes it into
// `assets/data/bird-side/<bird>.json`. Every text a visitor is shown is one of three things, and the
// page draws nothing else: a statement, a text made from the data or the lists, or a label.

/** A label: the site's own words, a row of the translation sheets. */
export interface Label {
  label: string
}

/** A text made from the proved data or from a list: a line of the record's PAGE-TEXTS.tsv. */
export interface Text {
  mark: string
  key: string
  text: string
  /** A line of the sources: the writer, the title (set in italics) and the rest. */
  parts?: string[]
  /** A number of a ruler: where it stands, in per cent of the ruler. */
  at?: number
}

/** A statement: a line or more of the record's FACTS.tsv. */
export interface Statement {
  fact: string
  kind: 'say' | 'quote' | 'word' | 'number' | 'none'
  text: string
  /** What stands before and after the words: quotation marks, and "…" where a quotation is cut. */
  open: string
  close: string
  /** A figure, apart from its unit. */
  value?: string
  unit?: string
  /** What the box behind the small "i" shows; a statement without it has no box. */
  info?: {
    /** The passages the statement rests on: keys of `BirdSide.passages`. */
    refs: string[]
    /** What was read where nothing was found. */
    looked?: Text
    /** The first words of the statement, which name its "i" and its box. */
    of: string
  }
}

/** A number shown a second time, beside its bar. */
export interface Again {
  fact: string
  again: true
  text: string
}

export interface Passage {
  heading: boolean
  open: string
  close: string
  words: Text
  source: Text
  scan: string
  by?: Text
  of?: Text
  /** In the box of a figure: the book's own figure with its conversion, and what it measures. */
  figure?: Text
  measures?: Text
}

export interface Block {
  head: Statement
  more?: Statement
}

export interface Picture {
  /** The picture's name in the list of pictures; its file is `assets/bird-side/<figure>.webp`. */
  figure: string
  width: number
  height: number
  tall: boolean
  alt: string
  caption?: Statement
  credit: Text
  note?: Text
}

/** A bar or a line drawn by code: `width` per cent of a ruler that ends at `end`. */
export interface Bar {
  entry: string
  end: number
  width: string
}

export interface Axis {
  ticks: Text[]
  unit: Text
}

export interface BirdSide {
  bird: string
  top: { label: Label, from: Label, works: Text[], intro?: Statement }
  fun: { title: Label, picture: Picture, facts: Block[] }
  eats: {
    title: Label
    bar?: { label: Label, parts: { colour: string, bar: Bar, word: Statement, number: Statement }[] }
    shares?: { rows: { icon: string, colour: string, bar: Bar, word: Statement, number: Statement }[], axis: Axis }
    kicker?: Label
    tiles?: { icon: string, word: Statement }[]
    note?: Label
    blocks: Block[]
  }
  built: {
    title: Label
    cells: { label: Label, statement: Statement, measures?: Text }[]
    ruler: {
      rows: { as: 'bar' | 'span' | 'other', name: Label | { card: 'common' }, bar: Bar, value: Statement | Again }[]
      axis: Axis
      note: Label
    }
    lookNote?: Statement
    look: Block[]
    picture?: Picture
  }
  lives: {
    title: Label
    kicker: Label
    kinds: { kind: string, label: Label, why?: Statement, places: { word: Statement, why?: Statement }[] }[]
    meansLabel: Label
    means: Label[]
    which?: Statement
    blocks: Block[]
  }
  names: {
    title: Label
    blocks: Block[]
    listLabel: Label
    rows: { year?: Statement, yearOf?: Text, who?: Text, names: { statement: Statement, italic?: boolean }[] }[]
  }
  sources: {
    title: Label
    books: { line: Text, scan: string, scanLabel: Label, why?: Label }[]
    pictures: { label: Label, credit: Text, ground: Text, scan: string, scanLabel: Label }[]
    icons: { line: Text, collection: string, collectionLabel: Label, licence: string, licenceLabel: Label }
    notes: Label[]
  }
  box: { close: Label, from: Label, words: Label, heading: Label, scan: Label, looked: Label, measured: Label }
  passages: Record<string, Passage>
  /** The food icons the page draws: the path of each, on a square of 512. */
  icons: Record<string, string>
}

/**
 * Which birds have a bird side: their scientific names, each with the name of its file. The card ids
 * are positions in the card list and move when a bird is added to it; the scientific name stays.
 */
export const BIRD_SIDES = new InjectionToken<Record<string, string>>('the birds that have a bird side', {
  providedIn: 'root',
  factory: () => Index.birds,
})

/**
 * The bird side of a card's page. The list of the birds that have one is part of the bundle (a few
 * names), so for every other bird the answer is `null` at once and nothing is asked for. A bird's own
 * file is fetched when its page is opened and kept for the session; the service worker keeps it too,
 * under `/assets/**`, once a visit has asked for it.
 */
@Injectable({ providedIn: 'root' })
export class BirdSideService {
  private http = inject(HttpClient)
  private birds = inject(BIRD_SIDES)
  private asked = new Map<string, Observable<BirdSide | null>>()

  has(scientificName: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.birds, scientificName)
  }

  /** The bird side of the bird with this scientific name, or `null`: for a bird without one, and when its file cannot be fetched. */
  sideOf(scientificName: string): Observable<BirdSide | null> {
    if (!this.has(scientificName))
      return of(null)
    let side = this.asked.get(scientificName)
    if (!side) {
      side = this.http.get<BirdSide>(`assets/data/bird-side/${this.birds[scientificName]}.json`).pipe(
        // A page without its bird side is the page as it was; the next page opened asks again.
        catchError(() => {
          this.asked.delete(scientificName)
          return of(null)
        }),
        shareReplay(1),
      )
      this.asked.set(scientificName, side)
    }
    return side
  }
}
