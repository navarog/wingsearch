import { Injectable, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { distinctUntilChanged } from 'rxjs/operators'
import { CountService } from './count.service'
import { AppState } from './store/app.interfaces'
import { DEFAULT_LANGUAGE } from './store/languages'
import { ViewAddressService } from './view-address.service'

/**
 * Tells the count without cookies which language the site is shown in: the one a visit starts
 * in, and another when a visitor has picked it. By the site's own code for it (`de`, `ja`), which
 * the service sends only if the site's list has it.
 *
 * It is the language whose words are on the page, as `<html lang>` says it, and not the one that
 * was asked for. The store says English until the file of another language has arrived, so where
 * a visit starts in another language (a visitor's own choice of an earlier visit, or a link that
 * names one) nothing is told until that file is there: English is not counted for the moment
 * before it. A language whose file cannot be fetched is never told, and neither is the English
 * the page then stays in.
 *
 * What a first visit starts in is English, whatever the browser's own languages are: the site
 * reads none of them. So the language of a first visit says nothing of the visitor.
 */
@Injectable({ providedIn: 'root' })
export class CountShown {
  private count = inject(CountService)
  private store = inject<Store<{ app: AppState }>>(Store)
  private address = inject(ViewAddressService)

  /** Started with the app, before the first language file is asked for. */
  follow() {
    let awaited = this.address.current.language !== DEFAULT_LANGUAGE
    this.store.select(({ app }) => app.language || DEFAULT_LANGUAGE).pipe(distinctUntilChanged()).subscribe(shown => {
      if (awaited && shown === DEFAULT_LANGUAGE)
        return
      awaited = false
      this.count.shownIn(shown)
    })
  }
}
