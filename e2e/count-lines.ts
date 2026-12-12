import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Drawn, metBy } from './count-names'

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

/** The one line of the cookie question while visits are counted without cookies, and the one it always had. */
export const HEADING = 'May Google Analytics count your visit?'
export const OLD_HEADING = 'May we count your visit?'
/** The footer's one line about the count, wherever visits are counted, and the words of the link after it. */
export const FOOTER = 'Visits are counted with GoatCounter, no cookies.'
export const WHAT = 'What is counted'
/** Where that link leads: the part of the README that says everything that is counted, as GitHub shows it. */
export const WHAT_ADDRESS = 'https://github.com/navarog/wingsearch#what-is-counted'
/** Birdle's sentence in its two sheets, wherever visits are counted. */
export const BIRDLE = 'Counted without cookies: a guess\'s number and result, how a game ended. No bird, nothing typed.'

export interface Said {
  /** The question's one line, which is also the name it is found by. */
  heading: string
  /** The footer's line about the count, with the words of its link. Empty where no page speaks of a count. */
  line: string
  /** Birdle's two sheets have their sentence about the count. */
  games: boolean
}

/**
 * What a build says, in English, that counts visits or nothing. A views address changes nothing in
 * it: what is counted there is said in the README's part, which the footer's link leads to.
 */
export function says(visits: boolean): Said {
  if (!visits) return { heading: OLD_HEADING, line: '', games: false }
  return { heading: HEADING, line: `${FOOTER} ${WHAT}`, games: true }
}

/** What this build says. */
export const SAYS = says(COUNTS.visits)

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
 * names of the screen that is drawn (`draws`), the language the site is shown in, and last what
 * the page of a bird or a hummingbird meets without a press (`meets`). A card's page is named by
 * its card.
 */
export function loads(kind: Kind, card?: Drawn, language = 'en'): string[] {
  if (!COUNTS.visits) return []
  return [
    visit(), ...(kind === 'birdle' ? [puzzle()] : []), ...(COUNTS.views ? [view(kind)] : []), ...draws(kind, card), ...shows(language),
    ...(kind === 'card' ? meets(card) : []),
  ]
}

/**
 * What it asks for the first time the page of a bird or a hummingbird is drawn after a page has
 * loaded, beyond the names of the screen: that the card has a historical plate or none, that its
 * "Fan art" part holds a picture, and which maps the page has. They leave after everything else
 * the page says. A bonus card's dialog says none of them.
 */
export function meets(card: Drawn): string[] {
  return COUNTS.visits ? metBy(card).map(told) : []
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
