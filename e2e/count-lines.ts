import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Drawn } from './count-names'

// The two lines of the build under test that say where visits are counted, and what a build
// with those lines sends and says.
//
// The lines are `<meta name="count-visits">` and `<meta name="count-views">` of src/index.html
// (see src/app/count.service.ts). Each is a switch: with the first empty the site counts nothing
// and says nothing of a count, and the second switches the page views by kind on. With the first
// set the site counts a visit, Birdle's own line, what is told of a game of Birdle, the controls a
// visitor uses, the screens that are drawn and the language the site is shown in. The browser
// tests follow the lines as they follow the flag of the Fan Art Pack filter: every test that finds
// the cookie question by its heading, or that looks at what the build itself sends or says, asks
// here. So no test changes when a line does, and a build with either line changed is held to its
// own state by the same tests.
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
/** What is counted of every visit, what else once page views are counted, and what is counted of Birdle wherever visits are. */
export const LINE = 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.'
export const MORE = 'It also counts the kind of page you open.'
export const PUZZLE = 'A visit to Birdle, a game\'s guesses and how it ends are counted too.'
/** The row of Birdle's sentence in the translators' sheet: the puzzle's name is a name, and has a place. */
export const PUZZLE_ROW = PUZZLE.replace('Birdle', '{name}')
/** What is counted of the use of the site, wherever visits are: the last sentence of the line, which goes on from Birdle's. */
export const USED = 'So are buttons, filters, pages, language and cards opened, never who you are or what you type.'
/** The sentence about Google Analytics, which the question always had. */
export const GOOGLE = 'If you accept, Google Analytics counts visits and which features get used. '
  + 'Your language and expansion settings are kept in cookies on this device either way.'
/** Birdle's sentence in its two sheets, wherever visits are counted. */
export const BIRDLE = 'Counted without cookies: a guess\'s number and result, how a game ended. No bird, nothing typed.'

export interface Said {
  /** The question's heading, which is also the name it is found by. */
  heading: string
  /** The line about the count, in the question and in the footer. Empty where no page speaks of a count. */
  line: string
  /** That line sentence by sentence: each is an element of its own on the page. */
  sentences: string[]
  /** Birdle's two sheets have their sentence about the count. */
  games: boolean
}

/** What a build says, in English, that counts visits, or visits and page views, or nothing. */
export function says(visits: boolean, views: boolean): Said {
  if (!visits) return { heading: OLD_HEADING, line: '', sentences: [], games: false }
  const sentences = views ? [LINE, MORE, PUZZLE, USED] : [LINE, PUZZLE, USED]
  return { heading: HEADING, line: sentences.join(' '), sentences, games: true }
}

/** What this build says. */
export const SAYS = says(COUNTS.visits, COUNTS.views)

/** The name of the cookie question on this build, in English: every test that looks for the question finds it by this. */
export const QUESTION = SAYS.heading

/** This build's state in a few words, for the title of a test that holds the build to it. */
export const STATE = !COUNTS.visits ? 'no visits address: nothing is counted'
  : COUNTS.views ? 'a visits and a views address: visits, Birdle and its games, what is used and drawn and page views by kind are counted'
    : 'a visits address and no views address: visits, Birdle and its games and what is used and drawn are counted, page views by kind are not'

// ---- what this build sends, under the published name ----

export type Kind = 'list' | 'card' | 'rulings' | 'birdle'

/** A request of a test's browser: every one carries the mark of an automated browser, which the counter does not count. */
const visit = () => `${LINES.visits}?p=%2F&b=153`
const puzzle = () => `${LINES.visits}?p=%2Fbirdle&b=153`
const told = (name: string) => `${LINES.visits}?p=${name}&e=true&b=153`
const view = (kind: Kind) => `${LINES.views}?p=wingsearch-view-${kind}&e=true&b=153`

/**
 * What this build asks the counter for when a page of that kind is loaded, in the order it
 * leaves: the visit, on Birdle its own line after it, with a views address the page view, the
 * names of the screen that is drawn (`draws`), and last the language the site is shown in. A
 * card's page is named by its card.
 */
export function loads(kind: Kind, card?: Drawn, language = 'en'): string[] {
  if (!COUNTS.visits) return []
  return [visit(), ...(kind === 'birdle' ? [puzzle()] : []), ...(COUNTS.views ? [view(kind)] : []), ...draws(kind, card), ...shows(language)]
}

/**
 * What it asks for when a page of that kind takes the screen afterwards: Birdle's own line the
 * first time Birdle does since the page loaded (`first`), and with a views address the page view.
 * The names of the screen are `draws`: they are sent the first time that screen is drawn.
 */
export function opens(kind: Kind, first = false): string[] {
  return [...(COUNTS.visits && kind === 'birdle' && first ? [puzzle()] : []), ...(COUNTS.views ? [view(kind)] : [])]
}

/**
 * What it asks for the first time a screen is drawn after a page has loaded, to the visits
 * address: the list's name, the rules question page's, and for a card's page the name of its kind,
 * for a bird or a hummingbird whether the page ends with the part about the bird, and the card's
 * own name, by its number. Birdle has no such name: its own line is that count.
 */
export function draws(kind: Kind, card?: Drawn): string[] {
  if (!COUNTS.visits || kind === 'birdle') return []
  if (kind !== 'card') return [told(`view-${kind}`)]
  if (!card) throw new Error('a card\'s page is counted by its card: say which card')
  return [
    told(`view-card-${card.kind}`), ...(card.kind === 'bonus' ? [] : [told(card.part ? 'view-bird-part' : 'view-no-bird-part')]),
    told(`view-card-${card.kind}-${card.number}`),
  ]
}

/** What it asks for when the site is first shown in a language after a page has loaded: the language, by the site's code. */
export function shows(language = 'en'): string[] {
  return COUNTS.visits ? [told(`language-shown-${language}`)] : []
}

/** What it asks for when a guess of a game of Birdle is made: its number in the game, and whether it solved the puzzle. */
export function guesses(number: number, solved = false): string[] {
  return COUNTS.visits ? [told(`birdle-try-${number}-${solved ? 'successful' : 'unsuccessful'}`)] : []
}

/** What it asks for when a game ends that no guess solved: out of guesses, or given up. */
export function ends(how: 'out-of-tries' | 'gave-up'): string[] {
  return COUNTS.visits ? [told(`birdle-${how}`)] : []
}

/**
 * What it asks for the first time a control is used after a page has loaded: the control's name,
 * and after it, where the control has a family, the name of which one it was (count-names.ts
 * makes that name: `member`). Nothing at its later uses.
 */
export function uses(...controls: string[]): string[] {
  return COUNTS.visits ? controls.map(told) : []
}

/** The hosts of the counter this build asks. */
export const COUNTER_ORIGINS = [...new Set([...(COUNTS.visits ? [LINES.visits] : []), ...(COUNTS.views ? [LINES.views] : [])]
  .map(address => new URL(address).origin))]
