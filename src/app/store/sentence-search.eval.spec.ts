import { appReducer, initialState } from './app.reducer'
import * as appActions from './app.actions'
import { AppState, SearchQuery } from './app.interfaces'
import Fixture from './sentence-search.fixture.json'
import Controls from './sentence-search.controls.json'
import TypoControls from './typo-search.controls.json'
import DeJson from '../../assets/data/i18n/de.json'
import FrJson from '../../assets/data/i18n/fr.json'

/**
 * How well the search answers a sentence, measured through the reducer on 398 queries, before and after
 * a search could be read as one (see sentence-search.ts).
 *
 * **Every query here was written by a language model. None comes from a player.** The numbers say how
 * the search does on what models think players type, which is not the same thing.
 *
 * The sets, in sentence-search.fixture.json:
 *
 *   - `lab-dev` (153) and `lab-heldout` (75): the queries of the experiment this feature came out of.
 *     The parser was written with the first in view; the second had been read too, so neither is proof.
 *   - `new` (48): written with the parser, for the wrong readings the experiment's held-out queries
 *     exposed -- plurals, `star nests`, a negated expansion, a card name made of filter words, a rewrite
 *     where the plain word works, the `*` wingspans. They show those cases work; they cannot show more.
 *   - `blind` (80): written by a model that was not shown the parser or either set above (it did see the
 *     chip labels in the translation files). Measured once before anything was changed for it: nDCG@10
 *     0.734, nothing relevant in the first ten for 16 of 80. Six general fixes followed from reading its
 *     failures, so the figures below are no longer blind.
 *   - `followup` (42): written after a review found wrong readings, with the parser in view, one or more
 *     for each: a negation that has to reach every item of a list (`except oceania and european`), a range
 *     written `50-75cm` or `5 to 7 points`, two colours joined by words that are also in a card's name
 *     (`pink and white powers`), a negated comparison (`not under 30cm`), `ground` in a list of nests.
 *     The last 14 came from a second review: a negation that must not reach past `with` or a verb
 *     (`without a bowl nest and with a cavity nest`), and a range with the unit on both numbers
 *     (`between 30cm and 50cm`). Every one showed nothing before. Like `new`, they show those cases
 *     work and cannot show more.
 *
 * For each query `relevant` lists the right cards by grade: 2 for the card that was meant, 1 for a card
 * that fits. For a filter sentence that is every card with those properties, read off the card data; for
 * a sentence about what a power does it is a label per power text, made by two model passes. A wingspan
 * comparison counts the 12 flightless birds printed with `*` as passing, as the filter panel does and
 * as the sentence does; the experiment's own truth left them out, which changes 18 of the first 356.
 *
 * Measured (nDCG@10, and how many queries have nothing relevant among the first ten cards):
 *
 *   | the experiment's 228 | n   | nDCG before | after | nothing relevant before | after |
 *   |----------------------|-----|-------------|-------|-------------------------|-------|
 *   | name                 | 18  | 0.879       | 0.990 | 2                       | 0     |
 *   | typo                 | 21  | 1.000       | 1.000 | 0                       | 0     |
 *   | partial              | 15  | 0.844       | 0.957 | 2                       | 0     |
 *   | scientific           | 3   | 0.733       | 0.733 | 0                       | 0     |
 *   | attribute            | 28  | 0.157       | 0.728 | 21                      | 5     |
 *   | combined             | 24  | 0.000       | 0.963 | 24                      | 0     |
 *   | power                | 42  | 0.156       | 0.367 | 31                      | 19    |
 *   | comparison           | 18  | 0.012       | 0.846 | 17                      | 2     |
 *   | negation             | 14  | 0.000       | 0.857 | 14                      | 2     |
 *   | vague                | 15  | 0.015       | 0.203 | 14                      | 10    |
 *   | German and French    | 30  | 0.339       | 0.360 | 18                      | 17    |
 *   | all                  | 228 | 0.321       | 0.681 | 143 (62.7%)             | 55 (24.1%) |
 *
 *   | set                  | n   | nDCG before | after | nothing relevant before | after |
 *   |----------------------|-----|-------------|-------|-------------------------|-------|
 *   | lab-dev              | 153 | 0.359       | 0.692 | 90                      | 36    |
 *   | lab-heldout          | 75  | 0.245       | 0.659 | 53                      | 19    |
 *   | new                  | 48  | 0.009       | 0.965 | 46                      | 0     |
 *   | blind                | 80  | 0.200       | 0.786 | 63                      | 14    |
 *   | followup             | 42  | 0.000       | 1.000 | 42                      | 0     |
 *
 * What it does not do: a sentence about what a power does is still a text search for its words, a vague
 * wish (`good early game birds`) is not understood at all, and German and French sentences are no better
 * than before. `before` is the result list frozen in sentence-search.controls.json.
 *
 * The tables are the experiment's, on the language files of its day. A frozen list follows a language's
 * file when a translation run changes what a query of that language finds as text, in that run's
 * commit (the file's note names the entry). German's run gave one German query a longer list, of
 * which more is relevant, and French's run put the three cards of one French query in another order,
 * so `before` is 0.323 for all 228 since then and 0.351 for German and French, and those are the
 * figures held below.
 *
 * The floors below are those figures, rounded down. A change that lowers one fails here; one that raises
 * them should raise the floor in the same commit.
 */

