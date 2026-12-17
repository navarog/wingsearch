import { appReducer, initialState } from './app.reducer'
import * as appActions from './app.actions'
import { AppState, BirdCard, isBirdCard, isBonusCard, isHummingbirdCard, isRulingCard, SearchQuery } from './app.interfaces'
import { bonusSearchMap } from './bonus-search-map'
import { tryFanArtFilter } from './fan-art-filter'
import DeJson from '../../assets/data/i18n/de.json'
import FrJson from '../../assets/data/i18n/fr.json'

/**
 * What the reducer does with a search read as a sentence (the parser itself is in sentence-search.spec.ts).
 *
 * Two rules are pinned here.
 *
 * When: only for a query that shows nothing -- no card text matches it and no card name is close to it.
 * A query that shows cards today is never read as a sentence, so it shows exactly what it showed.
 *
 * The filter panel: a sentence never changes the panel's controls. Its phrases are applied on top of the
 * panel's state for that one search, and a card has to pass both, so a sentence can narrow what the panel
 * allows and never widen it. `state.query` stays the query the panel sent. Removing a chip leaves its words
 * to the text search; clearing the box leaves the panel's own result.
 */

const allOn = (keys: string[]) => keys.reduce((acc, key) => ({ ...acc, [key]: true }), {})

// The search form's own defaults.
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
    fanArt: false,
    asText: [],
    ...overrides,
})

const FORM = formQuery('')

const toGerman = (state: AppState): AppState =>
    appReducer(state, appActions.setLanguage({ payload: DeJson, language: 'de', expansion: FORM.expansion } as any))

const german = toGerman(initialState)

const french = appReducer(initialState, appActions.setLanguage({ payload: FrJson, language: 'fr', expansion: FORM.expansion } as any))

const searchFrom = (state: AppState, main: string, overrides: Partial<SearchQuery> = {}): AppState =>
    appReducer(state, appActions.search(formQuery(main, overrides)))

const search = (main: string, overrides: Partial<SearchQuery> = {}): AppState => searchFrom(initialState, main, overrides)

const cardsOf = (state: AppState) => [...state.displayedCards, ...state.displayedCardsHidden]

const birdsOf = (state: AppState): BirdCard[] => cardsOf(state).filter(isBirdCard)

const idsOf = (state: AppState): number[] => cardsOf(state).map(card => (card as { id: number }).id)

const namesOf = (state: AppState): string[] => cardsOf(state).map(card => card['Common name'] || card['Bonus card'])

// How the page says a sentence was read: each chip's words, and what went to the text search.
const readingOf = (state: AppState) => state.understood && {
    chips: state.understood.chips.map(chip => chip.words),
    text: state.understood.text,
    unused: state.understood.unused,
}

const labelsOf = (state: AppState): string[] =>
    state.understood.chips.map(chip => chip.label.map(part => part.key || part.text).join(' '))

const foodCost = (card: BirdCard): number => Number(card['Total food cost'])

const SENTENCE = 'cheap wetland birds that tuck cards'

