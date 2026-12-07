import { appReducer, initialState } from './app.reducer'
import { search } from './app.actions'
import { AppState, BirdCard, SearchQuery, isBirdCard, isHummingbirdCard } from './app.interfaces'
import { birdCards } from './card-data'
import { choose, everything, showsEverything } from './filter-choice'
import { defaultQuery, fromParams, serialize, toParams } from './view-address'

const POWERS = ['brown', 'pink', 'white', 'teal', 'yellow']
const NESTS = ['bowl', 'cavity', 'ground', 'platform', 'wild', 'none']
const BEAKS = ['left', 'right']

const colors = (...on: string[]) => Object.fromEntries(POWERS.map(color => [color, on.includes(color)]))
const lit = (row: { [name: string]: boolean }) => Object.keys(row).filter(name => row[name])

/** A row after clicks on these buttons, one after another, from the row as a first visit has it. */
const clicks = (names: string[], offered = POWERS, start = colors(...POWERS)) =>
    names.reduce((row, name) => choose(row, name, offered), start)

describe('a click in a row of filter buttons', () => {
    it('keeps only the clicked value when everything was in the list', () => {
        expect(lit(clicks(['yellow']))).toEqual(['yellow'])
    })

    it('does that for every button of the row', () => {
        for (const color of POWERS)
            expect(lit(clicks([color]))).toEqual([color])
        for (const nest of NESTS)
            expect(lit(choose(defaultQuery().nest, nest, NESTS))).toEqual([nest])
        for (const beak of BEAKS)
            expect(lit(choose(defaultQuery().beak, beak, BEAKS, 'nothing'))).toEqual([beak])
    })

    it('adds a value with the next click, and takes one away with a click on a value that is on', () => {
        expect(lit(clicks(['yellow', 'pink']))).toEqual(['pink', 'yellow'])
        expect(lit(clicks(['yellow', 'pink', 'yellow']))).toEqual(['pink'])
    })

    it('shows everything again when the last value is switched off', () => {
        expect(clicks(['yellow', 'yellow'])).toEqual(colors(...POWERS))
        expect(clicks(['yellow', 'pink', 'yellow', 'pink'])).toEqual(colors(...POWERS))
    })

    it('shows everything when the last missing value is added, so the next click keeps one again', () => {
        const all = clicks(['brown', 'pink', 'white', 'teal', 'yellow'])
        expect(all).toEqual(colors(...POWERS))
        expect(lit(choose(all, 'teal', POWERS))).toEqual(['teal'])
    })

    it('reaches every row but one the old way reached, in at most as many clicks as the row has buttons', () => {
        // The old way: each click switched its own value. Every combination was one click per value
        // to take away. Now: one click per value to keep, or one fewer where that is everything.
        const reachable = new Set<string>()
        const walk = (row: { [name: string]: boolean }, depth: number) => {
            reachable.add(lit(row).join())
            if (depth < POWERS.length)
                POWERS.forEach(color => walk(choose(row, color, POWERS), depth + 1))
        }
        walk(colors(...POWERS), 0)

        // 2^5 combinations, less the one with nothing in it, which listed no bird at all.
        expect(reachable.size).toBe(31)
        expect(reachable.has('')).toBe(false)
    })

    it('does not change the row it was given', () => {
        const row = colors(...POWERS)
        choose(row, 'yellow', POWERS)

        expect(row).toEqual(colors(...POWERS))
    })

    // Teal and yellow have no button while no set with such a power is switched on.
    describe('with a value that has no button on screen', () => {
        const OFFERED = ['brown', 'pink', 'white']

        it('judges "everything" by the buttons there are', () => {
            expect(showsEverything(colors('brown', 'pink', 'white'), OFFERED)).toBe(true)
            expect(showsEverything(colors('brown', 'pink', 'teal', 'yellow'), OFFERED)).toBe(false)
        })

        it('takes the hidden values away with the others, and brings them back with the others', () => {
            const one = clicks(['pink'], OFFERED)
            expect(lit(one)).toEqual(['pink'])

            const back = choose(choose(one, 'brown', OFFERED), 'white', OFFERED)
            expect(back).toEqual(colors(...POWERS))
        })

        it('keeps only the clicked value when the buttons on screen are all on and a hidden value is off', () => {
            const row = clicks(['brown'], OFFERED, colors('brown', 'pink', 'white'))

            expect(lit(row)).toEqual(['brown'])
        })
    })

    describe('on the beaks', () => {
        const beak = (names: string[]) => names.reduce((row, name) => choose(row, name, BEAKS, 'nothing'), defaultQuery().beak)

        it('keeps the clicked direction, and the other click brings both back', () => {
            expect(beak(['left'])).toEqual({ left: true, right: false })
            expect(beak(['left', 'right'])).toEqual({ left: true, right: true })
        })

        // Neither left nor right is a list of its own: the birds whose beak points neither way.
        it('is left with neither when the one direction is switched off, and a click then shows that direction', () => {
            expect(beak(['left', 'left'])).toEqual({ left: false, right: false })
            expect(beak(['left', 'left', 'right'])).toEqual({ left: false, right: true })
        })
    })

    it('has one step back to everything from any row', () => {
        expect(everything(colors())).toEqual(colors(...POWERS))
        expect(everything(colors('pink', 'teal'))).toEqual(colors(...POWERS))
        expect(everything(choose(choose(defaultQuery().beak, 'left', BEAKS, 'nothing'), 'left', BEAKS, 'nothing')))
            .toEqual({ left: true, right: true })
    })
})

