import { removeDiacritics } from './cards-search'
import { SearchQuery } from './app.interfaces'

/**
 * Reads a search as a sentence: `cheap wetland birds that tuck cards` is the wetland habitat, a food cost
 * of at most 1, and the word `tuck` for the text search. Phrases it knows become the filters the filter
 * panel already has; the words left over go to the text search.
 *
 * Used only for a query that would otherwise show nothing -- no card text matches it and no card name is
 * close to it -- so it cannot change what a working query shows; see `applySearch` in app.reducer.ts.
 * No model and no network: a vocabulary and a few patterns for numbers.
 *
 * The vocabulary is English. Another language adds whatever the site's own translated labels say (the
 * `Other` sheet): each chip label a translator fills in is also read as that phrase, and the five power
 * titles (`WHEN ACTIVATED` ...), which ten of the eleven languages already translate, are read as the
 * power colours. See `sentenceReader`.
 */

/** One part of a chip's label: a string the `Other` sheet can translate, or text that is the same everywhere. */
export interface LabelPart {
    key?: string
    text?: string
}

/** What a phrase does to the search, in the terms of the filter panel's own controls. */
export interface Filter {
    habitat?: string
    food?: string
    nest?: string
    // A power colour, or `none` for a bird without a power.
    color?: string
    expansion?: string
    // A bonus card id: Falconer for predators, Bird Counter for flocking birds.
    bonus?: number
    range?: 'eggs' | 'points' | 'wingspan' | 'foodCost'
    min?: number
    max?: number
    type?: 'hummingbirds'
    beak?: 'left' | 'right'
    fanArt?: boolean
    not?: boolean
    only?: boolean
}

export interface Phrase {
    /**
     * The words this was read from, as `tokenize` leaves them. It is what identifies the phrase: removing
     * its chip adds these words to `SearchQuery.asText`, and they are then left to the text search.
     */
    words: string
    label: LabelPart[]
    filter: Filter
}

export interface Reading {
    phrases: Phrase[]
    /**
     * The words no phrase used, in the order they were typed, without the filler (`birds`, `that`, `with`).
     * `kept` words are searched exactly as typed: a card name, or a phrase whose chip was removed.
     */
    rest: { word: string, kept: boolean }[]
    /**
     * Words that cannot be searched for because the sentence says not: `don't lay eggs`. The text search
     * can only ask for a word, and asking for these would show exactly the cards that were not wanted.
     */
    refused: string[]
    // Some run of the words is part of a card's name (`the forest owlet card`).
    named: boolean
}

// Bonus cards whose condition is a flag on the bird, which is how the filter panel filters by them.
const FALCONER = 1013
const BIRD_COUNTER = 1004

const NUMBER_WORDS: { [word: string]: number } = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
}

type Comparison = 'ge' | 'gt' | 'le' | 'lt' | 'eq'

const COMPARE_BEFORE: { [key in Comparison]: string } = {
    ge: 'at least, no less than, not less than, minimum, minimum of, min, >=',
    gt: 'more than, more then, over, above, greater than, bigger than, larger than, higher than, longer than, wider than, >',
    le: 'at most, up to, no more than, not more than, maximum, maximum of, max, <=',
    lt: 'less than, less then, fewer than, under, below, smaller than, lower than, shorter than, <',
    eq: 'exactly, equal to, =',
}

const COMPARE_AFTER: { [key: string]: string } = {
    ge: 'or more, and up, or above, and above, or higher, or greater, or bigger, or larger, or over, and more, plus, +',
    le: 'or less, or fewer, or below, or lower, or under, or smaller, and under, and below, max',
}

type RangeKind = 'eggs' | 'points' | 'wingspan' | 'foodCost'

// Units that follow a number: `5 points`, `30 cm`.
const UNITS: { [key in RangeKind]: string } = {
    points: 'point, points, pt, pts, vp, vps, victory point, victory points',
    eggs: 'egg, eggs, egg limit, egg capacity',
    wingspan: 'cm, centimeter, centimeters, centimetre, centimetres, cm wingspan, wingspan',
    foodCost: 'food, food cost, food tokens',
}

// Words that say what a following number measures: `worth 5`, `wingspan over 100`, `costs 1 fish`.
const MARKERS: { [key in RangeKind]: string } = {
    points: 'worth, points, point value, scoring, score, scores',
    eggs: 'egg limit, egg capacity, hold, holds, holding',
    wingspan: 'wingspan, wingspans',
    foodCost: 'cost, costs, costing, food cost',
}

const GLUE = ['of', 'is', 'are', 'a', 'an', 'to']

