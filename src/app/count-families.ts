import BonusCards from '../assets/data/bonus.json'
import HummingbirdCards from '../assets/data/hummingbirds.json'
import Sides from '../assets/data/bird-side/index.json'
import { PAGE_PARTS, PagePart } from './bird-card/card-page-parts'
import type { View } from './bird-sightings/map-frame'
import { PLATES, ROBBIE, SILHOUETTES, hasPlate } from './store/asset-packs'
import { birdCards } from './store/card-data'
import type { SearchQuery } from './store/app.interfaces'
import { LANGUAGE_CODES } from './store/languages'
import { FLIGHTLESS_PRESSED, RANGE_PILLS } from './store/typed-range'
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
// the site's own list has one: in a card's number, and in the fixed label of a pill under a typed
// range (`filter-points-3-4`), which is the pill's and never a number that was typed.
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

/** The kinds of card a tile of the filters switches. */
export const CARD_KINDS = ['birds', 'hummingbirds', 'bonuses'] as const satisfies readonly (keyof SearchQuery['stats'])[]

/** The third tile of the way a beak points: the birds whose beak points neither way, which the query says by both switches off. */
export const BEAK_NEITHER = 'neither'

// The lists below are fixed words of the site's own, each written here once: no data file holds
// them. Each says which of a few things of the site it was, and none says anything of a visitor.

/** The displays the "Bird display" list of every build has, by the values the list itself goes by. */
export const DISPLAY_PACKS = [SILHOUETTES, ROBBIE, PLATES] as const

/**
 * The buttons of a first visit's line about its language: `english`, the way to English on a page
 * that is shown in the browser's language; `kept`, the button that keeps that language; `taken`,
 * the one button of a line that offers the browser's language on an English page.
 */
export const FIRST_VISIT_WAYS = ['english', 'kept', 'taken'] as const
export type FirstVisitWay = typeof FIRST_VISIT_WAYS[number]
/**
 * The two kinds of that line, by the rule's own words (store/language-choice.ts): the page is
 * shown in the browser's language, or offers it.
 */
export const FIRST_VISIT_LINES = ['shown', 'offered'] as const
export type FirstVisitLine = typeof FIRST_VISIT_LINES[number]

/**
 * What a rules question came to once it rested: the page calls its rulings close (`found`), or
 * says that no ruling is close (`nothing`).
 */
export const QUESTION_OUTCOMES = ['found', 'nothing'] as const
export type QuestionOutcome = typeof QUESTION_OUTCOMES[number]

/** The two forms a bird's page links to: the one that proposes the part about the bird, and the one that corrects it. */
export const PAGE_FORMS = ['propose', 'correct'] as const
export type PageForm = typeof PAGE_FORMS[number]

/**
 * The links of the footer, in the footer's order: who made the site, whose data it uses, the six
 * fonts, and the part of the README that says what is counted.
 */
export const FOOTER_LINKS = [
  'author', 'data', 'cardenio-modern', 'jost', 'open-sans', 'pangolin', 'amatic-sc', 'yellowtail', 'what-is-counted',
] as const
export type FooterLink = typeof FOOTER_LINKS[number]

/** The sites a bird's page links the bird on, in the order the links stand. */
export const SPECIES_SITES = ['ebird', 'all-about-birds', 'wikipedia'] as const
export type SpeciesSite = typeof SPECIES_SITES[number]

/**
 * The kinds of link to where something comes from: a ruling's source, the page of a plate's scan,
 * the text of a licence, the credit of a picture of "Fan art", and a source of the part about the
 * bird. Never the address.
 */
export const SOURCE_KINDS = ['ruling', 'scan', 'licence', 'fan-art', 'bird-part'] as const
export type SourceKind = typeof SOURCE_KINDS[number]
/** The kind every link of the part about the bird is that leaves the site and is not one of its row to the bird elsewhere. */
export const PART_SOURCE = 'bird-part' satisfies SourceKind

/**
 * How a result of Birdle was shared: by the device's own share sheet, by the clipboard, or by
 * neither (the text is then shown to be copied by hand).
 */
export const SHARE_WAYS = ['sheet', 'copied', 'failed'] as const
export type ShareWay = typeof SHARE_WAYS[number]
/**
 * Birdle's sheets, by the button that opens each: "How to play", "Results" in the page's head,
 * and "Your results" of a game that is over.
 */
export const BIRDLE_SHEETS = ['how-to-play', 'results', 'your-results'] as const

/** The maps a bird's page has: the range map of the part about the bird and a map of recorded sightings, one of them, or neither. */
export const PAGE_MAPS = ['both', 'range', 'sightings', 'none'] as const
export type PageMaps = typeof PAGE_MAPS[number]

