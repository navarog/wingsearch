import { createAction, props } from '@ngrx/store'
import { Expansion, PromoPack, SearchQuery } from './app.interfaces'

// The payload is the whole search form; `SearchQuery` lives in app.interfaces.ts because the reducer
// stores the last one in `AppState.query`.
export const search = createAction('[App] Search', props<SearchQuery>())

export const bonusCardSearch = createAction('[App] Bonus Card Search',
    props<{
        bonus: number[], bonusfield: string, expansion: Expansion
    }>()
)

// The list takes its next cards. `across`: how many cards stand in a row of the list, so that the
// cards it takes end a whole row. `rowOnly`: no page of cards, only what the last row lacks.
export const scroll = createAction('[App] Scroll', (list: { across?: number, rowOnly?: boolean } = {}) => list)

export const setLanguage = createAction('[App] Set language',
    props<{
        payload: {
            birds: { 'Common name': string, 'Power text': string, 'Note': string }[],
            bonuses: { 'Bonus card': string, 'Condition': string, 'Explanatory text': string, 'VP': string, 'Note': string },
            other: { [key: string]: { Translated: string } }
            parameters: { [key: string]: {Value: unknown} }
        },
        language: string,
        expansion: Expansion
    }>())

export const changeLanguage = createAction('[App] Change language',
    props<{
        language: string,
        expansion: Expansion,
        promoPack: PromoPack
  }>()
)

export const resetLanguage = createAction('[App] Reset language',
    props<{
        expansion: Expansion
  }>()
)

export const changeAssetPack = createAction('[App] Change asset pack',
    props<{
        assetPack: string
  }>()
)
