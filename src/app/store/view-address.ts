import { Expansion, PromoPack, SearchQuery, Steps } from './app.interfaces'
import { fanArtFilter } from './fan-art-filter'
import { DEFAULT_LANGUAGE, languageCode } from './languages'
import { stillTyped } from './sentence-search'
import BonusCards from '../../assets/data/bonus.json'

/**
 * The view -- the search text and every filter of the panel -- written to the address bar's query
 * string and read back, so that a link shows the same list, a reload keeps it and Back undoes the last
 * change. Pure functions, no Angular: ViewAddressService does the browser's side.
 *
 *     ?find=heron&kind=bird&habitat=wetland,-forest&nest=platform&eggs=2-4&expansion=base,european
 *
 * Only what differs from the site's defaults is written, so the plain address stays plain. A list names
 * the values that are switched on (an empty value means none); in `habitat` and `food`, which have three
 * states, a name means "must have" and `-name` "must not have". Anything unknown or broken is ignored.
 *
 * Two things are a visitor's own and not part of every view: the sets they own (the expansions and promo
 * packs kept in cookies) and their language. `Home` holds them. The plain address means "my own sets, my
 * language", for each visitor; any other address says its sets itself (none named means all of them), so
 * it lists the same cards for whoever opens it.
 */

/** What the address describes: the search form's query and the language the site is shown in. */
export interface AddressView {
    query: SearchQuery
    language: string
}

/** A visitor's own choices: what the plain address shows them. */
export interface Home {
    expansion: Expansion
    promoPack: PromoPack
    language: string
    /**
     * A language the address goes on saying although it is the visitor's own: one they picked, or one
     * the address named, while nothing can be kept for them because the cookie question has no answer
     * yet. The address is then the one place that holds it, so that a reload shows the same language.
     */
    carried?: string
}

/** The search form as a first visit shows it. */
export const defaultQuery = (): SearchQuery => ({
    main: '',
    bonus: [],
    stats: {
        habitat: {
            forest: 0,
            grassland: 0,
            wetland: 0
        },
        birds: true,
        hummingbirds: true,
        bonuses: true,
        // Off by default: the rulings view adds a second corpus to the results rather than filtering the
        // cards, so a player who has not asked for it sees exactly what they saw before (issue #46).
        rulings: false,
    },
    expansion: {
        core: true,
        european: true,
        oceania: true,
        asia: true,
        americas: true,
    },
    promoPack: {
        promoAsia: true,
        promoCA: true,
        promoEurope: true,
        promoNZ: true,
        promoUK: true,
        promoUS: true
    },
    eggs: {
        min: 0,
        max: 6
    },
    points: {
        min: 0,
        max: 9
    },
    wingspan: {
        min: 0,
        max: 500
    },
    foodCost: {
        min: 0,
        max: 3
    },
    colors: {
        brown: true,
        pink: true,
        white: true,
        teal: true,
        yellow: true
    },
    food: {
        invertebrate: 0,
        seed: 0,
        fruit: 0,
        fish: 0,
        rodent: 0,
        nectar: 0,
        'no-food': 0,
        'wild (food)': 0
    },
    nest: {
        bowl: true,
        cavity: true,
        ground: true,
        none: true,
        platform: true,
        wild: true
    },
    beak: {
        left: true,
        right: true
    },
    // Narrows rather than adds, and says nothing about which sets a player owns, so unlike the
    // expansions and promo packs it is not kept in a cookie and Reset clears it.
    fanArt: false,
    // Phrases of the search text that are plain text because their chip was removed (sentence-search.ts).
    asText: []
})

/**
 * The numbers the two filters of steps have a button for: the eggs a bird can hold and what a bird
 * costs. Each is pressed by itself, so the query holds a set of them: `min` and `max` are its lowest
 * and its highest number, and `only` lists the numbers where the set is not every number between the
 * two. A number an address names that has no button goes to the closest one.
 */
export const RANGE_STEPS = {
    eggs: [0, 1, 2, 3, 4, 5, 6],
    foodCost: [0, 1, 2, 3],
}

