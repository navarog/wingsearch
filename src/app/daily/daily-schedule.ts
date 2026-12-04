import type { BirdCard } from '../store/app.interfaces'

/**
 * Which bird is the day's, and which day it is.
 *
 * **The day is the visitor's own calendar day.** Puzzle No. 1 is 5 December 2026, No. 2 the day
 * after, and so on, counted in whole calendar dates and never by dividing a span of time, so a day
 * of 23 or 25 hours is still one day. Everyone gets the same bird for the same number; a visitor
 * further east has it earlier. A clock before the first day shows No. 1.
 *
 * **The pool** is the birds of the base game and the four expansions. Promo-pack birds can be
 * guessed and are never the day's bird; hummingbird cards are not in the game.
 *
 * **The order** is a shuffle that exists only once this code runs: each day takes the bird with the
 * lowest hash of seed, round and key among those that have not had their turn in this round. When
 * every bird has had one, the next round starts with a new order; a bird picked in the last 30 days
 * waits until the others of the new round are used up, so the end of one round and the start of the
 * next never show the same bird close together.
 *
 * **The key is the scientific name**, not the card's id: ids are positions in a sorted spreadsheet
 * and move when a bird is added, and the species links are keyed the same way. A bird whose
 * scientific name is corrected keeps its place through `KNOWN_AS`. A bird added to the data later
 * goes into `ADDED_LATER` with the first day it may be picked, which has to be more than 30 days
 * after the data goes live: until that day it does not exist for the shuffle, so no day a visitor
 * has seen, or is about to see, changes. `daily-schedule.spec.ts` holds every pick to
 * `daily-schedule.pinned.json` and says what to do when a data change moves one.
 */

export const FIRST_DAY = { year: 2026, month: 12, day: 5 }

const SEED = 'wingsearch-daily-1'
const REPEAT_GAP = 30
const DAY_MS = 86400000

/** A scientific name as the data has it now, and the name the schedule first knew that bird by. */
export const KNOWN_AS: Record<string, string> = {}

/** Scientific names of birds added after the first day, and the first date (`2027-06-01`) each may be the day's bird. */
export const ADDED_LATER: Record<string, string> = {}

export interface CalendarDay { year: number, month: number, day: number }

/**
 * The calendar date of `now`: the visitor's own, read from their clock. With `zone` (a name such
 * as `Pacific/Auckland`) it is the date in that zone, which is how the specs ask what a visitor
 * there sees.
 */
export function calendarDay(now: Date, zone?: string): CalendarDay {
  if (!zone)
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
  const parts = new Intl.DateTimeFormat('en-u-ca-gregory-nu-latn', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric' })
    .formatToParts(now)
  const part = (type: string) => Number(parts.find(p => p.type === type).value)
  return { year: part('year'), month: part('month'), day: part('day') }
}

// Whole dates: the count of a date is the same whatever the clock did on it.
const dayCount = ({ year, month, day }: CalendarDay): number => Math.round(Date.UTC(year, month - 1, day) / DAY_MS)

/** The number of the puzzle on a calendar date. */
export const numberOn = (date: CalendarDay): number => Math.max(1, dayCount(date) - dayCount(FIRST_DAY) + 1)

/** The number of the puzzle a visitor sees now. */
export const puzzleNumber = (now: Date, zone?: string): number => numberOn(calendarDay(now, zone))

/** The calendar date of a puzzle, as `2026-12-05`. */
export const dateOf = (number: number): string => new Date((dayCount(FIRST_DAY) + number - 1) * DAY_MS).toISOString().slice(0, 10)

/**
 * When the next bird arrives: at the visitor's next midnight. A clock before the first day is the
 * one exception. It shows No. 1, which is the first day's bird too, so the midnight that begins
 * the first day brings no new bird: the next one arrives when the first day ends.
 */
export function nextBird(now: Date): Date {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const second = new Date(FIRST_DAY.year, FIRST_DAY.month - 1, FIRST_DAY.day + 1)
  return midnight < second ? second : midnight
}

/** 32 bits of a string (an FNV-1a pass, then MurmurHash3's finaliser): even enough to rank birds by. */
export function hash32(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** The key a bird is scheduled and stored by. */
export const scheduleKey = (card: Pick<BirdCard, 'Scientific name'>): string =>
  KNOWN_AS[card['Scientific name']] ?? card['Scientific name']

/** A bird of the pool: its key, and the first puzzle it may be the answer of. */
export interface PoolBird { key: string, from: number }

/** Whether a card can be the day's bird: a bird (not a hummingbird) of the base game or an expansion. */
export const inPool = (card: Pick<BirdCard, 'Set' | 'CardType'>): boolean =>
  String(card.CardType) === 'Bird' && !/^promo/.test(String(card.Set))

export function poolOf(cards: Pick<BirdCard, 'Scientific name' | 'Set' | 'CardType'>[]): PoolBird[] {
  return cards.filter(inPool).map(card => {
    const since = ADDED_LATER[card['Scientific name']]
    const [year, month, day] = (since || '').split('-').map(Number)
    return { key: scheduleKey(card), from: since ? numberOn({ year, month, day }) : 1 }
  })
}

/** The keys of the birds of puzzles No. 1 to No. `last`, in order. */
export function schedule(pool: PoolBird[], last: number): string[] {
  const picks: string[] = []
  const gap = Math.min(REPEAT_GAP, Math.floor(pool.length / 2))
  const lastPicked = new Map<string, number>()
  const rank = (round: number) => new Map(pool.map(bird => [bird.key, hash32(`${SEED}|${round}|${bird.key}`)]))
  let round = 0
  let used = new Set<string>()
  let ranks = rank(round)

  const pick = (number: number): string | null => {
    let best: string | null = null
    let recent: string | null = null
    const before = (key: string, than: string | null) =>
      than === null || ranks.get(key) < ranks.get(than) || (ranks.get(key) === ranks.get(than) && key < than)
    for (const bird of pool) {
      if (bird.from > number || used.has(bird.key)) continue
      if (lastPicked.has(bird.key) && number - lastPicked.get(bird.key) <= gap) {
        if (before(bird.key, recent)) recent = bird.key
      } else if (before(bird.key, best)) {
        best = bird.key
      }
    }
    return best ?? recent
  }

  for (let number = 1; number <= last; number++) {
    let key = pick(number)
    if (key === null) {
      round++
      used = new Set()
      ranks = rank(round)
      key = pick(number)
      if (key === null) throw new Error('daily: no bird in the pool')
    }
    used.add(key)
    lastPicked.set(key, number)
    picks.push(key)
  }
  return picks
}

/** The key of the bird of puzzle No. `number`. */
export const keyOfDay = (pool: PoolBird[], number: number): string => schedule(pool, number)[number - 1]

/** What a pick is pinned as in `daily-schedule.pinned.json`: a number, so the file is no list of answers. */
export const pinOf = (number: number, key: string): number => hash32(`pin|${number}|${key}`)
