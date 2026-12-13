import { phrase } from '../phrase'

/**
 * The tiles of the filters, group by group, in the order they stand. A tile is a button with a
 * picture and a word under it.
 *
 * - `value` is the key the search form's query has for it, which is also what the count is told.
 * - `picture` is the file that draws it, written whole. A tile without one is a word alone.
 * - `word` is the word under the picture, `small` a second line under that, `name` what a screen
 *   reader calls the tile, and `chip` what the chip over the list says while the tile filters.
 *   Each is a text of the translators' sheet: the template hands it to the lookup. A word is
 *   written as the sheet has it; the stylesheet sets its first letter as a capital.
 */
export interface Tile {
  value: string
  picture?: string
  word: string
  small?: string
  name: string
  chip: string
}

export const KIND_TILES: readonly Tile[] = [
  { value: 'birds', picture: 'assets/icons/png/bird.webp', word: phrase('birds'), name: phrase('birds'), chip: phrase('birds') },
  {
    value: 'hummingbirds', picture: 'assets/cards/backgrounds/hummingbird-background.webp',
    word: phrase('hummingbirds'), name: phrase('hummingbirds'), chip: phrase('hummingbirds'),
  },
  {
    value: 'bonuses', picture: 'assets/cards/backgrounds/bonus-background.webp',
    word: phrase('bonus cards'), name: phrase('bonus cards'), chip: phrase('bonus cards'),
  },
]

export const HABITAT_TILES: readonly Tile[] = [
  {
    value: 'forest', picture: 'assets/icons/png/forest.webp',
    word: phrase('Forest'), name: phrase('forest birds'), chip: phrase('Forest'),
  },
  {
    value: 'grassland', picture: 'assets/icons/png/grassland.webp',
    word: phrase('Grassland'), name: phrase('grassland birds'), chip: phrase('Grassland'),
  },
  {
    value: 'wetland', picture: 'assets/icons/png/wetland.webp',
    word: phrase('Wetland'), name: phrase('wetland birds'), chip: phrase('Wetland'),
  },
]

export const FOOD_TILES: readonly Tile[] = [
  {
    value: 'invertebrate', picture: 'assets/icons/png/invertebrate.webp',
    word: phrase('invertebrate'), name: phrase('invertebrate'), chip: phrase('invertebrate'),
  },
  { value: 'seed', picture: 'assets/icons/png/seed.webp', word: phrase('seed'), name: phrase('seed'), chip: phrase('seed') },
  { value: 'fruit', picture: 'assets/icons/png/fruit.webp', word: phrase('fruit'), name: phrase('fruit'), chip: phrase('fruit') },
  { value: 'fish', picture: 'assets/icons/png/fish.webp', word: phrase('fish'), name: phrase('fish'), chip: phrase('fish') },
  { value: 'rodent', picture: 'assets/icons/png/rodent.webp', word: phrase('rodent'), name: phrase('rodent'), chip: phrase('rodent') },
  { value: 'nectar', picture: 'assets/icons/png/nectar.webp', word: phrase('nectar'), name: phrase('nectar'), chip: phrase('nectar') },
  { value: 'wild (food)', picture: 'assets/icons/png/wild.webp', word: phrase('wild'), name: phrase('wild (food)'), chip: phrase('wild') },
  { value: 'no-food', picture: 'assets/icons/png/no-food.webp', word: phrase('no food'), name: phrase('no-food'), chip: phrase('no food') },
]

export const NEST_TILES: readonly Tile[] = [
  { value: 'bowl', picture: 'assets/icons/png/bowl.webp', word: phrase('bowl'), name: phrase('bowl nest'), chip: phrase('bowl nest') },
  {
    value: 'cavity', picture: 'assets/icons/png/cavity.webp',
    word: phrase('cavity'), name: phrase('cavity nest'), chip: phrase('cavity nest'),
  },
  {
    value: 'ground', picture: 'assets/icons/png/ground.webp',
    word: phrase('ground'), name: phrase('ground nest'), chip: phrase('ground nest'),
  },
  {
    value: 'platform', picture: 'assets/icons/png/platform.webp',
    word: phrase('platform'), name: phrase('platform nest'), chip: phrase('platform nest'),
  },
  { value: 'wild', picture: 'assets/icons/png/star.webp', word: phrase('wild'), name: phrase('wild nest'), chip: phrase('wild nest') },
  { value: 'none', picture: 'assets/icons/png/none.webp', word: phrase('no nest'), name: phrase('no nest'), chip: phrase('no nest') },
]

