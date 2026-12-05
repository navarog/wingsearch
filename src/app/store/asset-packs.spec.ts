import { DEFAULT_ASSET_PACK, PLATES, SILHOUETTES, cardArtUrl, hasPlate, showsPlate } from './asset-packs'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { initialState } from './app.reducer'

const idOf = (name: string): number => initialState.birdCards.find(card => card['Common name'] === name).id

describe('asset packs', () => {
  // American Robin has a historical plate and a hand-drawn card; Abbott's Booby has neither.
  const robin = idOf('American Robin')
  const booby = idOf('Abbott\'s Booby')

  it('is on silhouettes for a visitor who has chosen nothing', () => {
    expect(DEFAULT_ASSET_PACK).toBe(SILHOUETTES)
    expect(initialState.assetPack).toBe(SILHOUETTES)
  })

  it('paints the chosen pack\'s picture on a card the pack covers', () => {
    expect(cardArtUrl(PLATES, robin)).toBe(`assets/cards/birds-plates/${robin}.webp`)
    expect(cardArtUrl('robbie', robin)).toBe(`assets/cards/birds-robbie/${robin}.webp`)
  })

  it('keeps the silhouette on a card the pack does not cover', () => {
    expect(ExtraAssets.plates[booby]).toBeUndefined()
    expect(cardArtUrl(PLATES, booby)).toBe(`assets/cards/birds/${booby}.webp`)
  })

  // The request count with nothing or another pack chosen: a pack's file is only ever named for the chosen pack.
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
