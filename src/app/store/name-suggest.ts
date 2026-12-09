import { removeDiacritics } from './cards-search'

/**
 * Closest card names for a query the search found nothing for -- `ospray` is a typo of Osprey, not a
 * search with no answer. Used only when the text search matched no card at all, so it cannot change
 * what any working query shows; see `applySearch` in app.reducer.ts.
 *
 * FlexSearch 0.6 has no edit distance: its tolerant encoders are phonetic (`extra` reached the intended
 * card in the first five for 53% of the typo set, `advanced` for 25%) and its `suggest` option only
 * relaxes multi-word queries. So this is a small matcher of its own, over the names only: each card's
 * name in the language in use and its English name, 747 cards. The typo set and the measured numbers
 * are in typo-search.fixture.json and typo-search.spec.ts.
 *
 * Distance is optimal string alignment (Levenshtein plus adjacent swaps, each costing 1), taken between
 * the query and every run of consecutive words in a name, with spaces, hyphens and apostrophes taken out
 * of both, so `blue heorn`, `blueheron` and `heron` all reach Great Blue Heron. A query may also be the
 * start of a word typed one keystroke at a time (`ospra`), which is the same distance measured against
 * the best prefix of the name instead of all of it, ranked just after a whole-word match.
 */

/**
 * Edits forgiven at each query length. Below four letters a slip is indistinguishable from a different
 * word, so a query that short has to be a whole word of a name exactly: that still finds `emu` on a
 * German site. It was also what found a Japanese name, which is often three letters, while the text
 * search read no Japanese letter; the search finds those itself now (cards-search.ts), and the names
 * are only asked once it has found nothing.
 */
const allowedEdits = (length: number): number => length < 2 ? -1 : length < 4 ? 0 : length < 7 ? 1 : length < 10 ? 2 : 3

const PREFIX_PENALTY = 0.5

const squash = (text: string): string => text.replace(/[\s'’`.,-]+/g, '')

export const normalizeName = (text: string): string => squash(removeDiacritics(String(text || '').toLowerCase()))

// Diacritics are folded once per name rather than once per word: removeDiacritics is ~60 regex passes,
// and it was most of the cost of building.
const spansOf = (name: string): string[] => {
    const words = removeDiacritics(String(name || '').toLowerCase()).split(/[\s-]+/).map(squash).filter(Boolean)
    const spans = []
    for (let from = 0; from < words.length; from++)
        for (let to = from + 1; to <= words.length; to++)
            spans.push(words.slice(from, to).join(''))
    return spans
}

/**
 * Optimal string alignment distance from `query` to `target`, and to the closest prefix of `target`,
 * or `Infinity` for either once it is certain to exceed `limit`. Both come out of one table: the last
 * row's final cell is the whole-string distance, its smallest cell the prefix distance.
 */
const distance = (query: string[], target: string[], limit: number): { whole: number, prefix: number } => {
    const n = query.length
    const m = target.length
    let before = new Array(m + 1).fill(0)
    let previous = Array.from({ length: m + 1 }, (_, j) => j)
    let current = new Array(m + 1)
    for (let i = 1; i <= n; i++) {
        current[0] = i
        let rowMin = i
        for (let j = 1; j <= m; j++) {
            const cost = query[i - 1] === target[j - 1] ? 0 : 1
            let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
            if (i > 1 && j > 1 && query[i - 1] === target[j - 2] && query[i - 2] === target[j - 1])
                value = Math.min(value, before[j - 2] + 1)
            current[j] = value
            if (value < rowMin) rowMin = value
        }
        if (rowMin > limit) return { whole: Infinity, prefix: Infinity }
        const recycled = before
        before = previous
        previous = current
        current = recycled
    }
    const whole = previous[m] <= limit ? previous[m] : Infinity
    const prefix = Math.min(...previous)
    return { whole, prefix: prefix <= limit ? prefix : Infinity }
}

/** A card a query might have meant, and how far the query is from its closest name (lower is closer). */
export interface Suggestion {
    id: number
    score: number
}

/**
 * Builds the matcher for one language's cards. `names` gives every name a card may be searched by.
 * Construction is deferred to the first query that needs it -- the first query that finds nothing, so a
 * session without a typo never pays it. Measured in headless Chrome: the first query builds it in about
 * 12 ms (about 48 ms with the CPU throttled 4x, a rough stand-in for a phone), and each query after that
 * takes about 1.3 ms (5.7 ms throttled). Queries that find something do not reach this code at all.
 */
export const nameSuggester = (cards: { id: number, names: string[] }[]) => {
    // Code points rather than UTF-16 units, so a letter outside the BMP is one edit and not two.
    let entries: { id: number, spans: string[][] }[]
    const build = () => cards.map(card => ({
        id: card.id,
        spans: Array.from(new Set(Array.from(new Set(card.names)).flatMap(spansOf))).map(span => [...span]),
    }))

    return {
        /** The closest cards, closest first and at most `limit` of them; empty when nothing is close enough. */
        suggest: (query: string, limit: number): Suggestion[] => {
            const normalized = [...normalizeName(query)]
            const edits = allowedEdits(normalized.length)
            // A query without a single letter (`125`, `?`) is not a misspelled name.
            if (edits < 0 || !/\p{L}/u.test(normalized.join(''))) return []

            entries = entries || build()
            const scored: (Suggestion & { order: number })[] = []
            entries.forEach((entry, order) => {
                let best = Infinity
                for (const span of entry.spans) {
                    // Too short to be within reach of the query even as a whole word.
                    if (span.length < normalized.length - edits) continue
                    if (!edits) {
                        // Exact whole words only: the start of a word is no evidence at this length.
                        if (span.join('') === normalized.join('')) best = 0
                    } else if (span.length > normalized.length + edits) {
                        // Too long to be a whole-word match, so only its start can be: compare just that.
                        best = Math.min(best, distance(normalized, span.slice(0, normalized.length + edits), edits).prefix
                            + PREFIX_PENALTY)
                    } else {
                        const { whole, prefix } = distance(normalized, span, edits)
                        best = Math.min(best, whole, prefix + PREFIX_PENALTY)
                    }
                    if (best === 0) break
                }
                // The prefix penalty only ranks; it does not count against the edits a query is allowed.
                if (best < edits + 1) scored.push({ id: entry.id, score: best, order })
            })

            return scored
                .sort((a, b) => a.score - b.score || a.order - b.order)
                .slice(0, limit)
                .map(({ id, score }) => ({ id, score }))
        }
    }
}
