import { BirdCard, isBirdCard } from '../store/app.interfaces'
import { ClueRow, GUESS_LIMIT, compare, valuesOf } from './daily-clues'
import { hasSentence } from './daily-hints'
import { DayRecord, Progress, Result, guessCount, guessMark } from './daily-progress'
import { keyOfDay, poolOf, scheduleKey } from './daily-schedule'

/**
 * A day's game, as the page shows it: worked out from the card data and from what is stored, with
 * nothing kept in between. The stored progress is never changed in place; each move returns the
 * progress after it.
 */

/**
 * How many guesses must have been made before each hint may be asked for. The first hint is a
 * sentence about the day's bird (daily-hints.ts), the second names its set, the third the first
 * letter of its name. The set and the letter are where they were while they were the only two, so
 * what was found with the modelled players still holds: a player who knows half the deck wins one
 * game in five within eight guesses without hints, and nearly all of them when the set and the
 * letter are taken as soon as they are offered here. The sentence comes with the set, after the
 * third guess, as a press of its own before it.
 */
export const HINT_AFTER = [3, 3, 5]

/** The same for one bird: a bird without a sentence has the set and the letter alone, each at its place. */
export const hintsAfter = (answer: Pick<BirdCard, 'Scientific name'>): number[] =>
  hasSentence(answer) ? HINT_AFTER : HINT_AFTER.slice(1)

export interface Game {
  number: number
  answer: BirdCard
  /** The guessed birds, oldest first, and the clues each got. */
  guesses: BirdCard[]
  rows: ClueRow[]
  result?: Result
  /** Hints shown, and hints that may be shown now (shown ones included). */
  hints: number
  hintsOffered: number
  left: number
}

/** The birds that can be guessed: every bird card, promo packs included; no hummingbirds. */
export const guessable = (cards: BirdCard[]): BirdCard[] => cards.filter(isBirdCard)

const dayOf = (progress: Progress, number: number): DayRecord => progress.days[number] ?? {}

const withDay = (progress: Progress, number: number, day: DayRecord): Progress =>
  ({ ...progress, days: { ...progress.days, [number]: day } })

/** The bird of puzzle No. `number`, among `birds` (which may be in any language: the key is not translated). */
export function answerOf(birds: BirdCard[], number: number): BirdCard {
  const key = keyOfDay(poolOf(birds), number)
  return birds.find(bird => scheduleKey(bird) === key)
}

/** The game of puzzle No. `number`. A stored guess that is no longer a bird of the data is left out. */
export function gameOf(progress: Progress, number: number, birds: BirdCard[], answer = answerOf(birds, number)): Game {
  const day = dayOf(progress, number)
  const byMark = new Map(birds.map(bird => [guessMark(scheduleKey(bird)), bird]))
  const guesses = (day.g ?? []).map(mark => byMark.get(mark)).filter(Boolean)
  const target = valuesOf(answer)
  const made = Math.max(guesses.length, guessCount(day))
  return {
    number,
    answer,
    guesses,
    rows: guesses.map(bird => compare(valuesOf(bird), target)),
    result: day.r,
    hints: day.h ?? 0,
    hintsOffered: day.r ? day.h ?? 0 : hintsAfter(answer).filter(after => made >= after).length,
    left: GUESS_LIMIT - made,
  }
}

/** The progress after `bird` is guessed. A finished game, a bird guessed before and a ninth guess change nothing. */
export function withGuess(progress: Progress, number: number, bird: BirdCard, answer: BirdCard): Progress {
  const day = dayOf(progress, number)
  const mark = guessMark(scheduleKey(bird))
  const guesses = day.g ?? []
  if (day.r || guesses.includes(mark) || guessCount(day) >= GUESS_LIMIT) return progress
  const g = [...guesses, mark]
  const solved = scheduleKey(bird) === scheduleKey(answer)
  const r: Result | undefined = solved ? 'won' : g.length >= GUESS_LIMIT ? 'lost' : undefined
  return withDay(progress, number, r ? { ...day, g, r } : { ...day, g })
}

/** The progress after the player gives up. Only a game that is still open can be given up. */
export function withGiveUp(progress: Progress, number: number): Progress {
  const day = dayOf(progress, number)
  return day.r ? progress : withDay(progress, number, { ...day, g: day.g ?? [], r: 'gave' })
}

/** The progress after the next hint of the day's bird is shown, if one may be. */
export function withHint(progress: Progress, number: number, answer: Pick<BirdCard, 'Scientific name'>): Progress {
  const day = dayOf(progress, number)
  const offered = hintsAfter(answer).filter(after => guessCount(day) >= after).length
  const shown = day.h ?? 0
  return day.r || shown >= offered ? progress : withDay(progress, number, { ...day, h: shown + 1 })
}