/**
 * The kinds of file of the site that a page asks for after it has loaded, each with the folder
 * or the file it is asked for at (`fileKind`). A file that does not arrive is counted by its
 * kind and by nothing else of it.
 */
export const FILE_KINDS = ['language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings', 'birdle'] as const
export type FileKind = typeof FILE_KINDS[number]
/**
 * The kinds of file that the page of a card asks for, and for some of them only the page of a
 * card that has the thing: the plates' two files are asked for by the page of a bird that has a
 * plate, a file of the part about the bird by the page of a bird that has the part. So that such
 * a file did not arrive says something of the card, and it is told only where the card's own
 * number is (`CountService.met`). A language's file and Birdle's code are asked for by no card.
 */
export const CARD_FILES: readonly FileKind[] = ['bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings']
/**
 * What a press on the page of a card says of that card, of the names that were not sent before
 * 11 Dec 2026: the families whose member is something the card has (the kind of a source, the
 * site a bird is linked on, which of the two forms the page leads to), and the controls that only
 * some cards' pages have (a plate's credits, the note on texts that are not printed, a translated
 * ruling's English text, the sign that asks for a hand-made picture and the link to the form in
 * the place it opens). Where a card's own number is not sent, none of them is: a press there
 * says what it said before, the fixed name of a link, and nothing more of the card.
 */
export const CARDS_MEMBERS: readonly Family[] = ['link-source', 'link-species', 'bird-page-form']
export const SOME_CARDS_CONTROLS = [
  'plate-credits', 'translation-note', 'translation-english', 'ruling-original', 'correction-link',
  'art-wanted-sign', 'art-wanted-form',
] as const

/**
 * What a member of each family is, as the site's code has it. `CountService.used` takes a
 * control and, for a control that has a family, one of these.
 */
export interface Members {
  'filter-power': keyof SearchQuery['colors']
  'filter-food': keyof SearchQuery['food']
  'filter-nest': keyof SearchQuery['nest']
  /** The way a beak points: the two switches the query has, and the birds whose beak points neither way. */
  'filter-beak': keyof SearchQuery['beak'] | typeof BEAK_NEITHER
  /** A pill under the fields of a typed range, by its fixed label. Never a number that was typed. */
  'filter-points': string
  /** A pill of the wingspan, by its fixed label, or the button for the flightless birds. */
  'filter-wingspan': string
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
  /** The display picked in the "Bird display" list, by the list's own value for it. */
  'bird-display': string
  /** The language a visitor picked, by the site's code for it. */
  'language-picked': string
  'first-visit-way': FirstVisitWay
  'rulings-asked': QuestionOutcome
  'bird-page-form': PageForm
  'link-footer': FooterLink
  'link-species': SpeciesSite
  'link-source': SourceKind
  'birdle-share': ShareWay
  'birdle-sheet': typeof BIRDLE_SHEETS[number]
  /** A card whose page is drawn, by its number. */
  'view-card-bird': number
  'view-card-hummingbird': number
  'view-card-bonus': number
  /** The language the site is shown in, by the site's code for it. This family has no fixed name of its own. */
  'language-shown': string
  /** The kind of a first visit's line that is drawn. No fixed name of its own. */
  'first-visit-line': FirstVisitLine
  /** The maps the page of a bird has. No fixed name of its own. */
  'view-bird-maps': PageMaps
  /** The kind of a file that did not arrive. No fixed name of its own. */
  'error-file': FileKind
}
export type Family = keyof Members
/** The family of the language the site is shown in: its members are sent without a fixed name before them. */
export const SHOWN_IN = 'language-shown' satisfies Family
/**
 * The families of what a page met without a press: the first visit's line that is drawn, the
 * maps a bird's page has, a file that did not arrive. Like the language's, their members are
 * sent without a fixed name before them: each is one request, and no press stands behind it.
 */
export const MET = ['first-visit-line', 'view-bird-maps', 'error-file'] as const satisfies readonly Family[]
export type MetFamily = typeof MET[number]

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
  'filter-beak': () => [...Object.keys(query.beak), BEAK_NEITHER],
  'filter-points': () => RANGE_PILLS.points.map(pill => pill.label),
  'filter-wingspan': () => [...RANGE_PILLS.wingspan.map(pill => pill.label), FLIGHTLESS_PRESSED],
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
  'bird-display': () => DISPLAY_PACKS,
  'language-picked': () => LANGUAGE_CODES,
  'first-visit-way': () => FIRST_VISIT_WAYS,
  'rulings-asked': () => QUESTION_OUTCOMES,
  'bird-page-form': () => PAGE_FORMS,
  'link-footer': () => FOOTER_LINKS,
  'link-species': () => SPECIES_SITES,
  'link-source': () => SOURCE_KINDS,
  'birdle-share': () => SHARE_WAYS,
  'birdle-sheet': () => BIRDLE_SHEETS,
  'view-card-bird': () => numbers(birdCards),
  'view-card-hummingbird': () => numbers(HummingbirdCards),
  'view-card-bonus': () => numbers(BonusCards),
  'language-shown': () => LANGUAGE_CODES,
  'first-visit-line': () => FIRST_VISIT_LINES,
  'view-bird-maps': () => PAGE_MAPS,
  'error-file': () => FILE_KINDS,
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