/**
 * The two filters of a lowest and a highest number, which a visitor types: the ends an empty field
 * leaves open. No bird has fewer than 0 points or more than 9, and none a wingspan under 0 cm or
 * over 500, so a range from one of these ends is open at that end. Any other number is taken as it
 * is, also one that no card holds.
 */
export const RANGE_ENDS = {
    points: { min: 0, max: 9 },
    wingspan: { min: 0, max: 500 },
}

/**
 * The word of the address for the birds whose wingspan is printed as `*`, the flightless ones. They
 * pass every range of wingspans, as they always did, so an address says them only where the view
 * says otherwise: `wingspan=flightless` shows them alone, and `-flightless` after a range, as a food
 * that must not be there is written, takes them out of it.
 */
const FLIGHTLESS = 'flightless'

type Names = { [key: string]: string }

// The Fan Art Pack filter. While the filter is hidden (fan-art-filter.ts) this is still one of the view's
// names, so that an address that has it is put right and not left saying something the list does not
// show: it is read like any other parameter and the filter is then left off, and it is never written.
const FAN_ART = 'fanart'

// Filters whose values are each on or off: `where` finds the object in the query that holds them, and
// `names` maps its keys to the words in the address. `on` is the default of every value in the group.
const SWITCHES: { param: string, on: boolean, where: (query: SearchQuery) => { [key: string]: any }, names: Names }[] = [
    { param: 'kind', on: true, where: query => query.stats, names: { birds: 'bird', hummingbirds: 'hummingbird', bonuses: 'bonus' } },
    { param: 'rulings', on: false, where: query => query.stats, names: { rulings: 'on' } },
    {
        param: 'power', on: true, where: query => query.colors,
        names: { brown: 'brown', pink: 'pink', white: 'white', teal: 'teal', yellow: 'yellow' },
    },
    {
        param: 'nest', on: true, where: query => query.nest,
        names: { bowl: 'bowl', cavity: 'cavity', ground: 'ground', platform: 'platform', wild: 'wild', none: 'none' },
    },
    { param: 'beak', on: true, where: query => query.beak, names: { left: 'left', right: 'right' } },
    { param: FAN_ART, on: false, where: query => query, names: { fanArt: 'on' } },
    {
        param: 'expansion', on: true, where: query => query.expansion,
        names: { core: 'base', european: 'european', oceania: 'oceania', asia: 'asia', americas: 'americas' },
    },
    {
        param: 'promo', on: true, where: query => query.promoPack,
        names: { promoAsia: 'asia', promoCA: 'ca', promoEurope: 'europe', promoNZ: 'nz', promoUK: 'uk', promoUS: 'us' },
    },
]

// Filters whose values have three states: 0 does not care, 1 must have, 2 must not have.
const TRISTATES: { param: string, where: (query: SearchQuery) => { [key: string]: number }, names: Names }[] = [
    { param: 'habitat', where: query => query.stats.habitat, names: { forest: 'forest', grassland: 'grassland', wetland: 'wetland' } },
    {
        param: 'food', where: query => query.food,
        names: {
            invertebrate: 'invertebrate', seed: 'seed', fruit: 'fruit', fish: 'fish', rodent: 'rodent', nectar: 'nectar',
            'wild (food)': 'wild', 'no-food': 'none',
        },
    },
]

// The four filters of numbers, in the order they are written: two of steps and two of typed ranges.
const RANGES: { param: string, field: 'eggs' | 'points' | 'wingspan' | 'foodCost' }[] = [
    { param: 'eggs', field: 'eggs' },
    { param: 'points', field: 'points' },
    { param: 'wingspan', field: 'wingspan' },
    { param: 'cost', field: 'foodCost' },
]

const isSteps = (field: string): field is keyof typeof RANGE_STEPS => Object.hasOwn(RANGE_STEPS, field)

