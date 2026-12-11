import { ids } from './art-wanted.json'
import { PLATES, hasPlate } from '../store/asset-packs'

// The sign that asks for hand-made art, as plain functions: which cards carry it, and its words.
//
// A card carries the sign where two things hold: the card is on the list of the cards for which no
// free painted plate was found (art-wanted.json, beside this file, written by
// scripts/art-wanted/art-wanted.mjs), and the historical plates have no picture of it. So a card
// that gets a plate loses the sign by that alone, whatever the list says. The list is part of the
// bundle, as the index of the picture packs is: nothing is fetched for it. Only its ids are
// imported, by name, so that the bundle holds them and not the birds' names, which are in the
// file for the script, or what the file says of itself.
//
// The sign is shown while the cards are painted with the historical plates, and with no other
// display: there the cards that have a plate show it, and a silhouette among them is a card
// without one. With the silhouettes or another pack chosen, every card is as it was.

/** What the sign says on a card. A key of the `Other` translation sheet. `Wingsearch` is the site's name. */
export const SIGN_WORDS = 'Draw this bird for Wingsearch?'

const LISTED: ReadonlySet<number> = new Set(ids)

let listed = LISTED

/** Whether hand-made art is asked for this card: it is on the list, and it has no historical plate. */
export const artWanted = (id: number): boolean => listed.has(id) && !hasPlate(id)

/** Whether this card carries the sign while `assetPack` is the display the cards are painted with. */
export const showsArtSign = (assetPack: string, id: number): boolean => assetPack === PLATES && artWanted(id)

/**
 * For specs only: these ids as the list until this is called again, and without an argument the
 * list as the file has it. Nothing in the app calls this (test/art-wanted.test.mjs).
 */
export const tryArtWantedList = (ids?: Iterable<number>): void => {
  listed = ids ? new Set(ids) : LISTED
}
