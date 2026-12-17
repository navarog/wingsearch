import { birdCards } from '../store/card-data'
import { answerOf, gameOf, guessable, hintsAfter, withGiveUp, withGuess, withHint as withHintOf, HINT_AFTER } from './daily-game'
import { hasSentence } from './daily-hints'
import {
  Progress, STORAGE_KEY, emptyProgress, guessMark, hasPlayed, isNewcomer, openProgressStore, parseProgress, serializeProgress, statsOf,
  withSeen,
} from './daily-progress'
import { scheduleKey } from './daily-schedule'

const named = (name: string) => birdCards.find(card => card['Common name'] === name)

/** Plays puzzle `number`: the given wrong guesses, then the day's bird when `win`. */
function play(progress: Progress, number: number, wrong: number, win: boolean): Progress {
  const answer = answerOf(birdCards, number)
  const others = birdCards.filter(card => scheduleKey(card) !== scheduleKey(answer))
  for (let i = 0; i < wrong; i++) progress = withGuess(progress, number, others[i], answer)
  return win ? withGuess(progress, number, answer, answer) : progress
}

/** The progress after the next hint of puzzle `number` is shown, if one may be. */
const withHint = (progress: Progress, number: number) => withHintOf(progress, number, answerOf(birdCards, number))

describe('daily game', () => {
  // A stored guess is a hash of the bird's scientific name, and a game is read back by it. Two
  // birds with one hash would be one bird in a stored game; a change of the data that brings
  // such a pair says so here.
  it('stores every bird that can be guessed under a hash of its own', () => {
    const birds = guessable(birdCards)
    expect(birds.length).toBe(707)
    expect(new Set(birds.map(bird => guessMark(scheduleKey(bird)))).size).toBe(birds.length)
  })

  it('is won by guessing the day\'s bird, and takes no guess after that', () => {
    const answer = answerOf(birdCards, 3)
    let progress = play(emptyProgress(), 3, 2, true)
    let game = gameOf(progress, 3, birdCards)
    expect(game.result).toBe('won')
    expect(game.guesses.length).toBe(3)
    expect(game.guesses[2]).toBe(answer)
    expect(game.rows.length).toBe(3)
    expect(game.left).toBe(5)
    const after = withGuess(progress, 3, named('Osprey'), answer)
    expect(after).toBe(progress)
    progress = withGiveUp(progress, 3)
    game = gameOf(progress, 3, birdCards)
    expect(game.result).toBe('won')
  })

  it('is lost at the eighth wrong guess', () => {
    const game = gameOf(play(emptyProgress(), 3, 8, false), 3, birdCards)
    expect(game.result).toBe('lost')
    expect(game.left).toBe(0)
    expect(gameOf(play(emptyProgress(), 3, 7, false), 3, birdCards).result).toBeUndefined()
    expect(gameOf(play(emptyProgress(), 3, 7, true), 3, birdCards).result).toBe('won')
  })

  it('counts a bird once, however often it is guessed', () => {
    const answer = answerOf(birdCards, 3)
    const wrong = birdCards.find(card => card !== answer)
    const once = withGuess(emptyProgress(), 3, wrong, answer)
    expect(withGuess(once, 3, wrong, answer)).toBe(once)
  })

  it('can be given up while it is open, and only then', () => {
    const open = play(emptyProgress(), 3, 2, false)
    expect(gameOf(withGiveUp(open, 3), 3, birdCards).result).toBe('gave')
    expect(gameOf(withGiveUp(open, 3), 3, birdCards).guesses.length).toBe(2)
    const lost = play(emptyProgress(), 3, 8, false)
    expect(withGiveUp(lost, 3)).toBe(lost)
  })

  // The first hint is a sentence about the bird, where the bird has one; the set and the letter
  // come after it, where they were while they were the only two: after three guesses and after five.
  it('offers the sentence and the set after three guesses and the letter after five, and shows none unasked', () => {
    expect(HINT_AFTER).toEqual([3, 3, 5])
    expect(hasSentence(answerOf(birdCards, 3))).toBe(true)
    expect(hintsAfter(answerOf(birdCards, 3))).toEqual([3, 3, 5])
    const offered = (wrong: number) => gameOf(play(emptyProgress(), 3, wrong, false), 3, birdCards).hintsOffered
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(offered)).toEqual([0, 0, 0, 2, 2, 3, 3, 3])
    let progress = play(emptyProgress(), 3, 2, false)
    expect(withHint(progress, 3)).toBe(progress)
    progress = withHint(play(emptyProgress(), 3, 3, false), 3)
    expect(gameOf(progress, 3, birdCards).hints).toBe(1)
    progress = withHint(progress, 3)
    expect(gameOf(progress, 3, birdCards).hints).toBe(2)
    expect(withHint(progress, 3)).toBe(progress)
    progress = withHint(play(progress, 3, 5, false), 3)
    expect(gameOf(progress, 3, birdCards).hints).toBe(3)
    expect(withHint(progress, 3)).toBe(progress)
  })

  it('offers a bird without a sentence the first hint after three guesses and the second after five, and shows none unasked', () => {
    // The first day whose bird has no sentence in the hints' file: its hints are the set and the letter alone.
    const number = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(day => !hasSentence(answerOf(birdCards, day)))
    expect(hintsAfter(answerOf(birdCards, number))).toEqual([3, 5])
    const offered = (wrong: number) => gameOf(play(emptyProgress(), number, wrong, false), number, birdCards).hintsOffered
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(offered)).toEqual([0, 0, 0, 1, 1, 2, 2, 2])
    let progress = play(emptyProgress(), number, 2, false)
    expect(withHint(progress, number)).toBe(progress)
    progress = withHint(play(emptyProgress(), number, 3, false), number)
    expect(gameOf(progress, number, birdCards).hints).toBe(1)
    expect(withHint(progress, number)).toBe(progress)
    progress = withHint(play(progress, number, 5, false), number)
    expect(gameOf(progress, number, birdCards).hints).toBe(2)
    expect(withHint(progress, number)).toBe(progress)
  })

  it('leaves the other days alone', () => {
    const progress = play(play(emptyProgress(), 3, 1, true), 4, 2, false)
    expect(gameOf(progress, 3, birdCards).result).toBe('won')
    expect(gameOf(progress, 4, birdCards).guesses.length).toBe(2)
    expect(gameOf(progress, 5, birdCards).guesses).toEqual([])
  })

  it('counts as played once a guess was made, and not for a day that was only opened', () => {
    // A day that holds nothing, which is what a record from before December 2026 leaves of a day
    // whose puzzle was opened and not played (it held only the mark of what had been sent).
    const opened = parseProgress('{"v":1,"days":{"3":{"e":1}}}')
    expect(opened).toEqual({ v: 1, days: { 3: {} } })
    expect(hasPlayed(opened)).toBe(false)
    expect(hasPlayed(play(opened, 3, 1, false))).toBe(true)
  })
})

