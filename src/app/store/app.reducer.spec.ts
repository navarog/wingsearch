import { appReducer, initialState } from './app.reducer'
import * as appActions from './app.actions'
import {
  AppState, BirdCard, BonusCard, CardType, LeftBeakDirections, RightBeakDirections, RulingCard, SearchQuery,
  englishOnly, notPrinted, writerOf, isBirdCard, isBonusCard, isBirdOrHummingbirdCard, isHummingbirdCard, isRulingCard
} from './app.interfaces'
import { offeredPowers } from './bird-filter'
import { bonusSearchMap } from './bonus-search-map'
import { generalRulings } from './card-data'
import { hasFanArtCard } from './fan-art'
import { tryFanArtFilter } from './fan-art-filter'
import { choose, chooseBeak, chooseStep } from './filter-choice'
import { toQuery } from './typed-range'
import { RANGE_STEPS, defaultQuery, stepsOf, stepsSet } from './view-address'

/**
 * Characterization tests for the search/filter/pagination reducer.
 *
 * These pin down what the reducer does *today*, including behaviour that is
 * arguably wrong. Where a known open issue contradicts the pinned behaviour it
 * is called out in a comment so the test can be flipped deliberately when the
 * bug is fixed, rather than silently masking a regression.
 */

const SLICE_WINDOW = 18
const TOTAL_BIRDS = 707
const TOTAL_HUMMINGBIRDS = 40
const TOTAL_BONUS = 61
const TOTAL_CARDS = TOTAL_BIRDS + TOTAL_HUMMINGBIRDS + TOTAL_BONUS
// Birds with a card in the Fan Art Pack, by `Fan Art Pack?` in master.json and wingspan-card-list.xlsx
// alike, and the number of illustrations Stonemaier's own description of the pack gives.
const TOTAL_FAN_ART = 255

type SearchAction = ReturnType<typeof appActions.search>

/** `stats` is partial in its own right, so a spec can flip one toggle and leave the rest alone. */
type SearchOverrides = Partial<Omit<SearchAction, 'stats'>> & { stats?: Partial<SearchAction['stats']> }

const allExpansions = () => ({
  core: true, european: true, oceania: true, asia: true, americas: true,
})

const allPromoPacks = () => ({
  promoAsia: true, promoCA: true, promoEurope: true,
  promoNZ: true, promoUS: true, promoUK: true,
})

const noExpansions = () => ({
  core: false, european: false, oceania: false, asia: false, americas: false,
})

const noPromoPacks = () => ({
  promoAsia: false, promoCA: false, promoEurope: false,
  promoNZ: false, promoUS: false, promoUK: false,
})

/** Every card type shown, no habitat filter, rulings off -- the form's own defaults. */
const allStats = () => ({
  habitat: { forest: 0, grassland: 0, wetland: 0 },
  birds: true,
  bonuses: true,
  hummingbirds: true,
  rulings: false,
})

/**
 * A search action that excludes nothing, so each spec can vary exactly one
 * dimension. Ranges are the form's own, as a first visit shows them: any other
 * end is a number a visitor typed, which is a filter for a bird (bird-filter.ts)
 * also where no bird is past it, as 303 cm, the longest wingspan in the card
 * data, would be. `stats` is merged rather than replaced, so a spec that varies
 * one toggle need not restate the others.
 */
const searchAction = (overrides: SearchOverrides = {}): SearchAction => appActions.search({
  main: '',
  bonus: [],
  expansion: allExpansions(),
  promoPack: allPromoPacks(),
  eggs: { min: 0, max: 6 },
  points: { min: 0, max: 9 },
  wingspan: { min: 0, max: 500 },
  foodCost: { min: 0, max: 3 },
  colors: { brown: true, pink: true, white: true, teal: true, yellow: true },
  food: {
    invertebrate: 0, seed: 0, fruit: 0, fish: 0,
    rodent: 0, nectar: 0, 'wild (food)': 0, 'no-food': 0,
  },
  nest: { bowl: true, cavity: true, ground: true, none: true, platform: true, wild: true },
  beak: { left: true, right: true },
  ...overrides,
  stats: { ...allStats(), ...overrides.stats },
} as any)

/** Filters are applied before pagination, so assert against both halves. */
const allResults = (state: AppState): (BirdCard | BonusCard | RulingCard)[] =>
  state.displayedCards.concat(state.displayedCardsHidden)

const search = (overrides: SearchOverrides = {}, from: AppState = initialState): AppState =>
  appReducer(from, searchAction(overrides))

const names = (state: AppState): string[] =>
  allResults(state).filter(isBirdOrHummingbirdCard).map(card => card['Common name'])

