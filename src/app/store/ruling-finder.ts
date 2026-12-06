import { BirdCard, BonusCard, Ruling, isBonusCard } from './app.interfaces'
import { birdCards as EnglishBirdCards } from './card-data'
import EnglishBonusCards from '../../assets/data/bonus.json'
import { buildRulingCards } from './rulings'

/**
 * A rules question typed in plain words, answered with the rulings the site already holds that come
 * closest to it. Nothing is generated: a hit is a ruling exactly as a card's dialog shows it, with
 * the cards it is filed under and its source.
 *
 * Every distinct ruling is one document: the 411 written about named cards (`card.rulings`, grouped
 * by id and text because one row can be filed under several cards) and the 57 general ones that
 * `buildRulingCards` already groups for the rulings view. That is 468 short texts, so the index is
 * built in the browser on first use (see `rulingFinder`) and nothing new is shipped for it.
 *
 * Ranking is Okapi BM25 (k1 1.2, b 0.75) over each ruling's words and the names of its cards, the
 * setting an offline measurement on the publisher's FAQ threads started from, plus one thing that
 * measurement did not have: a ruling on the page of a card the question names is moved up. On 154
 * forum questions whose answer became a ruling here, that put a ruling of the named card first for
 * 97% of the questions that name one (88% without) and the known ruling in the first three for 148
 * (144 without). Tried on the same questions and left out because nothing moved by more than two
 * questions: counting card names twice, a list of player synonyms (`worm`, `feeder`), folding
 * near-identical rulings into one, adding the cards' power text, and other values of k1 and b.
 */

export interface RulingEntry extends Ruling {
    /** Position in the corpus; the only unique handle, because an id can carry several texts. */
    key: number
    /** The heading of a general ruling; null for one written about named cards. */
    name: string | null
    /** The cards whose dialog shows this ruling. Empty for the six general rulings that reach none. */
    cards: (BirdCard | BonusCard)[]
    general: boolean
}

export interface RulingHit {
    entry: RulingEntry
    score: number
    /** The share of the question's words this ruling holds, 0 to 1, a rare word counting for more. */
    coverage: number
    /** The share of the ruling's own words the question holds, weighted the same way. */
    ruleCoverage: number
    /** Whether this ruling is close to the question, by the two shares above (see `isClose`). */
    close: boolean
}

/** The page of a card the question names, as far as rulings go. */
export interface RulingCardPage {
    card: BirdCard | BonusCard
    /** The rulings on that page, in the order the card's dialog shows them: its own, then the general ones. */
    rulings: RulingEntry[]
}

export interface RulingSearchResult {
    /**
     * True when the best hits are close to the question. False means nothing on the site is, and
     * `hits` are then only the nearest by wording, which the page says in so many words.
     */
    close: boolean
    hits: RulingHit[]
    /** The cards the question names, in the order it names them. */
    namedCards: (BirdCard | BonusCard)[]
    /**
     * The pages of the named cards that `hits` holds no ruling of, for the page to show under a line
     * of their own (see `search`). `rulings` is empty for a card whose page has none.
     */
    cardPages: RulingCardPage[]
}

const K1 = 1.2
const B = 0.75
// Added to the score of a ruling written about a card the question names, and of a general ruling
// on that card's page. In BM25 units: a rare word matched once is worth about 5.
export const NAMED_BOOST = 8
export const NAMED_GENERAL_BOOST = 4

// A ruling is close to a question when it holds most of the question's words, or the question holds
// most of the ruling's. The first is the short question ("Can the Bronzed Cowbird hold eggs?"), the
// second the long one that retells the whole situation. Both are shares of words, which is all a
// word search can know: a ruling can use every word of a question and still be about something else
// (the fixture's `limits`), so "close" is never "answers".
export const CLOSE_COVERAGE = 0.7
export const CLOSE_RULE_COVERAGE = 0.45
// Below this on both shares, a ruling is not even shown as one of the nearest by wording.
export const NEAREST_FLOOR = 0.2

export const CLOSE_LIMIT = 10
export const NEAREST_LIMIT = 3
// How many named cards get their page shown. A question names one or two; this is for the pasted list.
export const CARD_PAGE_LIMIT = 3

