import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { BrowserContext, Page, Route } from '@playwright/test'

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

/** The made-up maps of a page that do not carry the band where they are drawn: none, if the page is served as above. */
export const withoutBand = (page: Page) => page.evaluate(band => Array.from(document.querySelectorAll('svg.seenmap'))
  .filter(map => map.checkVisibility())
  .filter(map => {
    const over = getComputedStyle(map.parentElement, '::after')
    const [figure, laid] = [map.parentElement.getBoundingClientRect(), parseFloat(over.height)]
    return over.content !== `"${band}"` || over.position !== 'absolute' || !(laid > 10) || parseFloat(over.top) + laid > figure.height
  })
  .map(map => map.id), BAND)
