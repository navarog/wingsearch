import { DOCUMENT } from '@angular/common'
import { Injectable, InjectionToken, inject } from '@angular/core'
import { GUESS_LIMIT } from './daily/daily-limit'
import { DAILY_NAME, isDailyUrl } from './daily/daily-route'
import { isRulingsUrl } from './store/router'

/** The published site's host. Under any other name (a local build, a preview, a copy somebody else publishes) nothing is sent. */
export const LIVE_HOST = 'navarog.github.io'
/** This site's folder on that host, and the name its views carry at the views address, which several sites share. */
export const SITE = 'wingsearch'
/** The sites on that host that are counted the same way: a visitor who came from one is counted as coming from it, by its name. */
const SITES = ['wingsearch', 'wyrmsearch', 'finsearch', 'expeditions', 'eversearch']

/** The pages the router knows, as the four words a view is counted under. No address is ever sent, and no card. */
export type PageKind = 'list' | 'card' | 'rulings' | 'birdle'

/**
 * The kind of page an address of the app is, as the router writes it: `/card/<id>`, the rules
 * question page, Birdle, and the list for anything else. The last two are asked of the functions
 * the app itself shows those pages by, so that a view is counted for the page that is on screen.
 * The answer is one of four words whatever the address holds.
 */
export const pageKind = (url: string): PageKind =>
  isDailyUrl(url) ? 'birdle'
    : isRulingsUrl(url) ? 'rulings'
      : /^\/card\/[^/?#]+(?:[?#]|$)/.test(url || '') ? 'card'
        : 'list'

/**
 * Where the counts go. Both are lines of `src/index.html`, and nowhere else:
 *
 *     <meta name="count-visits" content="https://…/count">     empty: nothing is counted, and no page says so
 *     <meta name="count-views" content="">                     empty: no page view by kind is counted
 *
 * `visits` is a GoatCounter site with "Sessions" on, where the same browser name behind the same
 * internet address is one visit in eight hours, and one for each name it is sent in that time:
 * the visit, Birdle's own line, what is told of a game of Birdle and the controls that were
 * used. `views` is a second one with "Sessions" off, where every request is counted: page views
 * by kind. Without a visits address there is no count at all, whatever the views address says.
 */
export interface CountAddresses {
  visits: string
  views: string
}

export const COUNT_ADDRESSES = new InjectionToken<CountAddresses>('COUNT_ADDRESSES', {
  providedIn: 'root',
  factory: () => {
    const document = inject(DOCUMENT)
    const of = (name: string) => document.querySelector(`meta[name="${name}"]`)?.getAttribute('content')?.trim() || ''
    return { visits: of('count-visits'), views: of('count-views') }
  },
})

/**
 * The browser, as much of it as the count touches. A token so that a spec hands the service a
 * stand-in: the real `fetch` in a spec would ask the count address.
 */
export const COUNT_WINDOW = new InjectionToken<Window>('COUNT_WINDOW', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).defaultView,
})

/** The counter takes four requests a second from one internet address and browser name, and refuses the fifth. */
const MOST = 4
/** A second, and a tenth more for requests that arrive closer together than they left. */
const SPAN = 1100
/** Requests that wait for their turn beyond this many are dropped: by then they are five seconds late. */
const WAITING = 16

/** Birdle's own line at the visits address: a path, as `/` is the visit's. */
const PUZZLE_PATH = '/birdle'
/** A guess of a game of Birdle, by its number in the game and by whether it solved the puzzle. */
const GUESS_NAME = (number: number, solved: boolean) => `birdle-try-${number}-${solved ? 'successful' : 'unsuccessful'}`
/** How a game of Birdle ends that no guess solved, in the game's own two words for it, and the name each is counted under. */
const END_NAMES = { lost: 'birdle-out-of-tries', gave: 'birdle-gave-up' }
export type GameEnd = keyof typeof END_NAMES

/**
 * The controls of the site whose use is counted, each by a name of its own. This is the one list
 * of them, and its type is what a template or a component can hand the service: no other string
 * is sent for a control. A name says which control was used and nothing more: nothing that was
 * typed, no card and no card's number, no ruling, no value a slider or a field was set to, no
 * language, no bird and no day. Small letters and hyphens, and no digit.
 *
 * What each name is sent by is the table of the guide ("The count without cookies"), which
 * test/count.test.mjs holds to this list, name for name.
 */