describe('daily results and streak', () => {
  const wins = (numbers: number[]) => numbers.reduce((progress, number) => play(progress, number, 1, true), emptyProgress())

  it('counts played, won, the streak and the guesses each win took', () => {
    let progress = wins([1, 2, 3])
    progress = play(progress, 4, 8, false)
    progress = play(progress, 5, 0, true)
    expect(statsOf(progress, 5)).toEqual({ played: 5, won: 4, streak: 1, best: 3, spread: [1, 3, 0, 0, 0, 0, 0, 0] })
  })

  it('keeps the streak through today until today\'s puzzle is played, and ends it after a missed day', () => {
    const progress = wins([10, 11, 12])
    expect(statsOf(progress, 12).streak).toBe(3)
    expect(statsOf(progress, 13).streak).toBe(3)
    expect(statsOf(progress, 14).streak).toBe(0)
    expect(statsOf(progress, 14).best).toBe(3)
    expect(statsOf(wins([10, 12]), 12).streak).toBe(1)
    expect(statsOf(withGiveUp(play(wins([10, 11]), 12, 1, false), 12), 12).streak).toBe(0)
  })

  // A clock set back a day shows yesterday's puzzle again, already solved. Nothing can be
  // guessed on it, so the same day cannot be won twice and the streak cannot be credited twice.
  it('does not credit a day twice when the clock jumps back', () => {
    const progress = wins([20, 21])
    expect(statsOf(progress, 21)).toEqual(jasmine.objectContaining({ played: 2, won: 2, streak: 2, best: 2 }))
    // The clock now says it is the day of No. 20 again.
    const again = play(progress, 20, 1, true)
    expect(again).toBe(progress)
    expect(gameOf(again, 20, birdCards).result).toBe('won')
    expect(statsOf(again, 20)).toEqual(jasmine.objectContaining({ played: 2, won: 2, best: 2 }))
    // And forward again: still two days, a streak of two.
    expect(statsOf(play(again, 21, 0, true), 21)).toEqual(jasmine.objectContaining({ played: 2, won: 2, streak: 2, best: 2 }))
    // A clock set a year back finds no game to play twice either, and breaks nothing.
    expect(statsOf(progress, 1).played).toBe(2)
  })
})

