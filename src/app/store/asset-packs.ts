import ExtraAssets from '../../assets/data/extra-assets.json'

/** The art every card has: `assets/cards/birds/<id>.webp`. */
export const SILHOUETTES = 'silhouette'

/** The historical plates: public-domain bird plates, credited in `assets/data/plates.json`. */
export const PLATES = 'plates'

/** Robbie's hand-drawn birds: fan art, for the cards the index lists under this name. */
export const ROBBIE = 'robbie'

/**
 * What a visitor who has chosen nothing sees: the bird's historical plate on a card that has one,
 * and the silhouette on every other card. A choice is stored only when it differs from this, so
 * changing the value changes the site for everyone who has not picked a display themselves, and
 * the silhouettes are stored when they are chosen, like any other choice that is not this one.
 */
export const DEFAULT_ASSET_PACK: string = PLATES

/**
 * The display a stored choice asks for: the stored one where this build has it, and otherwise what
 * a visitor who has chosen nothing sees. So a visitor whose stored choice is a pack the site no
 * longer has is shown the same on every page as one who never chose, on the pages that do not draw
 * the search form too (the form is what takes such a choice away).
 */
export const displayFor = (stored: string | null | undefined): string =>
    stored && (stored === SILHOUETTES || Object.hasOwn(ExtraAssets, stored)) ? stored : DEFAULT_ASSET_PACK

const covers = (assetPack: string, id: number): boolean => !!ExtraAssets[assetPack]?.[id]

/** Whether the historical plates have a picture for this card. */
export const hasPlate = (id: number): boolean => covers(PLATES, id)

/**
 * Whether Robbie has drawn this card's bird. The card's page shows the drawing in its "Fan art"
 * part whatever pack is chosen for the cards, so this asks the index and not the choice.
 */
export const hasRobbieDrawing = (id: number): boolean => covers(ROBBIE, id)

/** Whether this card is drawn with a historical plate while `assetPack` is the chosen pack. */
export const showsPlate = (assetPack: string, id: number): boolean => assetPack === PLATES && hasPlate(id)

/**
 * The picture a bird or hummingbird card paints: the chosen pack's where the pack has one for this
 * card, the silhouette otherwise. A pack's file is never named for a card the index does not list,
 * which is also what keeps a card from asking for a picture of a pack that is not the chosen one.
 * (A bird's page shows two pictures whatever is chosen, each beside the card and with its credit:
 * the bird's historical plate, see `PagePlates`, and Robbie's drawing in the "Fan art" part.)
 */
export const cardArtUrl = (assetPack: string, id: number): string =>
    covers(assetPack, id) ? `assets/cards/birds-${assetPack}/${id}.webp` : `assets/cards/birds/${id}.webp`
