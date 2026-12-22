import { createReducer, on } from '@ngrx/store'
import * as appActions from './app.actions'
import {
    AppState,
    isBirdCard,
    isHummingbirdCard,
    isBirdOrHummingbirdCard,
    BirdCard,
    BonusCard,
    DisplayedStats,
    isBonusCard,
    isRulingCard,
    BeakDirection,
    LeftBeakDirections,
    RightBeakDirections,
    SearchQuery,
    Steps,
    RulingCard,
    Understood
} from './app.interfaces'
import { birdCards as BirdCards } from './card-data'
import BonusCards from '../../assets/data/bonus.json'
import HummingbirdCards from '../../assets/data/hummingbirds.json'
import Parameters from '../../assets/data/parameters.json'
import { birdCardsSearch, bonusCardsSearch } from './cards-search'
import { nameSuggester, Suggestion } from './name-suggest'
import { narrowQuery, sentenceReader, setsBeak, stem, SYNONYMS, tokenize } from './sentence-search'
import { restrictRuling, rulingCorpus } from './rulings'
import { bonusSearchMap, dynamicPercentage } from './bonus-search-map'
import { hasFanArtCard } from './fan-art'
import { Beyond, leavesForABird } from './bird-filter'
import { fanArtFilter } from './fan-art-filter'
import { displayFor } from './asset-packs'
import { CookiesService } from '../cookies.service'

const SLICE_WINDOW = 18

// One row of the widest grid. On the typo set the intended card is first 78% of the time and in the
// first six 91% (typo-search.spec.ts), and on average fewer than two names come close enough to show.
const SUGGESTION_LIMIT = 6
const SUGGESTION_POOL = 60

const BirdCardsWithHummingbirds = [...BirdCards, ...HummingbirdCards]

// @ts-ignore
const englishBirdCardsMap: BirdCard[] = BirdCardsWithHummingbirds.reduce((acc, card) => ({ ...acc, [card.id]: card }), {})
// @ts-ignore
const englishBonusCardsMap: BonusCard[] = BonusCards.reduce((acc, card) => ({ ...acc, [card.id]: card }), {})

/**
 * The names a misspelled query is compared with: each card's name in the language in use and its English
 * name. English as well because the site's own default is English and a player reading translated cards
 * may still know the bird by its English name -- on the typo set's translated cards, typing the English
 * name finds the card 158 times in 160 with it and 5 without. Scientific names were measured too and left
 * out: no gain on the typo set, one more false suggestion (`migrate`), and twice the time per query.
 */
const nameSearch = (cards: BirdCard[]) => nameSuggester(cards.map(card => ({
    id: card.id,
    names: [card['Common name'], englishBirdCardsMap[card.id]['Common name']],
})))

/**
 * The sentence reader for one language's cards (see sentence-search.ts). The names are what keeps a run
 * of words that belongs to a card -- `Forest Owlet`, `Fishery Manager` -- out of the vocabulary's reach:
 * the names in the language in use and the English ones, as for `nameSearch`. A bird is known by any run
 * of its name's words, a bonus card only by its whole name.
 */
const sentenceSearch = (birdCards: BirdCard[], bonusCards: BonusCard[], translated: AppState['translatedContent'] = {}) =>
    sentenceReader(
        () => birdCards.flatMap(card => [card['Common name'], englishBirdCardsMap[card.id]['Common name']]),
        Object.entries(translated || {}).reduce((acc, [key, value]) => ({ ...acc, [key]: value?.Translated }), {}),
        () => bonusCards.flatMap(card => [card['Bonus card'], englishBonusCardsMap[card.id]['Bonus card']])
    )

const calculateDisplayedStats = (cards: (BirdCard | BonusCard | RulingCard)[]): DisplayedStats => {

    const birdCards = cards.filter(isBirdCard).length
    const bonusCards = cards.filter(isBonusCard).length
    const hummingbirdCards = cards.filter(isHummingbirdCard).length
    const rulingCards = cards.filter(isRulingCard).length
    const fanArtCards = cards.filter(isBirdCard).filter(hasFanArtCard).length

    // A habitat's tile counts bird cards alone, so that its number is the number of cards a press on it
    // lists. A hummingbird card's data fills in all three habitats and its card shows none, so a habitat
    // that is asked for lists no hummingbird card (bird-filter.ts), and none is counted here.
    const habitat = cards.filter(isBirdCard).reduce((acc, val: BirdCard) => {
        acc.forest += val.Forest ? 1 : 0
        acc.grassland += val.Grassland ? 1 : 0
        acc.wetland += val.Wetland ? 1 : 0
        return acc
    }, { forest: 0, grassland: 0, wetland: 0 })

    return { birdCards, hummingbirdCards, bonusCards, rulingCards, fanArtCards, habitat }
}

