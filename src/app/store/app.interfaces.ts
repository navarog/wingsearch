import { Suggestion } from './name-suggest'
import { LabelPart, Reading } from './sentence-search'

export interface AppState {
    birdCards: BirdCard[]
    bonusCards: BonusCard[]
    search: {
        birdCards: any
        bonusCards: any
        names: { suggest: (query: string, limit: number) => Suggestion[] }
        sentences: { read: (text: string, asText?: string[]) => Reading, isNameWord: (word: string) => boolean }
    }
    query: SearchQuery
    // The query the displayed cards were guessed for, when it matched nothing and they are the closest
    // names instead (see name-suggest.ts); null when they are what the query found.
    suggestionsFor: string | null
    // What the search read out of the query when it was read as a sentence; null when it was not.
    understood: Understood | null
    // No `rulingCards` beside these: the rulings corpus is derived from them and memoized in rulings.ts
    // rather than stored, so that a view which is off by default costs nothing until it is switched on.
    displayedCards: (BirdCard | BonusCard | RulingCard)[]
    displayedCardsHidden: (BirdCard | BonusCard | RulingCard)[]
    activeBonusCards: BonusCard[]
    expansion: Expansion
    swiftstart: boolean
    promoPack: PromoPack
    displayedStats: DisplayedStats
    scrollDisabled: boolean
    /** The site's own words in the language in use; `m` on a row a machine translated. */
    translatedContent: { [key: string]: { Translated: string, m?: boolean } }
    parameters: { [key: string]: {Value: unknown} }
    assetPack: string
    // The site's own language code ('en', 'de', 'da', ...), for anything that has to pick a file or
    // a URL by language rather than read a translated string -- the species links in the card dialog.
    language: string
}

/**
 * How a query that found nothing was read as a sentence (see sentence-search.ts), for the chips under
 * the search box. Nothing here is a filter: the filters are derived from the query on every search.
 */
export interface Understood {
    // One per phrase that became a filter. `words` is what a removed chip adds to `SearchQuery.asText`.
    chips: { words: string, label: LabelPart[] }[]
    // The leftover words as they were searched for; empty when the filters were all of it.
    text: string
    // The words are alternatives -- kinds of bird, `heron egret` -- rather than all wanted on one card.
    either: boolean
    // Leftover words that no card has, so the result does not depend on them.
    unused: string
    // The sentence set a beak direction (`facing left`), which the form's own row then does not show.
    beak?: boolean
}

/**
 * Whether a beak filter is on: the search's two beaks are not both on (one beak alone, or neither,
 * which lists the birds that face neither way; in the filters, the tile for left, for right or
 * for neither way is on), however it came to be so, or the search was read as a sentence that set
 * a beak. While it is, the list draws the beak mark of its cards (DisplayComponent hands this to
 * them); a card's page always draws it.
 */
export const beakFilterOn = ({ query, understood }: Pick<AppState, 'query' | 'understood'>): boolean =>
    (!!query?.beak && !(query.beak.left && query.beak.right)) || !!understood?.beak

