import { BirdCard, BonusCard, englishOnly } from './app.interfaces'
import { initialState } from './app.reducer'
import { englishText, withEnglish } from './english-card'

// What a card says in English, and a card with its texts that are not a printed edition's in
// English: what "Show the English text" in the note on such texts draws.
describe('a card\'s English texts', () => {
  const birds = initialState.birdCards as BirdCard[]
  const cuckoo = birds.find(card => card['Common name'] === 'Common Cuckoo')
  const hummingbird = birds.find(card => card.CardType === 'Hummingbird')
  const behaviorist = (initialState.bonusCards as BonusCard[]).find(card => card['Bonus card'] === 'Behaviorist')

  it('are the card data\'s, for a bird, a hummingbird and a bonus card, by the card\'s id', () => {
    expect(englishText(cuckoo.id, 'Common name')).toBe('Common Cuckoo')
    expect(englishText(cuckoo.id, 'Note')).toBe(cuckoo.Note)
    expect(englishText(hummingbird.id, 'Common name')).toBe(hummingbird['Common name'])
    expect(englishText(behaviorist.id, 'Bonus card')).toBe('Behaviorist')
    expect(englishText(behaviorist.id, 'Condition')).toBe(behaviorist.Condition)
  })

  it('are nothing for a card or a text there is none of', () => {
    expect(englishText(-1, 'Common name')).toBe('')
    expect(englishText(cuckoo.id, 'No such text')).toBe('')
  })

  const german = {
    ...cuckoo,
    'Common name': 'Kuckuck',
    'Power text': 'Nutzt ein Mitspieler die Aktion „Eier legen“ …',
    'Flavor text': 'Die Eier dieser Brutparasiten …',
    Note: '[star]-Nester zählen für diesen Vogel als [bowl] und [ground].',
    translated: ['Common name', 'Power text', 'Flavor text', 'Note'],
    m: ['Flavor text', 'Note'],
  } as BirdCard

  it('take the place of the texts that are not printed, and of no other', () => {
    const shown = withEnglish(german)
    expect(shown['Flavor text']).toBe(cuckoo['Flavor text'])
    expect(shown.Note).toBe(cuckoo.Note)
    // The printed texts stay.
    expect(shown['Common name']).toBe('Kuckuck')
    expect(shown['Power text']).toBe(german['Power text'])
    expect(shown.id).toBe(german.id)
  })

  it('are said to be English by whatever draws the card, as a text the language never had is', () => {
    const shown = withEnglish(german)
    expect(englishOnly(shown, 'Flavor text')).toBeTrue()
    expect(englishOnly(shown, 'Note')).toBeTrue()
    expect(englishOnly(shown, 'Common name')).toBeFalse()
    expect(englishOnly(shown, 'Power text')).toBeFalse()
    // The card itself is left as it was.
    expect(german.translated).toEqual(['Common name', 'Power text', 'Flavor text', 'Note'])
    expect(german.Note).toContain('zählen')
  })

  it('leave a card that is printed throughout as it is, the same object', () => {
    const printed: BirdCard = { ...german, m: undefined }
    expect(withEnglish(printed)).toBe(printed)
    expect(withEnglish(cuckoo)).toBe(cuckoo)
  })

  it('take the place of a bonus card\'s texts by the card\'s own names for them', () => {
    const card: BonusCard = {
      ...behaviorist, 'Bonus card': 'Verhaltensforscher', Condition: 'Für jede Spalte …',
      translated: ['Bonus card', 'Condition'], m: ['Condition'],
    }
    const shown = withEnglish(card)
    expect(shown.Condition).toBe(behaviorist.Condition)
    expect(shown['Bonus card']).toBe('Verhaltensforscher')
    expect(shown.translated).toEqual(['Bonus card'])
  })
})