const eatsMustFood = (card: BirdCard, mustFood: string[]): boolean => {
    const foodKeys = ['Invertebrate', 'Seed', 'Fruit', 'Fish', 'Rodent', 'Nectar', 'Wild (food)']
    const birdFood = foodKeys.filter(key => card[key]).map(key => key.toLowerCase())
    return !!
        mustFood.every(food => birdFood.includes(food)) ||
        (!birdFood.length && mustFood.length === 1 && mustFood[0] === 'no-food')
}

const eatsMustNotFood = (card: BirdCard, mustNotFood: string[]): boolean => {
    const foodKeys = ['Invertebrate', 'Seed', 'Fruit', 'Fish', 'Rodent', 'Nectar', 'Wild (food)']
    const birdFood = foodKeys.filter(key => card[key]).map(key => key.toLowerCase())
    return !!
        mustNotFood.every(food => food === 'no-food' || !birdFood.includes(food)) &&
        (!mustNotFood.includes('no-food') || birdFood.length > 0)
}

const cookies: CookiesService = new CookiesService()

/**
 * What `AppState.query` holds until `SearchComponent`'s constructor dispatches the real form state,
 * which happens synchronously during bootstrap -- so this is a starting value, never a query whose
 * results a user sees. Deliberately more permissive than the form's own defaults (open ranges rather
 * than 0-6 eggs, 0-9 points, 0-500 wingspan, 0-3 food) so that it cannot drift out of step with the
 * form and start excluding cards: whatever reads it before the first search gets everything.
 */
const UNFILTERED_QUERY: SearchQuery = {
    main: '',
    bonus: [],
    stats: {
        habitat: { forest: 0, grassland: 0, wetland: 0 },
        birds: true,
        bonuses: true,
        hummingbirds: true,
        rulings: false,
    },
    expansion: {
        core: cookies.getCookie('expansion.core') !== '0',
        european: cookies.getCookie('expansion.european') !== '0',
        oceania: cookies.getCookie('expansion.oceania') !== '0',
        asia: cookies.getCookie('expansion.asia') !== '0',
        americas: cookies.getCookie('expansion.americas') !== '0',
    },
    promoPack: {
        promoAsia: cookies.getCookie('expansion.promoAsia') !== '0',
        promoCA: cookies.getCookie('expansion.promoCA') !== '0',
        promoEurope: cookies.getCookie('expansion.promoEurope') !== '0',
        promoNZ: cookies.getCookie('expansion.promoNZ') !== '0',
        promoUK: cookies.getCookie('expansion.promoUK') !== '0',
        promoUS: cookies.getCookie('expansion.promoUS') !== '0',
    },
    eggs: { min: 0, max: Infinity },
    points: { min: 0, max: Infinity },
    wingspan: { min: 0, max: Infinity },
    foodCost: { min: 0, max: Infinity },
    colors: { brown: true, pink: true, white: true, teal: true, yellow: true },
    food: {
        invertebrate: 0, seed: 0, fruit: 0, fish: 0,
        rodent: 0, nectar: 0, 'wild (food)': 0, 'no-food': 0,
    },
    nest: { bowl: true, cavity: true, ground: true, none: true, platform: true, wild: true },
    beak: { left: true, right: true },
    fanArt: false,
}

export const initialState: AppState = {
    // @ts-ignore
    birdCards: BirdCardsWithHummingbirds,
    // @ts-ignore
    bonusCards: BonusCards,
    search: {
        // @ts-ignore
        birdCards: birdCardsSearch(BirdCardsWithHummingbirds),
        // @ts-ignore
        bonusCards: bonusCardsSearch(BonusCards),
        // @ts-ignore
        names: nameSearch(BirdCardsWithHummingbirds),
        // @ts-ignore
        sentences: sentenceSearch(BirdCardsWithHummingbirds, BonusCards),
    },
    suggestionsFor: null,
    understood: null,
    // @ts-ignore
    displayedCards: BirdCardsWithHummingbirds.concat(BonusCards).slice(0, SLICE_WINDOW),
    // @ts-ignore
    displayedCardsHidden: BirdCardsWithHummingbirds.concat(BonusCards).slice(SLICE_WINDOW),
    // @ts-ignore
    activeBonusCards: BonusCards,
    // @ts-ignore
    displayedStats: calculateDisplayedStats(BirdCardsWithHummingbirds.concat(BonusCards)),
    scrollDisabled: false,
    translatedContent: {},
    parameters: Parameters,
    query: UNFILTERED_QUERY,
    expansion: UNFILTERED_QUERY.expansion,
    promoPack: UNFILTERED_QUERY.promoPack,
    assetPack: displayFor(cookies.getCookie('assetPack')),
    // English until the effect's `setLanguage` arrives, which is also what the translated card text does.
    language: 'en',
}

