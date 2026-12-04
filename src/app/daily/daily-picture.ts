/**
 * Which picture stands for a bird on the puzzle page.
 *
 * Beside a guess it is the bird in the visitor's chosen "Bird display": that pack's picture where
 * the pack has one for the bird, the silhouette otherwise, exactly as the cards in the list do it.
 *
 * In the reveal a historical plate comes first: when the build holds the plates pack and the pack
 * lists the bird, the plate is shown whatever display the visitor chose; otherwise the reveal shows
 * what a guess shows. `packs` is the build's own index of its packs (`extra-assets.json`), so a
 * build without the plates never names a plate's file.
 */
export const SILHOUETTES = 'silhouette'
export const PLATES = 'plates'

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

/** The picture of the reveal: the bird's plate where this build has one, else as beside a guess. */
export const revealPicture = (id: number, chosen: string, packs: PackIndex): BirdPicture =>
  guessPicture(id, covers(packs, PLATES, id) ? PLATES : chosen, packs)
