import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Actions, createEffect, ofType, ROOT_EFFECTS_INIT } from '@ngrx/effects'
import { EMPTY, from, of, throwError } from 'rxjs'
import { catchError, map, switchMap } from 'rxjs/operators'
import { ViewAddressService } from '../view-address.service'
import { changeLanguage, resetLanguage } from './app.actions'
import { formerCodes } from './languages'

@Injectable()
export class AppEffects {
    private actions$ = inject(Actions)
    private address = inject(ViewAddressService)
    private http = inject(HttpClient)

    readonly I18N_FOLDER = 'assets/data/i18n/'

    // At the start the language and the sets are the ones the address asks for: on the plain address
    // the visitor's own, from the cookies (ViewAddressService reads them), otherwise the link's.
    //
    // switchMap, and resetLanguage among the actions although it loads nothing: a language file still
    // on its way must not arrive after the visitor has moved on to another language, or to English.
    // Back and Forward between views in two languages do exactly that.
    loadLanguage$ = createEffect(() => this.actions$.pipe(
        ofType(ROOT_EFFECTS_INIT, changeLanguage, resetLanguage),
        switchMap((action) => {
            if (action.type === resetLanguage.type)
                return EMPTY

            const opened = this.address.current
            const { language, expansion, promoPack } = action.type === changeLanguage.type
                ? action
                : { language: opened.language, expansion: opened.query.expansion, promoPack: opened.query.promoPack }
            if (language && language !== 'en')
                return from(this.http.get(this.I18N_FOLDER + language + '.json')).pipe(
                    catchError(error => from(this.keptUnderFormerCode(language)).pipe(
                        switchMap(kept => kept ? of(kept) : throwError(() => error))
                    )),
                    map((data) => ({ type: '[App] Set language', payload: data, language, expansion, promoPack }))
                )
            else
                return of({ type: '[App] English' })
        })
    ))

    /**
     * The language file as the service worker kept it under a code the language had before, or null.
     *
     * Only asked when the file cannot be fetched. Danish was `dk` and Japanese `jp`, and the worker
     * carries a file from one version of the site to the next under its own address only. So the
     * version that renamed the two files started without them, for a visitor who had read the site
     * in Danish for years as well: with no connection on their first visit to that version they got
     * English. The file they had is still in the worker's store, under its old name.
     */
    private async keptUnderFormerCode(language: string): Promise<unknown | null> {
        if (typeof caches === 'undefined')
            return null
        for (const former of formerCodes(language)) {
            try {
                const kept = await caches.match(this.I18N_FOLDER + former + '.json')
                if (kept?.ok)
                    return await kept.json()
            } catch {
                // A store that cannot be read, or a file in it that is not a language file: not kept.
            }
        }
        return null
    }
}
