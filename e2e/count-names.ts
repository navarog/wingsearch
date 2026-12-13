import { readFileSync, readdirSync } from 'node:fs'

// The names the count without cookies is told of the use of the site, as the source has them.
//
// The fixed names are three lists of src/app/count.service.ts: the controls (`CONTROL_NAMES`),
// the screens (`VIEW_NAMES`) and what a page can meet without a press (`STATE_NAMES`). Beside a
// fixed name a second one can say which one of the site's own things it was, a member of a
// family: the families are the lists of src/app/count-families.ts, and their members are read
// here from the same data that file reads them from, or written here once more where they are
// fixed words of the code. The browser tests read all of it as text, as test/count.test.mjs does: the service
// itself is a part of the app and is not loaded by a test's own code. A name added to a list, a
// card added to the data, is known here without a line of a test changing.

const read = (file: string) => readFileSync(file, 'utf8')
const json = (file: string) => JSON.parse(read(file))
const service = read('src/app/count.service.ts')
const listOf = (name: string): string[] => {
  const list = new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\n\\] as const`).exec(service)
  if (!list) throw new Error(`src/app/count.service.ts has no list ${name}: the tests of the count cannot tell its names from any other`)
  return [...list[1].matchAll(/^\s*'([^']*)',$/gm)].map(([, name]) => name)
}

/** Every name of a control, in the list's order. */
export const CONTROL_NAMES: string[] = listOf('CONTROL_NAMES')
/** Every name of a screen that is drawn, in the list's order. */
export const VIEW_NAMES: string[] = listOf('VIEW_NAMES')
/** Every fixed name of what a page can meet without a press, in the list's order. */
export const STATE_NAMES: string[] = listOf('STATE_NAMES')

/** Whether a name a request carries (its field `p`) is a control's fixed name. */
export const isControl = (name: string) => CONTROL_NAMES.includes(name)
/** Whether it is a screen's fixed name. */
export const isView = (name: string) => VIEW_NAMES.includes(name)

/** A member as a name says it: small letters, digits and hyphens. The app's own rule is `said` in count-families.ts. */
const said = (member: string | number) => String(member).replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** The search form as a first visit shows it: an object written out in view-address.ts, read as the object it is. */
const query = new Function(`return (${/export const defaultQuery = \(\): SearchQuery => \((\{[\s\S]*?\n\})\)/.exec(read('src/app/store/view-address.ts'))[1]})`)()
const parts: string[] = readdirSync('src/assets/data/bird-side').filter(name => name.endsWith('.json') && name !== 'index.json')
  .map(name => json(`src/assets/data/bird-side/${name}`).part)
const inOrder = (found: string[][]) => [...new Set(found.flat())]
const SECTIONS = inOrder(parts.map(part => [...part.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map(([, id]) => id)))
const ids = (file: string): number[] => json(file).map((card: { id: number }) => card.id)
/** The pills under the fields of a typed range, each by its fixed label, as the table of typed-range.ts writes them. */
const pillsOf = (range: 'points' | 'wingspan'): string[] => {
  const table = new RegExp(`\\n {4}${range}: \\[\\n([\\s\\S]*?)\\n {4}\\],`).exec(read('src/app/store/typed-range.ts'))
  if (!table) throw new Error(`src/app/store/typed-range.ts has no table of the pills of ${range}`)
  return [...table[1].matchAll(/label: '([^']*)'/g)].map(([, label]) => label)
}

/** Each family's members as the site's data has them, in the data's order. */
const VALUES: Record<string, (string | number)[]> = {
  'filter-power': Object.keys(query.colors),
  'filter-food': Object.keys(query.food),
  'filter-nest': Object.keys(query.nest),
  'filter-beak': [...Object.keys(query.beak), 'neither'],
  'filter-points': pillsOf('points'),
  'filter-wingspan': [...pillsOf('wingspan'), 'flightless'],
  'filter-expansions': Object.keys(query.expansion),
  'filter-packs': Object.keys(query.promoPack),
  'filter-card-kinds': Object.keys(query.stats).filter(key => typeof query.stats[key] === 'boolean' && key !== 'rulings'),
  'filter-habitats': Object.keys(query.stats.habitat),
  'bonus-filter': ids('src/assets/data/bonus.json'),
  'bird-part-jump': SECTIONS.filter(section => section !== 'sources'),
  'bird-part-box': SECTIONS,
  'bird-map-switched': ['seen', 'range'],
  'card-page-jump': new Function(`return ${/export const PAGE_PARTS = (\[[^\]]*\]) as const/.exec(read('src/app/bird-card/card-page-parts.ts'))[1]}`)(),
  'search-typed': ['text', 'names', 'sentence', 'nothing'],
  'bird-display': ['silhouette', 'robbie', 'plates'],
  'language-picked': json('i18n/languages.json').map((language: { code: string }) => language.code),
  'first-visit-way': ['english', 'kept', 'taken'],
  'rulings-asked': ['found', 'nothing'],
  'bird-page-form': ['propose', 'correct'],
  'link-footer': ['author', 'data', 'cardenio-modern', 'jost', 'open-sans', 'pangolin', 'amatic-sc', 'yellowtail', 'what-is-counted'],
  'link-species': ['ebird', 'all-about-birds', 'wikipedia'],
  'link-source': ['ruling', 'scan', 'licence', 'fan-art', 'bird-part'],
  'birdle-share': ['sheet', 'copied', 'failed'],
  'birdle-sheet': ['how-to-play', 'results', 'your-results'],
  'view-card-bird': ids('src/assets/data/master.json'),
  'view-card-hummingbird': ids('src/assets/data/hummingbirds.json'),
  'view-card-bonus': ids('src/assets/data/bonus.json'),
  'language-shown': json('i18n/languages.json').map((language: { code: string }) => language.code),
  'first-visit-line': ['shown', 'offered'],
  'view-bird-maps': ['both', 'range', 'sightings', 'none'],
  'error-file': ['language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings', 'birdle'],
}
/** The families of what a page met without a press: their members are sent alone, like the fixed names of `STATE_NAMES`. */
export const MET_FAMILIES = ['first-visit-line', 'view-bird-maps', 'error-file']
const listed = [.../const VALUES: [^\n]*= \{([\s\S]*?)\n\}/.exec(read('src/app/count-families.ts'))[1].matchAll(/^\s*'([a-z-]+)': \(\) =>/gm)]
  .map(([, family]) => family)
if (listed.join() !== Object.keys(VALUES).join())
  throw new Error(`src/app/count-families.ts has the families ${listed.join(', ')}: e2e/count-names.ts reads the data for others`)

/** The families, in the order of count-families.ts. */
export const FAMILIES: string[] = Object.keys(VALUES)
/** The name a member of a family is sent under, from the value the site's data has for it. */
export const member = (family: string, value: string | number) => `${family}-${said(value)}`
/** Every name a family can be sent under, in the data's order. */
export const membersOf = (family: string): string[] => VALUES[family].map(value => member(family, value))
const MEMBERS = new Map(FAMILIES.flatMap(family => membersOf(family).map(name => [name, family] as const)))
/** The family a name is a member's name of, or undefined. */
export const familyOf = (name: string): string | undefined => MEMBERS.get(name)
/** Whether a name is a member's: which one of the site's own things it was. */
export const isMember = (name: string) => MEMBERS.has(name)
/** Whether it is a card's own name: the page of the card with that number was drawn. */
export const isCard = (name: string) => /^view-card-(bird|hummingbird|bonus)$/.test(MEMBERS.get(name) ?? '')
/** Whether it says which language the site is shown in. */
export const isLanguage = (name: string) => MEMBERS.get(name) === 'language-shown'

/**
 * A card as the count names its page: its kind, its number, and whether its page ends with the
 * part about the bird. And what the page of a bird or a hummingbird meets without a press: a
 * historical plate or none, a picture in its "Fan art" part (Robbie's drawing or a player's), and
 * which maps it has (the range map of the part about the bird, the map of recorded sightings).
 *
 * Everything of it is read from the files the app reads, so a test takes a bird by what the
 * data says of it today (`cardsOf('bird').find(...)`) and never by its name: the next bird that
 * gets a plate, a map or the part changes which bird a test takes, and no test.
 */
export interface Drawn {
  kind: 'bird' | 'hummingbird' | 'bonus', number: number, part: boolean
  plate: boolean, fanArt: boolean, maps: 'both' | 'range' | 'sightings' | 'none'
  /** Its scientific name, by which the list of the parts and the list of the sightings name a bird (none for a bonus card). */
  scientific: string
  /** The two maps one by one: the range map of its part, and its map of recorded sightings. */
  range: boolean, seen: boolean
  /** Whether Robbie drew it: the one picture of fan art that is there without the players' file. */
  drawing: boolean
  /** Whether the credit of its plate has the line of a licence, with the link to the licence's text. */
  licensed: boolean
  /** Whether its page shows a ruling whose source is an address, which is a link. */
  ruled: boolean
  /** On how many other sites the bird is linked under its card, in English. */
  sites: number
}
const withPart: Record<string, string> = json('src/assets/data/bird-side/index.json').birds
/** The name of the files of the part about the bird with this scientific name, or nothing for a bird the list in the bundle does not name. */
export const partFilesOf = (scientific: string): string | undefined => Object.hasOwn(withPart, scientific) ? withPart[scientific] : undefined
/** The packs' index: for each pack the cards it has a picture of, by number (src/app/store/asset-packs.ts reads it the same way). */
const packs: Record<string, Record<string, boolean>> = json('src/assets/data/extra-assets.json')
const players = Object.keys(json('src/assets/data/community-art.json').pictures).map(Number)
const sightings: Record<string, unknown> = json('src/assets/data/bird-sightings/index.json').birds ?? {}
/** The plates' credits, by the card's number (src/app/plates/plates.service.ts reads the file the same way). */
const credits: Record<string, { licence?: unknown }> = json('src/assets/data/plates.json').plates
/** The species links, by scientific name: a key for each site the bird is linked on (src/app/species-links/species-links.service.ts). */
const species: Record<string, Record<string, string>> = json('src/assets/data/species/en.json')
/** The general rulings, which a bird's card names by their rows (src/app/store/card-data.ts). */
const general: Record<string, { source?: string }> = json('src/assets/data/general.json')
/** Whether the part about that bird has a range map, as the page reads it from the part's own markup (src/app/count-part.ts). */
const rangeMap = (scientific: string) => Object.hasOwn(withPart, scientific)
  && (json(`src/assets/data/bird-side/${withPart[scientific]}.json`).part as string).includes('<div class="sx-map"')
/** The name of a page's maps, of the family `view-bird-maps`, by which of the two maps the page draws. */
export const mapsOf = (range: boolean, seen: boolean): Drawn['maps'] => range && seen ? 'both' : range ? 'range' : seen ? 'sightings' : 'none'
interface Card { id: number, 'Scientific name'?: string, rulings?: { source?: string }[], additionalRulings?: number[] }
const CARDS = new Map<number, Drawn>((['bird', 'hummingbird', 'bonus'] as const).flatMap(kind =>
  json(`src/assets/data/${{ bird: 'master', hummingbird: 'hummingbirds', bonus: 'bonus' }[kind]}.json`)
    .map((card: Card) => {
      const scientific = kind === 'bonus' ? '' : card['Scientific name']
      const [range, seen] = kind === 'bonus' ? [false, false] : [rangeMap(scientific), Object.hasOwn(sightings, scientific)]
      const plate = kind !== 'bonus' && !!packs.plates?.[card.id]
      const drawing = kind !== 'bonus' && !!packs.robbie?.[card.id]
      const sources = [...(card.rulings ?? []), ...(card.additionalRulings ?? []).map(row => general[row])].map(ruling => ruling?.source ?? '')
      const drawn: Drawn = {
        kind, number: card.id, part: kind !== 'bonus' && Object.hasOwn(withPart, scientific),
        plate, fanArt: drawing || (kind !== 'bonus' && players.includes(card.id)), maps: mapsOf(range, seen),
        scientific, range, seen, drawing, licensed: plate && !!credits[card.id]?.licence,
        ruled: sources.some(source => /^https?:\/\//.test(source)),
        sites: kind === 'bonus' || !Object.hasOwn(species, scientific) ? 0 : ['e', 'a', 'w'].filter(site => species[scientific][site]).length,
      }
      return [card.id, drawn] as const
    })))
/** The card with this number, as the card data and the list of the birds that have the part say it. The app's own is `cardOf` in count-families.ts. */
export const cardOf = (number: number): Drawn => {
  const card = CARDS.get(number)
  if (!card) throw new Error(`the card data has no card ${number}`)
  return card
}
/**
 * The names the page of a card says of what it meets without a press, the first time it is drawn after a page load: a plate or
 * none, a picture of fan art, and its maps. None for a bonus card. (The app's own are `tellStates` and `holds` in count.service.ts.)
 */
export const metBy = (card: Drawn): string[] => card.kind === 'bonus' ? []
  : [card.plate ? 'view-plate' : 'view-no-plate', ...(card.fanArt ? ['view-fan-art'] : []), `view-bird-maps-${card.maps}`]
/**
 * The same of a page for which a file of that kind did not arrive (a member of `error-file`). The name of the maps says which
 * maps the page drew: without the bird's file of the part no range map, and without the list of the sightings no map of
 * sightings. Without the players' file the one picture of fan art is Robbie's drawing. A plate is told from the pack's list in
 * the bundle, so the plates' files change nothing.
 */
export const metWithout = (card: Drawn, kind: string): string[] => metBy({
  ...card,
  fanArt: kind === 'fan-art' ? card.drawing : card.fanArt,
  maps: mapsOf(card.range && kind !== 'bird-part', card.seen && kind !== 'sightings'),
})
/** Every card of a kind, in the data's order. */
export const cardsOf = (kind: Drawn['kind']): Drawn[] => [...CARDS.values()].filter(card => card.kind === kind)

/**
 * Whether a name says what a page met without a press: a plate on a bird's page, an empty list,
 * a file that did not arrive. A fixed name of `STATE_NAMES`, or a member of one of the three
 * families beside it.
 */
export const isMet = (name: string) => STATE_NAMES.includes(name) || MET_FAMILIES.includes(MEMBERS.get(name) ?? '')

/** Whether a name a request carries is a name of use: a control's, a screen's, a member's or one of what a page met. */
export const isUse = (name: string) => isControl(name) || isView(name) || isMember(name) || isMet(name)