export interface BirdCard {
    id: number
    'Common name': string
    'Native name': string
    'Scientific name': string
    Set: ExpansionType
    Pack: PackType
    Color: Color | null
    PowerCategory: PowerCategory | null
    'Power text': null | string
    Note: null | string
    Group: GroupType
    Benefit: BenefitType
    Predator: string | null
    Flocking: string | null
    'Bonus card': string | null
    'Victory points': number
    'Nest type': NestType
    'Egg limit': number
    Wingspan: string
    Forest: string | null
    Grassland: string | null
    Wetland: string | null
    Invertebrate: number | null
    Seed: number | null
    Fruit: number | null
    Fish: number | null
    Nectar: number | null
    Rodent: number | null
    'Wild (food)': number | null
    '/ (food cost)': string | null
    '* (food cost)': string | null
    'Total food cost': number
    'Beak direction': BeakDirection | null
    'Swift Start': string | null
    // The Fan Art Pack's alternate card for this bird, recorded on the regular card's row: `X` when there
    // is one, and that card's own flavour text and beak direction. Absent on hummingbirds. See fan-art.ts.
    'Fan Art Pack?': string | null
    'Fan Art flavor text': string | null
    'Fan art beak direction': BeakDirection | null
    Anatomist: string | null
    Cartographer: string | null
    Historian: string | null
    Photographer: string | null
    'Backyard Birder': string | null
    'Bird Bander': string | null
    'Bird Counter': string | null
    'Bird Feeder': string | null
    'Caprimulgiform Specialist': string | null
    'Diet Specialist': string | null
    'Enclosure Builder': string | null
    Falconer: string | null
    'Fishery Manager': string | null
    'Food Web Expert': string | null
    Forester: string | null
    'Large Bird Specialist': string | null
    'Nest Box Builder': string | null
    'Omnivore Expert': string | null
    'Passerine Specialist': string | null
    'Platform Builder': string | null
    'Prairie Manager': string | null
    Rodentologist: string | null
    rulings: Ruling[]
    additionalRulings: Ruling[]
    Viticulturalist: string | null
    'Wetland Scientist': string | null
    'Wildlife Gardener': string | null
    'Small Clutch Specialist': string | null
    'Endangered Species Protector': string | null
    CardType: CardType
    /** In another language than English: the texts the language file has for this card (see `englishOnly`). */
    translated?: string[]
    /** The texts among them that a machine translated (see `writerOf`). */
    m?: string[]
    /** The texts among them that people wrote and no printed edition has, each with their credit. */
    c?: { [text: string]: string }
    /** The texts among them that are a visitor's own wording, each with the number of the issue it was sent with. */
    v?: { [text: string]: number }
}

export enum CardType {
    Bird = 'Bird',
    Hummingbird = 'Hummingbird',
    Bonus = 'Bonus',
    Ruling = 'Ruling',
}

export function isBirdCard(object: any): object is BirdCard {
    return object?.CardType === CardType.Bird
}

export function isHummingbirdCard(object: any): object is BirdCard {
    return object?.CardType === CardType.Hummingbird
}

export function isBirdOrHummingbirdCard(object: any): object is BirdCard {
    return isBirdCard(object) || isHummingbirdCard(object)
}

export enum Color {
    Brown = 'brown',
    Pink = 'pink',
    Teal = 'teal',
    White = 'white',
    Yellow = 'yellow',
}

export enum NestType {
    Bowl = 'bowl',
    Cavity = 'cavity',
    Ground = 'ground',
    None = 'none',
    Platform = 'platform',
    Wild = 'wild',
}

export enum BeakDirection {
    Left = 'L',
    LeftLeft = 'LL',
    LeftRight = 'LR',
    Neither = 'N',
    Right = 'R',
}

export const LeftBeakDirections = [
    BeakDirection.Left,
    BeakDirection.LeftLeft,
    BeakDirection.LeftRight
]

export const RightBeakDirections = [
    BeakDirection.LeftRight,
    BeakDirection.Right
]

export enum PowerCategory {
    CachingFood = 'Caching Food',
    CardDrawing = 'Card-drawing',
    EggLaying = 'Egg-laying',
    Flocking = 'Flocking',
    FoodFromBirdfeeder = 'Food from Birdfeeder',
    FoodFromSupply = 'Food from Supply',
    FoodRelated = 'Food-related',
    HuntingAndFishing = 'Hunting and Fishing',
    HuntingFishing = 'Hunting/Fishing',
    Other = 'Other',
    PowerCategoryHuntingAndFishing = 'Hunting and fishing',
    Tucking = 'Tucking',
}

export interface Ruling {
    // Row id in scripts/rulings/rulings.tsv, so a line on the site can be traced back to the
    // comment it came from. Not rendered; see src/app/store/rulings.spec.ts.
    id: string
    text: string
    source: string
    // True where the repository's records show that the text was drafted with a language model
    // (scripts/rulings/drafted.py has the grounds). The note beside the ruling says so. Absent or
    // false says nothing either way: no record shows who worded that text.
    modelDrafted?: boolean
    // True where the records show that the ruling stood before the rulings pipeline and that a
    // language model changed its words since. The note says "edited" then and not "drafted". No
    // ruling has both.
    modelEdited?: boolean
}

