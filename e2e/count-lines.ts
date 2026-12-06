import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// The two lines of the build under test that say where visits are counted, and what a build
// with those lines sends and says.
//
// The lines are `<meta name="count-visits">` and `<meta name="count-views">` of src/index.html
// (see src/app/count.service.ts). Each is a switch: with the first empty the site counts nothing
// and says nothing of a count, and the second switches the page views and Birdle's games on. The
// browser tests follow the lines as they follow the flag of the Fan Art Pack filter: every test
// that finds the cookie question by its heading, or that looks at what the build itself sends or
// says, asks here. So no test changes when a line does, and a build with either line changed is
// held to its own state by the same tests.
//
// This is the one place of the tests that reads the lines. Nothing here says which state ships:
// that is what src/index.html says, and test/count.test.mjs holds each line to being empty or the
// one address it is for.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'

/** What a line of the page holds: its address, or nothing. The builder writes an empty `content=""` as a bare `content`. */
function line(html: string, name: string): string {
  const found = new RegExp(`<meta name="${name}"(?: content(?:="([^"]*)")?)?>`).exec(html)
  if (!found) throw new Error(`${SITE}/index.html has no line <meta name="${name}">: the tests of the count cannot tell what this build counts`)
  return found[1] ?? ''
}

const html = readFileSync(join(SITE, 'index.html'), 'utf8')

/** The two lines as the build has them. */
export const LINES = { visits: line(html, 'count-visits'), views: line(html, 'count-views') }

/** What this build counts. Without a visits address it counts nothing, whatever its other line holds. */
export const COUNTS = { visits: !!LINES.visits, views: !!LINES.visits && !!LINES.views }

/** The two lines as the page holds them, as text. */
export const LINES_AS_BUILT = [
  LINES.visits ? `<meta name="count-visits" content="${LINES.visits}">` : '<meta name="count-visits" content>',
  LINES.views ? `<meta name="count-views" content="${LINES.views}">` : '<meta name="count-views" content>',
]

/** The heading of the cookie question while visits are counted without cookies, and the one it always had. */
export const HEADING = 'May Google Analytics count your visit too?'
export const OLD_HEADING = 'May we count your visit?'
/** What is counted of every visit, and what else once page views and Birdle's games are counted. */
export const LINE = 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.'
export const MORE = 'It also counts the kind of page you open and each Birdle game started and finished.'
/** The sentence about Google Analytics, which the question always had. */
export const GOOGLE = 'If you accept, Google Analytics counts visits and which features get used. '
  + 'Your language and expansion settings are kept in cookies on this device either way.'
/** Birdle's sentence in its two sheets, once games are counted. */
export const BIRDLE = 'Every game is counted without cookies at its start and its end, with the puzzle\'s number alone.'

export interface Said {
  /** The question's heading, which is also the name it is found by. */
  heading: string
  /** The line about the count, in the question and in the footer. Empty where no page speaks of a count. */
  line: string
  /** Birdle's two sheets have their sentence about the count. */
  games: boolean
}

/** What a build says, in English, that counts visits, or visits and page views, or nothing. */
export function says(visits: boolean, views: boolean): Said {
  if (!visits) return { heading: OLD_HEADING, line: '', games: false }
  return { heading: HEADING, line: views ? `${LINE} ${MORE}` : LINE, games: views }
}

/** What this build says. */
export const SAYS = says(COUNTS.visits, COUNTS.views)

/** The name of the cookie question on this build, in English: every test that looks for the question finds it by this. */
export const QUESTION = SAYS.heading

/** This build's state in a few words, for the title of a test that holds the build to it. */
export const STATE = !COUNTS.visits ? 'no visits address: nothing is counted'
  : COUNTS.views ? 'a visits and a views address: visits, page views and Birdle\'s games are counted'
    : 'a visits address and no views address: visits are counted, page views and Birdle\'s games are not'

// ---- what this build sends, under the published name ----

export type Kind = 'list' | 'card' | 'rulings' | 'birdle'

/** A request of a test's browser: every one carries the mark of an automated browser, which the counter does not count. */
const visit = () => `${LINES.visits}?p=%2F&b=153`
const view = (kind: Kind) => `${LINES.views}?p=wingsearch-view-${kind}&e=true&b=153`

/** What this build asks the counter for when a page of that kind is loaded: the visit, and with a views address its page view. */
export function loads(kind: Kind): string[] {
  if (!COUNTS.visits) return []
  return COUNTS.views ? [visit(), view(kind)] : [visit()]
}

/** What it asks for when a page of that kind takes the screen afterwards: with a views address, the page view. */
export function opens(kind: Kind): string[] {
  return COUNTS.views ? [view(kind)] : []
}

/** What it asks for when a game of Birdle starts or ends, with `N` where the puzzle's number stands. */
export function plays(what: 'start' | 'finish'): string[] {
  return COUNTS.views ? [`${LINES.views}?p=wingsearch-birdle-${what}-N&e=true&b=153`] : []
}

/** A request to the counter as `plays` writes it: the puzzle's number, which follows the day, as `N`. */
export const numberless = (url: string) => url.replace(/(wingsearch-birdle-(?:start|finish))-\d+/, '$1-N')

/** The hosts of the counter this build asks. */
export const COUNTER_ORIGINS = [...new Set([...(COUNTS.visits ? [LINES.visits] : []), ...(COUNTS.views ? [LINES.views] : [])]
  .map(address => new URL(address).origin))]
