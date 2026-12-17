import { SearchQuery } from './app.interfaces'
import { birdCards } from './card-data'
import { fanArtFilter } from './fan-art-filter'
import { beakSide, showsEverything } from './filter-choice'
import { RangeKey, wholeRange } from './typed-range'
import { RANGE_ENDS, RANGE_STEPS, defaultQuery, stepsOf } from './view-address'

/**
 * A filter for a bird, and who leaves the list for it.
 *
 * Some controls of the search read a property that only a bird card prints: its power colour, its
 * food, its nest, its eggs, its points, its wingspan, its food cost, the way its beak points, its
 * habitats, its card in the Fan Art Pack. A bonus card prints none of them. So while one such
 * control stands away from its starting position, the list holds no bonus card: a visitor who
 * presses the bowl nest asks for birds, and used to get every bonus card with them, because each
 * such filter let a bonus card through.
 *
 * A hummingbird card is a bird's card with most of that left out: the data fills in a nest of
 * "none", no eggs, no points, a wingspan of 0, no cost, a white power and every habitat, and the
 * card draws none of them. For a control whose property the hummingbird's own card does not show,
 * the hummingbirds leave as the bonus cards do. The one property the card does show is the way its
 * beak points (the mark the list draws while a beak filter is on, and a card's page always), so
 * for the beak a hummingbird is read as any bird is.
 *
 * This file is the one place that sorts the keys of the query into the two groups: what reads a
 * property that only a bird card prints, and what does not (the typed words, the bonus cards a bird
 * fits, the sets, the kinds of card, the rulings). Every key of `SearchQuery` and of its `stats` is
 * in one of the two records below, by their types: a key that is added to the query and is in
 * neither does not compile, and bird-filter.spec.ts holds the keys of the form's first query and of
 * the state's to the records as well.
 *
 * "Away from its starting position" is told as the row of chips tells it (search/what-is-set.ts),
 * with the store's own helpers, so that the list and the chips cannot disagree: where the chips name
 * a filter of one of these groups, the bonus cards are gone, and where they name none, they are
 * there. bird-filter.spec.ts holds the two against each other, control by control.
 *
 * Nothing here is written to the query. The switches of the kinds of card keep their positions, and
 * the list has every card again as soon as the filter is taken back.
 */
export interface BirdFilter {
    /** Whether the control stands away from its starting position. */
    set: (query: SearchQuery) => boolean
    /** Whether a hummingbird's own card shows the property the control reads. */
    onHummingbird: boolean
}

/** What a key that reads nothing of a bird's own is sorted as: every kind of card has it, or it is no property of a card. */
export const ANY_CARD = 'any card'

type Sorted<Keys> = { [key in keyof Required<Keys>]: BirdFilter | typeof ANY_CARD }

/**
 * The power colours that have a tile for the sets that are switched on, as the form offers them: a
 * colour that every set prints is always offered, and one that only some sets print (teal, yellow)
 * while one of those sets is on. Read from the cards, where the form names the sets; the spec holds
 * the two to each other for every choice of sets. A bird without a power counts as white, as the
 * search reads it.
 */
let printed: { [set: string]: Set<string> }
const powersOf = (): { [set: string]: Set<string> } => printed ??= birdCards.reduce((sets, card) => {
    (sets[card.Set] ??= new Set()).add(card.Color ? card.Color.toLowerCase() : 'white')
    return sets
}, {} as { [set: string]: Set<string> })

export const offeredPowers = (query: SearchQuery): string[] => {
    const sets = Object.values(powersOf())
    const switchedOn = Object.entries({ ...query.expansion, ...query.promoPack })
        .filter(([set, on]) => on && powersOf()[set]).map(([set]) => powersOf()[set])
    return Object.keys(defaultQuery().colors)
        .filter(colour => sets.every(set => set.has(colour)) || switchedOn.some(set => set.has(colour)))
}

/** A filter of three states (a habitat, a food): one of its values is on or turned round. */
const anyState = (states: { [name: string]: number }): boolean => Object.values(states).some(state => !!state)

