import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Actions, createEffect, ofType, ROOT_EFFECTS_INIT } from '@ngrx/effects'
import { EMPTY, from, of, throwError } from 'rxjs'
import { catchError, map, switchMap, tap } from 'rxjs/operators'
import { ViewAddressService } from '../view-address.service'
import { changeLanguage, resetLanguage } from './app.actions'
import { formerCodes } from './languages'

@Injectable()
export class AppEffects {
    private actions$ = inject(Actions)
    private address = inject(ViewAddressService)
    private http = inject(HttpClient)

    readonly I18N_FOLDER = 'assets/data/i18n/'

    /** The store of the site's own in which a language file is kept that could only be shown from a former code. */
    readonly KEPT = 'wingsearch:language-files'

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
                    tap(() => void this.forget(language)),
                    catchError(error => from(this.kept(language)).pipe(
                        switchMap(kept => kept ? of(kept) : throwError(() => error))
                    )),
                    map((data) => ({ type: '[App] Set language', payload: data, language, expansion, promoPack }))
                )
            else
                return of({ type: '[App] English' })
        })
    ))

    /**
     * The language file as it was kept before the language took the code it has today, or null.
     *
     * Only asked when the file cannot be fetched. Danish was `dk` and Japanese `jp`, and the worker
     * carries a file from one version of the site to the next under its own address only. So the
     * version that renamed the two files started without them, for a visitor who had read the site
     * in Danish for years as well: with no connection on their first visit to that version they got
     * English. The file they had is then still in the worker's store, under its old name, but only
     * until the worker starts the next time: it then deletes what the version before had kept. So
     * the file that is found there is put into a store of the site's own, under today's name, and
     * that copy is what a later visit without a connection is shown. The worker deletes only the
     * stores it made itself.
     */
    private async kept(language: string): Promise<unknown | null> {
        if (typeof caches === 'undefined')
            return null
        const file = this.I18N_FOLDER + language + '.json'
        try {
            // Asked for by name: a visit that never needed the store does not make it.
            const own = await caches.has(this.KEPT) ? await (await caches.open(this.KEPT)).match(file) : undefined
            if (own?.ok)
                return await own.json()
        } catch {
            // A store that cannot be read, or a copy that is not a language file: the worker's is asked next.
        }
        for (const former of formerCodes(language)) {
            try {
                const found = await caches.match(this.I18N_FOLDER + former + '.json')
                if (!found?.ok)
                    continue
                const copy = found.clone()
                const content = await found.json()
                // Shown whether or not the copy could be kept.
                await caches.open(this.KEPT).then(store => store.put(file, copy)).catch(() => {})
                return content
            } catch {
                // A store that cannot be read, or a file in it that is not a language file: not kept.
            }
        }
        return null
    }

    /**
     * Drops the site's own copy of a language file once the file itself has arrived. From then on
     * the worker keeps the file under today's name, and the copy would only grow old: a language
     * file is keyed by the cards' ids, which a later version of the site can give to other cards.
     */
    private async forget(language: string): Promise<void> {
        try {
            if (typeof caches !== 'undefined' && await caches.has(this.KEPT))
                await (await caches.open(this.KEPT)).delete(this.I18N_FOLDER + language + '.json')
        } catch {
            // Nothing to drop, or a store that cannot be reached: the copy stays where it is.
        }
    }
}