// The questions a newcomer has, answered with the clicks a newcomer makes, through the real reducer
// and the real cards. The expected answers are counted here from the card data, not written down.
describe('the list after a newcomer\'s clicks', () => {
    const birds = birdCards.filter(isBirdCard)
    const names = (cards: BirdCard[]) => cards.map(card => card['Common name']).sort()

    const listed = (query: SearchQuery) => {
        const state: AppState = appReducer(initialState, search(query))
        const cards = state.displayedCards.concat(state.displayedCardsHidden)
        return {
            birds: names(cards.filter(isBirdCard) as BirdCard[]),
            hummingbirds: cards.filter(isHummingbirdCard).length,
            count: state.displayedStats.birdCards,
        }
    }

    const power = (query: SearchQuery, color: string): SearchQuery =>
        ({ ...query, colors: choose(query.colors, color, POWERS) })
    const nest = (query: SearchQuery, type: string): SearchQuery =>
        ({ ...query, nest: choose(query.nest, type, NESTS) })

    it('holds the birds with a yellow power, and only those, after one click on yellow', () => {
        const yellow = birds.filter(card => card.Color === 'yellow')
        const list = listed(power(defaultQuery(), 'yellow'))

        expect(yellow.length).toBe(40)
        expect(list.birds).toEqual(names(yellow))
        expect(list.count).toBe(40)
        // A hummingbird card has no power colour of its own and is filed under white.
        expect(list.hummingbirds).toBe(0)
    })

    it('holds every bird except those with a yellow power the old way, which is what the click used to give', () => {
        const old = { ...defaultQuery(), colors: { ...defaultQuery().colors, yellow: false } }

        expect(listed(old).count).toBe(birds.length - 40)
    })

    it('answers "how many birds have a yellow power and a ground nest?" with a click on each', () => {
        const expected = birds.filter(card => card.Color === 'yellow' && card['Nest type'] === 'ground')
        const list = listed(nest(power(defaultQuery(), 'yellow'), 'ground'))

        expect(expected.length).toBe(8)
        expect(list.count).toBe(8)
        expect(list.birds).toEqual(names(expected))
    })

    it('answers "which birds have a pink power and a platform nest, and can live in the wetland?" with three clicks', () => {
        const expected = birds.filter(card => card.Color === 'pink' && card['Nest type'] === 'platform' && card.Wetland)
        const query = nest(power(defaultQuery(), 'pink'), 'platform')
        // The habitat chip has always worked this way: one click means "must live there".
        query.stats = { ...query.stats, habitat: { ...query.stats.habitat, wetland: 1 } }

        expect(listed(query).birds).toEqual(names(expected))
        expect(listed(query).birds).toEqual(['Hoatzin', 'Magnificent Frigatebird', 'Neotropic Cormorant', 'Ruddy Ground Dove'])
    })

    it('answers "which bird with a teal power has the largest wingspan?" with a click on teal and the wingspan slider', () => {
        const teal = birds.filter(card => card.Color === 'teal')
        // A wingspan is a number of centimetres, or * on the one bird that counts as any size.
        const span = (card: BirdCard) => Number(card.Wingspan)
        const largest = teal.filter(card => !isNaN(span(card))).reduce((best, card) => span(card) > span(best) ? card : best)
        // The slider's last step before "max" is 100; a wingspan printed as * passes every range.
        const wide = teal.filter(card => isNaN(span(card)) || span(card) >= 100)
        const list = listed({ ...power(defaultQuery(), 'teal'), wingspan: { min: 100, max: 500 } })

        expect(teal.length).toBe(63)
        expect(listed(power(defaultQuery(), 'teal')).count).toBe(63)
        expect(largest['Common name']).toBe('Griffon Vulture')
        expect(list.birds).toEqual(names(wide))
        expect(list.birds.length).toBe(10)
        expect(list.birds).toContain('Griffon Vulture')
    })

    // The address is what it was: the same words for the same rows.
    it('writes the picked values to the address as it always wrote a row, and reads them back', () => {
        const home = { expansion: defaultQuery().expansion, promoPack: defaultQuery().promoPack, language: 'en' }
        const query = nest(power(power(defaultQuery(), 'yellow'), 'pink'), 'ground')
        const address = serialize(toParams({ query, language: 'en' }, home))

        expect(address).toBe('power=pink,yellow&nest=ground')
        expect(fromParams(address, home).query).toEqual(query)
    })
})
