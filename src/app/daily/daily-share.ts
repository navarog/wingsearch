import { CLUES, ClueRow, GUESS_LIMIT, Verdict } from './daily-clues'
import { Result } from './daily-progress'
import { DAILY_NAME } from './daily-route'
import type { Words } from './daily-translate'
import { WORDS, fill } from './daily-words'

/**
 * The text a player shares: the puzzle's name with its number and the count, as such puzzles are
 * shared (`Birdle #12 3/8`), a line of squares for each guess, and the page's address. It is made
 * from the puzzle's number, how the game ended, how many hints were shown and the colour of each
 * tile, and from nothing else: no bird's name, no value of a clue and no arrow can be in it,
 * because none is handed to this function.
 *
 * Its one line of words, the hints, is said in the site's language where `w` is the page's. The text
 * is plain text and can carry no mark: in a language that has no row for the line it holds the
 * English words, and only the box that shows it on the page can say so (`hintWords`).
 */
export const SQUARE: Record<Verdict, string> = { hit: '🟩', near: '🟨', miss: '⬛' }

/** The page's address on the live site. The share text names it, whatever host a copy is opened from. */
export const DAILY_URL = 'https://navarog.github.io/wingsearch/birdle'

export interface ShareInput {
  number: number
  rows: ClueRow[]
  result: Result
  hints: number
}

/** `4/8` for a game won in four guesses, `X/8` for one that was not won. */
export const scoreOf = ({ rows, result }: Pick<ShareInput, 'rows' | 'result'>): string =>
  `${result === 'won' ? rows.length : 'X'}/${GUESS_LIMIT}`

/** The sentence of the text's line about the hints, for a game with `hints` of them shown: none without a hint. */
export const hintWords = (hints: number): string[] => hints > 1 ? [WORDS.shareHints] : hints === 1 ? [WORDS.shareHint] : []

export function shareText({ number, rows, result, hints }: ShareInput, w: Words = fill): string {
  const lines = [`${DAILY_NAME} #${number} ${scoreOf({ rows, result })}`]
  for (const row of rows) lines.push(CLUES.map(key => SQUARE[row[key].verdict]).join(''))
  for (const words of hintWords(hints)) lines.push('💡 ' + w(words, { n: hints }))
  lines.push(DAILY_URL)
  return lines.join('\n')
}
