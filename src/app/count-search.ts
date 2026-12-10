import { Injectable, NgZone, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { take } from 'rxjs/operators'
import { SearchKind } from './count-families'
import { CountService } from './count.service'
import { AppState } from './store/app.interfaces'

/** How long the typing has to rest before the count is told what the search came to. */
export const TYPING_RESTS = 1000

/** As much of the store as says what a search came to. */
export type SearchOutcome = Pick<AppState, 'query' | 'understood' | 'suggestionsFor' | 'displayedCards'>

/**
 * What a typed search came to, as the list shows it: read as a sentence (the chips under the
 * search box), answered with the closest names (the note above the cards), cards the text found,
 * or nothing. Undefined while the search box is empty: that is no search. Of the text it reads
 * whether there is any, and no word of it.
 */
export const searchKind = (app: SearchOutcome | null | undefined): SearchKind | undefined => {
  if (!app?.query?.main?.trim())
    return undefined
  if (app.understood)
    return 'sentence'
  if (app.suggestionsFor)
    return 'names'
  return app.displayedCards?.length ? 'text' : 'nothing'
}

/**
 * Tells the count without cookies what kind of search a visitor's typing came to, once the typing
 * has rested for a second: the list follows every letter, and a half-typed word is a search that
 * finds nothing. Only typing starts it (`CountDirective`, on the search field), so a search that
 * an address or Back brings is not told at all, by no name of the family. The kind is the family
 * of `search-typed`, and each kind is sent once for a page load.
 */
@Injectable({ providedIn: 'root' })
export class CountSearch {
  private count = inject(CountService)
  private zone = inject(NgZone)
  // A spec that draws one control has no store, and then there is no search to tell of.
  private store = inject<Store<{ app: AppState }>>(Store, { optional: true })

  private timer: ReturnType<typeof setTimeout> | null = null

  /** A letter was typed into the search field. */
  typed() {
    if (!this.store)
      return
    if (this.timer !== null)
      clearTimeout(this.timer)
    // Counting draws nothing, so the timer is none of Angular's.
    this.zone.runOutsideAngular(() => this.timer = setTimeout(() => {
      this.timer = null
      this.store.select(({ app }) => app).pipe(take(1)).subscribe(app => {
        const kind = searchKind(app)
        if (kind)
          this.count.used('search-typed', kind)
      })
    }, TYPING_RESTS))
  }
}
