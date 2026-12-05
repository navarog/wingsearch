import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable, of } from 'rxjs'
import { catchError, map, shareReplay } from 'rxjs/operators'
import { COMMUNITY_ART, CommunityArt } from './fan-art'

/**
 * The records of the pictures players sent, `assets/data/community-art.json`. The file is not in the
 * bundle: it grows with every picture, and only a card's page reads it. It is fetched when the first
 * page of a visit is opened and kept for the visit (and by the service worker, under `/assets/**`).
 */
@Injectable({ providedIn: 'root' })
export class CommunityArtService {
  private http = inject(HttpClient)

  private file: Observable<CommunityArt | null> | null = null

  /**
   * The file, or `null` when it could not be fetched or is not what it should be. Then the page
   * knows of no player's picture and does not say that a bird has none; a failure is forgotten,
   * so that the next page asks again.
   */
  art(): Observable<CommunityArt | null> {
    this.file ??= this.http.get<CommunityArt>(COMMUNITY_ART).pipe(
      map(file => {
        const pictures = file?.pictures
        if (pictures === null || typeof pictures !== 'object' || Array.isArray(pictures))
          throw new Error(`${COMMUNITY_ART} holds no records`)
        return file
      }),
      catchError(() => {
        this.file = null
        return of(null)
      }),
      shareReplay(1),
    )
    return this.file
  }
}
