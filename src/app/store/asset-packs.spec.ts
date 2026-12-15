import { BirdCard, isBirdCard, isHummingbirdCard } from './app.interfaces'
import { DEFAULT_ASSET_PACK, PLATES, SILHOUETTES, cardArtUrl, displayFor, hasPlate, hasRobbieDrawing, showsPlate } from './asset-packs'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { initialState } from './app.reducer'

const birds = initialState.birdCards.filter(isBirdCard)
const hummingbirds = initialState.birdCards.filter(isHummingbirdCard)

// A card that has a picture is the first of its kind that the card data holds: a bird that has a
// historical plate and a hand-drawn card, and a hummingbird that has a plate.
const COVERED = birds.find(card => hasPlate(card.id) && hasRobbieDrawing(card.id))
const COVERED_HUMMINGBIRD = hummingbirds.find(card => hasPlate(card.id))
// A card that has no picture is one the spec makes: a card of the data that has none today can get
// a plate tomorrow. Each is a whole row of the card data, under an id and a name that no card has,
// so no pack lists it.
const BARE: BirdCard = { ...birds[0], id: 900001, 'Common name': 'A bird that no pack has' }
const BARE_HUMMINGBIRD: BirdCard = { ...hummingbirds[0], id: 900002, 'Common name': 'A hummingbird that no pack has' }

describe('asset packs', () => {
  const covered = COVERED.id
  const bare = BARE.id

  it('takes its cards for what they are: two of the data that have a picture, and two of its own that no pack has', () => {
    expect([COVERED, COVERED_HUMMINGBIRD, BARE, BARE_HUMMINGBIRD].map(card => String(card.CardType)))
      .toEqual(['Bird', 'Hummingbird', 'Bird', 'Hummingbird'])
    expect([COVERED, COVERED_HUMMINGBIRD, BARE, BARE_HUMMINGBIRD].map(card => hasPlate(card.id))).toEqual([true, true, false, false])
    expect([COVERED, BARE, BARE_HUMMINGBIRD].map(card => hasRobbieDrawing(card.id))).toEqual([true, false, false])
    // The two the spec makes are no cards of the data, of any kind, and no pack of the index lists them.
    const taken = [...initialState.birdCards, ...initialState.bonusCards].map(card => card.id)
    const packs: Record<string, Record<string, unknown>> = ExtraAssets
    for (const made of [BARE, BARE_HUMMINGBIRD]) {
      expect(taken).not.toContain(made.id)
      expect(Object.keys(packs).filter(pack => made.id in packs[pack])).toEqual([])
    }
    expect(BARE.id).not.toBe(BARE_HUMMINGBIRD.id)
  })

  it('is on the historical plates for a visitor who has chosen nothing', () => {
    expect(DEFAULT_ASSET_PACK).toBe(PLATES)
    expect(initialState.assetPack).toBe(PLATES)
  })

  // A visitor with nothing stored: the plate on a card that has one, the silhouette on a card that
  // has none, for a bird and for a hummingbird. `birdCards` holds both kinds.
  describe('for a visitor with nothing stored', () => {
    const chosen = displayFor('')
    const coveredHummingbird = COVERED_HUMMINGBIRD.id
    const bareHummingbird = BARE_HUMMINGBIRD.id

    it('paints a bird that has a plate with its plate, and says that it shows one', () => {
      expect(cardArtUrl(chosen, covered)).toBe(`assets/cards/birds-plates/${covered}.webp`)
      expect(showsPlate(chosen, covered)).toBe(true)
    })

    it('keeps the silhouette on a bird that has no plate, and names no file of the plates for it', () => {
      expect(hasPlate(bare)).toBe(false)
      expect(cardArtUrl(chosen, bare)).toBe(`assets/cards/birds/${bare}.webp`)
      expect(showsPlate(chosen, bare)).toBe(false)
    })

    it('does the same for a hummingbird with a plate and for one without', () => {
      expect(COVERED_HUMMINGBIRD.CardType).toBe('Hummingbird')
      expect(BARE_HUMMINGBIRD.CardType).toBe('Hummingbird')
      expect(hasPlate(coveredHummingbird)).toBe(true)
      expect(hasPlate(bareHummingbird)).toBe(false)
      expect(cardArtUrl(chosen, coveredHummingbird)).toBe(`assets/cards/birds-plates/${coveredHummingbird}.webp`)
      expect(cardArtUrl(chosen, bareHummingbird)).toBe(`assets/cards/birds/${bareHummingbird}.webp`)
      expect([showsPlate(chosen, coveredHummingbird), showsPlate(chosen, bareHummingbird)]).toEqual([true, false])
    })

    // Every card, both ways round: a plate's file is named for exactly the cards the pack lists.
    it('names a file of the plates for exactly the cards that have a plate', () => {
      // The data's cards and the spec's two: so the cards without a plate are never none.
      const cards = [...initialState.birdCards, BARE, BARE_HUMMINGBIRD]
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
    expect(cardArtUrl(PLATES, covered)).toBe(`assets/cards/birds-plates/${covered}.webp`)
    expect(cardArtUrl('robbie', covered)).toBe(`assets/cards/birds-robbie/${covered}.webp`)
  })

  it('keeps the silhouette on a card the pack does not cover', () => {
    expect(ExtraAssets.plates[bare]).toBeUndefined()
    expect(cardArtUrl(PLATES, bare)).toBe(`assets/cards/birds/${bare}.webp`)
  })

  // The request count with the silhouettes or another pack chosen: a pack's file is only ever named for the chosen pack.
  it('names no plate file for any card while another pack is chosen', () => {
    const ids = initialState.birdCards.map(card => card.id)
    for (const pack of [SILHOUETTES, 'robbie', 'no such pack'])
      expect(ids.map(id => cardArtUrl(pack, id)).filter(url => url.includes('birds-plates'))).toEqual([])
    expect(ids.map(id => cardArtUrl(SILHOUETTES, id)).every(url => /^assets\/cards\/birds\/\d+\.webp$/.test(url))).toBe(true)
  })

  it('knows which cards the plates cover, whatever pack is chosen', () => {
    expect(hasPlate(covered)).toBe(true)
    expect(hasPlate(bare)).toBe(false)
    expect(initialState.birdCards.filter(card => hasPlate(card.id)).length).toBe(Object.keys(ExtraAssets.plates).length)
  })

  it('says a card shows a plate only when the plates are chosen and the card has one', () => {
    expect(showsPlate(PLATES, covered)).toBe(true)
    expect(showsPlate(PLATES, bare)).toBe(false)
    expect(showsPlate(SILHOUETTES, covered)).toBe(false)
    expect(showsPlate('robbie', covered)).toBe(false)
  })
})
