import ExtraAssets from '../../assets/data/extra-assets.json'
import { PLATES, PackIndex, guessPicture, revealPicture } from './daily-picture'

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
    // A guess is never drawn as a plate unless the visitor chose the plates as their display.
    expect(guessPicture(30, 'silhouette', withPlates).pack).toBe('silhouette')
    expect(guessPicture(30, PLATES, withPlates)).toEqual({ url: 'assets/cards/birds-plates/30.webp', pack: PLATES })
  })

  it('reveals the day\'s bird as its plate where the build has one, whatever display is chosen', () => {
    expect(revealPicture(30, 'silhouette', withPlates)).toEqual({ url: 'assets/cards/birds-plates/30.webp', pack: PLATES })
    expect(revealPicture(10, 'robbie', withPlates)).toEqual({ url: 'assets/cards/birds-plates/10.webp', pack: PLATES })
  })

  it('falls back to the chosen display where the pack has no plate of the bird, or the build has no plates', () => {
    expect(revealPicture(20, 'sketches', withPlates)).toEqual({ url: 'assets/cards/birds-sketches/20.webp', pack: 'sketches' })
    expect(revealPicture(40, 'robbie', withPlates)).toEqual({ url: 'assets/cards/birds/40.webp', pack: 'silhouette' })
    expect(revealPicture(10, 'robbie', without)).toEqual({ url: 'assets/cards/birds-robbie/10.webp', pack: 'robbie' })
    expect(revealPicture(30, 'silhouette', without)).toEqual({ url: 'assets/cards/birds/30.webp', pack: 'silhouette' })
    expect(revealPicture(30, 'silhouette', undefined)).toEqual({ url: 'assets/cards/birds/30.webp', pack: 'silhouette' })
  })

  // A visitor can still have the choice of a pack stored that the site had once and has no more
  // (the list takes the stored choice away, and the puzzle's page does not draw the list). Such a
  // choice names no file: nothing of that pack is asked for, beside a guess or in the reveal.
  it('draws the silhouette for a chosen display that this build does not have', () => {
    const publicBuild = ExtraAssets as PackIndex
    const id = Number(Object.keys(publicBuild.robbie)[0])
    expect(guessPicture(id, 'robbie', publicBuild).pack).toBe('robbie')
    expect(guessPicture(id, 'gone', publicBuild)).toEqual({ url: `assets/cards/birds/${id}.webp`, pack: 'silhouette' })
    expect(revealPicture(id, 'gone', publicBuild)).toEqual({ url: `assets/cards/birds/${id}.webp`, pack: 'silhouette' })
    expect(guessPicture(10, 'gone', without)).toEqual({ url: 'assets/cards/birds/10.webp', pack: 'silhouette' })
  })

  // This build's own index. When the plates pack lands, `revealPicture` starts answering with
  // plates by itself, and this fails to say what the reveal still owes. A card's page never shows
  // a plate without its credit: `PagePlates.plateOf(id)` answers with both or with nothing, and
  // `<app-page-plate>` draws them. The reveal reads the same `plates` entry and would show the
  // picture alone, also for a card whose plate has no credit: daily-reveal.component.html has no
  // place for a credit yet. Take the reveal's plate from `PagePlates` as well and show its
  // credit under the picture, then change this spec to expect the pack.
  it('has no plates in this build yet, so the reveal owes no plate a credit', () => {
    expect(Object.keys(ExtraAssets).sort()).toEqual(['robbie'])
    expect((ExtraAssets as PackIndex)[PLATES]).toBeUndefined()
  })
})