export const CONTROL_NAMES = [
  // The search and the filter panel.
  'search-typed',
  'filters-opened',
  'bonus-filter',
  'filter-power',
  'filter-food',
  'filter-nest',
  'filter-beak',
  'filter-eggs',
  'filter-points',
  'filter-wingspan',
  'filter-food-cost',
  'filter-rulings',
  'filter-expansions',
  'filter-packs',
  'filter-card-kinds',
  'filter-habitats',
  'filter-reset',
  'language-opened',
  // The list of cards.
  'card-opened-bird',
  'card-opened-hummingbird',
  'card-opened-bonus',
  // A card's page.
  'card-words-fold',
  'related-rulings-fold',
  'ruling-note',
  // The part about the bird at the end of a bird's page.
  'bird-part-jump',
  'bird-part-box',
  'bird-map-switched',
  // Links that leave the site, by their kind, and the link to the form for a picture by a player.
  'link-species',
  'link-source',
  'fan-art-submit',
  // The two links under the search panel, and Birdle's own controls.
  'rules-link',
  'birdle-link',
  'birdle-sheet',
  'birdle-hint',
  'birdle-share',
] as const
export type ControlName = typeof CONTROL_NAMES[number]
const CONTROLS: ReadonlySet<string> = new Set(CONTROL_NAMES)

/**
 * Counts visits without cookies, for every visitor, whatever they answered about Google Analytics.
 *
 * One small request to GoatCounter's `/count` address when a page is first seen: the path `/`,
 * and the host of the site the visitor came from. One more, the path `/birdle`, the first time
 * Birdle is in sight after a page has loaded. And of a game of Birdle one for a guess, by its
 * number in the game and by whether it solved the puzzle (`birdle-try-3-unsuccessful`,
 * `birdle-try-4-successful`), and one for a game that ends unsolved (`birdle-out-of-tries`,
 * `birdle-gave-up`). And one for a control of the site the first time a visitor uses it after a
 * page has loaded, by the control's name (`filter-nest`, `card-opened-bird`): the names are the
 * list `CONTROL_NAMES`. No name holds a bird, a card, a puzzle's number, a day or anything typed.
 * With a views address set, one more for each page that is opened (`wingsearch-view-list`,
 * `-card`, `-rulings`, `-birdle`), which goes to that address and is all that does.
 *
 * Every word that is sent is written here. The service is never handed an address, a title or a
 * card: of a page it is handed its kind, of a game the number of a guess, whether it solved the
 * puzzle and how a game ended otherwise, and of a control its name, one of the list's. Of the
 * page's own address it reads the host name and the origin, to tell the published site from a
 * build somewhere else, and of the page the visitor came from it keeps the host. It sets no
 * cookie and writes nothing in the browser, and the
 * request is made so that the browser sends no cookie with it, keeps none from the answer, and
 * names no page in a `Referer` header. What the browser adds by itself is the internet address
 * it connects from, its own name (`User-Agent`), its languages and the header `Origin`, which
 * names the host of the site.
 *
 * Google's tag is not this service's business, and the other way round: see AnalyticsService.
 */
@Injectable({
  providedIn: 'root'
})
export class CountService {
  private window = inject(COUNT_WINDOW)
  private addresses = inject(COUNT_ADDRESSES)

  private visits = this.addresses.visits
  private views = this.visits ? this.addresses.views : ''

  /**
   * Whether this build counts visits, and with them Birdle's own line, what is told of a game and
   * the controls that are used.
   * What a page says about counting goes by this and by `countsViews`.
   */
  readonly countsVisits = !!this.visits
  /** Whether it also counts page views by kind. */
  readonly countsViews = !!this.views

  private visited = false
  /** The visit has been sent: the page was in sight. */
  private seen = false
  /** The page loaded on Birdle, and Birdle's own line has been sent. */
  private landedOnPuzzle = false
  private puzzleSeen = false
  /** The router has spoken at least once. */
  private moved = false
  /** The kind of page that is shown, and the kind that is under a card. */
  private shown: PageKind = 'list'
  private under: PageKind = 'list'

  /** The controls that were counted since the page loaded: each is counted once for a page load. */
  private counted = new Set<ControlName>()

  /** When the last requests left, the ones that wait for their turn, and the timer that will send them. */
  private left: number[] = []
  private waiting: (() => void)[] = []
  private timer: number | null = null