// What a number chip is headed with; a wingspan needs no heading, its `cm` says what it is.
const RANGE_LABEL: { [key in RangeKind]: string } = { points: 'points', eggs: 'eggs', wingspan: null, foodCost: 'food cost' }

const rangeLabel = (kind: RangeKind, text: string): LabelPart[] =>
    RANGE_LABEL[kind] ? [{ key: RANGE_LABEL[kind] }, { text }] : [{ text: `${text.replace(/^= /, '')} cm` }]

/**
 * The English vocabulary: for each thing a phrase can mean, the ways of saying it. `label` is the chip's
 * text, and for another language also the row of the `Other` sheet whose translation is read as this
 * phrase. `titles` are existing rows that mean the same and are already translated.
 *
 * The size words use the game's own lines where it draws one: a small bird is the Passerine Specialist's
 * `30 cm or less`, a large one the Large Bird Specialist's `over 65 cm`, a low score the Backyard Birder's
 * `less than 4 points`, and expensive the Diet Specialist's `3 food`. `cheap` (at most 1 food), `huge` (100 cm
 * and up, the top step of the wingspan slider) and `high point` (7 and up) have no such line and are a
 * judgement; the chip says which numbers were used.
 */
const TERMS: { say: string, label: string, filter: Filter, titles?: string[], show?: LabelPart[] }[] = [
    { say: 'forest, forests, woods, woodland, woodlands', label: 'Forest', filter: { habitat: 'forest' } },
    { say: 'grassland, grasslands, prairie, prairies, meadow, meadows', label: 'Grassland', filter: { habitat: 'grassland' } },
    { say: 'wetland, wetlands, marsh, marshes, swamp, swamps, water', label: 'Wetland', filter: { habitat: 'wetland' } },

    { say: 'fish, fishes', label: 'fish', filter: { food: 'fish' } },
    { say: 'seed, seeds, grain, grains', label: 'seed', filter: { food: 'seed' } },
    {
        say: 'invertebrate, invertebrates, insect, insects, worm, worms, bug, bugs', label: 'invertebrate',
        filter: { food: 'invertebrate' },
    },
    { say: 'fruit, fruits, berry, berries', label: 'fruit', filter: { food: 'fruit' } },
    { say: 'rodent, rodents, mouse, mice, rat, rats', label: 'rodent', filter: { food: 'rodent' } },
    { say: 'nectar', label: 'nectar', filter: { food: 'nectar' } },
    { say: 'wild food, any food', label: 'wild food', filter: { food: 'wild (food)' } },

    ...['platform', 'cavity', 'bowl'].map(nest => ({
        say: `${nest}, ${nest} nest, ${nest} nests, ${nest} nester, ${nest} nesters, ${nest} nesting`,
        label: `${nest} nest`, filter: { nest },
    })),
    { say: 'ground nest, ground nests, ground nester, ground nesters, ground nesting', label: 'ground nest', filter: { nest: 'ground' } },
    { say: 'star nest, star nests, star nester, star nesters, wild nest, wild nests', label: 'star nest', filter: { nest: 'wild' } },
    { say: 'no nest, no nests, without a nest, without nest, without nests', label: 'no nest', filter: { nest: 'none' } },

    {
        say: 'brown, brown power, brown powers, when activated', label: 'brown power', filter: { color: 'brown' },
        titles: ['WHEN ACTIVATED'],
    },
    {
        say: 'pink, pink power, pink powers, once between turns, between turns', label: 'pink power', filter: { color: 'pink' },
        titles: ['ONCE BETWEEN TURNS'],
    },
    {
        say: 'white, white power, white powers, when played', label: 'white power', filter: { color: 'white' },
        titles: ['WHEN PLAYED'],
    },
    {
        say: 'teal, teal power, teal powers, end of round, end of the round, round end', label: 'teal power',
        filter: { color: 'teal' }, titles: ['ROUND END'],
    },
    {
        say: 'yellow, yellow power, yellow powers, end of game, end of the game, game end', label: 'yellow power',
        filter: { color: 'yellow' }, titles: ['GAME END'],
    },
    {
        say: 'no power, no powers, without a power, without power, without powers', label: 'no power',
        filter: { color: 'none' },
    },

    { say: 'base game, base set, core, core set, core game', label: 'Base game', filter: { expansion: 'core' } },
    { say: 'european, europe, european expansion, europe expansion', label: 'European expansion', filter: { expansion: 'european' } },
    { say: 'oceania, oceania expansion', label: 'Oceania expansion', filter: { expansion: 'oceania' } },
    { say: 'asia, asian, asia expansion', label: 'Asia', filter: { expansion: 'asia' } },
    { say: 'americas, americas expansion', label: 'Americas expansion', filter: { expansion: 'americas' } },

    { say: 'predator, predators, predatory, hunt, hunts, hunting, hunter, hunters', label: 'predator', filter: { bonus: FALCONER } },
    { say: 'flocking, flock, flocks', label: 'flocking', filter: { bonus: BIRD_COUNTER } },
    { say: 'hummingbird, hummingbirds', label: 'hummingbirds', filter: { type: 'hummingbirds' } },

    { say: 'facing left, left facing, pointing left, looking left', label: 'beak facing left', filter: { beak: 'left' } },
    { say: 'facing right, right facing, pointing right, looking right', label: 'beak facing right', filter: { beak: 'right' } },
    { say: 'fan art, fan art pack', label: 'Fan Art Pack', filter: { fanArt: true } },

    { say: 'free', label: 'free', filter: { range: 'foodCost', min: 0, max: 0 }, show: rangeLabel('foodCost', '= 0') },
    {
        say: 'cheap, inexpensive', label: 'cheap', filter: { range: 'foodCost', min: 0, max: 1 },
        show: rangeLabel('foodCost', '≤ 1'),
    },
    {
        say: 'expensive, costly', label: 'expensive', filter: { range: 'foodCost', min: 3, max: Infinity },
        show: rangeLabel('foodCost', '= 3'),
    },
    { say: 'small, tiny', label: 'small', filter: { range: 'wingspan', min: 0, max: 30 }, show: rangeLabel('wingspan', '≤ 30') },
    { say: 'large, big', label: 'large', filter: { range: 'wingspan', min: 66, max: Infinity }, show: rangeLabel('wingspan', '> 65') },
    {
        say: 'huge, giant, enormous', label: 'huge', filter: { range: 'wingspan', min: 100, max: Infinity },
        show: rangeLabel('wingspan', '≥ 100'),
    },
    {
        say: 'high point, high points, high scoring, high value, big point, big points', label: 'high point',
        filter: { range: 'points', min: 7, max: Infinity }, show: rangeLabel('points', '≥ 7'),
    },
    {
        say: 'low point, low points, low scoring, low value', label: 'low point',
        filter: { range: 'points', min: 0, max: 3 }, show: rangeLabel('points', '< 4'),
    },
]