/**
 * A general ruling as `general.json` holds it: a `Ruling` plus the heading its TSV row gave it, which
 * only the general ones have. Birds reference these by row index rather than carrying a copy -- see
 * card-data.ts, which resolves the references before anything else sees a card.
 */
export interface GeneralRuling extends Ruling {
    name: string
}

/**
 * One ruling turned around: the cards carry their rulings, and this carries a ruling's cards, so that
 * the same corpus can be searched from either end (issue #46). Built by `buildRulingCards` in
 * rulings.ts from the same `rulings`/`additionalRulings` arrays the detail dialogs render, which is why
 * nothing here is a new contract with the data pipeline -- the only addition was the ruling id in
 * general.json, so a general ruling can be titled.
 */
export interface RulingCard extends Ruling {
    /**
     * The FlexSearch document id, and the only unique handle a ruling has. The ruling id is not one:
     * three ids (20201003, 20201116a, 20210199a) carry more than one general row, because one comment
     * can settle several rules and the fan-out predicate in general_map.py is keyed per id, not per row.
     */
    key: number
    /** The general ruling's heading from general.json; null for a ruling that belongs to named cards. */
    name: string | null
    cards: (BirdCard | BonusCard)[]
    CardType: CardType
}

export function isRulingCard(object: any): object is RulingCard {
    return object?.CardType === CardType.Ruling
}

export interface BonusCard {
    id: number
    'Bonus card': string
    Set: ExpansionType
    Automa: string | null
    Condition: string
    'Explanatory text': null | string
    VP: string
    '%': number | string
    Note: null | string
    'VP Average': number
    birdIds?: number[]
    rulings: Ruling[]
    additionalRulings: Ruling[]
    CardType: CardType
    /** In another language than English: the texts the language file has for this card (see `englishOnly`). */
    translated?: string[]
    /** The texts among them that a machine translated (see `writerOf`). */
    m?: string[]
    /** The texts among them that people wrote and no printed edition has, each with their credit. */
    c?: { [text: string]: string }
    /** The texts among them that are a visitor's own wording, each with the number of the issue it was sent with. */
    v?: { [text: string]: number }
}

/**
 * Whether the site has a card's text (`'Common name'`, `'Power text'`, ...) in English only. A language
 * file holds some of a card's texts and not others, and a text it lacks is shown in English; the
 * element that shows it says so (`appEnglish`). On the English site this is true of every text, and
 * nothing is marked there.
 */
export const englishOnly = (card: { translated?: string[] }, text: string): boolean =>
    !card?.translated?.includes(text)

/**
 * Who wrote a translation that is not a printed edition's: a machine, people, with their credit, or
 * a visitor, whose own wording came with an issue of that number and is credited to nobody.
 */
export type Writer = { by: 'machine' } | { by: 'people', credit: string } | { by: 'visitor', issue: number }

/** What a card says of who wrote its texts: the texts the language has, and the marks beside them. */
type Marked = { translated?: string[], m?: string[], c?: { [text: string]: string }, v?: { [text: string]: number } }

/**
 * Who wrote a card's text (`'Common name'`, `'Power text'`, ...) as the language file has it, where
 * that is not the printed edition: the builder of the language files says so beside the text (`m`,
 * `c`, `v`), and `setLanguage` carries its marks onto the card. Null for a text of the printed edition,
 * for a text the language lacks, which is shown in English, and for every text of the English site.
 * A visitor's own wording is said first: it is never shown as a list's name or as a text by players.
 */
export const writerOf = (card: Marked, text: string): Writer | null => {
    if (!card?.translated?.includes(text))
        return null
    if (card.v && text in card.v)
        return { by: 'visitor', issue: card.v[text] }
    if (card.c && text in card.c)
        return { by: 'people', credit: card.c[text] }
    return card.m?.includes(text) ? { by: 'machine' } : null
}

/** A card's texts that are not the printed edition's, in the order the card lists its translated texts. */
export const notPrinted = (card: Marked): string[] =>
    (card?.translated ?? []).filter(text => writerOf(card, text) !== null)