const STOPWORDS = new Set((
    'a an and are as at be been but by can could do does did for from had has have how i if in into is it '
    + 'its may me my no not of on or our so that the their then there these they this to was we were what '
    + 'when where which who will with would you your am also any just only than too very s t ll re ve d m'
).split(' '))

/** Lower-case, without diacritics, quotes and dashes unified. */
export const fold = (text: string): string => text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[\u2018\u2019]/g, '\'')
    .replace(/[\u2013\u2014]/g, '-')
    .toLowerCase()

/** A deliberately small stemmer: plural and -ing/-ed endings only. */
const stem = (token: string): string => {
    if (token.length > 4 && token.endsWith('ies')) return token.slice(0, -3) + 'y'
    if (token.length > 5 && token.endsWith('ing')) return token.slice(0, -3)
    if (token.length > 4 && token.endsWith('ed')) return token.slice(0, -2)
    if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1)
    return token
}

/**
 * The words a text is searched by: folded, stop words removed, lightly stemmed. Letters of any
 * script make a word, so that a card named in Ukrainian or Japanese is a word of the question too.
 */
export const tokens = (text: string): string[] =>
    (fold(text).match(/[\p{L}\p{N}]+/gu) || []).filter(token => !STOPWORDS.has(token)).map(stem)

// Ruling text is HTML with icon markers (`<strong applink="/card/53">Brown Pelican</strong>`, `[fish]`);
// the tags come out and the words they wrap stay, as in cards-search.ts.
const plain = (text: string): string => (text || '').replace(/<[^>]*>/g, ' ').replace(/[[\]]/g, ' ')

/** A card's name in the language in use, as the ruling's card links show it. */
export const cardName = (card: BirdCard | BonusCard): string => isBonusCard(card) ? card['Bonus card'] : card['Common name']

// The rulings are English in every language, so they are searched by the cards' English names too:
// a question that says "Common Raven" has to find the raven's rulings on the German site as well.
let englishNames: Map<number, string>
const englishName = (card: BirdCard | BonusCard): string => {
    if (!englishNames) englishNames = new Map<number, string>([
        ...EnglishBirdCards.map((bird): [number, string] => [bird.id, bird['Common name']]),
        ...EnglishBonusCards.map((bonus): [number, string] => [bonus.id, bonus['Bonus card']]),
    ])
    return englishNames.get(card.id) || cardName(card)
}