  /**
   * The page has loaded, on a page of this kind. Counts the visit, once for each page load, when
   * the page is first in sight: a tab opened in the background is no visit until it is looked at.
   * Birdle's own line goes with it when Birdle is the page that is shown then, and so does the
   * view of that page.
   */
  visit(kind: PageKind) {
    if (this.visited)
      return
    this.visited = true
    this.shown = kind
    this.landedOnPuzzle = kind === 'birdle'
    // A card's address draws the list with the card over it.
    this.under = kind === 'card' ? 'list' : kind
    if (!this.visits)
      return
    const document = this.window.document
    const seen = () => {
      if (document.visibilityState !== 'visible')
        return
      document.removeEventListener('visibilitychange', seen)
      this.seen = true
      const from = this.cameFrom()
      this.send(this.visits, from ? { p: '/', r: from } : { p: '/' })
      this.puzzle()
      this.view(this.shown)
    }
    document.addEventListener('visibilitychange', seen)
    seen()
  }

  /**
   * The router has arrived at a page of this kind. A view is a card that is opened (another card
   * counts again), and the list, the rules question page or Birdle when it takes the screen from
   * another of the three. A card that closes over the page it was opened from is no view: that
   * page never left. Nothing typed and no filter is ever one, because none of them moves the router.
   *
   * Birdle's own line is no view and does not wait for a views address: it is sent the first
   * time the router arrives at Birdle, where the page did not load there.
   */
  page(kind: PageKind) {
    const first = !this.moved
    this.moved = true
    const was = this.shown
    this.shown = kind
    this.puzzle()
    // The load's own page, which is counted with the visit.
    if (first && kind === was)
      return
    if (kind !== 'card') {
      if (kind === this.under)
        return
      this.under = kind
    }
    if (this.seen)
      this.view(kind)
  }

  /**
   * A guess of a game of Birdle was made: its number in the game, from 1 to the game's limit, and
   * whether it solved the puzzle. Anything else for a number sends nothing. The name holds that
   * number and that outcome, and nothing of the bird, the puzzle or the day. The page keeps
   * "once" itself, from the game's own record and from what it has told while it is open.
   */
  guessed(number: number, solved: boolean) {
    if (Number.isInteger(number) && number >= 1 && number <= GUESS_LIMIT)
      this.event(GUESS_NAME(number, solved === true))
  }

  /**
   * A game of Birdle ended without being solved: out of guesses (`lost`) or given up (`gave`).
   * A solved game has no end but its last guess. Any other word sends nothing.
   */
  ended(how: GameEnd) {
    if (Object.hasOwn(END_NAMES, how))
      this.event(END_NAMES[how])
  }

  /**
   * A visitor used a control: a click, a tap or a key on it, never something the page does by
   * itself. Its name is sent once for a page load, the first time, and a string that is no name
   * of the list sends nothing. The counter counts a name once for a visitor in eight hours, so
   * a second request would add nothing. Nothing is kept for "once" but the names in memory.
   * A page that was never in sight has no visit, and tells of no control either.
   * (`CountDirective` is how a template says it: `appCount="filter-nest"`.)
   */
  used(control: ControlName) {
    if (!CONTROLS.has(control) || this.counted.has(control))
      return
    // A name that could not be sent (the page was not seen yet, or too many wait for their turn)
    // is not held against the control: its next use is counted.
    if (this.event(control))
      this.counted.add(control)
  }

  /**
   * Birdle's own line: once for each page load, when Birdle is first in sight. It names the site
   * the visitor came from, as the visit does, only where the page loaded on Birdle: a visitor who
   * went there from the list came to Birdle from this site.
   */
  private puzzle() {
    if (this.puzzleSeen || !this.seen || this.shown !== 'birdle')
      return
    this.puzzleSeen = true
    const from = this.landedOnPuzzle ? this.cameFrom() : ''
    this.send(this.visits, from ? { p: PUZZLE_PATH, r: from } : { p: PUZZLE_PATH })
  }

  /** What is told of a game or of a control goes where the visit went, and not before it: a page that was never in sight has no visit. */
  private event(name: string): boolean {
    return this.seen && this.send(this.visits, { p: name, e: 'true' })
  }

  private view(kind: PageKind) {
    if (this.views)
      this.send(this.views, { p: `${SITE}-view-${kind}`, e: 'true' })
  }

  /**
   * The site the visitor came from, as a host and never a page: a thread's address or a search
   * on another site does not travel. This site itself (a reload, a card in a new tab) is nothing;
   * a sister site on the same host is its plain address, by its name from the list above.
   */
  private cameFrom(): string {
    const { document, location } = this.window
    let from: URL
    try {
      from = new URL(document.referrer)
    } catch {
      return ''
    }
    if (from.origin !== location.origin)
      return `${from.protocol}//${from.host}`
    const first = from.pathname.split('/')[1]
    if (first === SITE)
      return ''
    return SITES.includes(first) ? `${from.origin}/${first}/` : from.origin
  }

