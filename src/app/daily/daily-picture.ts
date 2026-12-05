/**
 * Which picture stands for a bird on the puzzle page.
 *
 * Beside a guess it is the bird in the visitor's chosen "Bird display": that pack's picture where
 * the pack has one for the bird, the silhouette otherwise, exactly as the cards in the list do it.
 *
 * The reveal shows what a guess shows. So the puzzle sends a historical plate only to a visitor
 * who chose the plates, as the list's tiles do, and whether that visitor is shown plates is asked
 * of the place that decides it for a card's page (`pageShowsPlate` in asset-packs.ts). The reveal
 * has no place for a plate's credit: "See the whole card" leads to the page, where the plate
 * stands whole with its credit under it. `packs` is the build's own index of its packs
 * (`extra-assets.json`), so a build without a pack never names a file of it.
 */
import { PLATES, SILHOUETTES, pageShowsPlate } from '../store/asset-packs'

/** The index of the packs: for each pack, the ids of the cards it has a picture for. */
export type PackIndex = Record<string, Record<string, unknown>>

export interface BirdPicture {
  url: string
  /** The pack the picture is from: `plates`, the chosen pack, or `silhouette`. */
  pack: string
}

const covers = (packs: PackIndex, pack: string, id: number): boolean => !!packs?.[pack]?.[id]

/** The bird as the visitor's chosen display draws it. */
export const guessPicture = (id: number, chosen: string, packs: PackIndex): BirdPicture =>
  covers(packs, chosen, id)
    ? { url: `assets/cards/birds-${chosen}/${id}.webp`, pack: chosen }
    : { url: `assets/cards/birds/${id}.webp`, pack: SILHOUETTES }

/**
 * The picture of the reveal: the bird's plate for a visitor who is shown plates, where the pack
 * has one for the bird, and otherwise as beside a guess. Nobody who chose another display, or
 * none, is sent a plate.
 */
export const revealPicture = (id: number, chosen: string, packs: PackIndex): BirdPicture =>
  guessPicture(id, pageShowsPlate(chosen) && covers(packs, PLATES, id) ? PLATES : chosen, packs)