/**
 * The rulings the current query should show (issue #46), which is a union rather than a filter: a ruling
 * is here if its own text matches the query, *or* if it is attached to a card the query and the filters
 * left standing. Both readings of "search the rulings" therefore work -- type a bird's name and get what
 * has been ruled about that bird, type `brood parasite` and get the rulings that say it -- and neither
 * needs the player to know which of the two they are doing.
 *
 * `matchedCards` is the result set before the card-type toggles, so switching birds, hummingbirds and
 * bonus cards off to read nothing but rulings still draws on every card the filters left standing (under
 * a filter for a bird those are birds, and for a beak hummingbirds: bird-filter.ts). `allowedSets` narrows each
 * ruling's own card list, and only by expansion: a ruling that reaches 63 birds should say so rather than
 * listing the one bird whose name was typed, but an Americas ruling is not one this player can apply if
 * they do not have Americas.
 *
 * Rulings come before the cards in the result, not after. With no query there are 800-odd cards, and
 * appending would bury the rulings 45 scroll pages down -- unreachable, for a view the player switched on
 * deliberately.
 */
const matchingRulings = (
    state: AppState, query: SearchQuery, matchedCards: (BirdCard | BonusCard)[], allowedSets: string[]
): RulingCard[] => {
    const corpus = rulingCorpus(state.birdCards, state.bonusCards)

    // Run for the empty query too, where FlexSearch answers [] on every field: that call is also what
    // schedules the index build for the keystroke that follows it (see cards-search.ts).
    const byText = new Set<number>(['name', 'text'].reduce((acc, field) => [
        ...acc,
        ...corpus.search.search({ query: query.main, field }).map((ruling: RulingCard) => ruling.key)
    ], []))

    const matchedIds = new Set(matchedCards.map(card => card.id))
    const inPlay = new Set(state.birdCards.concat(
        // @ts-ignore
        state.bonusCards).filter(card => allowedSets.includes(card.Set)).map(card => card.id))

    return corpus.rulingCards
        .filter(ruling => byText.has(ruling.key)
            || ruling.cards.some(card => matchedIds.has(card.id))
            // The six rulings that reach no card are rules of the game -- goal tile scoring, the order of
            // the end of a round -- so nothing but a text query narrows them away.
            || (!ruling.cards.length && !query.main))
        .map(ruling => restrictRuling(ruling, inPlay))
        .filter(ruling => ruling)
}

/**
 * The search pipeline: text query, bonus card predicates, attribute filters, stats, pagination.
 *
 * Pulled out of the `search` handler so the two language handlers can re-run it, which they have to.
 * Four bonus cards -- Anatomist, Cartographer, Historian, Photographer -- match on the bird's *name*,
 * so every i18n file carries its own per-bird flag for them and `translateBirds` overwrites the
 * English one. Translating the previous result set in place therefore left an active bonus-card
 * filter listing whichever birds qualified in the language you came *from* (issue #38).
 */
const applySearch = (state: AppState, query: SearchQuery): AppState => {
    const narrowed = narrowResults(state, query, birdTextMatches(state, query.main), false)
    let displayedCards = narrowed.cards

    // A query that matched no card text at all is most often a misspelled name (`ospray`), so offer the
    // cards whose names are closest -- through the same filters, so a guess is never a card the player
    // has filtered out. Only here, when the result would otherwise be empty: a query that finds anything
    // shows exactly what it always did. See name-suggest.ts.
    //
    // One case is not a guess: the query is exactly a name the search does not index, which is what an
    // English name typed into a translated site is (`osprey` in German). Then only those cards are shown,
    // and without the note, because the card does match what was typed.
    let suggestionsFor: string = null
    let understood: Understood = null
    if (!displayedCards.length && !narrowed.textHits && query.main) {
        ({ cards: displayedCards, suggestionsFor } = closestNames(state, query, query.main))

        // Still nothing: no card text matches and no name is close. Only now is the query read as a
        // sentence, so that reading one can never change what a search already shows. See
        // sentence-search.ts.
        if (!displayedCards.length) {
            const sentence = searchSentence(state, query)
            if (sentence)
                ({ cards: displayedCards, suggestionsFor, understood } = sentence)
        }
    }

    const displayedStats = calculateDisplayedStats(displayedCards)

    const displayedCardsHidden = displayedCards.slice(SLICE_WINDOW)
    displayedCards = displayedCards.slice(0, SLICE_WINDOW)

    // The list takes its next cards on a scroll only while it has cards it does not show: a result
    // that fits the first page, an empty one included, has nothing to take, and a scroll over it is
    // none the list hears.
    return {
        ...state, query, displayedCards, displayedCardsHidden, displayedStats, scrollDisabled: !displayedCardsHidden.length,
        expansion: query.expansion, suggestionsFor, understood,
    }
}

