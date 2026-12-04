import { birdCards } from '../store/card-data'
import HummingbirdCards from '../../assets/data/hummingbirds.json'
import Pinned from './daily-schedule.pinned.json'
import {
  ADDED_LATER, FIRST_DAY, KNOWN_AS, calendarDay, dateOf, inPool, keyOfDay, nextBird, numberOn, pinOf, poolOf, puzzleNumber,
  schedule, scheduleKey,
} from './daily-schedule'

describe('daily schedule: which day it is', () => {
  it('counts whole calendar dates from 5 December 2026, which is No. 1', () => {
    expect(FIRST_DAY).toEqual({ year: 2026, month: 12, day: 5 })
    expect(numberOn({ year: 2026, month: 12, day: 5 })).toBe(1)
    expect(numberOn({ year: 2026, month: 12, day: 6 })).toBe(2)
    expect(numberOn({ year: 2027, month: 1, day: 1 })).toBe(28)
    expect(numberOn({ year: 2027, month: 12, day: 5 })).toBe(366)
    expect(dateOf(1)).toBe('2026-12-05')
    expect(dateOf(366)).toBe('2027-12-05')
  })

  it('shows No. 1 to a clock that is before the first day', () => {
    expect(numberOn({ year: 2026, month: 12, day: 4 })).toBe(1)
    expect(numberOn({ year: 2020, month: 1, day: 1 })).toBe(1)
    expect(puzzleNumber(new Date('2026-12-04T23:59:59Z'), 'UTC')).toBe(1)
  })

  // The day is the visitor's own. At one moment a visitor in Auckland is a day ahead of one in
  // Honolulu; each sees the puzzle of their own date, and the bird of a number is the same for both.
  it('is the visitor\'s own calendar day: Auckland is ahead of Honolulu at the same moment', () => {
    const moment = new Date('2026-12-10T10:30:00Z')
    expect(calendarDay(moment, 'Pacific/Auckland')).toEqual({ year: 2026, month: 12, day: 10 })
    expect(calendarDay(moment, 'Pacific/Honolulu')).toEqual({ year: 2026, month: 12, day: 10 })
    const later = new Date('2026-12-10T11:30:00Z')
    expect(puzzleNumber(later, 'Pacific/Auckland')).toBe(7)
    expect(puzzleNumber(later, 'Pacific/Honolulu')).toBe(6)
    // The widest gap there is: 26 hours between the first and the last place to reach a date.
    expect(puzzleNumber(new Date('2026-12-10T10:00:00Z'), 'Pacific/Kiritimati')).toBe(7)
    expect(puzzleNumber(new Date('2026-12-10T10:00:00Z'), 'Pacific/Pago_Pago')).toBe(5)
  })

  it('changes at the visitor\'s midnight and not before', () => {
    // 23:59:59 and 00:00:00 in Auckland (UTC+13 in December).
    expect(puzzleNumber(new Date('2026-12-09T10:59:59Z'), 'Pacific/Auckland')).toBe(5)
    expect(puzzleNumber(new Date('2026-12-09T11:00:00Z'), 'Pacific/Auckland')).toBe(6)
    // 23:59:59 and 00:00:00 in Honolulu (UTC-10).
    expect(puzzleNumber(new Date('2026-12-10T09:59:59Z'), 'Pacific/Honolulu')).toBe(5)
    expect(puzzleNumber(new Date('2026-12-10T10:00:00Z'), 'Pacific/Honolulu')).toBe(6)
  })

  // A day of 23 or 25 hours is one day. Dividing the time since the first day by 24 hours would
  // show a number twice, or skip one, around each change of the clocks.
  it('gives a day of 23 or of 25 hours one number each', () => {
    // Europe/Bratislava: clocks go forward on 28 March 2027 and back on 31 October 2027.
    const numbers = (dates: string[]) => dates.map(date => puzzleNumber(new Date(date), 'Europe/Bratislava'))
    expect(numbers(['2027-03-27T12:00:00+01:00', '2027-03-28T00:00:00+01:00', '2027-03-28T23:59:59+02:00', '2027-03-29T00:00:00+02:00']))
      .toEqual([113, 114, 114, 115])
    expect(numbers(['2027-10-30T23:59:59+02:00', '2027-10-31T00:00:00+02:00', '2027-10-31T23:59:59+01:00', '2027-11-01T00:00:00+01:00']))
      .toEqual([330, 331, 331, 332])
    // Every date of two years, in a zone with both changes, is the number after the one before.
    let previous = 0
    for (let day = 0; day < 730; day++) {
      const number = puzzleNumber(new Date(Date.UTC(2026, 11, 5 + day, 11)), 'Europe/Bratislava')
      expect(number).toBe(previous + 1)
      previous = number
    }
  })

  it('counts 29 February 2028 as a day of its own', () => {
    expect(numberOn({ year: 2028, month: 2, day: 28 })).toBe(451)
    expect(numberOn({ year: 2028, month: 2, day: 29 })).toBe(452)
    expect(numberOn({ year: 2028, month: 3, day: 1 })).toBe(453)
    expect(dateOf(452)).toBe('2028-02-29')
    expect(puzzleNumber(new Date('2028-02-29T12:00:00Z'), 'Pacific/Auckland')).toBe(453)
    expect(puzzleNumber(new Date('2028-02-29T12:00:00Z'), 'Pacific/Honolulu')).toBe(452)
  })

  it('reads the browser\'s own clock when no zone is given, and knows its next midnight', () => {
    const now = new Date(2027, 4, 17, 21, 40)
    expect(calendarDay(now)).toEqual({ year: 2027, month: 5, day: 17 })
    expect(nextBird(now)).toEqual(new Date(2027, 4, 18))
    expect(nextBird(new Date(2027, 11, 31, 23, 59, 59))).toEqual(new Date(2028, 0, 1))
  })

  // A clock before the first day shows No. 1, and so does the first day. The midnight between
  // them brings no new bird, so the countdown does not promise one: it runs to the first day's end.
  it('brings the next bird at the end of the first day for a clock that is before it', () => {
    const second = new Date(2026, 11, 6)
    expect(nextBird(new Date(2026, 11, 4, 23, 56))).toEqual(second)
    expect(nextBird(new Date(2026, 10, 20, 8))).toEqual(second)
    // On the first day itself, and from then on, it is the visitor's next midnight.
    expect(nextBird(new Date(2026, 11, 5, 0, 2))).toEqual(second)
    expect(nextBird(new Date(2026, 11, 6, 0, 0))).toEqual(new Date(2026, 11, 7))
    for (const now of [new Date(2026, 11, 4, 23, 56), new Date(2026, 11, 5, 12), new Date(2026, 11, 6, 12), new Date(2028, 1, 29, 12)])
      expect(puzzleNumber(nextBird(now))).toBe(puzzleNumber(now) + 1)
  })

  // The specs run in one time zone, often UTC, where the visitor's date and the UTC date are the
  // same and a day is always 24 hours. So the page's own path (no zone given) is asked with a
  // clock as a browser elsewhere has it: the moment is the true one, the date is the visitor's.
  it('goes by the date the visitor\'s clock shows, not by the UTC date or the time that has passed', () => {
    class ClockOf extends Date {
      constructor(moment: string, private date: [number, number, number]) {
        super(moment)
      }
      override getFullYear() {
        return this.date[0]
      }
      override getMonth() {
        return this.date[1] - 1
      }
      override getDate() {
        return this.date[2]
      }
    }
    // Auckland, half past midnight on 7 December: still the 6th in UTC.
    expect(puzzleNumber(new ClockOf('2026-12-06T11:30:00Z', [2026, 12, 7]))).toBe(3)
    // Honolulu, half past eleven at night on 6 December: already the 7th in UTC.
    expect(puzzleNumber(new ClockOf('2026-12-07T09:30:00Z', [2026, 12, 6]))).toBe(2)
    // Bratislava, ten past midnight after the day of 23 hours: the 115th date, less than 114 days after the first midnight.
    expect(puzzleNumber(new ClockOf('2027-03-28T22:10:00Z', [2027, 3, 29]))).toBe(115)
    // And half past midnight on the day of 25 hours: the 331st date, less than 330 days after it.
    expect(puzzleNumber(new ClockOf('2027-10-30T22:30:00Z', [2027, 10, 31]))).toBe(331)
  })
})

