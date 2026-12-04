import { GUESS_LIMIT } from './daily-clues'
import { hash32 } from './daily-schedule'

/**
 * What "Guess today's bird" remembers, and where: one entry of the browser's `localStorage`,
 * `wingsearch.daily`, as readable JSON. The entry is never sent anywhere (what Analytics is told of
 * a game after Accept, six events with whole numbers, is `DailyPageComponent`'s matter). It is kept
 * whatever the visitor answered the cookie question, because it is the visitor's own game and not
 * a count of them; the stats panel says so and has a button that removes it.
 *
 * A guess is stored as a number made from the bird's scientific name (`guessMark`), not as a name
 * and not as a card id: ids move when the card data is regenerated, and the day's bird, once it is
 * among the guesses, is then not readable at a glance either.
 *
 * Where the browser refuses storage (cookies blocked for the site, some private windows), the game
 * is kept in memory for as long as the page is open and `kept` is false, so the page can say that
 * the streak cannot be kept.
 */
export const STORAGE_KEY = 'wingsearch.daily'

export type Result = 'won' | 'lost' | 'gave'

/** Which events of a puzzle have been sent to Analytics, as bits of `DayRecord.e`. */
export const SENT = { view: 1, start: 2, solved: 4, gaveUp: 8, share: 16 }

export interface DayRecord {
  /** The guesses in order, each as `guessMark` of the bird. Older days keep only how many (`c`). */
  g?: number[]
  c?: number
  r?: Result
  /** How many hints were shown. */
  h?: number
  /** Events sent, see `SENT`. Only ever set once the visitor has accepted Analytics. */
  e?: number
}

export interface Progress {
  v: 1
  days: Record<string, DayRecord>
}

/** Days whose rows are kept whole: today and the two before, so a clock set back still shows its game. */
const WHOLE_DAYS = 3

export const guessMark = (key: string): number => hash32(`guess|${key}`)

export const emptyProgress = (): Progress => ({ v: 1, days: {} })

export const guessCount = (day: DayRecord | undefined): number => day?.g?.length ?? day?.c ?? 0

/** Reads what `text` holds; anything that is not this module's own JSON is an empty start. */
export function parseProgress(text: string | null): Progress {
  try {
    const stored = JSON.parse(text || '')
    if (stored?.v !== 1 || typeof stored.days !== 'object' || stored.days === null) return emptyProgress()
    const days: Record<string, DayRecord> = {}
    for (const [number, day] of Object.entries<any>(stored.days)) {
      if (!/^[1-9]\d*$/.test(number) || typeof day !== 'object' || day === null) continue
      const record: DayRecord = {}
      if (Array.isArray(day.g)) record.g = day.g.filter(Number.isInteger).slice(0, GUESS_LIMIT)
      else if (Number.isInteger(day.c)) record.c = Math.min(Math.max(day.c, 0), GUESS_LIMIT)
      if (day.r === 'won' || day.r === 'lost' || day.r === 'gave') record.r = day.r
      if (Number.isInteger(day.h) && day.h > 0) record.h = day.h
      if (Number.isInteger(day.e) && day.e > 0) record.e = day.e
      days[number] = record
    }
    return { v: 1, days }
  } catch {
    return emptyProgress()
  }
}

/** The text to store: days before the last few keep the count of their guesses, not the guesses. */
export function serializeProgress(progress: Progress, today: number): string {
  const days: Record<string, DayRecord> = {}
  for (const [number, day] of Object.entries(progress.days)) {
    const old = Number(number) <= today - WHOLE_DAYS && day.g
    days[number] = old ? { ...day, g: undefined, c: day.g.length } : day
  }
  return JSON.stringify({ v: 1, days })
}

export interface Stats {
  played: number
  won: number
  /** Wins in a row, up to the last finished puzzle; 0 once a day has been missed or lost. */
  streak: number
  best: number
  /** Wins by the number of guesses they took: `spread[0]` is the wins in one guess. */
  spread: number[]
}

/**
 * The figures of the stats panel. A puzzle counts once, by its number, however often the page
 * shows it: a clock set back a day finds yesterday's puzzle already played and credits nothing.
 */
export function statsOf(progress: Progress, today: number): Stats {
  const finished = Object.entries(progress.days)
    .filter(([, day]) => day.r)
    .map(([number, day]) => ({ number: Number(number), won: day.r === 'won', guesses: guessCount(day) }))
    .sort((a, b) => a.number - b.number)
  const spread = new Array(GUESS_LIMIT).fill(0)
  let best = 0
  let run = 0
  let previous = 0
  for (const day of finished) {
    run = !day.won ? 0 : day.number === previous + 1 && run > 0 ? run + 1 : 1
    best = Math.max(best, run)
    previous = day.number
    if (day.won && day.guesses >= 1 && day.guesses <= GUESS_LIMIT) spread[day.guesses - 1]++
  }
  // The run that ends at the last finished puzzle is still alive today and tomorrow.
  const streak = finished.length && previous >= today - 1 ? run : 0
  return { played: finished.length, won: finished.filter(day => day.won).length, streak, best, spread }
}

/** Where the progress is kept: the browser's storage, or memory when the browser refuses it. */
export interface ProgressStore {
  /** False when the browser refused: the game lasts as long as the page. */
  readonly kept: boolean
  load(): Progress
  save(progress: Progress, today: number): void
  clear(): void
}

export function openProgressStore(storage: () => Storage | undefined = () => window.localStorage): ProgressStore {
  let memory: string | null = null
  let kept = true
  const area = (): Storage | undefined => {
    try {
      // The property itself throws where storage is blocked.
      return storage()
    } catch {
      return undefined
    }
  }
  try {
    const probe = `${STORAGE_KEY}.probe`
    area().setItem(probe, '1')
    area().removeItem(probe)
  } catch {
    kept = false
  }
  return {
    get kept() {
      return kept
    },
    load() {
      try {
        return parseProgress(kept ? area().getItem(STORAGE_KEY) : memory)
      } catch {
        kept = false
        return parseProgress(memory)
      }
    },
    save(progress, today) {
      memory = serializeProgress(progress, today)
      if (!kept) return
      try {
        area().setItem(STORAGE_KEY, memory)
      } catch {
        // Full, or taken away since the page opened: the game goes on in memory.
        kept = false
      }
    },
    clear() {
      memory = null
      try {
        area()?.removeItem(STORAGE_KEY)
      } catch {
        // Nothing was kept there.
      }
    },
  }
}

/** Whether any puzzle has been played here: one guess is enough. Until then the page explains itself. */
export const hasPlayed = (progress: Progress): boolean =>
  Object.values(progress.days).some(day => guessCount(day) > 0 || !!day.r)
