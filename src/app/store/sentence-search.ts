import { FORMAT, OPTIONAL_MARK, removeDiacritics } from './cards-search'
import { SearchQuery } from './app.interfaces'
import { fanArtFilter } from './fan-art-filter'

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
    /**
     * Words of one character that are neither searched nor understood: the `5` of `forest birds 5`. The
     * text search cannot do anything with them, and the player is told so rather than left to guess.
     */
    dropped: string[]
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

// Units that follow a number: `5 points`, `30 cm`. Exported for the spec, which tries every one of them.
export const UNITS: { [key in RangeKind]: string } = {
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
 * and up) and `high point` (7 and up) have no such line and are a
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
    'isn\'t', 'isnt', 'aren\'t', 'arent', 'can\'t', 'cant', 'cannot', 'neither', 'nor',
]

// What joins the items of a list: `not oceania or european`. A comma does too, and is kept on the token
// before it, because punctuation is gone by the time the words are read. The nouns may stand between two
// items without ending the list: `not oceania birds or european birds`.
const CONNECTORS = ['and', 'or']
const LISTED_NOUNS = ['bird', 'birds', 'card', 'cards', 'ones']

// What else may stand between two items for the second to be under the first one's `not`: an article
// (`without a bowl or a cavity nest`) and, after `or`, a preposition said again (`not from oceania or
// from europe`). See `carries`.
const ARTICLES = ['a', 'an', 'the', 'any', 'their']
const PREPOSITIONS = ['in', 'from', 'of', 'part']

// A text longer than this is not read. Nobody types a sentence of a hundred words, but a pasted page is
// that long, and it is left to the text search exactly as before. A number stuck to its unit counts as
// two (`40cm`), and a sentence that names twelve filters has 44. Reading 100 words takes under 10 ms.
const MAX_WORDS = 100

