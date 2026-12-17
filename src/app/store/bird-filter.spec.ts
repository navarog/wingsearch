import { initialState } from './app.reducer'
import { SearchQuery } from './app.interfaces'
import { ANY_CARD, BirdFilter, QUERY_KEYS, STATS_KEYS, birdFiltersSet, leavesForABird, offeredPowers } from './bird-filter'
import { tryFanArtFilter } from './fan-art-filter'
import { choose, chooseBeak, chooseStep } from './filter-choice'
import { toQuery } from './typed-range'
import { RANGE_STEPS, defaultQuery, stepsOf, stepsSet } from './view-address'
import { SearchComponent } from '../search/search.component'
import { FilterGroup, whatIsSet } from '../search/what-is-set'

/**
 * Which filters are for a bird (bird-filter.ts): that every key of the query is sorted, that a
 * query which excludes nothing is no such filter, what each control alone says, and that the rule
 * and the row of chips (search/what-is-set.ts) say the same of every query the form can make.
 */

/** The keys of the first group, and the group of the chips that names each. */
const GROUP_OF: { [key: string]: FilterGroup } = {
  colors: 'power', food: 'food', nest: 'nest', eggs: 'eggs', points: 'points', wingspan: 'wingspan', foodCost: 'cost',
  beak: 'beak', fanArt: 'fan-art', habitat: 'habitat',
}
/** The keys of the other group. */
const ANY_CARD_KEYS = ['main', 'asText', 'bonus', 'expansion', 'promoPack', 'birds', 'bonuses', 'hummingbirds', 'rulings']

/** The form, as far as it says which tiles it offers: its own methods, over a query. */
const formOver = (query: SearchQuery): SearchComponent => Object.assign(Object.create(SearchComponent.prototype), { query })

/** What the row of chips names for a query, as the form hands it to `whatIsSet`: the groups of the filters for a bird. */
const chipsOf = (query: SearchQuery): string[] => {
  const form = formOver(query)
  const set = whatIsSet(query, {
    powers: form.offeredPowers().map(tile => tile.value),
    foods: form.offeredFoods().map(tile => tile.value),
    artPack: form.hasFanArtFilter && !!query.fanArt,
  }, [])
  return Array.from(new Set(set.map(filter => filter.group).filter(group => Object.values(GROUP_OF).includes(group)))).sort()
}

const ruleOf = (query: SearchQuery): string[] => birdFiltersSet(query).map(key => GROUP_OF[key]).sort()

const withQuery = (change: (query: SearchQuery) => void): SearchQuery => {
  const query = defaultQuery()
  change(query)
  return query
}

/** Each control of the first group alone away from its start: the key that is set, and whether the hummingbirds leave for it. */
const alone = (said: string, key: string, hummingbirds: boolean, change: (query: SearchQuery) => void) =>
  ({ said, key, hummingbirds, query: withQuery(change) })
const pressed = (step: number, all: number[]) => stepsSet(chooseStep(all, step, all), all)
const POWERS = Object.keys(defaultQuery().colors)
const NESTS = Object.keys(defaultQuery().nest)

const ALONE = [
  alone('one power colour kept', 'colors', true, query => query.colors = choose(query.colors, 'brown', POWERS)),
  alone('no power colour kept, as an address can say it', 'colors', true, query => POWERS.forEach(power => query.colors[power] = false)),
  alone('a food wanted', 'food', true, query => query.food.fish = 1),
  alone('a food unwanted', 'food', true, query => query.food.fish = 2),
  alone('one nest kept', 'nest', true, query => query.nest = choose(query.nest, 'bowl', NESTS)),
  alone('one number of eggs', 'eggs', true, query => query.eggs = pressed(2, RANGE_STEPS.eggs)),
  alone('two numbers of eggs that are no run', 'eggs', true, query => query.eggs = { min: 0, max: 5, only: [0, 5] }),
  alone('points typed', 'points', true, query => query.points = toQuery('points', { from: '7', to: '', star: null })),
  alone('a wingspan typed', 'wingspan', true, query => query.wingspan = toQuery('wingspan', { from: '', to: '30', star: null })),
  alone('a wingspan typed that takes no bird out', 'wingspan', true,
    query => query.wingspan = toQuery('wingspan', { from: '', to: '303', star: null })),
  alone('the flightless birds alone', 'wingspan', true, query => query.wingspan = toQuery('wingspan', { from: '', to: '', star: true })),
  alone('a wingspan without the flightless birds', 'wingspan', true,
    query => query.wingspan = toQuery('wingspan', { from: '41', to: '50', star: false })),
  alone('one food cost', 'foodCost', true, query => query.foodCost = pressed(3, RANGE_STEPS.foodCost)),
  alone('the beak to the left', 'beak', false, query => query.beak = chooseBeak(query.beak, 'left')),
  alone('the beak to the right', 'beak', false, query => query.beak = chooseBeak(query.beak, 'right')),
  alone('the beak neither way', 'beak', false, query => query.beak = chooseBeak(query.beak, 'neither')),
  alone('a habitat wanted', 'habitat', true, query => query.stats.habitat.forest = 1),
  alone('a habitat unwanted', 'habitat', true, query => query.stats.habitat.wetland = 2),
]

