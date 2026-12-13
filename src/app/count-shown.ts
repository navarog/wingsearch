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
 * a visit starts in another language (a visitor's own choice, a link that names one, or a
 * language the site shows by itself) nothing is told until that file is there: English is not
 * counted for the moment before it. A language whose file cannot be fetched is never told, and
 * neither is the English the page then stays in.
 *
 * A choice is told elsewhere, by a name of its own: the search form tells a language that the
 * visitor picks, and a first visit's line its buttons. What is told here is the language shown.
 *
 * What a first visit starts in follows the list of languages (store/language-choice.ts). Until a
 * visitor has said which language they want, the site goes by what their browser asks for, and
 * shows by itself a language that has shipped with an edition or a reader behind it. Today
 * English is the one language that has shipped, so a first visit is English whatever the browser
 * asks for and its language says nothing of the visitor. On the day another language ships that
 * way, the language told for a first visit says that the visitor's browser asks for it before
 * any other language the site has whole: something a browser says by itself in every request,
 * and from then on a figure of the count as well.
 *
 * A page view that opens off the list (a card's own address, the rules question page, the daily
 * puzzle) holds the browser's language back and is English until the list is seen in it
 * (`seeList` in view-address.service.ts). So on that day such a page load is told English at
 * once, and the browser's language after it, when the list is seen and the language's file has
 * arrived: two languages for one page load, with no choice made.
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