describe('a search read as a sentence', () => {

    describe('is only tried when the search would show nothing', () => {
        it('leaves a query alone that the text search answers, even one the parser knows every word of', () => {
            // `wetland` is in the power text of 28 cards, which is what this query has always shown.
            const state = search('wetland')

            expect(cardsOf(state).length).toBe(28)
            expect(state.understood).toBeNull()
        })

        it('leaves a card\'s name alone', () => {
            const state = search('forest owlet')

            expect(namesOf(state)).toEqual(['Forest Owlet'])
            expect(state.understood).toBeNull()
        })

        it('comes after the name guesses for a misspelled name', () => {
            const state = search('ospray')

            expect(namesOf(state)).toEqual(['Osprey'])
            expect(state.suggestionsFor).toBe('ospray')
            expect(state.understood).toBeNull()
        })

        it('reads nothing into an empty search', () => {
            expect(search('').understood).toBeNull()
        })

        it('shows nothing, as before, for words it can do nothing with', () => {
            const state = search('zzz qqq')

            expect(cardsOf(state)).toEqual([])
            expect(state.understood).toBeNull()
            expect(state.suggestionsFor).toBeNull()
        })

        it('shows nothing, as before, for a pasted paragraph, and does so at once', () => {
            // More than 100 words are not read. Reading them took seconds: 800 words froze the page for ten.
            const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore'.split(' ')
            const lorem = (count: number) => Array.from({ length: count }, (_, index) => LOREM[index % LOREM.length]).join(' ')
            const paragraph = `${SENTENCE} ${lorem(95)}`
            const page = Array.from({ length: 800 }, (_, index) => ['wetland', 'forest', 'heron', 'tuck'][index % 4]).join(' ')
            search(SENTENCE)
            const started = performance.now()
            const states = [search(paragraph), search(page)]

            expect(performance.now() - started).toBeLessThan(1000)
            expect(paragraph.split(' ').length).toBe(101)
            // One word fewer is read.
            expect(labelsOf(search(`${SENTENCE} ${lorem(94)}`))).toEqual(['food cost ≤ 1', 'Wetland'])
            states.forEach(state => {
                expect(cardsOf(state)).toEqual([])
                expect(state.understood).toBeNull()
                expect(state.suggestionsFor).toBeNull()
            })
        })
    })

    describe('a sentence', () => {
        const state = search(SENTENCE)

        it('becomes the filters it names and the words left over', () => {
            expect(readingOf(state)).toEqual({ chips: ['cheap', 'wetland'], text: 'tuck', unused: '' })
            expect(labelsOf(state)).toEqual(['food cost ≤ 1', 'Wetland'])
            expect(state.understood.either).toBeFalse()
            expect(state.suggestionsFor).toBeNull()
        })

        it('shows the cards that pass all of it', () => {
            const birds = birdsOf(state)

            expect(cardsOf(state).length).toBe(18)
            expect(birds.length).toBe(18)
            expect(birds.every(card => !!card.Wetland)).toBeTrue()
            expect(birds.every(card => foodCost(card) <= 1)).toBeTrue()
            expect(birds.every(card => /tuck/i.test(card['Power text']))).toBeTrue()
        })

        it('counts and pages them like any other result', () => {
            expect(state.displayedStats.birdCards).toBe(18)
            expect(state.displayedStats.bonusCards).toBe(0)
            expect(state.displayedCards.length).toBe(18)
            expect(search('wetland birds under 30cm').displayedCards.length).toBe(18)
        })

        it('hides bonus cards and hummingbirds, which have no habitat or cost of their own', () => {
            const cards = cardsOf(search('wetland birds worth at least 5 points'))

            expect(cards.length).toBeGreaterThan(0)
            expect(cards.some(isBonusCard)).toBeFalse()
            expect(cards.some(isHummingbirdCard)).toBeFalse()
        })

        it('shows only hummingbirds when they are what was asked for', () => {
            const cards = cardsOf(search('hummingbirds from the americas'))

            expect(cards.length).toBeGreaterThan(0)
            expect(cards.every(isHummingbirdCard)).toBeTrue()
        })

        it('keeps bonus cards for an expansion on its own, which they have too', () => {
            const state = search('not oceania')

            expect(readingOf(state).chips).toEqual(['not oceania'])
            expect(cardsOf(state).some(isBonusCard)).toBeTrue()
            expect(cardsOf(state).every(card => (card as BirdCard).Set !== 'oceania')).toBeTrue()
        })

        it('leaves out everything in a negated list, not only the first of it', () => {
            const expansions = search('everything except oceania and european')
            const nests = search('without bowl or cavity nests')
            const foods = search('birds that eat neither fish nor rodents')

            expect(labelsOf(expansions)).toEqual(['not Oceania expansion', 'not European expansion'])
            expect(cardsOf(expansions).length).toBe(620)
            expect(cardsOf(expansions).some(card => ['oceania', 'european'].includes((card as BirdCard).Set))).toBeFalse()
            expect(labelsOf(nests)).toEqual(['not bowl nest', 'not cavity nest'])
            expect(birdsOf(nests).length).toBe(403)
            expect(birdsOf(nests).some(card => ['bowl', 'cavity'].includes(card['Nest type']))).toBeFalse()
            expect(labelsOf(foods)).toEqual(['no fish', 'no rodent'])
            expect(birdsOf(foods).length).toBe(514)
            expect(birdsOf(foods).some(card => !!card.Fish || !!card.Rodent)).toBeFalse()
        })

        it('shows the birds that have what is asked for after `with` or a verb, not the ones without it', () => {
            const nests = search('birds without a bowl nest and with a cavity nest')
            const foods = search('birds that don\'t eat fish and eat rodents')
            const seeds = search('no fish and eats seeds')
            const either = search('wetland birds without fish or with rodents')

            expect(labelsOf(nests)).toEqual(['not bowl nest', 'cavity nest'])
            expect(birdsOf(nests).length).toBe(151)
            expect(birdsOf(nests).every(card => card['Nest type'] === 'cavity')).toBeTrue()
            expect(labelsOf(foods)).toEqual(['no fish', 'eats rodent'])
            expect(birdsOf(foods).length).toBe(80)
            expect(birdsOf(foods).every(card => !card.Fish && !!card.Rodent)).toBeTrue()
            expect(labelsOf(seeds)).toEqual(['no fish', 'eats seed'])
            expect(birdsOf(seeds).length).toBe(283)
            expect(birdsOf(seeds).every(card => !card.Fish && !!card.Seed)).toBeTrue()
            expect(labelsOf(either)).toEqual(['Wetland', 'no fish', 'eats rodent'])
            expect(birdsOf(either).length).toBe(29)
            expect(birdsOf(either).every(card => !!card.Wetland && !card.Fish && !!card.Rodent)).toBeTrue()
        })

        it('reads a preposition said again as wanted after and, and as left out after or', () => {
            const and = search('not in the forest and in the wetland')
            const or = search('not in the forest or in the wetland')
            const expansions = search('birds not from oceania and from the european expansion')

            expect(labelsOf(and)).toEqual(['not Forest', 'Wetland'])
            expect(birdsOf(and).length).toBe(230)
            expect(birdsOf(and).every(card => !card.Forest && !!card.Wetland)).toBeTrue()
            expect(labelsOf(or)).toEqual(['not Forest', 'not Wetland'])
            expect(birdsOf(or).length).toBe(114)
            expect(birdsOf(or).some(card => !!card.Forest || !!card.Wetland)).toBeFalse()
            expect(labelsOf(expansions)).toEqual(['not Oceania expansion', 'European expansion'])
            expect(birdsOf(expansions).length).toBe(81)
            expect(birdsOf(expansions).every(card => card.Set === 'european')).toBeTrue()
        })

        it('knows the ground nest in a list of nests, where the word nest is said once', () => {
            const either = search('birds with ground or platform nests')
            const neither = search('without ground or cavity nests')

            expect(labelsOf(either)).toEqual(['ground nest', 'platform nest'])
            expect(birdsOf(either).length).toBe(307)
            expect(birdsOf(either).every(card => ['ground', 'platform'].includes(card['Nest type']))).toBeTrue()
            expect(labelsOf(neither)).toEqual(['not ground nest', 'not cavity nest'])
            expect(birdsOf(neither).length).toBe(383)
            expect(birdsOf(neither).some(card => ['ground', 'cavity'].includes(card['Nest type']))).toBeFalse()
        })

        it('reads a range, however it is written, as the panel\'s own range', () => {
            const byPanel = search('', { wingspan: { min: 50, max: 75 }, stats: { ...FORM.stats, bonuses: false, hummingbirds: false } })
            const points = search('birds worth 5-7 points in the forest')

            expect(cardsOf(byPanel).length).toBe(132)
            ;['wingspan 50-75cm', '50 to 75 cm', 'between 50 and 75 cm'].forEach(typed => {
                expect([typed, labelsOf(search(typed))]).toEqual([typed, ['50–75 cm']])
                expect([typed, idsOf(search(typed))]).toEqual([typed, idsOf(byPanel)])
            })
            expect(labelsOf(points)).toEqual(['points 5–7', 'Forest'])
            expect(birdsOf(points).length).toBe(102)
            expect(birdsOf(points).every(card => card['Victory points'] >= 5 && card['Victory points'] <= 7 && !!card.Forest)).toBeTrue()
        })

        it('reads a range with the unit on both numbers as that one range', () => {
            const byPanel = search('', { wingspan: { min: 30, max: 50 }, stats: { ...FORM.stats, bonuses: false, hummingbirds: false } })

            expect(cardsOf(byPanel).length).toBe(177)
            ;[
                'between 30cm and 50cm', 'wingspan between 30cm and 50cm', 'from 30cm to 50cm', 'birds with a wingspan of 30cm to 50cm',
                '30cm-50cm', 'wingspan 30cm - 50cm', '30 cm to 50 cm', 'between 30 and 50 cm',
            ].forEach(typed => {
                expect([typed, labelsOf(search(typed))]).toEqual([typed, ['30–50 cm']])
                expect([typed, idsOf(search(typed))]).toEqual([typed, idsOf(byPanel)])
            })
            expect(labelsOf(search('between 5 points and 7 points'))).toEqual(['points 5–7'])
            expect(idsOf(search('between 5 points and 7 points'))).toEqual(idsOf(search('5 to 7 points')))
            expect(birdsOf(search('between 5 points and 7 points')).length).toBe(217)
            expect(labelsOf(search('2 eggs to 4 eggs'))).toEqual(['eggs 2–4'])
            expect(idsOf(search('2 eggs to 4 eggs'))).toEqual(idsOf(search('2 to 4 eggs')))
            expect(birdsOf(search('2 eggs to 4 eggs')).length).toBe(571)
        })

        it('turns a negated comparison round', () => {
            expect(labelsOf(search('birds not under 30cm'))).toEqual(['≥ 30 cm'])
            expect(idsOf(search('birds not under 30cm'))).toEqual(idsOf(search('birds of 30cm or more')))
        })

        it('adds the rulings of the cards it found when the rulings view is on', () => {
            const withRulings = search(SENTENCE, { stats: { ...FORM.stats, rulings: true } })

            expect(cardsOf(withRulings).filter(isRulingCard).length).toBeGreaterThan(0)
            expect(birdsOf(withRulings).length).toBe(18)
        })
    })

    describe('the words left over', () => {
        it('are tried without their endings, so a plural finds the singular', () => {
            const state = search('all the hawks')

            expect(readingOf(state)).toEqual({ chips: [], text: 'hawk', unused: '' })
            expect(namesOf(state).length).toBe(11)
            expect(namesOf(state).every(name => /hawk/i.test(name))).toBeTrue()
        })

        it('find every form of a word, not only the one typed', () => {
            // Two forest cards say `tucks`; the others say `tuck` or `tucked`, and are meant as much.
            const state = search('forest birds that tucks cards')

            expect(readingOf(state)).toEqual({ chips: ['forest'], text: 'tuck', unused: '' })
            expect(birdsOf(state).length).toBeGreaterThan(2)
            expect(birdsOf(state).every(card => /tuck/i.test(card['Power text']) && !!card.Forest)).toBeTrue()
        })

        it('are not rewritten when the word as typed finds cards', () => {
            // `feeder` has a rewrite (`birdfeeder`), which is not used here.
            expect(readingOf(search('forest feeder'))).toEqual({ chips: ['forest'], text: 'feeder', unused: '' })
        })

        it('are otherwise tried in the cards\' own words', () => {
            expect(readingOf(search('store food'))).toEqual({ chips: [], text: 'cache food', unused: '' })
            expect(readingOf(search('cheap birds that reroll'))).toEqual({ chips: ['cheap'], text: 'reset', unused: '' })
        })

        it('keep the stem that finds a card rather than a rewrite of it', () => {
            // One card says `reroll`; the rewrite to the cards' usual `reset` is for when none does.
            const state = search('rerolls')

            expect(readingOf(state)).toEqual({ chips: [], text: 'reroll', unused: '' })
            expect(cardsOf(state).length).toBe(1)
        })

        it('skip a stem that is not a word when the word has a rewrite of its own', () => {
            // `stor` would find the storks.
            const state = search('birds that stored food')

            expect(readingOf(state)).toEqual({ chips: [], text: 'cache food', unused: '' })
            expect(namesOf(state).some(name => /stork/i.test(name))).toBeFalse()
        })

        it('may be a misspelled name, shown as a guess through the sentence\'s filters', () => {
            const state = search('wetland ospray')

            expect(namesOf(state)).toEqual(['Osprey'])
            expect(state.suggestionsFor).toBe('ospray')
            expect(readingOf(state)).toEqual({ chips: ['wetland'], text: '', unused: '' })
        })

        it('are not guessed to be the start of a name', () => {
            // `swap` is one letter from the start of Swallow. Typed alone that is a guess worth showing;
            // as one word of a sentence it is not.
            expect(search('swap').suggestionsFor).toBe('swap')

            const state = search('forest birds that swap')

            expect(state.suggestionsFor).toBeNull()
            expect(cardsOf(state)).toEqual([])
            expect(readingOf(state).chips).toEqual(['forest'])
        })

        it('may be several kinds of bird, each shown', () => {
            const state = search('herons egrets')

            expect(readingOf(state)).toEqual({ chips: [], text: 'heron egret', unused: '' })
            expect(state.understood.either).toBeTrue()
            expect(namesOf(state).some(name => /heron/i.test(name))).toBeTrue()
            expect(namesOf(state).some(name => /egret/i.test(name))).toBeTrue()
            expect(namesOf(state).every(name => /heron|egret/i.test(name))).toBeTrue()
        })

        it('are set aside and named when no card has them and the sentence has a filter', () => {
            const state = search('wetland zzz')

            expect(readingOf(state)).toEqual({ chips: ['wetland'], text: '', unused: 'zzz' })
            expect(idsOf(state)).toEqual(idsOf(search('', {
                stats: { ...FORM.stats, habitat: { ...FORM.stats.habitat, wetland: 1 }, bonuses: false, hummingbirds: false },
            })))
        })

        it('are not searched for when the sentence says not, and are named with the negation', () => {
            const state = search('pink powers that don\'t lay eggs')
            const pink = initialState.birdCards.filter(card => card.Color === 'pink')

            expect(readingOf(state)).toEqual({ chips: ['pink powers'], text: '', unused: 'don\'t lay eggs' })
            // Every pink power, not the ones that lay eggs: the filter is kept and the rest said to be unused.
            expect(birdsOf(state).length).toBe(pink.length)
        })

        it('are named when they are a lone character, which is neither understood nor searched', () => {
            const state = search('cheap wetland birds 7')

            expect(readingOf(state)).toEqual({ chips: ['cheap', 'wetland'], text: '', unused: '7' })
            expect(idsOf(state)).toEqual(idsOf(search('cheap wetland birds')))
        })

        it('are named with the negation when a negated number has no filter', () => {
            const state = search('forest birds not worth 5 points')

            expect(readingOf(state)).toEqual({ chips: ['forest'], text: '', unused: 'not worth 5 points' })
            expect(idsOf(state)).toEqual(idsOf(search('forest birds zzz')))
        })

        it('are set aside when they are not on the card that was named', () => {
            const state = search('white stork eggs')

            expect(namesOf(state)).toEqual(['White Stork'])
            expect(readingOf(state)).toEqual({ chips: [], text: 'white stork', unused: 'eggs' })
        })
    })

    describe('a card\'s name in a sentence', () => {
        it('is not read as a filter, whatever words it is made of', () => {
            const state = search('is the forest owlet any good')

            expect(namesOf(state)).toEqual(['Forest Owlet'])
            expect(readingOf(state)).toEqual({ chips: [], text: 'forest owlet', unused: '' })
        })

        it('still leaves the rest of the sentence to be read', () => {
            const state = search('brown pelican in the wetland')

            expect(namesOf(state)).toEqual(['Brown Pelican'])
            expect(readingOf(state)).toEqual({ chips: ['wetland'], text: 'brown pelican', unused: '' })
        })

        it('is not two words of grammar that some name happens to have', () => {
            // `of the` is in Andean Cock-of-the-Rock. Kept as a name it became a text search for `of the`,
            // and hid the phrase `end of the round`.
            const woods = search('birds of the woods')
            const round = search('end of the round powers')

            expect(readingOf(woods)).toEqual({ chips: ['woods'], text: '', unused: '' })
            expect(birdsOf(woods).length).toBe(initialState.birdCards.filter(card => isBirdCard(card) && !!card.Forest).length)
            expect(labelsOf(round)).toEqual(['teal power'])
        })

        it('is not the word that joins two colours', () => {
            // `and white` is two words of Black-and-White Warbler, `and yellow` of Blue-and-Yellow Macaw.
            const state = search('pink and white powers')

            expect(readingOf(state)).toEqual({ chips: ['pink', 'white powers'], text: '', unused: '' })
            expect(birdsOf(state).length).toBe(189)
            expect(birdsOf(state).every(card => card.Color === 'pink' || card.Color === 'white')).toBeTrue()
            expect(idsOf(state).slice().sort()).toEqual(idsOf(search('white and pink powers')).slice().sort())
            expect(labelsOf(search('teal and yellow powers'))).toEqual(['teal power', 'yellow power'])
            expect(namesOf(search('black and white warbler'))).toEqual(['Black-and-White Warbler'])
        })

        it('is not two filter words that some name happens to have side by side', () => {
            // Giant Fish Owl. The card itself is still found by its name.
            const state = search('giant fish eaters')

            expect(labelsOf(state)).toEqual(['≥ 100 cm', 'eats fish'])
            expect(birdsOf(state).length).toBe(51)
            expect(namesOf(search('giant fish owl'))).toEqual(['Giant Fish Owl'])
        })

        it('is a bonus card only by its whole name', () => {
            expect(namesOf(search('large bird specialist'))).toEqual(['Large Bird Specialist'])
            expect(labelsOf(search('a large bird with a platform nest'))).toEqual(['> 65 cm', 'platform nest'])
        })
    })

    describe('and the filter panel', () => {
        const forestBowl: Partial<SearchQuery> = {
            stats: { ...FORM.stats, habitat: { forest: 1, grassland: 0, wetland: 0 } },
            nest: { bowl: true, cavity: false, ground: false, none: false, platform: false, wild: false },
        }
        const panelOnly = search('', forestBowl)

        it('never changes the panel\'s own query', () => {
            const state = search(SENTENCE)

            expect(state.query.main).toBe(SENTENCE)
            expect(state.query.stats).toEqual(FORM.stats)
            expect(state.query.foodCost).toEqual(FORM.foodCost)
            expect(state.query.expansion).toEqual(FORM.expansion)
        })

        it('keeps the filters set by hand while a sentence is in the box', () => {
            const state = search('cheap birds that tuck', forestBowl)
            const birds = birdsOf(state)

            expect(readingOf(state)).toEqual({ chips: ['cheap'], text: 'tuck', unused: '' })
            expect(namesOf(state)).toEqual(['American Robin', 'Yellow-Rumped Warbler', 'Common Chaffinch'])
            expect(birds.every(card => !!card.Forest && card['Nest type'] === 'bowl' && foodCost(card) <= 1)).toBeTrue()
            expect(state.query.stats.habitat).toEqual({ forest: 1, grassland: 0, wetland: 0 })
            expect(state.query.nest).toEqual(forestBowl.nest)
        })

        it('keeps them when the sentence\'s chip is removed', () => {
            // The chip's words go back to the text search, which finds no card with `cheap` in it --
            // what this query showed before sentences were read.
            const state = search('cheap birds that tuck', { ...forestBowl, asText: ['cheap'] })

            expect(cardsOf(state)).toEqual([])
            expect(state.understood).toBeNull()
            expect(state.query.stats.habitat).toEqual({ forest: 1, grassland: 0, wetland: 0 })
            expect(state.query.nest).toEqual(forestBowl.nest)
        })

        it('shows the panel\'s own result again once the sentence is gone', () => {
            const after = searchFrom(search('cheap birds that tuck', forestBowl), '', forestBowl)

            // The panel's forest birds with a bowl nest. The 61 bonus cards that used to be listed with
            // them are not: the panel's filters are for a bird (bird-filter.ts).
            expect(idsOf(panelOnly).length).toBe(110)
            expect(panelOnly.displayedStats.bonusCards).toBe(0)
            expect(idsOf(after)).toEqual(idsOf(panelOnly))
            expect(after.understood).toBeNull()
        })

        it('narrows a range the panel has narrowed, and never widens it', () => {
            const state = search('wetland birds worth at least 3 points', { points: { min: 5, max: 9 } })

            expect(readingOf(state).chips).toEqual(['wetland', 'worth at least 3 points'])
            expect(birdsOf(state).length).toBeGreaterThan(0)
            expect(birdsOf(state).every(card => Number(card['Victory points']) >= 5)).toBeTrue()
        })

        it('cannot switch an expansion back on', () => {
            const state = search('oceania birds under 30cm', { expansion: { ...FORM.expansion, oceania: false } })

            expect(cardsOf(state)).toEqual([])
            expect(readingOf(state).chips).toEqual(['oceania', 'under 30 cm'])
        })

        it('cannot switch a card type back on', () => {
            const state = search('wetland birds under 30cm', { stats: { ...FORM.stats, birds: false } })

            expect(cardsOf(state)).toEqual([])
            expect(readingOf(state).chips).toEqual(['wetland', 'under 30 cm'])
        })

        it('shows nothing, with its chips, when it asks for what the panel excludes', () => {
            const state = search('forest birds with a bowl nest', {
                stats: { ...FORM.stats, habitat: { forest: 2, grassland: 0, wetland: 0 } },
            })

            expect(cardsOf(state)).toEqual([])
            expect(readingOf(state).chips).toEqual(['forest', 'bowl nest'])
        })

        it('adds to the bonus cards chosen in the panel', () => {
            // 1013 is the Falconer: the panel's way of asking for predators.
            const byHand = birdsOf(search('wetland birds under 50cm', { bonus: [1013] }))
            const bySentence = birdsOf(search('wetland predators under 50cm'))

            expect(byHand.length).toBeGreaterThan(0)
            expect(byHand.map(card => card.id)).toEqual(bySentence.map(card => card.id))
        })
    })

    describe('a chip turned back into text', () => {
        it('leaves the other chips, and searches its words as typed', () => {
            const state = search(SENTENCE, { asText: ['wetland'] })

            expect(readingOf(state)).toEqual({ chips: ['cheap'], text: 'wetland tuck', unused: '' })
            expect(birdsOf(state).every(card => foodCost(card) <= 1 && /wetland/i.test(card['Power text']))).toBeTrue()
            expect(namesOf(state)).toEqual(['Common Teal'])
        })

        it('leaves the rest of a negated list negated', () => {
            // Removing the chip with the `not` in it used to be the only way to see the second one as wanted.
            const state = search('not oceania or european', { asText: ['not oceania'] })

            expect(labelsOf(state)).toEqual(['not European expansion'])
            expect(cardsOf(state).some(card => (card as BirdCard).Set === 'european')).toBeFalse()
        })

        it('shows one chip for a phrase typed twice, and removing it leaves none', () => {
            const typed = 'wetland birds or wetland things that tuck'

            expect(readingOf(search(typed))).toEqual({ chips: ['wetland'], text: 'tuck', unused: '' })
            expect(readingOf(search(typed, { asText: ['wetland'] })).chips).toEqual([])
        })

        it('shows what the words find as plain text once every chip is removed', () => {
            // Nothing: no card has both words. They are not read as kinds of bird either.
            const state = search('small wetland birds', { asText: ['small', 'wetland'] })

            expect(cardsOf(state)).toEqual([])
            expect(state.understood).toBeNull()
        })
    })

    describe('what the panel has no control for', () => {
        it('leaves out the predators for a negated one', () => {
            const all = birdsOf(search('wetland birds under 50cm'))
            const without = birdsOf(search('wetland birds under 50cm that are not predators'))
            const predator = bonusSearchMap[1013].callbackfn

            expect(all.some(predator)).toBeTrue()
            expect(without.length).toBeGreaterThan(0)
            expect(without.map(card => card.id)).toEqual(all.filter(card => !predator(card)).map(card => card.id))
        })

        it('wants a power for a power colour: a bird without one counts as white in the panel', () => {
            const white = birdsOf(search('birds with white powers'))
            const byPanel = birdsOf(search('', {
                colors: { brown: false, pink: false, white: true, teal: false, yellow: false },
                stats: { ...FORM.stats, bonuses: false, hummingbirds: false },
            }))

            expect(white.every(card => card.Color === 'white')).toBeTrue()
            expect(byPanel.filter(card => !card.Color).length).toBe(6)
            expect(white.length).toBe(byPanel.length - 6)
        })

        it('shows the birds without a power for `no power`', () => {
            const none = birdsOf(search('birds with no power'))

            expect(none.length).toBe(6)
            expect(none.every(card => !card.Color)).toBeTrue()
        })
    })

    describe('a wingspan', () => {
        it('is the panel\'s own range filter, so the 12 birds with a `*` wingspan pass it there and here', () => {
            const bySentence = search('birds under 30cm')
            const byPanel = search('', { wingspan: { min: 0, max: 29 }, stats: { ...FORM.stats, bonuses: false, hummingbirds: false } })

            expect(initialState.birdCards.filter(card => card.Wingspan === '*').length).toBe(12)
            expect(idsOf(bySentence)).toEqual(idsOf(byPanel))
            expect(birdsOf(bySentence).filter(card => card.Wingspan === '*').length).toBe(12)
        })

        it('lets them pass a size word and a lower bound alike', () => {
            const star = (state: AppState) => birdsOf(state).filter(card => card.Wingspan === '*').length

            expect(star(search('small birds with a ground nest'))).toBe(star(search('birds over 100cm with a ground nest')))
            expect(star(search('small birds with a ground nest'))).toBeGreaterThan(0)
        })
    })

    describe('in another language', () => {
        it('reads the English vocabulary, since the filters are the same data', () => {
            const state = searchFrom(german, 'wetland birds under 30cm')

            expect(readingOf(state)).toEqual({ chips: ['wetland', 'under 30 cm'], text: '', unused: '' })
            expect(idsOf(state).slice().sort()).toEqual(idsOf(search('wetland birds under 30cm')).slice().sort())
        })

        it('reads the site\'s translated power titles as the power colours', () => {
            const pink = searchFrom(german, '1x zwischen deinen Zügen')
            const teal = searchFrom(german, 'Am Rundenende')

            expect(labelsOf(pink)).toEqual(['pink power'])
            expect(birdsOf(pink).every(card => card.Color === 'pink')).toBeTrue()
            expect(birdsOf(pink).length).toBe(51)
            expect(labelsOf(teal)).toEqual(['teal power'])
            expect(birdsOf(teal).length).toBe(63)
        })

        it('leaves a translated title alone where the text search already answers it', () => {
            // German power texts contain `Bei Aktivierung` (nine, since a translation run went through the
            // language; two before it), so that is what the query shows, as before.
            const state = searchFrom(german, 'Bei Aktivierung')

            expect(cardsOf(state).length).toBe(9)
            expect(state.understood).toBeNull()
        })

        // The negations and the words that end one's reach are English, and are read in every language; the
        // list is pinned against the parser's own in sentence-search.spec.ts. What German and French add is
        // their power titles, which are items of a list like any other.
        const ENDING = [
            'eat', 'eats', 'need', 'needs', 'are', 'is', 'do', 'does', 'live', 'lives', 'have', 'has', 'with', 'that',
            'go', 'goes', 'be', 'found', 'placed', 'played',
        ]
        const SITES: [string, AppState, string, string][] = [
            ['English', initialState, 'brown', 'teal powers'],
            ['German', german, 'Bei Aktivierung', 'Am Rundenende'],
            ['French', french, 'ACTIVATION', 'FIN DE MANCHE'],
        ]

        SITES.forEach(([language, site, brown, teal]) => {
            it(`does not carry a negation past with, a verb or that on the ${language} site`, () => {
                const foods = ENDING.filter(word => {
                    const state = searchFrom(site, `no fish and ${word} rodents`)
                    return JSON.stringify(labelsOf(state)) !== JSON.stringify(['no fish', 'eats rodent'])
                        || birdsOf(state).some(card => !!card.Fish || !card.Rodent)
                })
                const titles = ENDING.filter(word => {
                    const state = searchFrom(site, `not ${brown} or ${word} ${teal}`)
                    return JSON.stringify(labelsOf(state)) !== JSON.stringify(['not brown power', 'teal power'])
                        || birdsOf(state).some(card => card.Color !== 'teal')
                })
                const wanted = searchFrom(site, `not ${brown} and with ${teal}`)
                const leftOut = searchFrom(site, `not ${brown} or ${teal}`)

                expect(foods).toEqual([])
                expect(titles).toEqual([])
                expect(birdsOf(searchFrom(site, 'birds that don\'t eat fish and eat rodents')).length).toBe(80)
                expect(birdsOf(wanted).length).toBe(63)
                expect(labelsOf(leftOut)).toEqual(['not brown power', 'not teal power'])
                expect(birdsOf(leftOut).some(card => ['brown', 'teal'].includes(card.Color))).toBeFalse()
            })

            it(`reads a range with the unit on both numbers on the ${language} site`, () => {
                ;['between 30cm and 50cm', '30cm-50cm', '30 cm - 50 cm'].forEach(typed => {
                    const state = searchFrom(site, typed)

                    expect([typed, labelsOf(state)]).toEqual([typed, ['30–50 cm']])
                    expect([typed, birdsOf(state).length]).toEqual([typed, 177])
                })
            })
        })

        it('does not know the German titles in English', () => {
            expect(search('Am Rundenende').understood).toBeNull()
        })

        it('reads the sentence again when the language changes', () => {
            const english = search(SENTENCE)
            const inGerman = toGerman(english)
            const back = appReducer(inGerman, appActions.resetLanguage({ expansion: FORM.expansion }))

            // The German power texts say `unter`, not `tuck`, and since a translation run went through German
            // no card has an English text left for the word to find. It is one letter from `Duck`, and a card's
            // English name is known in every language: the sentence is read with the word as a misspelt name,
            // and shows the two cheap wetland birds with it in their English names (Musk Duck, Ruddy Duck).
            expect(readingOf(inGerman)).toEqual({ chips: ['cheap', 'wetland'], text: '', unused: '' })
            expect(idsOf(inGerman).slice().sort((a, b) => a - b)).toEqual([213, 315])
            expect(readingOf(back)).toEqual(readingOf(english))
            expect(idsOf(back)).toEqual(idsOf(english))
        })
    })

    // The Fan Art Pack filter is hidden (fan-art-filter.ts), and its phrase is one the reader knows only
    // while the filter is shown. Each spec here says which way it tries it.
    describe('the words "fan art"', () => {
        const TYPED = ['fan art', 'fan art pack', 'Fan Art Pack', 'birds with a fan art pack card']

        afterEach(() => tryFanArtFilter())

        it('are the Fan Art Pack filter while the filter is shown', () => {
            tryFanArtFilter(true)

            TYPED.forEach(typed => {
                const state = search(typed)

                expect([typed, labelsOf(state)]).toEqual([typed, ['Fan Art Pack']])
                expect([typed, birdsOf(state).length, cardsOf(state).length]).toEqual([typed, 255, 255])
            })
        })

        it('are words no card has while the filter is hidden: the page is empty and says nothing was understood', () => {
            tryFanArtFilter(false)

            TYPED.slice(0, 3).forEach(typed => {
                const state = search(typed)

                expect([typed, cardsOf(state).length]).toEqual([typed, 0])
                expect([typed, state.understood]).toEqual([typed, null])
                expect([typed, state.suggestionsFor]).toEqual([typed, null])
            })
        })

        it('are searched as words while the filter is hidden, in a sentence that has a filter of its own', () => {
            tryFanArtFilter(false)
            const state = search('wetland fan art')

            // `art` is in the names of five wetland birds (Purple Martin, Plumbeous Redstart); none of them has `fan`.
            expect(readingOf(state)).toEqual({ chips: ['wetland'], text: 'art', unused: 'fan' })
            expect(labelsOf(state)).toEqual(['Wetland'])
            expect(cardsOf(state).length).toBe(5)
            expect(birdsOf(state).every(card => !!card.Wetland && /art/i.test(card['Common name'] + card['Scientific name']))).toBeTrue()

            // With the filter shown the same sentence is the wetland birds of the pack.
            tryFanArtFilter(true)
            const shown = search('wetland fan art')

            expect(labelsOf(shown)).toEqual(['Wetland', 'Fan Art Pack'])
            expect(birdsOf(shown).length).toBeGreaterThan(5)
            expect(birdsOf(shown).length).toBeLessThan(cardsOf(search('wetland zzz')).length)
            expect(birdsOf(shown).every(card => !!card.Wetland && !!card['Fan Art Pack?'])).toBeTrue()
        })

        it('narrow nothing while the filter is hidden, whatever the panel or an address asked for beside them', () => {
            tryFanArtFilter(false)
            const state = search('wetland birds under 30cm', { fanArt: true })

            expect(idsOf(state)).toEqual(idsOf(search('wetland birds under 30cm')))
            expect(labelsOf(state)).toEqual(labelsOf(search('wetland birds under 30cm')))
        })
    })
})