// The search text. Not `q`: Google's tag, where the Analytics property has "Site search" switched on, looks
// in the address bar itself for `q`, `s`, `search`, `query` and `keyword` and sends what it finds there as
// the visitor's search term, whatever page address it was given. No parameter of the view may have one of
// those names (view-address.spec.ts holds the five), so that switching that setting on never sends a search.
const TEXT = 'find'
// The phrases of the search text whose chip was removed, so that they are searched as plain text and not
// read as filters: `find=cheap%20wetland%20birds&plain=cheap`. They are words of the search text, so this
// parameter is the visitor's search as much as `find` is, and is kept from Analytics the same way.
const PLAIN = 'plain'
const BONUS = 'bonus'
const LANGUAGE = 'lang'

/** The order of the parameters in the address. */
const ORDER = [
    TEXT, PLAIN, 'kind', 'rulings', 'habitat', 'food', 'power', 'nest', 'beak', 'eggs', 'points', 'wingspan', 'cost', BONUS, FAN_ART,
    'expansion', 'promo', LANGUAGE,
]

/**
 * The question on the rules question page: `/rulings?ask=Can+I+look+through+the+discard+pile`. It is not
 * part of the view, since no field of the search form holds it and it is written on that page only. But it
 * is a visitor's own words in the address, as the search text is, so ViewAddressService writes it as it
 * writes the view, and it is one of the names below: whatever keeps the view from another script on the
 * page keeps the question from it by the same code. Not `q`, for the reason the search text is not.
 */
export const QUESTION = 'ask'

/**
 * Every parameter name the site itself keeps in the address: the view's, and the rules question. Any other
 * parameter of an address is left exactly as it is.
 */
export const VIEW_PARAMS: readonly string[] = [...ORDER, QUESTION]

/** The language an address names, by its code or by a code the site once used for it; undefined when it names none. */
export const languageIn = (search: string): string | undefined => languageCode(new URLSearchParams(search).get(LANGUAGE))

/** The question an address asks on the rules question page; empty when it asks none. */
export const questionIn = (search: string): string => new URLSearchParams(search).get(QUESTION) ?? ''

const BONUS_IDS = new Set<number>(BonusCards.map(card => card.id))

// Equal whatever order the keys were written in: the form rebuilds its objects as it goes.
const canonical = (value: unknown) => JSON.stringify(value, (_key, part) =>
    part && typeof part === 'object' && !Array.isArray(part)
        ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => a < b ? -1 : 1))
        : part)

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b)

/** The view a visitor gets from the plain address: nothing filtered, their own sets, their language. */
export const homeView = (home: Home): AddressView => ({
    query: { ...defaultQuery(), expansion: { ...home.expansion }, promoPack: { ...home.promoPack } },
    language: home.language,
})

/**
 * The top-level fields of the query (and `language`) in which two views differ. `toParams` compares
 * with it, and it is how a run of changes to one control is told from a new step.
 */
export const changedFields = (a: AddressView, b: AddressView): string[] => {
    // A field a query does not have (the Fan Art filter, the removed chips) is that field's default.
    const defaults = defaultQuery()
    const fields = Object.keys(defaults).filter(field => !same(a.query[field] ?? defaults[field], b.query[field] ?? defaults[field]))
    return a.language === b.language ? fields : [...fields, 'language']
}

/** The language a reader takes an address to be in when it does not say: a search text is English. */
const assumedLanguage = (query: SearchQuery, home: Home) => query.main ? DEFAULT_LANGUAGE : home.language

const switchedOn = (names: Names, values: { [key: string]: any }) =>
    Object.keys(names).filter(key => values[key]).map(key => names[key]).join(',')

const range = ({ min, max }: { min: number, max: number }) => min === max ? `${min}` : `${min}-${max}`

/** A set of steps: a whole run as a range, as it always was, and any other set as its numbers. */
const steps = (set: Steps) => set.only ? set.only.join(',') : range(set)

