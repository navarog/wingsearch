import { removeDiacritics } from '../store/cards-search'
import { normalizeName } from '../store/name-suggest'

/**
 * Finds the bird a player is typing, for the guess box. A bird goes by its name in the language of
 * the site and by its English name, without regard to capitals, accents, hyphens or apostrophes.
 * Best first: the whole name, the start of the name, the start of a word in it (`heron`), every
 * typed word starting a word of the name in any order (`wren bew`), any part of the name, and then
 * the closest names by spelling, which is the site's own matcher for a search that finds nothing
 * (`store/name-suggest.ts`): `ospray` still finds the Osprey.
 *
 * Nothing typed here is the site's search: it is not dispatched to the store and not written to
 * the address.
 */
export interface NamedBird {
  id: number
  /** The name in the language of the site first, then the English name. */
  names: string[]
}

interface Entry {
  id: number
  label: string
  wholes: string[]
  starts: string[]
  words: string[][]
}

const wordsOf = (name: string): string[] =>
  removeDiacritics(String(name || '').toLowerCase()).split(/[\s-]+/).map(normalizeName).filter(Boolean)

const entryOf = (bird: NamedBird): Entry => {
  const names = Array.from(new Set(bird.names.filter(Boolean)))
  const words = names.map(wordsOf)
  return {
    id: bird.id,
    label: names[0],
    wholes: words.map(w => w.join('')),
    // The name from each of its words on: `greatblueheron`, `blueheron`, `heron`.
    starts: words.flatMap(w => w.slice(1).map((_, i) => w.slice(i + 1).join(''))),
    words,
  }
}

const tierOf = (entry: Entry, typed: string, typedWords: string[]): number | null => {
  if (entry.wholes.includes(typed)) return 0
  if (entry.wholes.some(whole => whole.startsWith(typed))) return 1
  if (entry.starts.some(start => start.startsWith(typed))) return 2
  if (typedWords.length > 1 && entry.words.some(words => typedWords.every(t => words.some(word => word.startsWith(t))))) return 3
  if (typed.length >= 3 && entry.wholes.some(whole => whole.includes(typed))) return 4
  return null
}

/**
 * `closest` is the site's matcher of misspelt names, which answers with card ids, closest first.
 * Returns a function from what is typed to the ids of at most `limit` birds, best first, leaving
 * out the ones in `not` (the birds already guessed).
 */
export function birdFinder(birds: NamedBird[], closest: (typed: string, limit: number) => { id: number }[]) {
  let entries: Entry[]
  return (text: string, not: Set<number> = new Set(), limit = 8): number[] => {
    const typed = normalizeName(text)
    if (!typed) return []
    entries = entries || birds.map(entryOf)
    const typedWords = wordsOf(text)
    const found = entries
      .filter(entry => !not.has(entry.id))
      .map(entry => ({ entry, tier: tierOf(entry, typed, typedWords) }))
      .filter(match => match.tier !== null)
      .sort((a, b) => a.tier - b.tier || a.entry.label.localeCompare(b.entry.label))
      .map(match => match.entry.id)
    if (found.length < limit) {
      const known = new Set(entries.map(entry => entry.id))
      for (const { id } of closest(text, limit * 4))
        if (known.has(id) && !not.has(id) && !found.includes(id)) found.push(id)
    }
    return found.slice(0, limit)
  }
}
