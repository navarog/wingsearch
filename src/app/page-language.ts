import { Directionality } from '@angular/cdk/bidi'
import { DOCUMENT, Injectable, inject } from '@angular/core'
import { Store } from '@ngrx/store'
import { distinctUntilChanged } from 'rxjs/operators'
import { AppState } from './store/app.interfaces'
import { DEFAULT_LANGUAGE, directionOf } from './store/languages'

/**
 * Says on the page itself which language it is shown in: `<html lang>` and `<html dir>` follow the
 * language of the store, when the page starts and whenever the language changes.
 *
 * It is the language whose texts are on screen, not the one that was asked for: until a language's
 * file has arrived the page is English and says `en`, and it goes on saying so when the file cannot be
 * fetched. A screen reader picks its voice by `lang`, and a browser's own translation offers itself by
 * it, so `en` over a page of German text is read out with English sounds.
 *
 * The direction is said to the CDK as well. Material lays a dialog, a select's list and a tooltip out
 * in the direction `Directionality` holds, and that service reads `<html dir>` once, when it is made:
 * told nothing, the layers opened after a change of language would keep the direction the page
 * started in. Every language of the site runs left to right today (i18n/languages.json), so nothing
 * moves; this is what a language written right to left will rest on.
 */
@Injectable({ providedIn: 'root' })
export class PageLanguage {
  private readonly document = inject(DOCUMENT)
  private readonly store = inject<Store<{ app: AppState }>>(Store)
  private readonly directionality = inject(Directionality)

  /** Starts following the language. Called once, when the app starts (app.module.ts). */
  follow() {
    this.store.select(({ app }) => app.language).pipe(distinctUntilChanged())
      .subscribe(language => this.say(language || DEFAULT_LANGUAGE))
  }

  private say(language: string) {
    const direction = directionOf(language)
    const page = this.document.documentElement
    page.setAttribute('lang', language)
    page.setAttribute('dir', direction)
    if (this.directionality.value !== direction) {
      this.directionality.valueSignal.set(direction)
      this.directionality.change.emit(direction)
    }
  }
}