describe('daily schedule: which bird', () => {
  const pool = poolOf(birdCards)
  const picks = schedule(pool, Pinned.picks.length)

  it('picks from the birds of the base game and the four expansions: 557, no promo pack, no hummingbird', () => {
    expect(pool.length).toBe(557)
    expect(Pinned.birds).toBe(557)
    const sets = new Set(birdCards.filter(inPool).map(card => String(card.Set)))
    expect([...sets].sort()).toEqual(['americas', 'asia', 'core', 'european', 'oceania'])
    expect(birdCards.filter(card => !inPool(card)).length).toBe(150)
    expect(HummingbirdCards.some(card => inPool(card as never))).toBe(false)
    // The key is the scientific name, and no two birds share one.
    expect(new Set(pool.map(bird => bird.key)).size).toBe(557)
  })

  it('gives every bird of the pool a day before any has a second, and never the same bird within 30 days', () => {
    expect(new Set(picks.slice(0, 557)).size).toBe(557)
    expect(new Set(picks.slice(557, 1114)).size).toBe(557)
    const last = new Map<string, number>()
    picks.forEach((key, index) => {
      if (last.has(key)) expect(index - last.get(key)).toBeGreaterThan(30)
      last.set(key, index)
    })
  })

  // The visitor's expansion settings and language are not in it: the pick is made from the card
  // data alone, by the scientific name, so it is the same bird for everyone.
  it('does not depend on the order of the cards or on their ids', () => {
    const shuffled = [...birdCards].reverse().map((card, index) => ({ ...card, id: 5000 + index }))
    expect(schedule(poolOf(shuffled), 600)).toEqual(picks.slice(0, 600))
    expect(keyOfDay(pool, 40)).toBe(picks[39])
  })

  /**
   * THE PINS. `daily-schedule.pinned.json` holds a number for each of the first 1700 days, made
   * from the day's number and its bird's key. This fails when a change of the card data, or of the
   * schedule's code, gives any of those days another bird.
   *
   * If the day is one that visitors have seen, or one of the next 30, the change is wrong and must
   * not ship: yesterday's solved game would show another bird, and a bird could come twice in a
   * week. Put it right in `daily-schedule.ts` so that every such day keeps its bird: a renamed
   * scientific name goes into KNOWN_AS (new name to old), a bird added to the data goes into
   * ADDED_LATER with a first day more than 30 days after the data goes live. If a bird was taken
   * out of the data, its days need a decision by a person.
   *
   * If only later days moved (a bird came into ADDED_LATER), pin them again:
   * `node scripts/daily/pin-schedule.mjs`, which itself refuses to change a day up to 30 days from now.
   */
  it('gives every pinned day the bird it was pinned with', () => {
    const moved = picks.map((key, index) => pinOf(index + 1, key) === Pinned.picks[index] ? 0 : index + 1).filter(Boolean)
    const today = puzzleNumber(new Date())
    const shown = moved.filter(number => number <= today + 30)
    expect(shown).withContext(
      `Puzzles No. ${shown.slice(0, 10).join(', ')} have been shown or are within the next 30 days, and their bird has changed. `
      + 'See the comment above this spec in daily-schedule.spec.ts.').toEqual([])
    expect(moved.length).withContext(
      `${moved.length} later days, from No. ${moved[0]}, have another bird than they were pinned with. `
      + 'If that is meant, run: node scripts/daily/pin-schedule.mjs').toBe(0)
  })

  it('pins a day as a number and not as a name', () => {
    const text = JSON.stringify(Pinned)
    for (const card of birdCards)
      expect(text.includes(card['Scientific name'])).withContext(card['Scientific name']).toBe(false)
    expect(Pinned.picks.every(pin => Number.isInteger(pin))).toBe(true)
    expect(pinOf(1, picks[0])).not.toBe(pinOf(2, picks[0]))
  })

  // What KNOWN_AS and ADDED_LATER are for, shown on copies of the data.
  it('keeps a bird\'s days when its scientific name is corrected, through KNOWN_AS', () => {
    const old = picks[0]
    const renamed = birdCards.map(card => card['Scientific name'] === old ? { ...card, 'Scientific name': 'Corrected name' } : card)
    expect(schedule(poolOf(renamed), 600)).not.toEqual(picks.slice(0, 600))
    KNOWN_AS['Corrected name'] = old
    try {
      expect(scheduleKey({ 'Scientific name': 'Corrected name' })).toBe(old)
      expect(schedule(poolOf(renamed), 600)).toEqual(picks.slice(0, 600))
    } finally {
      delete KNOWN_AS['Corrected name']
    }
  })

  it('moves no earlier day when a bird is added with a first day, through ADDED_LATER', () => {
    const added = [...birdCards, { ...birdCards.find(inPool), 'Scientific name': 'Avis nova', 'Common name': 'New Bird' }]
    // Without a first day the new bird takes a place in the first round and days move.
    expect(schedule(poolOf(added), 600)).not.toEqual(picks.slice(0, 600))
    ADDED_LATER['Avis nova'] = dateOf(201)
    try {
      const later = schedule(poolOf(added), 1200)
      expect(later.slice(0, 200)).toEqual(picks.slice(0, 200))
      expect(later.indexOf('Avis nova')).toBeGreaterThanOrEqual(200)
      expect(later.includes('Avis nova')).toBe(true)
    } finally {
      delete ADDED_LATER['Avis nova']
    }
  })

  it('has no bird waiting in KNOWN_AS or ADDED_LATER that the data does not have', () => {
    const names = new Set(birdCards.map(card => card['Scientific name']))
    expect(names.size).toBe(birdCards.length)
    for (const name of [...Object.keys(KNOWN_AS), ...Object.keys(ADDED_LATER)])
      expect(names.has(name)).withContext(name).toBe(true)
    for (const date of Object.values(ADDED_LATER))
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