describe('daily storage', () => {
  it('is one readable entry, and the day\'s bird is not in it as a name or an id', () => {
    const answer = answerOf(birdCards, 30)
    const text = serializeProgress(play(emptyProgress(), 30, 2, true), 30)
    const stored = JSON.parse(text)
    expect(Object.keys(stored)).toEqual(['v', 'days'])
    expect(stored.days[30].r).toBe('won')
    expect(stored.days[30].g.length).toBe(3)
    expect(stored.days[30].g[2]).toBe(guessMark(scheduleKey(answer)))
    for (const card of birdCards.filter(bird => text.includes(bird['Common name']) || text.includes(bird['Scientific name'])))
      fail(`the stored game names ${card['Common name']}`)
    expect(stored.days[30].g.includes(answer.id)).toBe(false)
    // While the game is open, nothing of the day's bird is in it at all: only the guesses made.
    const open = serializeProgress(play(emptyProgress(), 30, 2, false), 30)
    expect(open.includes(String(guessMark(scheduleKey(answer))))).toBe(false)
  })

  it('comes back as it was stored', () => {
    const progress = withHint(play(emptyProgress(), 30, 3, false), 30)
    expect(parseProgress(serializeProgress(progress, 30))).toEqual(progress)
    const game = gameOf(parseProgress(serializeProgress(progress, 30)), 30, birdCards)
    expect(game.guesses.length).toBe(3)
    expect(game.hints).toBe(1)
  })

  // Until December 2026 a day could hold `e`, the events of its puzzle that Google Analytics had
  // been sent. The field is read past, so an entry that has it is written without it at its next save.
  it('reads a record that still says what a puzzle once sent, and writes it without', () => {
    const old = '{"v":1,"days":{"28":{"c":3,"r":"won","e":47},"30":{"g":[5,6],"h":1,"e":7}}}'
    const progress = parseProgress(old)
    expect(progress).toEqual({ v: 1, days: { 28: { c: 3, r: 'won' }, 30: { g: [5, 6], h: 1 } } })
    const text = serializeProgress(play(progress, 30, 0, true), 30)
    expect(text).not.toContain('"e"')
    const stored = JSON.parse(text)
    expect(stored.days[28]).toEqual({ c: 3, r: 'won' })
    expect(stored.days[30].g.length).toBe(3)
    expect(stored.days[30].h).toBe(1)
    expect(stored.days[30].r).toBe('won')
    for (const day of Object.values<object>(stored.days))
      expect(Object.keys(day).filter(key => !['g', 'c', 'r', 'h'].includes(key))).toEqual([])
  })

  it('keeps only the count of the guesses of days gone by', () => {
    const progress = play(play(emptyProgress(), 30, 2, true), 33, 1, false)
    const stored = JSON.parse(serializeProgress(progress, 33))
    expect(stored.days[30]).toEqual({ c: 3, r: 'won' })
    expect(stored.days[33].g.length).toBe(1)
    expect(statsOf(parseProgress(JSON.stringify(stored)), 33).spread[2]).toBe(1)
  })

  it('starts empty from anything that is not its own', () => {
    for (const text of [null, '', 'x', '[]', '{"v":2,"days":{}}', '{"v":1}', '{"v":1,"days":null}'])
      expect(parseProgress(text)).toEqual(emptyProgress())
    expect(parseProgress('{"v":1,"days":{"0":{"r":"won"},"x":{"r":"won"},"7":{"r":"no","g":["a",5,6.5],"h":-1,"e":"1"}}}'))
      .toEqual({ v: 1, days: { 7: { g: [5] } } })
  })

  function storage(): Storage {
    const items = new Map<string, string>()
    return {
      getItem: key => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, String(value)),
      removeItem: key => void items.delete(key),
      clear: () => items.clear(),
      key: () => null,
      get length() {
        return items.size
      },
    }
  }

  it('reads and writes the browser\'s storage under one key, and clears it', () => {
    const area = storage()
    const store = openProgressStore(() => area)
    expect(store.kept).toBe(true)
    expect(area.length).toBe(0)
    const progress = play(emptyProgress(), 30, 1, true)
    store.save(progress, 30)
    expect(area.length).toBe(1)
    // The name is what a visitor's results are found by: under another name every streak starts again.
    expect(STORAGE_KEY).toBe('wingsearch.daily')
    expect(area.getItem(STORAGE_KEY)).toBe(serializeProgress(progress, 30))
    expect(openProgressStore(() => area).load()).toEqual(progress)
    store.clear()
    expect(area.length).toBe(0)
    expect(store.load()).toEqual(emptyProgress())
  })

  // Storage refused: the property itself throws (cookies blocked for the site), or every write
  // does (some private windows, a full disk). The game goes on in memory and says so.
  it('plays on in memory when the browser refuses storage', () => {
    const refusals: (() => Storage)[] = [
      () => { throw new DOMException('denied', 'SecurityError') },
      () => undefined,
      () => ({ ...storage(), setItem: () => { throw new DOMException('full', 'QuotaExceededError') } }),
    ]
    for (const refusal of refusals) {
      const store = openProgressStore(refusal)
      expect(store.kept).toBe(false)
      expect(store.load()).toEqual(emptyProgress())
      const progress = play(emptyProgress(), 30, 1, true)
      store.save(progress, 30)
      expect(store.load()).toEqual(progress)
      store.clear()
      expect(store.load()).toEqual(emptyProgress())
    }
  })

  it('goes on in memory when storage is taken away while the page is open', () => {
    const area = storage()
    const store = openProgressStore(() => area)
    area.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
    const progress = play(emptyProgress(), 30, 1, true)
    store.save(progress, 30)
    expect(store.kept).toBe(false)
    expect(store.load()).toEqual(progress)
  })
})