// The small line under a power colour is what a card prints before a power of that colour.
export const POWER_TILES: readonly Tile[] = [
  {
    value: 'brown', picture: 'assets/icons/png/brown.webp',
    word: phrase('brown'), small: phrase('WHEN ACTIVATED'), name: phrase('brown power'), chip: phrase('brown power'),
  },
  {
    value: 'pink', picture: 'assets/icons/png/pink.webp',
    word: phrase('pink'), small: phrase('ONCE BETWEEN TURNS'), name: phrase('pink power'), chip: phrase('pink power'),
  },
  {
    value: 'white', picture: 'assets/icons/png/white.webp',
    word: phrase('white'), small: phrase('WHEN PLAYED'), name: phrase('white power'), chip: phrase('white power'),
  },
  {
    value: 'teal', picture: 'assets/icons/png/teal.webp',
    word: phrase('teal'), small: phrase('ROUND END'), name: phrase('teal power'), chip: phrase('teal power'),
  },
  {
    value: 'yellow', picture: 'assets/icons/png/yellow.webp',
    word: phrase('yellow'), small: phrase('GAME END'), name: phrase('yellow power'), chip: phrase('yellow power'),
  },
]

// The third has no picture: the site has none of a beak that points neither way. Its name and its
// chip are put together from two texts, the row's heading and the word under the tile.
export const BEAK_TILES: readonly Tile[] = [
  {
    value: 'left', picture: 'assets/icons/png/beak_pointing_left.webp',
    word: phrase('left'), name: phrase('beak pointing left'), chip: phrase('beak facing left'),
  },
  {
    value: 'right', picture: 'assets/icons/png/beak_pointing_right.webp',
    word: phrase('right'), name: phrase('beak pointing right'), chip: phrase('beak facing right'),
  },
  { value: 'neither', word: phrase('Neither'), name: phrase('Neither'), chip: phrase('Neither') },
]

export const EXPANSION_TILES: readonly Tile[] = [
  { value: 'core', picture: 'assets/icons/png/core.webp', word: phrase('Base game'), name: phrase('Base game'), chip: phrase('Base game') },
  {
    value: 'european', picture: 'assets/icons/png/european.webp',
    word: phrase('European expansion'), name: phrase('European expansion'), chip: phrase('European expansion'),
  },
  {
    value: 'oceania', picture: 'assets/icons/png/oceania.webp',
    word: phrase('Oceania expansion'), name: phrase('Oceania expansion'), chip: phrase('Oceania expansion'),
  },
  { value: 'asia', picture: 'assets/icons/png/asia.webp', word: phrase('Asia'), name: phrase('Asia'), chip: phrase('Asia') },
  {
    value: 'americas', picture: 'assets/icons/png/americas.webp',
    word: phrase('Americas expansion'), name: phrase('Americas expansion'), chip: phrase('Americas expansion'),
  },
]

// A pack's name for a screen reader is one text of the sheet with the pack's name in it, `{pack} promo pack`.
export const PACK_TILES: readonly Tile[] = [
  {
    value: 'promoAsia', picture: 'assets/icons/png/expansion-indicators/promo_asia.webp',
    word: phrase('Additional Asian Avians'), name: phrase('Additional Asian Avians'), chip: phrase('Additional Asian Avians'),
  },
  {
    value: 'promoUK', picture: 'assets/icons/png/expansion-indicators/promo_uk.webp',
    word: phrase('British Birds'), name: phrase('British Birds'), chip: phrase('British Birds'),
  },
  {
    value: 'promoCA', picture: 'assets/icons/png/expansion-indicators/promo_ca.webp',
    word: phrase('Birds of Canada'), name: phrase('Birds of Canada'), chip: phrase('Birds of Canada'),
  },
  {
    value: 'promoEurope', picture: 'assets/icons/png/expansion-indicators/promo_europe.webp',
    word: phrase('Birds of Continental Europe'), name: phrase('Birds of Continental Europe'), chip: phrase('Birds of Continental Europe'),
  },
  {
    value: 'promoNZ', picture: 'assets/icons/png/expansion-indicators/promo_nz.webp',
    word: phrase('Birds of New Zealand'), name: phrase('Birds of New Zealand'), chip: phrase('Birds of New Zealand'),
  },
  {
    value: 'promoUS', picture: 'assets/icons/png/expansion-indicators/promo_us.webp',
    word: phrase('Birds of U.S.A.'), name: phrase('Birds of U.S.A.'), chip: phrase('Birds of U.S.A.'),
  },
]

/**
 * The pictures at the head of a group and on its chip, for the groups that are no tiles. The food
 * cost's is on its chip alone: it is the words "food cost" as a card letters them, and the head of
 * the group says those words itself.
 */
export const GROUP_PICTURES = {
  eggs: 'assets/icons/png/egg.webp',
  points: 'assets/icons/png/point.webp',
  wingspan: 'assets/icons/png/wingspan.webp',
  cost: 'assets/icons/svg/food-cost.svg',
  bonus: 'assets/cards/backgrounds/bonus-background.webp',
} as const