/** A filter of steps: not every number that has a button is in the list. */
const steps = (key: keyof typeof RANGE_STEPS) => (query: SearchQuery): boolean =>
    stepsOf(query[key], RANGE_STEPS[key]).length < RANGE_STEPS[key].length

/**
 * A typed range: not the range that filters nothing. The form's ends at the highest number a card
 * can hold, and the state's first query, which no form makes, leaves its end open; both are the
 * start. Any other number is one a visitor typed, also one that takes no bird out, and the chips
 * name it.
 */
const typed = (key: RangeKey) => (query: SearchQuery): boolean => {
    const { min, max } = query[key]
    return !wholeRange(key, {
        ...query[key],
        min: min === -Infinity ? RANGE_ENDS[key].min : min,
        max: max === Infinity ? RANGE_ENDS[key].max : max,
    })
}

/** Every key of the query but `stats`, sorted. */
export const QUERY_KEYS: Sorted<Omit<SearchQuery, 'stats'>> = {
    // The words a visitor types find bonus cards too, and a card that a word finds does qualify.
    main: ANY_CARD,
    asText: ANY_CARD,
    // The bonus cards a bird fits: that filter shows only the birds that count for it already.
    bonus: ANY_CARD,
    // Every card comes in a box.
    expansion: ANY_CARD,
    promoPack: ANY_CARD,
    colors: { set: query => !showsEverything(query.colors, offeredPowers(query)), onHummingbird: false },
    food: { set: query => anyState(query.food), onHummingbird: false },
    nest: { set: query => !showsEverything(query.nest, Object.keys(defaultQuery().nest)), onHummingbird: false },
    eggs: { set: steps('eggs'), onHummingbird: false },
    points: { set: typed('points'), onHummingbird: false },
    wingspan: { set: typed('wingspan'), onHummingbird: false },
    foodCost: { set: steps('foodCost'), onHummingbird: false },
    // The one property a hummingbird's card shows: its beak mark.
    beak: { set: query => !!query.beak && beakSide(query.beak) !== null, onHummingbird: true },
    // No filter while the site does not draw the switch (fan-art-filter.ts): the search does not narrow then.
    fanArt: { set: query => fanArtFilter() && !!query.fanArt, onHummingbird: false },
}

/** Every key of the query's `stats`, sorted. */
export const STATS_KEYS: Sorted<SearchQuery['stats']> = {
    habitat: { set: query => anyState(query.stats.habitat), onHummingbird: false },
    // The switches of the kinds of card and of the rulings say which cards are wanted, not what a bird is like.
    birds: ANY_CARD,
    bonuses: ANY_CARD,
    hummingbirds: ANY_CARD,
    rulings: ANY_CARD,
}

/**
 * What a search that was read as a sentence asks beyond the form's controls (the `keep` of the
 * search): that a bird has a power, or none, and that it is not one of a bonus card's birds. Both
 * are asked of a bird. A hummingbird's card shows no power, so it leaves where `power` is asked; for
 * the other it is read as the bonus-card filter reads it.
 */
export interface Beyond {
    power: boolean
}

/** The keys whose filter for a bird is set: the query's own, and `habitat` of its `stats`. */
export const birdFiltersSet = (query: SearchQuery): string[] =>
    Object.entries({ ...QUERY_KEYS, ...STATS_KEYS })
        .filter(([, sorted]) => sorted !== ANY_CARD && sorted.set(query))
        .map(([key]) => key)

/** Who leaves the list for the query's filters for a bird, and for what a sentence asks beyond them. */
export const leavesForABird = (query: SearchQuery, beyond?: Beyond): { bonusCards: boolean, hummingbirds: boolean } => {
    const set = birdFiltersSet(query).map(key => ({ ...QUERY_KEYS, ...STATS_KEYS })[key] as BirdFilter)
    return {
        bonusCards: set.length > 0 || !!beyond,
        hummingbirds: set.some(filter => !filter.onHummingbird) || !!beyond?.power,
    }
}