/** What the text search finds for `text` among the birds: name, scientific name and power text, in that order. */
const birdTextMatches = (state: AppState, text: string): BirdCard[] => Array.from(new Set([
    'Common name',
    'Scientific name',
    'Power text',
].reduce((acc, val) => {
    return [
        ...acc,
        ...state.search.birdCards.search({
            query: text, field: val
        })
    ]
}, [])))

/**
 * The cards whose names are closest to `text`, through the filters of `query`, and the text to say they
 * were guessed for -- null when the name is exact, or when there is nothing to show. `keep` is passed on
 * to `narrowResults`. `wholeWords` leaves out the names `text` is only the start of, which is right for
 * a word out of a sentence: nobody is half way through typing it, and `hunt` is not the start of Bunting.
 */
const closestNames = (
    state: AppState, query: SearchQuery, text: string, keep?: Keep, wholeWords = false
): { cards: (BirdCard | BonusCard | RulingCard)[], suggestionsFor: string } => {
    const byId = new Map<number, BirdCard>(state.birdCards.map(card => [card.id, card]))
    // A wider pool than is shown, filtered first and cut to the limit after, so that the closest
    // names being filtered out does not hide the next ones that would pass.
    const suggestions: Suggestion[] = state.search.names.suggest(text, SUGGESTION_POOL)
        .filter((suggestion: Suggestion) => !wholeWords || Number.isInteger(suggestion.score))
    const exact = suggestions.filter(suggestion => suggestion.score === 0)
    const candidates = (exact.length ? exact : suggestions).map(suggestion => byId.get(suggestion.id))
    // With rulings off this pass returns cards only.
    const allowed = narrowResults(state, { ...query, stats: { ...query.stats, rulings: false } }, candidates, true, keep).cards
        .slice(0, SUGGESTION_LIMIT) as (BirdCard | BonusCard)[]
    const cards = narrowResults(state, query, allowed, true, keep).cards
    return { cards, suggestionsFor: cards.length && !exact.length ? text : null }
}

/**
 * Reads a query that found nothing as a sentence: the phrases it knows narrow the search the way the
 * filter panel would, on top of the panel's own state, and the words left over go to the text search.
 * Returns null when there is nothing to read it as, which leaves the empty result as it was.
 *
 * The leftover words are tried without their endings (`owls` -> `owl`, `tucks` -> `tuck`: the search
 * matches the start of a word, so the stem finds what the word finds and its other forms too), then as
 * typed, then with the cards' own word for a player's (`store` -> `cache`), and the first that finds a
 * card wins -- so a rewrite is never used where the plain words already work. If none does, they may
 * be a misspelled name (`wetland ospray`), or several kinds of bird (`herons egrets`). Beyond that only
 * a sentence with a filter or a card's name in it is given any slack: words that no card has are set
 * aside and named as unused, rather than emptying a page the rest could fill.
 */
