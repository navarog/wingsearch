import BonusCards from '../assets/data/bonus.json'
import HummingbirdCards from '../assets/data/hummingbirds.json'
import Sides from '../assets/data/bird-side/index.json'
import { PAGE_PARTS, PagePart } from './bird-card/card-page-parts'
import type { View } from './bird-sightings/map-frame'
import { birdCards } from './store/card-data'
import type { SearchQuery } from './store/app.interfaces'
import { LANGUAGE_CODES } from './store/languages'
import { defaultQuery } from './store/view-address'

// The families of names the count without cookies can be told (count.service.ts).
//
// A fixed name says that a thing was used or drawn: `filter-food`, `view-card-bird`. A family adds
// which one of the site's own things it was: `filter-food-fish`, `view-card-bird-182`. A member
// comes from a list of the site, never from the visitor: the keys the search form's own query
// has, the ids the card data has, the codes of the languages, the sections a bird's part has.
// This file is those lists, each read from where the site keeps it, and the one function that
// puts a name together. Nothing else in the app writes a member's name.
//
// A member's name is the family's fixed name, a hyphen, and the member in small letters, digits
// and hyphens (`wild (food)` is `wild-food`, `promoCA` is `promo-ca`). A digit stands only where
// the data has one: in a card's number.
//
// The scheme is not this site's alone. Another site takes it by writing its own lists here: a
// family is a fixed name and the values its data has for it.

/** The sections a part about a bird can have, by the ids the birds' files give them (`<section id="…">`). */
export const PART_SECTIONS = [
  'lead', 'size', 'habitat', 'food', 'nesting', 'behaviour', 'range', 'conservation', 'fun', 'names', 'sources',
] as const
export type PartSection = typeof PART_SECTIONS[number]
/** The sections a link of the part leads to: the row at its top names every section but the sources. */
export const JUMP_SECTIONS = PART_SECTIONS.filter(section => section !== 'sources')

/** The two views of the frame a bird's two maps share, by the frame's own words for them. */
export const MAP_VIEWS = ['seen', 'range'] as const satisfies readonly View[]

/**
 * What a typed search came to, once the typing rests: the text search found cards (`text`), the
 * closest names are shown in their place (`names`), the words were read as a sentence
 * (`sentence`), or nothing is shown (`nothing`). Never a word of it.
 */
export const SEARCH_KINDS = ['text', 'names', 'sentence', 'nothing'] as const
export type SearchKind = typeof SEARCH_KINDS[number]

/** The kinds of card a count chip switches. */
export const CARD_KINDS = ['birds', 'hummingbirds', 'bonuses'] as const satisfies readonly (keyof SearchQuery['stats'])[]

/**
 * What a member of each family is, as the site's code has it. `CountService.used` takes a
 * control and, for a control that has a family, one of these.
 */
export interface Members {
  'filter-power': keyof SearchQuery['colors']
  'filter-food': keyof SearchQuery['food']
  'filter-nest': keyof SearchQuery['nest']
  'filter-beak': keyof SearchQuery['beak']
  'filter-expansions': keyof SearchQuery['expansion']
  'filter-packs': keyof SearchQuery['promoPack']
  'filter-card-kinds': typeof CARD_KINDS[number]
  'filter-habitats': keyof SearchQuery['stats']['habitat']
  /** A bonus card, by its number. */
  'bonus-filter': number
  'bird-part-jump': PartSection
  'bird-part-box': PartSection
  'bird-map-switched': View
  /** A container of a bird's page that the bar's pair leads to. */
  'card-page-jump': PagePart
  'search-typed': SearchKind
  /** A card whose page is drawn, by its number. */
  'view-card-bird': number
  'view-card-hummingbird': number
  'view-card-bonus': number
  /** The language the site is shown in, by the site's code for it. This family has no fixed name of its own. */
  'language-shown': string
}
export type Family = keyof Members
/** The one family whose members are sent without a fixed name before them: the language the site is shown in. */
export const SHOWN_IN = 'language-shown' satisfies Family

/** A member as a name says it: small letters, digits and hyphens. */
export const said = (member: string | number): string => String(member)
  .replace(/([a-z])([A-Z])/g, '$1-$2')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')

const query = defaultQuery()
const numbers = (cards: { id: number }[]) => cards.map(card => card.id)

