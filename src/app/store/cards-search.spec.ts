import { appReducer, initialState } from './app.reducer'
import * as appActions from './app.actions'
import { AppState, SearchQuery } from './app.interfaces'
import Controls from './cards-search.controls.json'
import DaJson from '../../assets/data/i18n/da.json'
import DeJson from '../../assets/data/i18n/de.json'
import EsJson from '../../assets/data/i18n/es.json'
import FrJson from '../../assets/data/i18n/fr.json'
import JaJson from '../../assets/data/i18n/ja.json'
import LtJson from '../../assets/data/i18n/lt.json'
import NlJson from '../../assets/data/i18n/nl.json'
import PlJson from '../../assets/data/i18n/pl.json'
import PtJson from '../../assets/data/i18n/pt.json'
import TrJson from '../../assets/data/i18n/tr.json'
import UkJson from '../../assets/data/i18n/uk.json'

/**
 * What the text search finds, held to what it found (cards-search.controls.json): English card for
 * card and in the same order, and five queries in every other language of the site.
 */

type Card = { id: number, [field: string]: unknown }

const allOn = (keys: string[]) => keys.reduce((acc, key) => ({ ...acc, [key]: true }), {})

// The search form's own defaults, which is what a player who has only typed something is searching with.
const formQuery = (main: string, overrides: Partial<SearchQuery> = {}): SearchQuery => ({
    main,
    bonus: [],
    stats: { habitat: { forest: 0, grassland: 0, wetland: 0 }, birds: true, bonuses: true, hummingbirds: true, rulings: false },
    expansion: allOn(['core', 'european', 'oceania', 'asia', 'americas']) as SearchQuery['expansion'],
    promoPack: allOn(['promoAsia', 'promoCA', 'promoEurope', 'promoNZ', 'promoUK', 'promoUS']) as SearchQuery['promoPack'],
    eggs: { min: 0, max: 6 },
    points: { min: 0, max: 9 },
    wingspan: { min: 0, max: 500 },
    foodCost: { min: 0, max: 3 },
    colors: allOn(['brown', 'pink', 'white', 'teal', 'yellow']) as SearchQuery['colors'],
    food: { invertebrate: 0, seed: 0, fruit: 0, fish: 0, rodent: 0, nectar: 0, 'wild (food)': 0, 'no-food': 0 },
    nest: allOn(['bowl', 'cavity', 'ground', 'none', 'platform', 'wild']) as SearchQuery['nest'],
    beak: { left: true, right: true },
    ...overrides,
})

// The language files the site has. A language that is added needs a line here only when the controls
// file holds queries for it; no test below counts the languages.
const payloads: { [language: string]: unknown } = {
    da: DaJson, de: DeJson, es: EsJson, fr: FrJson, ja: JaJson, lt: LtJson,
    nl: NlJson, pl: PlJson, pt: PtJson, tr: TrJson, uk: UkJson,
}

// One translated state per language, built once: setLanguage builds the card arrays and the indexes.
const states: { [language: string]: AppState } = {}
const stateIn = (language: string): AppState => states[language] = states[language] || (language === 'en'
    ? initialState
    : appReducer(initialState, appActions.setLanguage({
        payload: payloads[language], language, expansion: formQuery('').expansion,
    } as any)))

const searchIn = (language: string, main: string, overrides: Partial<SearchQuery> = {}): AppState =>
    appReducer(stateIn(language), appActions.search(formQuery(main, overrides)))

const shown = (state: AppState): Card[] => [...state.displayedCards, ...state.displayedCardsHidden] as unknown as Card[]
const isRuling = (card: Card) => card.CardType === 'Ruling'
const resultIds = (state: AppState): number[] => shown(state).filter(card => !isRuling(card)).map(card => card.id)

describe('the text search', () => {
    describe('in English', () => {
        // Taken before the index read any script but the Latin one: the same cards in the same order.
        Controls.english.forEach(({ query, ids }) =>
            it(`finds what it found for "${query}"`, () => expect(resultIds(searchIn('en', query))).toEqual(ids)))

        it('has a whole name, each of its words, the end of a word and a word of the texts among its queries', () => {
            ['Baya Weaver', 'Baya', 'Weaver', 'eaver', 'tuck'].forEach(query =>
                expect(Controls.english.some(entry => entry.query === query)).withContext(query).toBeTrue())
            expect(Controls.english.length).toBeGreaterThanOrEqual(25)
        })

        // The rulings have an index of their own, made by the same two kinds of field.
        Controls.rulings.forEach(({ query, rulings }) =>
            it(`shows the rulings it showed for "${query}"`, () => {
                const state = searchIn('en', query, { stats: { ...formQuery('').stats, rulings: true } })

                expect(shown(state).filter(isRuling).map(ruling => ruling.id as unknown as string)).toEqual(rulings)
            }))
    })

    describe('in every other language of the site', () => {
        const languages: { [language: string]: { kind: string, query: string, ids: number[] }[] } = Controls.languages

        Object.entries(languages).forEach(([language, entries]) => describe(language, () => {
            entries.forEach(({ kind, query, ids }) =>
                it(`finds what it found for ${kind}, "${query}"`, () => {
                    expect(payloads[language]).withContext(`the language file of ${language}`).toBeDefined()
                    expect(resultIds(searchIn(language, query))).toEqual(ids)
                }))

            it('has a query of each kind', () => {
                expect(entries.map(entry => entry.kind)).toEqual([
                    'a whole name', 'the start of a name', 'letters inside a name', 'a word of a text', 'a word with a letter beyond ASCII',
                ])
            })
        }))
    })
})