interface Query {
    id: string
    set: string
    type: string
    language: string
    query: string
    relevant: { [grade: string]: number[] }
}

const allOn = (keys: string[]) => keys.reduce((acc, key) => ({ ...acc, [key]: true }), {})

// The search form's own defaults, which is what a player who has only typed something is searching with.
const formQuery = (main: string): SearchQuery => ({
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
})

const payloads = { de: DeJson, fr: FrJson }

const states: { [language: string]: AppState } = {}
const stateIn = (language: string): AppState => states[language] = states[language] || (language === 'en'
    ? initialState
    : appReducer(initialState, appActions.setLanguage({
        payload: payloads[language], language, expansion: formQuery('').expansion,
    } as any)))

const searchIn = (language: string, main: string): AppState => appReducer(stateIn(language), appActions.search(formQuery(main)))

const resultIds = (state: AppState): number[] =>
    [...state.displayedCards, ...state.displayedCardsHidden].map(card => (card as { id: number }).id)

const gradesOf = (query: Query): Map<number, number> =>
    new Map(Object.entries(query.relevant).flatMap(([grade, ids]) => ids.map((id): [number, number] => [id, Number(grade)])))

const dcg = (gains: number[]): number => gains.reduce((sum, gain, rank) => sum + (2 ** gain - 1) / Math.log2(rank + 2), 0)

// Normalised discounted cumulative gain over the first ten cards: 1 when they are the best ten there are.
const ndcgAt10 = (ranked: number[], grades: Map<number, number>): number => {
    const ideal = dcg(Array.from(grades.values()).sort((a, b) => b - a).slice(0, 10))
    return ideal ? dcg(ranked.slice(0, 10).map(id => grades.get(id) || 0)) / ideal : 0
}

const nothingRelevant = (ranked: number[], grades: Map<number, number>): boolean => ranked.slice(0, 10).every(id => !grades.get(id))

const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length