const CORE_ALONE = { core: true, european: false, oceania: false, asia: false, americas: false }
const NO_PACK = { promoAsia: false, promoCA: false, promoEurope: false, promoNZ: false, promoUK: false, promoUS: false }

/** Each control outside the group away from its start. */
const OUTSIDE: { said: string, query: SearchQuery }[] = [
  { said: 'a typed word', query: withQuery(query => query.main = 'anatomist') },
  { said: 'a phrase kept as text', query: withQuery(query => { query.main = 'wetland'; query.asText = ['wetland'] }) },
  { said: 'a bonus card the birds have to fit', query: withQuery(query => query.bonus = [1000]) },
  { said: 'a box switched off', query: withQuery(query => query.expansion.oceania = false) },
  { said: 'every box but one switched off', query: withQuery(query => query.expansion = CORE_ALONE) },
  { said: 'a promo pack switched off', query: withQuery(query => query.promoPack.promoUK = false) },
  { said: 'the birds switched off', query: withQuery(query => query.stats.birds = false) },
  { said: 'the hummingbirds switched off', query: withQuery(query => query.stats.hummingbirds = false) },
  { said: 'the bonus cards switched off', query: withQuery(query => query.stats.bonuses = false) },
  { said: 'the rulings switched on', query: withQuery(query => query.stats.rulings = true) },
]

