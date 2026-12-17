import { appReducer, initialState } from './app.reducer'
import { search } from './app.actions'
import { AppState, SearchQuery, isBonusCard, isHummingbirdCard } from './app.interfaces'
import BonusCards from '../../assets/data/bonus.json'
import HummingbirdCards from '../../assets/data/hummingbirds.json'
import { birdCards as Birds } from './card-data'
import {
    Held, RANGE_PILLS, RangeKey, TypedFields, rangeLine, rangeWords, readFields, settled, toFields, toQuery, typedNumber, wholeRange,
} from './typed-range'
import { defaultQuery, fromParams, serialize, toParams } from './view-address'

// The two filters a visitor types: points and wingspan. What the fields hold becomes the query's
// range by `toQuery`, and the reducer filters by that. These hold the two together, on the site's
// own cards: what is typed, and the cards the list then holds, against a reckoning that is made
// here from the card data by another rule, written out below, and not by the reducer's.

const FIELD = { points: 'Victory points', wingspan: 'Wingspan' } as const
// The ends no card is past: a range from one to the other filters nothing.
const ENDS = { points: { lo: 0, hi: 9 }, wingspan: { lo: 0, hi: 500 } } as const
// The birds and the hummingbird cards. A hummingbird card's data holds 0 points and 0 cm, and its card shows neither:
// it is in the list only while nothing is typed that filters (bird-filter.ts).
const birdCards = [...Birds, ...HummingbirdCards] as { id: number, 'Victory points': number, Wingspan: number | string }[]
const HOME = { expansion: defaultQuery().expansion, promoPack: defaultQuery().promoPack, language: 'en' }

/** The ids of the cards the list holds for a query. */
const listed = (query: SearchQuery): number[] => {
    const state: AppState = appReducer(initialState, search(query))
    return state.displayedCards.concat(state.displayedCardsHidden).map(card => Number(card.id)).sort((a, b) => a - b)
}

/** The query with what the fields of one range hold, and everything else as a first visit has it. */
const typed = (key: RangeKey, fields: TypedFields): SearchQuery => ({ ...defaultQuery(), [key]: toQuery(key, fields) })

/**
 * A field's text as a number, by the rule: a comma is a point, a number may begin or end with its
 * point, and a digit or a sign of a full-width keyboard is the plain one.
 */
const number = (text: string) => {
    const t = String(text).normalize('NFKC').trim().replace(',', '.')
    return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}

/**
 * The ids of the cards that fit what is typed, reckoned from the card data:
 *   - a bonus card and a hummingbird card are in the list only while what is typed filters nothing:
 *     both ends open, or at the end no card is past (0 and 9 points, 0 and 500 cm), with `*` as it
 *     is when it is left alone. Any other range is a filter for a bird: a bonus card prints no such
 *     number, and a hummingbird card shows none;
 *   - an empty field leaves its end open, and a field that holds no number counts as empty;
 *   - the first number above the second: no bird fits;
 *   - a bird printed `*` fits a wingspan when `*` is on. Untouched (`null`), `*` is on as soon as
 *     a number is typed and off without one; on with no number, it shows those birds alone.
 */
const reckon = (key: RangeKey, { from, to, star }: TypedFields): number[] => {
    const [lo, hi] = [number(from), number(to)]
    const open = lo === null && hi === null
    const withStar = key === 'wingspan' && (star === null ? !open : star)
    const whole = (lo ?? ENDS[key].lo) === ENDS[key].lo && (hi ?? ENDS[key].hi) === ENDS[key].hi
    const filters = open ? withStar : !(whole && (key !== 'wingspan' || withStar))
    const cards = [...birdCards, ...BonusCards] as { id: number }[]
    return cards.filter(card => {
        if (isBonusCard(card as never) || isHummingbirdCard(card as never))
            return !filters
        if (open && !withStar)
            return true
        if (lo !== null && hi !== null && lo > hi)
            return false
        const value = (card as typeof birdCards[number])[FIELD[key]]
        if (value === '*')
            return withStar
        return !open && (lo === null || lo <= Number(value)) && (hi === null || Number(value) <= hi)
    }).map(card => card.id).sort((a, b) => a - b)
}