/** A typed range, and after it what the view says of the flightless birds where it says anything. */
const typedRange = (field: keyof typeof RANGE_ENDS, value: { min: number, max: number, flightless?: 'only' | 'out' }) => {
    const whole = value.min === RANGE_ENDS[field].min && value.max === RANGE_ENDS[field].max
    // A range whose first number is the higher fits no bird, a flightless one neither: the word would say nothing.
    const said = value.flightless === 'only' ? FLIGHTLESS : value.flightless === 'out' && value.min <= value.max ? `-${FLIGHTLESS}` : ''
    return [...(whole && said ? [] : [range(value)]), ...(said ? [said] : [])].join(',')
}

/** The removed chips that still count: a phrase is plain text only while its words are in the search text. */
const removedChips = (query: SearchQuery, phrases: string[] = query.asText ?? []) =>
    query.main && phrases.length ? stillTyped(query.main, Array.from(new Set(phrases))) : []

/**
 * The parameters that say `view`, in the order they are written; none for the visitor's own home view.
 */
export const toParams = (asked: AddressView, home: Home): [string, string][] => {
    // While the Fan Art Pack filter is hidden (fan-art-filter.ts) no address says it. A view that asks
    // for it all the same is written as the view without it, so that the filter alone is the plain address.
    const view = fanArtFilter() || !asked.query.fanArt ? asked : { ...asked, query: { ...asked.query, fanArt: false } }
    // A language that only the address can hold is said, also where it is the visitor's own.
    const carried = home.carried !== undefined && view.language === home.carried
    if (!carried && !changedFields(view, homeView(home)).length)
        return []

    const { query } = view
    const defaults = defaultQuery()
    const params = new Map<string, string>()

    if (query.main)
        params.set(TEXT, query.main)
    const removed = removedChips(query)
    if (removed.length)
        params.set(PLAIN, removed.join(','))
    for (const { param, on, where, names } of SWITCHES) {
        if (Object.keys(names).some(key => !!where(query)[key] !== on))
            params.set(param, switchedOn(names, where(query)))
    }
    for (const { param, where, names } of TRISTATES) {
        const said = Object.keys(names).filter(key => where(query)[key] === 1 || where(query)[key] === 2)
            .map(key => (where(query)[key] === 2 ? '-' : '') + names[key])
        if (said.length)
            params.set(param, said.join(','))
    }
    for (const { param, field } of RANGES) {
        if (!same(query[field], defaults[field]))
            params.set(param, isSteps(field) ? steps(query[field]) : typedRange(field, query[field]))
    }
    if (query.bonus.length)
        params.set(BONUS, query.bonus.join(','))
    if (carried || view.language !== assumedLanguage(query, home))
        params.set(LANGUAGE, view.language)

    // Every set is on, nothing else is said, and still this is not the visitor's home: their own sets are
    // fewer. Left unsaid, the address would be the plain one and give those back, so here the sets are
    // spelled out in full.
    if (!params.size) {
        for (const { param, where, names } of SWITCHES.filter(group => group.param === 'expansion' || group.param === 'promo')) {
            if (!same(where(query), where(homeView(home).query)))
                params.set(param, switchedOn(names, where(query)))
        }
    }

    return ORDER.filter(param => params.has(param)).map(param => [param, params.get(param)])
}

/** The words of a list parameter: lower case, no spaces, nothing empty. */
const listed = (value: string) => value.split(',').map(word => word.trim().toLowerCase()).filter(word => word)

/** The step closest to `value`; half-way between two, the lower one for a minimum and the higher for a maximum. */
const closestStep = (value: number, steps: number[], preferHigher: boolean) =>
    steps.reduce((best, step) => {
        const closer = Math.abs(step - value) - Math.abs(best - value)
        return closer < 0 || (closer === 0 && preferHigher) ? step : best
    })

/**
 * `2-4`, or `3` for 3 to 3, of a filter of steps. A number that has no button goes to the closest one
 * that has, so a number past either end is held at that end; the two may come in either order.
 * Anything else is not a range.
 */
const parseRange = (value: string, steps: number[]): { min: number, max: number } | null => {
    const match = /^\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?)\s*)?$/.exec(value)
    if (!match)
        return null
    const numbers = [Number(match[1]), Number(match[2] ?? match[1])].sort((a, b) => a - b)
    return { min: closestStep(numbers[0], steps, false), max: closestStep(numbers[1], steps, true) }
}

