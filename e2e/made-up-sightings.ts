import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { BrowserContext, Page, Route } from '@playwright/test'
import { fromOwnServer } from './own-server'

// MADE-UP maps of recorded sightings, for the tests of the frame that a bird's two maps share.
//
// The site has no bird with such a map until a download of counts is taken in, and the way in refuses
// made-up counts (scripts/bird-side/sightings/sightings_take_in.py). So the tests answer the site's
// requests for the sightings' files themselves, with files that scripts/bird-side/sightings/made_up_site.py
// makes when a test first asks: into a folder of the system's temporary files, outside the repository
// and outside every build (the program refuses any other place), once for each worker.
//
// **A page that is served these files carries the words "Made-up counts, not data" over every such map**:
// `serveMadeUp` is the one door, and it lays the band with the files. The band is the tests' own, laid over
// the picture with a style: a made-up piece as the tool writes it holds the band as a rectangle and a line
// of text inside the picture, which the site's lists of what a page is made of do not hold, and no list is
// widened for a made-up map. The words are in the piece's heading and in its picture's description too.

/** A bird of the made-up counts, as made_up_site.py says it in birds.json. */
export interface MadeUpBird {
  card: number
  bird: string
  scientific: string
  /** The name of the bird's files, or null for a bird that gets no map. */
  slug: string | null
  /** The hexagons its map draws. */
  hexagons: number
  records: number
  /** Whether the bird has the part "The bird" on the site. */
  part: boolean
  /** Whether it gets the view. */
  view: boolean
}

const ROOT = join(__dirname, '..')
let made: { folder: string, birds: MadeUpBird[] } | null = null

/** The folder of the made-up files and the birds they are about. Made at the first call, which takes a few seconds. */
export function madeUp(): { folder: string, birds: MadeUpBird[] } {
  if (!made) {
    const folder = mkdtempSync(join(tmpdir(), 'made-up-sightings-'))
    process.on('exit', () => rmSync(folder, { recursive: true, force: true }))
    execFileSync('python3', ['-I', '-B', join(ROOT, 'scripts/bird-side/sightings/made_up_site.py'), folder], { stdio: 'pipe' })
    made = { folder, birds: JSON.parse(readFileSync(join(folder, 'birds.json'), 'utf8')).birds }
  }
  return made
}

/** A made-up bird by the name on its card. */
export const madeUpBird = (name: string) => madeUp().birds.find(bird => bird.bird === name)

/** What a made-up file holds, as the test's own to change: `index` for the list, or the name of a bird's files. */
export const madeUpFile = (name: string) => JSON.parse(readFileSync(join(madeUp().folder, 'site', `${name}.json`), 'utf8'))

/** The words every picture of a made-up map carries. */
export const BAND = 'Made-up counts, not data'

// The band: across the map, over the picture, taking no press.
const BAND_STYLE = `app-bird-side figure.mapfig:has(> svg.seenmap) { position: relative }
app-bird-side figure.mapfig:has(> svg.seenmap)::after {
  content: '${BAND}'; position: absolute; left: 0; right: 0; top: 41%; padding: 5px 0; pointer-events: none;
  background: #fff; color: #7a1f1f; border-top: 2px solid #7a1f1f; border-bottom: 2px solid #7a1f1f;
  font: 700 15px/1.3 sans-serif; text-align: center;
}`

/** Every request of the site for a file of the sightings. */
export const SIGHTINGS_FILES = '**/assets/data/bird-sightings/**'

const answer = (route: Route) => {
  const file = join(madeUp().folder, 'site', basename(new URL(route.request().url()).pathname))
  return existsSync(file)
    ? route.fulfill({ path: file, contentType: 'application/json; charset=utf-8' })
    : route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' })
}

/**
 * Answers the pages of this context with the made-up maps, and lays the band over every such map.
 * `answerWith` is a test's own answer for some of the files (a file that is late, one that cannot be had, a
 * piece with a fault): it is handed the route and the made-up answer, which it calls for the files it leaves alone.
 */
export async function serveMadeUp(context: BrowserContext, answerWith?: (route: Route, madeUp: (route: Route) => Promise<void>) => Promise<void> | void) {
  madeUp()
  await context.addInitScript(style => {
    const lay = () => document.head.appendChild(Object.assign(document.createElement('style'), { textContent: style }))
    if (document.head) lay()
    else addEventListener('DOMContentLoaded', lay)
  }, BAND_STYLE)
  await context.route(SIGHTINGS_FILES, route => answerWith ? answerWith(route, answer) : answer(route))
}

/**
 * Shows the site as it is for a card without the part "The bird", for a card that has the part. made_up_site.py
 * names one card for the sightings alone, and the part comes to more cards batch by batch: it has come to that
 * card too. Which cards have the part is a list in the site's script (src/assets/data/bird-side/index.json,
 * which the app imports), and the build has no door for that list. So the test answers the request for the
 * site's script itself, with the script as the build made it but for this card's entry of the list, as
 * made-up-languages.ts does with the list of languages. The site then holds no part for the card and asks for
 * none of its files.
 *
 * Call it before the page is loaded. The answer says how often the entry was taken out (`times`) and how often
 * it has to be (`needed`): a test asks for the two to be the same once the page is there, because a build whose
 * script holds the list in another form would otherwise show the card with its part. A card that the list does
 * not name needs nothing taken out, and nothing is.
 */
export async function withoutItsPart(context: BrowserContext, bird: { scientific: string, slug: string | null }) {
  let times = 0
  if (bird.slug !== null) {
    const entry = `${JSON.stringify(bird.scientific)}:${JSON.stringify(bird.slug)}`
    await context.route(/\/wingsearch\/[^/?]+\.js(\?|$)/, async route => {
      const response = await fromOwnServer(route)
      if (!response) return
      const script = await response.text()
      const start = script.indexOf(entry)
      if (start < 0) return route.fulfill({ response, body: script })
      if (script.indexOf(entry, start + 1) >= 0) throw new Error(`${route.request().url()} holds the entry ${entry} twice`)
      times++
      // The entry with the comma after it, or with the one before it where it is the last of the list.
      const end = start + entry.length
      const [from, to] = script[end] === ',' ? [start, end + 1] : script[start - 1] === ',' ? [start - 1, end] : [start, end]
      await route.fulfill({ response, body: script.slice(0, from) + script.slice(to) })
    })
  }
  return { times: () => times, needed: bird.slug === null ? 0 : 1 }
}

/** The made-up maps of a page that do not carry the band where they are drawn: none, if the page is served as above. */
export const withoutBand = (page: Page) => page.evaluate(band => Array.from(document.querySelectorAll('svg.seenmap'))
  .filter(map => map.checkVisibility())
  .filter(map => {
    const over = getComputedStyle(map.parentElement, '::after')
    const [figure, laid] = [map.parentElement.getBoundingClientRect(), parseFloat(over.height)]
    return over.content !== `"${band}"` || over.position !== 'absolute' || !(laid > 10) || parseFloat(over.top) + laid > figure.height
  })
  .map(map => map.id), BAND)
