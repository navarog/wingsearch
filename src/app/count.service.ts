import { DOCUMENT } from '@angular/common'
import { Injectable, InjectionToken, inject } from '@angular/core'
import {
  CARDS_MEMBERS, CARD_FILES, Family, Members, MetFamily, SHOWN_IN, SOME_CARDS_CONTROLS, cardNumber, cardOf, isFamily, memberName,
} from './count-families'
import { GUESS_LIMIT } from './daily/daily-limit'
import { DAILY_NAME, isDailyUrl } from './daily/daily-route'
import { isRulingsAddress, isRulingsUrl } from './store/router'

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

/** The list's own address as the router writes it, and the two names its file is served under. */
const HOME = ['', '/', '/index', '/index.html']

/**
 * Whether an address of the app, as the router writes it, names a page the app has: the list's
 * own address, a card the card data has, Birdle, and the address of the rules question page,
 * which shows the list while the site has no such page. At any other address the app shows the
 * list too (an address nobody ever had, a card's number that no card has): that is what
 * `address-unknown` counts, by that name alone. The answer is yes or no whatever the address holds.
 */
export const knownAddress = (url: string): boolean => {
  const path = (url || '').replace(/[?#].*$/s, '')
  return HOME.includes(path) || isDailyUrl(path) || isRulingsAddress(path)
    || (pageKind(path) === 'card' && !!cardOf(cardNumber(path)))
}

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
 * The controls of the site whose use is counted, each by a fixed name of its own. This is the one
 * list of them, and its type is what a template or a component can hand the service: no other
 * string is sent for a control. A fixed name says which control was used and nothing more.
 * Small letters and hyphens, and no digit.
 *
 * Some controls have a family as well (count-families.ts): beside the fixed name, which says that
 * the control was used, a second name says which one of the site's own things it was, the food of
 * the row of foods or the section of a bird's part. A member comes from a list of the site and
 * never from the visitor: nothing that was typed, no number a field or a step was set to, no
 * ruling, no bird of a game of Birdle and no day is in any name.
 *
 * What each name is sent by is the table of the guide ("The count without cookies"), which
 * test/count.test.mjs holds to this list, name for name.
 */
export const CONTROL_NAMES = [
  // The search and the filter panel.
  'search-typed',
  'search-cleared',
  'filters-opened',
  'filters-hidden',
  'filters-show-cards',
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
  'filter-chip',
  'filter-reset',
  'language-opened',
  'language-spreadsheet',
  // The list of cards.
  'card-opened-bird',
  'card-opened-hummingbird',
  'card-opened-bonus',
  'card-link',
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
  // The band at the page's head: its link to the list and its doors. Then Birdle's own controls.
  'home-link',
  'cards-link',
  'rules-link',
  'birdle-link',
  'birdle-sheet',
  'birdle-hint',
  'birdle-share',
  'birdle-card',
  'birdle-results-cleared',
  'birdle-to-list',
  // The display of the birds, and the language: the picker's rows, its field and its help, and a first visit's line.
  'bird-display',
  'language-picked',
  'language-searched',
  'language-help',
  'first-visit-way',
  // The cookie question's two answers, and the footer's way back to the question.
  'consent-accepted',
  'consent-declined',
  'cookie-settings',
  // The rules question page.
  'rulings-asked',
  'rulings-example',
  // A card's texts that are not the printed ones, and a ruling that is shown in translation.
  'translation-note',
  'translation-english',
  'ruling-original',
  'correction-link',
  // The list of plate credits, the forms for a bird's page, and the other links that leave the site.
  'plate-credits',
  'bird-page-form',
  'link-footer',
  'link-translations',
  'link-mail',
] as const
export type ControlName = typeof CONTROL_NAMES[number]
const CONTROLS: ReadonlySet<string> = new Set(CONTROL_NAMES)

/**
 * The screens of the site whose drawing is counted, each by a fixed name: the list, the rules
 * question page, the page of a card by the card's kind, and a bird's or a hummingbird's page by
 * whether it ends with the part about the bird. Birdle has no name here: it has its own line, the
 * path `/birdle`. A view is counted without a press, also when an address opened it.
 *
 * The three names of a card's page have a family each: the card, by its number.
 */
export const VIEW_NAMES = [
  'view-list',
  'view-rulings',
  'view-card-bird',
  'view-card-hummingbird',
  'view-card-bonus',
  'view-bird-part',
  'view-no-bird-part',
] as const
export type ViewName = typeof VIEW_NAMES[number]

/**
 * What a page met without a press, each by a fixed name: a list that shows no card, an address
 * the app has no page for, an error the app did not catch, the site installed as an app and a
 * visit from the installed app. And of the page of a bird or a hummingbird: that it has a
 * historical plate or has none, and that its "Fan art" part holds a picture.
 *
 * Three families stand beside them, whose members are sent without a fixed name before them
 * (count-families.ts, `MET`): the kind of a first visit's line, the maps a bird's page has, and
 * the kind of a file that did not arrive.
 *
 * None of them takes the place of anything in the turns: they wait behind everything that says
 * a visit, a control, a screen, which one it was or the language (`Turn.Met`).
 */
export const STATE_NAMES = [
  'list-empty',
  'address-unknown',
  'error-app',
  'app-installed',
  'visit-installed',
  'view-plate',
  'view-no-plate',
  'view-fan-art',
] as const
export type StateName = typeof STATE_NAMES[number]
/** What `met` takes: two of those names and two of the families beside them. What a card's page holds is `holds`'s. */
type Met = 'address-unknown' | 'error-app' | Exclude<MetFamily, 'view-bird-maps'>
const MET_NAMES: ReadonlySet<string> = new Set<Met>(['address-unknown', 'error-app', 'first-visit-line', 'error-file'])
/** What `holds` takes of a card's page: that its "Fan art" part has a picture, and which maps the page has. */
type Held = 'view-fan-art' | 'view-bird-maps'
const HELD_NAMES: ReadonlySet<string> = new Set<Held>(['view-fan-art', 'view-bird-maps'])
/** What says something of the card it stands on or is asked for: told only where the card's own number is (count-families.ts). */
const OF_A_CARD = {
  files: new Set<unknown>(CARD_FILES),
  members: new Set<string>(CARDS_MEMBERS),
  controls: new Set<string>(SOME_CARDS_CONTROLS satisfies readonly ControlName[]),
}
/**
 * How many names of what a page met a page load says before a control was used on it. The page
 * of a bird in the installed app has four (a plate or none, a picture of fan art, its maps, the
 * installed app), and so has an unknown address in the installed app on a first visit whose list
 * is empty. So nothing that works is lost to the limit: what it holds back is a fifth name of a
 * page where files fail one after the other, which would otherwise be a request for each.
 */
export const MOST_UNPRESSED = 4

/**
 * The five lists a request can wait in for its turn (`inTurn`), in the order they are sent from:
 * what the count was told before a name said which screen or which one (the visit, Birdle's line,
 * a game's names, a control's name, a view by kind), then a screen's fixed name, then which one
 * it was (a card's own name, the food of the row of foods), then the language, and last what a
 * page met without a press (`STATE_NAMES` and the three families beside them).
 */
enum Turn { Pressed, Drawn, Which, Shown, Met }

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
 * list `CONTROL_NAMES`. One for a screen the first time it is drawn after a page has loaded
 * (`view-list`, `view-card-bird`): the list `VIEW_NAMES`. And one for which of the site's own
 * things it was, where the control or the screen has a family (count-families.ts): the food of
 * the row of foods (`filter-food-fish`), the card whose page is drawn, by its number
 * (`view-card-bird-182`), the language the site is shown in (`language-shown-de`). And one for
 * what a page met without a press, the first time after a page has loaded: a bird's page with a
 * historical plate or without one, a list that shows no card, an address the app has no page for,
 * a file that did not arrive, by its kind, an error the app did not catch (`STATE_NAMES` and the
 * three families beside it). No name holds anything typed, a number of a field or a step, a ruling, a bird
 * or a number of Birdle, a day, an error's text or an address.
 * With a views address set, one more for each page that is opened (`wingsearch-view-list`,
 * `-card`, `-rulings`, `-birdle`), which goes to that address and is all that does.
 *
 * Every fixed name that is sent is written here, and a member's name is made by count-families.ts
 * from the site's own lists. The service is never handed an address or a title: of a page it is
 * handed its kind and, for a card's, the card's number, of a game the number of a guess, whether
 * it solved the puzzle and how a game ended otherwise, of a control its name, one of the list's,
 * and with it a value of the site's data, which is sent only if the data has it. Of what a page
 * met it is handed one of its own names or a member of a family, and of an error nothing at
 * all: the handler that hears of one hands over that there was one. Of the
 * page's own address it reads the host name and the origin, to tell the published site from a
 * build somewhere else, and of the page the visitor came from it keeps the host, and reads
 * whether it was this site's Birdle, which it neither keeps nor sends. Of the window it also
 * asks whether the page is shown by the installed app, a yes or a no. It sets no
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

  /** The names of use that were sent since the page loaded: each is sent once for a page load. */
  private counted = new Set<string>()
  /** What the router is at, and the code of the words the site is shown in: each is told when it is known and the page has been seen. */
  private at: { kind: PageKind, card?: number, own: boolean } | null = null
  /**
   * The router has been at Birdle and at nothing but cards since: such a card is of the game, and
   * is not counted by its number. So is the card of a page that was loaded from Birdle.
   */
  private fromPuzzle = this.cameFromPuzzle()
  private words: string | null = null
  /** What was met while the page had not been seen: told when it is. */
  private kept = new Set<string>()
  /** The list shows no card, as the list's own watcher last said (count-list.ts). */
  private bare = false
  /** What the page of a card holds, as the parts of that page said it: told while the router is at that card. */
  private held: { card: number, names: Set<string> } | null = null
  /** A control was used since the page loaded, and how many names of what the page met were sent before that. */
  private pressed = false
  private unpressed = 0

  /**
   * When the last requests left, the ones that wait for their turn, and the timer that will send
   * them. They wait in four lists, by what they say (`Turn`), and a list is sent from only
   * when the lists before it are empty.
   */
  private left: number[] = []
  private waiting: (() => void)[][] = [[], [], [], [], []]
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
      this.tellDrawn()
      this.tellWords()
      if (this.installed())
        this.meets('visit-installed')
      for (const name of this.kept)
        this.meets(name)
      this.kept.clear()
    }
    document.addEventListener('visibilitychange', seen)
    seen()
    // The site was installed as an app, and an error that nothing caught: the browser says both.
    // Neither listener reads what it is handed.
    const installed: StateName = 'app-installed'
    const failed: StateName = 'error-app'
    this.window.addEventListener?.('appinstalled', () => this.state(installed))
    this.window.addEventListener?.('error', () => this.state(failed))
    this.window.addEventListener?.('unhandledrejection', () => this.state(failed))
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
   *
   * Where the control has a family, `member` is which one of the site's own things it was: the
   * food of the row of foods, the section of a bird's part. Its name follows the control's, once
   * for a page load too, so the control's own name goes on counting every use of the control and
   * the members say how the uses are shared out. A member the site's data does not have sends
   * nothing, and the control's name is sent all the same. A member never goes without its
   * control's name: where that name found no room (sixteen names of controls wait), the use is
   * dropped whole, and the control's next use is counted with which one it was.
   * (`CountDirective` is how a template says it: `appCount="filter-nest" [countOf]="button.nest"`.)
   */
  used<Control extends ControlName>(control: Control, member?: Control extends Family ? Members[Control] : never) {
    if (!CONTROLS.has(control))
      return
    this.pressed = true
    // Over Birdle and on a card reached from it, a press says nothing of the card that it did not say before.
    const ofTheCard = this.namesCards()
    if (!ofTheCard && OF_A_CARD.controls.has(control))
      return
    if (!this.once(control))
      return
    const name = isFamily(control) && (ofTheCard || !OF_A_CARD.members.has(control)) ? memberName(control, member) : undefined
    if (name)
      this.once(name, Turn.Which)
  }

  /**
   * Whether a card's own number is sent where the router is: everywhere but at Birdle, at a card
   * that was reached from Birdle and at a card whose page was loaded from Birdle. Where it is
   * not, nothing else is sent that says something of the card either: not what its page holds
   * (`holds`), not that a file of its page did not arrive (`met`), and of a press on its page
   * no name that says more of the card than a press said before 11 Dec 2026 (`used`).
   * What asks for a file of a card's page reads this when it asks (`countMissingFiles`), because
   * the file can fail to arrive when the router has gone on.
   */
  namesCards(): boolean {
    return !this.fromPuzzle
  }

  /**
   * The router is at a page of this kind: for a card's, at the card with this number. Counts the
   * screen that is drawn, by a fixed name, once for a page load: the list, the rules question
   * page, or a card's page by the card's kind, and for a bird or a hummingbird whether its page
   * ends with the part about the bird. A card's page is also counted by the card's number, once
   * for each card. Birdle has its own line and no name here. A number no card has is the list,
   * which is what the app shows there.
   *
   * No press is needed: a page that an address opened is counted like one a press opened. It is
   * not counted before the page has been seen, and then for what is drawn at that moment.
   *
   * **A card that is reached from Birdle is counted by its kind and never by its number.** The
   * one way from Birdle to a card's address is a link in a card that is open over the puzzle, a
   * guessed bird's or the day's, and a ruling of a bird's page can link to that bird itself: the
   * number of the card it leads to would say which bird was guessed, or narrow it down. So from
   * the router's arrival at Birdle on, no card's own name is sent, for the card the link leads to
   * and for every card gone on to from there, until the router is at the list or at the rules
   * question page. Nothing is kept for it but this one flag in memory, so a page that is loaded
   * again at such a card's address is a page load of a card's address like any other.
   *
   * A card that is open over the puzzle also holds links to the card's own address, the names of
   * the row of the part about the bird, for a reader who opens one in a tab of its own. That tab
   * is a page load of a card's address, and the page it came from is Birdle (`cameFromPuzzle`):
   * its card is counted by its kind as well, also when the tab is loaded again.
   */
  drawn(kind: PageKind, card?: number) {
    // An address that names no card shows the list, and is the list here too.
    if (kind === 'birdle')
      this.fromPuzzle = true
    else if (kind !== 'card' || !cardOf(card))
      this.fromPuzzle = false
    this.at = { kind, card, own: !this.fromPuzzle }
    if (this.seen)
      this.tellDrawn()
  }

  /**
   * The site is shown in the words of this code: at the start, once the words asked for are on
   * the page, and again when a visitor has picked others. Sent once for a page load for each
   * code, and not at all for a code the site's list does not have.
   */
  shownIn(code: string) {
    this.words = code
    if (this.seen)
      this.tellWords()
  }

  /**
   * The page met something without a press: a state of the list `STATE_NAMES` (an error the app
   * did not catch, an address the app has no page for), or a member of one of the three families
   * beside it (a first visit's line by its kind, a file that did not arrive by its kind). Each
   * name is sent once for a page load, behind everything else that waits for its turn. A string
   * that is no such name, and a member its family does not have, send nothing: no other name
   * of the service's is sent this way, whatever is handed over. What is met before the page was
   * seen is told when it is seen, and nothing is kept for it but the name.
   * Before a control was used on the page, a page load says at most `MOST_UNPRESSED` names of
   * what it met.
   *
   * What is true of one card's page (a plate, a picture of fan art, the maps) is not told here
   * but by `holds`, which knows the card: such a name is sent only where the card's own is.
   *
   * **A file that a card's page asks for is told only where the card's own number is**
   * (`CARD_FILES`). The plates' files are asked for by the page of a bird that has a plate, and a
   * file of the part about the bird by the page of a bird that has the part, so that one of them
   * did not arrive says that the card has the thing: of a card that is open over Birdle, or that
   * was reached or loaded from there, that would be something of a guessed bird or of the day's.
   * So such a file is told only if a card's number was sent where the file was asked for
   * (`asked`, which `countMissingFiles` reads at that moment) and is sent where it fails.
   * A language's file and Birdle's own code are asked for by no card, and are told everywhere.
   */
  met<State extends Met>(state: State, member?: State extends Family ? Members[State] : never, asked = true) {
    if (!MET_NAMES.has(state))
      return
    if (state === 'error-file' && OF_A_CARD.files.has(member) && !(asked === true && this.namesCards()))
      return
    this.state(isFamily(state) ? memberName(state, member) : state)
  }

  private state(name: string | undefined) {
    if (!name)
      return
    if (this.seen)
      this.meets(name)
    else if (this.visits)
      this.kept.add(name)
  }

  /**
   * Sends a name of what the page met, once for a page load, behind everything else that waits.
   * A page load says at most `MOST_UNPRESSED` such names before a control was used on it: what
   * it meets beyond them while nothing was pressed is not told, and is not kept to be told later.
   * So a page that is loaded sends at most that many requests more than it sent before a page
   * said what it met, whatever fails on it.
   */
  private meets(name: string) {
    if (this.counted.has(name) || !this.pressed && this.unpressed >= MOST_UNPRESSED)
      return
    if (this.once(name, Turn.Met) && !this.pressed)
      this.unpressed++
  }

  /**
   * The list shows no card, or shows some again: what the list's own watcher says once the list
   * has rested (count-list.ts). `list-empty` is sent while the list is what is drawn, once for a
   * page load: an empty list behind a card's page or behind Birdle is counted when it is seen.
   */
  listShows(nothing: boolean) {
    this.bare = nothing === true
    if (this.seen)
      this.tellStates()
  }

  /**
   * What the page of a card holds, said by the part of the page that knows it: that its "Fan art"
   * part holds a picture, or which maps the page has (a member of the family `view-bird-maps`).
   * It is sent only while the router is at that card, and only where the card's own name is: not
   * for a card that is open over Birdle, where the router is at Birdle, and not for a card that
   * was reached from there. So no such name says anything of a guessed bird or of the day's.
   * Once for a page load each, like every name.
   */
  holds<State extends Held>(card: number, state: State, member?: State extends Family ? Members[State] : never) {
    const name = !HELD_NAMES.has(state) ? undefined : isFamily(state) ? memberName(state, member) : state
    const named = cardOf(card)
    if (!name || !named || named.kind === 'bonus')
      return
    if (this.held?.card !== card)
      this.held = { card, names: new Set() }
    this.held.names.add(name)
    if (this.seen)
      this.tellStates()
  }

  private tellDrawn() {
    if (!this.at)
      return
    const { kind, card, own } = this.at
    const named = kind === 'card' ? cardOf(card) : undefined
    if (named) {
      const page: ViewName = `view-card-${named.kind}`
      this.once(page, Turn.Drawn)
      if (named.kind !== 'bonus')
        this.once(named.part ? 'view-bird-part' : 'view-no-bird-part', Turn.Drawn)
      if (own)
        this.once(memberName(page, card), Turn.Which)
    } else if (kind === 'rulings') {
      this.once('view-rulings', Turn.Drawn)
    } else if (kind !== 'birdle') {
      this.once('view-list', Turn.Drawn)
    }
    this.tellStates()
  }

  /**
   * What is true of the screen the router is at, beyond its name: of the list, that it shows no
   * card; of the page of a bird or a hummingbird, that it has a historical plate or none (by the
   * pack's list in the bundle) and what its parts have said of it (`holds`). A card's are told
   * only where the card's own name is told.
   */
  private tellStates() {
    if (!this.at)
      return
    const { kind, card, own } = this.at
    const named = kind === 'card' ? cardOf(card) : undefined
    if (named && named.kind !== 'bonus' && own) {
      this.meets(named.plate ? 'view-plate' : 'view-no-plate')
      if (this.held?.card === card)
        for (const name of this.held.names)
          this.meets(name)
    } else if (!named && (kind === 'list' || kind === 'card') && this.bare) {
      this.meets('list-empty')
    }
  }

  /**
   * Whether the page is shown by the installed app: in a window of its own, as the site's
   * manifest asks for it, which a browser says by a media query and iOS by a mark of its own.
   */
  private installed(): boolean {
    const w = this.window as Window & { navigator: { standalone?: boolean } }
    try {
      return w.matchMedia('(display-mode: standalone)').matches || w.navigator.standalone === true
    } catch {
      return false
    }
  }

  private tellWords() {
    const name = this.words === null ? undefined : memberName(SHOWN_IN, this.words)
    if (name)
      this.once(name, Turn.Shown)
  }

  /**
   * Sends a name of use unless it was sent since the page loaded. A name that could not be sent
   * (the page was not seen yet, or too many wait for their turn) is not held against it: the next
   * use, or the next drawing, is counted. `turn` says which of the five lists it waits in.
   * Answers whether the name is counted for this page load, now or before.
   */
  private once(name: string | undefined, turn = Turn.Pressed): boolean {
    if (!name)
      return false
    if (!this.counted.has(name) && this.event(name, turn))
      this.counted.add(name)
    return this.counted.has(name)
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

  /**
   * What is told of a game, of a control or of a screen goes where the visit went, and not before
   * it: a page that was never in sight has no visit.
   */
  private event(name: string, turn = Turn.Pressed): boolean {
    return this.seen && this.send(this.visits, { p: name, e: 'true' }, turn)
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

  /**
   * The page this one was loaded from is this site's Birdle: a link of a card that is open over
   * the puzzle, opened in a tab of its own. Read from the path of the referring page, of which
   * nothing is kept or sent but this yes or no.
   */
  private cameFromPuzzle(): boolean {
    const { document, location } = this.window
    try {
      const from = new URL(document.referrer)
      const [, site, page] = from.pathname.split('/')
      return from.origin === location.origin && site === SITE && `/${page}` === PUZZLE_PATH
    } catch {
      return false
    }
  }

  /** Sends a request in its turn, and says whether it will be sent: not from another host or a frame, and not behind too many others. */
  private send(address: string, fields: Record<string, string>, turn = Turn.Pressed): boolean {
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
    }, turn)
  }

  /**
   * Sends at once what the counter's limit has room for, and the rest when it has: no more than
   * four requests leave in any second and a tenth. A visitor who opens five cards in a second
   * would otherwise have the fifth view refused. Nothing is kept for this but the times in memory.
   *
   * What waits, waits in one of five lists (`Turn`), sixteen in each at the most, and what finds
   * no room in its list is dropped. A list is sent from only when the lists before it are empty,
   * and only the first in the task that brought the name: the others wait for the next task, so
   * that a control pressed in the same moment goes first. (The router can arrive at a card
   * between two presses of one moment, and the card's page would take the place of the second.)
   * The first list is what the count was told before a name said which screen or which one, so
   * a visit, a guess and a control are counted exactly as they were: twenty controls pressed in
   * one moment are twenty names, four a second. The second is the fixed names of the screens,
   * which are seven and are never sixteen. The third is the names that say which one it was, a
   * card's own name and the food of the row of foods, and the fourth the language. So a visitor
   * who goes through fifty cards in a hurry is counted for every control and every kind of page,
   * and for as many of the cards as the limit let through, the first sixteen that waited. A name
   * that found no room is not held to be sent: its card is counted the next time its page is
   * drawn, its button the next time it is pressed.
   *
   * The fifth is what a page met without a press (a plate on a bird's page, an empty list, a
   * file that did not arrive): it is sent from when nothing else waits, so none of it takes a
   * turn from a visit, a control, a screen, a card or the language, and each of those leaves
   * when it left before there was a fifth list.
   *
   * With a views address the view of every card that is opened is a request of the first list,
   * as it was before a screen had a name. In such a hurry the views then take the turns: sixteen
   * of them wait and the rest is dropped, nothing that says which screen or which card leaves
   * before the last of them, and a control that is pressed while sixteen views wait finds no
   * room, as it found none before, and is counted at its next press.
   */
  private inTurn(go: () => void, turn = Turn.Pressed): boolean {
    const list = this.waiting[turn]
    if (list.length >= WAITING)
      return false
    list.push(go)
    this.drain()
    return true
  }

  private drain(later = false) {
    const w = this.window
    const now = w.performance.now()
    this.left = this.left.filter(at => now - at < SPAN)
    const lists = later ? this.waiting : [this.waiting[Turn.Pressed]]
    while (this.left.length < MOST) {
      const next = lists.find(list => list.length)?.shift()
      if (!next)
        break
      this.left.push(now)
      next()
    }
    if (this.waiting.some(list => list.length) && this.timer === null)
      this.timer = w.setTimeout(() => {
        this.timer = null
        this.drain(true)
      }, this.left.length < MOST ? 0 : SPAN - (now - this.left[0]))
  }
}

