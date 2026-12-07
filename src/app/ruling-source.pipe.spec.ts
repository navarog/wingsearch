import { birdCards, generalRulings } from './store/card-data'
import BonusCardsJson from '../assets/data/bonus.json'
import HummingbirdCardsJson from '../assets/data/hummingbirds.json'
import { isAddress, rulingSite, rulingSourceName } from './ruling-source.pipe'

// The source links in the rulings show only an icon, so this name is all a screen reader says
// about them. A site added to rulings.tsv that SITES does not know would be read out as a bare
// host name; this fails first, so the new site gets a proper name.
describe('rulingSourceName', () => {
  it('names the sites rulings are published on', () => {
    expect(rulingSourceName('https://stonemaiergames.com/games/wingspan/faq/')).toBe('Ruling source: Stonemaier Games')
    expect(rulingSourceName('https://europe.stonemaiergames.com/x')).toBe('Ruling source: Stonemaier Games')
    expect(rulingSourceName('https://www.boardgamegeek.com/thread/1')).toBe('Ruling source: BoardGameGeek')
    expect(rulingSourceName('https://www.facebook.com/groups/wingspan/')).toBe('Ruling source: Facebook')
    expect(rulingSourceName('https://discord.com/channels/1')).toBe('Ruling source: Discord')
  })

  it('uses a source that is not a web page as it is', () => {
    expect(rulingSourceName('Oceania Expansion rulebook')).toBe('Ruling source: Oceania Expansion rulebook')
  })

  it('knows every site the card data cites', () => {
    const cards = [...birdCards, ...HummingbirdCardsJson, ...BonusCardsJson] as { rulings?: { source: string }[] }[]
    const rulings = cards.flatMap(card => card.rulings ?? [])
    const hosts = new Set([...rulings, ...generalRulings].map(ruling => ruling.source)
      .filter(source => /^https?:\/\//.test(source))
      .filter(source => !/^Ruling source: (Stonemaier Games|BoardGameGeek|Facebook|Discord)$/.test(rulingSourceName(source)))
      .map(source => new URL(source).hostname))
    expect([...hosts]).toEqual([])
  })

  // The note beside a ruling shows the same name as the words of its link, or as plain text for
  // a source that is a document.
  it('gives the note the site of a link and the name of a document', () => {
    expect(rulingSite('https://www.boardgamegeek.com/thread/1')).toBe('BoardGameGeek')
    expect(rulingSite('https://stonemaiergames.com/games/wingspan/faq/#comment-1')).toBe('Stonemaier Games')
    expect(rulingSite('Oceania Expansion rulebook')).toBe('Oceania Expansion rulebook')
    expect(isAddress('https://discord.com/channels/1')).toBe(true)
    expect(isAddress('http://example.org/')).toBe(true)
    expect(isAddress('Card update pack.')).toBe(false)
    expect(isAddress('see https://example.org/')).toBe(false)
  })
})
