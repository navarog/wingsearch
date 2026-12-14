import { DEFAULT_ASSET_PACK, PLATES, SILHOUETTES, cardArtUrl, displayFor, hasPlate, showsPlate } from './asset-packs'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { initialState } from './app.reducer'

const idOf = (name: string): number => initialState.birdCards.find(card => card['Common name'] === name).id

describe('asset packs', () => {
  // American Robin has a historical plate and a hand-drawn card; Abbott's Booby has neither.
  const robin = idOf('American Robin')
  const booby = idOf('Abbott\'s Booby')

  it('is on the historical plates for a visitor who has chosen nothing', () => {
    expect(DEFAULT_ASSET_PACK).toBe(PLATES)
    expect(initialState.assetPack).toBe(PLATES)
  })

  // A visitor with nothing stored: the plate on a card that has one, the silhouette on a card that
  // has none, for a bird and for a hummingbird. `birdCards` holds both kinds.
  describe('for a visitor with nothing stored', () => {
    const chosen = displayFor('')
    // Amethyst Woodstar has a plate; the Short-Tailed Woodstar has none.
    const woodstar = idOf('Amethyst Woodstar')
    const shortTailed = idOf('Short-Tailed Woodstar')

    it('paints a bird that has a plate with its plate, and says that it shows one', () => {
      expect(cardArtUrl(chosen, robin)).toBe(`assets/cards/birds-plates/${robin}.webp`)
      expect(showsPlate(chosen, robin)).toBe(true)
    })

    it('keeps the silhouette on a bird that has no plate, and names no file of the plates for it', () => {
      expect(hasPlate(booby)).toBe(false)
      expect(cardArtUrl(chosen, booby)).toBe(`assets/cards/birds/${booby}.webp`)
      expect(showsPlate(chosen, booby)).toBe(false)
    })

    it('does the same for a hummingbird with a plate and for one without', () => {
      expect(initialState.birdCards.find(card => card.id === woodstar).CardType).toBe('Hummingbird')
      expect(initialState.birdCards.find(card => card.id === shortTailed).CardType).toBe('Hummingbird')
      expect(hasPlate(woodstar)).toBe(true)
      expect(hasPlate(shortTailed)).toBe(false)
      expect(cardArtUrl(chosen, woodstar)).toBe(`assets/cards/birds-plates/${woodstar}.webp`)
      expect(cardArtUrl(chosen, shortTailed)).toBe(`assets/cards/birds/${shortTailed}.webp`)
      expect([showsPlate(chosen, woodstar), showsPlate(chosen, shortTailed)]).toEqual([true, false])
    })

    // Every card, both ways round: a plate's file is named for exactly the cards the pack lists.
    it('names a file of the plates for exactly the cards that have a plate', () => {
      const cards = initialState.birdCards
      const painted = cards.filter(card => cardArtUrl(chosen, card.id).includes('birds-plates'))

      expect(painted.map(card => card.id)).toEqual(cards.filter(card => hasPlate(card.id)).map(card => card.id))
      expect(painted.length).toBe(Object.keys(ExtraAssets.plates).length)
      expect(painted.length).toBeLessThan(cards.length)
      for (const card of cards.filter(other => !hasPlate(other.id)))
        expect(cardArtUrl(chosen, card.id)).toBe(`assets/cards/birds/${card.id}.webp`)
    })
  })

  // What the store starts with for each thing a visitor can have stored.
  describe('the display a stored choice asks for', () => {
    it('is the plates where nothing is stored', () => {
      for (const nothing of ['', undefined, null])
        expect(displayFor(nothing)).toBe(PLATES)
    })

    it('is the stored choice where the site has that display: the silhouettes, Robbie\'s birds, the plates', () => {
      expect(displayFor(SILHOUETTES)).toBe(SILHOUETTES)
      expect(displayFor('robbie')).toBe('robbie')
      expect(displayFor(PLATES)).toBe(PLATES)
    })

    it('is what a visitor who never chose sees where the stored choice is a pack the site does not have', () => {
      for (const gone of ['diffusion', 'no such pack', 'constructor', 'toString', 'Silhouette', ' plates'])
        expect(displayFor(gone)).withContext(gone).toBe(DEFAULT_ASSET_PACK)
    })
  })

  it('paints the chosen pack\'s picture on a card the pack covers', () => {
    expect(cardArtUrl(PLATES, robin)).toBe(`assets/cards/birds-plates/${robin}.webp`)
    expect(cardArtUrl('robbie', robin)).toBe(`assets/cards/birds-robbie/${robin}.webp`)
  })

  it('keeps the silhouette on a card the pack does not cover', () => {
    expect(ExtraAssets.plates[booby]).toBeUndefined()
    expect(cardArtUrl(PLATES, booby)).toBe(`assets/cards/birds/${booby}.webp`)
  })

  // The request count with the silhouettes or another pack chosen: a pack's file is only ever named for the chosen pack.
  it('names no plate file for any card while another pack is chosen', () => {
    const ids = initialState.birdCards.map(card => card.id)
    for (const pack of [SILHOUETTES, 'robbie', 'no such pack'])
      expect(ids.map(id => cardArtUrl(pack, id)).filter(url => url.includes('birds-plates'))).toEqual([])
    expect(ids.map(id => cardArtUrl(SILHOUETTES, id)).every(url => /^assets\/cards\/birds\/\d+\.webp$/.test(url))).toBe(true)
  })

  it('knows which cards the plates cover, whatever pack is chosen', () => {
    expect(hasPlate(robin)).toBe(true)
    expect(hasPlate(booby)).toBe(false)
    expect(initialState.birdCards.filter(card => hasPlate(card.id)).length).toBe(Object.keys(ExtraAssets.plates).length)
  })

  it('says a card shows a plate only when the plates are chosen and the card has one', () => {
    expect(showsPlate(PLATES, robin)).toBe(true)
    expect(showsPlate(PLATES, booby)).toBe(false)
    expect(showsPlate(SILHOUETTES, robin)).toBe(false)
    expect(showsPlate('robbie', robin)).toBe(false)
  })
})