const NEGATIONS = [
    'no', 'not', 'non', 'without', 'never', 'except', 'excluding', 'don\'t', 'dont', 'doesn\'t', 'doesnt',
    'isn\'t', 'isnt', 'aren\'t', 'arent', 'can\'t', 'cant', 'cannot',
]

// Words a negation reaches across: `don't eat fish`, `not from the base game`. Any other word ends its reach,
// so `non-predator wetland birds` is not about the wetland.
const FILLER = [
    'a', 'an', 'the', 'in', 'their', 'eat', 'eats', 'need', 'needs', 'are', 'is', 'do', 'does', 'live', 'lives',
    'any', 'of', 'have', 'has', 'with', 'from', 'that', 'part', 'go', 'goes', 'be', 'found', 'placed', 'played',
]

// With one of these in the sentence a food word is about the power (`gain fish`, `cache seeds`), not the
// food cost, and stays in the text -- unless one of EATS comes right before it.
const POWER_VERBS = [
    'gain', 'gains', 'get', 'gets', 'cache', 'caches', 'caching', 'store', 'stores', 'steal', 'steals', 'give', 'gives',
    'roll', 'rolls', 'discard', 'discards', 'trade', 'trades', 'spend', 'spends', 'hunt', 'hunts', 'take', 'takes',
    'lay', 'lays', 'draw', 'draws', 'tuck', 'tucks', 'attract', 'attracts',
]
const EATS = ['eat', 'eats', 'eating', 'eater', 'eaters', 'diet', 'cost', 'costs', 'costing', 'need', 'needs', 'feed', 'feeds']

/**
 * Filler a sentence is written with and a card's text is not searched for. Applied only to the words left
 * over from a sentence, never to a plain search. `card` is here because `[card]` is in half the power
 * texts, so it narrows nothing, while `cards` would keep only the powers that spell the word out.
 */
const STOP = new Set(`
    bird birds card cards that which who whom what whose with the a an of in on at and or to for is are be it its
    my me i im can could do does did have has had show find list all any some every live lives living
    power powers ability abilities worth habitat habitats nest nests nester nesters nesting cost costs costing
    eat eats eating eater eaters than least most more less fewer good best from when where their them
    they this these those other there here but only also just very really please want need needs looking
    something anything everything thing things kind kinds type types expansion expansions set sets game let lets by as so
    would should will there's theres whats what's point points stats info details text effect effects mean means
    both you your lot lots many much well still then symbol symbols icon icons
`.split(/\s+/).filter(Boolean).concat(NEGATIONS, ['over', 'under', 'above', 'below', 'between', 'exactly', 'hold', 'holds', 'holding']))