describe('the search on the sentence query sets', () => {
    const queries = Fixture.queries as unknown as Query[]
    const before = new Map<string, number[]>(Controls.results.map((result): [string, number[]] => [result.id, result.ids]))

    const rows = queries.map(query => {
        const grades = gradesOf(query)
        const state = searchIn(query.language, query.query)
        const after = resultIds(state)
        return {
            query,
            before: before.get(query.id),
            after,
            read: !!state.understood,
            // German and French are judged together, as the experiment judged them.
            group: query.language === 'en' ? query.type : 'other-language',
            ndcgBefore: ndcgAt10(before.get(query.id), grades),
            ndcgAfter: ndcgAt10(after, grades),
            emptyBefore: nothingRelevant(before.get(query.id), grades),
            emptyAfter: nothingRelevant(after, grades),
        }
    })

    const inSet = (...sets: string[]) => rows.filter(row => sets.includes(row.query.set))
    const measure = (of: typeof rows) => ({
        ndcgBefore: mean(of.map(row => row.ndcgBefore)),
        ndcgAfter: mean(of.map(row => row.ndcgAfter)),
        emptyBefore: of.filter(row => row.emptyBefore).length,
        emptyAfter: of.filter(row => row.emptyAfter).length,
    })
    const LAB = inSet('lab-dev', 'lab-heldout')

    it('has the five sets, and a frozen result for every query', () => {
        const count = (set: string) => inSet(set).length

        expect(['lab-dev', 'lab-heldout', 'new', 'blind', 'followup'].map(count)).toEqual([153, 75, 48, 80, 42])
        expect(rows.length).toBe(398)
        expect(rows.every(row => Array.isArray(row.before))).toBeTrue()
        expect(rows.every(row => gradesOf(row.query).size > 0)).toBeTrue()
    })

    describe('a query that showed cards before', () => {
        const showed = rows.filter(row => row.before.length)

        it('shows exactly the same cards, in the same order', () => {
            const changed = showed
                .filter(row => JSON.stringify(row.after) !== JSON.stringify(row.before))
                .map(row => `${row.query.id}: ${row.query.query}`)

            // 96 of the experiment's 228, 2 of the new queries and 19 of the blind ones.
            expect(showed.length).toBe(117)
            expect(changed).toEqual([])
        })

        it('is not read as a sentence', () => {
            expect(showed.filter(row => row.read).map(row => row.query.query)).toEqual([])
        })

        it('holds for the frozen control queries of the name suggestions too', () => {
            const controls = TypoControls.results.filter(control => control.ids.length)
            const states = controls.map(control => ({ control, state: searchIn(control.language, control.query) }))

            expect(controls.length).toBe(101)
            expect(states.filter(({ control, state }) => JSON.stringify(resultIds(state)) !== JSON.stringify(control.ids))
                .map(({ control }) => control.query)).toEqual([])
            expect(states.filter(({ state }) => state.understood).map(({ control }) => control.query)).toEqual([])
        })
    })

    it('never answers a query worse than before', () => {
        expect(rows.filter(row => row.ndcgAfter < row.ndcgBefore - 1e-9).map(row => row.query.query)).toEqual([])
    })

    describe('on the experiment\'s 228 queries', () => {
        it('measured 0.323 before, with nothing relevant in the first ten for 143', () => {
            const { ndcgBefore, emptyBefore } = measure(LAB)

            expect(LAB.length).toBe(228)
            expect(ndcgBefore).toBeCloseTo(0.3228, 3)
            expect(emptyBefore).toBe(143)
        })

        it('reaches at least 0.68 now, with nothing relevant for at most 55', () => {
            const { ndcgAfter, emptyAfter } = measure(LAB)

            expect(ndcgAfter).toBeGreaterThanOrEqual(0.68)
            expect(emptyAfter).toBeLessThanOrEqual(55)
        })

        // [type, queries, nDCG@10 before, floor for nDCG@10 now, most queries with nothing relevant now]
        const FLOORS: [string, number, number, number, number][] = [
            ['name', 18, 0.879, 0.99, 0],
            ['typo', 21, 1.000, 1.00, 0],
            ['partial', 15, 0.844, 0.95, 0],
            ['scientific', 3, 0.733, 0.73, 0],
            ['attribute', 28, 0.157, 0.72, 5],
            ['combined', 24, 0.000, 0.96, 0],
            ['power', 42, 0.156, 0.36, 19],
            ['comparison', 18, 0.012, 0.84, 2],
            ['negation', 14, 0.000, 0.85, 2],
            ['vague', 15, 0.015, 0.20, 10],
            ['other-language', 30, 0.3505, 0.36, 17],
        ]

        FLOORS.forEach(([type, count, was, floor, empty]) => {
            it(`${type}: ${count} queries, ${was.toFixed(3)} before, at least ${floor.toFixed(2)} now`, () => {
                const of = LAB.filter(row => row.group === type)
                const { ndcgBefore, ndcgAfter, emptyAfter } = measure(of)

                expect(of.length).toBe(count)
                expect(ndcgBefore).toBeCloseTo(was, 3)
                expect(ndcgAfter).toBeGreaterThanOrEqual(floor)
                expect(emptyAfter).toBeLessThanOrEqual(empty)
            })
        })

        it('holds on the held-out part by itself: 0.245 before, at least 0.65 now', () => {
            const { ndcgBefore, ndcgAfter, emptyBefore, emptyAfter } = measure(inSet('lab-heldout'))

            expect(ndcgBefore).toBeCloseTo(0.245, 3)
            expect(ndcgAfter).toBeGreaterThanOrEqual(0.65)
            expect([emptyBefore, emptyAfter <= 19]).toEqual([53, true])
        })
    })

    describe('on the queries written for this change', () => {
        it('the new ones: 0.009 before, at least 0.96 now, none without a relevant card', () => {
            const { ndcgBefore, ndcgAfter, emptyBefore, emptyAfter } = measure(inSet('new'))

            expect(ndcgBefore).toBeCloseTo(0.009, 3)
            expect(ndcgAfter).toBeGreaterThanOrEqual(0.96)
            expect([emptyBefore, emptyAfter]).toEqual([46, 0])
        })

        it('the blind ones: 0.200 before, at least 0.78 now, nothing relevant for at most 14 of 80', () => {
            const { ndcgBefore, ndcgAfter, emptyBefore, emptyAfter } = measure(inSet('blind'))

            expect(ndcgBefore).toBeCloseTo(0.200, 3)
            expect(ndcgAfter).toBeGreaterThanOrEqual(0.78)
            expect(emptyBefore).toBe(63)
            expect(emptyAfter).toBeLessThanOrEqual(14)
        })

        it('the ones written after the review: nothing before, the first ten all right now', () => {
            const { ndcgBefore, ndcgAfter, emptyBefore, emptyAfter } = measure(inSet('followup'))

            expect(ndcgBefore).toBe(0)
            expect(ndcgAfter).toBeGreaterThanOrEqual(1 - 1e-9)
            expect([emptyBefore, emptyAfter]).toEqual([42, 0])
        })

        it('the ones written after the review show the cards asked for and no other bird', () => {
            // The first ten being right says little when a negation is read the wrong way round on the rest:
            // every bird shown has to be one that fits. Bonus cards are shown for an expansion and not judged.
            const birds = new Set(initialState.birdCards.map(card => card.id))
            const wrong = inSet('followup')
                .filter(row => row.after.some(id => birds.has(id) && !gradesOf(row.query).get(id)))
                .map(row => row.query.query)
            const short = inSet('followup')
                .filter(row => Array.from(gradesOf(row.query).keys()).some(id => !row.after.includes(id)))
                .map(row => row.query.query)

            expect(wrong).toEqual([])
            expect(short).toEqual([])
        })
    })
})
