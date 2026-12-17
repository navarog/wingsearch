import type { BirdCard } from '../store/app.interfaces'
import { englishOnly } from '../store/app.interfaces'
import Hints from './daily-hints.json'

/**
 * The sentence that is the first hint of a day: the flavour text the day's bird's card prints,
 * with the bird's own name taken out.
 *
 * Nothing takes a name out here. The sentences are made once, by `scripts/daily/hints.mjs`, and
 * kept in `daily-hints.json`, which `test/daily-hints.test.mjs` holds: a sentence holds no word of
 * its bird's name or of its scientific name, and a bird whose printed text cannot be left so has
 * none. The file is whole, for every bird that can be a day's bird, and it is part of the
 * puzzle's own code: nothing is asked for when a hint is shown, so no request names a bird.
 *
 * In another language the hint is the card's own flavour text where the file lists the bird for
 * that language (the text holds no word of the bird's name there) and the card has the text; it
 * is the English sentence everywhere else, and says that it is English.
 *
 * A bird is found by the scientific name its card has today, which is what the script writes the
 * file by: the file is made of the same card data, so the two move together when a name is
 * corrected. The older name that the schedule keeps for such a bird (`KNOWN_AS`) is the schedule's
 * alone, and is not asked here.
 */
const HINTS = Hints as { hints: Record<string, string>, own: Record<string, string> }

/** What the file knows a bird by. */
const keyOf = (answer: Pick<BirdCard, 'Scientific name'>): string => answer['Scientific name']

/** Whether a bird has such a sentence. One that has none has the two hints every bird has. */
export const hasSentence = (answer: Pick<BirdCard, 'Scientific name'>): boolean => keyOf(answer) in HINTS.hints

/** A bird's sentence as the page shows it in `language`, and whether that is English shown in another language. */
export function sentenceOf(answer: BirdCard, language: string): { text: string, english: boolean } | null {
  const key = keyOf(answer)
  const sentence = HINTS.hints[key]
  if (sentence === undefined)
    return null
  const own = (HINTS.own[key] ?? '').split(' ').includes(language) && !englishOnly(answer, 'Flavor text')
  return own ? { text: String(answer['Flavor text'] ?? '').trim(), english: false } : { text: sentence, english: true }
}