const list = (text: string): string[] => text.split(',').map(entry => entry.trim()).filter(Boolean)

const table = <T>(entries: [string, T][]): Map<string, T> => new Map(entries)

const fold = (text: string): string => removeDiacritics(String(text || '').toLowerCase())

const split = (folded: string): string[] => folded
    .replace(/[’`´]/g, '\'')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/(\d)(?=[^\d\s.,])/g, '$1 ')
    .replace(/([^\d\s.,])(?=\d)/g, '$1 ')
    .replace(/[^\p{L}\p{N}+<>=' ]+/gu, ' ')
    .split(' ')
    .map(word => word.replace(/^'+|'+$/g, ''))
    .filter(Boolean)

/**
 * Splits a search into the words everything here works on: lower case, diacritics folded the way the
 * index folds them, digits apart from what they are stuck to (`30cm`, `5+`, `<30`) and punctuation gone.
 * Card names go through the same steps, so a name in a sentence is found whatever its hyphens.
 */
export const tokenize = (text: string): string[] => split(fold(text))

const nameKey = (words: string[]): string => words.map(word => word.replace(/'/g, '')).join(' ')

/**
 * What the card names say about a run of words. `runs` holds every run of two or more consecutive words
 * of a name, which is what keeps `Forest Owlet` a bird and not the forest habitat plus `owlet`: a run of
 * words that is part of a name is left to the text search as typed. One word is not enough for that --
 * `teal` on its own is a power colour -- but `words` holds them, for `herons egrets`: several kinds of
 * bird, each a word of some name.
 *
 * `whole` are names that count only in full: the bonus cards. `Large Bird Specialist` is a card, but
 * `a large bird` is a bird over 65 cm, and nobody looks for a bonus card by two words from its middle.
 */
export const nameIndex = (names: string[], whole: string[] = []): { runs: Set<string>, words: Set<string> } => {
    const runs = new Set<string>()
    const single = new Set<string>()
    // Folded in one piece: removeDiacritics is some sixty regex passes, and one pass over every name
    // at once costs a fraction of one per name.
    const folded = (of: string[]): string[][] => fold(Array.from(new Set(of)).join('\n')).split('\n').map(split)
    // `of the` is two words of Andean Cock-of-the-Rock and `de la` of thirty French names, and neither
    // says a card was meant: a run has to have a word in it that is not just grammar.
    const telling = (word: string): boolean => word.length > 3 && !STOP.has(word)
    folded(names).forEach(words => {
        words.forEach(word => single.add(word.replace(/'/g, '')))
        for (let from = 0; from < words.length; from++)
            for (let to = from + 2; to <= words.length; to++)
                if (words.slice(from, to).some(telling)) runs.add(nameKey(words.slice(from, to)))
    })
    folded(whole).filter(words => words.length > 1).forEach(words => runs.add(nameKey(words)))
    return { runs, words: single }
}

interface Token {
    word: string
    // Used by a phrase, or filler that belongs to one.
    taken?: boolean
    // Left to the text search exactly as typed.
    kept?: boolean
}

interface Vocabulary {
    terms: Map<string, { label: string, filter: Filter, show?: LabelPart[] }>
    longest: number
}

const COMPARE_BEFORE_TABLE = table(Object.entries(COMPARE_BEFORE).flatMap(([op, say]) =>
    list(say).map((phrase): [string, Comparison] => [phrase, op as Comparison])))
const COMPARE_AFTER_TABLE = table(Object.entries(COMPARE_AFTER).flatMap(([op, say]) =>
    list(say).map((phrase): [string, Comparison] => [phrase, op as Comparison])))
const UNIT_TABLE = table(Object.entries(UNITS).flatMap(([kind, say]) =>
    list(say).map((phrase): [string, RangeKind] => [phrase, kind as RangeKind])))
const MARKER_TABLE = table(Object.entries(MARKERS).flatMap(([kind, say]) =>
    list(say).map((phrase): [string, RangeKind] => [phrase, kind as RangeKind])))

const free = (token: Token): boolean => !!token && !token.taken && !token.kept

/** The longest entry of `entries` that starts at `at` and uses only words nothing else has claimed. */
const phraseAt = <T>(tokens: Token[], at: number, entries: Map<string, T>, longest: number): { value: T, length: number } => {
    for (let length = Math.min(longest, tokens.length - at); length > 0; length--) {
        const run = tokens.slice(at, at + length)
        if (!run.every(free)) continue
        const value = entries.get(run.map(token => token.word).join(' '))
        if (value !== undefined) return { value, length }
    }
    return null
}

const numberAt = (tokens: Token[], at: number): number => {
    const token = tokens[at]
    if (!free(token)) return null
    if (/^\d{1,3}$/.test(token.word)) return Number(token.word)
    return token.word in NUMBER_WORDS ? NUMBER_WORDS[token.word] : null
}

const words = (tokens: Token[], from: number, to: number): string => tokens.slice(from, to).map(token => token.word).join(' ')

const take = (tokens: Token[], from: number, to: number) => tokens.slice(from, to).forEach(token => token.taken = true)

const rangeOf = (comparison: Comparison, n: number): { min: number, max: number, text: string } => {
    switch (comparison) {
        case 'ge': return { min: n, max: Infinity, text: `≥ ${n}` }
        case 'gt': return { min: n + 1, max: Infinity, text: `> ${n}` }
        case 'le': return { min: 0, max: n, text: `≤ ${n}` }
        case 'lt': return { min: 0, max: n - 1, text: `< ${n}` }
        default: return { min: n, max: n, text: `= ${n}` }
    }
}

const rangePhrase = (tokens: Token[], from: number, to: number, kind: RangeKind, comparison: Comparison, n: number): Phrase => {
    const { min, max, text } = rangeOf(comparison, n)
    return { words: words(tokens, from, to), label: rangeLabel(kind, text), filter: { range: kind, min, max } }
}

/**
 * A number and what it measures, starting at `at`: `at least 5 points`, `5+ points`, `2 points or less`,
 * `wingspan over 100 cm`, `egg limit of 6`, `worth 5 or more`, `costs 1` (before a food), `between 50 and
 * 75 cm`, and `under 30` -- a compared number of 10 or more can only be centimetres, since nothing else on
 * a card goes that high.
 */
const numberPhrase = (tokens: Token[], at: number, afterPowerVerb: boolean): { phrase: Phrase, end: number } => {
    let next = at
    let comparison: Comparison = null
    let kind: RangeKind = null

    const marker = phraseAt(tokens, next, MARKER_TABLE, 2)
    if (marker) {
        kind = marker.value
        next += marker.length
        while (free(tokens[next]) && GLUE.includes(tokens[next].word)) next++
    }

    if (free(tokens[next]) && tokens[next].word === 'between') {
        const low = numberAt(tokens, next + 1)
        const high = numberAt(tokens, next + 3)
        const unit = phraseAt(tokens, next + 4, UNIT_TABLE, 2)
        if (low !== null && high !== null && tokens[next + 2]?.word === 'and' && (unit || kind || high >= 10)) {
            const end = next + 4 + (unit ? unit.length : 0)
            const of = unit ? unit.value : kind || 'wingspan'
            const label = rangeLabel(of, `${low}–${high}`)
            return { phrase: { words: words(tokens, at, end), label, filter: { range: of, min: low, max: high } }, end }
        }
        return null
    }

    const before = phraseAt(tokens, next, COMPARE_BEFORE_TABLE, 3)
    if (before) {
        comparison = before.value
        next += before.length
    }

    const n = numberAt(tokens, next)
    if (n === null) return null
    next++

    const after = () => {
        const found = phraseAt(tokens, next, COMPARE_AFTER_TABLE, 2)
        if (found && !comparison) comparison = found.value
        if (found) next += found.length
    }
    after()

    let beforeUnit = next
    while (free(tokens[beforeUnit]) && ['a', 'an', 'of'].includes(tokens[beforeUnit].word)) beforeUnit++
    const unit = phraseAt(tokens, beforeUnit, UNIT_TABLE, 2)
    if (unit) {
        // `costs 5 points` is about the points, whatever came first.
        kind = unit.value
        next = beforeUnit + unit.length
        after()
    }

    if (!kind && comparison && n >= 10) kind = 'wingspan'
    if (!kind) return null
    // `lay 2 eggs` and `gain 1 food` are what a power does, not how many eggs or how much food a bird has.
    if (!marker && !comparison && afterPowerVerb && (kind === 'eggs' || kind === 'foodCost')) return null

    return { phrase: rangePhrase(tokens, at, next, kind, comparison || 'eq', n), end: next }
}

/** How far back a negation (or `only`) reaches from the word at `at`: the index it starts at, or -1. */
const reachBack = (tokens: Token[], at: number, wanted: string[]): number => {
    for (let index = at - 1; index >= 0 && index >= at - 4; index--) {
        const token = tokens[index]
        if (!free(token)) return -1
        if (wanted.includes(token.word)) return index
        if (!FILLER.includes(token.word)) return -1
    }
    return -1
}

const readTokens = (tokens: Token[], vocabulary: Vocabulary): Phrase[] => {
    const phrases: { at: number, phrase: Phrase }[] = []
    const hasPowerVerb = tokens.some(token => POWER_VERBS.includes(token.word))

    // Numbers first, so that `food cost of 2` is a number before `food` is anything else.
    for (let at = 0; at < tokens.length; at++) {
        if (!free(tokens[at])) continue
        const afterPowerVerb = tokens.slice(Math.max(0, at - 2), at).some(token => POWER_VERBS.includes(token.word))
        const found = numberPhrase(tokens, at, afterPowerVerb)
        if (!found) continue
        take(tokens, at, found.end)
        phrases.push({ at, phrase: found.phrase })
        at = found.end - 1
    }
    const measured = new Set(phrases.map(({ phrase }) => phrase.filter.range))

    for (let at = 0; at < tokens.length; at++) {
        const found = phraseAt(tokens, at, vocabulary.terms, vocabulary.longest)
        if (!found) continue
        const { label, filter, show } = found.value
        const end = at + found.length

        if (filter.food && hasPowerVerb && !tokens.slice(Math.max(0, at - 3), at).some(token => EATS.includes(token.word)))
            continue
        // `attract hummingbirds` is what a power does.
        if (filter.type && hasPowerVerb) continue
        if (filter.range) {
            // `not cheap` has no filter to become, so it is left to the text rather than read as `cheap`.
            if (reachBack(tokens, at, NEGATIONS) >= 0) continue
            // A number says it better than an adjective: `tiny birds under 20cm` is under 20 cm.
            take(tokens, at, end)
            if (!measured.has(filter.range))
                phrases.push({ at, phrase: { words: words(tokens, at, end), label: show, filter } })
            continue
        }

        const negatable = !filter.type && !filter.beak && !filter.fanArt && filter.nest !== 'none' && filter.color !== 'none'
        const negatedFrom = negatable ? reachBack(tokens, at, NEGATIONS) : -1
        const onlyFrom = filter.habitat && negatedFrom < 0 ? reachBack(tokens, at, ['only']) : -1
        const onlyAfter = filter.habitat && negatedFrom < 0 && onlyFrom < 0 && free(tokens[end]) && tokens[end].word === 'only'
        const from = negatedFrom >= 0 ? negatedFrom : onlyFrom >= 0 ? onlyFrom : at
        const to = onlyAfter ? end + 1 : end
        const not = negatedFrom >= 0
        const only = onlyFrom >= 0 || onlyAfter

        take(tokens, from, to)
        phrases.push({
            at: from,
            phrase: {
                words: words(tokens, from, to),
                label: [
                    ...(not ? [{ key: filter.food ? 'no' : 'not' }] : only ? [{ key: 'only' }] : filter.food ? [{ key: 'eats' }] : []),
                    { key: label },
                ],
                filter: { ...filter, ...(not ? { not } : {}), ...(only ? { only } : {}) },
            },
        })
        at = end - 1
    }

    // A unit left behind by a number that has been read (`tiny birds under 20cm wingspan`) is not a word
    // to search for: there it would keep only the powers that mention a wingspan.
    tokens.filter(free).forEach(token => {
        const unit = UNIT_TABLE.get(token.word) || MARKER_TABLE.get(token.word)
        if (unit && measured.has(unit)) token.taken = true
    })

    return phrases.sort((a, b) => a.at - b.at).map(({ phrase }) => phrase)
}

/**
 * Builds the reader for one language's cards. `names` are the names a run of words may belong to and
 * `whole` the ones that count only in full (see `nameIndex`), both read on first use: a session that
 * never types a sentence never pays for them. `translated` is the language file's `other` sheet, already
 * flattened to key -> text.
 */
export const sentenceReader = (
    names: () => string[], translated: { [key: string]: string } = {}, whole: () => string[] = () => []
) => {
    let index: ReturnType<typeof nameIndex>
    let vocabulary: Vocabulary

    const build = (): Vocabulary => {
        const terms: Vocabulary['terms'] = new Map()
        TERMS.forEach(({ say, label, filter, titles, show }) => {
            const term = { label, filter, show }
            list(say).forEach(phrase => terms.set(phrase, term))
            // The site's own translated labels, read as the phrase they label. English stays alongside:
            // the filters are the same in every language, and so are a card's English name and habitat.
            ;[label, ...(titles || [])].forEach(key => {
                const phrase = tokenize(translated[key]).join(' ')
                if (phrase && !terms.has(phrase)) terms.set(phrase, term)
            })
        })
        return { terms, longest: Math.max(...Array.from(terms.keys()).map(phrase => phrase.split(' ').length)) }
    }

    return {
        read: (text: string, asText: string[] = []): Reading => {
            vocabulary = vocabulary || build()
            index = index || nameIndex(names(), whole())
            const runs = index.runs
            const tokens: Token[] = tokenize(text).map(word => ({ word }))

            // Phrases the player turned back into plain text by removing their chip.
            asText.forEach(phrase => {
                const wanted = phrase.split(' ')
                for (let at = 0; at + wanted.length <= tokens.length; at++)
                    if (wanted.every((word, offset) => tokens[at + offset].word === word))
                        tokens.slice(at, at + wanted.length).forEach(token => token.kept = true)
            })

            // Card names, longest first.
            let named = false
            for (let length = tokens.length; length >= 2; length--)
                for (let at = 0; at + length <= tokens.length; at++) {
                    const run = tokens.slice(at, at + length)
                    if (run.every(token => !token.kept) && runs.has(nameKey(run.map(token => token.word)))) {
                        run.forEach(token => token.kept = true)
                        named = true
                    }
                }

            const phrases = readTokens(tokens, vocabulary)

            // A negation no phrase used governs the words after it, up to the next phrase.
            const refused: string[] = []
            let negated = false
            tokens.forEach(token => {
                if (token.taken) negated = false
                else if (!token.kept && NEGATIONS.includes(token.word)) negated = true
                if (negated && !token.kept) {
                    token.taken = true
                    refused.push(token.word)
                }
            })

            const rest = tokens
                .filter(token => !token.taken && (token.kept || (!STOP.has(token.word) && token.word.length > 1)))
                .map(token => ({ word: token.word, kept: !!token.kept }))

            return { phrases, rest, named, refused: refused.length > 1 ? refused : [] }
        },

        /** Whether `word` is a whole word of some bird's name. */
        isNameWord: (word: string): boolean => {
            index = index || nameIndex(names(), whole())
            return index.words.has(word)
        },
    }
}

/** The entries of `asText` whose words are still in the search box; an emptied box keeps none. */
export const stillTyped = (text: string, asText: string[]): string[] => {
    const typed = ` ${tokenize(text).join(' ')} `
    return asText.filter(phrase => typed.includes(` ${phrase} `))
}

/** What the phrases of a sentence add up to, on top of the search form's own state. */
export interface Narrowed {
    query: SearchQuery
    // Two things a sentence can ask for that the form has no control for: a bird that is not a predator
    // (or does not flock), and whether a bird has a power at all. The form counts a bird without a power
    // as white, so `white power` asks for one here and `no power` for none; null when it does not matter.
    withoutBonus: number[]
    power: boolean | null
    // The sentence and the form contradict each other (`forest` with the forest toggle set to exclude).
    impossible: boolean
}

/**
 * Applies the phrases on top of the form's state without widening it: a card has to pass both. `text` is
 * what is left for the text search. The form's own query is never changed -- the caller keeps it.
 */
export const narrowQuery = (form: SearchQuery, phrases: Phrase[], text: string): Narrowed => {
    const filters = phrases.map(phrase => phrase.filter)
    let impossible = false
    const both = (formState: number, wanted: number): number => {
        if (formState && formState !== wanted) impossible = true
        return wanted
    }

    const habitat = { ...form.stats.habitat }
    filters.filter(filter => filter.habitat).forEach(filter => {
        habitat[filter.habitat] = both(habitat[filter.habitat], filter.not ? 2 : 1)
        if (filter.only)
            Object.keys(habitat).filter(other => other !== filter.habitat).forEach(other => habitat[other] = both(habitat[other], 2))
    })

    const food = { ...form.food }
    filters.filter(filter => filter.food).forEach(filter => food[filter.food] = both(food[filter.food], filter.not ? 2 : 1))

    // Several of a kind are alternatives (`bowl or cavity nest`); a negated one is taken out.
    const among = <T>(formState: T, kind: 'nest' | 'color' | 'expansion'): T => {
        // `no power` is not one of the form's colours; see `power`.
        const of = filters.filter(filter => filter[kind] && !(kind === 'color' && filter.color === 'none'))
        const wanted = of.filter(filter => !filter.not).map(filter => filter[kind])
        const unwanted = of.filter(filter => filter.not).map(filter => filter[kind])
        return Object.keys(formState).reduce((acc, key) => ({
            ...acc,
            [key]: formState[key] && (!wanted.length || wanted.includes(key)) && !unwanted.includes(key),
        }), {} as T)
    }

    const range = (formState: { min: number, max: number }, kind: RangeKind) =>
        filters.filter(filter => filter.range === kind).reduce((acc, filter) => ({
            min: Math.max(acc.min, filter.min), max: Math.min(acc.max, filter.max),
        }), formState)

    const namesExpansion = filters.some(filter => filter.expansion && !filter.not)
    const hummingbirds = filters.some(filter => filter.type === 'hummingbirds')
    // Everything but an expansion is a property of a bird, which a bonus card does not have and a
    // hummingbird has only as the zeros the data fills in: no cost, no points, a wingspan of 0.
    const aboutBirds = filters.some(filter => !filter.expansion && !filter.type)

    const beak = filters.filter(filter => filter.beak).reduce((acc, filter) => {
        const wanted = { left: filter.beak === 'left', right: filter.beak === 'right' }
        const narrowed = { left: acc.left && wanted.left, right: acc.right && wanted.right }
        if (!narrowed.left && !narrowed.right) impossible = true
        return narrowed
    }, form.beak)

    const query: SearchQuery = {
        ...form,
        main: text,
        bonus: Array.from(new Set([...form.bonus, ...filters.filter(filter => filter.bonus && !filter.not).map(filter => filter.bonus)])),
        stats: {
            ...form.stats,
            habitat,
            birds: form.stats.birds && !hummingbirds,
            hummingbirds: form.stats.hummingbirds && (hummingbirds || !aboutBirds),
            bonuses: form.stats.bonuses && !hummingbirds && !aboutBirds,
        },
        expansion: among(form.expansion, 'expansion'),
        // A named expansion is that box of cards, which a promo pack is not part of.
        promoPack: namesExpansion
            ? Object.keys(form.promoPack).reduce((acc, key) => ({ ...acc, [key]: false }), {} as SearchQuery['promoPack'])
            : form.promoPack,
        eggs: range(form.eggs, 'eggs'),
        points: range(form.points, 'points'),
        wingspan: range(form.wingspan, 'wingspan'),
        foodCost: range(form.foodCost, 'foodCost'),
        colors: among(form.colors, 'color'),
        food,
        nest: among(form.nest, 'nest'),
        beak,
        fanArt: form.fanArt || filters.some(filter => filter.fanArt),
    }

    return {
        query,
        withoutBonus: filters.filter(filter => filter.bonus && filter.not).map(filter => filter.bonus),
        power: filters.some(filter => filter.color === 'none') ? false
            : filters.some(filter => filter.color && !filter.not) ? true : null,
        impossible,
    }
}

/**
 * A shorter form of a leftover word for the text search to try when the word as typed finds nothing with
 * the rest. The search matches the start of a word, so `owl` finds what `owls` cannot and `tuck` what
 * `tucking` cannot; null when there is nothing to take off.
 */
export const stem = (word: string): string => {
    const cut = word === 'geese' ? 'goose'
        : word.endsWith('\'s') ? word.slice(0, -2)
        : word.endsWith('ies') ? `${word.slice(0, -3)}y`
        : /(s|x|z|ch|sh)es$/.test(word) ? word.slice(0, -2)
        : word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1)
        : word.endsWith('ing') ? word.slice(0, -3)
        : word.endsWith('ed') ? word.slice(0, -2)
        : word
    return cut.length > 2 && cut !== word ? cut : null
}

/**
 * A player's word for something the cards call by another name, tried last: only when neither the words
 * as typed nor their stems find a card, so a rewrite never replaces a search that already works (one
 * card does say `reroll`). Plurals and `-s` forms need no entry of their own, their stem has one. The
 * `-ing` and `-ed` forms of a verb that ends in `e` do: their stem (`stor`, `migrat`) is not a word, and
 * as the start of one it finds the storks.
 */
export const SYNONYMS: { [word: string]: string } = {
    store: 'cache', storing: 'cache', stored: 'cache', stash: 'cache', hoard: 'cache',
    feeder: 'birdfeeder', reroll: 'reset',
    extra: 'additional', migrate: 'move', migrating: 'move', migrated: 'move',
    opponent: 'player',
    underneath: 'behind', beneath: 'behind',
    swap: 'trade', exchange: 'trade', exchanging: 'trade', exchanged: 'trade',
    duplicate: 'copy', duplicating: 'copy', duplicated: 'copy',
}
