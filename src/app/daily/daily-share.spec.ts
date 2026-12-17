import { birdCards } from '../store/card-data'
import { compare, valuesOf } from './daily-clues'
import { answerOf } from './daily-game'
import { inPool } from './daily-schedule'
import { DAILY_URL, shareText } from './daily-share'

describe('daily share text', () => {
  const row = (guess: string, answer: string) =>
    compare(valuesOf(birdCards.find(c => c['Common name'] === guess)), valuesOf(birdCards.find(c => c['Common name'] === answer)))

  it('is the puzzle\'s name with its number and the count, a line of squares for each guess and the page\'s address', () => {
    const rows = [row('Mallard', 'Osprey'), row('Bald Eagle', 'Osprey'), row('Osprey', 'Osprey')]
    expect(shareText({ number: 12, rows, result: 'won', hints: 0 })).toBe([
      'Birdle #12 3/8',
      '🟩⬛⬛⬛⬛⬛🟩',
      '🟩🟨🟩⬛⬛🟨⬛',
      '🟩🟩🟩🟩🟩🟩🟩',
      'https://navarog.github.io/wingsearch/birdle',
    ].join('\n'))
  })

  it('says X for a game that was not won, and how many hints were shown', () => {
    const rows = [row('Mallard', 'Osprey')]
    expect(shareText({ number: 7, rows, result: 'lost', hints: 0 }).split('\n')[0]).toBe('Birdle #7 X/8')
    expect(shareText({ number: 7, rows, result: 'gave', hints: 1 }).split('\n').slice(-2)).toEqual(['💡 1 hint', DAILY_URL])
    expect(shareText({ number: 7, rows: [], result: 'gave', hints: 2 }).split('\n')).toEqual(
      ['Birdle #7 X/8', '💡 2 hints', DAILY_URL])
    // Three hints since the first is a sentence about the bird: the text says how many, never which.
    expect(shareText({ number: 7, rows: [], result: 'gave', hints: 3 }).split('\n')).toEqual(
      ['Birdle #7 X/8', '💡 3 hints', DAILY_URL])
  })

  // The whole pool: for every bird that can be the day's, a game of three guesses that ends on it.
  // The text never holds a letter or a figure that is not in the first line or the address, so no
  // name and no value of a clue can be in it.
  it('holds no bird\'s name and no value of a clue, whichever bird is the day\'s', () => {
    const pool = birdCards.filter(inPool)
    const names = birdCards.flatMap(card => [card['Common name'], card['Scientific name']])
    pool.forEach((answer, index) => {
      const guesses = [pool[(index + 191) % pool.length], pool[(index + 367) % pool.length], answer]
      const rows = guesses.map(guess => compare(valuesOf(guess), valuesOf(answer)))
      const text = shareText({ number: index + 1, rows, result: 'won', hints: index % 4 })
      const lines = text.split('\n')
      expect(lines[0]).toBe(`Birdle #${index + 1} 3/8`)
      expect(lines[lines.length - 1]).toBe(DAILY_URL)
      for (const line of lines.slice(1, -1))
        expect(line).toMatch(/^(?:[🟩🟨⬛]{7}|💡 [123] hints?)$/u)
      const found = names.find(name => text.includes(name))
      expect(found).withContext(`the text names ${found}`).toBeUndefined()
    })
    expect(pool.length).toBe(557)
    // The address is the page's own and carries nothing: no query string, no number, no bird.
    expect(DAILY_URL).toBe('https://navarog.github.io/wingsearch/birdle')
    expect(answerOf(birdCards, 1)).toBeDefined()
  })
})
