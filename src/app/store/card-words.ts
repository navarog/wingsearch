import { phrase } from '../phrase'
import { BirdCard } from './app.interfaces'

/**
 * What a bird's card says, for the tiles and the power on the card's page: each value as a text with
 * the `[icon]` markers `IconizePipe` expands, so the page draws the card's own symbols and adds no word
 * for them. `BirdCardComponent` draws the same facts in the card's own layout.
 */

/** The habitats in the order of the player mat, as `[forest][grassland][wetland]`. */
export const habitatIcons = (card: BirdCard): string =>
    ['Forest', 'Grassland', 'Wetland'].filter(habitat => card[habitat]).map(habitat => `[${habitat.toLowerCase()}]`).join('')

/** The food cost as the card prints it: `[seed]+[seed]`, `[fish]/[rodent]`, `*[wild]`, or `[no-food]`. */
export const foodCostIcons = (card: BirdCard): string => {
    const food = {
        invertebrate: card.Invertebrate,
        seed: card.Seed,
        fruit: card.Fruit,
        fish: card.Fish,
        rodent: card.Rodent,
        nectar: card.Nectar,
        wild: card['Wild (food)'],
    }
    return (card['* (food cost)'] ? '*' : '') + (Object.entries(food)
        .flatMap(([name, count]) => Array.from({ length: count || 0 }, () => `[${name}]`))
        .join(card['/ (food cost)'] ? '/' : '+') || '[no-food]')
}

/** The nest symbol; a star stands for any nest, and a bird that builds none gets the filter panel's symbol for that. */
export const nestIcon = (card: BirdCard): string =>
    `[${{ wild: 'star' }[card['Nest type']] ?? String(card['Nest type']).toLowerCase()}]`

/** `46 cm`, or the card's `*` for a bird that does not fly. */
export const wingspanText = (card: BirdCard): string =>
    card.Wingspan === '*' ? '*' : `${card.Wingspan} cm`

// A continent's name is the name of its column in the card data, and a text of the translators'
// sheet: the page hands it to the lookup for what a screen reader says of the map.
const CONTINENTS: [string, string][] = [
    [phrase('North America'), 'map_na'],
    [phrase('Central America'), 'map_amn'],
    [phrase('South America'), 'map_ams'],
    [phrase('Europe'), 'map_e'],
    [phrase('Asia'), 'map_a'],
    [phrase('Africa'), 'map_af'],
    [phrase('Oceania'), 'map_o'],
    [phrase('Antarctica'), 'map_an'],
]

/** The continents coloured in on the card's map: each one's name in the card data and its map layer. */
export const continentsOf = (card: BirdCard): { name: string, icon: string }[] =>
    CONTINENTS.filter(([name]) => card[name]).map(([name, icon]) => ({ name, icon }))

/** The words that open a power, by its colour. They are keys of the `Other` translation sheet. */
export const POWER_TITLES: Record<string, string> = {
    brown: phrase('WHEN ACTIVATED'),
    white: phrase('WHEN PLAYED'),
    pink: phrase('ONCE BETWEEN TURNS'),
    teal: phrase('ROUND END'),
    yellow: phrase('GAME END'),
}

/** The symbols beside a power: predator, flocking, bonus card. */
export const powerIcons = (card: BirdCard): string =>
    [['Predator', '[predator]'], ['Flocking', '[flocking]'], ['Bonus card', '[bonus_cards]']]
        .filter(([key]) => card[key]).map(([, icon]) => icon).join('')