/**
 * What the pages say about this count, as rows of the translation sheets. `heading` is the cookie
 * question's while visits are counted: the question is then about Google Analytics alone, since
 * the count above is not asked about. `views` follows `visits` only while a views address is set.
 * `puzzle` is said wherever `visits` is: Birdle's own line and what is told of a game go where the
 * visit goes. `{name}` in it is the place of the puzzle's name, which is a name and no row of the
 * sheets. The sheets of the puzzle's own page say what is told of a game in a sentence of their
 * own (`countedAll` in daily-words.ts).
 * `footer` is the one line the footer has wherever visits are counted, and `more` the words of the
 * link after it, which leads to the part "What is counted" of README.md. No page draws `visits`,
 * `views` and `puzzle` since the question became one line: that part of README.md says them, word
 * for word, and test/count.test.mjs holds it to them.
 * What this count is told of use (the controls that are used, which choice of a filter it was,
 * the screens that are drawn, the language the site is shown in, the cards whose pages are
 * drawn, by their numbers, and what a page met: an error, a visit from the installed app) has
 * no sentence here and is no row of the sheets: that part of
 * README.md says it in a sentence of its own, which test/count.test.mjs holds it to as well.
 * A change to what is sent makes one of these untrue; change the two together.
 */
export const COUNT_WORDS = {
  heading: 'May Google Analytics count your visit?',
  visits: 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.',
  views: 'It also counts the kind of page you open.',
  puzzle: 'A visit to {name}, a game\'s guesses and how it ends are counted too.',
  footer: 'Visits are counted with GoatCounter, no cookies.',
  more: 'What is counted',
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
  return lines
}