let cards: Map<number, { kind: CardKind, part: boolean, plate: boolean }> | null = null
/** What a spec says of some cards in the place of the two lists (`tryCards`). Null on the site: nothing is said there. */
let tried: Map<number, { part?: boolean, plate?: boolean }> | null = null
/**
 * The card with this number: its kind, whether its page ends with the part about the bird (the
 * list in the bundle says which birds have one, by scientific name) and whether its page has a
 * historical plate (the pack's list in the bundle says which cards have one). Undefined for a
 * number no card has, which is where the app shows the list.
 */
export const cardOf = (number: number): { kind: CardKind, part: boolean, plate: boolean } | undefined => {
  if (!cards) {
    const withPart = (card: { 'Scientific name': string }) => Object.hasOwn(Sides.birds, card['Scientific name'])
    cards = new Map()
    for (const card of birdCards)
      cards.set(card.id, { kind: 'bird', part: withPart(card), plate: hasPlate(card.id) })
    for (const card of HummingbirdCards)
      cards.set(card.id, { kind: 'hummingbird', part: withPart(card), plate: hasPlate(card.id) })
    for (const card of BonusCards)
      cards.set(card.id, { kind: 'bonus', part: false, plate: false })
  }
  const card = cards.get(number)
  const spec = card && card.kind !== 'bonus' ? tried?.get(number) : undefined
  return spec ? { kind: card.kind, part: spec.part ?? card.part, plate: spec.plate ?? card.plate } : card
}

/**
 * For specs only: of the bird and hummingbird cards with these numbers, whether the card's page
 * ends with the part about the bird and whether it has a historical plate are what is said here,
 * until this is called again; what is not said of a card stays as the two lists have it. Without
 * an argument every card is as the lists have it. A card's kind is the data's whatever is said, a
 * bonus card has neither, and a number no card has stays no card. Nothing in the app calls this,
 * so nothing a visitor does can (test/count.test.mjs).
 */
export const tryCards = (known?: Iterable<readonly [number, { part?: boolean, plate?: boolean }]>): void => {
  tried = known ? new Map(known) : null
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

/**
 * Which of the three sites a bird is linked on, by the site's name as the page writes it ("eBird",
 * "All About Birds", "Wikipedia", and "Wikipedia (English)" where the article is the English one
 * on a page in another language): a word of the site's own, and never the link's address.
 */
export const speciesSite = (name: string | null | undefined): SpeciesSite | undefined => {
  // Without what stands in brackets after the name, and without the spaces and capitals of the name.
  const word = said(String(name ?? '').replace(/\s*\([^)]*\)\s*$/, '')).replaceAll('-', '')
  return SPECIES_SITES.find(site => word === site.replaceAll('-', ''))
}

/** Where each kind of file is asked for: the start of its address inside the site, as the code that asks for it writes it. */
const FILES: readonly (readonly [string, FileKind])[] = [
  ['assets/data/i18n/', 'language'],
  ['assets/data/bird-side/', 'bird-part'],
  ['assets/bird-side/map-base.svg', 'bird-part'],
  ['assets/data/bird-sightings/', 'sightings'],
  ['assets/data/plates.json', 'plates'],
  ['assets/data/plate-boxes.json', 'plates'],
  ['assets/data/community-art.json', 'fan-art'],
  ['assets/data/species/', 'species'],
  ['assets/data/rulings/', 'rulings'],
]
/**
 * The kind of file of the site a request is for, or undefined for any other request: one of a
 * few fixed words, by the folder or the file's name. Nothing else of the request is kept.
 */
export const fileKind = (asked: string | null | undefined): FileKind | undefined =>
  typeof asked === 'string' ? FILES.find(([start]) => asked.startsWith(start))?.[1] : undefined

/** The maps a bird's page has, from whether its part has a range map and whether the bird has a map of recorded sightings. */
export const pageMaps = (range: boolean, sightings: boolean): PageMaps =>
  range ? sightings ? 'both' : 'range' : sightings ? 'sightings' : 'none'
