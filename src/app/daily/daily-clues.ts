import { BirdCard } from '../store/app.interfaces'

/**
 * The clues of Birdle: what a guessed bird is compared with the day's bird on, and how.
 *
 * Seven clues, in the order the tiles are drawn. Two are sets (habitat, food): a match when the sets
 * are the same, partly when they share something. Two are one value (nest, power colour): a match or
 * not. Three are numbers (wingspan, points, eggs): a match, close when within the margin below, and
 * always an arrow towards the day's bird, except across a bird without a wingspan (the flightless
 * ones, printed `*`), which gets no arrow.
 *
 * The margins and the limit of eight guesses come from playing every bird of the pool with two
 * modelled players: the careless one, who knows most of the deck and forgets some of what the
 * tiles said, wins about 99 games in 100 within eight guesses.
 */
export const CLUES = ['habitat', 'food', 'nest', 'wingspan', 'points', 'eggs', 'power'] as const
export type ClueKey = typeof CLUES[number]

// The limit is a file of its own, because the first load reads it (daily-limit.ts).
export { GUESS_LIMIT } from './daily-limit'

/** How far a number may be from the day's bird's and still be "close". */
export const CLOSE: Partial<Record<ClueKey, number>> = { wingspan: 10, points: 1, eggs: 1 }

export const HABITATS = ['forest', 'grassland', 'wetland'] as const
export const FOODS = ['invertebrate', 'seed', 'fish', 'fruit', 'rodent', 'nectar', 'wild'] as const

export interface ClueValues {
  habitat: string[]
  food: string[]
  nest: string
  /** In centimetres; null for a flightless bird. */
  wingspan: number | null
  points: number
  eggs: number
  /** The colour of the power's row, or `none` for a bird without a power. */
  power: string
}

export type Verdict = 'hit' | 'near' | 'miss'

export interface Clue {
  verdict: Verdict
  /** For a number that is not a match: where the day's bird's number lies from the guess. */
  towards?: 'up' | 'down'
}

export type ClueRow = Record<ClueKey, Clue>

const HABITAT_FIELDS = { forest: 'Forest', grassland: 'Grassland', wetland: 'Wetland' }
const FOOD_FIELDS = {
  invertebrate: 'Invertebrate', seed: 'Seed', fish: 'Fish', fruit: 'Fruit', rodent: 'Rodent', nectar: 'Nectar', wild: 'Wild (food)',
}

/** What the card says for each clue. */
export function valuesOf(card: BirdCard): ClueValues {
  const wingspan = Number(card.Wingspan)
  return {
    habitat: HABITATS.filter(habitat => card[HABITAT_FIELDS[habitat]]),
    food: FOODS.filter(food => Number(card[FOOD_FIELDS[food]]) > 0),
    nest: String(card['Nest type']),
    wingspan: Number.isFinite(wingspan) ? wingspan : null,
    points: Number(card['Victory points']) || 0,
    eggs: Number(card['Egg limit']) || 0,
    power: card.Color || 'none',
  }
}

function compareSets(guess: string[], answer: string[]): Clue {
  const shared = guess.filter(value => answer.includes(value)).length
  if (shared === guess.length && shared === answer.length) return { verdict: 'hit' }
  return { verdict: shared ? 'near' : 'miss' }
}

function compareNumbers(guess: number | null, answer: number | null, close: number): Clue {
  if (guess === answer) return { verdict: 'hit' }
  // No arrow to or from a bird without the number: there is no "larger than flightless".
  if (guess === null || answer === null) return { verdict: 'miss' }
  return { verdict: Math.abs(answer - guess) <= close ? 'near' : 'miss', towards: answer > guess ? 'up' : 'down' }
}

const compareOne = (guess: string, answer: string): Clue => ({ verdict: guess === answer ? 'hit' : 'miss' })

/** The row of clues a guess gets against the day's bird. */
export function compare(guess: ClueValues, answer: ClueValues): ClueRow {
  return {
    habitat: compareSets(guess.habitat, answer.habitat),
    food: compareSets(guess.food, answer.food),
    nest: compareOne(guess.nest, answer.nest),
    wingspan: compareNumbers(guess.wingspan, answer.wingspan, CLOSE.wingspan),
    points: compareNumbers(guess.points, answer.points, CLOSE.points),
    eggs: compareNumbers(guess.eggs, answer.eggs, CLOSE.eggs),
    power: compareOne(guess.power, answer.power),
  }
}

/** Whether every clue of a row is a match. Two birds of the pool share all seven, so this is not "solved". */
export const allMatch = (row: ClueRow): boolean => CLUES.every(key => row[key].verdict === 'hit')

/** A row in a few letters, for comparing two rows. */
export const rowKey = (row: ClueRow): string =>
  CLUES.map(key => row[key].verdict[0] + (row[key].towards?.[0] ?? '')).join('')