// Folded, with hyphens and spaces the same and apostrophes dropped, so "Bewick's Wren" meets
// "bewicks wren" and "Black-Necked Stilt" meets "black necked stilt". Five bonus cards carry a
// marker before their name (`[automa] Autwitcher`), which no question writes.
const nameKey = (name: string): string => fold(name.replace(/\[[^\]]*\]/g, ' '))
    .replace(/'/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const rulingKey = (ruling: Ruling): string => `${ruling.id} ${ruling.text}`

export const buildRulingEntries = (birdCards: BirdCard[], bonusCards: BonusCard[]): RulingEntry[] => {
    const byKey = new Map<string, RulingEntry>()
    const cards: (BirdCard | BonusCard)[] = [...birdCards, ...bonusCards]

    cards.forEach(card => (card.rulings || []).forEach(ruling => {
        const key = rulingKey(ruling)
        const existing = byKey.get(key)
        if (existing) existing.cards.push(card)
        else byKey.set(key, {
            key: 0, id: ruling.id, name: null, text: ruling.text, source: ruling.source,
            modelDrafted: ruling.modelDrafted, modelEdited: ruling.modelEdited, cards: [card], general: false,
        })
    }))

    const general: RulingEntry[] = buildRulingCards(birdCards, bonusCards).map(ruling =>
        ({
            key: 0, id: ruling.id, name: ruling.name, text: ruling.text, source: ruling.source,
            modelDrafted: ruling.modelDrafted, modelEdited: ruling.modelEdited, cards: ruling.cards, general: true,
        }))

    return [...Array.from(byKey.values()), ...general].map((entry, key) => ({ ...entry, key }))
}

export const isClose = (coverage: number, ruleCoverage: number): boolean =>
    coverage >= CLOSE_COVERAGE || ruleCoverage >= CLOSE_RULE_COVERAGE

const buildIndex = (entries: RulingEntry[], birdCards: BirdCard[], bonusCards: BonusCard[]) => {
    // What BM25 reads for a ruling: the English names of its cards (the heading, for a general one)
    // and its text. A general ruling reaches up to 315 cards, so their names stay out of its text; a
    // question that names one of them is dealt with by the boost below.
    const names = entries.map(entry => tokens(entry.general ? entry.name : entry.cards.map(englishName).join(' ')))
    const texts = entries.map(entry => tokens(plain(entry.text)))
    const lengths = entries.map((_, index) => names[index].length + texts[index].length)
    const averageLength = lengths.reduce((sum, length) => sum + length, 0) / (lengths.length || 1)
    const count = (terms: string[]) => terms.reduce(
        (counts, term) => counts.set(term, (counts.get(term) || 0) + 1), new Map<string, number>())
    const frequencies = entries.map((_, index) => count([...names[index], ...texts[index]]))
    const postings = new Map<string, number[]>()
    frequencies.forEach((counts, index) => counts.forEach((_, term) => {
        if (!postings.has(term)) postings.set(term, [])
        postings.get(term).push(index)
    }))
    // A word no ruling holds gets the weight of the rarest possible word, so it counts against coverage.
    const idf = (term: string): number => {
        const n = postings.get(term)?.length || 0
        return Math.log(1 + (entries.length - n + 0.5) / (n + 0.5))
    }
    // The weight of a ruling's own words, without its card names: what `ruleCoverage` is a share of.
    const textTerms = texts.map(terms => new Set(terms))
    const textWeight = textTerms.map(terms => Array.from(terms).reduce((sum, term) => sum + idf(term), 0))

    // Two rulings with the same score are shown in the order of their ids, then of their texts. Their
    // place in `entries` would do in one language, but it follows the cards, which every language
    // sorts by its own names, and a shared link has to show the same page in all of them.
    const tieOrder: number[] = []
    const tieKeys = entries.map(rulingKey)
    entries.map((entry, index) => index)
        .sort((a, b) => tieKeys[a] < tieKeys[b] ? -1 : tieKeys[a] > tieKeys[b] ? 1 : a - b)
        .forEach((index, place) => tieOrder[index] = place)

    // Which rulings are on which card's page: the ones written about it, and the general ones.
    const ownRulings = new Map<number, number[]>()
    const generalRulings = new Map<number, number[]>()
    entries.forEach(entry => entry.cards.forEach(card => {
        const map = entry.general ? generalRulings : ownRulings
        if (!map.has(card.id)) map.set(card.id, [])
        map.get(card.id).push(entry.key)
    }))

    // A card's page as its dialog lists it: the rulings written about the card, then the general ones.
    // By the card's own lists, not by place in `entries`, which follows the language's card order.
    const ownByKey = new Map<string, RulingEntry>()
    const generalByKey = new Map<string, RulingEntry>()
    entries.forEach(entry => (entry.general ? generalByKey : ownByKey).set(tieKeys[entry.key], entry))
    const pageOf = (card: BirdCard | BonusCard): RulingEntry[] => Array.from(new Set([
        ...(card.rulings || []).map(ruling => ownByKey.get(rulingKey(ruling))),
        ...((card as BirdCard).additionalRulings || []).map(ruling => generalByKey.get(rulingKey(ruling))),
    ]))

    // Card names as a question would write them, in English and in the language in use. The English
    // names of every card come first, so a translated name can never take one of them. Longest
    // first in the pattern, so that a name holding another one would win; no English name does, a
    // translated one may. Where two cards share a name the first keeps it.
    const cardsByName = new Map<string, BirdCard | BonusCard>()
    const allCards: (BirdCard | BonusCard)[] = [...birdCards, ...bonusCards]
    allCards.forEach(card => {
        const key = nameKey(englishName(card))
        if (key && !cardsByName.has(key)) cardsByName.set(key, card)
    })
    // The rulings are English, so a card named in another language is read as its English name: the
    // words of the translated name leave the question and the English ones take their place. A
    // translated name made only of words the rulings themselves use is not a name here: the German
    // "Star" is the Common Starling, and a question about a star nest must not be about that bird.
    // Unless they are words of the card's own English name, as in "Rosella" for the Eastern Rosella.
    const translatedNames = new Map<string, string[]>()
    allCards.forEach(card => {
        const key = nameKey(cardName(card))
        if (!key || cardsByName.has(key)) return
        const english = tokens(englishName(card))
        const terms = tokens(key)
        if (terms.every(term => postings.has(term)) && !(terms.length && terms.every(term => english.includes(term)))) return
        cardsByName.set(key, card)
        translatedNames.set(key, [...tokens(cardName(card)), ...tokens(key)])
    })
    const alternation = Array.from(cardsByName.keys())
        .sort((a, b) => b.length - a.length)
        .map(key => escapeRegExp(key).replace(/ /g, ' +'))
        .join('|')
    const namePattern = new RegExp(`(?<![\\p{L}\\p{N}])(${alternation})(?:s|es)?(?![\\p{L}\\p{N}])`, 'gu')

    // The names a question holds: the name as the cards have it, and the words as they were typed.
    const namesIn = (question: string): { key: string, typed: string }[] => {
        const found = new Map<string, string>()
        for (const match of nameKey(question).matchAll(namePattern)) {
            const key = match[1].replace(/ +/g, ' ')
            // "Bird Feeder" is a bonus card and the dice tower; it is the card only beside "bonus".
            if (key === 'bird feeder' && !/bonus/i.test(question)) continue
            if (!found.has(key)) found.set(key, match[0])
        }
        return Array.from(found, ([key, typed]) => ({ key, typed }))
    }

    /** The cards a question names in full; case, diacritics, hyphens, apostrophes and a plural ending are ignored. */
    const namedIn = (question: string): (BirdCard | BonusCard)[] =>
        Array.from(new Set(namesIn(question).map(name => cardsByName.get(name.key))))

    /** Every ruling that shares a word with the question, best first. */
    const rank = (question: string): { hits: RulingHit[], namedCards: (BirdCard | BonusCard)[] } => {
        const named = namesIn(question)
        const namedCards = Array.from(new Set(named.map(name => cardsByName.get(name.key))))
        const words = new Set(tokens(question))
        const translated = named.filter(name => translatedNames.has(name.key))
        translated.forEach(name => [...translatedNames.get(name.key), ...tokens(name.typed)].forEach(term => words.delete(term)))
        translated.forEach(name => tokens(englishName(cardsByName.get(name.key))).forEach(term => words.add(term)))
        const terms = Array.from(words)
        const scores = new Map<number, number>()
        const covered = new Map<number, number>()
        const ruleCovered = new Map<number, number>()
        // The name words counted as held by a general ruling, each once however many named cards share it.
        const credited = new Map<number, Set<string>>()

        terms.forEach(term => (postings.get(term) || []).forEach(index => {
            const tf = frequencies[index].get(term)
            const norm = tf + K1 * (1 - B + B * lengths[index] / averageLength)
            scores.set(index, (scores.get(index) || 0) + idf(term) * tf * (K1 + 1) / norm)
            covered.set(index, (covered.get(index) || 0) + idf(term))
            if (textTerms[index].has(term)) ruleCovered.set(index, (ruleCovered.get(index) || 0) + idf(term))
        }))

        namedCards.forEach(card => {
            (ownRulings.get(card.id) || []).forEach(index =>
                scores.set(index, (scores.get(index) || 0) + NAMED_BOOST))
            // A general ruling does not hold the names of the cards it reaches, so for one on a named
            // card's page the words of that name count as held; it still has to share a word itself.
            const nameTerms = tokens(englishName(card)).filter(term => words.has(term))
            ;(generalRulings.get(card.id) || []).forEach(index => {
                if (!scores.has(index)) return
                scores.set(index, scores.get(index) + NAMED_GENERAL_BOOST)
                if (!credited.has(index)) credited.set(index, new Set())
                nameTerms.forEach(term => {
                    if (frequencies[index].has(term) || credited.get(index).has(term)) return
                    credited.get(index).add(term)
                    covered.set(index, covered.get(index) + idf(term))
                })
            })
        })

        const total = terms.reduce((sum, term) => sum + idf(term), 0)
        const hits = Array.from(scores.entries())
            .sort((a, b) => b[1] - a[1] || tieOrder[a[0]] - tieOrder[b[0]])
            .map(([index, score]) => {
                const coverage = total ? Math.min(1, (covered.get(index) || 0) / total) : 0
                const ruleCoverage = textWeight[index] ? (ruleCovered.get(index) || 0) / textWeight[index] : 0
                return { entry: entries[index], score, coverage, ruleCoverage, close: isClose(coverage, ruleCoverage) }
            })

        return { hits, namedCards }
    }

    /**
     * What the page shows for a question. When one of the first three rulings is close: those three,
     * and any further close ones among the first ten. Otherwise at most three, the nearest by
     * wording, which the page says are not close; and none at all when no ruling shares enough words
     * with the question to be worth reading.
     *
     * And for a card the question names: its page, when none of those rulings is on it. Half the
     * cards (412 of 808) have no ruling written about them, only general ones, and a general ruling
     * does not hold the names of the cards it reaches: asked about by name alone, such a card showed
     * a ruling from its page for 8 of the 412. The word search stays what it is, and says what it
     * found; the card's page comes after it, under a line that says whose page it is.
     */
    const search = (question: string): RulingSearchResult => {
        const { hits, namedCards } = rank(question)
        const first = hits.slice(0, CLOSE_LIMIT)
        const close = first.slice(0, NEAREST_LIMIT).some(hit => hit.close)
        const worthReading = first.filter(hit => Math.max(hit.coverage, hit.ruleCoverage) >= NEAREST_FLOOR)
        const shown = close
            ? worthReading.filter(hit => hit.close || first.indexOf(hit) < NEAREST_LIMIT)
            : worthReading.slice(0, NEAREST_LIMIT)
        const shownKeys = new Set(shown.map(hit => hit.entry.key))
        const cardPages = namedCards
            .map(card => ({ card, rulings: pageOf(card) }))
            .filter(page => !page.rulings.some(entry => shownKeys.has(entry.key)))
            .slice(0, CARD_PAGE_LIMIT)
        return { close, hits: shown, namedCards, cardPages }
    }

    return { rank, search, namedIn }
}

/**
 * The rulings, and the search over them. The rulings are collected at once, because the page names
 * their number before any question is asked (2 to 3 ms in Node). The index is most of the work (11
 * to 14 ms) and is not built until it is wanted: by the first question, or by `warm` before that.
 */
export const buildRulingFinder = (birdCards: BirdCard[], bonusCards: BonusCard[]) => {
    const entries = buildRulingEntries(birdCards, bonusCards)
    let index: ReturnType<typeof buildIndex>
    let warming = false
    const built = () => index || (index = buildIndex(entries, birdCards, bonusCards))

    return {
        entries,
        /** Whether the index has been built yet. */
        get indexed(): boolean { return !!index },
        /**
         * Builds the index when the browser is next idle. The page calls this when it opens, so that
         * the first letter typed does not wait for the index; a question that comes sooner builds it
         * on the spot. cards-search.ts warms the card search the same way, with the same fallback
         * where `requestIdleCallback` does not exist (Safari before 17.4).
         */
        warm: () => {
            if (warming || index) return
            warming = true
            const idle = (window as { requestIdleCallback?: (work: () => void) => void }).requestIdleCallback
            if (idle) idle(built)
            else setTimeout(built, 1000)
        },
        rank: (question: string) => built().rank(question),
        search: (question: string) => built().search(question),
        namedIn: (question: string) => built().namedIn(question),
    }
}

export type RulingFinder = ReturnType<typeof buildRulingFinder>

/**
 * The finder for a pair of card arrays, built on first use and kept until the cards are replaced,
 * which happens only on a language change (a ruling holds the card objects, so that its card links
 * carry the names of the language in use). Keyed on the bird array like `rulingCorpus` in
 * rulings.ts, and for the same reason not built in `initialState`: most visits never ask.
 */
const finders = new WeakMap<BirdCard[], RulingFinder>()

export const rulingFinder = (birdCards: BirdCard[], bonusCards: BonusCard[]): RulingFinder => {
    if (!finders.has(birdCards)) finders.set(birdCards, buildRulingFinder(birdCards, bonusCards))
    return finders.get(birdCards)
}
