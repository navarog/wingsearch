import { ROBBIE, cardArtUrl, hasRobbieDrawing } from '../store/asset-packs'
import { birdCards as EnglishBirdCards } from '../store/card-data'
import EnglishHummingbirdCards from '../../assets/data/hummingbirds.json'
import { LICENCES } from './fan-art-words'

export * from './fan-art-words'

// What the "Fan art" part of a bird's page is made of, as plain functions: the pictures a card has
// here, and beside this file (fan-art-words.ts) the words of their credits and the address of the
// form a player sends a picture with.
//
// The part is on every bird's and every hummingbird's page and does not follow "Bird display": that
// choice is about the cards. So nothing here is asked which pack is chosen.

/** A picture's record in `assets/data/community-art.json`, as `scripts/bird-art/bird-art.mjs` writes it. */
export interface CommunityRecord {
  bird: string
  scientific: string
  /** The name to credit, exactly as its sender typed it. A stranger's text: shown as text, never as markup. */
  name: string
  /** The link for the name: one `https` address. It goes into an `href` and nowhere else. */
  link?: string
  licence: string
  /** The day the picture was sent, `YYYY-MM-DD`. */
  date: string
  issue: number
  changes: string
  sha256: string
}

/** `assets/data/community-art.json`: the record of each picture a player sent, by card id. */
export interface CommunityArt {
  about?: string
  pictures: Record<string, CommunityRecord>
}

/** The file with the players' pictures' records. It is the pack's index too: a card has a picture when its id is a key. */
export const COMMUNITY_ART = 'assets/data/community-art.json'

/** One picture of the part, with what its credit needs. */
export interface FanArtPicture {
  /** What tells one picture of a page from another. */
  key: string
  src: string
  /** The file's own size, so that its place has its shape before it arrives. */
  width: number
  height: number
  /** The name its text alternative gives. */
  artist: string
  /** A player's picture has its record; Robbie's drawing has the site's own credit. */
  record?: CommunityRecord
  /** The record's link, when it is an address a credit may link to. */
  link?: string
  /**
   * The licence a player's picture is under, as its credit names it. A player's picture without one
   * is shown by its artist's permission, and its credit says that in the licence's place.
   */
  licence?: { name: string, href: string }
}

/** The size of each of Robbie's drawings, and the size `scripts/bird-art` stores a player's picture at. */
const ROBBIE_SIZE = { width: 671, height: 1028 }
const COMMUNITY_SIZE = { width: 680, height: 1020 }

// The import takes one `https` address and stores it as a browser writes it. The file is still data
// from outside the bundle, so the page looks again: anything else is shown as a name without a link.
const linkOf = (record: CommunityRecord): string | undefined =>
  typeof record.link === 'string' && /^https:\/\/[^\s"'<>`\\]+$/i.test(record.link) ? record.link : undefined

/** The order the players' pictures of one bird stand in: the oldest first, so that a new one comes last. */
export const oldestFirst = (a: Pick<CommunityRecord, 'date' | 'issue'>, b: Pick<CommunityRecord, 'date' | 'issue'>): number =>
  String(a.date).localeCompare(String(b.date)) || a.issue - b.issue

/**
 * The records of the players' pictures of one card, oldest first. The pack holds one picture a
 * card today, so this is a list of one or of none; the part is built for a list.
 * A record whose licence the site has no words for is left out: a picture is not shown without its credit.
 * The words are `LICENCES`: a licence's name and page, or for the artist's permission the sentence that says so.
 */
export const communityRecords = (art: CommunityArt | null | undefined, id: number): CommunityRecord[] => {
  const record = art?.pictures?.[String(id)]
  const usable = (one: CommunityRecord) => !!one && typeof one === 'object' && typeof one.name === 'string' && !!one.name.trim()
    && Object.hasOwn(LICENCES, one.licence)
  return [record].filter(usable).sort(oldestFirst)
}

/**
 * The pictures of a card's "Fan art" part, in the order they stand in: Robbie's drawing, then the
 * players' pictures, oldest first. `art` is the players' file, or nothing while it is not known.
 */
export const fanArtPictures = (id: number, art: CommunityArt | null | undefined): FanArtPicture[] => [
  ...(hasRobbieDrawing(id) ? [{ key: ROBBIE, src: cardArtUrl(ROBBIE, id), ...ROBBIE_SIZE, artist: 'Robbie' }] : []),
  ...communityRecords(art, id).map((record): FanArtPicture => ({
    key: `player ${record.issue}`,
    src: `assets/cards/birds-community/${id}.webp`,
    ...COMMUNITY_SIZE,
    artist: record.name,
    record,
    link: linkOf(record),
    licence: LICENCES[record.licence] ?? undefined,
  })),
]

let englishNames: Map<number, string>

/**
 * A card's English name, as the card prints it. The form is sent with this name in every language:
 * the name on the page is the visitor's language's, which is theirs and not the card's.
 */
export const englishName = (id: number): string | undefined => {
  englishNames ??= new Map<number, string>([...EnglishBirdCards, ...EnglishHummingbirdCards]
    .map((card): [number, string] => [card.id, card['Common name']]))
  return englishNames.get(id)
}
