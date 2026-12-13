import { appReducer, initialState } from '../store/app.reducer'
import { search } from '../store/app.actions'
import { AppState, BonusCard, SearchQuery } from '../store/app.interfaces'
import { defaultQuery } from '../store/view-address'
import { FOOD_TILES, POWER_TILES } from './filter-tiles'
import { FilterGroup, Lookup, SetFilter, saidInEnglish, sayIt, whatIsSet } from './what-is-set'

// What the filters have set, as one list: the chips over the list, the line at the head of each
// group and the number on the buttons that show the filters are made of it.

const OFFERED = { powers: POWER_TILES.map(tile => tile.value), foods: FOOD_TILES.map(tile => tile.value), artPack: false }
const BONUS = [{ id: 1000, 'Bonus card': 'Anatomist' }, { id: 1016, 'Bonus card': 'Forester' }] as unknown as BonusCard[]

/** A lookup that has no row: every text is English. */
const english: Lookup = {
  transform: (text, fill = {}) => text.replace(/\{(\w+)\}/g, (_whole, place) => String(fill[place] ?? '')),
  inEnglish: () => false,
}
/** A lookup of a language that has some rows. */
const some = (rows: { [text: string]: string }): Lookup => ({
  transform: (text, fill = {}) => (rows[text] ?? text).replace(/\{(\w+)\}/g, (_whole, place) => String(fill[place] ?? '')),
  inEnglish: text => !(text in rows),
})

const set = (change: (query: SearchQuery) => void, offered = OFFERED): SetFilter[] => {
  const query = defaultQuery()
  change(query)
  return whatIsSet(query, offered, BONUS)
}
const says = (filters: SetFilter[]) => filters.map(filter => `${filter.out ? 'not ' : ''}${sayIt(filter.said, english)}`)
const groups = (filters: SetFilter[]) => [...new Set(filters.map(filter => filter.group))]