// Words a negation reaches across: `don't eat fish`, `not from the base game`. Any other word ends its reach,
// so `non-predator wetland birds` is not about the wetland. Exported for the spec, which tries every one of
// them between two items of a list; see `carries` for which of them a negation is carried over.
export const FILLER = [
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
    // An accent typed or stored as a mark of its own (`e` + U+0301, as in fifty of the French names) is
    // part of its letter, not a gap between two words: it is left out, as the index leaves it out
    // (`OPTIONAL_MARK`). A mark that is part of its letter stays, as the index keeps it: a vowel sign or
    // a tone mark of Thai, a vowel sign of Devanagari or the sign that joins two of its consonants.
    // Without it a word is another word, and cut at it a word is two. A joiner takes no place in a word.
    .replace(OPTIONAL_MARK, '')
    .replace(FORMAT, '')
    .replace(/[’`´]/g, '\'')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    // A dash between two numbers is a range: `50-75cm` is `50 to 75 cm`. So is one between a number's
    // unit, of one or two words, and the next number: `30cm-50cm`, `5 victory points - 7 victory points`.
    .replace(/(\d)\s*[-–—]\s*(?=\d)/g, '$1 to ')
    .replace(/(\d\s*\p{L}+(?: \p{L}+)?)\s*[-–—]\s*(?=\d)/gu, '$1 to ')
    .replace(/(\d)(?=[^\d\s.,])/g, '$1 ')
    .replace(/([^\d\s.,])(?=\d)/g, '$1 ')
    .replace(/[^\p{L}\p{M}\p{N}+<>=' ]+/gu, ' ')
    .split(' ')
    .map(word => word.replace(/^'+|'+$/g, ''))
    .filter(Boolean)

/**
 * Splits a search into the words everything here works on: lower case, diacritics folded the way the
 * index folds them, digits apart from what they are stuck to (`30cm`, `5+`, `<30`), a dash between two
 * numbers turned into `to`, and punctuation gone. Card names go through the same steps, so a name in a
 * sentence is found whatever its hyphens.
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
 *
 * `longest` is the number of words in the longest name, which is as long as a run can be.
 */
export const nameIndex = (
    names: string[], whole: string[] = []
): { runs: Set<string>, words: Set<string>, longest: number } => {
    const runs = new Set<string>()
    const single = new Set<string>()
    let longest = 0
    // Folded in one piece: removeDiacritics is some sixty regex passes, and one pass over every name
    // at once costs a fraction of one per name.
    const folded = (of: string[]): string[][] => fold(Array.from(new Set(of)).join('\n')).split('\n').map(split)
    // `of the` is two words of Andean Cock-of-the-Rock and `de la` of thirty French names, and neither
    // says a card was meant: a run has to have a word in it that is not just grammar.
    const telling = (word: string): boolean => word.length > 3 && !STOP.has(word)
    // Nor does a piece of a name that starts or ends on grammar: `and white` is two words of
    // Black-and-White Warbler, and in `pink and white powers` it joins two colours. A whole name is
    // a name however it starts (`Ny Guinea Fløjtefugl`).
    const edge = (word: string): boolean => word.length > 2 && !STOP.has(word)
    folded(names).forEach(words => {
        longest = Math.max(longest, words.length)
        words.forEach(word => single.add(word.replace(/'/g, '')))
        for (let from = 0; from < words.length; from++)
            for (let to = from + 2; to <= words.length; to++) {
                const run = words.slice(from, to)
                const all = from === 0 && to === words.length
                if (run.some(telling) && (all || (edge(run[0]) && edge(run[run.length - 1])))) runs.add(nameKey(run))
            }
    })
    folded(whole).filter(words => words.length > 1).forEach(words => {
        longest = Math.max(longest, words.length)
        runs.add(nameKey(words))
    })
    return { runs, words: single, longest }
}

interface Token {
    word: string
    // Used by a phrase, or filler that belongs to one.
    taken?: boolean
    // Left to the text search exactly as typed.
    kept?: boolean
    // A comma followed the word.
    comma?: boolean
}

interface Vocabulary {
    terms: Map<string, { label: string, filter: Filter, show?: LabelPart[] }>
    longest: number
    // Whether the Fan Art Pack filter's phrases are among the terms: see `build` in `sentenceReader`.
    fanArt: boolean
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

/** What a number phrase says: one compared number, or the two ends of a range. No `kind`: nothing to read here. */
interface Measure {
    end: number
    kind: RangeKind
    comparison?: Comparison
    n?: number
    low?: number
    high?: number
}

// What a comparison becomes with a negation in front of it: `not under 30 cm` is 30 cm or more.
const OPPOSITE: { [key in Comparison]?: Comparison } = { ge: 'lt', gt: 'le', le: 'gt', lt: 'ge' }

/**
 * The phrase for a measure whose words start at `from`. With a negation in front the comparison is turned
 * round; an exact value or a range has nothing to turn into, and gives null.
 */
const measurePhrase = (tokens: Token[], from: number, found: Measure, negated: boolean): Phrase => {
    if (found.comparison === undefined) {
        if (negated) return null
        const label = rangeLabel(found.kind, `${found.low}–${found.high}`)
        return { words: words(tokens, from, found.end), label, filter: { range: found.kind, min: found.low, max: found.high } }
    }
    const comparison = negated ? OPPOSITE[found.comparison] : found.comparison
    return comparison ? rangePhrase(tokens, from, found.end, found.kind, comparison, found.n) : null
}

/**
 * A number and what it measures, starting at `at`: `at least 5 points`, `5+ points`, `2 points or less`,
 * `wingspan over 100 cm`, `egg limit of 6`, `worth 5 or more`, `costs 1` (before a food), `between 50 and
 * 75 cm`, `50 to 75 cm`, `from 5 to 7 points` (and `50-75cm`, which `split` has turned into `50 to 75 cm`),
 * the same with the unit on both numbers (`between 30cm and 50cm`, `2 eggs to 4 eggs`, `30cm-50cm`), and
 * `under 30` -- a compared number of 10 or more can only be centimetres, since nothing else on a card goes
 * that high.
 */
const numberPhrase = (tokens: Token[], at: number, afterPowerVerb: boolean): Measure => {
    let next = at
    let comparison: Comparison = null
    let kind: RangeKind = null

    const marker = phraseAt(tokens, next, MARKER_TABLE, 2)
    if (marker) {
        kind = marker.value
        next += marker.length
        while (free(tokens[next]) && GLUE.includes(tokens[next].word)) next++
    }
    // `lay 2 eggs` and `gain 1 food` are what a power does, not how many eggs or how much food a bird has.
    const aboutPower = (of: RangeKind): boolean => !marker && afterPowerVerb && (of === 'eggs' || of === 'foodCost')

    const opener = free(tokens[next]) && ['between', 'from'].includes(tokens[next].word) ? tokens[next].word : null
    const first = opener ? next + 1 : next
    const low = numberAt(tokens, first)
    // The unit may be written on both numbers (`between 30cm and 50cm`) or on the first alone (`30cm to 50`).
    const lowUnit = low !== null ? phraseAt(tokens, first + 1, UNIT_TABLE, 2) : null
    const joinerAt = first + 1 + (lowUnit ? lowUnit.length : 0)
    const joiner = free(tokens[joinerAt]) ? tokens[joinerAt].word : null
    const high = low !== null ? numberAt(tokens, joinerAt + 1) : null
    const highUnit = high !== null ? phraseAt(tokens, joinerAt + 2, UNIT_TABLE, 2) : null
    // Two different units are two numbers, not the ends of one range: `5 points to 7 eggs`.
    const oneUnit = !lowUnit || !highUnit || lowUnit.value === highUnit.value
    if (high !== null && oneUnit && (joiner === 'to' || (opener === 'between' && joiner === 'and'))) {
        const of = highUnit ? highUnit.value : lowUnit ? lowUnit.value : kind || (high >= 10 ? 'wingspan' : null)
        if (!of) return null
        // What a power does is passed over whole, so that `lay 2 to 3 eggs` does not leave `3 eggs` behind.
        const end = joinerAt + 2 + (highUnit ? highUnit.length : 0)
        return { end, kind: aboutPower(of) ? null : of, low: Math.min(low, high), high: Math.max(low, high) }
    }
    if (opener === 'between') return null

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
    if (!comparison && aboutPower(kind)) return null

    return { end: next, kind, comparison: comparison || 'eq', n }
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

// What a phrase is about, for telling whether two of them are items of one list.
const kindOf = (filter: Filter): string =>
    ['habitat', 'food', 'nest', 'color', 'expansion', 'bonus'].find(key => filter[key] !== undefined) || null

// A word that can stand between two items of a list, for telling that `ground` is listed with nests.
const joining = (token: Token): boolean =>
    free(token) && (CONNECTORS.includes(token.word) || FILLER.includes(token.word) || LISTED_NOUNS.includes(token.word))

/**
 * Whether the words from `from` up to `to` do nothing but join two items of a list: `or`, `and` and
 * filler -- or nothing at all, after a comma (`no fish, rodents or seeds`).
 */
const joins = (tokens: Token[], from: number, to: number): boolean => {
    const between = tokens.slice(from, to)
    return between.every(joining) && (between.some(token => CONNECTORS.includes(token.word)) || !!tokens[from - 1]?.comma)
}

/**
 * Whether a negation in front of one item holds for the next one too, given the words from `from` up to
 * `to` that stand between them. It does while the list is bare: `and`, `or` or a comma, with nothing else
 * but an article or the noun (`without bowl or cavity nests`, `no fish, rodents or seeds`, `not oceania
 * birds or european birds`). After `or` a preposition may be said again: `not from oceania or from europe`
 * leaves out both.
 *
 * Every other word ends the negation's reach, because the next item then comes with words of its own that
 * say how it is meant. That is `with`, a verb or `that` -- `without a bowl nest and with a cavity nest`,
 * `don't eat fish and eat rodents`, `not brown and have a pink power` -- and, after `and` or a comma, a
 * preposition: `not in the forest and in the wetland` asks for the wetland. These are the same words a
 * negation is looked for across (`FILLER`): `don't eat fish` reaches its fish over `eat`, and for that
 * very reason an `eat` that comes after the fish starts something new.
 */
const carries = (tokens: Token[], from: number, to: number): boolean => {
    const between = tokens.slice(from, to)
    const or = between.some(token => token.word === 'or')
    return between.every(token => free(token) && (CONNECTORS.includes(token.word) || ARTICLES.includes(token.word)
            || LISTED_NOUNS.includes(token.word) || (or && PREPOSITIONS.includes(token.word))))
        && (between.some(token => CONNECTORS.includes(token.word)) || !!tokens[from - 1]?.comma)
}

interface Found {
    at: number
    end: number
    phrase: Phrase
}

// The same words read the same way twice (`wetland birds or wetland things`) are one chip.
const unique = (found: Found[]): Found[] => found.filter(({ phrase }, index) =>
    found.findIndex(other => other.phrase.words === phrase.words
        && JSON.stringify(other.phrase.filter) === JSON.stringify(phrase.filter)) === index)

/**
 * The phrases the player turned back into plain text by removing their chip are taken out here, after
 * everything has been read, and their words kept as typed. Reading first means removing one chip never
 * changes what another says: `not oceania or european` without its first chip still leaves Europe out.
 */
const withoutRemoved = (tokens: Token[], found: Found[], asText: string[]): Found[] => found.filter(({ at, end, phrase }) => {
    if (!asText.includes(phrase.words)) return true
    tokens.slice(at, end).forEach(token => {
        token.taken = false
        token.kept = true
    })
    return false
})

const readTokens = (tokens: Token[], vocabulary: Vocabulary, asText: string[]): Phrase[] => {
    let numbers: Found[] = []
    const hasPowerVerb = tokens.some(token => POWER_VERBS.includes(token.word))

    // Numbers first, so that `food cost of 2` is a number before `food` is anything else.
    for (let at = 0; at < tokens.length; at++) {
        if (!free(tokens[at])) continue
        const afterPowerVerb = tokens.slice(Math.max(0, at - 2), at).some(token => POWER_VERBS.includes(token.word))
        const found = numberPhrase(tokens, at, afterPowerVerb)
        if (!found) continue
        // `not under 30 cm` is 30 cm or more. `not exactly 5 points` has no filter to become: it is left
        // alone, negation and all, rather than read as the 5 points that were not wanted.
        const negatedFrom = reachBack(tokens, at, NEGATIONS)
        const from = negatedFrom >= 0 ? negatedFrom : at
        const phrase = found.kind ? measurePhrase(tokens, from, found, negatedFrom >= 0) : null
        if (phrase) {
            take(tokens, from, found.end)
            numbers.push({ at: from, end: found.end, phrase })
        }
        at = found.end - 1
    }
    numbers = withoutRemoved(tokens, unique(numbers), asText)
    const measured = new Set(numbers.map(({ phrase }) => phrase.filter.range))

    let terms: Found[] = []
    // The item before, which this one may be listed with, and where a size word ruled out by a negation ended.
    let last: { end: number, kind: string, not: boolean } = null
    let ruledOut = -1
    // `ground` alone is in too many power texts to be the nest, but not where it is listed with nests:
    // `ground or cavity nests`, `bowl, ground or star nests`.
    const groundListed = (at: number): boolean => {
        if (!free(tokens[at]) || tokens[at].word !== 'ground') return false
        if (last && last.kind === 'nest' && joins(tokens, last.end, at)) return true
        for (let next = at + 1; next < tokens.length; next++) {
            const after = phraseAt(tokens, next, vocabulary.terms, vocabulary.longest)
            if (after) return after.value.filter.nest !== undefined && joins(tokens, at + 1, next)
            // Only what can stand between two items of a list is looked past.
            if (!joining(tokens[next])) return false
        }
        return false
    }
    for (let at = 0; at < tokens.length; at++) {
        const found = phraseAt(tokens, at, vocabulary.terms, vocabulary.longest)
            || (groundListed(at) ? { value: vocabulary.terms.get('ground nest'), length: 1 } : null)
        if (!found) continue
        const { label, filter, show } = found.value
        const end = at + found.length

        if (filter.food && hasPowerVerb && !tokens.slice(Math.max(0, at - 3), at).some(token => EATS.includes(token.word)))
            continue
        // `attract hummingbirds` is what a power does.
        if (filter.type && hasPowerVerb) continue
        if (filter.range) {
            // `not cheap` has no filter to become, so it is left to the text rather than read as `cheap`,
            // and so is what it is listed with: `not cheap or small`.
            if (reachBack(tokens, at, NEGATIONS) >= 0 || (ruledOut >= 0 && carries(tokens, ruledOut, at))) {
                ruledOut = end
                continue
            }
            // A number says it better than an adjective: `tiny birds under 20cm` is under 20 cm.
            take(tokens, at, end)
            if (!measured.has(filter.range))
                terms.push({ at, end, phrase: { words: words(tokens, at, end), label: show, filter } })
            continue
        }

        const kind = kindOf(filter)
        const negatable = !filter.type && !filter.beak && !filter.fanArt && filter.nest !== 'none' && filter.color !== 'none'
        const negatedFrom = negatable ? reachBack(tokens, at, NEGATIONS) : -1
        // A negation holds for the rest of its list: `not oceania or european` leaves out both.
        const listed = negatable && negatedFrom < 0 && !!last && last.not && last.kind === kind && carries(tokens, last.end, at)
        const not = negatedFrom >= 0 || listed
        const onlyFrom = filter.habitat && !not ? reachBack(tokens, at, ['only']) : -1
        const onlyAfter = filter.habitat && !not && onlyFrom < 0 && free(tokens[end]) && tokens[end].word === 'only'
        const from = negatedFrom >= 0 ? negatedFrom : onlyFrom >= 0 ? onlyFrom : at
        const to = onlyAfter ? end + 1 : end
        const only = onlyFrom >= 0 || onlyAfter

        take(tokens, from, to)
        terms.push({
            at: from,
            end: to,
            phrase: {
                words: words(tokens, from, to),
                label: [
                    ...(not ? [{ key: filter.food ? 'no' : 'not' }] : only ? [{ key: 'only' }] : filter.food ? [{ key: 'eats' }] : []),
                    { key: label },
                ],
                filter: { ...filter, ...(not ? { not } : {}), ...(only ? { only } : {}) },
            },
        })
        last = { end: to, kind, not }
        at = end - 1
    }
    terms = withoutRemoved(tokens, unique(terms), asText)

    // A unit left behind by a number that has been read (`tiny birds under 20cm wingspan`) is not a word
    // to search for: there it would keep only the powers that mention a wingspan.
    tokens.filter(free).forEach(token => {
        const unit = UNIT_TABLE.get(token.word) || MARKER_TABLE.get(token.word)
        if (unit && measured.has(unit)) token.taken = true
    })

    return [...numbers, ...terms].sort((a, b) => a.at - b.at).map(({ phrase }) => phrase)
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
        // While the Fan Art Pack filter is hidden (fan-art-filter.ts) its phrases are no phrases, in
        // English or as a translator wrote the label: `fan art` is two words for the text search,
        // like any other words the reader does not know.
        const fanArt = fanArtFilter()
        TERMS.filter(({ filter }) => fanArt || !filter.fanArt).forEach(({ say, label, filter, titles, show }) => {
            const term = { label, filter, show }
            list(say).forEach(phrase => terms.set(phrase, term))
            // The site's own translated labels, read as the phrase they label. English stays alongside:
            // the filters are the same in every language, and so are a card's English name and habitat.
            ;[label, ...(titles || [])].forEach(key => {
                const phrase = tokenize(translated[key]).join(' ')
                if (phrase && !terms.has(phrase)) terms.set(phrase, term)
            })
        })
        return { terms, longest: Math.max(...Array.from(terms.keys()).map(phrase => phrase.split(' ').length)), fanArt }
    }

    return {
        read: (text: string, asText: string[] = []): Reading => {
            // Built once. The second half is for the specs, which try the reader with the filter both ways.
            if (!vocabulary || vocabulary.fanArt !== fanArtFilter())
                vocabulary = build()
            index = index || nameIndex(names(), whole())
            const { runs, longest } = index
            // Split at the commas first, to remember where they were: a comma joins a list.
            const tokens: Token[] = fold(text).split(/[,;]/).flatMap((piece, at, pieces) => {
                const of: Token[] = split(piece).map(word => ({ word }))
                if (of.length && at < pieces.length - 1) of[of.length - 1].comma = true
                return of
            })
            if (tokens.length > MAX_WORDS)
                return { phrases: [], rest: [], named: false, refused: [], dropped: [] }

            // Card names, longest first, and no longer than the longest name there is. A run made of
            // nothing but filter words and grammar is not one: `giant fish eaters` are big birds that
            // eat fish, though `giant fish` is two words of a name.
            const filterWord = (word: string): boolean => STOP.has(word) || vocabulary.terms.has(word)
            let named = false
            for (let length = Math.min(tokens.length, longest); length >= 2; length--)
                for (let at = 0; at + length <= tokens.length; at++) {
                    const run = tokens.slice(at, at + length)
                    if (run.every(token => !token.kept) && runs.has(nameKey(run.map(token => token.word)))
                        && !run.every(token => filterWord(token.word))) {
                        run.forEach(token => token.kept = true)
                        named = true
                    }
                }

            const phrases = readTokens(tokens, vocabulary, asText)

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

            const left = tokens.filter(token => !token.taken)
            const rest = left
                .filter(token => token.kept || (!STOP.has(token.word) && token.word.length > 1))
                .map(token => ({ word: token.word, kept: !!token.kept }))
            const dropped = left
                .filter(token => !token.kept && !STOP.has(token.word) && token.word.length === 1)
                .map(token => token.word)

            return { phrases, rest, named, refused: refused.length > 1 ? refused : [], dropped }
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

/** Whether a phrase of the sentence sets a beak direction (`facing left`): the list then draws its cards' beak marks. */
export const setsBeak = (phrases: Phrase[]): boolean => phrases.some(({ filter }) => !!filter.beak)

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

    // What else the form says of a range (the numbers of a set of steps, the flightless birds) stays as it is.
    const range = <T extends { min: number, max: number }>(formState: T, kind: RangeKind): T =>
        filters.filter(filter => filter.range === kind).reduce((acc, filter) => ({
            ...acc, min: Math.max(acc.min, filter.min), max: Math.min(acc.max, filter.max),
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