const searchSentence = (
    state: AppState, query: SearchQuery
): { cards: (BirdCard | BonusCard | RulingCard)[], suggestionsFor: string, understood: Understood } => {
    const { phrases, rest, named, refused, dropped } = state.search.sentences.read(query.main, query.asText)
    if (!phrases.length && !rest.length)
        return null

    const { query: narrowed, withoutBonus, power, impossible } = narrowQuery(query, phrases, '')
    const keep: Keep = withoutBonus.length || power !== null
        ? Object.assign(
            (card: BirdCard) => !withoutBonus.some(id => bonusSearchMap[id].callbackfn(card)) && (power === null || !!card.Color === power),
            { power: power !== null })
        : undefined
    const chips = phrases.map(({ words, label }) => ({ words, label }))
    // Words under a negation the search cannot honour are named with the unused ones, negation and all,
    // and so is a lone character that was neither searched nor understood.
    const found = (
        cards: (BirdCard | BonusCard | RulingCard)[], text: string, unused: string[], suggestionsFor: string = null, either = false
    ) => ({
        cards, suggestionsFor,
        understood: { chips, text, either, unused: [...unused, ...refused, ...dropped].join(' '), beak: setsBeak(phrases) },
    })
    const search = (text: string) =>
        narrowResults(state, { ...narrowed, main: text }, text ? birdTextMatches(state, text) : [], false, keep).cards

    if (impossible)
        return found([], '', [])
    if (!rest.length)
        return found(search(''), '', [])

    // A word with a rewrite of its own skips the stem: `stored` is the cards' `cache`, and its stem `stor`
    // would find the storks.
    const forms = rest.map(({ word, kept }) => {
        const stemmed = stem(word) || word
        return kept ? [word] : SYNONYMS[word] ? [word, SYNONYMS[word]] : [stemmed, word, SYNONYMS[stemmed] || stemmed]
    })
    const tried = new Set<string>()
    for (const form of [0, 1, 2]) {
        const text = forms.map(of => of[Math.min(form, of.length - 1)]).join(' ')
        if (tried.has(text)) continue
        tried.add(text)
        const cards = search(text)
        if (cards.length)
            return found(cards, text, [])
    }

    const typed = rest.map(({ word }) => word)
    const names = closestNames(state, { ...narrowed, main: typed.join(' ') }, typed.join(' '), keep, true)
    if (names.cards.length)
        return found(names.cards, '', [], names.suggestionsFor)

    // Several kinds of bird at once (`herons egrets`): no card has both words, but each is a word of
    // some bird's name, so show the birds of each kind. Not for words kept as typed: those are a name
    // already, or a chip the player turned back into text.
    const kinds = forms.map(of => of.slice(0, 2).find(form => state.search.sentences.isNameWord(form)))
    if (kinds.length > 1 && kinds.every(Boolean) && !rest.some(({ kept }) => kept)) {
        const ofKind = (card: BirdCard | BonusCard) => tokenize(card['Common name']).some(word => kinds.some(kind => word.startsWith(kind)))
        const matches = Array.from(new Set(kinds.flatMap(kind => birdTextMatches(state, kind)))).filter(ofKind)
        const cards = narrowResults(state, { ...narrowed, main: kinds.join(' ') }, matches, true, keep).cards
        if (cards.length)
            return found(cards, kinds.join(' '), [], null, true)
    }
    if (!phrases.length && !named)
        return null

    // The form of each word that some card has; a word with none is not one the cards can be asked for.
    const usable = forms.map(of => of.find(form => birdTextMatches(state, form).length))
    const unused = typed.filter((_word, index) => !usable[index])
    const text = usable.filter(Boolean).join(' ')
    const cards = unused.length ? search(text) : []
    if (named && !cards.length) {
        // A card's name among words that card does not have (`white stork eggs`): show the card.
        const name = rest.filter(({ kept }) => kept).map(({ word }) => word).join(' ')
        const card = search(name)
        if (card.length)
            return found(card, name, rest.filter(({ kept }) => !kept).map(({ word }) => word))
    }
    return cards.length || phrases.length ? found(cards, text, unused) : null
}

/**
 * What a sentence asks of a bird beyond the form's controls: the test a bird has to pass, and with it
 * whether a power is asked for, or none, which a hummingbird's card does not show (bird-filter.ts).
 */
type Keep = ((card: BirdCard) => boolean) & Beyond

/**
 * Everything `applySearch` does after the bird text search: the bonus card branch, the attribute filters
 * and the rulings, in that order. `textHits` counts what the text query matched before any filter, which
 * is how a query that found nothing is told apart from one whose matches were all filtered away.
 * `guessing` is set when `textMatches` are name suggestions rather than search hits, and only skips the
 * bonus card text search, which has already found nothing for this query.
 */
