import { HttpClient } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Actions, createEffect, ofType, ROOT_EFFECTS_INIT } from '@ngrx/effects'
import { EMPTY, from, of } from 'rxjs'
import { map, switchMap } from 'rxjs/operators'
import { ViewAddressService } from '../view-address.service'
import { changeLanguage, resetLanguage } from './app.actions'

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
                    map((data) => ({ type: '[App] Set language', payload: data, language, expansion, promoPack }))
                )
            else
                return of({ type: '[App] English' })
        })
    ))
}
