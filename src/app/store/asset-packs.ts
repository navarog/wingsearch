import ExtraAssets from '../../assets/data/extra-assets.json'

/** The art every card has: `assets/cards/birds/<id>.webp`. */
export const SILHOUETTES = 'silhouette'

/** The historical plates: public-domain bird plates, credited in `assets/data/plates.json`. */
export const PLATES = 'plates'

/** Robbie's hand-drawn birds: fan art, for the cards the index lists under this name. */
export const ROBBIE = 'robbie'

/**
 * What a visitor who has chosen nothing sees. The choice is stored only when it differs from this,
 * so changing the value changes the site for everyone who has not picked a pack themselves.
 */
export const DEFAULT_ASSET_PACK: string = SILHOUETTES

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
 * Whether a card's page shows the card's plate, whole and with its credit: to a visitor who has
 * chosen the plates for the cards, and to nobody else. The page asks nothing of the pack otherwise.
 * This is the one place that decides it: answering `true` for every choice puts the plate on the
 * page of every card that has one, for every visitor.
 */
export const pageShowsPlate = (assetPack: string): boolean => assetPack === PLATES

/**
 * The picture a bird or hummingbird card paints: the chosen pack's where the pack has one for this
 * card, the silhouette otherwise. A pack's file is never named for a card the index does not list,
 * which is also what keeps a pack that is not the chosen one from being requested at all.
 */
export const cardArtUrl = (assetPack: string, id: number): string =>
    covers(assetPack, id) ? `assets/cards/birds-${assetPack}/${id}.webp` : `assets/cards/birds/${id}.webp`
