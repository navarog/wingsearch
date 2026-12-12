import { Injectable, NgZone, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { distinctUntilChanged } from 'rxjs/operators'
import { CountService } from './count.service'
import { AppState } from './store/app.interfaces'

/** How long the list has to show no card before the count is told so. */
export const LIST_RESTS = 1000

/**
 * Tells the count without cookies that the list shows no card: nothing a search found, no
 * closest name, nothing the filters left, and no ruling. It reads how many cards the list shows
 * and nothing of the search or of the filters.
 *
 * The list follows every letter of a search, and a half-typed word finds nothing, so an empty
 * list is told once it has stayed empty for a second. A list that shows cards again is told at
 * once: what the count sends is `list-empty`, once for a page load, while the list is what is
 * drawn (count.service.ts).
 *
 * No press is needed: a list that an address leaves empty is counted like one a search or a
 * filter emptied.
 */
@Injectable({ providedIn: 'root' })
export class CountList {
  private count = inject(CountService)
  private zone = inject(NgZone)
  // Where the shell is drawn without the list's store there is no list to watch.
  private store = inject<Store<{ app: AppState }>>(Store, { optional: true })

  private timer: ReturnType<typeof setTimeout> | null = null

  /** Started with the app. */
  follow() {
    this.store?.select(({ app }) => !app.displayedCards?.length).pipe(distinctUntilChanged()).subscribe(nothing => {
      if (this.timer !== null)
        clearTimeout(this.timer)
      this.timer = null
      if (!nothing)
        this.count.listShows(false)
      else
        // Counting draws nothing, so the timer is none of Angular's.
        this.zone.runOutsideAngular(() => this.timer = setTimeout(() => {
          this.timer = null
          this.count.listShows(true)
        }, LIST_RESTS))
    })
  }
}