export function isBonusCard(object: any): object is BonusCard {
    return object?.CardType === CardType.Bonus
}

export enum ExpansionType {
    Core = 'core',
    European = 'european',
    Oceania = 'oceania',
    Asia = 'asia',
    Americas = 'americas'
}

export enum PackType {
    promoAsia = 'promoAsia',
    promoCA = 'promoCA',
    promoEurope = 'promoEurope',
    promoNZ = 'promoNZ',
    promoUS = 'promoUS',
    promoUK = 'promoUK'
}

export interface Expansion {
    core: boolean,
    european: boolean,
    oceania: boolean,
    asia: boolean,
    americas: boolean
}

export interface PromoPack {
    promoAsia: boolean,
    promoCA: boolean,
    promoEurope: boolean,
    promoNZ: boolean,
    promoUS: boolean,
    promoUK: boolean
}

/**
 * The entire search form, which `SearchComponent` owns as mutable component state and re-dispatches
 * whole on every control change. The reducer keeps the last one in `AppState.query` so that actions
 * which invalidate the results without touching the form -- a language change, which rewrites the
 * name-derived bonus card flags -- can re-run the search instead of guessing.
 */
/**
 * A filter of steps, each pressed by itself (the eggs a bird holds, what a bird costs): the lowest
 * and the highest number that is pressed, and in `only` the numbers themselves where they are not
 * every number between the two. Without `only` it is the range it always was.
 */
export interface Steps {
    min: number,
    max: number,
    only?: number[]
}

export interface SearchQuery {
    main: string,
    bonus: number[],
    stats: {
        habitat: {
            forest: number,
            grassland: number,
            wetland: number
        },
        birds: boolean,
        bonuses: boolean,
        hummingbirds: boolean,
        // Off by default, and the only one of these that adds rather than filters: the rulings view is
        // a second corpus rather than a subset of the cards. See `applySearch` in app.reducer.ts.
        rulings: boolean
    },
    expansion: Expansion,
    promoPack: PromoPack,
    eggs: Steps,
    points: {
        min: number,
        max: number
    },
    wingspan: {
        min: number,
        max: number,
        // The birds whose wingspan is printed as `*`, the flightless ones, pass every range. This says
        // them the other way: `only` shows them alone, and `out` takes them out of the list.
        flightless?: 'only' | 'out'
    }
    foodCost: Steps
    colors: {
        brown: boolean,
        pink: boolean,
        white: boolean,
        teal: boolean,
        yellow: boolean
    },
    food: {
        invertebrate: number,
        seed: number,
        fruit: number,
        fish: number,
        rodent: number,
        nectar: number,
        'wild (food)': number,
        'no-food': number
    },
    nest: {
        bowl: boolean,
        cavity: boolean,
        ground: boolean,
        none: boolean,
        platform: boolean,
        wild: boolean
    },
    beak: {
        left: boolean,
        right: boolean
    },
    // Narrows the birds to the ones the Fan Art Pack has a card for. Optional because a query from before
    // it existed means "off", which is also how the reducer reads it.
    fanArt?: boolean
    // Phrases of `main` the player does not want read as filters: removing a chip under the search box
    // adds its words here, and they are searched as plain text from then on. See sentence-search.ts.
    asText?: string[]
}

export interface DisplayedStats {
    birdCards: number
    hummingbirdCards: number
    bonusCards: number
    rulingCards: number
    // How many of the birds on display have a Fan Art Pack card -- the figure on the filter's toggle.
    fanArtCards: number
    habitat: {
        forest: number
        grassland: number
        wetland: number
    }
}

export enum GroupType {
    Bee = 'bees & mountaingems',
    Brilliant = 'brilliants & coquettes',
    Emerald = 'emeralds',
    Mango = 'mangoes',
    Topaz = 'topazes, jacobins, & hermits'
}
export enum BenefitType {
    Card = 'card',
    Nectar = 'nectar',
    Egg = 'egg',
    Row = 'row',
    Advance = 'advance'
}
