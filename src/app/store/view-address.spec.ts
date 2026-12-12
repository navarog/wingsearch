import { DefaultUrlSerializer } from '@angular/router'
import { SearchQuery } from './app.interfaces'
import BonusCards from '../../assets/data/bonus.json'
import { tryFanArtFilter } from './fan-art-filter'
import { LANGUAGE_CODES } from './languages'
import { tokenize } from './sentence-search'
import {
    AddressView, Home, QUESTION, RANGE_STEPS, VIEW_PARAMS, changedFields, defaultQuery, fromParams, homeView, languageIn, questionIn,
    searchWithView, searchWithoutView, serialize, stepsSet, toParams,
} from './view-address'

// A visitor who owns everything and reads English: for them the plain address is the site's defaults.
const everything = (): Home => ({
    expansion: defaultQuery().expansion,
    promoPack: defaultQuery().promoPack,
    language: 'en',
})

const view = (change: (query: SearchQuery) => void = () => {}, language = 'en'): AddressView => {
    const query = defaultQuery()
    change(query)
    return { query, language }
}

const address = (shown: AddressView, home = everything()) => serialize(toParams(shown, home))

describe('the view in the address', () => {
    // The Fan Art Pack filter is hidden (fan-art-filter.ts), and while it is, the address has no place
    // for it. These hold the address with a place for every field of the query, the filter's among
    // them, so they run with the filter shown, as it is when the flag is set. The describes "with the
    // Fan Art Pack filter hidden" below hold the address as it is without.
    beforeEach(() => tryFanArtFilter(true))
    afterEach(() => tryFanArtFilter())

    it('leaves the address plain for a view that filters nothing', () => {
        expect(toParams(view(), everything())).toEqual([])
        expect(fromParams('', everything())).toEqual(view())
        expect(fromParams('?', everything())).toEqual(view())
    })

    // One row per field of SearchQuery, and per value where the values are written differently: the
    // change, and the address it has to give. Each is also read back.
    const fields: [string, (query: SearchQuery) => void, string][] = [
        ['the search text', query => query.main = 'heron', 'find=heron'],
        ['a search text with a space', query => query.main = 'great blue', 'find=great%20blue'],
        ['a search text with the characters of a query string', query => query.main = 'a&b=c+d#e%f?', 'find=a%26b%3Dc%2Bd%23e%25f%3F'],
        ['a search text that is not Latin', query => query.main = 'ミサゴ', 'find=%E3%83%9F%E3%82%B5%E3%82%B4'],
        // A chip removed from a sentence: its words are searched as plain text (sentence-search.ts).
        ['a removed chip', query => { query.main = 'cheap wetland birds'; query.asText = ['cheap'] },
            'find=cheap%20wetland%20birds&plain=cheap'],
        ['two removed chips, in the order they were removed, one of two words',
            query => { query.main = 'Wetland birds, not Oceania'; query.asText = ['not oceania', 'wetland'] },
            'find=Wetland%20birds,%20not%20Oceania&plain=not%20oceania,wetland'],
        ['a removed chip with a comparison sign in it', query => { query.main = 'owls <=50cm'; query.asText = ['<= 50 cm'] },
            'find=owls%20%3C%3D50cm&plain=%3C%3D%2050%20cm'],
        // A chip's words are the reader's spelling of what was typed: a dash between numbers is `to`, a number
        // stands apart from its unit, and an accent is gone. The search text itself stays as it was typed.
        ['a removed chip for a range typed with a dash',
            query => { query.main = 'wingspan 30cm-50cm'; query.asText = ['wingspan 30 cm to 50 cm'] },
            'find=wingspan%2030cm-50cm&plain=wingspan%2030%20cm%20to%2050%20cm'],
        ['a removed chip with an apostrophe', query => { query.main = 'birds that don\'t eat fish'; query.asText = ['don\'t eat fish'] },
            'find=birds%20that%20don\'t%20eat%20fish&plain=don\'t%20eat%20fish'],
        ['a removed chip of a translated label with an umlaut',
            query => { query.main = '1x zwischen deinen Zügen'; query.asText = ['1 x zwischen deinen zugen'] },
            'find=1x%20zwischen%20deinen%20Z%C3%BCgen&plain=1%20x%20zwischen%20deinen%20zugen'],
        ['one kind switched off', query => query.stats.birds = false, 'kind=hummingbird,bonus'],
        ['one kind left', query => { query.stats.bonuses = false; query.stats.hummingbirds = false }, 'kind=bird'],
        ['no kind left', query => { query.stats.birds = query.stats.bonuses = query.stats.hummingbirds = false }, 'kind='],
        ['the rulings', query => query.stats.rulings = true, 'rulings=on'],
        ['a habitat a bird must have', query => query.stats.habitat.forest = 1, 'habitat=forest'],
        ['a habitat a bird must not have', query => query.stats.habitat.grassland = 2, 'habitat=-grassland'],
        ['three habitats', query => query.stats.habitat = { forest: 2, grassland: 1, wetland: 1 }, 'habitat=-forest,grassland,wetland'],
        ['a food a bird must eat', query => query.food.fish = 1, 'food=fish'],
        ['a food a bird must not eat', query => query.food.seed = 2, 'food=-seed'],
        ['every food', query => query.food = {
            invertebrate: 1, seed: 2, fruit: 1, fish: 2, rodent: 1, nectar: 2, 'wild (food)': 1, 'no-food': 2,
        }, 'food=invertebrate,-seed,fruit,-fish,rodent,-nectar,wild,-none'],
        ['one power colour switched off', query => query.colors.brown = false, 'power=pink,white,teal,yellow'],
        ['one power colour left', query => query.colors = { brown: false, pink: true, white: false, teal: false, yellow: false },
            'power=pink'],
        ['no power colour left', query => query.colors = { brown: false, pink: false, white: false, teal: false, yellow: false },
            'power='],
        ['one nest switched off', query => query.nest.bowl = false, 'nest=cavity,ground,platform,wild,none'],
        ['two nests left', query => query.nest = { bowl: false, cavity: false, ground: true, none: true, platform: false, wild: false },
            'nest=ground,none'],
        ['one beak direction', query => query.beak.right = false, 'beak=left'],
        ['no beak direction', query => query.beak = { left: false, right: false }, 'beak='],
        ['a range of eggs', query => query.eggs = { min: 2, max: 4 }, 'eggs=2-4'],
        ['one number of eggs', query => query.eggs = { min: 3, max: 3 }, 'eggs=3'],
        ['a range of points', query => query.points = { min: 0, max: 5 }, 'points=0-5'],
        ['a range of wingspans', query => query.wingspan = { min: 30, max: 75 }, 'wingspan=30-75'],
        ['a range of food costs', query => query.foodCost = { min: 1, max: 3 }, 'cost=1-3'],
        // A set of steps that is no whole run is written as its numbers; a run is the range it always was.
        ['three numbers of eggs that are no run', query => query.eggs = { min: 0, max: 5, only: [0, 2, 5] }, 'eggs=0,2,5'],
        ['the two ends of the food cost', query => query.foodCost = { min: 0, max: 3, only: [0, 3] }, 'cost=0,3'],
        // A typed range is written as it was typed: any number, also one no card holds.
        ['points that no card holds', query => query.points = { min: 12, max: 40 }, 'points=12-40'],
        ['one number of points', query => query.points = { min: 4, max: 4 }, 'points=4'],
        ['a number below 0', query => query.points = { min: -3, max: 9 }, 'points=-3-9'],
        ['two numbers below 0', query => query.points = { min: -3, max: -1 }, 'points=-3--1'],
        ['a number with a point', query => query.wingspan = { min: 30.5, max: 75 }, 'wingspan=30.5-75'],
        ['a range whose first number is the higher', query => query.points = { min: 7, max: 3 }, 'points=7-3'],
        ['such a range of wingspans, which takes the flightless birds out by itself',
            query => query.wingspan = { min: 50, max: 30, flightless: 'out' }, 'wingspan=50-30'],
        // The birds whose wingspan is printed as `*`: said only where the view says them the other way round.
        ['a range of wingspans without the flightless birds',
            query => query.wingspan = { min: 31, max: 40, flightless: 'out' }, 'wingspan=31-40,-flightless'],
        ['every wingspan without the flightless birds',
            query => query.wingspan = { min: 0, max: 500, flightless: 'out' }, 'wingspan=-flightless'],
        ['the flightless birds alone', query => query.wingspan = { min: 0, max: 500, flightless: 'only' }, 'wingspan=flightless'],
        ['a bonus card', query => query.bonus = [1000], 'bonus=1000'],
        ['two bonus cards, in the order they were chosen', query => query.bonus = [1016, 1000], 'bonus=1016,1000'],
        ['the Fan Art Pack', query => query.fanArt = true, 'fanart=on'],
        ['one expansion switched off', query => query.expansion.oceania = false, 'expansion=base,european,asia,americas'],
        ['the base game alone',
            query => query.expansion = { core: true, european: false, oceania: false, asia: false, americas: false }, 'expansion=base'],
        ['no expansion', query => query.expansion = { core: false, european: false, oceania: false, asia: false, americas: false },
            'expansion='],
        ['one promo pack switched off', query => query.promoPack.promoUS = false, 'promo=asia,ca,europe,nz,uk'],
        ['no promo pack', query => query.promoPack = {
            promoAsia: false, promoCA: false, promoEurope: false, promoNZ: false, promoUK: false, promoUS: false,
        }, 'promo='],
    ]

    fields.forEach(([name, change, written]) => {
        it(`writes ${name} as ?${written} and reads it back`, () => {
            const shown = view(change)

            expect(address(shown)).toBe(written)
            expect(fromParams(written, everything())).toEqual(shown)
            expect(fromParams(new URLSearchParams(written), everything())).toEqual(shown)
        })
    })

    // The table above is written by hand, so a field added to SearchQuery could be missing from it and
    // from the address. This walks the query itself: changing any one value in it has to change the
    // address, and has to come back.
    it('has a place for every value of the query', () => {
        const changes: [string, (query: SearchQuery) => void][] = []
        const walk = (path: string[], value: unknown) => {
            const set = (to: unknown) => (query: SearchQuery) => {
                const parent = path.slice(0, -1).reduce((part, key) => part[key], query)
                parent[path[path.length - 1]] = to
            }
            if (typeof value === 'boolean')
                changes.push([path.join('.'), set(!value)])
            else if (typeof value === 'number' && path.length > 1 && (path[path.length - 1] === 'min' || path[path.length - 1] === 'max'))
                // The next number inwards: the next step of a filter of steps, and of a typed range the next whole number.
                changes.push([path.join('.'), set(path[path.length - 1] === 'min' ? value + 1 : value - 1)])
            else if (typeof value === 'number')
                changes.push([path.join('.'), set(1)], [path.join('.'), set(2)])
            else if (typeof value === 'string')
                changes.push([path.join('.'), set('x')])
            else if (path[0] === 'asText')
                // A removed chip is words of the search text, and counts only beside them.
                changes.push([path.join('.'), query => { query.main = 'x y'; query.asText = ['y'] }])
            else if (Array.isArray(value))
                changes.push([path.join('.'), set([1007])])
            else
                Object.keys(value).forEach(key => walk([...path, key], value[key]))
        }
        walk([], defaultQuery())
        // What a filter of numbers holds beside its two ends is not in the form a first visit shows, so
        // the walk does not come to it: a set of steps that is no run, and the flightless birds said the
        // other way round than a range says them.
        changes.push(
            ['eggs.only', query => query.eggs = { min: 0, max: 6, only: [0, 6] }],
            ['foodCost.only', query => query.foodCost = { min: 0, max: 2, only: [0, 2] }],
            ['wingspan.flightless only', query => query.wingspan = { ...query.wingspan, flightless: 'only' }],
            ['wingspan.flightless out', query => query.wingspan = { ...query.wingspan, flightless: 'out' }],
        )

        // 1 text, 1 removed chip, 1 bonus, 3 habitats x 2, 3 kinds, rulings, 5 + 6 sets, 4 ranges x 2, 5 colours,
        // 8 foods x 2, 6 nests, 2 beaks, Fan Art; and 2 sets of steps and the flightless birds x 2.
        expect(changes.length).toBe(66)
        const seen = new Set<string>()
        for (const [path, change] of changes) {
            const shown = view(change)
            const written = address(shown)

            expect(written).withContext(path).not.toBe('')
            expect(fromParams(written, everything())).withContext(path).toEqual(shown)
            seen.add(written)
        }
        expect(seen.size).withContext('each change has an address of its own').toBe(changes.length)
    })

    it('writes a whole view in a fixed order, short enough to read', () => {
        const shown = view(query => {
            query.main = 'heron'
            query.stats = {
                habitat: { forest: 2, grassland: 0, wetland: 1 }, birds: true, hummingbirds: false, bonuses: false, rulings: true,
            }
            query.food = { ...query.food, fish: 1, seed: 2 }
            query.colors = { brown: true, pink: false, white: true, teal: false, yellow: false }
            query.nest = { bowl: false, cavity: false, ground: true, none: false, platform: true, wild: false }
            query.beak = { left: true, right: false }
            query.eggs = { min: 2, max: 4 }
            query.points = { min: 3, max: 9 }
            query.wingspan = { min: 50, max: 100 }
            query.foodCost = { min: 1, max: 2 }
            query.bonus = [1000, 1016]
            query.fanArt = true
            query.expansion = { core: true, european: true, oceania: false, asia: false, americas: false }
            query.promoPack = { promoAsia: false, promoCA: false, promoEurope: false, promoNZ: false, promoUK: true, promoUS: false }
        }, 'de')
        const written = 'find=heron&kind=bird&rulings=on&habitat=-forest,wetland&food=-seed,fish&power=brown,white&nest=ground,platform'
            + '&beak=left&eggs=2-4&points=3-9&wingspan=50-100&cost=1-2&bonus=1000,1016&fanart=on&expansion=base,european&promo=uk&lang=de'

        expect(address(shown)).toBe(written)
        expect(fromParams(written, everything())).toEqual(shown)
        expect(toParams(shown, everything()).map(([name]) => name)).toEqual(VIEW_PARAMS.filter(name => written.includes(`${name}=`)))
    })

    describe('an address that is broken, or not ours', () => {
        const nothing = [
            'nest=burrow', 'kind=dragon', 'power=purple', 'beak=up', 'habitat=desert', 'habitat=-', 'food=-', 'food=pizza',
            'eggs=', 'eggs=many', 'eggs=-', 'eggs=-2', 'eggs=1-2-3', 'eggs=1e3', 'eggs=2-', 'points=NaN', 'wingspan=big', 'cost=free',
            'bonus=', 'bonus=9999', 'bonus=anatomist', 'bonus=-1000', 'bonus=1000.5', 'rulings=off', 'rulings=yes', 'fanart=maybe',
            'expansion=moon', 'promo=mars', 'lang=xx', 'lang=', 'find=', 'unknown=1', 'utm_source=newsletter', '%', '%E0%A4%A', '&&&', '=',
            '=&=', 'find', 'eggs', 'NEST=bowl', 'FIND=heron', 'find[]=heron', 'constructor=1', '__proto__=1', 'toString=bowl',
            'q=heron', 's=heron', 'search=heron', 'query=heron', 'keyword=heron', 'plain=cheap', 'plain=', 'plain',
        ]

        nothing.forEach(search => {
            it(`reads ?${search} as the plain address, without an error`, () => {
                expect(fromParams(search, everything())).toEqual(view())
                expect(toParams(fromParams(search, everything()), everything())).toEqual([])
            })
        })

        it('keeps what it can read of a parameter and of an address', () => {
            expect(address(fromParams('nest=bowl,burrow', everything()))).toBe('nest=bowl')
            expect(address(fromParams('nest=burrow&beak=left&eggs=many&find=owl&lang=xx', everything()))).toBe('find=owl&beak=left')
            expect(address(fromParams('food=fish,pizza,-seed', everything()))).toBe('food=-seed,fish')
            expect(address(fromParams('bonus=1000,9999,abc,1016', everything()))).toBe('bonus=1000,1016')
        })

        it('reads values in any case, with spaces, and in any order', () => {
            expect(address(fromParams('nest=PLATFORM,%20Bowl', everything()))).toBe('nest=bowl,platform')
            expect(address(fromParams('habitat= -Wetland , forest', everything()))).toBe('habitat=forest,-wetland')
            expect(address(fromParams('lang=DE&rulings=ON&eggs= 2 - 4 ', everything()))).toBe('rulings=on&eggs=2-4&lang=de')
        })

        // A removed chip is a phrase of the search text. One that is not in the text, or that comes without
        // a text, names nothing and is not carried along.
        it('reads a removed chip only beside the search text that holds its words', () => {
            expect(address(fromParams('find=cheap%20wetland%20birds&plain=cheap,forest', everything())))
                .toBe('find=cheap%20wetland%20birds&plain=cheap')
            expect(address(fromParams('find=heron&plain=cheap', everything()))).toBe('find=heron')
            expect(address(fromParams('plain=cheap&nest=bowl', everything()))).toBe('nest=bowl')
            expect(address(fromParams('find=cheap%20wetland%20birds&plain=CHEAP,%20wetland%20,cheap,,', everything())))
                .toBe('find=cheap%20wetland%20birds&plain=cheap,wetland')
            // Whole words only: `wet` is not a word of the text.
            expect(address(fromParams('find=cheap%20wetland%20birds&plain=wet', everything()))).toBe('find=cheap%20wetland%20birds')
            expect(fromParams('find=cheap%20wetland%20birds', everything()).query.asText).toEqual([])
        })

        // Writing leaves such a phrase out as well, so the address alone does not show whether the reader
        // dropped it. The view that is read has to be without it: the form is handed that view, and a view
        // that differs from the one its own address gives is searched again on Back.
        it('hands on no removed chip that the search text does not hold', () => {
            const read = (search: string) => fromParams(search, everything()).query.asText
            expect(read('find=cheap%20wetland%20birds&plain=cheap,forest')).toEqual(['cheap'])
            expect(read('find=heron&plain=cheap')).toEqual([])
            expect(read('find=cheap%20wetland%20birds&plain=wet')).toEqual([])
            expect(read('find=cheap%20wetland%20birds&plain=CHEAP,%20wetland%20,cheap,,')).toEqual(['cheap', 'wetland'])
            for (const search of ['find=heron&plain=cheap', 'find=cheap%20wetland%20birds&plain=wet,cheap,forest']) {
                const once = fromParams(search, everything())
                expect(fromParams(address(once), everything())).toEqual(once)
            }
        })

        it('writes no removed chip whose words have left the search text', () => {
            expect(address(view(query => { query.main = 'cheap forest birds'; query.asText = ['wetland', 'cheap'] })))
                .toBe('find=cheap%20forest%20birds&plain=cheap')
            expect(address(view(query => query.asText = ['cheap']))).toBe('')
        })

        it('takes the first of a parameter or a value given twice', () => {
            expect(address(fromParams('nest=bowl&nest=cavity', everything()))).toBe('nest=bowl')
            expect(address(fromParams('habitat=forest,-forest', everything()))).toBe('habitat=forest')
            expect(address(fromParams('bonus=1000,1000,1016,1000', everything()))).toBe('bonus=1000,1016')
        })

        // Not broken: this is how "none of them" is written.
        it('reads a list with nothing in it as none switched on', () => {
            for (const search of ['nest=', 'nest', 'nest=,,', 'nest=%20']) {
                const { nest } = fromParams(search, everything()).query

                expect(Object.values(nest)).withContext(search).toEqual([false, false, false, false, false, false])
            }
            expect(address(fromParams('nest=,,', everything()))).toBe('nest=')
        })

        it('reads a list that names its default as nothing to say', () => {
            expect(address(fromParams('kind=bird,hummingbird,bonus&nest=bowl,cavity,ground,platform,wild,none', everything()))).toBe('')
            expect(address(fromParams('eggs=0-6&points=0-9&wingspan=0-500&cost=0-3', everything()))).toBe('')
        })
    })

    // Eggs and food cost have a button for each number. A number an address names that has no button
    // goes to the closest one that has, as it did while these were sliders.
    describe('a number that has no step', () => {
        const range = (search: string, field: 'eggs' | 'foodCost') => fromParams(search, everything()).query[field]

        it('past either end is held at that end', () => {
            expect(range('eggs=2-99', 'eggs')).toEqual({ min: 2, max: 6 })
            expect(range('eggs=7-9', 'eggs')).toEqual({ min: 6, max: 6 })
            expect(range('cost=2-4', 'foodCost')).toEqual({ min: 2, max: 3 })
        })

        it('between two steps goes to the closest, and half-way between them outwards', () => {
            expect(range('eggs=2.4-3.6', 'eggs')).toEqual({ min: 2, max: 4 })
            expect(range('cost=0.5-1.2', 'foodCost')).toEqual({ min: 0, max: 1 })
        })

        it('reads a range written backwards', () => {
            expect(range('eggs=4-2', 'eggs')).toEqual({ min: 2, max: 4 })
            expect(address(fromParams('eggs=4-2', everything()))).toBe('eggs=2-4')
        })
    })

    describe('a set of steps', () => {
        const read = (search: string) => fromParams(search, everything()).query

        it('is read from numbers and ranges between commas, in any order and given twice', () => {
            expect(read('eggs=0,2,5').eggs).toEqual({ min: 0, max: 5, only: [0, 2, 5] })
            expect(read('eggs=5,0,2,2').eggs).toEqual({ min: 0, max: 5, only: [0, 2, 5] })
            expect(read('eggs=0-1,4').eggs).toEqual({ min: 0, max: 4, only: [0, 1, 4] })
            expect(read('cost=3,0').foodCost).toEqual({ min: 0, max: 3, only: [0, 3] })
        })

        it('that is a whole run is the range it always was, however it is written', () => {
            expect(read('eggs=2,3,4').eggs).toEqual({ min: 2, max: 4 })
            expect(read('eggs=2-3,4').eggs).toEqual({ min: 2, max: 4 })
            expect(address(fromParams('eggs=4,2,3', everything()))).toBe('eggs=2-4')
            expect(address(fromParams('eggs=0,2,5', everything()))).toBe('eggs=0,2,5')
        })

        it('that holds every number says nothing', () => {
            expect(address(fromParams('eggs=0,1,2,3,4,5,6&cost=0-1,2-3', everything()))).toBe('')
        })

        it('leaves out a part that cannot be read, and says nothing with no part that can', () => {
            expect(read('eggs=1,many,3').eggs).toEqual({ min: 1, max: 3, only: [1, 3] })
            expect(read('eggs=many,few').eggs).toEqual({ min: 0, max: 6 })
        })
    })

    // Points and wingspan are typed. What an address says of them is read as it is written: no number
    // goes to another, and the two keep their order. The site itself only ever wrote the numbers its
    // sliders had, in their order, and those are read as they were.
    describe('a typed range', () => {
        const range = (search: string, field: 'points' | 'wingspan') => fromParams(search, everything()).query[field]

        it('reads every range a slider could write as that range', () => {
            const marks = [0, 30, 40, 50, 65, 75, 100, 500]
            for (const min of marks) {
                for (const max of marks.filter(mark => mark >= min)) {
                    const written = min === max ? `${min}` : `${min}-${max}`
                    expect(range(`wingspan=${written}`, 'wingspan')).withContext(written).toEqual({ min, max })
                }
            }
            for (let min = 0; min <= 9; min++) {
                for (let max = min; max <= 9; max++)
                    expect(range(`points=${min === max ? min : `${min}-${max}`}`, 'points')).toEqual({ min, max })
            }
        })

        it('takes a number that no card holds as it is', () => {
            expect(range('points=77', 'points')).toEqual({ min: 77, max: 77 })
            expect(range('wingspan=40-9000', 'wingspan')).toEqual({ min: 40, max: 9000 })
            expect(range('wingspan=45', 'wingspan')).toEqual({ min: 45, max: 45 })
            expect(range('wingspan=60.5-70', 'wingspan')).toEqual({ min: 60.5, max: 70 })
            expect(range('points=-3-4', 'points')).toEqual({ min: -3, max: 4 })
        })

        it('keeps a number to three places and to a hundred thousand either way', () => {
            expect(range('wingspan=1.23456-2', 'wingspan')).toEqual({ min: 1.235, max: 2 })
            expect(range('points=1-99999999', 'points')).toEqual({ min: 1, max: 100000 })
            expect(range('points=-99999999-5', 'points')).toEqual({ min: -100000, max: 5 })
        })

        it('keeps the order of two numbers: the first above the second fits no bird, a flightless one neither', () => {
            expect(range('points=7-3', 'points')).toEqual({ min: 7, max: 3 })
            expect(range('wingspan=50-30', 'wingspan')).toEqual({ min: 50, max: 30, flightless: 'out' })
            expect(address(fromParams('wingspan=50-30,flightless', everything()))).toBe('wingspan=50-30')
        })

        it('reads the flightless birds alone, and out of a range, and nothing of them beside a range that keeps them', () => {
            expect(range('wingspan=flightless', 'wingspan')).toEqual({ min: 0, max: 500, flightless: 'only' })
            expect(range('wingspan=FLIGHTLESS', 'wingspan')).toEqual({ min: 0, max: 500, flightless: 'only' })
            expect(range('wingspan=-flightless', 'wingspan')).toEqual({ min: 0, max: 500, flightless: 'out' })
            expect(range('wingspan=31-40,-flightless', 'wingspan')).toEqual({ min: 31, max: 40, flightless: 'out' })
            expect(range('wingspan=-flightless,31-40', 'wingspan')).toEqual({ min: 31, max: 40, flightless: 'out' })
            // A range keeps those birds by itself, as it always did.
            expect(range('wingspan=31-40,flightless', 'wingspan')).toEqual({ min: 31, max: 40 })
            expect(address(fromParams('wingspan=31-40,flightless', everything()))).toBe('wingspan=31-40')
            expect(address(fromParams('wingspan=0-500,flightless', everything()))).toBe('wingspan=flightless')
        })

        it('has no word for the flightless birds among the points', () => {
            expect(range('points=flightless', 'points')).toEqual({ min: 0, max: 9 })
            expect(range('points=3-5,-flightless', 'points')).toEqual({ min: 3, max: 5 })
        })
    })

    describe('a visitor with sets and a language of their own', () => {
        const mine = (): Home => ({
            expansion: { core: true, european: true, oceania: false, asia: false, americas: false },
            promoPack: { ...defaultQuery().promoPack, promoUS: false },
            language: 'de',
        })

        it('gets them from the plain address, and the address stays plain', () => {
            const opened = fromParams('', mine())

            expect(opened).toEqual(homeView(mine()))
            expect(opened.query.expansion.oceania).toBe(false)
            expect(opened.query.promoPack.promoUS).toBe(false)
            expect(opened.language).toBe('de')
            expect(toParams(opened, mine())).toEqual([])
        })

        it('has the sets written out once the view filters anything, so the link lists the same cards for anyone', () => {
            const shown = { ...homeView(mine()), query: { ...homeView(mine()).query, fanArt: true } }
            const written = address(shown, mine())

            expect(written).toBe('fanart=on&expansion=base,european&promo=asia,ca,europe,nz,uk')
            expect(fromParams(written, everything()).query).toEqual(shown.query)
            expect(fromParams(written, mine())).toEqual(shown)
        })

        it('gets every set from an address that names none', () => {
            const opened = fromParams('nest=bowl', mine())

            expect(opened.query.expansion).toEqual(defaultQuery().expansion)
            expect(opened.query.promoPack).toEqual(defaultQuery().promoPack)
        })

        // Nothing to say against the site's defaults, and still not this visitor's plain address.
        it('has every set spelled out for the view that shows them all and filters nothing', () => {
            const all = view(() => {}, 'de')
            const written = address(all, mine())

            expect(written).toBe('expansion=base,european,oceania,asia,americas&promo=asia,ca,europe,nz,uk,us')
            expect(fromParams(written, mine())).toEqual(all)
            // For a visitor who owns everything the same address is their plain one.
            expect(address(fromParams(written, everything()))).toBe('')
        })

        it('reads a filter without a search text in their own language', () => {
            expect(address(view(query => query.fanArt = true, 'de'), mine())).not.toContain('lang')
            expect(fromParams('fanart=on', mine()).language).toBe('de')
            expect(fromParams('fanart=on', everything()).language).toBe('en')
        })

        // A text finds cards by their names in one language, so an address with a text says which.
        it('has the language written beside a search text that is not English', () => {
            const shown = homeView(mine())
            shown.query.main = 'Fischadler'

            expect(address(shown, mine())).toBe('find=Fischadler&expansion=base,european&promo=asia,ca,europe,nz,uk&lang=de')
            expect(address(view(query => query.main = 'Fischadler', 'de'), everything())).toBe('find=Fischadler&lang=de')
            expect(fromParams('find=Fischadler&lang=de', everything()).language).toBe('de')
        })

        it('reads a search text without a language as English', () => {
            expect(fromParams('find=osprey', mine()).language).toBe('en')
            expect(address(view(query => query.main = 'osprey', 'en'), everything())).toBe('find=osprey')
        })

        it('keeps a language that is not their own in the address', () => {
            expect(address({ ...homeView(mine()), language: 'en' }, mine()))
                .toBe('expansion=base,european&promo=asia,ca,europe,nz,uk&lang=en')
            expect(address(view(() => {}, 'fr'), everything())).toBe('lang=fr')
            expect(fromParams('lang=fr', everything())).toEqual(view(() => {}, 'fr'))
        })

        // A visitor who has not answered the cookie question keeps nothing, so a language they picked is
        // carried by the address: it is said there also where it is what the plain address would show.
        it('says a language that only the address can hold, their own included', () => {
            const carrying = (language: string, home = everything()): Home => ({ ...home, language, carried: language })

            expect(address(view(() => {}, 'en'), carrying('en'))).toBe('lang=en')
            expect(address(view(() => {}, 'de'), carrying('de'))).toBe('lang=de')
            expect(address(view(query => query.fanArt = true, 'de'), carrying('de'))).toBe('fanart=on&lang=de')
            expect(address(view(query => query.main = 'osprey', 'en'), carrying('en'))).toBe('find=osprey&lang=en')
            // The sets are said beside it where they are not all on: such an address is complete in itself.
            expect(address({ ...homeView(mine()), language: 'de' }, carrying('de', mine())))
                .toBe('expansion=base,european&promo=asia,ca,europe,nz,uk&lang=de')
            // A view in another language than the carried one goes by the rules it always had.
            expect(address(view(() => {}, 'en'), { ...everything(), carried: 'de' })).toBe('')
            expect(address(view(() => {}, 'fr'), { ...everything(), carried: 'de' })).toBe('lang=fr')
            // And it reads back as the same view.
            expect(fromParams('lang=en', carrying('en'))).toEqual(view(() => {}, 'en'))
        })

        it('finds the language an address names', () => {
            expect(languageIn('?find=owl&lang=de')).toBe('de')
            expect(languageIn('lang=JP')).toBe('ja')
            expect(languageIn('?lang=xx')).toBeUndefined()
            expect(languageIn('?find=owl')).toBeUndefined()
            expect(languageIn('')).toBeUndefined()
        })

        // Danish was `dk` and Japanese `jp` until the site took the languages' own codes. Links from
        // then are still about: they open in the language they name, and are written with today's code.
        it('reads a code the site once used for a language, and writes today\'s', () => {
            expect(fromParams('lang=dk', everything()).language).toBe('da')
            expect(fromParams('lang=jp', everything()).language).toBe('ja')
            expect(fromParams('find=Fiskehejre&lang=DK', mine()).language).toBe('da')
            expect(address(fromParams('find=カワウ&lang=jp', everything()))).toBe('find=%E3%82%AB%E3%83%AF%E3%82%A6&lang=ja')
            expect(address(fromParams('lang=dk', everything()))).toBe('lang=da')
            // The old codes name nothing else: `dk` is not a second language beside `da`.
            expect(LANGUAGE_CODES).not.toContain('dk')
            expect(LANGUAGE_CODES).not.toContain('jp')
        })
    })

    describe('random views', () => {
        // mulberry32: a fixed seed, so a failure can be run again.
        const random = (seed: number) => () => {
            seed = seed + 0x6D2B79F5 | 0
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
            return ((t ^ t >>> 14) >>> 0) / 4294967296
        }
        const next = random(20261204)
        const chance = (share: number) => next() < share
        const pick = <T>(from: readonly T[]): T => from[Math.floor(next() * from.length)]
        const texts = [
            'heron', 'great blue heron', 'Fischadler', ' owl ', 'a&b=c', 'x+y', '100%', '#1', 'a,b;c:d@e$f', '?find=', 'ミサゴ', 'żółw',
            'українська', '"quoted" \'text\'', '-forest', 'tab\there', '/card/5', '%20', '%E0%A4%A', '\u{1F426}', '<b>', '  ',
        ]
        const bonusIds = BonusCards.map(card => card.id)
        const typed = [0, 1, 3, 5, 9, 30, 41.5, 100, 303, 500, 1000, -3, -0.25]
        const switches = (values: { [key: string]: boolean }, share: number) =>
            Object.keys(values).forEach(key => values[key] = chance(share))
        const sets = (home: Home, share: number) => {
            switches(home.expansion as unknown as { [key: string]: boolean }, share)
            switches(home.promoPack as unknown as { [key: string]: boolean }, share)
        }

        const randomHome = (): Home => {
            const home = everything()
            if (chance(0.5))
                sets(home, 0.7)
            home.language = chance(0.5) ? 'en' : pick(LANGUAGE_CODES)
            return home
        }

        const randomView = (home: Home): AddressView => {
            const shown = homeView(home)
            const { query } = shown
            if (chance(0.1))
                return shown
            if (chance(0.4))
                query.main = pick(texts)
            // A chip removed from that text: one of its words, as the chip names them.
            if (tokenize(query.main).length && chance(0.3))
                query.asText = [pick(tokenize(query.main))]
            if (chance(0.3)) {
                query.stats.birds = chance(0.6)
                query.stats.hummingbirds = chance(0.6)
                query.stats.bonuses = chance(0.6)
                query.stats.rulings = chance(0.4)
            }
            if (chance(0.3))
                Object.keys(query.stats.habitat).forEach(key => query.stats.habitat[key] = pick([0, 0, 1, 2]))
            if (chance(0.3))
                Object.keys(query.food).forEach(key => query.food[key] = pick([0, 0, 0, 1, 2]))
            if (chance(0.3))
                switches(query.colors, 0.6)
            if (chance(0.3))
                switches(query.nest, 0.6)
            if (chance(0.2))
                switches(query.beak, 0.5)
            for (const field of ['eggs', 'foodCost'] as const) {
                // A set of steps: any of the numbers, as the form holds it.
                if (chance(0.25))
                    query[field] = stepsSet(RANGE_STEPS[field].filter(() => chance(0.5)), RANGE_STEPS[field])
            }
            for (const field of ['points', 'wingspan'] as const) {
                // A typed range: any two numbers, in either order, as they were typed.
                if (chance(0.25))
                    query[field] = { min: pick(typed), max: pick(typed) }
            }
            // The flightless birds, said the other way round: taken out of a range, or alone without one.
            // A range whose first number is the higher takes them out by itself.
            const { min, max } = query.wingspan
            const said = next()
            if (min > max || said < 0.1)
                query.wingspan = { min, max, flightless: 'out' }
            else if (min === 0 && max === 500 && said < 0.2)
                query.wingspan = { min, max, flightless: 'only' }
            if (chance(0.25))
                query.bonus = Array.from(new Set(Array.from({ length: 1 + Math.floor(next() * 4) }, () => pick(bonusIds))))
            query.fanArt = chance(0.15)
            if (chance(0.3)) {
                switches(query.expansion as unknown as { [key: string]: boolean }, 0.6)
                switches(query.promoPack as unknown as { [key: string]: boolean }, 0.6)
            }
            if (chance(0.3))
                shown.language = pick(LANGUAGE_CODES)
            return shown
        }

        it('come back from the address they were written to, for the visitor who wrote it and for anyone else', () => {
            const router = new DefaultUrlSerializer()
            let plain = 0
            for (let i = 0; i < 4000; i++) {
                const home = randomHome()
                const shown = randomView(home)
                const params = toParams(shown, home)
                const search = searchWithView('', params)
                const context = `view ${i}: ${search}`

                // The same visitor: on a reload, or coming back to it with Back.
                expect(fromParams(search, home)).withContext(context).toEqual(shown)
                // Written again, it is the same address: it does not change under the visitor.
                expect(searchWithView(search, toParams(fromParams(search, home), home))).withContext(context).toBe(search)
                // Nothing in it is left for the router, and the router reads the same values out of it.
                expect(searchWithoutView(search)).withContext(context).toBe('')
                expect(router.parse('/' + search).queryParams).withContext(context)
                    .toEqual(Object.fromEntries(params))

                if (!params.length) {
                    plain++
                    continue
                }
                // Someone else, with other sets and another language: the same cards. The language is
                // theirs unless the address says one, or has a text, which is English unless it says.
                const other = randomHome()
                const theirs = fromParams(search, other)
                const said = params.some(([name]) => name === 'lang')

                expect(theirs.query).withContext(context).toEqual(shown.query)
                expect(theirs.language).withContext(context).toBe(said ? shown.language : shown.query.main ? 'en' : other.language)
            }
            // Both kinds were tried.
            expect(plain).toBeGreaterThan(100)
            expect(plain).toBeLessThan(2000)
        })

        // The same views with the Fan Art Pack filter hidden. A view that asks for the filter is written
        // as the view without it, and the address it had while the site had the filter (a link, a
        // bookmark, an entry of the history) is read as that view and written back as its address.
        it('with the Fan Art Pack filter hidden, come back without it, from their address and from the one they had with it', () => {
            let asked = 0
            let onlyTheFilter = 0
            for (let i = 0; i < 4000; i++) {
                const home = randomHome()
                const shown = randomView(home)
                const without: AddressView = { ...shown, query: { ...shown.query, fanArt: false } }
                tryFanArtFilter(true)
                const before = searchWithView('', toParams(shown, home))
                const beforeWithout = searchWithView('', toParams(without, home))
                tryFanArtFilter(false)
                const search = searchWithView('', toParams(shown, home))
                const context = `view ${i}: ${before}`

                expect(search).withContext(context).not.toContain('fanart')
                expect(search).withContext(context).toBe(searchWithView('', toParams(without, home)))
                expect(search).withContext(context).toBe(beforeWithout)
                expect(fromParams(search, home)).withContext(context).toEqual(without)
                // The address from before: the same view without the filter, and that view's address.
                expect(fromParams(before, home)).withContext(context).toEqual(without)
                expect(searchWithView(before, toParams(fromParams(before, home), home))).withContext(context).toBe(search)
                expect(searchWithoutView(before)).withContext(context).toBe('')

                if (shown.query.fanArt) {
                    asked++
                    expect(before).withContext(context).toContain('fanart=on')
                    if (!search)
                        onlyTheFilter++
                    // Someone else who opens it: the same cards, as for any address that says anything.
                    expect(fromParams(before, randomHome()).query).withContext(context).toEqual(without.query)
                }
            }
            // Views that asked for the filter were tried, and among them ones that asked for nothing else.
            expect(asked).toBeGreaterThan(300)
            expect(onlyTheFilter).toBeGreaterThan(3)
        })
    })

    describe('beside the parameters of others', () => {
        it('takes the view out of a query string and leaves the rest as it is written', () => {
            expect(searchWithoutView('')).toBe('')
            expect(searchWithoutView('?')).toBe('')
            expect(searchWithoutView('?find=heron&nest=bowl')).toBe('')
            expect(searchWithoutView('?utm_source=news+letter&find=heron&utm_medium=e%2Dmail&nest=bowl&x')).toBe(
                '?utm_source=news+letter&utm_medium=e%2Dmail&x')
            expect(searchWithoutView('?fbclid=AbC&lang=de')).toBe('?fbclid=AbC')
            // A name is a name however it is encoded.
            expect(searchWithoutView('?%66ind=heron&n%65st=bowl&a=1')).toBe('?a=1')
            expect(searchWithoutView('?%=1&%E0%A4%A=2&find=3')).toBe('?%=1&%E0%A4%A=2')
        })

        it('puts the view after them', () => {
            const params = toParams(view(query => query.main = 'heron'), everything())

            expect(searchWithView('', params)).toBe('?find=heron')
            expect(searchWithView('?utm_source=x', params)).toBe('?utm_source=x&find=heron')
            expect(searchWithView('?find=owl&utm_source=x&nest=bowl', params)).toBe('?utm_source=x&find=heron')
            expect(searchWithView('?find=owl&utm_source=x', [])).toBe('?utm_source=x')
            expect(searchWithView('?find=owl', [])).toBe('')
        })

        it('owns exactly these names', () => {
            expect([...VIEW_PARAMS]).toEqual([
                'find', 'plain', 'kind', 'rulings', 'habitat', 'food', 'power', 'nest', 'beak', 'eggs', 'points', 'wingspan', 'cost',
                'bonus', 'fanart', 'expansion', 'promo', 'lang', 'ask',
            ])
        })

        // The question of the rules question page: no part of a view, and one of the site's names all the
        // same, so that it is taken out of whatever is shown to another script wherever the view is.
        it('owns the name of the rules question, which no view writes or reads', () => {
            expect(QUESTION).toBe('ask')
            expect(searchWithoutView('?ask=Can+I+look+through+the+discard+pile%3F')).toBe('')
            expect(searchWithoutView('?utm_source=x&ask=pink%20power&find=heron')).toBe('?utm_source=x')
            expect(searchWithoutView('?%61sk=pink')).toBe('')

            const asked = fromParams('?ask=heron&nest=bowl', everything())
            expect(asked).toEqual(fromParams('?nest=bowl', everything()))
            expect(toParams(asked, everything()).map(([name]) => name)).toEqual(['nest'])
        })

        it('reads the question of an address, and only under its own name', () => {
            expect(questionIn('')).toBe('')
            expect(questionIn('?find=heron&nest=bowl')).toBe('')
            expect(questionIn('?ask=')).toBe('')
            expect(questionIn('?ask=Can+I+look+through+the+discard+pile%3F&find=heron')).toBe('Can I look through the discard pile?')
            expect(questionIn('?utm_source=x&ask=pink%20power')).toBe('pink power')
            expect(questionIn('?ask=first&ask=second')).toBe('first')
            expect(questionIn('?q=pink+power&query=pink&search=pink')).toBe('')
        })

        // Google's tag, where the Analytics property has "Site search" switched on, looks in the address bar
        // itself for these five names and sends the value it finds as the visitor's search term, whatever
        // page address the site gave it. So the view may not use one of them, for the search text or for
        // anything else; a link that carries one is not read, and the parameter stays as it was written.
        const GOOGLE_READS_AS_A_SEARCH = ['q', 's', 'search', 'query', 'keyword']

        it('owns no name that Google\'s tag reads from the address bar as a site search', () => {
            expect(VIEW_PARAMS.filter(name => GOOGLE_READS_AS_A_SEARCH.includes(name.toLowerCase()))).toEqual([])
        })

        it('writes no such name, whatever the view', () => {
            const shown = view(query => {
                query.main = 'search query keyword q s'
                query.asText = ['keyword']
                query.fanArt = true
            }, 'de')
            const names = toParams(shown, everything()).map(([name]) => name)

            expect(names).toEqual(['find', 'plain', 'fanart', 'lang'])
            expect(names.filter(name => GOOGLE_READS_AS_A_SEARCH.includes(name))).toEqual([])
        })

        GOOGLE_READS_AS_A_SEARCH.forEach(name => {
            it(`leaves ?${name}= to whoever wrote it`, () => {
                const search = `?${name}=heron&nest=bowl`
                const bowlNests = view(query => Object.keys(query.nest).forEach(nest => query.nest[nest] = nest === 'bowl'))

                expect(fromParams(search, everything())).toEqual(bowlNests)
                expect(searchWithoutView(search)).toBe(`?${name}=heron`)
                expect(searchWithView(search, toParams(fromParams(search, everything()), everything()))).toBe(search)
            })
        })
    })

    describe('what changed between two views', () => {
        it('names the fields of the query, and the language', () => {
            expect(changedFields(view(), view())).toEqual([])
            expect(changedFields(view(), view(query => query.main = 'a'))).toEqual(['main'])
            expect(changedFields(view(), view(query => query.stats.habitat.forest = 1))).toEqual(['stats'])
            expect(changedFields(view(), view(query => { query.eggs.min = 1; query.fanArt = true }))).toEqual(['eggs', 'fanArt'])
            expect(changedFields(view(), view(() => {}, 'de'))).toEqual(['language'])
            expect(changedFields(view(query => query.main = 'cheap birds'), view(query => {
                query.main = 'cheap birds'
                query.asText = ['cheap']
            }))).toEqual(['asText'])
        })

        it('does not mind the order the keys were written in, or a Fan Art filter or removed chips that were never set', () => {
            const rebuilt = view(query => {
                query.food = { 'wild (food)': 0, 'no-food': 0, nectar: 0, rodent: 0, fish: 0, fruit: 0, seed: 0, invertebrate: 0 }
                delete query.fanArt
                delete query.asText
            })

            expect(changedFields(view(), rebuilt)).toEqual([])
            expect(toParams(rebuilt, everything())).toEqual([])
        })
    })

    // What the address is while the filter is hidden: it says nothing of it, and an address from when
    // the site had the filter opens as the same view without it.
    describe('with the Fan Art Pack filter hidden', () => {
        const others = fields.filter(([name]) => name !== 'the Fan Art Pack')
        // A visitor who has switched sets off and reads German.
        const mine = (): Home => ({
            expansion: { core: true, european: true, oceania: false, asia: false, americas: false },
            promoPack: { ...defaultQuery().promoPack, promoUS: false },
            language: 'de',
        })

        beforeEach(() => tryFanArtFilter(false))

        it('writes nothing for the filter, whatever else the view says', () => {
            expect(address(view(query => query.fanArt = true))).toBe('')
            expect(address(view(query => { query.main = 'heron'; query.fanArt = true; query.nest.bowl = false }, 'de')))
                .toBe('find=heron&nest=cavity,ground,platform,wild,none&lang=de')
            expect(address({ ...homeView(mine()), query: { ...homeView(mine()).query, fanArt: true } }, mine())).toBe('')
        })

        it('writes and reads every other field as it does with the filter shown', () => {
            expect(others.length).toBe(fields.length - 1)
            others.forEach(([name, change, written]) => {
                const shown = view(change)

                expect(address(shown)).withContext(name).toBe(written)
                expect(fromParams(written, everything())).withContext(name).toEqual(shown)
            })
        })

        it('reads an address that asks for the filter as the same view without it, and writes it back without', () => {
            others.forEach(([name, change, written]) => {
                const shown = view(change)

                for (const search of [`${written}&fanart=on`, `fanart=on&${written}`, `fanart=ON&${written}`]) {
                    const read = fromParams(search, everything())

                    expect(read).withContext(`${name}: ${search}`).toEqual(shown)
                    expect(address(read)).withContext(`${name}: ${search}`).toBe(written)
                    expect(searchWithView(`?${search}`, toParams(read, everything()))).withContext(`${name}: ${search}`).toBe(`?${written}`)
                }
            })
        })

        it('reads the whole view of a long link, an open filter panel\'s worth, without the filter', () => {
            const written = 'find=heron&kind=bird&rulings=on&habitat=-forest,wetland&food=-seed,fish&power=brown,white&nest=ground,platform'
                + '&beak=left&eggs=2-4&points=3-9&wingspan=50-100&cost=1-2&bonus=1000,1016&fanart=on'
                + '&expansion=base,european&promo=uk&lang=de'
            const read = fromParams(written, everything())

            expect(read.query.fanArt).toBe(false)
            expect(address(read)).toBe(written.replace('&fanart=on', ''))
            tryFanArtFilter(true)
            expect(read.query).toEqual({ ...fromParams(written, everything()).query, fanArt: false })
            expect(fromParams(written, everything()).language).toBe(read.language)
        })

        it('reads the filter alone as the plain address for a visitor who has every set', () => {
            expect(fromParams('fanart=on', everything())).toEqual(view())
            expect(toParams(fromParams('fanart=on', everything()), everything())).toEqual([])
            expect(searchWithView('?fanart=on', toParams(fromParams('fanart=on', everything()), everything()))).toBe('')
        })

        // An address that says anything is complete in itself: the sets it does not name are all on. That
        // is how such a link was read with the filter, so it is the same view without the filter.
        it('reads the filter alone as every set, for a visitor whose own sets are fewer', () => {
            const opened = fromParams('fanart=on', mine())

            expect(opened.query).toEqual(defaultQuery())
            expect(opened.language).toBe('de')
            expect(address(opened, mine())).toBe('expansion=base,european,oceania,asia,americas&promo=asia,ca,europe,nz,uk,us')
            // Their own bookmark, which named their sets: their plain address.
            expect(address(fromParams('fanart=on&expansion=base,european&promo=asia,ca,europe,nz,uk', mine()), mine())).toBe('')
        })

        it('reads a value the filter never had as it always did: as nothing', () => {
            expect(fromParams('fanart=maybe', mine())).toEqual(homeView(mine()))
            expect(fromParams('fanart=maybe&nest=bowl', everything())).toEqual(fromParams('nest=bowl', everything()))
        })

        it('still owns the name, so that it is taken out of an address and kept from another script', () => {
            expect([...VIEW_PARAMS]).toContain('fanart')
            expect(searchWithoutView('?utm_source=x&fanart=on')).toBe('?utm_source=x')
            expect(searchWithView('?fanart=on&utm_source=x&find=owl', toParams(fromParams('?fanart=on&utm_source=x&find=owl', everything()),
                everything()))).toBe('?utm_source=x&find=owl')
        })

        it('sees no difference between two views in a filter that only one of them was read with', () => {
            expect(changedFields(fromParams('fanart=on&nest=bowl', everything()), fromParams('nest=bowl', everything()))).toEqual([])
        })
    })
})
