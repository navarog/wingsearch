import { PageMaps, SpeciesSite, pageMaps, speciesSite } from './count-families'

/**
 * Which of the three sites a link of the row at the end of a bird's part leads to: eBird, All
 * About Birds or Wikipedia. The part is markup from a file, and what tells its three links apart
 * is the word each carries, as the bird's file wrote it. `labels` are the part's own words that
 * the page can show in another language, each with its element, so such a word is read from
 * there and any other from the link itself. The link's address is not read.
 */
export const siteOf = (link: Element | null | undefined, labels: readonly (readonly [Element, string])[] = []): SpeciesSite | undefined =>
  speciesSite(labels.find(([element]) => element === link)?.[1] ?? link?.textContent)

/**
 * Which maps the page of a bird or a hummingbird has: the range map of its part about the bird,
 * which is the part's one `div.sx-map`, and the map of recorded sightings. Read from the two
 * answers the page has when it draws the part, and from nothing of the bird.
 */
export const mapsOf = (side: { part: string } | null | undefined, seen: unknown): PageMaps =>
  pageMaps(!!side?.part.includes('<div class="sx-map"'), !!seen)