/** The steps a set holds, lowest first: every number from `min` to `max`, or the ones `only` lists. */
export const stepsOf = (set: Steps, all: number[]): number[] =>
    all.filter(step => step >= set.min && step <= set.max && (!set.only || set.only.includes(step)))

/** The set that holds `numbers` of the steps `all`: as a range where it is a whole run, and with its numbers listed where not. */
export const stepsSet = (numbers: number[], all: number[]): Steps => {
    const held = all.filter(step => numbers.includes(step))
    if (!held.length)
        return { min: all[0], max: all[all.length - 1] }
    const [min, max] = [held[0], held[held.length - 1]]
    return held.length === all.filter(step => step >= min && step <= max).length ? { min, max } : { min, max, only: held }
}

/**
 * A set of steps as an address says it: one range, as an address always said it (`2-4`), or several
 * numbers and ranges between commas (`0,2,5`, `0-1,4`). A part that cannot be read is left out; with
 * no part that can be read the parameter says nothing.
 */
const parseSteps = (value: string, all: number[]): Steps | null => {
    const parts = value.split(',').map(part => parseRange(part, all)).filter(part => part)
    if (!parts.length)
        return null
    return stepsSet(all.filter(step => parts.some(part => step >= part.min && step <= part.max)), all)
}

// A number of a typed range is kept to three places after its point and to a hundred thousand either
// way, which is far past what any card holds: so every number is written as plain digits.
const NUMBER_LIMIT = 100000

/**
 * A typed range as an address says it: `3-5`, or `4` for 4 to 4, read as it is written. No number
 * goes to another, and the two keep their order: a range whose first number is the higher is the
 * range a visitor typed that way, which no bird fits. A number may be below 0 (`-3-9`). After the
 * range, or alone, the word for the flightless birds says them the other way round than a range
 * does by itself. Anything else is not a range.
 */
/** A typed number as the query keeps it. */
export const heldNumber = (value: number): number => Math.max(-NUMBER_LIMIT, Math.min(NUMBER_LIMIT, Math.round(value * 1000) / 1000))

const parseTyped = (value: string, field: keyof typeof RANGE_ENDS): { min: number, max: number, flightless?: 'only' | 'out' } | null => {
    const number = '(-?\\d+(?:\\.\\d+)?)'
    const words = listed(value)
    const ranges = words.map(word => new RegExp(`^${number}\\s*(?:-\\s*${number})?$`).exec(word)).filter(match => match)
    const flightless = field !== 'wingspan' ? undefined
        : words.includes(`-${FLIGHTLESS}`) ? 'out' : words.includes(FLIGHTLESS) ? 'only' : undefined
    if (!ranges.length && !flightless)
        return null
    const typed = ranges.length
        ? { min: heldNumber(Number(ranges[0][1])), max: heldNumber(Number(ranges[0][2] ?? ranges[0][1])) }
        : { ...RANGE_ENDS[field] }
    const whole = typed.min === RANGE_ENDS[field].min && typed.max === RANGE_ENDS[field].max
    // The flightless birds alone are a view of their own, without a range. Beside a range the word
    // says nothing: a range keeps those birds by itself. A range whose first number is the higher
    // fits no bird, so not a flightless one either.
    if (field !== 'wingspan')
        return typed
    if (flightless === 'out' || typed.min > typed.max)
        return { ...typed, flightless: 'out' }
    return flightless === 'only' && whole ? { ...typed, flightless: 'only' } : typed
}

/**
 * The view an address asks for. `params` is the address's query string (or its URLSearchParams).
 *
 * An address that says nothing about the view gives the visitor's home view. One that does is complete in
 * itself: whatever it leaves out is the site's default, all sets included. A parameter that cannot be
 * read is left out, exactly as if it were not there; of a parameter given twice, the first counts.
 */