describe('what the filters have set', () => {
  it('is nothing for the form a first visit shows', () => {
    expect(set(() => {})).toEqual([])
  })

  it('is nothing for a language: the form\'s query holds none', () => {
    expect(Object.keys(defaultQuery())).not.toContain('language')
  })

  describe('a filter of three states', () => {
    it('is an entry while it is on, and one that says "not" while its birds are left out', () => {
      expect(says(set(query => query.food.fish = 1))).toEqual(['fish'])
      expect(says(set(query => query.food.fish = 2))).toEqual(['not fish'])
      expect(says(set(query => { query.stats.habitat.forest = 2; query.stats.habitat.wetland = 1 }))).toEqual(['not Forest', 'Wetland'])
    })

    it('has the tile\'s picture, and goes back to "not asked for" when it is taken off', () => {
      const [fish] = set(query => query.food.fish = 2)
      const query = { ...defaultQuery(), food: { ...defaultQuery().food, fish: 2, seed: 1 } }

      expect(fish.picture).toBe('assets/icons/png/fish.webp')
      expect(fish.out).toBe(true)
      expect(fish.without(query).food).toEqual({ ...defaultQuery().food, seed: 1 })
      // The query it was handed is as it was.
      expect(query.food.fish).toBe(2)
    })
  })

  describe('a group a bird has one value of', () => {
    it('has an entry for each value it keeps while it filters, and none while it shows everything', () => {
      expect(says(set(query => query.nest = { bowl: false, cavity: false, ground: true, none: false, platform: true, wild: false })))
        .toEqual(['ground nest', 'platform nest'])
      expect(says(set(query => query.colors = { brown: false, pink: false, white: false, teal: false, yellow: true })))
        .toEqual(['yellow power'])
    })

    it('shows everything again when its last value is taken off', () => {
      const one = { ...defaultQuery(), nest: { bowl: false, cavity: false, ground: true, none: false, platform: false, wild: false } }
      const [ground] = whatIsSet(one, OFFERED, BONUS)

      expect(ground.without(one).nest).toEqual(defaultQuery().nest)

      const two = { ...one, nest: { ...one.nest, platform: true } }
      expect(whatIsSet(two, OFFERED, BONUS)[0].without(two).nest).toEqual({ ...one.nest, ground: false, platform: true })
    })

    it('is one entry with no value kept, as an address can say it: "not" and the group\'s name, which shows everything again', () => {
      const none = { ...defaultQuery(), colors: { brown: false, pink: false, white: false, teal: false, yellow: false } }
      const powers = whatIsSet(none, OFFERED, BONUS)

      expect(says(powers)).toEqual(['not Power colour'])
      expect(powers.map(filter => [filter.group, filter.id, filter.out, sayIt(filter.short, english)]))
        .toEqual([['power', 'power:none', true, 'any']])
      expect(powers[0].without(none).colors).toEqual(defaultQuery().colors)
      expect(says(set(query => query.nest = { bowl: false, cavity: false, ground: false, none: false, platform: false, wild: false })))
        .toEqual(['not Nest'])
      // Judged by the colours that have a tile: with those three off and a colour without a tile on, no bird is left either.
      const base = { ...OFFERED, powers: ['brown', 'pink', 'white'] }
      expect(says(set(query => query.colors = { brown: false, pink: false, white: false, teal: true, yellow: false }, base)))
        .toEqual(['not Power colour'])
    })

    it('judges "everything" by the colours that have a tile, and has no entry for a colour without one', () => {
      const base = { ...OFFERED, powers: ['brown', 'pink', 'white'] }
      // Teal and yellow picked away while they had a tile: no bird of the sets that are left has them.
      expect(set(query => query.colors = { brown: true, pink: true, white: true, teal: false, yellow: false }, base)).toEqual([])
      expect(says(set(query => query.colors = { brown: true, pink: false, white: false, teal: true, yellow: false }, base)))
        .toEqual(['brown power'])
    })
  })

  describe('a group of switches that are on from the start', () => {
    it('has no entry while every switch is on', () => {
      expect(groups(set(() => {}))).toEqual([])
    })

    it('has an entry for each switch that is on once one is off: the kinds of card, the expansions and the promo packs', () => {
      expect(says(set(query => query.stats.bonuses = false))).toEqual(['birds', 'hummingbirds'])
      expect(says(set(query => query.expansion.oceania = false))).toEqual(['Base game', 'European expansion', 'Asia', 'Americas expansion'])
      const four = { promoAsia: false, promoUK: false, promoCA: false, promoEurope: false }
      expect(says(set(query => query.promoPack = { ...query.promoPack, ...four }))).toEqual(['Birds of New Zealand', 'Birds of U.S.A.'])
    })

    it('is one entry with every switch off, which says "not" and the group\'s name and puts every switch on again', () => {
      const none = { ...defaultQuery(), stats: { ...defaultQuery().stats, birds: false, hummingbirds: false, bonuses: false } }
      const kinds = whatIsSet(none, OFFERED, BONUS)

      expect(says(kinds)).toEqual(['not Card kind'])
      expect(kinds.map(filter => [filter.group, filter.id, filter.out, sayIt(filter.short, english)]))
        .toEqual([['kind', 'kind:none', true, 'any']])
      const back = kinds[0].without(none)
      expect([back.stats.birds, back.stats.hummingbirds, back.stats.bonuses]).toEqual([true, true, true])
      expect(whatIsSet(back, OFFERED, BONUS)).toEqual([])

      // The sets: no expansion, and no promo pack.
      const off = <Group extends object>(group: Group) =>
        Object.fromEntries(Object.keys(group).map(each => [each, false])) as unknown as Group
      const sets = set(query => {
        query.expansion = off(query.expansion)
        query.promoPack = off(query.promoPack)
      })
      expect(says(sets)).toEqual(['not Expansions', 'not Promo packs'])
      const without = { ...defaultQuery(), promoPack: off(defaultQuery().promoPack) }
      expect(whatIsSet(without, OFFERED, BONUS)[0].without(without).promoPack).toEqual(defaultQuery().promoPack)
    })

    it('switches the entry\'s switch off when it is taken off, and every switch on again when it was the last', () => {
      const two = { ...defaultQuery(), stats: { ...defaultQuery().stats, bonuses: false } }
      const [birds] = whatIsSet(two, OFFERED, BONUS)
      const one = birds.without(two)

      expect([one.stats.birds, one.stats.hummingbirds, one.stats.bonuses]).toEqual([false, true, false])
      const [hummingbirds] = whatIsSet(one, OFFERED, BONUS)
      const none = hummingbirds.without(one)
      expect([none.stats.birds, none.stats.hummingbirds, none.stats.bonuses]).toEqual([true, true, true])
      // The rulings and the habitats are not the kinds' to touch.
      expect(none.stats.rulings).toBe(false)
      expect(none.stats.habitat).toEqual(defaultQuery().stats.habitat)
    })
  })

  describe('a set of steps', () => {
    it('is one entry, which says one number, a run, or the numbers', () => {
      expect(says(set(query => query.eggs = { min: 1, max: 1 }))).toEqual(['1 egg'])
      expect(says(set(query => query.eggs = { min: 3, max: 3 }))).toEqual(['3 eggs'])
      expect(says(set(query => query.eggs = { min: 2, max: 4 }))).toEqual(['2 to 4 eggs'])
      expect(says(set(query => query.eggs = { min: 0, max: 5, only: [0, 2, 5] }))).toEqual(['0, 2, 5 eggs'])
      expect(says(set(query => query.foodCost = { min: 1, max: 1 }))).toEqual(['cost 1'])
      expect(says(set(query => query.foodCost = { min: 0, max: 2 }))).toEqual(['cost 0 to 2'])
      expect(says(set(query => query.foodCost = { min: 0, max: 3, only: [0, 3] }))).toEqual(['cost 0, 3'])
    })

    it('is taken off whole', () => {
      const query = { ...defaultQuery(), eggs: { min: 0, max: 5, only: [0, 2, 5] } }

      expect(whatIsSet(query, OFFERED, BONUS)[0].without(query).eggs).toEqual({ min: 0, max: 6 })
    })
  })

  describe('a typed range', () => {
    it('is one entry, with what becomes of the flightless birds in it', () => {
      expect(says(set(query => query.points = { min: 3, max: 5 }))).toEqual(['points 3 to 5'])
      expect(says(set(query => query.points = { min: 7, max: 9 }))).toEqual(['points 7 or more'])
      expect(says(set(query => query.wingspan = { min: 41, max: 50 }))).toEqual(['wingspan 41 to 50 cm, and *'])
      expect(says(set(query => query.wingspan = { min: 41, max: 50, flightless: 'out' }))).toEqual(['wingspan 41 to 50 cm, without *'])
    })

    it('is one entry for the flightless birds alone', () => {
      const alone = set(query => query.wingspan = { min: 0, max: 500, flightless: 'only' })

      expect(says(alone)).toEqual(['wingspan * only'])
      const only = { ...defaultQuery(), wingspan: { min: 0, max: 500, flightless: 'only' as const } }
      expect(alone[0].without(only).wingspan).toEqual({ min: 0, max: 500 })
    })

    it('says at the head of its group the range without the group\'s name', () => {
      const [points] = set(query => query.points = { min: 3, max: 5 })

      expect(sayIt(points.short, english)).toBe('3 to 5')
    })
  })

  describe('the way a beak points', () => {
    it('is one entry while the two switches are not both on, and none while they are', () => {
      expect(says(set(query => query.beak = { left: true, right: false }))).toEqual(['beak facing left'])
      expect(says(set(query => query.beak = { left: false, right: true }))).toEqual(['beak facing right'])
      expect(says(set(query => query.beak = { left: false, right: false }))).toEqual(['Beak direction: Neither'])
      expect(set(query => query.beak = { left: true, right: true })).toEqual([])
    })

    it('puts both switches on again when it is taken off, whichever it was', () => {
      for (const beak of [{ left: true, right: false }, { left: false, right: true }, { left: false, right: false }]) {
        const query = { ...defaultQuery(), beak }
        const [entry, ...more] = whatIsSet(query, OFFERED, BONUS)

        expect(more).toEqual([])
        expect(entry.without(query).beak).toEqual({ left: true, right: true })
      }
    })
  })

  it('has an entry for each chosen bonus card, by the card\'s name, which no language changes', () => {
    const chosen = set(query => query.bonus = [1016, 1000])

    expect(says(chosen)).toEqual(['fits Forester', 'fits Anatomist'])
    expect(chosen[0].without({ ...defaultQuery(), bonus: [1016, 1000] }).bonus).toEqual([1000])
    expect(sayIt(chosen[0].said, some({ 'fits {name}': 'passt zu {name}' }))).toBe('passt zu Forester')
  })

  // Whether the site has the Fan Art Pack filter is the form's to ask (store/fan-art-filter.ts):
  // this list is told that the switch is drawn and on, and reads nothing of the filter itself.
  it('has an entry for the rulings, and for the Fan Art Pack only where the form says its switch is on', () => {
    expect(says(set(query => query.stats.rulings = true))).toEqual(['Official rulings'])
    expect(set(query => query.fanArt = true)).toEqual([])
    const on = set(query => query.fanArt = true, { ...OFFERED, artPack: true })
    expect(says(on)).toEqual(['Fan Art Pack'])
    expect(on[0].without({ ...defaultQuery(), fanArt: true }).fanArt).toBe(false)
  })

  it('lists the groups in the order they stand in the filters', () => {
    const all = set(query => {
      query.stats = { habitat: { forest: 1, grassland: 0, wetland: 0 }, birds: true, hummingbirds: false, bonuses: true, rulings: true }
      query.food.seed = 2
      query.nest.bowl = false
      query.colors.pink = false
      query.eggs = { min: 2, max: 2 }
      query.points = { min: 0, max: 5 }
      query.wingspan = { min: 30, max: 500 }
      query.foodCost = { min: 1, max: 3 }
      query.beak.left = false
      query.bonus = [1000]
      query.expansion.asia = false
      query.promoPack.promoUS = false
    })
    const order: FilterGroup[] = [
      'kind', 'habitat', 'food', 'nest', 'power', 'eggs', 'points', 'wingspan', 'cost', 'beak', 'bonus', 'expansions', 'packs', 'rulings',
    ]

    expect(groups(all)).toEqual(order)
    expect(new Set(all.map(filter => filter.id)).size).toBe(all.length)
  })

  // Through the real reducer and cards: an entry that is taken off leaves the list that the form
  // gives without that filter, and with every entry taken off the list is the whole one.
  it('leaves, with one entry taken off, the list of the same form without that filter', () => {
    const count = (query: SearchQuery) => {
      const state: AppState = appReducer(initialState, search(query))
      return state.displayedCards.length + state.displayedCardsHidden.length
    }
    const query: SearchQuery = {
      ...defaultQuery(),
      food: { ...defaultQuery().food, fish: 1 },
      nest: { bowl: false, cavity: false, ground: false, none: false, platform: true, wild: true },
      wingspan: { min: 41, max: 100, flightless: 'out' },
      eggs: { min: 1, max: 4, only: [1, 2, 4] },
      beak: { left: true, right: false },
    }
    const entries = whatIsSet(query, OFFERED, BONUS)
    expect(says(entries))
      .toEqual(['fish', 'platform nest', 'wild nest', '1, 2, 4 eggs', 'wingspan 41 to 100 cm, without *', 'beak facing left'])

    const without = (field: keyof SearchQuery) => count({ ...query, [field]: defaultQuery()[field] })
    expect(count(entries[0].without(query))).toBe(without('food'))
    expect(count(entries[3].without(query))).toBe(without('eggs'))
    expect(count(entries[4].without(query))).toBe(without('wingspan'))
    expect(count(entries[5].without(query))).toBe(without('beak'))
    expect(count(entries[2].without(entries[1].without(query)))).toBe(without('nest'))
    // Each of them takes something out of the list.
    for (const entry of [entries[0], entries[3], entries[4], entries[5]])
      expect(count(entry.without(query))).toBeGreaterThan(count(query))

    let left = query
    for (let entry = whatIsSet(left, OFFERED, BONUS)[0]; entry; entry = whatIsSet(left, OFFERED, BONUS)[0])
      left = entry.without(left)
    expect(left).toEqual(defaultQuery())
  })

  describe('said in another language', () => {
    it('looks each text up and fills its places after that, also a place that holds a text of its own', () => {
      const [wingspan] = set(query => query.wingspan = { min: 41, max: 50 })
      const german = some({
        'wingspan {range}': 'Spannweite {range}', '{range}, and *': '{range}, und *', '{lo} to {hi} cm': '{lo} bis {hi} cm',
      })

      expect(sayIt(wingspan.said, german)).toBe('Spannweite 41 bis 50 cm, und *')
      expect(saidInEnglish(wingspan.said, german)).toBe(false)
    })

    it('is English where the language has none of its texts, and neither where it has one and lacks another', () => {
      const [wingspan] = set(query => query.wingspan = { min: 41, max: 50 })

      expect(saidInEnglish(wingspan.said, some({}))).toBe(true)
      expect(saidInEnglish(wingspan.said, some({ 'wingspan {range}': 'Spannweite {range}' }))).toBe(false)
      expect(sayIt(wingspan.said, some({ 'wingspan {range}': 'Spannweite {range}' }))).toBe('Spannweite 41 to 50 cm, and *')
    })

    it('says of a bird\'s name and of a number nothing about a language', () => {
      expect(saidInEnglish({ plain: '4' }, some({}))).toBe(false)
      expect(saidInEnglish(4, some({}))).toBe(false)
      expect(sayIt({ plain: 'Forester' }, some({}))).toBe('Forester')
    })

    it('joins the name of the beak that points neither way from two texts, each in its own language', () => {
      const [neither] = set(query => query.beak = { left: false, right: false })

      expect(sayIt(neither.said, some({ 'Beak direction': 'Schnabelrichtung' }))).toBe('Schnabelrichtung: Neither')
      expect(saidInEnglish(neither.said, some({ 'Beak direction': 'Schnabelrichtung' }))).toBe(false)
      expect(saidInEnglish(neither.said, some({}))).toBe(true)
    })
  })
})