const fields = (from: string, to: string, star: boolean | null = null): TypedFields => ({ from, to, star })

describe('a typed range', () => {
    const ALL = birdCards.length + BonusCards.length
    const FLIGHTLESS = birdCards.filter(card => card.Wingspan === '*').length

    it('is reckoned here from the cards the site has: 12 birds printed with a star among them', () => {
        expect(FLIGHTLESS).toBe(12)
        expect(listed(defaultQuery()).length).toBe(ALL)
        expect(reckon('points', fields('', '')).length).toBe(ALL)
    })

    describe('a number in a field', () => {
        it('is read with a point or a comma, and with its point at either end', () => {
            expect(typedNumber('3')).toBe(3)
            expect(typedNumber(' 5 ')).toBe(5)
            expect(typedNumber('2.5')).toBe(2.5)
            expect(typedNumber('4,5')).toBe(4.5)
            expect(typedNumber('.5')).toBe(0.5)
            expect(typedNumber('5.')).toBe(5)
            expect(typedNumber('-3')).toBe(-3)
        })

        it('is no number for anything else, and nothing for an empty field', () => {
            expect(typedNumber('')).toBeNull()
            expect(typedNumber('   ')).toBeNull()
            for (const text of ['abc', '1e3', '<b>', '*', '--', '0x10', '3-5', '.', '-.', '1.2.3', '1 2', '五', '٥'])
                expect(typedNumber(text)).withContext(text).toBeNaN()
        })

        // A Japanese keyboard types digits, a point, a comma and a minus that are as wide as a
        // kana. The search field reads such a text as the plain one, and so does a range's field.
        it('is read from the digits and signs of a full-width keyboard as from the plain ones', () => {
            expect(typedNumber('５')).toBe(5)
            expect(typedNumber('４１')).toBe(41)
            expect(typedNumber('２．５')).toBe(2.5)
            expect(typedNumber('４，５')).toBe(4.5)
            expect(typedNumber('－３')).toBe(-3)
            // A space of that keyboard at either end is a space.
            expect(typedNumber('　７　')).toBe(7)
            expect(typedNumber('　')).toBeNull()
            // What such a field lists is what the plain digits list.
            expect(listed(typed('wingspan', fields('４１', '５０')))).toEqual(listed(typed('wingspan', fields('41', '50'))))
            expect(listed(typed('points', fields('', '５')))).toEqual(listed(typed('points', fields('', '5'))))
        })

        it('is kept to three places and to a hundred thousand either way', () => {
            expect(typedNumber('1.23456')).toBe(1.235)
            expect(typedNumber('9'.repeat(40))).toBe(100000)
            expect(typedNumber('-' + '9'.repeat(40))).toBe(-100000)
        })
    })

    // The ranges a visitor might type, each with what the case is. Every one is held to the reckoning above.
    const CASES: [RangeKey, string, string, boolean | null, string][] = [
        ['points', '3', '5', null, 'a range in the middle'],
        ['points', '0', '0', null, 'one number'],
        ['points', '7', '', null, 'the lower end alone'],
        ['points', '', '2', null, 'the higher end alone'],
        ['points', '12', '15', null, 'a range no bird has'],
        ['points', '6', '2', null, 'the lower number above the higher'],
        ['points', 'abc', '4', null, 'a letter in a field'],
        ['points', '2.5', '4,5', null, 'numbers with a point and with a comma'],
        ['points', '-3', '99999', null, 'numbers far outside what cards hold'],
        ['wingspan', '30', '50', null, 'a range in the middle; "*" untouched, so on'],
        ['wingspan', '30', '50', false, 'the same range, "*" pressed off'],
        ['wingspan', '', '', true, '"*" alone'],
        ['wingspan', '400', '500', false, 'a range no bird has, "*" pressed off'],
        ['wingspan', '400', '500', null, 'the same range, "*" untouched: the flightless birds alone'],
        ['wingspan', '80', '20', null, 'the lower number above the higher'],
        ['wingspan', '100', '', null, 'the lower end alone'],
        ['wingspan', '', '20', null, 'the higher end alone'],
        ['wingspan', 'x', 'y', null, 'letters in both fields'],
        ['points', '.5', '5.', null, 'numbers that begin and end with their point'],
        ['wingspan', '0', '0', null, 'the 0 that the hummingbird cards\' data holds; "*" untouched, so on'],
        ['wingspan', '0', '0', false, 'the same, "*" pressed off'],
        ['wingspan', '1', '5', false, 'a range under what any card holds, "*" pressed off'],
    ]

    it('lists the cards that fit it, for each of twenty-two ranges', () => {
        expect(CASES.length).toBe(22)
        for (const [key, from, to, star, what] of CASES)
            expect(listed(typed(key, fields(from, to, star)))).withContext(`${key} ${from}–${to}: ${what}`)
                .toEqual(reckon(key, fields(from, to, star)))
    })

    it('lists what these cases say of the site\'s cards', () => {
        const count = (key: RangeKey, from: string, to: string, star: boolean | null = null) =>
            listed(typed(key, fields(from, to, star))).length

        // No bird has 12 to 15 points, and a bonus card has no points to fit a range: no card.
        expect(count('points', '12', '15')).toBe(0)
        // The first number above the second fits no bird, a flightless one neither.
        expect(count('points', '6', '2')).toBe(0)
        expect(count('wingspan', '80', '20')).toBe(0)
        // No bird has a wingspan of 400 to 500 cm: with `*` untouched the flightless birds are left.
        expect(count('wingspan', '400', '500')).toBe(FLIGHTLESS)
        expect(count('wingspan', '400', '500', false)).toBe(0)
        expect(count('wingspan', '', '', true)).toBe(FLIGHTLESS)
        // What is no number leaves its end open: letters in both fields are no filter.
        expect(count('wingspan', 'x', 'y')).toBe(ALL)
        // The hummingbird cards' data holds 0, and their card shows no wingspan: a range lists none of them.
        expect(HummingbirdCards.length).toBe(40)
        expect(count('wingspan', '0', '0', false)).toBe(0)
    })

    // Nothing that is typed breaks the list.
    const ODD = ['abc', '1e3', ' 5 ', '-3', '2,5', '５', '9'.repeat(40), '<b>', '*', '--', '0x10', '3-5', '.', '', '.5', '5.', '-.', '1.2.3']

    it('lists the cards that fit it for eighteen odd texts in each of the four fields', () => {
        let tried = 0
        for (const key of ['points', 'wingspan'] as const) {
            for (const text of ODD) {
                for (const end of ['from', 'to'] as const) {
                    const typedIn = { ...fields('', ''), [end]: text }

                    expect(listed(typed(key, typedIn))).withContext(`${key}, ${end}: "${text}"`).toEqual(reckon(key, typedIn))
                    tried++
                }
            }
        }
        expect(tried).toBe(72)
    })

    it('fills both fields at a press on a pill, which lists the cards of that range', () => {
        for (const key of ['points', 'wingspan'] as const) {
            for (const pill of RANGE_PILLS[key]) {
                const pressed = fields(String(pill.min), String(pill.max))

                expect(listed(typed(key, pressed))).withContext(pill.label).toEqual(reckon(key, pressed))
                expect(listed(typed(key, pressed)).length).withContext(pill.label).toBeGreaterThan(0)
                expect(listed(typed(key, pressed)).some(id => BonusCards.some(card => card.id === id))).withContext(pill.label).toBeFalse()
            }
        }
        // Every bird with a number is in exactly one pill of each range.
        for (const key of ['points', 'wingspan'] as const) {
            const numbers = birdCards.map(card => card[FIELD[key]]).filter(value => value !== '*') as number[]
            for (const value of numbers) {
                const holding = RANGE_PILLS[key].filter(pill => pill.min <= value && value <= pill.max)
                expect(holding.length).withContext(`${key} ${value}`).toBe(1)
            }
        }
    })

    describe('in the query', () => {
        it('is the whole range, which filters nothing, while both fields are empty or hold no number', () => {
            for (const key of ['points', 'wingspan'] as const) {
                expect(toQuery(key, fields('', ''))).toEqual(defaultQuery()[key])
                expect(toQuery(key, fields('abc', '<b>'))).toEqual(defaultQuery()[key])
                expect(wholeRange(key, toQuery(key, fields('', '')))).toBe(true)
            }
        })

        it('has the end no card is past for an empty field, and never crosses by an empty field', () => {
            expect(toQuery('points', fields('7', ''))).toEqual({ min: 7, max: 9 })
            expect(toQuery('points', fields('', '2'))).toEqual({ min: 0, max: 2 })
            expect(toQuery('points', fields('12', ''))).toEqual({ min: 12, max: 12 })
            expect(toQuery('points', fields('', '-3'))).toEqual({ min: -3, max: -3 })
            expect(toQuery('wingspan', fields('100', ''))).toEqual({ min: 100, max: 500 })
            expect(toQuery('wingspan', fields('600', ''))).toEqual({ min: 600, max: 600 })
        })

        it('says the flightless birds only where they are said the other way round than a range says them', () => {
            // Left alone: in every typed range, as they always were, and nothing is said of them without one.
            expect(toQuery('wingspan', fields('30', '50'))).toEqual({ min: 30, max: 50 })
            expect(toQuery('wingspan', fields('', ''))).toEqual({ min: 0, max: 500 })
            // Pressed off beside a range, and on without one.
            expect(toQuery('wingspan', fields('30', '50', false))).toEqual({ min: 30, max: 50, flightless: 'out' })
            expect(toQuery('wingspan', fields('', '', true))).toEqual({ min: 0, max: 500, flightless: 'only' })
            // Pressed on beside a range, and off without one, they are as a range has them by itself.
            expect(toQuery('wingspan', fields('30', '50', true))).toEqual({ min: 30, max: 50 })
            expect(toQuery('wingspan', fields('', '', false))).toEqual({ min: 0, max: 500 })
            // The points have no such birds.
            expect(toQuery('points', fields('3', '5', false))).toEqual({ min: 3, max: 5 })
        })

        it('keeps the two numbers as they were typed where the first is the higher, which takes the flightless birds out', () => {
            expect(toQuery('points', fields('6', '2'))).toEqual({ min: 6, max: 2 })
            expect(toQuery('wingspan', fields('80', '20'))).toEqual({ min: 80, max: 20, flightless: 'out' })
            expect(toQuery('wingspan', fields('80', '20', true))).toEqual({ min: 80, max: 20, flightless: 'out' })
        })

        // Two forms that look the same have to give the same list, so the fields keep of `*` only
        // what shows: that it was pressed off beside a range, or on without one.
        it('keeps what was said of the flightless birds only where it is not what they are when they are left alone', () => {
            // Said against what a range does by itself: kept.
            expect(settled('wingspan', fields('30', '50', false))).toEqual(fields('30', '50', false))
            expect(settled('wingspan', fields('', '', true))).toEqual(fields('', '', true))
            // Said the way they are anyway: left alone again.
            expect(settled('wingspan', fields('', '', false))).toEqual(fields('', ''))
            expect(settled('wingspan', fields('30', '50', true))).toEqual(fields('30', '50'))
            expect(settled('wingspan', fields('30', '', true))).toEqual(fields('30', ''))
            // A field that holds no number is an empty field for this.
            expect(settled('wingspan', fields('x', '', false))).toEqual(fields('x', ''))
            expect(settled('wingspan', fields('x', '', true))).toEqual(fields('x', '', true))
            // Left alone stays left alone, and the points have no such birds.
            expect(settled('wingspan', fields('30', '50'))).toEqual(fields('30', '50'))
            expect(settled('points', fields('3', '5', false))).toEqual(fields('3', '5'))
        })

        it('holds the same query settled as it held before, whatever was said of the flightless birds', () => {
            for (const [from, to] of [['', ''], ['30', '50'], ['30', ''], ['', '50'], ['80', '20'], ['x', ''], ['0', '500']])
                for (const star of [null, true, false]) {
                    const typedIn = fields(from, to, star)

                    expect(toQuery('wingspan', settled('wingspan', typedIn))).withContext(JSON.stringify(typedIn))
                        .toEqual(toQuery('wingspan', typedIn))
                }
        })

        // What was pressed and pressed back leaves nothing behind: a range that is typed after it
        // lists what it lists on a page that was just opened.
        it('lists the same cards for a range typed after `*` was pressed on and off as for the range alone', () => {
            const onAndOff = settled('wingspan', { ...settled('wingspan', fields('', '', true)), star: false })
            expect(onAndOff).toEqual(fields('', ''))

            const after = { ...onAndOff, from: '41', to: '50' }
            expect(toQuery('wingspan', after)).toEqual({ min: 41, max: 50 })
            expect(listed(typed('wingspan', after))).toEqual(reckon('wingspan', fields('41', '50')))
        })

        it('reads what the fields hold: the two ends, what is no number, and whether `*` is on', () => {
            expect(readFields('wingspan', fields('30', 'x')))
                .toEqual({ lo: 30, hi: null, open: false, badFrom: false, badTo: true, crossed: false, star: true })
            expect(readFields('wingspan', fields('', '')))
                .toEqual({ lo: null, hi: null, open: true, badFrom: false, badTo: false, crossed: false, star: false })
            expect(readFields('wingspan', fields('', '', true)).star).toBe(true)
            expect(readFields('wingspan', fields('5', '1')).crossed).toBe(true)
            expect(readFields('points', fields('5', '9', true)).star).toBe(false)
        })
    })

    // A range the form is handed from outside (an address, Back) is put into the fields. The fields
    // then need not hold what was typed, letter for letter: they hold what lists the same cards.
    describe('back in the fields', () => {
        it('is empty fields for the range that filters nothing, and `*` on for the flightless birds alone', () => {
            expect(toFields('points', { min: 0, max: 9 })).toEqual(fields('', ''))
            expect(toFields('wingspan', { min: 0, max: 500 })).toEqual(fields('', ''))
            expect(toFields('wingspan', { min: 0, max: 500, flightless: 'only' })).toEqual(fields('', '', true))
        })

        it('leaves an open end empty, and writes both numbers of a range whose first is the higher', () => {
            expect(toFields('points', { min: 7, max: 9 })).toEqual(fields('7', ''))
            expect(toFields('points', { min: 0, max: 2 })).toEqual(fields('', '2'))
            expect(toFields('points', { min: 3, max: 5 })).toEqual(fields('3', '5'))
            expect(toFields('wingspan', { min: 31, max: 40, flightless: 'out' })).toEqual(fields('31', '40', false))
            expect(toFields('wingspan', { min: 0, max: 500, flightless: 'out' })).toEqual(fields('0', '500', false))
            expect(toFields('wingspan', { min: 80, max: 20, flightless: 'out' })).toEqual(fields('80', '20'))
            expect(toFields('points', { min: 6, max: 2 })).toEqual(fields('6', '2'))
        })

        it('holds the same query, and the same cards, as what was typed: for every case, by its address too', () => {
            const tried = [
                ...CASES.map(([key, from, to, star]) => [key, fields(from, to, star)] as const),
                ...(['points', 'wingspan'] as const).flatMap(key => ODD.flatMap(text => [
                    [key, fields(text, '')] as const, [key, fields('', text)] as const, [key, fields(text, '', false)] as const,
                ])),
            ]
            for (const [key, typedIn] of tried) {
                const context = `${key} ${JSON.stringify(typedIn)}`
                const query = typed(key, typedIn)

                // The fields the query's range gives say that range again.
                expect(toQuery(key, toFields(key, query[key]))).withContext(context).toEqual(query[key])
                // The address of the view holds the range, for whoever opens it.
                const address = serialize(toParams({ query, language: 'en' }, HOME))
                const opened = fromParams(address, HOME).query
                expect(opened[key]).withContext(`${context} at ?${address}`).toEqual(query[key])
                expect(listed(opened)).withContext(`${context} at ?${address}`).toEqual(reckon(key, typedIn))
            }
        })
    })

    describe('the line under the fields', () => {
        const held: { [key in RangeKey]: Held } = { points: { lo: 0, hi: 9 }, wingspan: { lo: 8, hi: 303 } }
        const line = (key: RangeKey, from: string, to: string) => rangeLine(key, fields(from, to), held[key])

        it('says nothing while what is typed is a range some bird can have, or nothing is typed', () => {
            expect(line('points', '', '')).toBeNull()
            expect(line('points', '3', '5')).toBeNull()
            expect(line('wingspan', '', '20')).toBeNull()
            expect(line('wingspan', '300', '')).toBeNull()
        })

        it('names what is no number, and that its end is left open', () => {
            const noNumber = '“{text}” is no number: that end is left open.'
            expect(line('points', 'abc', '4')).toEqual({ said: { text: noNumber, fill: { text: 'abc' } }, swap: false })
            expect(line('points', '4', ' 1e3 ')).toEqual({ said: { text: noNumber, fill: { text: '1e3' } }, swap: false })
            expect(line('wingspan', 'x', 'y')).toEqual({
                said: { text: '“{first}” and “{second}” are no numbers: both ends are left open.', fill: { first: 'x', second: 'y' } },
                swap: false,
            })
        })

        it('says where the flightless birds are, to a visitor who types their star into a field of the wingspan', () => {
            const star = 'For the birds printed “*”, press “* flightless” under the fields: a field takes a number.'
            expect(line('wingspan', '*', '')).toEqual({ said: { text: star }, swap: false })
            expect(line('wingspan', '30', '*')).toEqual({ said: { text: star }, swap: false })
            // The star of a full-width keyboard is the star.
            expect(line('wingspan', '＊', '')).toEqual({ said: { text: star }, swap: false })
            // The points have no such birds: there a star is a text that is no number.
            expect(line('points', '*', '').said).toEqual({ text: '“{text}” is no number: that end is left open.', fill: { text: '*' } })
        })

        it('says that no bird fits where the first number is the higher, and offers to swap them', () => {
            expect(line('points', '6', '2'))
                .toEqual({ said: { text: 'From {lo} is above To {hi}: no bird fits.', fill: { lo: 6, hi: 2 } }, swap: true })
            expect(line('wingspan', '80', '20').swap).toBe(true)
        })

        it('says what the birds hold where no bird holds such a number, also of a range with the hummingbird cards\' 0 in it', () => {
            const points = 'No card holds such a number: the site’s birds have {lo} to {hi} points.'
            const wingspan = 'No card holds such a number: the site’s birds have {lo} to {hi} cm, or *.'

            expect(line('points', '12', '15')).toEqual({ said: { text: points, fill: { lo: 0, hi: 9 } }, swap: false })
            expect(line('points', '-3', '-1').said).toEqual({ text: points, fill: { lo: 0, hi: 9 } })
            expect(line('wingspan', '400', '500').said).toEqual({ text: wingspan, fill: { lo: 8, hi: 303 } })
            // 0 to 5 cm is under every bird and holds the 0 of the hummingbird cards' data: their card shows no
            // wingspan, and the list holds none of them under a typed range (bird-filter.ts).
            expect(line('wingspan', '0', '5')).toEqual({ said: { text: wingspan, fill: { lo: 8, hi: 303 } }, swap: false })
            expect(line('wingspan', '', '7').said).toEqual({ text: wingspan, fill: { lo: 8, hi: 303 } })
        })

        it('says "no card" where no bird holds a number of the range, also where the hummingbird cards\' data does', () => {
            let withHummingbirds = 0
            for (const [key, from, to, star] of CASES) {
                const said = rangeLine(key, fields(from, to, star), held[key])?.said
                const text = said && 'text' in said ? said.text : ''
                const ids = new Set(reckon(key, fields(from, to, star)))
                const numbered = birdCards.filter(card => ids.has(card.id) && card[FIELD[key]] !== '*').length
                const crossed = number(from) !== null && number(to) !== null && number(from) > number(to)

                // The cards whose data holds a number of the range: the birds, and the hummingbird cards, whose
                // data holds 0. The line goes by the birds. Where it says that no card holds such a number, no
                // bird's data does; the hummingbird cards' data may, all of them or none, and the list holds no
                // hummingbird card under a typed range (bird-filter.ts), so no listed card holds one.
                const [lo, hi] = [number(from), number(to)]
                const holds = (card: typeof birdCards[number]) => !crossed && !(lo === null && hi === null) && card[FIELD[key]] !== '*'
                    && (lo === null || lo <= Number(card[FIELD[key]])) && (hi === null || Number(card[FIELD[key]]) <= hi)
                const holding = {
                    birds: birdCards.filter(card => !isHummingbirdCard(card as never) && holds(card)).length,
                    hummingbirds: birdCards.filter(card => isHummingbirdCard(card as never) && holds(card)).length,
                }

                if (/^No card holds/.test(text)) {
                    expect(numbered).withContext(`${key} ${from}–${to}`).toBe(0)
                    expect(holding.birds).withContext(`${key} ${from}–${to}`).toBe(0)
                    expect([0, HummingbirdCards.length]).withContext(`${key} ${from}–${to}`).toContain(holding.hummingbirds)
                    withHummingbirds += holding.hummingbirds ? 1 : 0
                }
                if (!numbered && !crossed)
                    expect(/^No card holds/.test(text) || (key === 'wingspan' && star === true)).withContext(`${key} ${from}–${to}`).toBe(true)
            }
            // Some of the cases are ranges that hold the hummingbird cards' 0 and no bird's number.
            expect(withHummingbirds).toBeGreaterThan(0)
        })

        it('names the hummingbird cards for no typed range, of the points or of the wingspan', () => {
            // What the site's birds hold is reckoned from the card data, as the form reckons it.
            const numbers = (key: RangeKey) => birdCards.filter(card => !isHummingbirdCard(card as never))
                .map(card => card[FIELD[key]]).filter(value => typeof value === 'number') as number[]
            const reckoned = (key: RangeKey): Held => ({ lo: Math.min(...numbers(key)), hi: Math.max(...numbers(key)) })
            expect({ points: reckoned('points'), wingspan: reckoned('wingspan') }).toEqual(held)

            const TYPED = ['', '-3', '0', '1', '5', '7', '8', '9', '10', '12', '303', '304', '400', '600']
            const typedIn: [RangeKey, TypedFields][] = [
                ...CASES.map(([key, from, to, star]) => [key, fields(from, to, star)] as [RangeKey, TypedFields]),
                ...(['points', 'wingspan'] as RangeKey[]).flatMap(key => TYPED.flatMap(from => TYPED.flatMap(to =>
                    [null, true, false].map(star => [key, fields(from, to, star)] as [RangeKey, TypedFields])))),
            ]
            const said = { 'no card': 0, 'of a range that holds 0': 0 }
            for (const [key, typedFields] of typedIn) {
                const line = rangeLine(key, typedFields, held[key])?.said
                const text = line && 'text' in line ? line.text : ''
                const context = `${key} ${typedFields.from}–${typedFields.to}`

                expect(text).withContext(context).not.toMatch(/hummingbird|^No bird holds/)
                if (/^No card holds/.test(text)) {
                    // Nothing of the hummingbird cards fills the line either: the lowest and the highest number of a bird.
                    expect(line).withContext(context).toEqual({ text, fill: { lo: held[key].lo, hi: held[key].hi } })
                    const [lo, hi] = [number(typedFields.from), number(typedFields.to)]
                    said['no card']++
                    said['of a range that holds 0'] += (lo === null || lo <= 0) && (hi === null || hi >= 0) ? 1 : 0
                }
            }
            // The line was said, and for ranges that hold the 0 of the hummingbird cards' data: all of the wingspan.
            expect(said['no card']).toBeGreaterThan(100)
            expect(said['of a range that holds 0']).toBeGreaterThan(20)

            // With the card data as it is no range of points says the line and holds 0: the birds' points begin
            // at 0. So here are birds made up to hold 1 to 9 points, which leaves the hummingbird cards' 0 under
            // them, as it is under every wingspan: one rule for both fields.
            const above: Held = { lo: 1, hi: 9 }
            const noCard = { text: 'No card holds such a number: the site’s birds have {lo} to {hi} points.', fill: { lo: 1, hi: 9 } }
            expect(rangeLine('points', fields('0', '0'), above)).toEqual({ said: noCard, swap: false })
            expect(rangeLine('points', fields('', '0'), above).said).toEqual(noCard)
        })
    })

    // What the head of the filter and its chip say of the range.
    describe('in words', () => {
        const words = (key: RangeKey, value: SearchQuery['wingspan']) => rangeWords(key, value)

        it('is nothing for the range that filters nothing', () => {
            expect(words('points', { min: 0, max: 9 })).toBeNull()
            expect(words('wingspan', { min: 0, max: 500 })).toBeNull()
        })

        it('says two numbers, one number, and an open end, for points', () => {
            expect(words('points', { min: 3, max: 5 })).toEqual({ text: '{lo} to {hi}', fill: { lo: 3, hi: 5 } })
            expect(words('points', { min: 4, max: 4 })).toEqual({ plain: '4' })
            expect(words('points', { min: 7, max: 9 })).toEqual({ text: '{n} or more', fill: { n: 7 } })
            expect(words('points', { min: 0, max: 2 })).toEqual({ text: 'up to {n}', fill: { n: 2 } })
        })

        it('says the same in centimetres for the wingspan, and what becomes of the flightless birds', () => {
            expect(words('wingspan', { min: 41, max: 50 })).toEqual({
                text: '{range}, and *', fill: { range: { text: '{lo} to {hi} cm', fill: { lo: 41, hi: 50 } } },
            })
            expect(words('wingspan', { min: 41, max: 50, flightless: 'out' })).toEqual({
                text: '{range}, without *', fill: { range: { text: '{lo} to {hi} cm', fill: { lo: 41, hi: 50 } } },
            })
            expect(words('wingspan', { min: 0, max: 30 }))
                .toEqual({ text: '{range}, and *', fill: { range: { text: 'up to {n} cm', fill: { n: 30 } } } })
            expect(words('wingspan', { min: 101, max: 500 })).toEqual({
                text: '{range}, and *', fill: { range: { text: '{n} cm or more', fill: { n: 101 } } },
            })
            expect(words('wingspan', { min: 45, max: 45 }))
                .toEqual({ text: '{range}, and *', fill: { range: { text: '{n} cm', fill: { n: 45 } } } })
            expect(words('wingspan', { min: 0, max: 500, flightless: 'only' })).toEqual({ text: '* only' })
            expect(words('wingspan', { min: 0, max: 500, flightless: 'out' })).toEqual({
                text: '{range}, without *', fill: { range: { text: '{lo} to {hi} cm', fill: { lo: 0, hi: 500 } } },
            })
        })

        it('says that no bird fits a range whose first number is the higher', () => {
            expect(words('points', { min: 6, max: 2 })).toEqual({
                text: '{range} (no bird: the lower number is the higher)',
                fill: { range: { text: '{lo} to {hi}', fill: { lo: 6, hi: 2 } } },
            })
            expect(words('wingspan', { min: 80, max: 20, flightless: 'out' })).toEqual({
                text: '{range} (no bird: the lower number is the higher)',
                fill: { range: { text: '{lo} to {hi} cm', fill: { lo: 80, hi: 20 } } },
            })
        })
    })
})
