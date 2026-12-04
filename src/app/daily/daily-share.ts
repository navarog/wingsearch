import { CLUES, ClueRow, GUESS_LIMIT, Verdict } from './daily-clues'
import { Result } from './daily-progress'
import { DAILY_NAME } from './daily-route'

/**
 * The text a player shares: the puzzle's name with its number and the count, as such puzzles are
 * shared (`Birdle #12 3/8`), a line of squares for each guess, and the page's address. It is made
 * from the puzzle's number, how the game ended, how many hints were shown and the colour of each
 * tile, and from nothing else: no bird's name, no value of a clue and no arrow can be in it,
 * because none is handed to this function.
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

export function shareText({ number, rows, result, hints }: ShareInput): string {
  const lines = [`${DAILY_NAME} #${number} ${scoreOf({ rows, result })}`]
  for (const row of rows) lines.push(CLUES.map(key => SQUARE[row[key].verdict]).join(''))
  if (hints > 0) lines.push(hints === 1 ? '💡 1 hint' : `💡 ${hints} hints`)
  lines.push(DAILY_URL)
  return lines.join('\n')
}
