import { BeakDirection, BirdCard, LeftBeakDirections, RightBeakDirections } from './app.interfaces'

/**
 * The Wingspan Fan Art Pack: 255 alternate-art cards, one per bird, for birds of the base game and the
 * European, Oceania and Asia sets. Each is mechanically identical to its regular card apart from what
 * the artwork changes -- its flavour text, and on 40 birds the way the beak faces.
 *
 * `wingspan-card-list.xlsx` records all three on the regular bird's row, so there is no separate card
 * to show: a bird either has a Fan Art card or it does not.
 */
export const hasFanArtCard = (card: BirdCard): boolean => !!card['Fan Art Pack?']

const faces = (direction: BeakDirection | null) => ({
    left: LeftBeakDirections.includes(direction),
    right: RightBeakDirections.includes(direction),
})

/**
 * Whether the Fan Art card's beak faces a way that scores differently from the regular card's.
 *
 * Judged the way the beak filter and the beak-direction goals read a card -- does it count as facing
 * left, does it count as facing right -- rather than by comparing the codes. The one bird whose codes
 * differ without that mattering is the Great Crested Grebe, `LL` on the regular card and `L` on the Fan
 * Art one: both face left and only left.
 */
export const fanArtBeakDiffers = (card: BirdCard): boolean => {
    if (!hasFanArtCard(card) || !card['Fan art beak direction'])
        return false
    const regular = faces(card['Beak direction'])
    const fanArt = faces(card['Fan art beak direction'])
    return regular.left !== fanArt.left || regular.right !== fanArt.right
}

/** A beak direction as the `[icon]` markers `IconizePipe` expands; empty for a bird facing neither way. */
export const beakDirectionIcons = (direction: BeakDirection | null): string => {
    const { left, right } = faces(direction)
    return (left ? '[beak_pointing_left]' : '') + (right ? '[beak_pointing_right]' : '')
}
