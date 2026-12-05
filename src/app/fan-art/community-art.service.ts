import { HttpClient } from '@angular/common/http'
import { Injectable, inject, signal } from '@angular/core'
import { Observable, of, race, timer } from 'rxjs'
import { catchError, map, shareReplay, tap } from 'rxjs/operators'
import { COMMUNITY_ART, CommunityArt } from './fan-art'

/**
 * How long a page is kept waiting for the file, counted from when the request for it went out.
 * It is the page's own limit (`WHOLE_WITHIN` of `BirdCardDetailComponent`, which a spec holds this
 * to), so the first page of a visit is not shown sooner for it, and no later page waits for a
 * request that has had that long.
 */
export const ANSWER_WITHIN = 3000

/**
 * The records of the pictures players sent, `assets/data/community-art.json`. The file is not in the
 * bundle: it grows with every picture, and only a card's page reads it. It is fetched when the first
 * page of a visit is opened and kept for the visit (and by the service worker, under `/assets/**`).
 *
 * Two things are asked of it. A page that is about to show itself waits for `art()`, which answers
 * once and within a limit. The "Fan art" part reads `answer`, which is what is known now: it follows
 * a file that comes late, and a file that came after a request that failed.
 */
@Injectable({ providedIn: 'root' })
export class CommunityArtService {
  private http = inject(HttpClient)

  /** The request that is out or has brought the file. None before the first page, and none after one that failed. */
  private request: Observable<CommunityArt | null> | null = null

  /** When that request went out. */
  private asked = 0

  private readonly known = signal<CommunityArt | null | undefined>(undefined)

  /**
   * What the site knows of the file now: nothing (`undefined`) until a request has answered, `null`
   * when the last answer was that it cannot be fetched or is not what it should be, and the file.
   * With nothing or `null` the page knows of no player's picture and does not say that a bird has none.
   */
  readonly answer = this.known.asReadonly()

  /**
   * The file, for a page that waits for it: the file, or `null` when it could not be fetched, is
   * not what it should be, or has not answered `ANSWER_WITHIN` after it was asked for.
   *
   * A failure is forgotten, so that the next page asks again. A request that has not answered is
   * not: it goes on, later pages do not wait for it, and `answer` has the file when it comes.
   */
  art(): Observable<CommunityArt | null> {
    if (!this.request) {
      this.asked = Date.now()
      this.request = this.http.get<CommunityArt>(COMMUNITY_ART).pipe(
        map(file => {
          const pictures = file?.pictures
          if (pictures === null || typeof pictures !== 'object' || Array.isArray(pictures))
            throw new Error(`${COMMUNITY_ART} holds no records`)
          return file
        }),
        catchError(() => {
          this.request = null
          return of(null)
        }),
        tap(file => this.known.set(file)),
        // Kept, and not given up when nobody waits any more: the request outlives the page that made it.
        shareReplay(1),
      )
    }
    // A clock that was set back must not make the wait longer than the limit.
    const left = Math.min(Math.max(this.asked + ANSWER_WITHIN - Date.now(), 0), ANSWER_WITHIN)
    // An answer that is already there is handed over at once, before the timer is looked at.
    return race(this.request, timer(left).pipe(map(() => null)))
  }
}
