/**
 * Which picture stands for a bird beside a guess on the puzzle page.
 *
 * It is the bird in the visitor's chosen "Bird display": that pack's picture where the pack has
 * one for the bird, the silhouette otherwise, exactly as the cards in the list do it. So a row of
 * the puzzle shows a historical plate to a visitor whose display is the plates, which is what a
 * visitor who chose nothing has, and to nobody who chose the silhouettes or another pack. `packs` is
 * the build's own index of its packs (`extra-assets.json`), so a build without a pack never names a
 * file of it.
 *
 * The reveal needs no rule of its own: it draws the day's bird with the list's card component,
 * which paints the same picture by the same choice (`cardArtUrl` in asset-packs.ts). A plate's
 * credit is on the card's page, which the card in the reveal opens; that page shows the bird's
 * plate with its credit whatever display is chosen, which is the page's matter and not the puzzle's.
 */
import { SILHOUETTES } from '../store/asset-packs'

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