const narrowResults = (
    state: AppState, query: SearchQuery, textMatches: (BirdCard | BonusCard)[], guessing: boolean,
    keep?: Keep
): { cards: (BirdCard | BonusCard | RulingCard)[], textHits: number } => {
    // `any`, as it was when this was the body of applySearch: the filters below read fields that only
    // some of the card types have.
    let displayedCards: any[] = textMatches
    let textHits = textMatches.length

    if (!displayedCards.length && !query.main) {
        // @ts-ignore
        displayedCards = state.birdCards.concat(state.bonusCards.map(dynamicPercentage(state.birdCards, query.expansion)))
    }

    if (query.bonus.length) {
        const bonusCards = state.bonusCards.filter(card => query.bonus.includes(card.id))

        displayedCards = displayedCards.filter(isBirdOrHummingbirdCard)
            .filter(card => bonusCards.reduce((acc, val) => acc && bonusSearchMap[val.id].callbackfn(card), true)
        )
    } else if (!guessing) {
        const bonusCards = Array.from(new Set([
            'Bonus card',
            'Condition',
            'VP',
        ].reduce((acc, val) => {
            return [
                ...acc,
                ...state.search.bonusCards.search({
                    query: query.main, field: val
                })
            ]
        }, [])))

        textHits += bonusCards.length
        displayedCards = displayedCards.concat(bonusCards.map(dynamicPercentage(state.birdCards, query.expansion)))
    }

    // What a sentence asks for and the search form has no control for: see `searchSentence`.
    if (keep)
        displayedCards = displayedCards.filter(card => isBonusCard(card) || keep(card))

    const allowedExpansions = Object.entries(query.expansion).reduce(
        (acc, val) => val[1] ? [...acc, val[0]] : acc, []
    )

    const allowedPromoPacks = Object.entries(query.promoPack).reduce(
        (acc, val) => val[1] ? [...acc, val[0]] : acc, []
    )

    const allowedColors = Object.entries(query.colors).reduce(
        (acc, val) => val[1] ? [...acc, val[0]] : acc, []
    )

    const mustFood = Object.entries(query.food).reduce(
        (acc, val) => val[1] === 1 ? [...acc, val[0]] : acc, []
    )

    const mustNotFood = Object.entries(query.food).reduce(
        (acc, val) => val[1] === 2 ? [...acc, val[0]] : acc, []
    )

    const allowedNests = Object.entries(query.nest).reduce(
        (acc, val) => val[1] ? [...acc, val[0]] : acc, []
    )

    displayedCards = displayedCards.filter(card =>
        (allowedExpansions.includes(card.Set)
            || allowedPromoPacks.includes(card.Set))
        && (isBonusCard(card) || (
            allowedColors.includes(card.Color ? card.Color.toLowerCase() : 'white')) &&
            eatsMustFood(card, mustFood) &&
            eatsMustNotFood(card, mustNotFood) &&
            allowedNests.includes(card['Nest type'])
        )
    )

    // A filter of steps holds a set of numbers: all from its lowest to its highest, or the ones it lists.
    const among = (steps: Steps, value: number) =>
        steps.min <= value && steps.max >= value && (!steps.only || steps.only.includes(value))

    displayedCards = displayedCards.filter(card =>
        isBonusCard(card) || among(query.eggs, card['Egg limit'])
    )

    displayedCards = displayedCards.filter(card =>
        isBonusCard(card) || (query.points.min <= card['Victory points'] && query.points.max >= card['Victory points'])
    )

    // A flightless bird's wingspan is printed as `*`. Such a bird passes every range, unless the
    // query says the flightless birds the other way: taken out, or shown alone.
    displayedCards = displayedCards.filter(card =>
        isBonusCard(card) || (card.Wingspan === '*'
            ? query.wingspan.flightless !== 'out'
            : query.wingspan.flightless !== 'only' && query.wingspan.min <= card.Wingspan && query.wingspan.max >= card.Wingspan)
    )

    displayedCards = displayedCards.filter(card =>
        isBonusCard(card) || among(query.foodCost, card['Total food cost'])
    )

    displayedCards = displayedCards.filter(card =>
        isBonusCard(card)
        || (query.beak?.left && query.beak?.right)
        || (query.beak?.left && LeftBeakDirections.includes(card['Beak direction']))
        || (query.beak?.right && RightBeakDirections.includes(card['Beak direction']))
        || (!query.beak?.left && !query.beak?.right && card['Beak direction'] === BeakDirection.Neither)
    )

    // A bird card property like the nest or the beak, so bonus cards pass and hummingbirds, which the
    // Fan Art Pack has none of, do not. The beak filter above deliberately keeps reading the regular
    // card's direction whether this is on or not: a player can own a Fan Art card and still be holding
    // the regular one, and the detail dialog names the 39 birds where the two face different ways.
    // While the filter is hidden (fan-art-filter.ts) a query that asks for it is not narrowed: the form
    // and the address cannot ask, and this is for whatever way in nobody thought of.
    const fanArtOnly = fanArtFilter() && !!query.fanArt
    displayedCards = displayedCards.filter(card =>
        isBonusCard(card) || !fanArtOnly || hasFanArtCard(card)
    )

    // The habitat toggles and the card-type toggles used to be one expression. They are the same filter
    // split in two -- every card is a bird, a hummingbird or a bonus card, so `habitat && type` selects
    // exactly what `(bonus && bonuses) || (birdOfAKindWanted && habitat)` did -- because the rulings
    // below are drawn from what is standing *between* them. See `matchingRulings`.
    displayedCards = displayedCards.filter(card =>
        isBonusCard(card)
        || (
            (
                query.stats.habitat.forest === 0
                || (query.stats.habitat.forest === 1 && card.Forest)
                || (query.stats.habitat.forest === 2 && !card.Forest)
            )
            && (
                query.stats.habitat.grassland === 0
                || (query.stats.habitat.grassland === 1 && card.Grassland)
                || (query.stats.habitat.grassland === 2 && !card.Grassland)
            )
            && (
                query.stats.habitat.wetland === 0
                || (query.stats.habitat.wetland === 1 && card.Wetland)
                || (query.stats.habitat.wetland === 2 && !card.Wetland)
            )
        )
    )

    // A filter for a bird (bird-filter.ts): each filter above lets a bonus card through, which prints
    // nothing of what such a filter reads, and reads a hummingbird by what the data fills in, most of
    // which its card does not show. So while such a filter is set they leave the list here: before the
    // rulings are drawn from the cards that stand, and with the switches below left as they are, so
    // that the cards are there again as soon as the filter is taken back.
    const leaves = leavesForABird(query, keep)
    displayedCards = displayedCards.filter(card =>
        !(leaves.bonusCards && isBonusCard(card)) && !(leaves.hummingbirds && isHummingbirdCard(card))
    )

    const matchedCards = displayedCards

    displayedCards = displayedCards.filter(card =>
        (isBonusCard(card) && query.stats.bonuses)
        || (isBirdCard(card) && query.stats.birds)
        || (isHummingbirdCard(card) && query.stats.hummingbirds)
    )

    if (query.stats.rulings) {
        const rulings = matchingRulings(state, query, matchedCards, [...allowedExpansions, ...allowedPromoPacks])
        // A ruling whose own text matches is a hit for the query like any card: nothing to guess at.
        if (!guessing)
            textHits += rulings.length
        displayedCards = rulings.concat(displayedCards)
    }

    return { cards: displayedCards, textHits }
}

