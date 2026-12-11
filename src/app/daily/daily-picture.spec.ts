import ExtraAssets from '../../assets/data/extra-assets.json'
import { DEFAULT_ASSET_PACK, PLATES, cardArtUrl } from '../store/asset-packs'
import { PackIndex, guessPicture } from './daily-picture'

describe('daily pictures', () => {
  // A build that holds the historical plates: its index lists the birds the pack has a plate for.
  // `sketches` stands for a second pack of the build, such as the one a local build adds.
  const withPlates: PackIndex = { robbie: { 10: true }, sketches: { 10: true, 20: true }, plates: { 10: true, 30: true } }
  const without: PackIndex = { robbie: { 10: true }, sketches: { 10: true, 20: true } }

  it('shows a guess in the chosen bird display, and as a silhouette where that pack has no picture of the bird', () => {
    expect(guessPicture(10, 'silhouette', withPlates)).toEqual({ url: 'assets/cards/birds/10.webp', pack: 'silhouette' })
    expect(guessPicture(10, 'robbie', withPlates)).toEqual({ url: 'assets/cards/birds-robbie/10.webp', pack: 'robbie' })
    expect(guessPicture(20, 'robbie', withPlates)).toEqual({ url: 'assets/cards/birds/20.webp', pack: 'silhouette' })
    expect(guessPicture(20, 'sketches', withPlates)).toEqual({ url: 'assets/cards/birds-sketches/20.webp', pack: 'sketches' })
    // A guess is never drawn as a plate unless the visitor's display is the plates.
    expect(guessPicture(30, 'silhouette', withPlates).pack).toBe('silhouette')
    expect(guessPicture(30, PLATES, withPlates)).toEqual({ url: 'assets/cards/birds-plates/30.webp', pack: PLATES })
  })

  // A visitor can still have the choice of a pack stored that the site had once and has no more
  // (the list takes the stored choice away, and the puzzle's page does not draw the list). Such a
  // choice names no file: nothing of that pack is asked for, beside a guess or in the reveal.
  it('draws the silhouette for a chosen display that this build does not have', () => {
    const publicBuild = ExtraAssets as PackIndex
    const id = Number(Object.keys(publicBuild.robbie)[0])
    expect(guessPicture(id, 'robbie', publicBuild).pack).toBe('robbie')
    expect(guessPicture(id, 'gone', publicBuild)).toEqual({ url: `assets/cards/birds/${id}.webp`, pack: 'silhouette' })
    expect(cardArtUrl('gone', id)).toBe(`assets/cards/birds/${id}.webp`)
    expect(guessPicture(10, 'gone', without)).toEqual({ url: 'assets/cards/birds/10.webp', pack: 'silhouette' })
  })

  // This build's own index, which has the historical plates. The puzzle draws its birds in the
  // display the visitor has, beside a guess as on the card of the reveal. Neither a row nor the
  // reveal has a place for a plate's credit: the credit is on the bird's page, which both open and
  // which shows the bird's plate with its credit to every visitor. So for every bird the pack has,
  // the plates name the plate's file and no other display does, beside a guess (`guessPicture`) or
  // on the card the reveal draws, which is the list's own and takes its picture from `cardArtUrl`.
  // The two name the same file for every bird and display. The plates are what a visitor who chose
  // nothing has, so such a visitor's rows and reveal are plates where the pack has one.
  it('names a plate of this build for a visitor whose display is the plates, chosen or not, and for nobody else', () => {
    const publicBuild = ExtraAssets as PackIndex
    const withPlate = Object.keys(publicBuild[PLATES]).map(Number)
    expect(withPlate.length).toBeGreaterThan(0)
    expect(DEFAULT_ASSET_PACK).toBe(PLATES)
    for (const chosen of [DEFAULT_ASSET_PACK, 'silhouette', 'robbie', 'gone', PLATES]) {
      for (const picture of [(id: number) => guessPicture(id, chosen, publicBuild).url, (id: number) => cardArtUrl(chosen, id)]) {
        const plates = withPlate.filter(id => picture(id).includes('/birds-plates/'))
        // Every plate for the visitor whose display is the plates, and none for any other.
        expect(plates.length).withContext(chosen).toBe(chosen === PLATES ? withPlate.length : 0)
      }
      const every = [...new Set([...withPlate, ...Object.keys(publicBuild.robbie).map(Number), 1, 2, 3])]
      for (const id of every)
        expect(cardArtUrl(chosen, id)).withContext(`${chosen}, ${id}`).toBe(guessPicture(id, chosen, publicBuild).url)
    }
    const id = withPlate[0]
    expect(guessPicture(id, DEFAULT_ASSET_PACK, publicBuild)).toEqual({ url: `assets/cards/birds-plates/${id}.webp`, pack: PLATES })
    expect(guessPicture(id, 'silhouette', publicBuild)).toEqual({ url: `assets/cards/birds/${id}.webp`, pack: 'silhouette' })
    // A bird the pack has no plate of is a silhouette beside a guess, for the visitor who chose nothing too.
    const none = [1, 2, 3, 263].find(other => !withPlate.includes(other))
    expect(guessPicture(none, DEFAULT_ASSET_PACK, publicBuild)).toEqual({ url: `assets/cards/birds/${none}.webp`, pack: 'silhouette' })
  })
})