describe('appReducer', () => {

  describe('initialState', () => {
    it('holds every bird, hummingbird and bonus card', () => {
      expect(initialState.birdCards.length).toBe(TOTAL_BIRDS + TOTAL_HUMMINGBIRDS)
      expect(initialState.bonusCards.length).toBe(TOTAL_BONUS)
    })

    it('shows the first page and hides the rest', () => {
      expect(initialState.displayedCards.length).toBe(SLICE_WINDOW)
      expect(initialState.displayedCardsHidden.length).toBe(TOTAL_CARDS - SLICE_WINDOW)
      expect(initialState.scrollDisabled).toBe(false)
    })

    // Only ever the starting value -- SearchComponent dispatches the real form state during
    // bootstrap -- so it is deliberately permissive rather than a copy of the form's defaults.
    it('starts from a query that excludes nothing', () => {
      expect(initialState.query.main).toBe('')
      expect(initialState.query.bonus).toEqual([])
      expect(initialState.query.eggs.max).toBe(Infinity)
    })

    it('counts each card type in the stats', () => {
      expect(initialState.displayedStats.birdCards).toBe(TOTAL_BIRDS)
      expect(initialState.displayedStats.hummingbirdCards).toBe(TOTAL_HUMMINGBIRDS)
      expect(initialState.displayedStats.bonusCards).toBe(TOTAL_BONUS)
    })
  })

  describe('search with an empty query', () => {
    it('falls back to the full card list', () => {
      expect(allResults(search()).length).toBe(TOTAL_CARDS)
    })

    it('paginates to the slice window', () => {
      const state = search()

      expect(state.displayedCards.length).toBe(SLICE_WINDOW)
      expect(state.displayedCardsHidden.length).toBe(TOTAL_CARDS - SLICE_WINDOW)
    })

    it('records the expansion selection it was called with', () => {
      const expansion = { ...allExpansions(), asia: false }

      expect(search({ expansion }).expansion).toEqual(expansion)
    })
  })

  describe('text search', () => {
    it('matches on common name', () => {
      expect(names(search({ main: 'Osprey' }))).toContain('Osprey')
    })

    it('matches on scientific name', () => {
      // Osprey's scientific name is Pandion haliaetus.
      expect(names(search({ main: 'Pandion' }))).toContain('Osprey')
    })

    it('matches on power text', () => {
      const results = names(search({ main: 'birdfeeder' }))

      expect(results.length).toBeGreaterThan(0)
    })

    it('ignores diacritics', () => {
      expect(names(search({ main: 'Kakapo' }))).toContain('Kākāpō')
    })

    it('returns bonus cards matching the same query', () => {
      const results = allResults(search({ main: 'Anatomist' })).filter(isBonusCard)

      expect(results.map(card => card['Bonus card'])).toContain('Anatomist')
    })

    it('narrows the result set well below the full list', () => {
      expect(allResults(search({ main: 'Osprey' })).length).toBeLessThan(TOTAL_CARDS)
    })
  })

  describe('expansion and promo pack filters', () => {
    it('keeps only cards from the enabled expansions', () => {
      const state = search({
        expansion: { ...noExpansions(), core: true },
        promoPack: noPromoPacks(),
      })

      expect(allResults(state).length).toBeGreaterThan(0)
      allResults(state).forEach(card => expect((card as BirdCard | BonusCard).Set).toBe('core'))
    })

    it('keeps only cards from the enabled promo packs', () => {
      const state = search({
        expansion: noExpansions(),
        promoPack: { ...noPromoPacks(), promoUS: true },
      })

      expect(allResults(state).length).toBeGreaterThan(0)
      allResults(state).forEach(card => expect((card as BirdCard | BonusCard).Set).toBe('promoUS'))
    })

    it('returns nothing when every set is disabled', () => {
      const state = search({ expansion: noExpansions(), promoPack: noPromoPacks() })

      expect(allResults(state).length).toBe(0)
    })

    it('excludes hummingbirds when the Americas expansion is off', () => {
      const state = search({
        expansion: { ...allExpansions(), americas: false },
        promoPack: noPromoPacks(),
      })

      expect(allResults(state).filter(card => card.CardType === CardType.Hummingbird).length).toBe(0)
    })
  })

  describe('attribute filters', () => {
    it('filters by colour', () => {
      const state = search({
        colors: { brown: false, pink: true, white: false, teal: false, yellow: false },
      })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(card.Color).toBe('pink'))
    })

    it('treats a colourless bird as white', () => {
      const whiteOnly = search({
        colors: { brown: false, pink: false, white: true, teal: false, yellow: false },
      })
      const birds = allResults(whiteOnly).filter(isBirdOrHummingbirdCard)

      // 138 birds are explicitly white and 6 have no colour at all. The 40 hummingbird cards, whose
      // data says white, are not among them: their card shows no power (bird-filter.ts).
      expect(birds.length).toBe(138 + 6)
      expect(whiteOnly.displayedStats.hummingbirdCards).toBe(0)
    })

    it('filters by nest type', () => {
      const state = search({
        nest: { bowl: false, cavity: true, ground: false, none: false, platform: false, wild: false },
      })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBe(151)
      birds.forEach(card => expect(card['Nest type']).toBe('cavity'))
    })

    it('filters by egg limit range', () => {
      const birds = allResults(search({ eggs: { min: 5, max: 6 } })).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(card['Egg limit']).toBeGreaterThanOrEqual(5))
    })

    it('filters by victory points range', () => {
      const birds = allResults(search({ points: { min: 8, max: 9 } })).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(card['Victory points']).toBeGreaterThanOrEqual(8))
    })

    it('filters by total food cost range', () => {
      const birds = allResults(search({ foodCost: { min: 3, max: 3 } })).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(card['Total food cost']).toBe(3))
    })

    it('always keeps birds whose wingspan is "*" regardless of the range', () => {
      const birds = allResults(search({ wingspan: { min: 200, max: 303 } }))
        .filter(isBirdOrHummingbirdCard)

      expect(birds.map(card => card['Common name'])).toContain('Emu')
    })

    // A bonus card prints no nest: it used to pass every such filter, and leaves the list for one now
    // (bird-filter.ts; "a filter for a bird" below has every control).
    it('shows no bonus card under a bird-only attribute filter', () => {
      const state = search({
        nest: { bowl: false, cavity: true, ground: false, none: false, platform: false, wild: false },
      })

      expect(allResults(state).filter(isBonusCard).length).toBe(0)
    })
  })

  describe('food filters', () => {
    it('requires every food marked as must-have', () => {
      const state = search({
        food: {
          invertebrate: 0, seed: 1, fruit: 0, fish: 0,
          rodent: 0, nectar: 0, 'wild (food)': 0, 'no-food': 0,
        },
      })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(card.Seed).toBeTruthy())
    })

    it('excludes every food marked as must-not-have', () => {
      const state = search({
        food: {
          invertebrate: 0, seed: 2, fruit: 0, fish: 0,
          rodent: 0, nectar: 0, 'wild (food)': 0, 'no-food': 0,
        },
      })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(card.Seed).toBeFalsy())
    })

    it('matches birds that eat nothing via the no-food marker', () => {
      const state = search({
        food: {
          invertebrate: 0, seed: 0, fruit: 0, fish: 0,
          rodent: 0, nectar: 0, 'wild (food)': 0, 'no-food': 1,
        },
      })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => {
        const foods = ['Invertebrate', 'Seed', 'Fruit', 'Fish', 'Rodent', 'Nectar', 'Wild (food)']
        expect(foods.some(key => card[key])).toBe(false)
      })
    })
  })

  describe('card type and habitat toggles', () => {
    it('shows birds only', () => {
      const state = search({
        stats: {
          habitat: { forest: 0, grassland: 0, wetland: 0 },
          birds: true, bonuses: false, hummingbirds: false,
        },
      })

      expect(state.displayedStats.birdCards).toBe(TOTAL_BIRDS)
      expect(state.displayedStats.hummingbirdCards).toBe(0)
      expect(state.displayedStats.bonusCards).toBe(0)
    })

    it('shows hummingbirds only', () => {
      const state = search({
        stats: {
          habitat: { forest: 0, grassland: 0, wetland: 0 },
          birds: false, bonuses: false, hummingbirds: true,
        },
      })

      expect(state.displayedStats.hummingbirdCards).toBe(TOTAL_HUMMINGBIRDS)
      expect(state.displayedStats.birdCards).toBe(0)
    })

    it('shows bonus cards only', () => {
      const state = search({
        stats: {
          habitat: { forest: 0, grassland: 0, wetland: 0 },
          birds: false, bonuses: true, hummingbirds: false,
        },
      })

      expect(allResults(state).length).toBe(TOTAL_BONUS)
    })

    it('requires a habitat when its toggle is 1', () => {
      const state = search({
        stats: {
          habitat: { forest: 1, grassland: 0, wetland: 0 },
          birds: true, bonuses: false, hummingbirds: true,
        },
      })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(card.Forest).toBeTruthy())
    })

    it('excludes a habitat when its toggle is 2', () => {
      const state = search({
        stats: {
          habitat: { forest: 2, grassland: 0, wetland: 0 },
          birds: true, bonuses: false, hummingbirds: true,
        },
      })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(card.Forest).toBeFalsy())
    })

    it('combines habitat requirements conjunctively', () => {
      const state = search({
        stats: {
          habitat: { forest: 1, grassland: 1, wetland: 1 },
          birds: true, bonuses: false, hummingbirds: true,
        },
      })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => {
        expect(card.Forest).toBeTruthy()
        expect(card.Grassland).toBeTruthy()
        expect(card.Wetland).toBeTruthy()
      })
    })
  })

  describe('beak direction filter', () => {
    it('keeps everything when both directions are selected', () => {
      expect(allResults(search({ beak: { left: true, right: true } })).length).toBe(TOTAL_CARDS)
    })

    it('keeps only left-facing beaks', () => {
      const birds = allResults(search({ beak: { left: true, right: false } }))
        .filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(['L', 'LL', 'LR']).toContain(card['Beak direction']))
    })

    it('keeps only right-facing beaks', () => {
      const birds = allResults(search({ beak: { left: false, right: true } }))
        .filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(['R', 'LR']).toContain(card['Beak direction']))
    })

    it('falls back to beakless birds when neither direction is selected', () => {
      const birds = allResults(search({ beak: { left: false, right: false } }))
        .filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBe(30)
      birds.forEach(card => expect(card['Beak direction']).toBe('N'))
    })

    // A card that counts as a bird facing left and as one facing right is `LR` in the data, and is
    // listed under each direction. American Wigeon is such a card: the rules leaflet of its pack
    // (`promoUS`) says it counts as both. The data had it as facing left only.
    it('lists American Wigeon under left and under right, like the other cards that count as both', () => {
      const left = names(search({ beak: { left: true, right: false } }))
      const right = names(search({ beak: { left: false, right: true } }))
      const neither = names(search({ beak: { left: false, right: false } }))
      const both = ['American Wigeon', 'Common Loon', 'Great Spotted Kiwi', 'Little Grebe']

      both.forEach(name => {
        expect(left).withContext(`${name}, left`).toContain(name)
        expect(right).withContext(`${name}, right`).toContain(name)
        expect(neither).withContext(`${name}, neither`).not.toContain(name)
      })
    })
  })

  // The filter is hidden (fan-art-filter.ts). These hold what it does when the flag is set, so they
  // run with it shown; what the reducer does while it is hidden is the describe after this one.
  describe('Fan Art Pack filter', () => {
    const fanArtBirds = (state: AppState) => allResults(state).filter(isBirdOrHummingbirdCard)

    beforeEach(() => tryFanArtFilter(true))
    afterEach(() => tryFanArtFilter())

    it('keeps everything while it is off, or absent from the query', () => {
      expect(allResults(search({ fanArt: false })).length).toBe(TOTAL_CARDS)
      expect(allResults(search()).length).toBe(TOTAL_CARDS)
    })

    it('keeps exactly the birds that have a Fan Art card', () => {
      const birds = fanArtBirds(search({ fanArt: true }))

      expect(birds.length).toBe(TOTAL_FAN_ART)
      birds.forEach(card => expect(card['Fan Art Pack?']).toBe('X'))
    })

    it('drops the hummingbirds, which the pack has none of, and the bonus cards, which are no birds', () => {
      const state = search({ fanArt: true })

      expect(state.displayedStats.hummingbirdCards).toBe(0)
      expect(state.displayedStats.birdCards).toBe(TOTAL_FAN_ART)
      expect(state.displayedStats.bonusCards).toBe(0)
    })

    it('combines with the expansion filter', () => {
      const birds = fanArtBirds(search({ fanArt: true, expansion: { ...noExpansions(), core: true } }))

      expect(birds.length).toBe(123)
      birds.forEach(card => expect(card.Set).toBe('core'))
    })

    it('finds nothing in the sets the pack does not cover', () => {
      const state = search({ fanArt: true, expansion: { ...noExpansions(), americas: true }, promoPack: allPromoPacks() })

      expect(fanArtBirds(state).length).toBe(0)
    })

    it('narrows a text search to its birds with a Fan Art card', () => {
      const all = fanArtBirds(search({ main: 'heron' }))
      const narrowed = fanArtBirds(search({ main: 'heron', fanArt: true }))

      expect(narrowed.length).toBeGreaterThan(0)
      expect(narrowed.length).toBeLessThan(all.length)
      expect(narrowed.map(card => card.id)).toEqual(all.filter(card => card['Fan Art Pack?']).map(card => card.id))
    })

    it('combines with a bonus card filter', () => {
      const narrowed = fanArtBirds(search({ bonus: [1000], fanArt: true }))

      expect(narrowed.length).toBeGreaterThan(0)
      narrowed.forEach(card => {
        expect(card['Fan Art Pack?']).toBe('X')
        expect(bonusSearchMap[1000].callbackfn(card)).toBeTruthy()
      })
    })

    // The beak filter reads the regular card even with this on: a player can own the Fan Art card and
    // still be holding the regular one. Abbott's Booby faces left on its regular card and right on its
    // Fan Art card, so it is a left-facing bird here.
    it('leaves the beak filter on the regular card', () => {
      const ABBOTTS_BOOBY = 263
      const right = fanArtBirds(search({ fanArt: true, beak: { left: false, right: true } }))
      const left = fanArtBirds(search({ fanArt: true, beak: { left: true, right: false } }))

      expect(right.length).toBe(140)
      right.forEach(card => expect(['R', 'LR']).toContain(card['Beak direction']))
      expect(right.map(card => card.id)).not.toContain(ABBOTTS_BOOBY)
      expect(left.map(card => card.id)).toContain(ABBOTTS_BOOBY)
    })

    it('goes back to every card once it is switched off again', () => {
      const on = search({ fanArt: true })

      expect(allResults(search({ fanArt: false }, on)).length).toBe(TOTAL_CARDS)
    })

    it('counts the birds on display that have a Fan Art card', () => {
      expect(search().displayedStats.fanArtCards).toBe(TOTAL_FAN_ART)
      expect(search({ fanArt: true }).displayedStats.fanArtCards).toBe(TOTAL_FAN_ART)
      expect(search({ expansion: { ...noExpansions(), core: true } }).displayedStats.fanArtCards).toBe(123)
      expect(search({ stats: { birds: false } }).displayedStats.fanArtCards).toBe(0)
    })

    it('stays applied across a language change', () => {
      const translated = appReducer(search({ fanArt: true }), appActions.setLanguage({
        payload: { birds: {}, bonuses: {}, other: {}, parameters: {} }, language: 'de', expansion: allExpansions(),
      } as any))

      expect(translated.displayedStats.birdCards).toBe(TOTAL_FAN_ART)
    })
  })

  // No control and no address can ask for the filter while it is hidden. The reducer does not rely on
  // that: a query that says `fanArt: true` all the same shows what it shows without it.
  describe('Fan Art Pack filter, hidden', () => {
    const ids = (state: AppState) => allResults(state).map(card => card.id)

    beforeEach(() => tryFanArtFilter(false))
    afterEach(() => tryFanArtFilter())

    it('narrows nothing for a query that asks for it', () => {
      const state = search({ fanArt: true })

      expect(allResults(state).length).toBe(TOTAL_CARDS)
      expect(ids(state)).toEqual(ids(search({ fanArt: false })))
      expect(state.displayedStats).toEqual(search().displayedStats)
      expect(state.displayedStats.hummingbirdCards).toBe(TOTAL_HUMMINGBIRDS)
    })

    it('leaves every other filter of such a query as it is', () => {
      const others: SearchOverrides[] = [
        { main: 'heron' },
        { expansion: { ...noExpansions(), core: true }, promoPack: noPromoPacks() },
        { expansion: { ...noExpansions(), americas: true } },
        { bonus: [1000] },
        { beak: { left: false, right: true } },
        { stats: { habitat: { forest: 1, grassland: 0, wetland: 2 }, bonuses: false } },
        { eggs: { min: 2, max: 4 }, nest: { bowl: true, cavity: false, ground: false, none: false, platform: true, wild: false } },
        { stats: { rulings: true } },
      ]

      others.forEach(query => {
        const without = search(query)

        expect(allResults(without).length).withContext(JSON.stringify(query)).not.toBe(TOTAL_CARDS)
        expect(ids(search({ ...query, fanArt: true }))).withContext(JSON.stringify(query)).toEqual(ids(without))
        expect(search({ ...query, fanArt: true }).displayedStats).withContext(JSON.stringify(query)).toEqual(without.displayedStats)
      })
    })

    it('narrows nothing after the filter was asked for, through a language change and back', () => {
      const asked = search({ fanArt: true })
      const translated = appReducer(asked, appActions.setLanguage({
        payload: { birds: {}, bonuses: {}, other: {}, parameters: {} }, language: 'de', expansion: allExpansions(),
      } as any))
      const back = appReducer(translated, appActions.resetLanguage({ expansion: allExpansions() }))

      expect(translated.displayedStats.birdCards).toBe(TOTAL_BIRDS)
      expect(translated.displayedStats.hummingbirdCards).toBe(TOTAL_HUMMINGBIRDS)
      expect(back.displayedStats).toEqual(search().displayedStats)
    })

    it('still counts the birds on display that have a Fan Art card, which nothing shows', () => {
      expect(search({ fanArt: true }).displayedStats.fanArtCards).toBe(TOTAL_FAN_ART)
    })
  })

  // A control that reads what only a bird card prints, away from its starting position, is a filter
  // for a bird (bird-filter.ts): the list then holds no bonus card, and a hummingbird only for the one
  // property its own card shows, the way its beak points.
  describe('a filter for a bird', () => {
    const counts = ({ displayedStats }: AppState) =>
      ({ birds: displayedStats.birdCards, hummingbirds: displayedStats.hummingbirdCards, bonus: displayedStats.bonusCards })
    const EVERY_CARD = { birds: TOTAL_BIRDS, hummingbirds: TOTAL_HUMMINGBIRDS, bonus: TOTAL_BONUS }
    const only = <Row extends object>(row: Row, ...kept: string[]): Row =>
      Object.fromEntries(Object.keys(row).map(key => [key, kept.includes(key)])) as Row
    const start = searchAction()
    const birds = initialState.birdCards.filter(isBirdCard)
    const flightless = (card: BirdCard) => String(card.Wingspan) === '*'
    const habitat = (forest: number) => ({ stats: { habitat: { forest, grassland: 0, wetland: 0 } } })
    const german = { birds: { 182: { 'Common name': 'Fischadler' } }, bonuses: {}, other: {}, parameters: {} }
    const translated = (from: AppState) =>
      appReducer(from, appActions.setLanguage({ payload: german, language: 'de', expansion: allExpansions() } as any))

    // Each control alone away from its start, with the birds that fit it, reckoned here from the card data, and
    // the hummingbirds the list holds: none, but for the beak, where they are the ones whose beak points that way.
    // Where a control has a value that the hummingbird cards' data holds (a white power, no nest, no eggs, 0
    // points, 0 cm, no cost, every habitat), it is set to that value: such a filter used to list all 40 of them.
    const CONTROLS: { said: string, set: SearchOverrides, fits: (card: BirdCard) => boolean, hummingbirds: number }[] = [
      {
        said: 'a power colour', set: { colors: only(start.colors, 'white') },
        fits: card => !card.Color || card.Color === 'white', hummingbirds: 0,
      },
      { said: 'a food that has to be in the cost', set: { food: { ...start.food, fish: 1 } }, fits: card => !!card.Fish, hummingbirds: 0 },
      { said: 'a food that must not be in the cost', set: { food: { ...start.food, fish: 2 } }, fits: card => !card.Fish, hummingbirds: 0 },
      { said: 'a nest', set: { nest: only(start.nest, 'none') }, fits: card => card['Nest type'] === 'none', hummingbirds: 0 },
      { said: 'the eggs', set: { eggs: { min: 0, max: 0 } }, fits: card => card['Egg limit'] === 0, hummingbirds: 0 },
      { said: 'the points', set: { points: { min: 0, max: 2 } }, fits: card => card['Victory points'] <= 2, hummingbirds: 0 },
      {
        said: 'the wingspan', set: { wingspan: { min: 0, max: 30 } },
        fits: card => flightless(card) || Number(card.Wingspan) <= 30, hummingbirds: 0,
      },
      { said: 'the flightless birds', set: { wingspan: { min: 0, max: 500, flightless: 'only' } }, fits: flightless, hummingbirds: 0 },
      {
        said: 'a wingspan without the flightless birds', set: { wingspan: { min: 0, max: 30, flightless: 'out' } },
        fits: card => !flightless(card) && Number(card.Wingspan) <= 30, hummingbirds: 0,
      },
      { said: 'the food cost', set: { foodCost: { min: 0, max: 0 } }, fits: card => card['Total food cost'] === 0, hummingbirds: 0 },
      {
        said: 'a beak that points left', set: { beak: { left: true, right: false } },
        fits: card => LeftBeakDirections.includes(card['Beak direction']), hummingbirds: 34,
      },
      {
        said: 'a beak that points right', set: { beak: { left: false, right: true } },
        fits: card => RightBeakDirections.includes(card['Beak direction']), hummingbirds: 6,
      },
      {
        said: 'a beak that points neither way', set: { beak: { left: false, right: false } },
        fits: card => card['Beak direction'] === 'N', hummingbirds: 0,
      },
      { said: 'a habitat that has to be there', set: habitat(1), fits: card => !!card.Forest, hummingbirds: 0 },
      { said: 'a habitat that must not be there', set: habitat(2), fits: card => !card.Forest, hummingbirds: 0 },
    ]

    CONTROLS.forEach(({ said, set, fits, hummingbirds }) => {
      it(`shows the birds that fit, no bonus card and ${hummingbirds || 'no'} hummingbirds for ${said}`, () => {
        const fitting = birds.filter(fits).length

        expect(fitting).toBeGreaterThan(0)
        expect(counts(search(set))).toEqual({ birds: fitting, hummingbirds, bonus: 0 })
      })
    })

    it('reads a hummingbird by the way its beak points, as its card shows it', () => {
      const pointing = (state: AppState) => allResults(state).filter(isHummingbirdCard).map(card => card['Beak direction'])

      expect(new Set(pointing(search({ beak: { left: true, right: false } })))).toEqual(new Set(['L']))
      expect(new Set(pointing(search({ beak: { left: false, right: true } })))).toEqual(new Set(['R']))
    })

    // A habitat's tile counts the bird cards of the list that have the habitat, and no hummingbird card: a
    // hummingbird card's data fills in all three habitats, its card shows none, and a press on the tile lists
    // none (above). So the number on a tile that is not set is the number of cards a press on it lists.
    describe('and the number on a habitat\'s tile', () => {
      const HABITATS = ['forest', 'grassland', 'wetland'] as const
      const LIVES_IN = { forest: 'Forest', grassland: 'Grassland', wetland: 'Wetland' } as const
      const tiles = ({ displayedStats }: AppState) => displayedStats.habitat
      /** The birds that fit, by habitat, reckoned from the card data. */
      const living = (fits: (card: BirdCard) => boolean = () => true) => {
        const of = (name: typeof HABITATS[number]) => birds.filter(card => fits(card) && !!card[LIVES_IN[name]]).length
        return { forest: of('forest'), grassland: of('grassland'), wetland: of('wetland') }
      }
      const NONE = { forest: 0, grassland: 0, wetland: 0 }
      const left = { beak: { left: true, right: false } }
      const pointsLeft = (card: BirdCard) => LeftBeakDirections.includes(card['Beak direction'])
      const leftHummingbirds = initialState.birdCards.filter(isHummingbirdCard).filter(pointsLeft).length

      it('counts the birds of the habitat on the whole list, and none of the hummingbird cards the list holds', () => {
        const whole = search()

        expect(counts(whole)).toEqual(EVERY_CARD)
        // Every hummingbird card's data says all three habitats: counted, they would be on each tile.
        expect(allResults(whole).filter(isHummingbirdCard).every(card => !!card.Forest && !!card.Grassland && !!card.Wetland)).toBe(true)
        expect(Object.values(living()).every(some => some > 0)).toBe(true)
        expect(tiles(whole)).toEqual(living())
      })

      it('counts the birds whose beak points that way under a beak, the one filter for a bird that keeps hummingbird cards', () => {
        const pointing = search(left)

        expect(leftHummingbirds).toBeGreaterThan(0)
        expect(counts(pointing).hummingbirds).toBe(leftHummingbirds)
        expect(Object.values(living(pointsLeft)).every(some => some > 0)).toBe(true)
        expect(tiles(pointing)).toEqual(living(pointsLeft))
      })

      // Under any other filter for a bird the list holds no hummingbird card, so the number was this before too.
      it('counts the birds that fit under another filter for a bird, a nest', () => {
        const nested = search({ nest: only(start.nest, 'none') })

        expect(counts(nested).hummingbirds).toBe(0)
        expect(tiles(nested)).toEqual(living(card => card['Nest type'] === 'none'))
      })

      it('is 0 with the birds switched off, while the list holds every hummingbird card', () => {
        const off = search({ stats: { birds: false } })

        expect(counts(off)).toEqual({ birds: 0, hummingbirds: TOTAL_HUMMINGBIRDS, bonus: TOTAL_BONUS })
        expect(tiles(off)).toEqual(NONE)
      })

      it('is 0 for a sentence that lists hummingbird cards alone', () => {
        const sentence = search({ main: 'left facing hummingbirds' })

        expect(counts(sentence)).toEqual({ birds: 0, hummingbirds: leftHummingbirds, bonus: 0 })
        expect(tiles(sentence)).toEqual(NONE)
      })

      it('leaves the other numbers as they are: the three kinds of card, the rulings and the Fan Art cards', () => {
        const others = ({ displayedStats: { habitat: _tiles, ...rest } }: AppState) => rest
        const fanArt = (fits: (card: BirdCard) => boolean) => birds.filter(card => fits(card) && hasFanArtCard(card)).length
        const withRulings = search({ stats: { rulings: true } })

        expect(others(search())).toEqual({
          birdCards: TOTAL_BIRDS, hummingbirdCards: TOTAL_HUMMINGBIRDS, bonusCards: TOTAL_BONUS, rulingCards: 0, fanArtCards: TOTAL_FAN_ART,
        })
        expect(others(search(left))).toEqual({
          birdCards: birds.filter(pointsLeft).length, hummingbirdCards: leftHummingbirds, bonusCards: 0, rulingCards: 0,
          fanArtCards: fanArt(pointsLeft),
        })
        expect(others(search({ stats: { birds: false } })))
          .toEqual({ birdCards: 0, hummingbirdCards: TOTAL_HUMMINGBIRDS, bonusCards: TOTAL_BONUS, rulingCards: 0, fanArtCards: 0 })
        expect(others(search({ main: 'left facing hummingbirds' })))
          .toEqual({ birdCards: 0, hummingbirdCards: leftHummingbirds, bonusCards: 0, rulingCards: 0, fanArtCards: 0 })
        expect(others(withRulings)).toEqual({
          birdCards: TOTAL_BIRDS, hummingbirdCards: TOTAL_HUMMINGBIRDS, bonusCards: TOTAL_BONUS,
          rulingCards: allResults(withRulings).filter(isRulingCard).length, fanArtCards: TOTAL_FAN_ART,
        })
        expect(others(withRulings).rulingCards).toBeGreaterThan(0)
      })

      // One press on a tile that is not set asks for the birds that have the habitat. What the list then holds:
      // its bird cards, and its cards of every kind, which are the same number, because the bonus cards and the
      // hummingbird cards leave for a habitat. A ruling among them is no card.
      const press = (query: SearchQuery, name: typeof HABITATS[number]): SearchQuery =>
        ({ ...query, stats: { ...query.stats, habitat: { ...query.stats.habitat, [name]: 1 } } })
      const listedBy = (query: SearchQuery) => {
        const cards = allResults(appReducer(initialState, appActions.search(query as any))).filter(card => !isRulingCard(card))
        return { birds: cards.filter(isBirdCard).length, cards: cards.length }
      }
      /** For each tile that is not set: its number, and what one press on it lists. Told where the two differ. */
      const differing = (query: SearchQuery, said: string, state = appReducer(initialState, appActions.search(query as any))): string[] => {
        return HABITATS.filter(name => query.stats.habitat[name] === 0).flatMap(name => {
          const [number, after] = [tiles(state)[name], listedBy(press(query, name))]
          return number === after.birds && number === after.cards ? []
            : [`${said}: the ${name} tile reads ${number}, and a press on it lists ${after.birds} bird cards among ${after.cards} cards`]
        })
      }
      const withQuery = (change: (query: SearchQuery) => void): SearchQuery => {
        const query = defaultQuery()
        change(query)
        return query
      }

      it('is the number of cards a press on the tile lists, on the whole list, under a beak and with the rulings shown', () => {
        expect(differing(defaultQuery(), 'the whole list')).toEqual([])
        expect(differing(withQuery(query => query.beak = { left: true, right: false }), 'a beak that points left')).toEqual([])
        expect(differing(withQuery(query => query.beak = { left: false, right: true }), 'a beak that points right')).toEqual([])
        expect(differing(withQuery(query => query.stats.birds = false), 'the birds switched off')).toEqual([])
        expect(differing(withQuery(query => query.stats.rulings = true), 'the rulings shown')).toEqual([])
        // What a press lists is birds: on the whole list, the birds of the forest. The tile, which is set then,
        // still reads them; set to the birds without the habitat, it reads 0.
        expect(listedBy(press(defaultQuery(), 'forest'))).toEqual({ birds: living().forest, cards: living().forest })
        expect(tiles(search(habitat(1))).forest).toBe(living().forest)
        expect(tiles(search(habitat(2))).forest).toBe(0)
        expect(counts(search(habitat(2))).birds).toBe(birds.length - living().forest)
      })

      // Every press a visitor can make on the form, in two long rows with a fixed seed (the rows of
      // bird-filter.spec.ts), with nothing typed or a word that the text search finds a card for: after each
      // press, every tile that is not set is held to what one press on it lists.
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
        const [POWERS, NESTS] = [Object.keys(defaultQuery().colors), Object.keys(defaultQuery().nest)]
        const moves: ((query: SearchQuery) => void)[] = [
          query => query.colors = choose(query.colors, one(POWERS), offeredPowers(query)),
          query => query.nest = choose(query.nest, one(NESTS), NESTS),
          query => turned(query.food),
          query => turned(query.stats.habitat),
          query => query.eggs = step(query.eggs, RANGE_STEPS.eggs),
          query => query.foodCost = step(query.foodCost, RANGE_STEPS.foodCost),
          query => query.points = toQuery('points', { from: one(typedNumbers.points), to: one(typedNumbers.points), star: null }),
          query => query.wingspan =
            toQuery('wingspan', { from: one(typedNumbers.wingspan), to: one(typedNumbers.wingspan), star: one([null, null, true, false]) }),
          query => query.beak = chooseBeak(query.beak, one(['left', 'right', 'neither'])),
          query => { const set = one(Object.keys(query.expansion)); query.expansion[set] = !query.expansion[set] },
          query => { const set = one(Object.keys(query.promoPack)); query.promoPack[set] = !query.promoPack[set] },
          query => { const kind = one(['birds', 'hummingbirds', 'bonuses', 'rulings']); query.stats[kind] = !query.stats[kind] },
          query => query.main = one(['', '', 'heron', 'anatomist']),
        ]
        const differ: string[] = []
        const met = { tiles: 0, withHummingbirds: 0, typed: 0, rulings: 0 }
        const query = defaultQuery()
        for (let made = 0; made < presses; made++) {
          one(moves)(query)
          // Every few presses the form is reset: a list holds hummingbird cards only while no filter for a bird
          // but a beak's is set, and the row is to meet many such lists.
          if (next(8) === 0)
            Object.assign(query, defaultQuery())
          const now = appReducer(initialState, appActions.search(structuredClone(query) as any))
          // The list is what the form and the word themselves find: no guess of a name, no reading as a sentence.
          if (now.suggestionsFor !== null || now.understood !== null)
            differ.push(`after press ${made}: the search guessed, for ${JSON.stringify(query)}`)
          differ.push(...differing(structuredClone(query), `after press ${made}, for ${JSON.stringify(query)}`, now))
          met.tiles += HABITATS.filter(name => query.stats.habitat[name] === 0).length
          met.withHummingbirds += now.displayedStats.hummingbirdCards ? 1 : 0
          met.typed += query.main ? 1 : 0
          met.rulings += query.stats.rulings ? 1 : 0
        }
        return { differ: differ.slice(0, 3), met }
      }

      it('is the number of cards a press on the tile lists after each of 400 presses of the form, in two rows', () => {
        for (const seed of [20261217, 17122026]) {
          const { differ, met } = walk(seed, 400)

          expect(differ).withContext(`the row of seed ${seed}`).toEqual([])
          // The row met tiles that are not set, lists with hummingbird cards in them, a typed word and the rulings.
          expect(Object.values(met).every(some => some > 20)).withContext(`the row of seed ${seed}: ${JSON.stringify(met)}`).toBe(true)
        }
      })

      // Not so where the typed text finds no card and the search guesses: the closest names, of which it shows
      // six at the most, or a reading as a sentence. A press runs the guess anew for the birds of the habitat,
      // which can bring names that were not among the six, or another reading. Pinned as it is: the search is
      // left as it is, and the tile counts the list that stands.
      it('is not always what a press lists where the search has guessed names or read a sentence, which a press runs anew', () => {
        const owls = search({ main: 'owls' })
        const osprey = search({ main: 'wetland ospray' })

        expect(owls.suggestionsFor).toBe('owls')
        expect(counts(owls)).toEqual({ birds: 6, hummingbirds: 0, bonus: 0 })
        expect(tiles(owls).wetland).toBe(1)
        expect(listedBy(press({ ...defaultQuery(), main: 'owls' }, 'wetland'))).toEqual({ birds: 6, cards: 6 })

        expect(osprey.understood.chips.map(chip => chip.words)).toEqual(['wetland'])
        expect(names(osprey)).toEqual(['Osprey'])
        expect(tiles(osprey).forest).toBe(0)
        // With the forest asked for, the misspelt name fits no bird, and the sentence is read without it.
        expect(search({ main: 'wetland ospray', ...habitat(1) }).understood.unused).toBe('ospray')
        expect(listedBy(press({ ...defaultQuery(), main: 'wetland ospray' }, 'forest')).birds).toBeGreaterThan(1)
      })
    })

    it('shows the birds with a Fan Art card, no bonus card and no hummingbird for the Fan Art Pack, while the site has it', () => {
      tryFanArtFilter(true)
      const drawn = counts(search({ fanArt: true }))
      tryFanArtFilter(false)
      const hidden = counts(search({ fanArt: true }))
      tryFanArtFilter()

      expect(drawn).toEqual({ birds: TOTAL_FAN_ART, hummingbirds: 0, bonus: 0 })
      expect(hidden).toEqual(EVERY_CARD)
    })

    // What a sentence asks beyond the form's controls. The sentence switches the bonus cards off by itself
    // for a sentence about birds, and the hummingbirds unless it names them: these name them.
    it('reads a hummingbird as the bonus-card filter does for a sentence that takes a bonus card\'s birds out', () => {
      const state = search({ main: 'hummingbirds that are not predators' })

      expect(state.understood.chips.map(chip => chip.words)).toEqual(['hummingbirds', 'not predators'])
      expect(counts(state)).toEqual({ birds: 0, hummingbirds: TOTAL_HUMMINGBIRDS, bonus: 0 })
      expect(counts(search({ main: 'birds that are not predators' })).bonus).toBe(0)
    })

    it('shows no hummingbird for a sentence that asks for a power, which its card does not show', () => {
      const state = search({ main: 'hummingbirds with white power' })

      expect(state.understood.chips.map(chip => chip.words)).toEqual(['hummingbirds', 'white power'])
      expect(counts(state)).toEqual({ birds: 0, hummingbirds: 0, bonus: 0 })
      expect(counts(search({ main: 'birds with no power' }))).toEqual({ birds: 6, hummingbirds: 0, bonus: 0 })
    })

    // This sentence names every power colour, so it narrows no control of the form: the hummingbird cards'
    // data says white and passes. Only what the sentence asks beyond the form's controls, a power, says that
    // it is a filter for a bird, and the reducer has to hand that to the rule.
    it('shows no hummingbird for a sentence that names every power colour, which narrows no control of the form', () => {
      const state = search({ main: 'hummingbirds with brown, pink, white, teal or yellow powers' })
      const chips = state.understood.chips.map(chip => chip.words)

      expect(chips).toEqual(['hummingbirds', 'brown', 'pink', 'white', 'teal', 'yellow powers'])
      expect(counts(state)).toEqual({ birds: 0, hummingbirds: 0, bonus: 0 })
    })

    it('shows no hummingbird for a sentence that names them beside a property their card does not show', () => {
      const listed = (main: string) => counts(search({ main }))
      const BESIDE = ['forest hummingbirds', 'cheap hummingbirds', 'small hummingbirds', 'hummingbirds with no nest',
        'hummingbirds 0 points']

      BESIDE.forEach(main => expect(listed(main)).withContext(main).toEqual({ birds: 0, hummingbirds: 0, bonus: 0 }))
      // Beside the one property their card shows, and beside a set, which is no property of a bird, they are listed.
      expect(listed('left facing hummingbirds')).toEqual({ birds: 0, hummingbirds: 34, bonus: 0 })
      expect(listed('americas hummingbirds')).toEqual({ birds: 0, hummingbirds: TOTAL_HUMMINGBIRDS, bonus: 0 })
    })

    it('leaves the switches of the kinds of card as they are, and has every card again once the filter is taken back', () => {
      const filtered = search({ nest: only(start.nest, 'bowl') })
      const back = search({}, filtered)

      expect(counts(filtered)).toEqual({ birds: 153, hummingbirds: 0, bonus: 0 })
      expect(filtered.query.stats).toEqual(allStats())
      expect(counts(back)).toEqual(EVERY_CARD)
      expect(allResults(back).map(card => card.id)).toEqual(allResults(search()).map(card => card.id))
    })

    // A change of language runs the search again, by the query the state holds.
    it('lists the same under a filter for a bird once the language has changed', () => {
      expect(counts(translated(search({ nest: only(start.nest, 'bowl') })))).toEqual({ birds: 153, hummingbirds: 0, bonus: 0 })
    })

    it('shows the birds a word finds and the filter keeps, and no bonus card, also not one that the word finds', () => {
      const word = search({ main: 'forest' })
      const both = search({ main: 'forest', nest: only(start.nest, 'bowl') })
      const found = allResults(word).filter(isBirdCard)

      expect(counts(word)).toEqual({ birds: 34, hummingbirds: 0, bonus: 4 })
      expect(allResults(both).map(card => card.id)).toEqual(found.filter(card => card['Nest type'] === 'bowl').map(card => card.id))
      expect(counts(both)).toEqual({ birds: 12, hummingbirds: 0, bonus: 0 })
    })

    // The word found a card, so no name is guessed: as for any query whose hits were all filtered away.
    it('shows nothing, and guesses no name, for a word that finds only bonus cards beside a filter for a bird', () => {
      const state = search({ main: 'anatomist', nest: only(start.nest, 'bowl') })

      expect(allResults(search({ main: 'anatomist' })).map(card => card['Bonus card'])).toEqual(['Anatomist'])
      expect(allResults(state)).toEqual([])
      expect(state.suggestionsFor).toBeNull()
      expect(state.understood).toBeNull()
    })

    describe('is none of these, which show what they showed', () => {
      it('a typed word alone, which shows the bonus cards it finds', () => {
        expect(counts(search({ main: 'specialist' }))).toEqual({ birds: 0, hummingbirds: 0, bonus: 10 })
        expect(counts(search({ main: 'forest' }))).toEqual({ birds: 34, hummingbirds: 0, bonus: 4 })
      })

      it('a box that is switched off', () => {
        const others = (card: BirdCard | BonusCard) => card.Set !== 'oceania'

        expect(counts(search({ expansion: { ...allExpansions(), oceania: false } }))).toEqual({
          birds: birds.filter(others).length, hummingbirds: TOTAL_HUMMINGBIRDS, bonus: initialState.bonusCards.filter(others).length,
        })
        expect(initialState.bonusCards.filter(others).length).toBeLessThan(TOTAL_BONUS)
      })

      it('a promo pack that is switched off', () => {
        const others = (card: BirdCard | BonusCard) => String(card.Set) !== 'promoUK'

        expect(counts(search({ promoPack: { ...allPromoPacks(), promoUK: false } })))
          .toEqual({ birds: birds.filter(others).length, hummingbirds: TOTAL_HUMMINGBIRDS, bonus: TOTAL_BONUS })
        expect(birds.filter(others).length).toBeLessThan(TOTAL_BIRDS)
      })

      it('each switch of a kind of card, and the rulings\' switch', () => {
        expect(counts(search({ stats: { birds: false } }))).toEqual({ ...EVERY_CARD, birds: 0 })
        expect(counts(search({ stats: { hummingbirds: false } }))).toEqual({ ...EVERY_CARD, hummingbirds: 0 })
        expect(counts(search({ stats: { bonuses: false } }))).toEqual({ ...EVERY_CARD, bonus: 0 })
        expect(counts(search({ stats: { rulings: true } }))).toEqual(EVERY_CARD)
      })

      it('the bonus cards a bird has to fit, which read a hummingbird by its own flag', () => {
        const fitting = (card: BirdCard) => bonusSearchMap[1000].callbackfn(card)
        const hummingbirds = initialState.birdCards.filter(isHummingbirdCard).filter(fitting).length

        expect(hummingbirds).toBeGreaterThan(0)
        expect(counts(search({ bonus: [1000] }))).toEqual({ birds: birds.filter(fitting).length, hummingbirds, bonus: 0 })
      })

      it('another language', () => {
        expect(counts(translated(search()))).toEqual(EVERY_CARD)
      })
    })

    describe('is no query that excludes nothing, which shows every card', () => {
      it('as this spec starts from it', () => {
        expect(counts(search())).toEqual(EVERY_CARD)
      })

      it('as the form first shows it', () => {
        expect(counts(appReducer(initialState, appActions.search(defaultQuery())))).toEqual(EVERY_CARD)
      })

      it('as the state first holds it, with its ranges open', () => {
        expect(initialState.query.wingspan.max).toBe(Infinity)
        expect(counts(appReducer(initialState, appActions.search(initialState.query)))).toEqual(EVERY_CARD)
      })
    })
  })

  describe('bonus card filtering', () => {
    it('drops every bonus card from the results when a bonus filter is active', () => {
      const state = search({ bonus: [1000] })

      expect(allResults(state).filter(isBonusCard).length).toBe(0)
    })

    it('keeps only birds satisfying the selected bonus predicate', () => {
      const state = search({ bonus: [1000] })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      expect(birds.length).toBeGreaterThan(0)
      birds.forEach(card => expect(bonusSearchMap[1000].callbackfn(card)).toBe(true))
    })

    it('requires birds to satisfy every selected bonus predicate', () => {
      const state = search({ bonus: [1000, 1016] })
      const birds = allResults(state).filter(isBirdOrHummingbirdCard)

      birds.forEach(card => {
        expect(bonusSearchMap[1000].callbackfn(card)).toBe(true)
        expect(bonusSearchMap[1016].callbackfn(card)).toBe(true)
      })
    })

    it('narrows further as bonus filters are added', () => {
      const one = allResults(search({ bonus: [1000] })).length
      const two = allResults(search({ bonus: [1000, 1016] })).length

      expect(two).toBeLessThanOrEqual(one)
    })
  })

  describe('bonusCardSearch', () => {
    const bonusCardSearch = (overrides: Partial<{
      bonus: string[], bonusfield: string, expansion: any
    }> = {}) => appReducer(initialState, appActions.bonusCardSearch({
      bonus: [], bonusfield: '', expansion: allExpansions(), ...overrides,
    } as any))

    it('offers every bonus card for an empty query', () => {
      expect(bonusCardSearch().activeBonusCards.length).toBe(TOTAL_BONUS)
    })

    it('excludes bonus cards that are already selected', () => {
      const state = bonusCardSearch({ bonus: [1000] as any })

      expect(state.activeBonusCards.map(card => card.id)).not.toContain(1000)
      expect(state.activeBonusCards.length).toBe(TOTAL_BONUS - 1)
    })

    it('excludes bonus cards from disabled expansions', () => {
      const state = bonusCardSearch({ expansion: { ...allExpansions(), asia: false } })

      expect(state.activeBonusCards.filter(card => card.Set === 'asia').length).toBe(0)
    })

    it('narrows by text query', () => {
      const state = bonusCardSearch({ bonusfield: 'Anatomist' })

      expect(state.activeBonusCards.length).toBeGreaterThan(0)
      expect(state.activeBonusCards.length).toBeLessThan(TOTAL_BONUS)
    })
  })

  describe('scroll', () => {
    it('moves the next slice window into view', () => {
      const state = appReducer(initialState, appActions.scroll())

      expect(state.displayedCards.length).toBe(SLICE_WINDOW * 2)
      expect(state.displayedCardsHidden.length).toBe(TOTAL_CARDS - SLICE_WINDOW * 2)
      expect(state.scrollDisabled).toBe(false)
    })

    it('disables scrolling once nothing is left hidden', () => {
      let state: AppState = search()
      let guard = 0

      expect(state.displayedCardsHidden.length).toBeGreaterThan(0)

      while (state.displayedCardsHidden.length && guard++ < 200) {
        state = appReducer(state, appActions.scroll())
      }

      expect(state.displayedCardsHidden.length).toBe(0)
      expect(state.scrollDisabled).toBe(true)
    })

    // The list listens for a scroll only while it has cards it does not show. `search` used to leave
    // it listening whatever it found, so the next scroll over a list with nothing to take was still
    // told to Analytics as 'Scroll cards'.
    it('does not listen for a scroll after a search that fits in one page', () => {
      const state = search({ main: 'Osprey' })

      expect(state.displayedCards.length).toBe(1)
      expect(state.displayedCardsHidden.length).toBe(0)
      expect(state.scrollDisabled).toBe(true)
    })

    it('does not listen for a scroll over an empty list', () => {
      // Letters that are in no card's text, close to no card's name and no phrase a sentence is read by.
      const state = search({ main: 'qqqqxxzz' })

      expect(state.displayedCards.length).toBe(0)
      expect(state.displayedCardsHidden.length).toBe(0)
      expect(state.scrollDisabled).toBe(true)
    })

    it('listens again when the next search has more than a page', () => {
      const short = search({ main: 'Osprey' })
      expect(short.scrollDisabled).toBe(true)

      const whole = search({}, short)
      expect(whole.displayedCardsHidden.length).toBe(TOTAL_CARDS - SLICE_WINDOW)
      expect(whole.scrollDisabled).toBe(false)
    })

    it('keeps to that through a change of language', () => {
      const english = appReducer(search({ main: 'Osprey' }), appActions.resetLanguage({ expansion: allExpansions() }))
      expect(english.displayedCardsHidden.length).toBe(0)
      expect(english.scrollDisabled).toBe(true)

      const whole = appReducer(search(), appActions.resetLanguage({ expansion: allExpansions() }))
      expect(whole.displayedCardsHidden.length).toBe(TOTAL_CARDS - SLICE_WINDOW)
      expect(whole.scrollDisabled).toBe(false)
    })

    it('preserves the cards already on screen', () => {
      const first = initialState.displayedCards.map(card => card.id)
      const state = appReducer(initialState, appActions.scroll())

      expect(state.displayedCards.slice(0, SLICE_WINDOW).map(card => card.id)).toEqual(first)
    })

    // The list says how many cards stand in a row of it, and the page it takes is made up to a
    // whole row: a short last row would read as the list's end while cards are still to come.
    describe('with the cards across', () => {
      const cards = (state: AppState) => state.displayedCards.filter(card => !isRulingCard(card)).length

      it('takes a page as it is where the page ends a row', () => {
        for (const across of [1, 2, 3, 4, 6]) {
          const state = appReducer(initialState, appActions.scroll({ across }))
          expect(state.displayedCards.length).withContext(`${across} across`).toBe(SLICE_WINDOW * 2)
        }
      })

      it('makes a page up to the next whole row where it does not', () => {
        // 18 shown and 18 more are 36: four short of 40 where five stand across.
        const five = appReducer(initialState, appActions.scroll({ across: 5 }))
        expect(five.displayedCards.length).toBe(40)
        expect(five.displayedCardsHidden.length).toBe(TOTAL_CARDS - 40)
        // 20 shown, as the first page is where four stand across, and 18 more are 38: two short of 40.
        const first = appReducer(initialState, appActions.scroll({ across: 4, rowOnly: true }))
        expect(first.displayedCards.length).toBe(20)
        expect(appReducer(first, appActions.scroll({ across: 4 })).displayedCards.length).toBe(40)
      })

      it('takes only what the last row lacks when it is asked for the row alone', () => {
        const four = appReducer(initialState, appActions.scroll({ across: 4, rowOnly: true }))
        expect(four.displayedCards.length).toBe(20)
        const five = appReducer(initialState, appActions.scroll({ across: 5, rowOnly: true }))
        expect(five.displayedCards.length).toBe(20)
        // A row that is whole takes nothing.
        expect(appReducer(five, appActions.scroll({ across: 5, rowOnly: true })).displayedCards.length).toBe(20)
        expect(appReducer(initialState, appActions.scroll({ across: 6, rowOnly: true })).displayedCards.length).toBe(SLICE_WINDOW)
        // The cards it had are the first of those it has.
        expect(five.displayedCards.slice(0, SLICE_WINDOW)).toEqual(initialState.displayedCards)
      })

      it('keeps every row whole to the last card, whatever the cards across are from one page to the next', () => {
        let state: AppState = search()
        let guard = 0
        const widths = [5, 4, 6, 2, 5, 3, 4]
        while (state.displayedCardsHidden.length && guard < 400) {
          const across = widths[guard++ % widths.length]
          // The window was made another width: the row is made whole, then the page is taken.
          state = appReducer(state, appActions.scroll({ across, rowOnly: true }))
          if (state.displayedCardsHidden.length) expect(cards(state) % across).withContext(`row made whole, ${across} across`).toBe(0)
          state = appReducer(state, appActions.scroll({ across }))
          if (state.displayedCardsHidden.length) expect(cards(state) % across).withContext(`after a page, ${across} across`).toBe(0)
        }
        expect(state.displayedCardsHidden.length).toBe(0)
        expect(state.displayedCards.length).toBe(TOTAL_CARDS)
        expect(state.scrollDisabled).toBe(true)
      })

      it('takes the last cards and no more where fewer are left than the row lacks', () => {
        // Seven cards are left hidden: a page takes them all, and the list stops listening.
        const left = { ...initialState, displayedCardsHidden: initialState.displayedCardsHidden.slice(0, 7) }
        const state = appReducer(left, appActions.scroll({ across: 4 }))
        expect(state.displayedCards.length).toBe(SLICE_WINDOW + 7)
        expect(state.displayedCardsHidden.length).toBe(0)
        expect(state.scrollDisabled).toBe(true)
      })

      it('counts the cards of a row and not the rulings, which span the list', () => {
        // Every ruling stands before the first card, and a page is 18 of whatever comes next.
        let state: AppState = search({ stats: { rulings: true } })
        const rulings = state.displayedCards.concat(state.displayedCardsHidden).filter(isRulingCard).length
        expect(state.displayedCards.every(isRulingCard)).toBe(true)
        expect(rulings % SLICE_WINDOW).withContext('the last page of rulings holds cards too').not.toBe(0)
        let pages = 1
        while (!cards(state)) {
          const before = state.displayedCards.length
          state = appReducer(state, appActions.scroll({ across: 5 }))
          // While a page holds rulings alone it is a page as it always was.
          if (!cards(state)) expect(state.displayedCards.length - before).toBe(SLICE_WINDOW)
          pages++
        }
        // The page that brought the first cards: the rulings that were left, and cards to a whole row of five.
        expect(pages).toBe(Math.ceil(rulings / SLICE_WINDOW))
        expect(state.displayedCards.filter(isRulingCard).length).toBe(rulings)
        expect(cards(state)).toBe(Math.ceil((pages * SLICE_WINDOW - rulings) / 5) * 5)
        expect(state.displayedCards.findIndex(card => !isRulingCard(card))).toBe(rulings)
      })
    })
  })

  describe('language', () => {
    const payload = {
      birds: {
        182: { 'Common name': 'Fischadler', 'Power text': '', 'Flavor text': '', Note: '' },
      },
      bonuses: {
        1000: { Name: 'Anatom', Condition: '', 'Explanatory text': '', VP: '', Note: '' },
      },
      other: { search: { Translated: 'Suche' } },
      parameters: { 'Show bonus cards match symbols': { Value: false } },
    }

    const setLanguage = (from: AppState = initialState) => appReducer(from, appActions.setLanguage({
      payload, language: 'de', expansion: allExpansions(),
    } as any))

    it('applies the translated common name', () => {
      const translated = setLanguage().birdCards.find(card => card.id === 182)

      expect(translated['Common name']).toBe('Fischadler')
    })

    it('applies the translated bonus card name via the Name alias', () => {
      const translated = setLanguage().bonusCards.find(card => card.id === 1000)

      expect(translated['Bonus card']).toBe('Anatom')
    })

    it('falls back to English for untranslated cards', () => {
      const untouched = setLanguage().birdCards.find(card => card.id === 157)

      expect(untouched['Common name']).toBe('Killdeer')
    })

    it('falls back to English for blank translated fields', () => {
      const translated = setLanguage().birdCards.find(card => card.id === 182)
      const english = initialState.birdCards.find(card => card.id === 182)

      expect(translated['Power text']).toBe(english['Power text'])
    })

    // What lets a card say `lang="en"` on a text the language's file does not have (words.directive.ts).
    it('notes on each card which of its texts the language has', () => {
      const state = setLanguage()
      const osprey = state.birdCards.find(card => card.id === 182)
      const killdeer = state.birdCards.find(card => card.id === 157)
      const anatomist = state.bonusCards.find(card => card.id === 1000)

      expect(osprey.translated).toEqual(['Common name'])
      expect(englishOnly(osprey, 'Common name')).toBe(false)
      expect(englishOnly(osprey, 'Power text')).toBe(true)
      // A card the file has no row for is the English card itself.
      expect(killdeer.translated).toBeUndefined()
      expect(englishOnly(killdeer, 'Common name')).toBe(true)
      expect(anatomist.translated).toEqual(['Bonus card'])
      expect(englishOnly(anatomist, 'Condition')).toBe(true)
    })

    // The builder of the language files says beside a text who wrote it, where that is no printed
    // edition: `m` for a machine, `c` for people with their credit. The card carries both, under its
    // own names for the texts, for the note that says which of its texts are not printed.
    describe('of a file that says who wrote a text', () => {
      const marked = {
        ...payload,
        birds: {
          // The name is the bird's usual one from Wikidata, the power a machine's, the flavour printed.
          182: {
            'Common name': 'Fischadler', 'Power text': 'Kraft', 'Flavor text': 'Druck', Note: '',
            m: ['Power text', 'Note'], c: { 'Common name': 'Wikidata' },
          },
          // Printed throughout.
          157: { 'Common name': 'Keilschwanz-Regenpfeifer', 'Power text': 'Gedruckt' },
        },
        bonuses: {
          1000: { Name: 'Anatom', Condition: 'Bedingung', 'Explanatory text': '', VP: '', Note: '', m: ['Name'], c: { Condition: 'Ada' } },
        },
      }
      const inGerman = (file: object) =>
        appReducer(initialState, appActions.setLanguage({ payload: file, language: 'de', expansion: allExpansions() } as any))
      const withMarks = () => inGerman(marked)

      it('carries the marks onto the bird, for the texts the card takes from the file', () => {
        const osprey = withMarks().birdCards.find(card => card.id === 182)

        expect(osprey.translated).toEqual(['Common name', 'Power text', 'Flavor text'])
        // The appendix entry is marked in the file and empty there: the card shows the English one, which no machine wrote.
        expect(osprey.m).toEqual(['Power text'])
        expect(osprey.c).toEqual({ 'Common name': 'Wikidata' })
        expect(writerOf(osprey, 'Common name')).toEqual({ by: 'people', credit: 'Wikidata' })
        expect(writerOf(osprey, 'Power text')).toEqual({ by: 'machine' })
        expect(writerOf(osprey, 'Flavor text')).toBeNull()
        expect(writerOf(osprey, 'Note')).toBeNull()
        expect(notPrinted(osprey)).toEqual(['Common name', 'Power text'])
      })

      it('carries the credit of a name from a published list of names as it is written, publisher and all', () => {
        const publisher = 'Dansk Ornitologisk Forening, Navnegruppen'
        // The name is made up for the spec and is no bird's name: no name of a list stands in a test.
        const listed = {
          ...marked,
          birds: { 182: { 'Common name': 'Listenadler', 'Power text': 'Kraft', m: ['Power text'], c: { 'Common name': publisher } } },
        }
        const osprey = inGerman(listed).birdCards.find(card => card.id === 182)

        expect(osprey['Common name']).toBe('Listenadler')
        expect(osprey.c).toEqual({ 'Common name': publisher })
        expect(writerOf(osprey, 'Common name')).toEqual({ by: 'people', credit: publisher })
        expect(notPrinted(osprey)).toEqual(['Common name', 'Power text'])
      })

      it('carries a bonus card\'s marks under the card\'s own names for its texts', () => {
        const anatomist = withMarks().bonusCards.find(card => card.id === 1000)

        expect(anatomist.translated).toEqual(['Bonus card', 'Condition'])
        expect(anatomist.m).toEqual(['Bonus card'])
        expect(anatomist.c).toEqual({ Condition: 'Ada' })
        expect(notPrinted(anatomist)).toEqual(['Bonus card', 'Condition'])
      })

      it('puts no mark on a card that is printed throughout, and none is left when the site is English again', () => {
        const state = withMarks()
        const killdeer = state.birdCards.find(card => card.id === 157)

        expect(killdeer.translated).toEqual(['Common name', 'Power text'])
        expect('m' in killdeer || 'c' in killdeer).toBe(false)
        expect(notPrinted(killdeer)).toEqual([])
        const english = appReducer(state, appActions.resetLanguage({ expansion: allExpansions() } as any))
        expect(notPrinted(english.birdCards.find(card => card.id === 182))).toEqual([])
        expect('m' in english.birdCards.find(card => card.id === 182)).toBe(false)
      })

      it('takes a text that the file marks both ways as the people\'s', () => {
        const both = { ...marked, birds: { 182: { 'Common name': 'Fischadler', m: ['Common name'], c: { 'Common name': 'Wikidata' } } } }
        const osprey = inGerman(both).birdCards.find(card => card.id === 182)

        expect(osprey.m).toBeUndefined()
        expect(writerOf(osprey, 'Common name')).toEqual({ by: 'people', credit: 'Wikidata' })
      })
    })

    it('notes nothing on the English cards, before a language and after one', () => {
      const english = appReducer(setLanguage(), appActions.resetLanguage({ expansion: allExpansions() } as any))

      for (const state of [initialState, english]) {
        expect(state.birdCards.find(card => card.id === 182).translated).toBeUndefined()
        expect(state.bonusCards.find(card => card.id === 1000).translated).toBeUndefined()
      }
    })

    it('keeps the full card collections intact', () => {
      const state = setLanguage()

      expect(state.birdCards.length).toBe(TOTAL_BIRDS + TOTAL_HUMMINGBIRDS)
      expect(state.bonusCards.length).toBe(TOTAL_BONUS)
    })

    it('rebuilds both search indexes against the translated cards', () => {
      const state = setLanguage()
      const results = state.search.birdCards.search({ query: 'Fischadler', field: 'Common name' })

      expect(results.map((card: BirdCard) => card.id)).toContain(182)
    })

    it('stores the translated UI strings and parameters', () => {
      const state = setLanguage()

      expect(state.translatedContent).toEqual(payload.other as any)
      expect(state.parameters).toEqual(payload.parameters as any)
    })

    it('records the language it switched to, and English again on resetLanguage', () => {
      expect(initialState.language).toBe('en')
      expect(setLanguage().language).toBe('de')
      expect(appReducer(setLanguage(), appActions.resetLanguage({
        expansion: allExpansions(),
      } as any)).language).toBe('en')
    })

    it('re-sorts bird cards by the translated name', () => {
      const sorted = setLanguage().birdCards.map(card => card['Common name'])
      const resorted = [...sorted].sort((a, b) => a.localeCompare(b, 'de'))

      expect(sorted).toEqual(resorted)
    })

    it('restores English on resetLanguage', () => {
      const state = appReducer(setLanguage(), appActions.resetLanguage({
        expansion: allExpansions(),
      } as any))

      expect(state.birdCards.find(card => card.id === 182)['Common name']).toBe('Osprey')
      expect(state.bonusCards.find(card => card.id === 1000)['Bonus card']).toBe('Anatomist')
      expect(state.translatedContent).toEqual({})
    })

    it('rebuilds the English search index on resetLanguage', () => {
      const state = appReducer(setLanguage(), appActions.resetLanguage({
        expansion: allExpansions(),
      } as any))
      const results = state.search.birdCards.search({ query: 'Osprey', field: 'Common name' })

      expect(results.map((card: BirdCard) => card.id)).toContain(182)
    })
  })

  /**
   * Issue #38. Anatomist, Cartographer, Historian and Photographer match on the bird's *name*, so
   * every i18n file carries its own per-bird flag for them: a bird whose English name contains a body
   * part need not in Polish, and vice versa. The language handlers used to translate the previous
   * result set card by card, which left an active bonus-card filter listing whichever birds qualified
   * in the language you came from. They now re-run the search instead, which is why the reducer keeps
   * the last query in `state.query`.
   */
  describe('language change with an active bonus filter', () => {
    const ASH_THROATED_FLYCATCHER = 16
    const OSPREY = 182

    // Bird 16 is an Anatomist in English and bird 182 is not; this payload swaps them, by translating
    // 16 without the flag and 182 with it.
    const payload = {
      birds: {
        [ASH_THROATED_FLYCATCHER]: { 'Common name': 'Graukehl-Tyrann' },
        [OSPREY]: { 'Common name': 'Fischadler', Anatomist: 'X' },
      },
      bonuses: {},
      other: {},
      parameters: {},
    }

    const translate = (from: AppState) => appReducer(from, appActions.setLanguage({
      payload, language: 'de', expansion: allExpansions(),
    } as any))

    const restore = (from: AppState) => appReducer(from, appActions.resetLanguage({
      expansion: allExpansions(),
    } as any))

    const matchedIds = (state: AppState): number[] =>
      allResults(state).filter(isBirdOrHummingbirdCard).map(card => card.id)

    it('remembers the query so a later action can re-run it', () => {
      const state = search({ main: 'osprey', bonus: [1000] })

      expect(state.query.main).toBe('osprey')
      expect(state.query.bonus).toEqual([1000])
    })

    it('re-applies the filter with the translated flags', () => {
      const english = search({ bonus: [1000] })

      expect(matchedIds(english)).toContain(ASH_THROATED_FLYCATCHER)
      expect(matchedIds(english)).not.toContain(OSPREY)

      const german = matchedIds(translate(english))

      expect(german).not.toContain(ASH_THROATED_FLYCATCHER)
      expect(german).toContain(OSPREY)
    })

    it('leaves the birds whose flag the translation did not touch', () => {
      const english = matchedIds(search({ bonus: [1000] }))
      const german = matchedIds(translate(search({ bonus: [1000] })))
      const swapped = [ASH_THROATED_FLYCATCHER, OSPREY]

      expect(german.filter(id => !swapped.includes(id)).sort())
        .toEqual(english.filter(id => !swapped.includes(id)).sort())
    })

    it('keeps dropping the bonus cards themselves', () => {
      const state = translate(search({ bonus: [1000] }))

      expect(allResults(state).filter(isBonusCard).length).toBe(0)
    })

    it('recomputes the stats for the new result set', () => {
      const state = translate(search({ bonus: [1000] }))

      expect(state.displayedStats.birdCards + state.displayedStats.hummingbirdCards)
        .toBe(allResults(state).filter(isBirdOrHummingbirdCard).length)
    })

    it('goes back to the English result set on resetLanguage', () => {
      const english = search({ bonus: [1000] })
      const roundTrip = restore(translate(english))

      expect(matchedIds(roundTrip).sort()).toEqual(matchedIds(english).sort())
    })

    it('applies the expansion the language action carries, not the stored copy', () => {
      const state = translate(appReducer(search({ bonus: [1000] }), appActions.setLanguage({
        payload, language: 'de', expansion: { ...allExpansions(), asia: false },
      } as any)))

      expect(state.expansion).toEqual(allExpansions())
    })

    // The other half of re-running the search: a text query means something different against the
    // translated index, so the results follow the query into the new language rather than freezing
    // the set that matched in the old one.
    it('re-runs a text query against the translated index', () => {
      const english = search({ main: 'Osprey' })

      expect(matchedIds(english)).toContain(OSPREY)

      const german = translate(english)

      // The translated index does not know the English name, so the text search finds nothing; Osprey
      // is back only because the name matcher also knows English names in every language, and as an
      // exact name it is shown without the "closest names" note (name-suggest.ts). Before that existed
      // this asserted the result no longer contained Osprey at all.
      expect(matchedIds(german)).toEqual([OSPREY])
      expect(german.suggestionsFor).toBeNull()
      const fischadler = search({ main: 'Fischadler' }, german)
      expect(matchedIds(fischadler)).toContain(OSPREY)
      expect(fischadler.suggestionsFor).toBeNull()
    })
  })

  /**
   * Issue #46. The rulings toggle adds a second corpus rather than filtering the cards: a ruling is in
   * the result when its own text matches the query *or* when it is attached to a card that survived the
   * filters. The corpus is the general rulings only -- a ruling written about one card is already in
   * that card's detail dialog -- so `TOTAL_RULINGS` is the 57 distinct rulings the 58 rows of
   * general.json make. It is pinned the way rulings.spec.ts pins per-ruling attachment counts: if
   * regenerating master.json changes it, that is a change to what players read and belongs in the same
   * commit as an updated number.
   */
  describe('rulings view', () => {
    const TOTAL_RULINGS = 57
    const OSPREY = 182

    const rulings = (state: AppState): RulingCard[] => allResults(state).filter(isRulingCard)
    const withRulings = (overrides: SearchOverrides = {}, from: AppState = initialState) =>
      search({ ...overrides, stats: { ...overrides.stats, rulings: true } }, from)

    it('adds nothing while the toggle is off', () => {
      expect(rulings(search()).length).toBe(0)
      expect(search().displayedStats.rulingCards).toBe(0)
      expect(allResults(search()).length).toBe(TOTAL_CARDS)
    })

    it('lists every ruling when nothing else is asked for', () => {
      const state = withRulings()

      expect(rulings(state).length).toBe(TOTAL_RULINGS)
      expect(state.displayedStats.rulingCards).toBe(TOTAL_RULINGS)
      expect(allResults(state).length).toBe(TOTAL_CARDS + TOTAL_RULINGS)
    })

    // 800-odd cards would otherwise bury them 45 scroll pages down.
    it('puts the rulings before the cards', () => {
      expect(withRulings().displayedCards.every(isRulingCard)).toBe(true)
    })

    it('shows the general rulings that reach the bird whose name was typed', () => {
      const osprey = initialState.birdCards.find(card => card.id === OSPREY)
      const shown = rulings(withRulings({ main: 'Osprey' })).map(ruling => `${ruling.id} ${ruling.text}`)

      expect(osprey.additionalRulings.length).toBe(4)
      osprey.additionalRulings.forEach(ruling => expect(shown).toContain(`${ruling.id} ${ruling.text}`))
    })

    // The bird's own ruling stays where it always was, on the bird.
    it('leaves the card-specific rulings out of the corpus', () => {
      const osprey = initialState.birdCards.find(card => card.id === OSPREY)
      const shown = rulings(withRulings()).map(ruling => `${ruling.id} ${ruling.text}`)

      expect(osprey.rulings.length).toBe(1)
      osprey.rulings.forEach(ruling => expect(shown).not.toContain(`${ruling.id} ${ruling.text}`))
    })

    // The other reading of "search the rulings": words that appear in a ruling but in no card text.
    // "rulebook" is in two of them and in nothing else the search looks at.
    it('matches the ruling text itself', () => {
      const shown = rulings(withRulings({ main: 'rulebook' }))

      expect(shown.length).toBe(2)
      shown.forEach(ruling => expect(ruling.text.toLowerCase()).toContain('rulebook'))
    })

    it('titles every ruling with the heading its general row gave it', () => {
      const shown = rulings(withRulings())

      expect(shown.filter(ruling => ruling.name).length).toBe(TOTAL_RULINGS)
      expect(shown.map(ruling => ruling.name)).toContain('End of Round Reference / Game end')
    })

    it('keeps rulings when every card type is switched off', () => {
      const state = withRulings({ stats: { birds: false, hummingbirds: false, bonuses: false } })

      expect(rulings(state).length).toBe(TOTAL_RULINGS)
      expect(allResults(state).length).toBe(TOTAL_RULINGS)
    })

    it('narrows each ruling to the cards from the enabled expansions', () => {
      const state = withRulings({
        expansion: { ...noExpansions(), core: true },
        promoPack: noPromoPacks(),
      })
      const listed = rulings(state).reduce((acc, ruling) => [...acc, ...ruling.cards], [])

      expect(listed.length).toBeGreaterThan(0)
      listed.forEach(card => expect(card.Set).toBe('core'))
    })

    it('drops a ruling the filters have left no cards for', () => {
      const core = rulings(withRulings({
        expansion: { ...noExpansions(), core: true },
        promoPack: noPromoPacks(),
      }))

      expect(core.length).toBeGreaterThan(0)
      expect(core.length).toBeLessThan(TOTAL_RULINGS)
    })

    // The six that were attached to no card are rules of the game -- goal tile scoring, the order of
    // the end of a round -- so they are the ones a set filter cannot take away.
    it('keeps the unattached rulings whatever is filtered out', () => {
      const state = withRulings({ expansion: noExpansions(), promoPack: noPromoPacks() })

      expect(rulings(state).length).toBe(6)
      expect(rulings(state).every(ruling => !ruling.cards.length)).toBe(true)
    })

    // The rulings are drawn from the cards that stand before the switches of the kinds of card. Under a
    // filter for a bird the bonus cards and the hummingbirds are not among them (bird-filter.ts), so a
    // ruling that hangs only on such a card goes with it. In the card data no ruling of this view hangs on
    // one: the general rulings reach birds alone. So here a bonus card is given one of the six rulings that
    // reach no card, the one that is about it.
    describe('under a filter for a bird', () => {
      const CARTOGRAPHER = 1007
      const prairie = generalRulings.find(ruling => ruling.name === 'Prairie')
      const made: AppState = {
        ...initialState,
        // A new array: the rulings are gathered anew for it.
        birdCards: [...initialState.birdCards],
        bonusCards: initialState.bonusCards
          .map(card => card.id === CARTOGRAPHER ? { ...card, additionalRulings: [prairie] } as BonusCard : card),
      }
      const bowl = { bowl: true, cavity: false, ground: false, none: false, platform: false, wild: false }
      const onCartographer = (state: AppState) => rulings(state).filter(ruling => ruling.text === prairie.text)

      it('has no ruling of this view on a bonus card or a hummingbird in the card data, so lists the rulings it listed', () => {
        const hangsOn = rulings(withRulings()).flatMap(ruling => ruling.cards)

        expect(hangsOn.length).toBeGreaterThan(0)
        expect(hangsOn.every(isBirdCard)).toBeTrue()
        expect(rulings(withRulings({ nest: bowl })).length).toBe(47)
      })

      it('draws in a ruling that hangs on a bonus card while no such filter is set', () => {
        expect(prairie.text).toContain('Cartographer')
        expect(onCartographer(withRulings({}, made)).map(ruling => ruling.cards.map(card => card.id))).toEqual([[CARTOGRAPHER]])
      })

      it('no longer draws it in once a filter for a bird is set, with the bonus card it hangs on', () => {
        const state = withRulings({ nest: bowl }, made)

        expect(onCartographer(state)).toEqual([])
        expect(state.displayedStats.bonusCards).toBe(0)
        // Every other ruling that a bowl nest lists is there.
        expect(rulings(state).length).toBe(47 - 1)
      })

      // What a sentence asks beyond the form's controls is no key of the query: the reducer hands it to the
      // rule. Here it shows only in the cards the rulings are drawn from, because the sentence switches the
      // bonus cards off by itself.
      it('no longer draws it in for a sentence that takes a bonus card\'s birds out, which sets no control of the form', () => {
        const sentence = { main: 'birds that are not predators' }
        const state = withRulings(sentence, made)

        expect(state.understood.chips.map(chip => chip.words)).toEqual(['not predators'])
        expect(onCartographer(state)).toEqual([])
        // Every other ruling that the sentence lists is there.
        expect(rulings(state).length).toBe(rulings(withRulings(sentence)).length - 1)
      })

      it('keeps a ruling whose own text matches what was typed', () => {
        const state = withRulings({ nest: bowl, main: 'prairie' }, made)

        expect(onCartographer(state).length).toBe(1)
        expect(state.displayedStats.bonusCards).toBe(0)
      })
    })
  })

  describe('changeAssetPack', () => {
    it('replaces the selected asset pack', () => {
      const state = appReducer(initialState, appActions.changeAssetPack({ assetPack: 'original' }))

      expect(state.assetPack).toBe('original')
    })

    it('leaves the card collections alone', () => {
      const state = appReducer(initialState, appActions.changeAssetPack({ assetPack: 'original' }))

      expect(state.birdCards).toBe(initialState.birdCards)
      expect(state.displayedCards).toBe(initialState.displayedCards)
    })
  })
})
