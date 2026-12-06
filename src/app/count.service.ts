import { DOCUMENT } from '@angular/common'
import { Injectable, InjectionToken, inject } from '@angular/core'
import { DAILY_NAME, isDailyUrl } from './daily/daily-route'
import { isRulingsUrl } from './store/router'

/** The published site's host. Under any other name (a local build, a preview, a copy somebody else publishes) nothing is sent. */
export const LIVE_HOST = 'navarog.github.io'
/** This site's folder on that host, and the name its views and Birdle's games carry at the views address, which several sites share. */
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
 *     <meta name="count-views" content="">                     empty: visits alone are counted
 *
 * `visits` is a GoatCounter site with "Sessions" on, where the same browser name behind the same
 * internet address is one visit in eight hours. `views` is a second one with "Sessions" off,
 * where every request is counted: page views by kind, and Birdle's games. Without a visits
 * address there is no count at all, whatever the views address says.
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

/**
 * Counts visits without cookies, for every visitor, whatever they answered about Google Analytics.
 *
 * One small request to GoatCounter's `/count` address when a page is first seen: the path `/`,
 * and the host of the site the visitor came from. With a views address set, one more for each
 * page that is opened (`wingsearch-view-list`, `-card`, `-rulings`, `-birdle`) and two for a game
 * of Birdle (`wingsearch-birdle-start-<number>`, `-finish-<number>`).
 *
 * Every word that is sent is written here. The service is never handed an address, a title or a
 * card: of the page's own address it reads the host name and the origin, to tell the published
 * site from a build somewhere else, and of the page the visitor came from it keeps the host. It
 * sets no cookie and writes nothing in the browser, and the request is made so that the browser
 * sends no cookie with it, keeps none from the answer, and names no page in a `Referer` header.
 * What the browser adds by itself is the internet address it connects from, its own name
 * (`User-Agent`), its languages and the header `Origin`, which names the host of the site.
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

  /** Whether this build counts visits. What a page says about counting goes by this and by `countsViews`. */
  readonly countsVisits = !!this.visits
  /** Whether it also counts page views and Birdle's games. */
  readonly countsViews = !!this.views

  private visited = false
  /** The visit has been sent: the page was in sight. */
  private seen = false
  /** The router has spoken at least once. */
  private moved = false
  /** The kind of page that is shown, and the kind that is under a card. */
  private shown: PageKind = 'list'
  private under: PageKind = 'list'

  /** When the last requests left, the ones that wait for their turn, and the timer that will send them. */
  private left: number[] = []
  private waiting: (() => void)[] = []
  private timer: number | null = null

  /**
   * The page has loaded, on a page of this kind. Counts the visit, once for each page load, when
   * the page is first in sight: a tab opened in the background is no visit until it is looked at.
   * The view of the page that is shown then goes with it.
   */
  visit(kind: PageKind) {
    if (this.visited)
      return
    this.visited = true
    this.shown = kind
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
   */
  page(kind: PageKind) {
    const first = !this.moved
    this.moved = true
    const was = this.shown
    this.shown = kind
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
   * A game of Birdle began (its first guess) or ended (solved, out of guesses or given up). The
   * name holds the puzzle's number and nothing of the game. The page keeps "once" itself, from
   * the game's own record: the views address counts every request it is sent.
   */
  birdle(what: 'start' | 'finish', puzzle: number) {
    if (this.views && Number.isInteger(puzzle) && puzzle > 0)
      this.send(this.views, { p: `${SITE}-birdle-${what}-${puzzle}`, e: 'true' })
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

  private send(address: string, fields: Record<string, string>) {
    const w = this.window
    if (w.location.hostname !== LIVE_HOST)
      return
    if (w !== w.parent)
      return
    const query = new URLSearchParams(fields)
    // An automated browser says so, and the counter then counts nothing.
    if (w.navigator.webdriver)
      query.set('b', '153')
    this.inTurn(() => {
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
  private inTurn(go: () => void) {
    if (this.waiting.length < WAITING)
      this.waiting.push(go)
    this.drain()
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
 * the count above is not asked about. `views` follows `visits` only while a views address is set;
 * `{name}` in it is the place of the puzzle's name, which is a name and no row of the sheets.
 * A change to what is sent makes one of these untrue; change the two together.
 */
export const COUNT_WORDS = {
  heading: 'May Google Analytics count your visit too?',
  visits: 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.',
  views: 'It also counts the kind of page you open and each {name} game started and finished.',
}

/** The place of the puzzle's name in a sentence. */
const NAME = '{name}'

/**
 * The sentences a page shows about the count, in the site's language, or nothing when nothing is
 * counted. The puzzle's name is put in after the translation; a translation that has lost the
 * place for it would not say whose games are counted, and is not used.
 */
export function countLine(count: CountService, translate: (text: string) => string): string {
  if (!count.countsVisits) return ''
  const said = [translate(COUNT_WORDS.visits)]
  if (count.countsViews) {
    const views = translate(COUNT_WORDS.views)
    said.push((views.includes(NAME) ? views : COUNT_WORDS.views).replace(NAME, DAILY_NAME))
  }
  return said.join(' ')
}