const reducer = createReducer(
    initialState,
    on(appActions.search, (state, action) => applySearch(state, action)),

    on(appActions.bonusCardSearch, (state, action) => {
        let activeBonusCards = Array.from(new Set([
            'Bonus card',
            'Condition',
            'VP',
        ].reduce((acc, val) => {
            return [
                ...acc,
                ...state.search.bonusCards.search({
                    query: action.bonusfield, field: val
                })
            ]
        }, [])))

        if (!activeBonusCards.length && !action.bonusfield) {
            // @ts-ignore
            activeBonusCards = state.bonusCards
        }

        activeBonusCards = activeBonusCards
            .filter(card => !action.bonus.includes(card.id))
            .filter(card => action.expansion[card.Set])

        return { ...state, activeBonusCards }
    }),

    on(appActions.scroll, (state, { across = 1, rowOnly = false }) => {
        // A page of cards, made up to a whole row where the list says how many cards stand in a row
        // of it: its last row is whole while cards are still to come. A ruling is no card of a row,
        // it spans the list, and the rulings come before the cards.
        const page = rowOnly ? 0 : SLICE_WINDOW
        const cards = state.displayedCards.concat(state.displayedCardsHidden.slice(0, page)).filter(card => !isRulingCard(card)).length
        const take = page + (across - cards % across) % across
        const displayedCards = state.displayedCards.concat(state.displayedCardsHidden.slice(0, take))
        const displayedCardsHidden = state.displayedCardsHidden.slice(take)

        return { ...state, displayedCards, displayedCardsHidden, scrollDisabled: !displayedCardsHidden.length }
    }),

    on(appActions.setLanguage, (state, action) => {
        // Who wrote the texts that are not a printed edition's: the marks the builder of the language
        // files writes on an entry (`m`: its fields a machine translated, `c`: the people who wrote a
        // field, `v`: the fields that are a visitor's own wording, each with the number of its issue),
        // for the texts the card takes from the entry and under the names the card has for them. A
        // visitor's wording is the visitor's whatever else is said of it, and a field that people
        // wrote is theirs before it is a machine's.
        const marksOf = (entry: object, texts: string[], renamed: { [field: string]: string } = {}) => {
            const { m: machine, c: people, v: visitors } = entry as { m?: unknown, c?: unknown, v?: unknown }
            const name = (field: string) => renamed[field] || field
            const v = Object.fromEntries(Object.entries(visitors && typeof visitors === 'object' ? visitors : {})
                .map(([field, issue]) => [name(field), Number(issue)] as [string, number])
                .filter(([text, issue]) => texts.includes(text) && Number.isInteger(issue)))
            const c = Object.fromEntries(Object.entries(people && typeof people === 'object' ? people : {})
                .map(([field, credit]) => [name(field), String(credit ?? '')])
                .filter(([text]) => texts.includes(text) && !(text in v)))
            const m = (Array.isArray(machine) ? machine : []).map(name).filter(text => texts.includes(text) && !(text in c) && !(text in v))
            return { ...(m.length ? { m } : {}), ...(Object.keys(c).length ? { c } : {}), ...(Object.keys(v).length ? { v } : {}) }
        }

        const translateBirds = (card: BirdCard) => {
            const translatedKeys = ['Common name', 'Power text', 'Flavor text', 'Note']
            const bonusKeys = ['Anatomist', 'Cartographer', 'Historian', 'Photographer']
            const translated = action.payload.birds[card.id]
            const englishBird = englishBirdCardsMap[card.id]

            if (!translated)
                return englishBird

            const mergeContent = translatedKeys.reduce((acc, key) =>
                (translated[key] && String(translated[key]).trim() ? { ...acc, [key]: String(translated[key]).trim() } : acc), {})

            const bonuses = bonusKeys.reduce((acc, key) => ({...acc, [key]: translated[key]}), {})
            // `translated` names the texts the language has: the others are shown in English, and say so.
            const texts = Object.keys(mergeContent)
            return { ...englishBird, ...mergeContent, ...bonuses, translated: texts, ...marksOf(translated, texts) }
        }

        const translateBonuses = (card: BonusCard) => {
            const renameKeys = {Name: 'Bonus card'}
            const translated = Object.keys(action.payload.bonuses[card.id] || {}).reduce((acc, key) =>
                ({...acc, [renameKeys[key] || key]: action.payload.bonuses[card.id][key]}), {})
            const translatedKeys = ['Bonus card', 'Condition', 'Explanatory text', 'VP', 'Note']
            const englishBonus = englishBonusCardsMap[card.id]

            if (!translated)
                return englishBonus

            const mergeContent = translatedKeys.reduce((acc, key) =>
                (translated[key] && String(translated[key]).trim() ? { ...acc, [key]: String(translated[key]).trim() } : acc), {})

            const texts = Object.keys(mergeContent)
            // The file's marks name the fields as the file has them (`Name`); the card has its own names.
            const marks = marksOf(action.payload.bonuses[card.id] || {}, texts, renameKeys)
            return { ...englishBonus, ...mergeContent, translated: texts, ...marks }
        }

        const sortCardsByKey = (key: string, automaLast = false) => {
            if (automaLast)
                return (a, b) => ((Number(!!a['Bonus card'].match(/\[automa\]/)) - Number(!!b['Bonus card'].match(/\[automa\]/))) ||
                    a[key].localeCompare(b[key], action.language))
            else
                return (a, b) => a[key].localeCompare(b[key], action.language)
        }

        // @ts-ignore
        const birdCards: BirdCard[] = BirdCardsWithHummingbirds.map(translateBirds).sort(sortCardsByKey('Common name'))

        // @ts-ignore
        const bonusCards: BonusCard[] = BonusCards.map(translateBonuses).sort(sortCardsByKey('Bonus card', true))

        // Re-run the search rather than translating the previous result set: the text query now means
        // something different against the translated index, and the name-derived bonus card flags have
        // changed outright. `action.expansion` wins over the stored query's copy so that the
        // ROOT_EFFECTS_INIT path, which reads the expansion straight from the cookies, still applies.
        return applySearch({
            ...state,
            birdCards,
            bonusCards,
            search: {
                birdCards: birdCardsSearch(birdCards),
                bonusCards: bonusCardsSearch(bonusCards),
                names: nameSearch(birdCards),
                sentences: sentenceSearch(birdCards, bonusCards, action.payload.other),
            },
            activeBonusCards: bonusCards.filter(b => state.activeBonusCards.find(ab => b.id === ab.id)),
            translatedContent: action.payload.other,
            parameters: action.payload.parameters,
            language: action.language,
        }, { ...state.query, expansion: action.expansion })
    }),

    // @ts-ignore
    on(appActions.resetLanguage, (state, action) => {
        // Same reasoning as setLanguage: the English flags are back, so the results have to be
        // recomputed rather than mapped back card by card. The card arrays go back to the module-level
        // English ones, already in English order, which is why the per-card English lookups and the
        // re-sort this handler used to do are gone -- the order now matches a fresh English load
        // exactly, hummingbirds after the birds rather than merged in among them.
        return applySearch({
            ...state,
            // @ts-ignore
            birdCards: BirdCardsWithHummingbirds,
            // @ts-ignore
            bonusCards: BonusCards,
            search: {
                // @ts-ignore
                birdCards: birdCardsSearch(BirdCardsWithHummingbirds),
                // @ts-ignore
                bonusCards: bonusCardsSearch(BonusCards),
                // @ts-ignore
                names: nameSearch(BirdCardsWithHummingbirds),
                // @ts-ignore
                sentences: sentenceSearch(BirdCardsWithHummingbirds, BonusCards),
            },
            // @ts-ignore
            activeBonusCards: BonusCards.filter(eb => state.activeBonusCards.find(b => b.id === eb.id)),
            translatedContent: {},
            parameters: Parameters,
            language: 'en',
        }, { ...state.query, expansion: action.expansion })
    }),

    on(appActions.changeAssetPack, (state, action) => {
        return {
            ...state,
            assetPack: action.assetPack
        }
    })
)

export function appReducer(state, action) {
    return reducer(state, action)
}