  /** Sends a request in its turn, and says whether it will be sent: not from another host or a frame, and not behind too many others. */
  private send(address: string, fields: Record<string, string>): boolean {
    const w = this.window
    if (w.location.hostname !== LIVE_HOST)
      return false
    if (w !== w.parent)
      return false
    const query = new URLSearchParams(fields)
    // An automated browser says so, and the counter then counts nothing.
    if (w.navigator.webdriver)
      query.set('b', '153')
    return this.inTurn(() => {
      try {
        w.fetch(`${address}?${query}`, {
          method: 'POST', mode: 'no-cors', keepalive: true, cache: 'no-store',
          // No cookie is sent, and none in the answer is kept.
          credentials: 'omit',
          // No Referer header: the page's address does not travel.
          referrerPolicy: 'no-referrer',
        // A counter that is down or blocked changes nothing for the visitor.
        }).catch(() => {})
      } catch {
        // Nor does a browser that will not make the request at all.
      }
    })
  }

  /**
   * Sends at once what the counter's limit has room for, and the rest when it has: no more than
   * four requests leave in any second and a tenth. A visitor who opens five cards in a second
   * would otherwise have the fifth view refused. Nothing is kept for this but the times in memory.
   */
  private inTurn(go: () => void): boolean {
    const taken = this.waiting.length < WAITING
    if (taken)
      this.waiting.push(go)
    this.drain()
    return taken
  }

  private drain() {
    const w = this.window
    const now = w.performance.now()
    this.left = this.left.filter(at => now - at < SPAN)
    while (this.waiting.length && this.left.length < MOST) {
      this.left.push(now)
      this.waiting.shift()()
    }
    if (this.waiting.length && this.timer === null)
      this.timer = w.setTimeout(() => {
        this.timer = null
        this.drain()
      }, SPAN - (now - this.left[0]))
  }
}

/**
 * What the pages say about this count, as rows of the translation sheets. `heading` is the cookie
 * question's while visits are counted: the question is then about Google Analytics alone, since
 * the count above is not asked about. `views` follows `visits` only while a views address is set.
 * `puzzle` is said wherever `visits` is: Birdle's own line and what is told of a game go where the
 * visit goes. `{name}` in it is the place of the puzzle's name, which is a name and no row of the
 * sheets. The sheets of the puzzle's own page say what is told of a game in a sentence of their
 * own (`countedAll` in daily-words.ts). `controls` is said wherever `visits` is too, last: the
 * names of the controls go where the visit goes.
 * A change to what is sent makes one of these untrue; change the two together.
 */
export const COUNT_WORDS = {
  heading: 'May Google Analytics count your visit too?',
  visits: 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.',
  views: 'It also counts the kind of page you open.',
  puzzle: 'A visit to {name}, a game\'s guesses and how it ends are counted too.',
  controls: 'Which buttons, filters and links get used is counted, never what you type or which card you open.',
}

/** The place of the puzzle's name in a sentence. */
const NAME = '{name}'

/** A sentence about the count as a page shows it, and whether it is the English one: a page in another language says so of it. */
export interface CountSentence {
  text: string
  english: boolean
}

/**
 * The sentences a page shows about the count, in the site's language, or none when nothing is
 * counted. Each is an element of its own on the page, because a language can have one of them and
 * lack another. The puzzle's name is put in after the translation; a translation that has lost
 * the place for it would not say whose games are counted, and is not used.
 */
export function countLines(count: CountService, translate: (text: string) => string): CountSentence[] {
  if (!count.countsVisits) return []
  const said = (words: string, translated: string): CountSentence => {
    const used = translated.includes(NAME) === words.includes(NAME) ? translated : words
    return { text: used.replace(NAME, DAILY_NAME), english: used === words }
  }
  const lines = [said(COUNT_WORDS.visits, translate(COUNT_WORDS.visits))]
  if (count.countsViews)
    lines.push(said(COUNT_WORDS.views, translate(COUNT_WORDS.views)))
  lines.push(said(COUNT_WORDS.puzzle, translate(COUNT_WORDS.puzzle)))
  lines.push(said(COUNT_WORDS.controls, translate(COUNT_WORDS.controls)))
  return lines
}