// The sheet that says how to play opens by itself until it has been closed once in a browser. What
// says that it was closed is `seen`, a part of the one entry the browser keeps for the puzzle.
describe('the mark that "How to play" was closed', () => {
  it('is read and written with the entry: v stays 1, the days are as they were, and an entry without it is written as before', () => {
    expect(serializeProgress(emptyProgress(), 30)).toBe('{"v":1,"days":{}}')
    expect(serializeProgress(withSeen(emptyProgress()), 30)).toBe('{"v":1,"days":{},"seen":true}')
    const game = withHint(play(play(emptyProgress(), 26, 2, true), 30, 3, false), 30)
    const without = serializeProgress(game, 30)
    const withIt = serializeProgress(withSeen(game), 30)
    expect(Object.keys(JSON.parse(without))).toEqual(['v', 'days'])
    expect(Object.keys(JSON.parse(withIt))).toEqual(['v', 'days', 'seen'])
    // The same text but for the mark at its end: the days are written as they are.
    expect(withIt).toBe(without.replace(/\}$/, ',"seen":true}'))
    expect(JSON.parse(withIt).v).toBe(1)
    expect(parseProgress(withIt)).toEqual({ ...parseProgress(without), seen: true })
    expect('seen' in parseProgress(without)).toBe(false)
    // And it comes back as it was stored (a day gone by is written with its fields in another order, and holds the same).
    expect(JSON.parse(serializeProgress(parseProgress(withIt), 30))).toEqual(JSON.parse(withIt))
    expect(JSON.parse(serializeProgress(parseProgress(without), 30))).toEqual(JSON.parse(without))
    const today = '{"v":1,"days":{"30":{"g":[5]}},"seen":true}'
    expect(serializeProgress(parseProgress(today), 30)).toBe(today)
  })

  it('is a mark only as true: anything of another kind under its name is none', () => {
    for (const other of ['1', '0', '"true"', '"yes"', 'false', 'null', '{}', '[]', '[true]']) {
      const read = parseProgress(`{"v":1,"days":{"30":{"g":[5]}},"seen":${other}}`)
      expect(read).withContext(other).toEqual({ v: 1, days: { 30: { g: [5] } } })
      expect('seen' in read).withContext(other).toBe(false)
      expect(isNewcomer(parseProgress(`{"v":1,"days":{},"seen":${other}}`))).withContext(other).toBe(true)
    }
    expect(parseProgress('{"v":1,"days":{},"seen":true}')).toEqual({ v: 1, days: {}, seen: true })
    // An entry that is not this module's own is an empty start, whatever it says of the sheet.
    expect(parseProgress('{"v":2,"days":{},"seen":true}')).toEqual(emptyProgress())
    expect(parseProgress('{"seen":true}')).toEqual(emptyProgress())
  })

  it('makes a newcomer of nobody who has closed the sheet, and of nobody whose browser keeps a game', () => {
    expect(isNewcomer(emptyProgress())).toBe(true)
    expect(isNewcomer(withSeen(emptyProgress()))).toBe(false)
    // A game from before there was a mark: one guess is enough, of today or of a day gone by.
    expect(isNewcomer(play(emptyProgress(), 30, 1, false))).toBe(false)
    expect(isNewcomer(parseProgress('{"v":1,"days":{"3":{"c":3,"r":"won"}}}'))).toBe(false)
    expect(isNewcomer(withSeen(play(emptyProgress(), 30, 1, false)))).toBe(false)
    // A day that was opened and not played is no game.
    expect(isNewcomer(parseProgress('{"v":1,"days":{"3":{}}}'))).toBe(true)
    expect(isNewcomer(parseProgress('{"v":1,"days":{"3":{}},"seen":true}'))).toBe(false)
    // Saying it twice changes nothing, and saying it once changes nothing else.
    const seen = withSeen(play(emptyProgress(), 30, 1, false))
    expect(withSeen(seen)).toBe(seen)
    expect(seen.days).toEqual(play(emptyProgress(), 30, 1, false).days)
    expect(hasPlayed(withSeen(emptyProgress()))).toBe(false)
  })

  it('stays through a guess, a hint and a game given up, and goes with the entry when it is cleared', () => {
    const answer = answerOf(birdCards, 30)
    let progress = play(withSeen(emptyProgress()), 30, 3, false)
    expect(progress.seen).toBe(true)
    progress = withHint(progress, 30)
    expect(progress.seen).toBe(true)
    expect(withGiveUp(progress, 30).seen).toBe(true)
    expect(withGuess(progress, 30, answer, answer).seen).toBe(true)
    expect(statsOf(withGuess(progress, 30, answer, answer), 30).played).toBe(1)

    const items = new Map<string, string>()
    const area = {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, String(value)),
      removeItem: (key: string) => void items.delete(key),
    } as Storage
    const store = openProgressStore(() => area)
    store.save(withSeen(emptyProgress()), 30)
    // One entry, under the one name: the mark has no key of its own.
    expect([...items.keys()]).toEqual([STORAGE_KEY])
    expect(items.get(STORAGE_KEY)).toBe('{"v":1,"days":{},"seen":true}')
    expect(isNewcomer(openProgressStore(() => area).load())).toBe(false)
    store.clear()
    expect([...items.keys()]).toEqual([])
    expect(store.load()).toEqual(emptyProgress())
    expect(isNewcomer(openProgressStore(() => area).load())).toBe(true)
  })

  // Where the browser refuses storage the mark is the page's own memory, like the game.
  it('is kept in memory where the browser refuses storage, for as long as that store lasts', () => {
    const store = openProgressStore(() => { throw new DOMException('denied', 'SecurityError') })
    expect(store.kept).toBe(false)
    store.save(withSeen(emptyProgress()), 30)
    expect(store.load()).toEqual({ v: 1, days: {}, seen: true })
    expect(openProgressStore(() => { throw new DOMException('denied', 'SecurityError') }).load()).toEqual(emptyProgress())
  })
})