export const fromParams = (params: string | URLSearchParams, home: Home): AddressView => {
    const given = typeof params === 'string' ? new URLSearchParams(params) : params
    const query = defaultQuery()
    let said = false

    if (given.get(TEXT)) {
        query.main = given.get(TEXT)
        said = true
    }
    // Read only beside the search text it is about: a phrase that is not in the text names no chip.
    if (given.has(PLAIN))
        query.asText = removedChips(query, listed(given.get(PLAIN)))
    for (const { param, where, names } of SWITCHES) {
        if (!given.has(param))
            continue
        const words = listed(given.get(param))
        const known = Object.keys(names).filter(key => words.includes(names[key]))
        // Words that name nothing we know (a typo, an old link) are not read as "none", which would
        // empty the list.
        if (words.length && !known.length)
            continue
        Object.keys(names).forEach(key => where(query)[key] = known.includes(key))
        said = true
    }
    for (const { param, where, names } of TRISTATES) {
        if (!given.has(param))
            continue
        for (const word of listed(given.get(param))) {
            const key = Object.keys(names).find(name => names[name] === word.replace(/^-/, ''))
            if (key && where(query)[key] === 0) {
                where(query)[key] = word.startsWith('-') ? 2 : 1
                said = true
            }
        }
    }
    for (const { param, field } of RANGES) {
        if (!given.has(param))
            continue
        const read = isSteps(field) ? parseSteps(given.get(param), RANGE_STEPS[field]) : parseTyped(given.get(param), field)
        if (read) {
            // @ts-ignore: each of the four takes the value its own reader gives.
            query[field] = read
            said = true
        }
    }
    if (given.has(BONUS)) {
        const ids = listed(given.get(BONUS)).filter(word => /^\d+$/.test(word)).map(Number).filter(id => BONUS_IDS.has(id))
        if (ids.length) {
            query.bonus = Array.from(new Set(ids))
            said = true
        }
    }

    // A link or a bookmark from when the site had the Fan Art Pack filter: the same view without the
    // filter. The parameter still counts as something the address says, so the rest is read as it
    // always was (the sets it does not name are all on), and what is written back leaves it out.
    if (!fanArtFilter())
        query.fanArt = false

    // By its code, or by a code the site once used for it: a link written when Danish was `dk` and
    // Japanese `jp` still opens in that language.
    const language = languageCode(given.get(LANGUAGE))
    if (!said && !language)
        return homeView(home)
    return { query, language: language ?? assumedLanguage(query, home) }
}

// Percent-encoded, except the characters that are safe in a query string and read better as themselves:
// the comma between the values of a list, and `@ : $ ;`. The Angular router spells a query string the
// same way (its `encodeUriQuery`), so the view's parameters and the router's own look alike.
const encode = (text: string) => encodeURIComponent(text)
    .replace(/%40/g, '@').replace(/%3A/gi, ':').replace(/%24/g, '$').replace(/%2C/gi, ',').replace(/%3B/gi, ';')

/** The parameters as a query string, without the question mark. */
export const serialize = (params: [string, string][]): string =>
    params.map(([name, value]) => `${encode(name)}=${encode(value)}`).join('&')

const decodeName = (pair: string) => {
    const name = pair.split('=')[0].replace(/\+/g, '%20')
    try {
        return decodeURIComponent(name)
    } catch {
        return name
    }
}

/** The pairs of a query string that are not the view's, as they are written. */
const otherPairs = (search: string) =>
    search.replace(/^\?/, '').split('&').filter(pair => pair && !VIEW_PARAMS.includes(decodeName(pair)))

/**
 * `search` (a `location.search`: empty, or starting with a question mark) without the view's parameters.
 * Every other parameter stays, character for character: a campaign tag on a link is not ours to touch.
 */
export const searchWithoutView = (search: string): string => {
    const others = otherPairs(search)
    return others.length ? `?${others.join('&')}` : ''
}

/** `search` saying `params` for the view, after whatever else it holds. */
export const searchWithView = (search: string, params: [string, string][]): string => {
    const pairs = [...otherPairs(search), ...(params.length ? [serialize(params)] : [])]
    return pairs.length ? `?${pairs.join('&')}` : ''
}
