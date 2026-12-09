import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, forkJoin, of, race, timer } from 'rxjs'
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators'
import { BirdSideService } from '../bird-side/bird-side.service'

/**
 * A bird's map of recorded sightings, as `scripts/bird-side/sightings/sightings_take_in.py` writes it
 * into `assets/data/bird-sightings/<bird>.json`: a piece of a page that the sightings' tool made from
 * the counts of a download, held to its record before a commit can be merged. Nothing here, and nothing
 * that draws it, knows a number of a bird.
 */
export interface BirdSightings {
  /** The bird's scientific name. */
  bird: string
  /** The name of the bird's files. */
  slug: string
  /** The site's own words in the piece: the ones that go through the translation. */
  labels: string[]
  /** The piece: the map of hexagons with its heading, its legend, its lines and its credit. */
  piece: string
}

/** Which birds have such a map: their scientific names, each with the name of its file. */
export const SIGHTINGS_LIST = 'assets/data/bird-sightings/index.json'

/**
 * How long a page waits for the answer, counted from when the request that is still out went out. It is
 * the limit a card's page has for everything it waits for; a request that has had that long holds no
 * later page.
 */
export const ANSWER_WITHIN = 3000

// What a file's name is made of: it becomes part of an address.
const A_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * The maps of recorded sightings.
 *
 * Which birds have one is a file of its own, asked for once in a visit, when the first card's page is
 * opened: it is not in the bundle, so the page a visit starts with is no heavier for it, and it changes
 * with a download and not with the site's code. A bird's own file is asked for when its page is opened.
 * A bird has the view exactly when the list names it: the rule that decides it (how many hexagons a map
 * needs) is the tool's, and no number of it is known here.
 *
 * A map is never handed out without the style sheet of the part about the bird: its piece is set by
 * that sheet's rules, on a page that has the part and on one that has not.
 */
@Injectable({ providedIn: 'root' })
export class BirdSightingsService {
  private http = inject(HttpClient)
  private sides = inject(BirdSideService)

  /** The request for the list that is out or has answered. None before the first page, and none after one that failed. */
  private list$: Observable<Record<string, string> | null> | null = null
  private listAsked = 0
  private listHere = false
  /** The birds whose file is asked for or here, each with when it was asked for. */
  private files = new Map<string, { answer: Observable<BirdSightings | null>, asked: number }>()

  private list(): Observable<Record<string, string> | null> {
    if (!this.list$) {
      this.listAsked = Date.now()
      this.listHere = false
      this.list$ = this.http.get<{ birds: Record<string, string> }>(SIGHTINGS_LIST).pipe(
        map(file => {
          const birds = file?.birds
          if (birds === null || typeof birds !== 'object' || Array.isArray(birds))
            throw new Error(`${SIGHTINGS_LIST} names no birds`)
          return birds
        }),
        catchError(() => {
          // A list that cannot be had: no bird has the view on this page, and the next page asks again.
          this.list$ = null
          return of(null)
        }),
        tap(() => this.listHere = true),
        shareReplay(1),
      )
    }
    return this.list$
  }

  /**
   * The map of the bird with this scientific name, or `null`: for a bird the list does not name, when
   * the list, the bird's file or the style sheet cannot be had, when the file is not a bird's map, and
   * when the answer has not come `ANSWER_WITHIN` after it was asked for. A failure is forgotten, so that
   * the next page asks again; a request that has not answered goes on, and its answer is there for the
   * next page of the bird.
   */
  seenOf(scientificName: string): Observable<BirdSightings | null> {
    let file = this.files.get(scientificName)
    if (!file) {
      const answer = this.list().pipe(
        switchMap(birds => {
          const name = birds && Object.prototype.hasOwnProperty.call(birds, scientificName) ? birds[scientificName] : null
          if (typeof name !== 'string' || !A_NAME.test(name))
            return of(null)
          const entry = this.files.get(scientificName)
          if (entry)
            entry.asked = Date.now()
          const asked = this.http.get<BirdSightings>(`assets/data/bird-sightings/${name}.json`).pipe(
            map(bird => bird?.bird === scientificName && typeof bird.piece === 'string' && Array.isArray(bird.labels) ? bird : null),
            catchError(() => of(null)),
          )
          return forkJoin([asked, this.sides.partSheet()]).pipe(map(([bird, sheet]) => bird && sheet ? bird : null))
        }),
        tap(bird => {
          // Without a map the page is the page as it was. Nothing is kept of that answer: a bird the list
          // does not name is answered from the list at once, and anything else is asked for again.
          if (!bird)
            this.files.delete(scientificName)
        }),
        shareReplay(1),
      )
      file = { answer, asked: 0 }
      this.files.set(scientificName, file)
    }
    // The request that is still out: the list's, or the bird's own, which goes out as this answer is
    // first asked for when the list is already here (every page of a visit but its first). A clock that
    // was set back must not make the wait longer than the limit.
    const out = this.listHere ? file.asked || Date.now() : this.listAsked
    const left = Math.min(Math.max(out + ANSWER_WITHIN - Date.now(), 0), ANSWER_WITHIN)
    // An answer that is already there is handed over at once, before the timer is looked at.
    return race(file.answer, timer(left).pipe(map(() => null)))
  }
}
