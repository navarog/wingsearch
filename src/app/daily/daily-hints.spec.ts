import { BirdCard } from '../store/app.interfaces'
import { birdCards } from '../store/card-data'
import { hintsAfter } from './daily-game'
import Hints from './daily-hints.json'
import { hasSentence, sentenceOf } from './daily-hints'
import { KNOWN_AS, inPool, scheduleKey } from './daily-schedule'

// The sentence that is a day's first hint, as the page is handed it. The sentences themselves are
// a file that a script makes (scripts/daily/hints.mjs) and a data test holds to naming no bird
// (test/daily-hints.test.mjs); here: which bird has one, and which text a language is shown.
describe('the sentence that is the first hint', () => {
  const file = Hints as { hints: Record<string, string>, own: Record<string, string> }
  const pool = birdCards.filter(inPool)
  /** A card as a language file leaves it: with the language's own flavour text, or without one. */
  const inLanguage = (card: BirdCard, text?: string): BirdCard => (text
    ? { ...card, 'Flavor text': text, translated: ['Common name', 'Flavor text'] }
    : { ...card, translated: ['Common name'] }) as BirdCard
  /** The first bird of the pool whose sentence a language has as its own, by the file, and that language. */
  const [ownKey, ownCodes] = Object.entries(file.own)[0]
  const own = pool.find(card => card['Scientific name'] === ownKey)
  const code = ownCodes.split(' ')[0]

  it('is the file\'s for a bird that has one, and a bird without one has the two hints every bird had', () => {
    const withOne = pool.filter(hasSentence)
    const without = pool.filter(card => !hasSentence(card))
    expect(withOne.length).toBe(Object.keys(file.hints).length)
    expect(without.length).toBeGreaterThan(0)
    for (const card of withOne.slice(0, 40)) {
      expect(sentenceOf(card, 'en')).toEqual({ text: file.hints[card['Scientific name']], english: true })
      expect(hintsAfter(card)).toEqual([3, 3, 5])
    }
    for (const card of without.slice(0, 40)) {
      expect(sentenceOf(card, 'en')).toBeNull()
      expect(sentenceOf(inLanguage(card, 'Ein Satz.'), code)).toBeNull()
      expect(hintsAfter(card)).toEqual([3, 5])
    }
    // Only a bird that can be the day's has one: no promo-pack bird, which can only be guessed.
    expect(birdCards.filter(card => !inPool(card) && hasSentence(card))).toEqual([])
  })

  it('is the card\'s own flavour text in a language the file lists the bird for, and is not called English there', () => {
    expect(own).toBeDefined()
    const text = 'Dieser Vogel lebt in den Bergen.'
    expect(sentenceOf(inLanguage(own, `  ${text} `), code)).toEqual({ text, english: false })
  })

  it('is the English sentence, which says that it is English, wherever the language has no text of its own for it', () => {
    const english = { text: file.hints[ownKey], english: true }
    // The file lists the bird for the language and the card has no text in it: a language file that lacks the text.
    expect(sentenceOf(inLanguage(own), code)).toEqual(english)
    // The card has a text in a language the file does not list the bird for: the text holds a word of the bird's name there.
    expect(ownCodes.split(' ')).not.toContain('xx')
    expect(sentenceOf(inLanguage(own, 'Un texte.'), 'xx')).toEqual(english)
    // A language that sets no spaces between its words is listed for no bird.
    expect(Object.values(file.own).some(codes => codes.split(' ').includes('ja'))).toBe(false)
    expect(sentenceOf(inLanguage(own, '日本語の文。'), 'ja')).toEqual(english)
  })

  it('is found by the name the card has today, also for a bird the schedule knows by an older name', () => {
    // The script writes the file by the card's scientific name. The schedule keeps an older name for a bird whose
    // name was corrected, so that its days stay its own; asked by that older name, the file would have no sentence
    // for the bird, and running the script again would not give it one.
    const name = own['Scientific name']
    expect(scheduleKey(own)).toBe(name)
    KNOWN_AS[name] = 'Avis prior'
    try {
      expect(scheduleKey(own)).toBe('Avis prior')
      expect(hasSentence(own)).toBe(true)
      expect(sentenceOf(own, 'en')).toEqual({ text: file.hints[name], english: true })
      const text = 'Dieser Vogel lebt in den Bergen.'
      expect(sentenceOf(inLanguage(own, text), code)).toEqual({ text, english: false })
      expect(hintsAfter(own)).toEqual([3, 3, 5])
    } finally {
      delete KNOWN_AS[name]
    }
  })
})