/** Where each family's members come from, as the site's data has them. */
const VALUES: { [F in Family]: () => readonly (string | number)[] } = {
  'filter-power': () => Object.keys(query.colors),
  'filter-food': () => Object.keys(query.food),
  'filter-nest': () => Object.keys(query.nest),
  'filter-beak': () => Object.keys(query.beak),
  'filter-expansions': () => Object.keys(query.expansion),
  'filter-packs': () => Object.keys(query.promoPack),
  'filter-card-kinds': () => CARD_KINDS,
  'filter-habitats': () => Object.keys(query.stats.habitat),
  'bonus-filter': () => numbers(BonusCards),
  'bird-part-jump': () => JUMP_SECTIONS,
  'bird-part-box': () => PART_SECTIONS,
  'bird-map-switched': () => MAP_VIEWS,
  'card-page-jump': () => PAGE_PARTS,
  'search-typed': () => SEARCH_KINDS,
  'view-card-bird': () => numbers(birdCards),
  'view-card-hummingbird': () => numbers(HummingbirdCards),
  'view-card-bonus': () => numbers(BonusCards),
  'language-shown': () => LANGUAGE_CODES,
}

/** The families, in the order above. */
export const FAMILIES = Object.keys(VALUES) as Family[]

const made = new Map<Family, Map<string | number, string>>()
/** A family's members, each with the name it is sent under. Made when first asked for: the cards are 808. */
const membersOf = (family: Family): Map<string | number, string> => {
  if (!made.has(family))
    made.set(family, new Map(VALUES[family]().map(member => [member, `${family}-${said(member)}`])))
  return made.get(family)
}

export const isFamily = (name: unknown): name is Family => typeof name === 'string' && Object.hasOwn(VALUES, name)

/**
 * The name a member of a family is sent under, or undefined for anything that is no member: a
 * string the data does not have, a number no card has, a code no language has. The member is
 * looked up as it is handed over, never put into a name unread.
 */
export const memberName = (family: Family, member: unknown): string | undefined =>
  isFamily(family) && (typeof member === 'string' || typeof member === 'number') ? membersOf(family).get(member) : undefined

/** Every name a family can be sent under, in the data's order. */
export const familyNames = (family: Family): string[] => [...membersOf(family).values()]

/** The kinds of card that have a page or a dialog of their own, as a view's name says them. */
export type CardKind = 'bird' | 'hummingbird' | 'bonus'

let cards: Map<number, { kind: CardKind, part: boolean }> | null = null
/**
 * The card with this number: its kind, and whether its page ends with the part about the bird
 * (the list in the bundle says which birds have one, by scientific name). Undefined for a number
 * no card has, which is where the app shows the list.
 */
export const cardOf = (number: number): { kind: CardKind, part: boolean } | undefined => {
  if (!cards) {
    const withPart = (card: { 'Scientific name': string }) => Object.hasOwn(Sides.birds, card['Scientific name'])
    cards = new Map()
    for (const card of birdCards)
      cards.set(card.id, { kind: 'bird', part: withPart(card) })
    for (const card of HummingbirdCards)
      cards.set(card.id, { kind: 'hummingbird', part: withPart(card) })
    for (const card of BonusCards)
      cards.set(card.id, { kind: 'bonus', part: false })
  }
  return cards.get(number)
}

/**
 * The number of the card an address of the app names, as the router writes it (`/card/182`), or
 * undefined. A number is read as the app reads it: digits as the card data writes them, so
 * `/card/017` names no card. Nothing else of the address is read. What the router takes for a
 * parameter of the segment (`/card/182;x=1`, which nothing on the site writes) is read past, as
 * the router reads past it: the app shows the card there.
 */
export const cardNumber = (url: string): number | undefined => {
  const digits = /^\/card\/([1-9][0-9]{0,5})(?:;[^/?#]*)?(?:[?#]|$)/.exec(url || '')?.[1]
  return digits === undefined ? undefined : Number(digits)
}

/** The section of a bird's part an element stands in, or undefined: the id of the `<section>` around it. */
export const sectionOf = (element: Element | null | undefined): PartSection | undefined => {
  const id = element?.closest?.('section[id]')?.id
  return (PART_SECTIONS as readonly string[]).includes(id) ? id as PartSection : undefined
}

/** The section of a part that holds the place with this id: where a link of the part leads. */
export const sectionAt = (part: Element, id: string | undefined): PartSection | undefined =>
  id ? sectionOf(Array.from(part.querySelectorAll('[id]')).find(element => element.id === id)) : undefined