describe('a filter for a bird', () => {
  afterEach(() => tryFanArtFilter())

  describe('the keys of the query', () => {
    const queries = { 'the form\'s first query': defaultQuery(), 'the state\'s first query': initialState.query }

    Object.entries(queries).forEach(([said, query]) => {
      it(`sorts every key of ${said} into one of the two groups`, () => {
        const unsorted = Object.keys(query).filter(key => key !== 'stats' && !(key in QUERY_KEYS))
          .concat(Object.keys(query.stats).filter(key => !(key in STATS_KEYS)).map(key => `stats.${key}`))

        expect(unsorted).withContext('a key of the query that is in neither group: sort it in bird-filter.ts').toEqual([])
      })
    })

    it('sorts no key that the form\'s first query does not have', () => {
      expect(Object.keys(QUERY_KEYS).sort()).toEqual(Object.keys(defaultQuery()).filter(key => key !== 'stats').sort())
      expect(Object.keys(STATS_KEYS).sort()).toEqual(Object.keys(defaultQuery().stats).sort())
    })

    it('has in its first group the controls that read what only a bird card prints, and no other', () => {
      const sorted = { ...QUERY_KEYS, ...STATS_KEYS }
      const first = Object.keys(sorted).filter(key => sorted[key] !== ANY_CARD)

      expect(first.sort()).toEqual(Object.keys(GROUP_OF).sort())
      expect(Object.keys(sorted).filter(key => sorted[key] === ANY_CARD).sort()).toEqual([...ANY_CARD_KEYS].sort())
    })

    it('reads a hummingbird as any bird for the way its beak points, which its card shows, and for nothing else', () => {
      const sorted = { ...QUERY_KEYS, ...STATS_KEYS }
      const shown = Object.keys(GROUP_OF).filter(key => (sorted[key] as BirdFilter).onHummingbird)

      expect(shown).toEqual(['beak'])
    })
  })

  describe('a query that excludes nothing', () => {
    it('is no filter as the form first shows it', () => {
      expect(birdFiltersSet(defaultQuery())).toEqual([])
      expect(leavesForABird(defaultQuery())).toEqual({ bonusCards: false, hummingbirds: false })
    })

    // Its ranges are open to Infinity, where the form's end at the highest number a card can hold.
    it('is no filter as the state first holds it', () => {
      expect(initialState.query.points.max).toBe(Infinity)
      expect(initialState.query.wingspan.max).toBe(Infinity)
      expect(birdFiltersSet(initialState.query)).toEqual([])
      expect(leavesForABird(initialState.query)).toEqual({ bonusCards: false, hummingbirds: false })
    })

    it('is no filter without the two keys that came to the query later', () => {
      const older = defaultQuery()
      delete older.fanArt
      delete older.asText

      expect(birdFiltersSet(older)).toEqual([])
    })

    it('is no filter with the Fan Art Pack switched on while the site does not draw that switch', () => {
      tryFanArtFilter(false)

      expect(birdFiltersSet({ ...defaultQuery(), fanArt: true })).toEqual([])
    })
  })

  describe('a control of the first group alone', () => {
    ALONE.forEach(({ said, query, key, hummingbirds }) => {
      it(`is a filter for a bird: ${said}`, () => {
        expect(birdFiltersSet(query)).toEqual([key])
        expect(leavesForABird(query)).toEqual({ bonusCards: true, hummingbirds })
      })
    })

    it('is a filter for a bird: the Fan Art Pack switched on while the site draws the switch', () => {
      tryFanArtFilter(true)

      expect(birdFiltersSet({ ...defaultQuery(), fanArt: true })).toEqual(['fanArt'])
      expect(leavesForABird({ ...defaultQuery(), fanArt: true })).toEqual({ bonusCards: true, hummingbirds: true })
    })

    it('is a filter for a bird: what a sentence asks beyond the form, with a power asked for or without', () => {
      expect(leavesForABird(defaultQuery(), { power: true })).toEqual({ bonusCards: true, hummingbirds: true })
      expect(leavesForABird(defaultQuery(), { power: false })).toEqual({ bonusCards: true, hummingbirds: false })
    })

    it('keeps the hummingbirds beside a beak only while nothing else is set', () => {
      const query = withQuery(each => { each.beak = chooseBeak(each.beak, 'left'); each.food.fish = 1 })

      expect(birdFiltersSet(query).sort()).toEqual(['beak', 'food'])
      expect(leavesForABird(query)).toEqual({ bonusCards: true, hummingbirds: true })
    })
  })

  describe('a control outside the group', () => {
    OUTSIDE.forEach(({ said, query }) => {
      it(`is no filter for a bird: ${said}`, () => {
        expect(birdFiltersSet(query)).toEqual([])
        expect(leavesForABird(query)).toEqual({ bonusCards: false, hummingbirds: false })
      })
    })
  })

  describe('the power colours that have a tile', () => {
    it('are the form\'s for every choice of sets', () => {
      const sets = [...Object.keys(defaultQuery().expansion), ...Object.keys(defaultQuery().promoPack)]
      const differ: string[] = []

      for (let choice = 0; choice < 2 ** sets.length; choice++) {
        const on = (set: string) => !!(choice & (1 << sets.indexOf(set)))
        const query = withQuery(each => {
          Object.keys(each.expansion).forEach(set => each.expansion[set] = on(set))
          Object.keys(each.promoPack).forEach(set => each.promoPack[set] = on(set))
        })
        const form = formOver(query).offeredPowers().map(tile => tile.value).sort()
        if (offeredPowers(query).sort().join() !== form.join())
          differ.push(`${sets.filter(on).join('+') || 'no set'}: the form offers ${form.join()}, the rule ${offeredPowers(query).join()}`)
      }

      expect(2 ** sets.length).toBe(2048)
      expect(differ).toEqual([])
    })
  })

  describe('the rule and the row of chips', () => {
    it('name the same filter for each control alone', () => {
      ALONE.forEach(({ said, query, key }) => {
        expect(chipsOf(query)).withContext(`the chips, for ${said}`).toEqual([GROUP_OF[key]])
        expect(ruleOf(query)).withContext(`the rule, for ${said}`).toEqual([GROUP_OF[key]])
      })
    })

    it('name no filter for a bird for each control outside the group, and for the query that excludes nothing', () => {
      [{ said: 'the form\'s first query', query: defaultQuery() }, ...OUTSIDE].forEach(({ said, query }) => {
        expect(chipsOf(query)).withContext(`the chips, for ${said}`).toEqual([])
        expect(ruleOf(query)).withContext(`the rule, for ${said}`).toEqual([])
      })
    })

    it('name the Fan Art Pack while the site draws its switch, and not while it does not', () => {
      const query = { ...defaultQuery(), fanArt: true }
      tryFanArtFilter(true)
      expect([chipsOf(query), ruleOf(query)]).toEqual([['fan-art'], ['fan-art']])

      tryFanArtFilter(false)
      expect([chipsOf(query), ruleOf(query)]).toEqual([[], []])
    })

    // The power row is read against the tiles it has: teal and yellow have none while no set with such a power is on.
    it('name no power filter where the colours that are off have no tile, and one as soon as a set brings their tiles', () => {
      const kept = withQuery(query => query.colors = { brown: true, pink: true, white: true, teal: false, yellow: false })
      const core = { ...kept, expansion: CORE_ALONE, promoPack: NO_PACK }

      expect([chipsOf(core), ruleOf(core)]).toEqual([[], []])
      expect([chipsOf(kept), ruleOf(kept)]).toEqual([['power'], ['power']])
    })

    it('name a food that no switched-on set has a tile for, as an address can ask for it', () => {
      const query = withQuery(each => {
        each.food.nectar = 1
        each.expansion = { ...CORE_ALONE }
        each.promoPack = { ...NO_PACK }
      })

      expect([chipsOf(query), ruleOf(query)]).toEqual([['food'], ['food']])
    })

    // Every press a visitor can make, in a long row with a fixed seed: after each, the two are held against each other.
    const walk = (seed: number, presses: number) => {
      let state = seed
      const next = (below: number) => {
        state = (state * 1103515245 + 12345) % 2147483648
        return Math.floor(state / 2147483648 * below)
      }
      const one = <T>(of: T[]): T => of[next(of.length)]
      const typedNumbers = { points: ['', '', '0', '3', '5', '9', '12'], wingspan: ['', '', '0', '10', '41', '303', '500', '600'] }
      const turned = (states: { [name: string]: number }) => {
        const name = one(Object.keys(states))
        states[name] = (states[name] + 1) % 3
      }
      const step = (set: SearchQuery['eggs'], all: number[]) => stepsSet(chooseStep(stepsOf(set, all), one(all), all), all)
      const moves: ((query: SearchQuery) => void)[] = [
        query => query.colors = choose(query.colors, one(POWERS), formOver(query).offeredPowers().map(tile => tile.value)),
        query => query.nest = choose(query.nest, one(NESTS), NESTS),
        query => turned(query.food),
        query => turned(query.stats.habitat),
        query => query.eggs = step(query.eggs, RANGE_STEPS.eggs),
        query => query.foodCost = step(query.foodCost, RANGE_STEPS.foodCost),
        query => query.points = toQuery('points', { from: one(typedNumbers.points), to: one(typedNumbers.points), star: null }),
        query => query.wingspan =
          toQuery('wingspan', { from: one(typedNumbers.wingspan), to: one(typedNumbers.wingspan), star: one([null, null, true, false]) }),
        query => query.beak = chooseBeak(query.beak, one(['left', 'right', 'neither'])),
        query => query.fanArt = !query.fanArt,
        query => { const set = one(Object.keys(query.expansion)); query.expansion[set] = !query.expansion[set] },
        query => { const set = one(Object.keys(query.promoPack)); query.promoPack[set] = !query.promoPack[set] },
        query => { const kind = one(['birds', 'hummingbirds', 'bonuses', 'rulings']); query.stats[kind] = !query.stats[kind] },
        query => query.main = one(['', 'heron', 'anatomist']),
        query => query.bonus = one([[], [1000], [1000, 1023]]),
      ]
      const differ: string[] = []
      const named = new Set<string>()
      let none = 0
      const query = defaultQuery()
      for (let press = 0; press < presses; press++) {
        one(moves)(query)
        // Now and then the form is reset, so that the row also meets each control alone.
        if (next(40) === 0)
          Object.assign(query, defaultQuery())
        const [chips, rule] = [chipsOf(query), ruleOf(query)]
        chips.forEach(group => named.add(group))
        none += chips.length ? 0 : 1
        if (chips.join() !== rule.join())
          differ.push(`after press ${press}: the chips name [${chips.join()}], the rule [${rule.join()}], for ${JSON.stringify(query)}`)
      }
      return { differ: differ.slice(0, 3), named: Array.from(named).sort(), none }
    }

    it('name the same filters after each of 3,000 presses, with the Fan Art Pack\'s switch drawn', () => {
      tryFanArtFilter(true)
      const { differ, named, none } = walk(20261217, 3000)

      expect(differ).toEqual([])
      // The row met every group of the filters for a bird, and the form without one.
      expect(named).toEqual(Object.values(GROUP_OF).sort())
      expect(none).toBeGreaterThan(20)
    })

    it('name the same filters after each of 3,000 presses, as the site is', () => {
      const { differ, named, none } = walk(17122026, 3000)

      expect(differ).toEqual([])
      expect(named).toEqual(Object.values(GROUP_OF).filter(group => group !== 'fan-art').sort())
      expect(none).toBeGreaterThan(20)
    })
  })
})
