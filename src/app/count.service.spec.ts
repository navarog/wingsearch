import { TestBed } from '@angular/core/testing'
import BonusCards from '../assets/data/bonus.json'
import HummingbirdCards from '../assets/data/hummingbirds.json'
import {
  CARDS_MEMBERS, CARD_FILES, FAMILIES, FILE_KINDS, Family, MET, SHOWN_IN, SOME_CARDS_CONTROLS, cardOf, familyNames, isFamily, tryCards,
} from './count-families'
import {
  CONTROL_NAMES, COUNT_ADDRESSES, COUNT_WINDOW, COUNT_WORDS, ControlName, CountService, GameEnd, LIVE_HOST, MOST_UNPRESSED, PageKind,
  STATE_NAMES, VIEW_NAMES,
  countLines, knownAddress, pageKind,
} from './count.service'
import { birdCards } from './store/card-data'
import { LANGUAGE_CODES } from './store/languages'
import { defaultQuery } from './store/view-address'
import { RANGE_PILLS } from './store/typed-range'
import { GUESS_LIMIT } from './daily/daily-clues'
import { DAILY_PATH } from './daily/daily-route'
import { RULINGS_PATH } from './store/router'
import { tryRulesPage } from './store/rules-page'

/** Stand-ins for the two count addresses. No request leaves a spec: `fetch` is the stand-in browser's. */
const VISITS = 'https://visits.count.invalid/count'
const VIEWS = 'https://views.count.invalid/count'
/** A word no page of the site holds, put wherever a visitor's own words can stand. */
const WORD = 'zzyzxq'
/** An address of the site with that word in every place an address has. */
const WORDY = `https://navarog.github.io/wingsearch/${WORD}/card/12`
  + `?find=${WORD}&q=${WORD}&plain=${WORD}&ask=${WORD}&other=${WORD}#${WORD}`

interface Sent {
  url: string
  to: string
  fields: Record<string, string>
  init: RequestInit
  /** When it left, on the stand-in browser's clock. */
  at: number
}

interface Visit {
  host?: string
  /** The page's whole address. Only its host and origin are the count's to read. */
  address?: string
  referrer?: string
  visible?: boolean
  webdriver?: boolean
  framed?: boolean
  fails?: 'no' | 'rejects' | 'throws'
  visits?: string
  views?: string
  /** The page is shown by the installed app: in a window of its own, or as iOS says it. */
  installed?: boolean | 'ios'
}

/**
 * A browser for the service, as much of one as it may touch, and a watch on the rest. Every part is
 * an object that answers only for the names listed here: a read of anything else (the address's
 * path or search, the title, a cookie, a storage) and every write is written down in `trespasses`.
 */
function browse({ host = LIVE_HOST, address = `https://${host}/wingsearch/`, referrer = '', visible = true, webdriver = false,
  framed = false, fails = 'no', visits = VISITS, views = '', installed = false }: Visit = {}) {
  // What a page met without a press (a plate on a bird's page, an empty list, an error) is written
  // down apart, in `met`, and everything in `all`: `sent` is the rest, which is what a spec read
  // here before a page said what it met. Such a name leaves after everything else, so the rest
  // is in the order and at the times it had.
  const all: Sent[] = []
  const met: Sent[] = []
  const sent: Sent[] = []
  const trespasses: string[] = []
  const reads = new Set<string>()
  const listeners = new Set<() => void>()
  /** What the service listens for at the window, by the event's name, and the media queries it asked. */
  const heard = new Map<string, ((event?: unknown) => void)[]>()
  const asked: string[] = []
  const timers: { at: number, run: () => void }[] = []
  let now = 1000
  let shown = visible
  // Angular looks a value over when it hands it to the service (its constructor, its name, whether
  // it wants to be told of the end). The watch is on what the service does with it afterwards.
  let watching = false

  const only = <T>(name: string, allowed: Record<string, unknown>): T => new Proxy(allowed, {
    get(target, key) {
      if (typeof key === 'string' && Object.hasOwn(target, key)) {
        if (watching)
          reads.add(`${name}.${key}`)
        return Reflect.get(target, key)
      }
      if (watching)
        trespasses.push(`read ${name}.${String(key)}`)
      return undefined
    },
    set(_target, key) {
      trespasses.push(`wrote ${name}.${String(key)}`)
      return true
    },
  }) as T

  const at = new URL(address)
  const window: Window = only<Window>('window', {
    location: only('location', { hostname: at.hostname, origin: at.origin }),
    document: only('document', {
      referrer,
      get visibilityState() { return shown ? 'visible' : 'hidden' },
      addEventListener: (type: string, listener: () => void) => type === 'visibilitychange'
        ? listeners.add(listener) : trespasses.push(`listened for ${type}`),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }),
    navigator: only('navigator', { webdriver, standalone: installed === 'ios' ? true : undefined }),
    // The window tells the service three things: that the site was installed, and an error or a
    // rejected promise that nothing caught. A listener for anything else is written down.
    addEventListener: (type: string, listener: (event?: unknown) => void) => ['appinstalled', 'error', 'unhandledrejection'].includes(type)
      ? heard.set(type, [...heard.get(type) ?? [], listener]) : trespasses.push(`listened at the window for ${type}`),
    matchMedia: (query: string) => {
      asked.push(query)
      return only('media', { matches: installed === true && query === '(display-mode: standalone)' })
    },
    get parent() { return framed ? ({} as Window) : window },
    fetch: (url: string, init: RequestInit) => {
      // An address without a host is a request to the page's own, as a browser makes it: it is
      // written down like any other, so that a count sent to an empty address is seen.
      const asked = new URL(url, address)
      const request = { url, to: asked.origin + asked.pathname, fields: Object.fromEntries(asked.searchParams), init, at: now }
      all.push(request);
      (isMet(request.fields.p) ? met : sent).push(request)
      if (fails === 'throws')
        throw new TypeError('Failed to fetch')
      return fails === 'rejects' ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(new Response(null))
    },
    performance: only('performance', { now: () => now }),
    setTimeout: (run: () => void, after: number) => timers.push({ at: now + after, run }),
  })

  TestBed.resetTestingModule()
  TestBed.configureTestingModule({
    providers: [
      { provide: COUNT_WINDOW, useValue: window },
      { provide: COUNT_ADDRESSES, useValue: { visits, views } },
    ],
  })

  const count = TestBed.inject(CountService)
  watching = true

  const line = ({ to, fields }: Sent) => [to, ...Object.entries(fields).map(([name, value]) => `${name}=${value}`)].join(' ')
  return {
    count,
    sent,
    met,
    all,
    trespasses,
    reads,
    listeners,
    heard,
    asked,
    /** The window says something happened, and hands every listener an event with a visitor's word in everything it has. */
    hear(type: string) {
      const event = only('event', {})
      for (const listener of heard.get(type) ?? [])
        listener(event)
    },
    /** What was sent but for what a page met, as `address field=value …`, in order. */
    said: () => sent.map(line),
    /** Everything that was sent, what a page met among it, the same way. */
    saidAll: () => all.map(line),
    /** The page comes into sight, or goes out of it, and says so. */
    show(visibly = true) {
      shown = visibly
      for (const listener of [...listeners])
        listener()
    },
    /** Time passes, and the timers that are due run in their order. */
    pass(milliseconds: number) {
      const until = now + milliseconds
      for (;;) {
        const due = timers.filter(timer => timer.at <= until).sort((a, b) => a.at - b.at)[0]
        if (!due)
          break
        timers.splice(timers.indexOf(due), 1)
        now = Math.max(now, due.at)
        due.run()
      }
      now = until
    },
  }
}

const visit = `${VISITS} p=/`
/** Birdle's own line, and what is told of a game: all of it goes where the visit goes. */
const puzzle = `${VISITS} p=/birdle`
const told = (name: string) => `${VISITS} p=${name} e=true`
const view = (kind: PageKind) => `${VIEWS} p=wingsearch-view-${kind} e=true`

/** The numbers a guess can have in its game. */
const NUMBERS = Array.from({ length: GUESS_LIMIT }, (_, at) => at + 1)
/**
 * Everything the service can ever send as a name, made from the game's limit of guesses: the
 * visit's path and Birdle's, two names for each number of a guess, and the two ends of a game that
 * was not solved. To the visits address, all of it. With a views address, one of four names goes
 * there for a page that is opened, and nothing else.
 */
const TRIES = NUMBERS.flatMap(number => [`birdle-try-${number}-unsuccessful`, `birdle-try-${number}-successful`])
const ENDS = ['birdle-out-of-tries', 'birdle-gave-up']
/**
 * The names of the controls whose use is counted, written out: the service's list is held to this
 * one, so that a name added there is a line changed here, in a file whose name says what it is.
 */
const CONTROLS = [
  'search-typed', 'search-cleared', 'filters-opened', 'filters-hidden', 'filters-show-cards', 'bonus-filter',
  'filter-power', 'filter-food', 'filter-nest', 'filter-beak',
  'filter-eggs', 'filter-points', 'filter-wingspan', 'filter-food-cost',
  'filter-rulings', 'filter-expansions', 'filter-packs', 'filter-card-kinds', 'filter-habitats', 'filter-chip', 'filter-reset',
  'language-opened', 'language-spreadsheet',
  'card-opened-bird', 'card-opened-hummingbird', 'card-opened-bonus', 'card-link',
  'card-page-jump', 'list-link', 'related-rulings-fold', 'ruling-note',
  'bird-part-jump', 'bird-part-box', 'bird-map-switched',
  'link-species', 'link-source', 'fan-art-submit', 'art-wanted-sign', 'art-wanted-form',
  'home-link', 'cards-link', 'rules-link', 'birdle-link', 'birdle-sheet', 'birdle-hint', 'birdle-share',
  'birdle-card', 'birdle-results-cleared', 'birdle-to-list',
  'bird-display', 'language-picked', 'language-searched', 'language-help', 'first-visit-way',
  'rulings-asked', 'rulings-example',
  'translation-note', 'translation-english', 'ruling-original', 'correction-link',
  'plate-credits', 'bird-page-form', 'link-footer', 'link-translations', 'link-mail',
]
/** The fixed names of what a page can meet without a press, written out as the controls' are. */
const STATES = [
  'list-empty', 'address-unknown', 'error-app', 'app-installed', 'visit-installed', 'view-plate', 'view-no-plate', 'view-fan-art',
]
/** Whether a name says what a page met: one of those, or a member of one of the three families that are sent alone as they are. */
const isMet = (name: string) => STATES.includes(name) || /^(first-visit-line|view-bird-maps|error-file)-[a-z-]+$/.test(name)
const EVERY_NAME = ['/', '/birdle', ...TRIES, ...ENDS, ...CONTROLS]
/** What is no name of a control, each handed to the service as if it were one. */
const NO_CONTROLS = [
  WORD, '', ' ', 'filter', 'filter-', 'Filter-Nest', 'FILTER-NEST', 'filter-nest ', ' filter-nest', 'filter-nest-2', 'filter-nest-osprey',
  'card-opened-bird-182', 'card-opened-182', 'card-opened', 'link-source-20201003', 'language-opened-de', 'search-typed-heron',
  // The service's other names are not a control's to send.
  '/', '/birdle', 'birdle-gave-up', 'birdle-out-of-tries', 'birdle-try-1-successful', 'wingsearch-view-card',
  // Nor is what a page meets without a press, or a member of a family: a press says a control's name.
  'list-empty', 'address-unknown', 'error-app', 'app-installed', 'visit-installed', 'view-plate', 'view-no-plate', 'view-fan-art',
  'error-file-language', 'first-visit-line-shown', 'view-bird-maps-range', 'consent', 'consent-granted', 'link-footer-author',
  // Nor the three names of the cookie question and of "Cookie settings", which the site had until it asked nothing.
  'consent-accepted', 'consent-declined', 'cookie-settings',
  // Names every object answers to.
  'constructor', 'toString', 'has', 'size', '__proto__', 'hasOwnProperty',
]
const EVERY_VIEW = ['list', 'card', 'rulings', 'birdle'].map(kind => `wingsearch-view-${kind}`)

describe('CountService', () => {
  // The kinds of page below include the rules question page: these are about the site that has it
  // (store/rules-page.ts). What the count is told without it is in rules-page.spec.ts.
  beforeEach(() => tryRulesPage(true))
  afterEach(() => tryRulesPage())

  describe('the request', () => {
    it('is one POST to the visits address with the path / and nothing else, made so that no cookie and no referrer travels', () => {
      const { count, sent } = browse()

      count.visit('list')

      expect(sent.length).toBe(1)
      expect(sent[0].url).toBe(`${VISITS}?p=%2F`)
      // The whole of what fetch is handed: no body, no header of the page's own.
      expect(sent[0].init).toEqual({
        method: 'POST', mode: 'no-cors', keepalive: true, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      })
    })

    it('says so when the browser is an automated one, which the counter then does not count', () => {
      const { count, sent } = browse({ webdriver: true, views: VIEWS })

      count.visit('list')
      count.guessed(3, false)

      expect(sent.map(({ fields }) => fields.b)).toEqual(['153', '153', '153'])
      expect(sent[0].url).toBe(`${VISITS}?p=%2F&b=153`)
    })

    it('never carries a field but p, r, e and b', () => {
      const { count, sent } = browse({ webdriver: true, views: VIEWS, referrer: 'https://example.com/' })

      count.visit('card')
      count.page('rulings')
      count.page('birdle')
      count.guessed(3, true)
      count.ended('gave')

      expect([...new Set(sent.flatMap(({ fields }) => Object.keys(fields)))].sort()).toEqual(['b', 'e', 'p', 'r'])
    })
  })

  describe('when it counts', () => {
    for (const host of ['localhost', '127.0.0.1', 'navarog.github.io.example.com', 'somebody.github.io', 'wingsearch.invalid'])
      it(`sends nothing from a build shown under another name (${host})`, () => {
        const { count, sent } = browse({ host, views: VIEWS })

        count.visit('birdle')
        count.page('card')
        count.page('birdle')
        count.guessed(1, false)
        count.guessed(2, true)
        count.ended('lost')
        count.ended('gave')

        expect(sent).toEqual([])
      })

    it('sends nothing from inside a frame', () => {
      const { count, sent } = browse({ framed: true, views: VIEWS })

      count.visit('birdle')
      count.page('card')
      count.page('birdle')
      count.guessed(1, false)
      count.guessed(2, true)
      count.ended('lost')
      count.ended('gave')

      expect(sent).toEqual([])
    })

    it('counts a visit once for a page load, however often it is asked', () => {
      const { count, said } = browse()

      count.visit('list')
      count.visit('list')
      count.visit('card')

      expect(said()).toEqual([visit])
    })

    it('waits while the page is hidden, counts once when it is first seen, and stops listening', () => {
      const { count, said, show, listeners } = browse({ visible: false })

      count.visit('list')
      expect(said()).toEqual([])
      expect(listeners.size).toBe(1)

      show(false)
      expect(said()).toEqual([])

      show()
      expect(said()).toEqual([visit])
      expect(listeners.size).toBe(0)

      show(false)
      show()
      expect(said()).toEqual([visit])
    })

    it('listens for nothing once a page that was in sight from the start is counted', () => {
      const { count, listeners } = browse()

      count.visit('list')

      expect(listeners.size).toBe(0)
    })

    for (const fails of ['rejects', 'throws'] as const)
      it(`leaves the page alone when the counter cannot be reached (fetch ${fails})`, async () => {
        const unhandled: unknown[] = []
        const hear = (event: PromiseRejectionEvent) => unhandled.push(event.reason)
        window.addEventListener('unhandledrejection', hear)
        const { count, said } = browse({ fails, views: VIEWS })

        expect(() => {
          count.visit('list')
          count.page('card')
        }).not.toThrow()
        await new Promise(done => setTimeout(done, 20))
        window.removeEventListener('unhandledrejection', hear)

        expect(unhandled).toEqual([])
        // Asked once each: a request that failed is not made again.
        expect(said()).toEqual([visit, view('list'), view('card')])
      })
  })

  describe('where the visitor came from', () => {
    const from = (referrer: string, address?: string) => {
      const { count, sent } = browse({ referrer, address })
      count.visit('list')
      return sent[0].fields.r
    }

    it('is left out when the browser names no page', () => {
      expect(from('')).toBeUndefined()
    })

    it('is the host of another site and nothing of the page there', () => {
      expect(from(`https://www.example.com/thread/${WORD}/page-2?search=${WORD}#${WORD}`)).toBe('https://www.example.com')
      expect(from(`http://forum.example:8080/${WORD}`)).toBe('http://forum.example:8080')
      expect(from(`https://${WORD}.example.com/`)).toBe(`https://${WORD}.example.com`)
    })

    it('is an app, by the name the browser gives it', () => {
      expect(from('android-app://com.example.reader/')).toBe('android-app://com.example.reader')
    })

    it('is left out when the visitor came from this site itself: a reload, a card opened in a new tab', () => {
      expect(from(`https://navarog.github.io/wingsearch/?find=${WORD}`)).toBeUndefined()
      expect(from(`https://navarog.github.io/wingsearch/card/12?find=${WORD}#${WORD}`)).toBeUndefined()
      expect(from('https://navarog.github.io/wingsearch')).toBeUndefined()
    })

    it('is a sister site by its plain address, without the page or the search there', () => {
      expect(from(`https://navarog.github.io/wyrmsearch/?find=${WORD}#${WORD}`)).toBe('https://navarog.github.io/wyrmsearch/')
      expect(from(`https://navarog.github.io/eversearch/card/${WORD}`)).toBe('https://navarog.github.io/eversearch/')
    })

    it('is the host alone for any other page of the host the site is on', () => {
      expect(from(`https://navarog.github.io/${WORD}/page?x=${WORD}`)).toBe('https://navarog.github.io')
      expect(from('https://navarog.github.io/')).toBe('https://navarog.github.io')
    })

    it('is left out when what the browser gives is no address', () => {
      expect(from('not an address')).toBeUndefined()
    })

    it('goes to the visits address alone: a view names no site', () => {
      const { count, sent } = browse({ referrer: 'https://www.example.com/a', views: VIEWS })

      count.visit('list')
      count.page('card')

      expect(sent.map(({ fields }) => fields.r)).toEqual(['https://www.example.com', undefined, undefined])
    })
  })

  describe('with no views address, as the site ships', () => {
    it('sends the visit, Birdle\'s own line and what is told of a game, and nothing for a page that is opened', () => {
      const { count, said, pass } = browse()

      count.visit('list')
      for (const kind of ['card', 'card', 'list', 'rulings', 'birdle', 'list'] as const)
        count.page(kind)
      count.guessed(1, false)
      count.guessed(2, true)
      pass(2000)

      expect(said()).toEqual([visit, puzzle, told('birdle-try-1-unsuccessful'), told('birdle-try-2-successful')])
    })

    it('says that it counts visits and not views, which is what the pages\' words go by', () => {
      const { count } = browse()

      expect(count.countsVisits).toBe(true)
      expect(count.countsViews).toBe(false)
    })
  })

  describe('with no visits address', () => {
    for (const views of ['', VIEWS])
      it(`sends nothing at all${views ? ', whatever the views address says' : ''}`, () => {
        const { count, sent, listeners } = browse({ visits: '', views })

        count.visit('list')
        for (const kind of ['card', 'list', 'rulings', 'birdle'] as const)
          count.page(kind)
        for (const number of NUMBERS) {
          count.guessed(number, false)
          count.guessed(number, true)
        }
        count.ended('lost')
        count.ended('gave')

        expect(sent).toEqual([])
        expect(listeners.size).toBe(0)
        expect(count.countsVisits).toBe(false)
        expect(count.countsViews).toBe(false)
      })
  })

  describe('with a views address', () => {
    it('sends the visit to the visits address and the view of the page that was opened to the views address', () => {
      for (const kind of ['list', 'card', 'rulings', 'birdle'] as const) {
        const { count, said } = browse({ views: VIEWS })

        count.visit(kind)

        // Birdle's own line is the visits address's, with or without a views address.
        expect(said()).toEqual(kind === 'birdle' ? [visit, puzzle, view(kind)] : [visit, view(kind)])
      }
    })

    it('does not count the page the load opened a second time when the router arrives at it', () => {
      for (const kind of ['list', 'card', 'rulings', 'birdle'] as const) {
        const { count, said } = browse({ views: VIEWS })

        count.visit(kind)
        count.page(kind)

        expect(said()).toEqual(kind === 'birdle' ? [visit, puzzle, view(kind)] : [visit, view(kind)])
      }
    })

    it('counts every card that is opened, and no view for a card that is closed', () => {
      const { count, said, pass } = browse({ views: VIEWS })

      count.visit('list')
      count.page('list')
      count.page('card')
      count.page('card')
      count.page('list')
      count.page('card')
      count.page('list')
      pass(2000)

      expect(said()).toEqual([visit, view('list'), view('card'), view('card'), view('card')])
    })

    it('counts the rules question page and Birdle when they are opened, and the list when it comes back after them', () => {
      const { count, said, pass } = browse({ views: VIEWS })

      count.visit('list')
      count.page('list')
      count.page('rulings')
      count.page('list')
      count.page('birdle')
      count.page('list')
      pass(2000)

      expect(said()).toEqual([visit, view('list'), view('rulings'), view('list'), puzzle, view('birdle'), view('list')])
    })

    it('does not count the rules question page again when a card opened from it is closed', () => {
      const { count, said, pass } = browse({ views: VIEWS })

      count.visit('rulings')
      count.page('rulings')
      count.page('card')
      count.page('rulings')
      count.page('card')
      count.page('list')
      pass(2000)

      expect(said()).toEqual([visit, view('rulings'), view('card'), view('card'), view('list')])
    })

    it('counts a card\'s own address as the card, and no view when that card is closed over the list it was drawn on', () => {
      const { count, said } = browse({ views: VIEWS })

      count.visit('card')
      count.page('card')
      count.page('list')
      count.page('rulings')

      expect(said()).toEqual([visit, view('card'), view('rulings')])
    })

    it('counts the page the router arrives at when that is not the page the load named', () => {
      const { count, said } = browse({ views: VIEWS })

      count.visit('list')
      count.page('rulings')

      expect(said()).toEqual([visit, view('list'), view('rulings')])
    })

    it('counts nothing while the page has not been seen, and then the visit with the page that is shown', () => {
      const { count, said, show } = browse({ views: VIEWS, visible: false })

      count.visit('list')
      count.page('list')
      count.page('card')
      expect(said()).toEqual([])

      show()

      expect(said()).toEqual([visit, view('card')])
    })

    it('sends a view under one of four names, and nothing else to the views address: nothing of Birdle\'s own line or of a game', () => {
      const { count, sent, pass } = browse({ views: VIEWS })

      count.visit('list')
      for (const kind of ['card', 'rulings', 'birdle', 'list', 'birdle'] as const)
        count.page(kind)
      pass(5000)
      for (const number of NUMBERS) {
        count.guessed(number, number === GUESS_LIMIT)
        pass(2000)
      }
      count.ended('lost')
      count.ended('gave')
      pass(5000)

      const views = sent.filter(({ to }) => to === VIEWS).map(({ fields }) => fields.p)
      expect(views).toEqual(['list', 'card', 'rulings', 'birdle', 'list', 'birdle'].map(kind => `wingsearch-view-${kind}`))
      for (const name of views)
        expect(EVERY_VIEW).toContain(name)
      // And every one of them is marked as an event; a path is the visits address's.
      expect(sent.filter(({ to }) => to === VIEWS).every(({ fields }) => fields.e === 'true' && !fields.r)).toBe(true)
    })
  })

  // Birdle has a line of its own at the visits address: the path /birdle, as / is the visit's.
  describe('Birdle\'s own line', () => {
    it('goes with the visit when the page loaded on Birdle, after it, and names the site the visitor came from as the visit does', () => {
      const { count, sent, said } = browse({ referrer: `https://www.example.com/thread/${WORD}` })

      count.visit('birdle')
      count.page('birdle')

      expect(said()).toEqual([`${visit} r=https://www.example.com`, `${puzzle} r=https://www.example.com`])
      // A path, and no event: the counter keeps it with the visit's.
      expect(sent.map(({ fields }) => fields.e)).toEqual([undefined, undefined])
    })

    it('names no site when the browser names none, or this site itself', () => {
      for (const referrer of ['', 'https://navarog.github.io/wingsearch/', `https://navarog.github.io/wingsearch/card/12?find=${WORD}`]) {
        const { count, sent } = browse({ referrer })

        count.visit('birdle')

        expect(sent.map(({ fields }) => fields)).withContext(referrer).toEqual([{ p: '/' }, { p: '/birdle' }])
      }
    })

    it('is sent the first time the router arrives at Birdle where the page loaded elsewhere, and then names no site', () => {
      for (const kind of ['list', 'card', 'rulings'] as const) {
        const { count, said, pass } = browse({ referrer: 'https://www.example.com/a' })

        count.visit(kind)
        count.page(kind)
        expect(said()).withContext(kind).toEqual([`${visit} r=https://www.example.com`])

        count.page('birdle')
        pass(2000)
        expect(said()).withContext(kind).toEqual([`${visit} r=https://www.example.com`, puzzle])
      }
    })

    it('is sent once for a page load, however often Birdle is opened', () => {
      const { count, said, pass } = browse()

      count.visit('list')
      for (const kind of ['list', 'birdle', 'list', 'birdle', 'card', 'birdle', 'rulings', 'birdle'] as const)
        count.page(kind)
      pass(5000)

      expect(said()).toEqual([visit, puzzle])
    })

    it('is sent once where the page loaded on Birdle and comes back to it', () => {
      const { count, said, pass } = browse()

      count.visit('birdle')
      for (const kind of ['birdle', 'list', 'birdle', 'card', 'birdle'] as const)
        count.page(kind)
      pass(5000)

      expect(said()).toEqual([visit, puzzle])
    })

    it('waits with the visit while the page has not been seen, and is sent when Birdle is what is shown then', () => {
      const { count, said, show } = browse({ visible: false })

      count.visit('birdle')
      count.page('birdle')
      expect(said()).toEqual([])

      show()
      expect(said()).toEqual([visit, puzzle])
    })

    it('is not sent for a hidden page that has left Birdle by the time it is seen, until Birdle is opened again', () => {
      const { count, said, show, pass } = browse({ visible: false })

      count.visit('list')
      count.page('birdle')
      count.page('list')
      show()
      expect(said()).toEqual([visit])

      count.page('birdle')
      pass(2000)
      expect(said()).toEqual([visit, puzzle])
    })

    it('is sent when a page that was opened unseen is first looked at on Birdle, without a site: the page loaded elsewhere', () => {
      const { count, said, show } = browse({ visible: false, referrer: 'https://www.example.com/a' })

      count.visit('list')
      count.page('birdle')
      show()

      expect(said()).toEqual([`${visit} r=https://www.example.com`, puzzle])
    })

    it('is nothing a card opened over another page brings: only the router\'s arrival at Birdle is', () => {
      const { count, said, pass } = browse()

      count.visit('card')
      for (const kind of ['card', 'list', 'rulings', 'card', 'card', 'list'] as const)
        count.page(kind)
      pass(5000)

      expect(said()).toEqual([visit])
    })
  })

  // Of a game the service is handed the number of a guess, whether it solved the puzzle, and how
  // a game ended that no guess solved. It writes the names; nothing of the bird or the day can be in them.
  describe('a game of Birdle', () => {
    it('names a guess by its number and by whether it solved the puzzle, as an event at the visits address', () => {
      const { count, said, pass } = browse()

      count.visit('birdle')
      pass(2000)
      count.guessed(1, false)
      count.guessed(2, false)
      count.guessed(3, true)

      expect(said().slice(2))
        .toEqual([told('birdle-try-1-unsuccessful'), told('birdle-try-2-unsuccessful'), told('birdle-try-3-successful')])
    })

    it('names a game that ran out of guesses and a game that was given up, and has no name for a solved one', () => {
      const { count, said, pass } = browse()

      count.visit('birdle')
      pass(2000)
      count.ended('lost')
      count.ended('gave')
      count.ended('won' as GameEnd)

      expect(said().slice(2)).toEqual([told('birdle-out-of-tries'), told('birdle-gave-up')])
    })

    it('has both names for every number up to the game\'s limit, and they are the names that were asked for', () => {
      const { count, sent, pass } = browse()

      count.visit('list')
      pass(2000)
      for (const number of NUMBERS)
        for (const solved of [false, true]) {
          count.guessed(number, solved)
          pass(2000)
        }

      expect(sent.slice(1).map(({ fields }) => fields.p)).toEqual(TRIES)
      expect(TRIES.length).toBe(2 * GUESS_LIMIT)
      expect(TRIES.slice(0, 6)).toEqual([
        'birdle-try-1-unsuccessful', 'birdle-try-1-successful', 'birdle-try-2-unsuccessful', 'birdle-try-2-successful',
        'birdle-try-3-unsuccessful', 'birdle-try-3-successful',
      ])
    })

    it('sends nothing for a number that is no whole number from 1 to the limit', () => {
      const { count, sent, pass } = browse()
      count.visit('birdle')
      pass(2000)
      const before = sent.length

      const none = [0, -1, 1.5, GUESS_LIMIT + 0.5, GUESS_LIMIT + 1, GUESS_LIMIT * 2, 1700, NaN, Infinity, -Infinity,
        '3' as unknown as number, [3] as unknown as number, null as unknown as number, undefined as unknown as number]
      for (const number of none)
        for (const solved of [false, true]) {
          count.guessed(number, solved)
          pass(2000)
        }

      expect(sent.length).toBe(before)
    })

    it('sends nothing for an end it has no name for', () => {
      const { count, sent, pass } = browse()
      count.visit('birdle')
      pass(2000)
      const before = sent.length

      for (const how of ['won', 'finish', 'start', 'toString', 'constructor', '__proto__', '', 'gave-up', 'LOST', 12, null, undefined]) {
        count.ended(how as GameEnd)
        pass(2000)
      }

      expect(sent.length).toBe(before)
    })

    it('calls a guess successful only when it is told so in so many words', () => {
      const { count, sent, pass } = browse()
      count.visit('list')
      pass(2000)

      for (const solved of ['won', 1, {}, 'false']) {
        count.guessed(2, solved as unknown as boolean)
        pass(2000)
      }

      expect(sent.slice(1).map(({ fields }) => fields.p)).toEqual(new Array(4).fill('birdle-try-2-unsuccessful'))
    })

    it('goes to the visits address with a views address set too, and nothing of it to the views address', () => {
      const { count, sent, pass } = browse({ views: VIEWS })

      count.visit('birdle')
      pass(2000)
      count.guessed(GUESS_LIMIT, false)
      count.ended('lost')
      count.ended('gave')
      pass(2000)

      expect(sent.map(({ to, fields }) => `${to} ${fields.p}`)).toEqual([
        `${VISITS} /`, `${VISITS} /birdle`, `${VIEWS} wingsearch-view-birdle`,
        `${VISITS} birdle-try-${GUESS_LIMIT}-unsuccessful`, `${VISITS} birdle-out-of-tries`, `${VISITS} birdle-gave-up`,
      ])
    })

    it('names no site: where the visitor came from goes with the two paths alone', () => {
      const { count, sent, pass } = browse({ referrer: 'https://www.example.com/a' })

      count.visit('birdle')
      pass(2000)
      count.guessed(1, true)
      count.ended('gave')

      expect(sent.map(({ fields }) => fields.r)).toEqual(['https://www.example.com', 'https://www.example.com', undefined, undefined])
    })

    it('is told while the page is out of sight, once the page has been seen: the visit was counted', () => {
      const { count, said, show, pass } = browse()

      count.visit('birdle')
      pass(2000)
      show(false)
      count.guessed(4, false)
      count.ended('gave')

      expect(said().slice(2)).toEqual([told('birdle-try-4-unsuccessful'), told('birdle-gave-up')])
    })

    it('is told nothing of on a page that has never been in sight, and nothing of it later: there is no visit to go with', () => {
      const { count, said, show } = browse({ visible: false })

      count.visit('birdle')
      count.guessed(1, false)
      count.guessed(2, true)
      count.ended('gave')
      expect(said()).toEqual([])

      show()
      expect(said()).toEqual([visit, puzzle])
    })

    it('sends the last wrong guess and the end it brings as two requests, the guess first', () => {
      const { count, said, pass } = browse()

      count.visit('birdle')
      pass(2000)
      count.guessed(GUESS_LIMIT, false)
      count.ended('lost')

      expect(said().slice(2)).toEqual([told(`birdle-try-${GUESS_LIMIT}-unsuccessful`), told('birdle-out-of-tries')])
    })
  })

  // A control that a visitor used: its name, one of the service's list, once for a page load.
  describe('a control that is used', () => {
    it('is named as an event at the visits address, with nothing beside the name', () => {
      const { count, sent, said } = browse()
      count.visit('list')

      count.used('filter-nest')

      expect(said()).toEqual([visit, told('filter-nest')])
      expect(sent[1].url).toBe(`${VISITS}?p=filter-nest&e=true`)
      expect(sent[1].init).toEqual(sent[0].init)
    })

    it('is named once for a page load, however often it is used', () => {
      const { count, said, pass } = browse()
      count.visit('list')

      for (let press = 0; press < 30; press++) {
        count.used('filter-nest')
        pass(press * 100)
      }
      count.used('filter-food')
      count.used('filter-nest')
      count.used('filter-food')
      pass(60000)
      count.used('filter-nest')

      expect(said()).toEqual([visit, told('filter-nest'), told('filter-food')])
    })

    it('is every name of the list once, in the order of their first use', () => {
      const { count, said, pass } = browse()
      count.visit('card')
      const order = [...CONTROL_NAMES].reverse()

      for (const turn of [1, 2, 3])
        for (const control of order) {
          count.used(control)
          pass(turn * 400)
        }

      expect(said()).toEqual([visit, ...order.map(told)])
    })

    it('sends nothing for a string that is no name of the list', () => {
      const { count, said, trespasses, pass } = browse({ views: VIEWS })
      count.visit('list')

      for (const name of NO_CONTROLS) {
        count.used(name as ControlName)
        pass(300)
      }
      for (const other of [182, null, undefined, {}, ['filter-nest'], true, () => 'filter-nest'])
        count.used(other as unknown as ControlName)

      expect(said()).toEqual([visit, view('list')])
      expect(trespasses).toEqual([])
      // The control: a name of the list, handed over the same way, is sent.
      count.used('filter-nest')
      expect(said()).toEqual([visit, view('list'), told('filter-nest')])
    })

    it('is told nothing of while the page has not been seen, and is counted at its first use once it has', () => {
      const { count, said, show } = browse({ visible: false })
      count.visit('list')

      count.used('filter-nest')
      count.used('card-opened-bird')
      expect(said()).toEqual([])

      show()
      expect(said()).toEqual([visit])
      // What was pressed out of sight is not sent late, and is not held against the control.
      count.used('filter-nest')
      count.used('filter-nest')
      expect(said()).toEqual([visit, told('filter-nest')])
    })

    it('is told nothing of before the page has loaded: there is no visit to go with', () => {
      const { count, said } = browse()

      count.used('filter-nest')
      expect(said()).toEqual([])

      count.visit('list')
      count.used('filter-nest')
      expect(said()).toEqual([visit, told('filter-nest')])
    })

    for (const host of ['localhost', '127.0.0.1', 'navarog.github.io.example.com', 'somebody.github.io'])
      it(`sends nothing from a build shown under another name (${host})`, () => {
        const { count, sent } = browse({ host, views: VIEWS })
        count.visit('list')

        for (const control of CONTROL_NAMES)
          count.used(control)

        expect(sent).toEqual([])
      })

    it('sends nothing from inside a frame, and nothing where no visits are counted', () => {
      for (const visitor of [{ framed: true }, { visits: '' }, { visits: '', views: VIEWS }]) {
        const { count, sent } = browse(visitor)
        count.visit('list')

        for (const control of CONTROL_NAMES)
          count.used(control)

        expect(sent).withContext(JSON.stringify(visitor)).toEqual([])
      }
    })

    it('goes to the visits address with a views address set too, and nothing of it to the views address', () => {
      const { count, sent, pass } = browse({ views: VIEWS })
      count.visit('list')
      pass(2000)

      for (const control of CONTROL_NAMES) {
        count.used(control)
        pass(2000)
      }

      expect(sent.filter(({ to }) => to === VIEWS).map(({ fields }) => fields.p)).toEqual(['wingsearch-view-list'])
      expect(sent.filter(({ to }) => to === VISITS).map(({ fields }) => fields.p)).toEqual(['/', ...CONTROLS])
    })

    it('names no site, and carries the fields p and e alone, and b from an automated browser', () => {
      for (const webdriver of [false, true]) {
        const { count, sent, pass } = browse({ referrer: `https://www.example.com/${WORD}`, address: WORDY, webdriver })
        count.visit('list')
        pass(2000)
        for (const control of CONTROL_NAMES) {
          count.used(control)
          pass(2000)
        }

        for (const { fields, url } of sent.slice(1)) {
          expect(fields).toEqual(webdriver ? { p: fields.p, e: 'true', b: '153' } : { p: fields.p, e: 'true' })
          expect(url).not.toContain(WORD)
        }
        expect(sent.length).toBe(1 + CONTROL_NAMES.length)
      }
    })

    it('knows nothing of a game: a guess or an end does not stand in a control\'s way, nor the other way round', () => {
      const { count, said, pass } = browse()
      count.visit('birdle')
      pass(2000)

      count.used('birdle-hint')
      count.guessed(1, false)
      count.used('birdle-hint')
      pass(2000)
      count.guessed(2, false)
      count.used('birdle-share')
      count.ended('gave')

      expect(said().slice(2)).toEqual([
        told('birdle-hint'), told('birdle-try-1-unsuccessful'), told('birdle-try-2-unsuccessful'), told('birdle-share'),
        told('birdle-gave-up'),
      ])
    })

    // Twenty controls pressed in one moment: four names leave at once and the rest in their turn,
    // four in a second and a tenth, and none is lost.
    it('leaves in turn when twenty are used at once: four a second, all twenty', () => {
      const { count, sent, pass } = browse()
      count.visit('list')
      pass(5000)
      const twenty = CONTROL_NAMES.slice(0, 20)

      for (const control of twenty)
        count.used(control)
      expect(sent.slice(1).map(({ fields }) => fields.p)).toEqual(twenty.slice(0, 4))

      pass(60000)
      expect(sent.slice(1).map(({ fields }) => fields.p)).toEqual(twenty)
      for (let first = 1; first + 4 < sent.length; first++)
        expect(sent[first + 4].at - sent[first].at).withContext(`requests ${first} to ${first + 4}`).toBeGreaterThanOrEqual(1100)
      // Sixteen waited, the last of them four turns: 4.4 seconds after the press.
      expect(sent[sent.length - 1].at - sent[1].at).toBe(4400)
    })

    it('counts at its next use a control whose name found no room to wait: nothing is held against it', () => {
      const { count, sent, pass } = browse()
      count.visit('list')
      pass(5000)
      const [late, ...rest] = [...CONTROL_NAMES].reverse()

      // Four leave at once and sixteen wait: the twenty-first finds no room.
      for (const control of rest.slice(0, 20))
        count.used(control)
      count.used(late)
      pass(60000)
      expect(sent.map(({ fields }) => fields.p)).not.toContain(late)

      count.used(late)
      count.used(late)
      pass(60000)
      expect(sent.map(({ fields }) => fields.p).filter(name => name === late)).toEqual([late])
      expect(new Set(sent.map(({ fields }) => fields.p)).size).toBe(sent.length)
    })
  })

  // The complete list. Whatever the service is handed, by the page or by anything else, a name it
  // sends is one of these: the two paths, two names for each number of a guess, the two ends and
  // the names of the controls. The names of a game are made from the game's limit, so a game of
  // more guesses has more names and a test that still holds.
  describe('everything that can ever be sent', () => {
    /** Hands the service everything, sensible and not, and returns what left. */
    function everything(views: string) {
      const all: Sent[] = []
      for (const kind of ['list', 'card', 'rulings', 'birdle'] as const)
        for (const referrer of ['', `https://www.example.com/${WORD}`]) {
          const { count, sent, pass } = browse({ views, referrer, address: WORDY })
          count.visit(kind)
          for (const next of ['card', 'birdle', 'list', 'rulings', 'birdle', 'card', kind] as const) {
            count.page(next)
            pass(2000)
          }
          for (let number = -3; number <= GUESS_LIMIT + 5; number += 0.5)
            for (const solved of [false, true]) {
              count.guessed(number, solved)
              pass(2000)
            }
          for (const number of [1700, 20261209, NaN, Infinity, '2' as unknown as number])
            count.guessed(number, true)
          for (const how of ['lost', 'gave', 'won', 'start', 'finish', WORD, '8', 'constructor']) {
            count.ended(how as GameEnd)
            pass(2000)
          }
          for (const control of [...CONTROL_NAMES, ...NO_CONTROLS, ...CONTROL_NAMES]) {
            count.used(control as ControlName)
            pass(2000)
          }
          for (const other of [182, null, undefined, {}, ['filter-nest'], true])
            count.used(other as unknown as ControlName)
          all.push(...sent)
        }
      return all
    }

    it('is the two paths, two names for each number of a guess, the two ends and the names of the controls, at the visits address', () => {
      for (const views of ['', VIEWS]) {
        const names = everything(views).filter(({ to }) => to === VISITS).map(({ fields }) => fields.p)

        expect([...new Set(names)].sort()).withContext(views).toEqual([...EVERY_NAME].sort())
      }
      expect(EVERY_NAME.length).toBe(2 + 2 * GUESS_LIMIT + 2 + CONTROLS.length)
      expect(new Set(EVERY_NAME).size).toBe(EVERY_NAME.length)
    })

    it('has the names of the controls in one list, which is the list written out here', () => {
      expect([...CONTROL_NAMES] as string[]).toEqual(CONTROLS)
      expect(new Set(CONTROLS).size).toBe(CONTROLS.length)
      // Small letters in words joined by hyphens, as Birdle's names are, and no digit.
      for (const name of CONTROL_NAMES)
        expect(name).toMatch(/^[a-z]+(-[a-z]+)+$/)
      // Fewer than seventy names of controls. What else the service can send is counted below,
      // name by name, from the lists and the data ("every name of use").
      expect(CONTROL_NAMES.length).toBeLessThan(70)
    })

    it('is one of four views at the views address, and nothing at all there without one', () => {
      expect(everything('').filter(({ to }) => to !== VISITS)).toEqual([])
      const sent = everything(VIEWS)
      expect([...new Set(sent.map(({ to }) => to))].sort()).toEqual([VIEWS, VISITS].sort())
      expect([...new Set(sent.filter(({ to }) => to === VIEWS).map(({ fields }) => fields.p))].sort()).toEqual([...EVERY_VIEW].sort())
    })

    it('marks every name but the two paths as an event, and names a site with the paths alone', () => {
      for (const { fields } of everything(VIEWS)) {
        expect(fields.e).withContext(fields.p).toBe(fields.p.startsWith('/') ? undefined : 'true')
        if (fields.r)
          expect(['/', '/birdle']).withContext(fields.r).toContain(fields.p)
        expect(Object.keys(fields).filter(name => !['p', 'r', 'e'].includes(name))).toEqual([])
      }
    })

    // A puzzle's number, a day and a card's number are all digits. The one number a name can
    // hold is the number of the guess it was handed, which is at most the game's limit.
    it('holds no digit in any name but the number of the guess, which is the number the service was handed', () => {
      const { count, sent, pass } = browse({ views: VIEWS })
      count.visit('birdle')
      pass(2000)
      for (const number of NUMBERS)
        for (const solved of [false, true]) {
          const before = sent.length
          count.guessed(number, solved)
          pass(2000)
          expect(sent.slice(before).map(({ fields }) => fields.p.replace(/\D/g, ''))).toEqual([String(number)])
        }

      for (const { fields: { p } } of everything(VIEWS)) {
        const digits = p.replace(/\D/g, '')
        if (/^birdle-try-/.test(p)) {
          expect(p).toMatch(/^birdle-try-[1-9][0-9]*-(un)?successful$/)
          expect(Number(digits)).withContext(p).toBeGreaterThanOrEqual(1)
          expect(Number(digits)).withContext(p).toBeLessThanOrEqual(GUESS_LIMIT)
        } else {
          expect(digits).withContext(p).toBe('')
        }
      }
    })

    it('holds nothing of the page\'s address or of the page the visitor came from in any request', () => {
      for (const { url, init } of everything(VIEWS)) {
        expect(url).not.toContain(WORD)
        expect(JSON.stringify(init)).not.toContain(WORD)
      }
    })
  })

  // ---- which one, of the site's own things ----

  /**
   * A card of each kind the count tells apart. None is looked for in the data: the data may have
   * no bird without the part about it, or without a plate, tomorrow, and a card that is not found
   * there would break the whole run off while this file loads. Each is a card the data always has,
   * by its place in the data's lists, and what makes it its kind is said of it (`SAID`). The birds
   * are the second to the fifth: a spec below goes over every 37th card as the lists have it, the
   * first bird among them.
   */
  const A = {
    birdWithPart: birdCards[1].id,
    birdWithout: birdCards[2].id,
    hummingbirdWithPart: HummingbirdCards[0].id,
    hummingbirdWithout: HummingbirdCards[1].id,
    bonus: BonusCards[0].id,
    /** A bird whose page has a historical plate, and one whose page has none. */
    withPlate: birdCards[3].id,
    withoutPlate: birdCards[4].id,
  }
  /**
   * What is said of those cards in the place of the two lists of the bundle, and no more: whether
   * the page ends with the part about the bird for the first four, whether it has a plate for the
   * last two. What is not said of a card is the lists', and so is every other card.
   */
  const SAID = [
    [A.birdWithPart, { part: true }], [A.birdWithout, { part: false }],
    [A.hummingbirdWithPart, { part: true }], [A.hummingbirdWithout, { part: false }],
    [A.withPlate, { plate: true }], [A.withoutPlate, { plate: false }],
  ] as const
  beforeEach(() => tryCards(SAID))
  afterEach(() => tryCards())
  /** What is handed over as a member and is none: a visitor's word, a value of another family, a name every object answers to. */
  const NO_MEMBERS = [
    WORD, '', ' ', 'Fish', 'FISH', 'fish ', ' fish', 'fish-', 'cost', 'osprey', 'heron', '182', '017', 182.5, -1, 0, NaN, Infinity,
    20201003, null, undefined, true, {}, ['fish'], () => 'fish', 'constructor', 'toString', '__proto__', 'hasOwnProperty', 'length', 'has',
  ]
  /** The families of a control: the control's name is their fixed name. */
  const CONTROL_FAMILIES = FAMILIES.filter(family => (CONTROL_NAMES as readonly string[]).includes(family))
  const names = (sent: Sent[]) => sent.map(({ fields }) => fields.p)

  describe('which one of a control\'s own things was used', () => {
    it('follows the control\'s name as a name of its own: the control\'s name, a hyphen and the member as the site\'s data has it', () => {
      const { count, sent, said, pass } = browse()
      count.visit('list')

      count.used('filter-food', 'fish')
      // The control's name at the press, and which one it was in the task after it.
      expect(said()).toEqual([visit, told('filter-food')])
      pass(0)

      expect(said()).toEqual([visit, told('filter-food'), told('filter-food-fish')])
      expect(sent[2].url).toBe(`${VISITS}?p=filter-food-fish&e=true`)
      expect(sent[2].init).toEqual(sent[0].init)
    })

    it('is sent once for a page load for each member, and the control\'s name once for all of them', () => {
      const { count, said, pass } = browse()
      count.visit('list')

      for (let press = 0; press < 12; press++) {
        count.used('filter-food', 'fish')
        count.used('filter-food', press % 2 ? 'seed' : 'fish')
        pass(500)
      }
      count.used('filter-nest', 'platform')
      count.used('filter-food', 'fish')
      pass(60000)
      count.used('filter-food', 'seed')

      expect(said()).toEqual([
        visit, told('filter-food'), told('filter-food-fish'), told('filter-food-seed'), told('filter-nest'), told('filter-nest-platform'),
      ])
    })

    it('has a family for twenty-six controls, and says the member in small letters, digits and hyphens', () => {
      expect(CONTROL_FAMILIES).toEqual([
        'filter-power', 'filter-food', 'filter-nest', 'filter-beak', 'filter-points', 'filter-wingspan',
        'filter-expansions', 'filter-packs',
        'filter-card-kinds',
        'filter-habitats', 'bonus-filter', 'bird-part-jump', 'bird-part-box', 'bird-map-switched', 'card-page-jump', 'search-typed',
        'bird-display', 'language-picked', 'first-visit-way', 'rulings-asked', 'bird-page-form', 'link-footer', 'link-species',
        'link-source', 'birdle-share', 'birdle-sheet',
      ])
      const { count, sent, pass } = browse()
      count.visit('list')
      pass(2000)

      count.used('filter-food', 'wild (food)')
      count.used('filter-food', 'no-food')
      pass(2000)
      count.used('filter-packs', 'promoCA')
      count.used('filter-expansions', 'core')
      pass(2000)
      count.used('bonus-filter', A.bonus)
      count.used('bird-map-switched', 'seen')
      pass(2000)
      // The pair in the bar of a bird's page: one name for both buttons, and which of the two it was.
      count.used('card-page-jump', 'bird')
      pass(2000)
      count.used('card-page-jump', 'card')
      pass(2000)

      // Of two controls used in one moment both names leave before which one either was.
      expect(names(sent).slice(1)).toEqual([
        'filter-food', 'filter-food-wild-food', 'filter-food-no-food', 'filter-packs', 'filter-expansions', 'filter-packs-promo-ca',
        'filter-expansions-core', 'bonus-filter', 'bird-map-switched', `bonus-filter-${A.bonus}`, 'bird-map-switched-seen',
        'card-page-jump', 'card-page-jump-bird', 'card-page-jump-card',
      ])
    })

    it('is every member of every family of a control, by the name the family\'s list gives it, and no other', () => {
      for (const family of CONTROL_FAMILIES) {
        const { count, sent, pass } = browse({ views: VIEWS })
        count.visit('birdle')
        pass(2000)
        const values = family === 'bonus-filter'
          ? BonusCards.map(card => card.id)
          : familyNames(family).map(name => name.slice(family.length + 1))

        // The members as the data has them, by the form's own query where the family is a filter's,
        // and by the list of languages where it is a language: a code is handed over as the list
        // writes it, and one with a region in capitals (`xx-YY`) is said in small letters.
        const query = defaultQuery()
        const handed: (string | number)[] = {
          'filter-power': Object.keys(query.colors), 'filter-food': Object.keys(query.food), 'filter-nest': Object.keys(query.nest),
          'filter-beak': [...Object.keys(query.beak), 'neither'], 'filter-expansions': Object.keys(query.expansion),
          'filter-packs': Object.keys(query.promoPack),
          'filter-habitats': Object.keys(query.stats.habitat),
          'language-picked': [...LANGUAGE_CODES],
        }[family as string] ?? values
        for (const member of handed) {
          count.used(family as ControlName, member as never)
          pass(2000)
        }

        expect(names(sent.filter(({ to }) => to === VISITS)).slice(2)).withContext(family).toEqual([family, ...familyNames(family)])
        expect(handed.length).withContext(family).toBe(familyNames(family).length)
        // Nothing of it at the views address, which has the view of the page the load opened.
        expect(names(sent.filter(({ to }) => to !== VISITS))).withContext(family).toEqual(['wingsearch-view-birdle'])
      }
    })

    it('sends the control\'s name alone for a member the site\'s data does not have', () => {
      for (const family of CONTROL_FAMILIES) {
        const { count, said, trespasses, pass } = browse()
        count.visit('list')

        for (const member of NO_MEMBERS) {
          count.used(family as ControlName, member as never)
          pass(300)
        }

        expect(said()).withContext(family).toEqual([visit, told(family)])
        expect(trespasses).toEqual([])
      }
    })

    // A value is looked up in its own family's list: a nest handed over with the row of foods is no
    // food, and is not sent under the foods' name, nor under the nests'.
    it('never sends a value under its neighbour\'s name', () => {
      const { count, said, pass } = browse()
      count.visit('list')

      count.used('filter-food', 'platform' as never)
      count.used('filter-nest', 'fish' as never)
      pass(2000)
      count.used('filter-power', 'forest' as never)
      count.used('filter-habitats', 'brown' as never)
      pass(2000)
      count.used('filter-expansions', 'promoCA' as never)
      count.used('filter-packs', 'core' as never)
      pass(2000)
      count.used('bird-part-jump', 'sources')
      count.used('bird-map-switched', 'lead' as never)
      pass(2000)
      // A bird's number is no bonus card's.
      count.used('bonus-filter', A.birdWithPart)
      count.used('search-typed', 'range' as never)
      pass(2000)

      expect(said().slice(1)).toEqual([
        'filter-food', 'filter-nest', 'filter-power', 'filter-habitats', 'filter-expansions', 'filter-packs', 'bird-part-jump',
        'bird-map-switched', 'bonus-filter', 'search-typed',
      ].map(told))

      // The control: each value with its own family is sent, under that family's name.
      count.used('filter-food', 'fish')
      count.used('filter-nest', 'platform')
      pass(2000)
      expect(said().slice(11)).toEqual([told('filter-food-fish'), told('filter-nest-platform')])
    })

    it('takes no member for a control that has no family: the name of a step is all a step says', () => {
      const { count, said, pass } = browse()
      count.visit('list')

      for (const control of CONTROL_NAMES.filter(name => !isFamily(name)))
        for (const member of [3, '3', 'fish', WORD, 182, 'de', '2-4']) {
          (count.used as (control: ControlName, member: unknown) => void)(control, member)
          pass(300)
        }

      expect(said().slice(1)).toEqual(CONTROL_NAMES.filter(name => !isFamily(name)).map(told))
    })

    it('says nothing for a family\'s name that is no control: a card\'s page, the language and what a page met are not a press', () => {
      const { count, said } = browse()
      count.visit('list')

      for (const family of FAMILIES.filter(family => !(CONTROL_NAMES as readonly string[]).includes(family)))
        for (const member of [family === SHOWN_IN ? 'de' : A.birdWithPart, 'shown', 'range', 'language'])
          (count.used as (control: string, member: unknown) => void)(family, member)

      expect(said()).toEqual([visit])
    })

    it('is told nothing of while the page has not been seen, and is counted at its next use', () => {
      const { count, said, show, pass } = browse({ visible: false })
      count.visit('list')

      count.used('filter-food', 'fish')
      pass(2000)
      expect(said()).toEqual([])

      show()
      count.used('filter-food', 'fish')
      pass(0)
      expect(said()).toEqual([visit, told('filter-food'), told('filter-food-fish')])
    })
  })

  // ---- a screen that is drawn ----

  describe('a screen that is drawn', () => {
    it('is the list by a fixed name, once for a page load, and needs no press', () => {
      const { count, sent, said, pass } = browse()
      count.visit('list')

      count.drawn('list')
      count.drawn('list')
      // The visit leaves when the page is seen, and the screen's name in the task after it.
      expect(said()).toEqual([visit])
      pass(0)

      expect(said()).toEqual([visit, told('view-list')])
      expect(sent[1].init).toEqual(sent[0].init)
    })

    it('is the rules question page by a fixed name, and nothing for Birdle, which has its own line', () => {
      const { count, said, pass } = browse()
      count.visit('rulings')
      count.drawn('rulings')
      pass(2000)

      count.page('birdle')
      count.drawn('birdle')
      count.page('rulings')
      count.drawn('rulings')
      count.page('list')
      count.drawn('list')
      pass(0)

      expect(said()).toEqual([visit, told('view-rulings'), puzzle, told('view-list')])
    })

    it('is a bird\'s page by its kind, by whether the page ends with the part about the bird, and by the card\'s number', () => {
      const { count, said, pass } = browse()
      count.visit('list')
      count.drawn('list')
      pass(2000)

      count.drawn('card', A.birdWithPart)
      pass(2000)
      count.drawn('card', A.birdWithout)
      pass(2000)

      expect(said().slice(2)).toEqual([
        told('view-card-bird'), told('view-bird-part'), told(`view-card-bird-${A.birdWithPart}`),
        told('view-no-bird-part'), told(`view-card-bird-${A.birdWithout}`),
      ])
    })

    it('is a hummingbird\'s page the same way, and a bonus card\'s by its kind and its number alone', () => {
      const { count, said, pass } = browse()
      count.visit('list')
      pass(2000)

      count.drawn('card', A.hummingbirdWithout)
      pass(2000)
      count.drawn('card', A.hummingbirdWithPart)
      pass(2000)
      count.drawn('card', A.bonus)
      pass(2000)

      expect(said().slice(1)).toEqual([
        told('view-card-hummingbird'), told('view-no-bird-part'), told(`view-card-hummingbird-${A.hummingbirdWithout}`),
        told('view-bird-part'), told(`view-card-hummingbird-${A.hummingbirdWithPart}`),
        told('view-card-bonus'), told(`view-card-bonus-${A.bonus}`),
      ])
    })

    it('counts a card once for a page load however often its page is drawn, and the kind of page once for all cards', () => {
      const { count, said, pass } = browse()
      count.visit('list')
      const birds = birdCards.filter(card => cardOf(card.id).part).slice(0, 6).map(card => card.id)

      for (const turn of [1, 2, 3])
        for (const bird of birds) {
          count.drawn('card', bird)
          count.drawn('list')
          pass(turn * 1000)
        }

      // The list under the first card is a fixed name, and leaves before the card's own.
      expect(said().slice(1)).toEqual([
        told('view-card-bird'), told('view-bird-part'), told('view-list'), ...birds.map(bird => told(`view-card-bird-${bird}`)),
      ])
    })

    it('is counted for a page an address opened as for one a press opened', () => {
      const { count, said, pass } = browse()

      // A card's own address: the load opens the card, and the router then arrives at it.
      count.visit('card')
      count.drawn('card', A.birdWithPart)
      count.page('card')
      count.drawn('card', A.birdWithPart)
      pass(0)

      expect(said()).toEqual([visit, told('view-card-bird'), told('view-bird-part'), told(`view-card-bird-${A.birdWithPart}`)])
    })

    it('is the list for a number no card has, which is what the app shows there, and never a name with that number', () => {
      const { count, sent, pass } = browse()
      count.visit('card')
      pass(2000)

      for (const number of [0, 1, 709, 999, 1061, 1999, 2040, 99999, -182, 182.5, NaN, Infinity, undefined, null, '182', WORD, {}, [182]]) {
        count.drawn('card', number as number)
        pass(300)
      }

      expect(names(sent)).toEqual(['/', 'view-list'])
    })

    // A card over Birdle is open by no address, and a link in it leaves Birdle for a card's
    // address. A ruling of a bird's page can link to that bird itself, so the number of the card
    // such a link leads to would say which bird was guessed, or which bird the day's is.
    it('is a card\'s page by its kind and never by its number when the router came to it from Birdle', () => {
      const { count, said, pass } = browse()
      count.visit('birdle')
      count.drawn('birdle')
      pass(2000)

      count.drawn('card', A.birdWithPart)
      pass(2000)

      expect(said()).toEqual([visit, puzzle, told('view-card-bird'), told('view-bird-part')])
    })

    it('counts no card by its number that is gone on to from such a card, and none at Back and Forward between them and Birdle', () => {
      const { count, sent, pass } = browse()
      count.visit('list')
      count.drawn('list')
      count.page('birdle')
      count.drawn('birdle')
      pass(2000)

      for (const card of [A.birdWithout, A.hummingbirdWithPart, A.bonus, A.birdWithPart]) {
        count.drawn('card', card)
        pass(2000)
      }
      count.drawn('birdle')
      count.drawn('card', A.birdWithPart)
      pass(2000)

      expect(names(sent).filter(name => /\d/.test(name))).toEqual([])
      expect(names(sent).slice(3)).toEqual([
        'view-card-bird', 'view-no-bird-part', 'view-card-hummingbird', 'view-bird-part', 'view-card-bonus',
      ])
    })

    it('counts a card by its number again once the router has been at the list or at the rules question page', () => {
      for (const between of ['list', 'rulings'] as const) {
        const { count, sent, pass } = browse()
        count.visit('birdle')
        count.drawn('birdle')
        count.drawn('card', A.birdWithPart)
        pass(2000)
        expect(names(sent).filter(name => /\d/.test(name))).withContext(between).toEqual([])

        count.drawn(between)
        count.drawn('card', A.birdWithPart)
        pass(2000)

        expect(names(sent).filter(name => /\d/.test(name))).withContext(between).toEqual([`view-card-bird-${A.birdWithPart}`])
      }
    })

    it('counts a card that a page load opened by its number, whatever the page before that load was but Birdle', () => {
      const befores = ['', 'https://www.example.com/wingsearch/birdle', 'https://navarog.github.io/wingsearch/',
        `https://navarog.github.io/wingsearch/card/${A.birdWithPart}`, 'https://navarog.github.io/wingsearch/rulings',
        'https://navarog.github.io/wyrmsearch/birdle', 'https://navarog.github.io/birdle', 'https://navarog.github.io/wingsearch/birdles']
      for (const referrer of befores) {
        const { count, sent, pass } = browse({ referrer, address: `https://navarog.github.io/wingsearch/card/${A.birdWithPart}` })
        count.visit('card')
        count.drawn('card', A.birdWithPart)
        pass(2000)

        expect(names(sent)).withContext(referrer).toEqual(['/', 'view-card-bird', 'view-bird-part', `view-card-bird-${A.birdWithPart}`])
      }
    })

    it('counts a card that a page load opened from Birdle by its kind, never by its number: a link of a card over it, in a new tab', () => {
      const befores = ['https://navarog.github.io/wingsearch/birdle', 'https://navarog.github.io/wingsearch/birdle?lang=de',
        'https://navarog.github.io/wingsearch/birdle/', 'https://navarog.github.io/wingsearch/birdle#top']
      for (const referrer of befores) {
        const { count, sent, pass } = browse({ referrer, address: `https://navarog.github.io/wingsearch/card/${A.birdWithPart}` })
        count.visit('card')
        count.drawn('card', A.birdWithPart)
        pass(2000)
        // A card gone on to from there is of the game too.
        count.drawn('card', A.bonus)
        pass(2000)

        expect(names(sent)).withContext(referrer).toEqual(['/', 'view-card-bird', 'view-bird-part', 'view-card-bonus'])
        // The site the visitor came from is this site itself, which is nothing, as before.
        expect(sent[0].fields).withContext(referrer).toEqual({ p: '/' })

        // Once the router has been at the list, a card is the visitor's own choice of the list again.
        count.drawn('list')
        count.drawn('card', A.birdWithPart)
        pass(4000)
        expect(names(sent).slice(4)).withContext(referrer).toEqual(['view-list', `view-card-bird-${A.birdWithPart}`])
      }
    })

    it('is not counted before the page has been seen, and then for what is drawn at that moment', () => {
      const { count, said, show, pass } = browse({ visible: false })
      count.visit('list')
      count.drawn('list')
      count.drawn('card', A.birdWithout)
      count.drawn('rulings')
      pass(2000)
      expect(said()).toEqual([])

      show()
      pass(0)
      expect(said()).toEqual([visit, told('view-rulings')])
      // What was drawn out of sight is counted when it is drawn again.
      count.drawn('list')
      pass(0)
      expect(said()).toEqual([visit, told('view-rulings'), told('view-list')])
    })

    it('is told nothing of before the page has loaded, nor where no visits are counted, from another host or in a frame', () => {
      const early = browse()
      early.count.drawn('list')
      expect(early.sent).toEqual([])

      const elsewhere = [
        { framed: true }, { visits: '' }, { visits: '', views: VIEWS }, { host: 'localhost' }, { host: 'somebody.github.io' },
      ]
      for (const visitor of elsewhere) {
        const { count, sent } = browse(visitor)
        count.visit('list')
        count.drawn('list')
        count.drawn('card', A.birdWithPart)
        count.drawn('rulings')
        expect(sent).withContext(JSON.stringify(visitor)).toEqual([])
      }
    })

    it('goes to the visits address with a views address set too: the views address gets what it got, one of four names', () => {
      const { count, sent, pass } = browse({ views: VIEWS })
      count.visit('list')
      count.drawn('list')
      pass(2000)
      count.page('card')
      count.drawn('card', A.birdWithPart)
      pass(2000)
      count.page('rulings')
      count.drawn('rulings')
      pass(2000)

      expect(names(sent.filter(({ to }) => to === VIEWS)))
        .toEqual(['wingsearch-view-list', 'wingsearch-view-card', 'wingsearch-view-rulings'])
      expect(names(sent.filter(({ to }) => to === VISITS))).toEqual([
        '/', 'view-list', 'view-card-bird', 'view-bird-part', `view-card-bird-${A.birdWithPart}`, 'view-rulings',
      ])
      for (const { fields } of sent.slice(1))
        expect(fields).toEqual({ p: fields.p, e: 'true' })
    })
  })

  // ---- the language ----

  describe('the language the site is shown in', () => {
    it('is named by the site\'s code for it, once for a page load, and again for another the visitor picks', () => {
      const { count, said, pass } = browse()
      count.visit('list')

      count.shownIn('en')
      count.shownIn('en')
      pass(2000)
      count.shownIn('de')
      count.shownIn('en')
      count.shownIn('de')
      pass(0)

      expect(said()).toEqual([visit, told('language-shown-en'), told('language-shown-de')])
    })

    it('is every code of the site\'s list, and nothing for a code the list does not have', () => {
      const { count, sent, pass } = browse({ views: VIEWS })
      count.visit('birdle')
      pass(2000)

      // `dk` and `jp` are codes the site once had: they are read from a link, and are no code of the list.
      for (const code of [...LANGUAGE_CODES, 'xx', 'EN', 'De', 'dk', 'jp', 'en-US', 'de_DE', 'german', WORD, '', ' en', 'constructor']) {
        count.shownIn(code)
        pass(2000)
      }
      for (const other of [null, undefined, 182, {}, ['de']])
        count.shownIn(other as unknown as string)

      // A code is said as every member is, in small letters: a code with a region (`xx-YY`) too.
      expect(names(sent).slice(3)).toEqual(LANGUAGE_CODES.map(code => `language-shown-${code.toLowerCase()}`))
      expect(LANGUAGE_CODES.length).toBeGreaterThan(1)
    })

    it('is not told before the page has been seen, and then as it is at that moment', () => {
      const { count, said, show, pass } = browse({ visible: false })
      count.visit('list')
      count.shownIn('en')
      count.shownIn('de')
      count.shownIn('fr')
      pass(2000)
      expect(said()).toEqual([])

      show()
      pass(0)
      expect(said()).toEqual([visit, told('language-shown-fr')])
    })

    it('goes with the visit and after it, at the visits address, with the fields p and e alone', () => {
      const { count, sent, pass } = browse({ views: VIEWS, referrer: `https://www.example.com/${WORD}`, address: WORDY })
      count.shownIn('ja')
      count.visit('list')
      // The visit and the view of the page leave with the page's first sight, the language in the task after it.
      expect(names(sent)).toEqual(['/', 'wingsearch-view-list'])
      pass(0)

      expect(names(sent)).toEqual(['/', 'wingsearch-view-list', 'language-shown-ja'])
      expect(sent[2].to).toBe(VISITS)
      expect(sent[2].fields).toEqual({ p: 'language-shown-ja', e: 'true' })
    })

    // A card's own address is five names: the visit, the kind of card, the kind of page, the card
    // and the language. Four leave in a second, and the one that waits is the language.
    it('leaves last: on a card\'s own address the card\'s name goes before it, and the language a second later', () => {
      const { count, sent, pass } = browse()
      count.shownIn('en')
      count.visit('card')
      count.drawn('card', A.birdWithPart)
      expect(names(sent)).toEqual(['/'])

      pass(0)
      expect(names(sent)).toEqual(['/', 'view-card-bird', 'view-bird-part', `view-card-bird-${A.birdWithPart}`])
      pass(1099)
      expect(sent.length).toBe(4)
      pass(1)
      expect(names(sent).slice(4)).toEqual(['language-shown-en'])
    })

    // With a views address the view of the page is a request of the load as well, and leaves with
    // the visit: the four that leave at once are then the visit, the view and the two fixed names
    // of the screen, and the card's own name waits with the language.
    it('leaves after the card\'s name where a views address is set, and both a second later than the view and the screen\'s names', () => {
      const { count, sent, pass } = browse({ views: VIEWS })
      count.shownIn('en')
      count.visit('card')
      count.drawn('card', A.birdWithPart)
      expect(names(sent)).toEqual(['/', 'wingsearch-view-card'])

      pass(0)
      expect(names(sent)).toEqual(['/', 'wingsearch-view-card', 'view-card-bird', 'view-bird-part'])
      pass(1099)
      expect(sent.length).toBe(4)
      pass(1)
      expect(names(sent).slice(4)).toEqual([`view-card-bird-${A.birdWithPart}`, 'language-shown-en'])
      expect(sent.filter(({ to }) => to === VIEWS).map(({ fields }) => fields.p)).toEqual(['wingsearch-view-card'])
    })

    it('is the fifth request of a bonus card\'s address where a views address is set, and the fourth of the list\'s', () => {
      const bonus = browse({ views: VIEWS })
      bonus.count.shownIn('en')
      bonus.count.visit('card')
      bonus.count.drawn('card', A.bonus)
      bonus.pass(0)
      expect(names(bonus.sent)).toEqual(['/', 'wingsearch-view-card', 'view-card-bonus', `view-card-bonus-${A.bonus}`])
      bonus.pass(1100)
      expect(names(bonus.sent).slice(4)).toEqual(['language-shown-en'])

      const list = browse({ views: VIEWS })
      list.count.shownIn('en')
      list.count.visit('list')
      list.count.drawn('list')
      list.pass(0)
      expect(names(list.sent)).toEqual(['/', 'wingsearch-view-list', 'view-list', 'language-shown-en'])
    })
  })

  // ---- many cards in a hurry ----

  describe('fifty cards in a hurry', () => {
    /** A visitor at the list, and fifty birds whose pages are of one kind: each ends with the part about the bird. */
    function hurry() {
      const visitor = browse()
      const { count, pass } = visitor
      count.visit('list')
      count.drawn('list')
      pass(5000)
      const birds = birdCards.filter(card => cardOf(card.id).part).slice(0, 50).map(card => card.id)
      return { ...visitor, birds }
    }
    const ownName = (bird: number) => `view-card-bird-${bird}`
    const own = (sent: Sent[]) => names(sent).filter(name => /^view-card-bird-[0-9]+$/.test(name))

    it('leave four requests in any second and a tenth, and drop cards\' own names where sixteen wait: the newest', () => {
      const { count, sent, pass, birds } = hurry()

      for (const bird of birds) {
        count.page('card')
        count.drawn('card', bird)
        pass(100)
      }
      pass(60000)

      for (let first = 0; first + 4 < sent.length; first++)
        expect(sent[first + 4].at - sent[first].at).withContext(`requests ${first} to ${first + 4}`).toBeGreaterThanOrEqual(1100)
      // The kind of card and the kind of page are sent whatever waits.
      expect(names(sent)).toContain('view-card-bird')
      expect(names(sent)).toContain('view-bird-part')
      // Five seconds of cards: four a second and a tenth leave, sixteen wait at the end, the rest is dropped.
      expect(own(sent).length).toBeGreaterThanOrEqual(30)
      expect(own(sent).length).toBeLessThanOrEqual(40)
      expect(new Set(names(sent)).size).toBe(sent.length)
      // What was sent is in the order the cards were drawn: a card that found no room is left out, none is sent late.
      const order = own(sent).map(name => birds.indexOf(Number(name.slice('view-card-bird-'.length))))
      expect(order).toEqual([...order].sort((a, b) => a - b))
    })

    // With a views address every card that is opened is a view as well, which is a request of the
    // first list, as it was before a screen had a name. Fifty of them in five seconds keep that
    // list full, so the views leave first, and nothing that says which screen or which card leaves
    // until the last view that waited has. A control pressed while sixteen views wait finds no
    // room, as it found none before a screen had a name, and is counted at its next press.
    it('send the cards\' views first where a views address is set, then the cards that waited, and a control at its next press', () => {
      const visitor = browse({ views: VIEWS })
      const { count, sent, pass } = visitor
      count.visit('list')
      count.drawn('list')
      pass(5000)
      const birds = birdCards.filter(card => cardOf(card.id).part).slice(0, 50).map(card => card.id)
      const before = sent.length

      for (const bird of birds) {
        count.page('card')
        count.drawn('card', bird)
        pass(100)
      }
      // The fold of the last card's page, pressed while sixteen views wait.
      count.used('related-rulings-fold')
      pass(60000)

      const told = names(sent).slice(before)
      for (let first = 0; first + 4 < sent.length; first++)
        expect(sent[first + 4].at - sent[first].at).withContext(`requests ${first} to ${first + 4}`).toBeGreaterThanOrEqual(1100)
      // The first card's view, its two fixed names and its own name left at once: nothing was waiting.
      expect(told.slice(0, 4)).toEqual(['wingsearch-view-card', 'view-card-bird', 'view-bird-part', ownName(birds[0])])
      // Then views and nothing else: those that left while the cards were opened and the sixteen
      // that waited at the end, thirty-three of the fifty in all. Seventeen found no room.
      expect(told.slice(4, 36)).toEqual(Array(32).fill('wingsearch-view-card'))
      // Then the cards that waited, the second to the seventeenth. The others found no room.
      expect(told.slice(36)).toEqual(birds.slice(1, 17).map(ownName))
      // The fold's name found the sixteen places of its list taken by views. Its next press is counted, at once.
      expect(told).not.toContain('related-rulings-fold')
      count.used('related-rulings-fold')
      expect(names(sent).slice(before + told.length)).toEqual(['related-rulings-fold'])
    })

    it('never drop or delay another name for a card\'s own: sixteen cards wait apart, a control used meanwhile goes first', () => {
      const { count, sent, pass, birds } = hurry()

      // Twenty cards in one moment. Nothing of them leaves in that moment: the kind of card and
      // the kind of page wait for the next task, sixteen cards wait behind them, and the last four find no room.
      for (const bird of birds.slice(0, 20))
        count.drawn('card', bird)
      expect(names(sent).slice(2)).toEqual([])

      // Two controls pressed in the same moment leave at once, before any of it. The nest that was
      // pressed is a name that says which one, as a card's own is, and finds no room among them.
      count.used('filter-nest', 'platform')
      count.used('related-rulings-fold')
      count.drawn('rulings')
      expect(names(sent).slice(2)).toEqual(['filter-nest', 'related-rulings-fold'])
      pass(60000)

      // Then the screens by their fixed names, and then the cards.
      expect(names(sent).slice(4)).toEqual(['view-card-bird', 'view-bird-part', 'view-rulings', ...birds.slice(0, 16).map(ownName)])

      // Nothing is held against a card whose name was dropped, or against the nest: the next drawing and the next press are counted.
      for (const bird of [birds[17], birds[19], birds[17]])
        count.drawn('card', bird)
      count.used('filter-nest', 'platform')
      pass(60000)
      expect(names(sent).slice(23)).toEqual([ownName(birds[17]), ownName(birds[19]), 'filter-nest-platform'])
      expect(new Set(names(sent)).size).toBe(sent.length)
    })

    it('never drop a control\'s name for a screen\'s or for which one it was: twenty controls in one moment are twenty names', () => {
      const { count, sent, pass } = hurry()
      const before = sent.length
      const rows: [ControlName, unknown][] = [
        ['filter-power', 'pink'], ['filter-food', 'fish'], ['filter-nest', 'bowl'], ['filter-beak', 'left'], ['filter-packs', 'promoUK'],
        ['filter-card-kinds', 'birds'], ['filter-habitats', 'wetland'], ['filter-expansions', 'asia'], ['bonus-filter', A.bonus],
        ['bird-part-jump', 'range'], ['bird-part-box', 'food'], ['bird-map-switched', 'range'],
      ]
      const alone: ControlName[] = [
        'filters-opened', 'filter-eggs', 'filter-points', 'filter-wingspan', 'filter-food-cost', 'filter-rulings', 'filter-reset',
        'language-opened',
      ]
      // A card's page and the rules question page are drawn in the middle of the presses, and another language is shown.
      for (const [control, member] of rows)
        (count.used as (control: ControlName, member: unknown) => void)(control, member)
      count.shownIn('de')
      count.drawn('card', A.birdWithPart)
      count.drawn('rulings')
      for (const control of alone)
        count.used(control)
      // In the moment of the presses the first four controls' names have left, and nothing that says which one or which screen.
      expect(names(sent).slice(before)).toEqual(rows.slice(0, 4).map(([control]) => control))
      pass(60000)

      // Every control's name, in the order of the presses, as if no name said which one: the last of them 4.4 seconds after the first.
      const told = sent.slice(before)
      expect(told.slice(0, 20).map(({ fields }) => fields.p)).toEqual([...rows.map(([control]) => control), ...alone])
      expect(told[19].at - told[0].at).toBe(4400)
      // Then the screens, then which one each control was, in the order of the presses, the card, and the language last.
      expect(told.slice(20).map(({ fields }) => fields.p)).toEqual([
        'view-card-bird', 'view-bird-part', 'view-rulings',
        'filter-power-pink', 'filter-food-fish', 'filter-nest-bowl', 'filter-beak-left', 'filter-packs-promo-uk', 'filter-card-kinds-birds',
        'filter-habitats-wetland', 'filter-expansions-asia', `bonus-filter-${A.bonus}`, 'bird-part-jump-range', 'bird-part-box-food',
        'bird-map-switched-range', `view-card-bird-${A.birdWithPart}`, 'language-shown-de',
      ])
      for (let first = before; first + 4 < sent.length; first++)
        expect(sent[first + 4].at - sent[first].at).withContext(`requests ${first} to ${first + 4}`).toBeGreaterThanOrEqual(1100)
    })

    it('never send which one it was without the control\'s name: a control that finds no room is dropped whole', () => {
      const { count, sent, pass } = hurry()
      const before = sent.length
      const twenty: ControlName[] = [
        'filters-opened', 'filter-eggs', 'filter-points', 'filter-wingspan', 'filter-food-cost', 'filter-rulings', 'filter-reset',
        'language-opened', 'card-opened-bird', 'card-opened-hummingbird', 'card-opened-bonus', 'card-link', 'list-link',
        'related-rulings-fold', 'ruling-note', 'link-species', 'link-source', 'fan-art-submit', 'rules-link', 'birdle-link',
      ]
      for (const control of twenty)
        count.used(control)
      // Four have left and sixteen wait: the row of foods finds no room, and neither does which food it was.
      count.used('filter-food', 'fish')
      pass(60000)

      expect(names(sent).slice(before)).toEqual(twenty)

      // Its next use is counted, with which one it was after it.
      count.used('filter-food', 'seed')
      pass(60000)

      expect(names(sent).slice(before + 20)).toEqual(['filter-food', 'filter-food-seed'])
    })

    it('drop a card\'s own name that finds no room, and never a name that waits for one that arrives', () => {
      const { count, sent, pass, birds } = hurry()

      for (const bird of birds)
        count.drawn('card', bird)
      pass(60000)

      // The kind of card and the kind of page leave first, sixteen cards wait, and thirty-four find no room.
      expect(own(sent)).toEqual(birds.slice(0, 16).map(ownName))
    })
  })

  // ---- every name of use ----

  // Everything the site can send beside the two paths and the names of a game: the fixed names
  // of the controls and of the screens, and for each family the names of its members, made here
  // from the lists and the site's data. Handing the service everything, in every way, sends
  // these and nothing else.
  describe('every name of use', () => {
    const FIXED = [...CONTROL_NAMES, ...VIEW_NAMES, ...STATE_NAMES] as string[]
    const MEMBERS = FAMILIES.flatMap(family => familyNames(family))
    const query = defaultQuery()
    /** The fixed label of a pill under a typed range, or the wingspan's button for the flightless birds. */
    const PILL = '([0-9]{1,3}-[0-9]{1,3}|up-to-[0-9]{2}|over-[0-9]{3}|flightless)'
    /** How many members each family has, from the data. */
    const COUNTS: Record<Family, number> = {
      'filter-power': Object.keys(query.colors).length, 'filter-food': Object.keys(query.food).length,
      // The beak's two switches and the birds whose beak points neither way; the pills under a typed
      // range, and with the wingspan's the button for the flightless birds.
      'filter-nest': Object.keys(query.nest).length, 'filter-beak': Object.keys(query.beak).length + 1,
      'filter-points': RANGE_PILLS.points.length, 'filter-wingspan': RANGE_PILLS.wingspan.length + 1,
      'filter-expansions': Object.keys(query.expansion).length, 'filter-packs': Object.keys(query.promoPack).length,
      'filter-card-kinds': 3, 'filter-habitats': Object.keys(query.stats.habitat).length,
      'bonus-filter': BonusCards.length, 'bird-part-jump': 10, 'bird-part-box': 11, 'bird-map-switched': 2, 'card-page-jump': 2,
      'search-typed': 4,
      'bird-display': 3, 'language-picked': LANGUAGE_CODES.length, 'first-visit-way': 3, 'rulings-asked': 2, 'bird-page-form': 2,
      'link-footer': 9, 'link-species': 3, 'link-source': 5, 'birdle-share': 3, 'birdle-sheet': 3,
      'view-card-bird': birdCards.length, 'view-card-hummingbird': HummingbirdCards.length, 'view-card-bonus': BonusCards.length,
      'language-shown': LANGUAGE_CODES.length,
      'first-visit-line': 2, 'view-bird-maps': 4, 'error-file': 8,
    }
    /** The families whose members are sent without a fixed name before them: the language, and what a page met. */
    const ALONE: readonly string[] = [SHOWN_IN, ...MET]
    /**
     * The pattern a member's name has, by its family: a number where the family is of cards, a code
     * where it is of languages, and the fixed label of a pill where it is of a typed range. A
     * language's code is two letters, and after them a region of two letters or a script of four.
     */
    const pattern = (family: Family): RegExp => /^(bonus-filter|view-card-(bird|hummingbird|bonus))$/.test(family)
      ? new RegExp(`^${family}-[1-9][0-9]{0,3}$`)
      : family === SHOWN_IN || family === 'language-picked' ? new RegExp(`^${family}-[a-z]{2}(-[a-z]{2}|-[a-z]{4})?$`)
        : family === 'filter-points' || family === 'filter-wingspan' ? new RegExp(`^${family}-${PILL}$`)
          : new RegExp(`^${family}-[a-z]+(-[a-z]+)*$`)

    it('is a fixed name of three lists, or a member\'s name of one of thirty-three families, and each stands once', () => {
      expect(VIEW_NAMES as readonly string[]).toEqual([
        'view-list', 'view-rulings', 'view-card-bird', 'view-card-hummingbird', 'view-card-bonus', 'view-bird-part', 'view-no-bird-part',
      ])
      expect(STATE_NAMES as readonly string[]).toEqual(STATES)
      expect(MET as readonly string[]).toEqual(['first-visit-line', 'view-bird-maps', 'error-file'])
      for (const name of FIXED)
        expect(name).toMatch(/^[a-z]+(-[a-z]+)+$/)
      expect(FAMILIES.length).toBe(33)
      expect(Object.keys(COUNTS)).toEqual(FAMILIES)
      for (const family of FAMILIES) {
        expect(familyNames(family).length).withContext(family).toBe(COUNTS[family])
        for (const name of familyNames(family))
          expect(name).withContext(family).toMatch(pattern(family))
        // A family adds to a fixed name, so that the fixed name is the family's total. The language
        // has none, and neither have the three families of what a page met.
        expect(FIXED.includes(family)).withContext(family).toBe(!ALONE.includes(family))
      }
      const all = [...FIXED, ...MEMBERS]
      expect(new Set(all).size).toBe(all.length)
      // No name of use is one of the service's other names.
      for (const name of all)
        expect(name).not.toMatch(/^\/|^birdle-(try|out-of-tries|gave-up)|^wingsearch-/)
      // Each matches its own family's pattern and no other family's, and no fixed name is a member's.
      for (const name of all)
        expect(FAMILIES.filter(family => familyNames(family).includes(name)).length).withContext(name).toBe(FIXED.includes(name) ? 0 : 1)
    })

    it('holds a digit only in a card\'s number, which is a number the card data has, and in the fixed label of a pill', () => {
      const numbers = new Set([...birdCards, ...HummingbirdCards, ...BonusCards].map(card => String(card.id)))
      // The pills under the two typed ranges, each by its own fixed label: the numbers are the pill's, never a typed one.
      const pills = [
        ...RANGE_PILLS.points.map(pill => `filter-points-${pill.label}`),
        ...RANGE_PILLS.wingspan.map(pill => `filter-wingspan-${pill.label}`),
      ]
      expect(pills).toEqual([
        'filter-points-0-2', 'filter-points-3-4', 'filter-points-5-6', 'filter-points-7-9',
        'filter-wingspan-up-to-30', 'filter-wingspan-31-40', 'filter-wingspan-41-50', 'filter-wingspan-51-65', 'filter-wingspan-66-75',
        'filter-wingspan-76-100', 'filter-wingspan-over-100',
      ])
      for (const name of [...FIXED, ...MEMBERS]) {
        const digits = name.replace(/\D/g, '')
        if (!digits || pills.includes(name))
          continue
        expect(name).toMatch(/^(bonus-filter|view-card-(bird|hummingbird|bonus))-[0-9]+$/)
        expect(numbers.has(digits)).withContext(name).toBeTrue()
      }
      expect(numbers.size).toBe(birdCards.length + HummingbirdCards.length + BonusCards.length)
    })

    it('is all the service sends, whatever it is handed and however: every fixed name and every member, at the visits address', () => {
      const { count, all: sent, pass, trespasses, hear } = browse({
        views: VIEWS, referrer: `https://www.example.com/${WORD}`, address: WORDY, installed: true,
      })
      count.visit('list')
      pass(2000)
      const settle = () => pass(2000)

      // Every value of every family, handed over with every control: a value is sent with its own family's control alone.
      const values = [...new Set<string | number>([
        ...Object.keys(query.colors), ...Object.keys(query.food), ...Object.keys(query.nest), ...Object.keys(query.beak),
        ...Object.keys(query.expansion), ...Object.keys(query.promoPack), ...Object.keys(query.stats.habitat), ...Object.keys(query.stats),
        ...BonusCards.map(card => card.id), 'lead', 'size', 'habitat', 'food', 'nesting', 'behaviour', 'range', 'conservation', 'fun',
        'names', 'sources', 'seen', 'card', 'bird', 'text', 'sentence', 'nothing', ...LANGUAGE_CODES, A.birdWithPart, A.hummingbirdWithout,
        'silhouette', 'robbie', 'plates', 'english', 'kept', 'taken', 'found', 'propose', 'correct',
        'author', 'data', 'cardenio-modern', 'jost', 'open-sans', 'pangolin', 'amatic-sc', 'yellowtail', 'what-is-counted',
        'ebird', 'all-about-birds', 'wikipedia', 'ruling', 'scan', 'licence', 'fan-art', 'bird-part', 'sheet', 'copied', 'failed',
        'how-to-play', 'results', 'your-results', 'shown', 'offered', 'both', 'sightings', 'none', 'language', 'species', 'rulings',
        'birdle', 'neither', ...RANGE_PILLS.points.map(pill => pill.label), ...RANGE_PILLS.wingspan.map(pill => pill.label), 'flightless',
        ...(NO_MEMBERS as (string | number)[]),
      ])]
      for (const control of [...CONTROL_NAMES, ...VIEW_NAMES, ...FAMILIES, ...NO_CONTROLS])
        for (const value of values) {
          (count.used as (control: string, member: unknown) => void)(control, value)
          settle()
        }
      // Every page, with every number a card could have and many it could not.
      for (const kind of ['list', 'rulings', 'birdle', 'card', WORD] as PageKind[])
        for (let number = -2; number <= 2100; number++) {
          count.drawn(kind, number)
          settle()
        }
      for (const code of [...LANGUAGE_CODES, 'xx', 'dk', WORD, '']) {
        count.shownIn(code)
        settle()
      }
      // What a page can meet: every state and every family, with every value; an empty list; what
      // a card's page holds, of every card and of numbers no card has; and what the window says.
      for (const state of [...STATE_NAMES, ...FAMILIES, ...CONTROL_NAMES, ...NO_CONTROLS])
        for (const value of [undefined, ...values.filter(value => typeof value !== 'number')]) {
          (count.met as (state: string, member: unknown) => void)(state, value)
          settle()
        }
      for (const nothing of [true, false, true, WORD, 1] as boolean[]) {
        count.drawn('list')
        count.listShows(nothing)
        settle()
      }
      const cards = [
        A.birdWithPart, A.birdWithout, A.hummingbirdWithPart, A.hummingbirdWithout, A.bonus, A.withPlate, A.withoutPlate, 0, 9999,
      ]
      for (const card of cards) {
        count.drawn('card', card)
        for (const state of [...STATE_NAMES, ...FAMILIES, WORD])
          for (const value of [undefined, 'both', 'range', 'sightings', 'none', 'fish', WORD]) {
            (count.holds as (card: number, state: string, member: unknown) => void)(card, state, value)
            settle()
          }
      }
      for (const event of ['appinstalled', 'error', 'unhandledrejection', 'appinstalled', 'error']) {
        hear(event)
        settle()
      }

      const told = names(sent.filter(({ to }) => to === VISITS))
      expect(new Set(told).size).toBe(told.length)
      expect([...told].sort()).toEqual(['/', ...FIXED, ...MEMBERS].sort())
      expect(names(sent.filter(({ to }) => to !== VISITS))).toEqual(['wingsearch-view-list'])
      for (const { fields, url } of sent.slice(2)) {
        expect(fields).toEqual({ p: fields.p, e: 'true' })
        expect(url).not.toContain(WORD)
      }
      expect(trespasses).toEqual([])
    })

    it('is as many names as the lists and the data give', () => {
      expect(CONTROL_NAMES.length).toBe(65)
      expect(VIEW_NAMES.length).toBe(7)
      expect(STATE_NAMES.length).toBe(8)
      expect(MEMBERS.length).toBe(Object.values(COUNTS).reduce((sum, count) => sum + count, 0))
    })
  })

  describe('the counter\'s limit of four requests a second', () => {
    it('lets four requests leave at once and sends the rest when a second and a tenth have passed', () => {
      const { count, said, pass } = browse({ views: VIEWS })

      count.visit('list')
      for (let card = 0; card < 5; card++)
        count.page('card')
      expect(said()).toEqual([visit, view('list'), view('card'), view('card')])

      pass(1099)
      expect(said().length).toBe(4)

      pass(1)
      expect(said()).toEqual([visit, view('list'), view('card'), view('card'), view('card'), view('card'), view('card')])
    })

    it('never lets more than four leave in any second and a tenth, however they arrive', () => {
      const { count, sent, pass } = browse({ views: VIEWS })

      count.visit('list')
      for (let step = 0; step < 40; step++) {
        pass(130)
        if (step < 14)
          count.page('card')
      }

      expect(sent.length).toBe(16)
      for (let first = 0; first + 4 < sent.length; first++)
        expect(sent[first + 4].at - sent[first].at).withContext(`requests ${first} to ${first + 4}`).toBeGreaterThanOrEqual(1100)
    })

    it('sends a request that is alone at once', () => {
      const { count, said, pass } = browse({ views: VIEWS })

      count.visit('list')
      pass(5000)
      count.page('card')

      expect(said()).toEqual([visit, view('list'), view('card')])
    })

    it('drops what would wait behind sixteen others, and sends those sixteen', () => {
      const { count, sent, pass } = browse({ views: VIEWS })

      count.visit('list')
      for (let card = 0; card < 40; card++)
        count.page('card')
      pass(60000)

      // The visit, the list and two cards at once; sixteen cards in their turn.
      expect(sent.length).toBe(4 + 16)
    })
  })

  // ---- what a page meets without a press ----

  describe('what a page meets without a press', () => {
    /** The stand-in browser with everything it sent in `sent` and `said()`, what a page met among it. */
    const browseAll = (visit?: Visit) => {
      const browser = browse(visit)
      return { ...browser, sent: browser.all, said: browser.saidAll }
    }
    const met = (count: CountService) => count.met.bind(count) as (state: string, member?: unknown) => void
    const holds = (count: CountService) => count.holds.bind(count) as (card: number, state: string, member?: unknown) => void
    /** The names that were sent after the visit, without the screens', the cards' and the language's. */
    const states = (sent: Sent[]) => names(sent).filter(name => (STATE_NAMES as readonly string[]).includes(name)
      || (MET as readonly string[]).some(family => name.startsWith(`${family}-`)))

    it('is an address the app has no page for and an error the app did not catch, each by a fixed name with nothing beside it', () => {
      const { count, sent, said, pass } = browseAll()
      count.visit('list')
      count.drawn('list')
      pass(2000)

      count.met('address-unknown')
      count.met('error-app')
      pass(2000)

      expect(said()).toEqual([visit, told('view-list'), told('address-unknown'), told('error-app')])
      expect(sent[2].url).toBe(`${VISITS}?p=address-unknown&e=true`)
      expect(sent[2].init).toEqual(sent[0].init)
    })

    it('is sent once for a page load, however often it is met: a hundred errors are one name', () => {
      const { count, said, pass, hear } = browseAll()
      count.visit('list')

      for (let times = 0; times < 100; times++) {
        count.met('error-app')
        count.met('address-unknown')
        count.met('error-file', 'language')
        hear('error')
        hear('unhandledrejection')
        pass(100)
      }
      pass(60000)

      expect(said()).toEqual([visit, told('error-app'), told('address-unknown'), told('error-file-language')])
    })

    it('is at most four names for a page load before a control is used: a fifth is not sent, and is not kept to be sent', () => {
      expect(MOST_UNPRESSED).toBe(4)
      const { count, sent, pass, hear } = browseAll({ installed: true })
      count.visit('card')
      count.drawn('card', A.withPlate)
      count.holds(A.withPlate, 'view-fan-art')
      count.holds(A.withPlate, 'view-bird-maps', 'range')
      // The page of a bird in the installed app has its four. Whatever fails on it now is a fifth.
      for (const kind of ['language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings', 'birdle'] as const)
        count.met('error-file', kind)
      count.met('error-app')
      count.met('address-unknown')
      hear('error')
      hear('appinstalled')
      pass(60000)
      expect(states(sent)).toEqual(['visit-installed', 'view-plate', 'view-fan-art', 'view-bird-maps-range'])

      // Nothing waited: a control that is used brings none of them, and the page says what it meets from then on.
      count.used('card-page-jump')
      pass(60000)
      expect(states(sent)).toEqual(['visit-installed', 'view-plate', 'view-fan-art', 'view-bird-maps-range'])
      count.met('error-file', 'species')
      count.met('error-app')
      pass(60000)
      expect(states(sent))
        .toEqual(['visit-installed', 'view-plate', 'view-fan-art', 'view-bird-maps-range', 'error-file-species', 'error-app'])
    })

    it('tells what a card\'s page holds beyond the four once a control was used and a part of the page says it again', () => {
      const { count, sent, pass } = browseAll({ installed: true })
      count.visit('card')
      count.drawn('card', A.withPlate)
      count.met('error-file', 'species')
      count.met('error-file', 'plates')
      // The page's fifth and sixth: what the card's page holds, which its parts say whenever they are drawn.
      count.holds(A.withPlate, 'view-fan-art')
      count.holds(A.withPlate, 'view-bird-maps', 'range')
      pass(60000)
      const four = ['visit-installed', 'view-plate', 'error-file-species', 'error-file-plates']
      expect(states(sent)).toEqual(four)

      // A control is used: nothing was put by, so nothing follows it.
      count.used('card-page-jump')
      pass(60000)
      expect(states(sent)).toEqual(four)
      // The "Fan art" part is drawn again and says what it said: the page says what it holds from then on.
      count.holds(A.withPlate, 'view-fan-art')
      pass(60000)
      expect(states(sent)).toEqual([...four, 'view-fan-art', 'view-bird-maps-range'])
    })

    it('counts toward the four only what was sent: a name that is met again, and a string that is no name, take no place', () => {
      const { count, sent, pass } = browseAll()
      count.visit('list')
      for (let times = 0; times < 10; times++) {
        count.met('error-app')
        met(count)('error-file', WORD)
        met(count)(WORD)
      }
      count.met('error-file', 'language')
      count.met('error-file', 'plates')
      count.met('address-unknown')
      count.met('error-file', 'species')
      pass(60000)

      expect(states(sent)).toEqual(['error-app', 'error-file-language', 'error-file-plates', 'address-unknown'])
    })

    it('is a file that did not arrive by the kind of file, a first visit\'s '
      + 'line by its kind, and nothing for a word that is neither', () => {
      const { count, sent, pass, trespasses } = browseAll()
      count.visit('list')
      // A control was used: a page load says no more than four such names before that (below).
      count.used('filters-opened')

      for (const kind of ['language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings', 'birdle'] as const)
        count.met('error-file', kind)
      for (const kind of ['shown', 'offered'] as const)
        count.met('first-visit-line', kind)
      pass(20000)
      for (const no of [WORD, '', 'Language', 'assets/data/i18n/de.json',
        `https://navarog.github.io/wingsearch/assets/data/i18n/${WORD}.json`,
        'de', 404, 'TypeError', 'Failed to fetch', null, undefined, {}, ['language'], 'constructor', '__proto__'])
        for (const family of ['error-file', 'first-visit-line'])
          met(count)(family, no)
      pass(20000)

      expect(states(sent)).toEqual([
        'error-file-language', 'error-file-bird-part', 'error-file-sightings', 'error-file-plates', 'error-file-fan-art',
        'error-file-species', 'error-file-rulings', 'error-file-birdle', 'first-visit-line-shown', 'first-visit-line-offered',
      ])
      expect(names(sent).length).toBe(12)
      expect(trespasses).toEqual([])
    })

    it('sends no other name of the service\'s, whatever it is handed: not a '
      + 'control\'s, a screen\'s, a card\'s or a member of another family', () => {
      const { count, said, pass } = browseAll()
      count.visit('list')

      for (const state of [...CONTROL_NAMES, ...VIEW_NAMES, ...FAMILIES.filter(family => !(MET as readonly string[]).includes(family)),
        'list-empty', 'app-installed', 'visit-installed', 'view-plate', 'view-no-plate', 'view-fan-art', 'view-bird-maps',
        ...NO_CONTROLS.filter(name => name !== 'address-unknown' && name !== 'error-app')])
        for (const member of [undefined, 'fish', 'de', 'range', 'both', A.birdWithPart, 'language', 'shown', WORD]) {
          met(count)(state, member)
          pass(300)
        }

      expect(said()).toEqual([visit])
    })

    it('waits behind everything else: a visit, a control, a screen, a card and '
      + 'the language leave before it, as they left without it', () => {
      const { count, sent, pass } = browseAll({ views: VIEWS })
      count.shownIn('en')
      count.met('address-unknown')
      count.visit('card')
      count.drawn('card', A.withPlate)
      count.used('card-page-jump')
      pass(0)

      // The first four are what left before a page said what it met; what it met follows, last.
      expect(names(sent)).toEqual(['/', 'wingsearch-view-card', 'card-page-jump', 'view-card-bird'])
      pass(10000)
      expect(names(sent).slice(4)).toEqual([
        cardOf(A.withPlate).part ? 'view-bird-part' : 'view-no-bird-part', `view-card-bird-${A.withPlate}`, 'language-shown-en',
        'address-unknown', 'view-plate',
      ])
    })

    it('is told when the page is first seen where it was met before that, and never before', () => {
      const { count, said, show, pass, hear } = browseAll({ visible: false })
      count.visit('list')
      count.drawn('list')

      count.met('address-unknown')
      count.met('error-file', 'plates')
      count.listShows(true)
      hear('error')
      pass(10000)
      expect(said()).toEqual([])

      show()
      pass(10000)
      // The list's own first, with the screen, and then what was met while nobody looked, in the order it was met.
      expect(said())
        .toEqual([visit, told('view-list'), told('list-empty'), told('address-unknown'), told('error-file-plates'), told('error-app')])
    })

    it('is told nothing of before the page has loaded, where no visits are counted, from another host or in a frame', () => {
      const before = browseAll()
      before.count.met('error-app')
      before.count.listShows(true)
      before.count.holds(A.withPlate, 'view-fan-art')
      before.pass(10000)
      expect(before.said()).toEqual([])

      for (const visit of [{ visits: '' }, { host: 'localhost' }, { host: 'example.com' }, { framed: true }] as Visit[]) {
        const { count, said, pass, hear } = browseAll({ ...visit, installed: true })
        count.visit('card')
        count.drawn('card', A.withPlate)
        count.met('error-app')
        count.met('address-unknown')
        count.met('error-file', 'language')
        count.met('first-visit-line', 'shown')
        count.holds(A.withPlate, 'view-fan-art')
        count.holds(A.withPlate, 'view-bird-maps', 'range')
        count.listShows(true)
        hear('error')
        hear('appinstalled')
        pass(10000)
        expect(said()).withContext(JSON.stringify(visit)).toEqual([])
      }
    })

    it('goes to the visits address with a views address set too, and nothing of it to the views address', () => {
      const { count, sent, pass, hear } = browseAll({ views: VIEWS, installed: true })
      count.visit('card')
      count.drawn('card', A.withPlate)
      count.used('card-page-jump')
      count.holds(A.withPlate, 'view-fan-art')
      count.holds(A.withPlate, 'view-bird-maps', 'both')
      count.met('error-app')
      count.met('address-unknown')
      count.met('error-file', 'bird-part')
      count.met('first-visit-line', 'offered')
      hear('appinstalled')
      count.drawn('list')
      count.listShows(true)
      pass(20000)

      expect(names(sent.filter(({ to }) => to === VIEWS))).toEqual(['wingsearch-view-card'])
      expect(states(sent.filter(({ to }) => to === VISITS)).sort()).toEqual([
        'address-unknown', 'app-installed', 'error-app', 'error-file-bird-part', 'first-visit-line-offered', 'list-empty',
        'view-bird-maps-both', 'view-fan-art', 'view-plate', 'visit-installed',
      ])
      for (const { fields } of sent.filter(({ fields }) => states([{ fields } as Sent]).length))
        expect(fields).toEqual({ p: fields.p, e: 'true' })
    })

    describe('an error', () => {
      it('is heard at the window, as an error and as a promise nobody waited for, and nothing of it is read', () => {
        const { count, said, hear, trespasses, pass } = browseAll()
        count.visit('list')

        hear('unhandledrejection')
        hear('error')
        pass(2000)

        expect(said()).toEqual([visit, told('error-app')])
        // The event was a watched object: no part of it was asked for.
        expect(trespasses).toEqual([])
      })

      it('is not listened for where no visits are counted: nothing is heard that could not be told', () => {
        const { count, heard } = browseAll({ visits: '' })
        count.visit('list')

        expect(heard.size).toBe(0)
      })
    })

    describe('the installed app', () => {
      it('is a visit from it by one name, where the page is shown in a window of its own or iOS says so, and no name otherwise', () => {
        for (const [installed, names] of [[true, ['visit-installed']], ['ios', ['visit-installed']], [false, []]] as const) {
          const { count, sent, pass } = browseAll({ installed })
          count.visit('list')
          pass(5000)

          expect(states(sent)).withContext(String(installed)).toEqual(names as unknown as string[])
        }
      })

      it('goes with the visit when the page is first seen, once, and after everything else the page load says', () => {
        const { count, said, show, pass } = browseAll({ installed: true, visible: false })
        count.shownIn('en')
        count.visit('list')
        count.drawn('list')
        pass(5000)
        expect(said()).toEqual([])

        show()
        show()
        pass(5000)
        expect(said()).toEqual([visit, told('view-list'), told('language-shown-en'), told('visit-installed')])
      })

      it('is the installing by a name of its own, once, when the browser says the site was installed', () => {
        const { count, said, hear, pass } = browseAll()
        count.visit('list')

        hear('appinstalled')
        hear('appinstalled')
        pass(5000)

        expect(said()).toEqual([visit, told('app-installed')])
      })
    })

    describe('a list that shows no card', () => {
      it('is one name, once for a page load, while the list is what the router is at', () => {
        const { count, said, pass } = browseAll()
        count.visit('list')
        count.drawn('list')
        pass(2000)

        count.listShows(false)
        pass(2000)
        expect(said()).toEqual([visit, told('view-list')])

        count.listShows(true)
        count.listShows(false)
        count.listShows(true)
        pass(2000)
        expect(said()).toEqual([visit, told('view-list'), told('list-empty')])
      })

      it('is not counted behind a card\'s page, behind the rules question page or '
        + 'under Birdle, and is when the list is seen empty after them', () => {
        for (const [kind, card] of [['card', A.withPlate], ['card', A.bonus], ['rulings', undefined], ['birdle', undefined]] as const) {
          const { count, sent, pass } = browseAll()
          count.visit(kind)
          count.drawn(kind, card)
          count.listShows(true)
          pass(5000)
          expect(states(sent)).withContext(kind).not.toContain('list-empty')

          count.drawn('list')
          pass(5000)
          expect(states(sent)).withContext(kind).toContain('list-empty')
        }
      })

      it('is counted at an address that names no card, which shows the list, and is '
        + 'not when the list has cards again by the time it is seen', () => {
        const unknown = browseAll()
        unknown.count.visit('card')
        unknown.count.drawn('card', 9999)
        unknown.count.listShows(true)
        unknown.pass(2000)
        expect(states(unknown.sent)).toEqual(['list-empty'])

        const filled = browseAll({ visible: false })
        filled.count.visit('list')
        filled.count.drawn('list')
        filled.count.listShows(true)
        filled.count.listShows(false)
        filled.show()
        filled.pass(2000)
        expect(states(filled.sent)).toEqual([])
      })
    })

    describe('what the page of a bird or a hummingbird holds', () => {
      it('is a historical plate or none, by the pack\'s list in the bundle, with the card\'s own name and after it', () => {
        const { count, sent, pass } = browseAll()
        count.visit('card')
        count.drawn('card', A.withPlate)
        pass(5000)
        count.drawn('card', A.withoutPlate)
        pass(5000)

        expect(names(sent).slice(1).filter(name => !/^view-(bird-part|no-bird-part)$/.test(name))).toEqual([
          'view-card-bird', `view-card-bird-${A.withPlate}`, 'view-plate', `view-card-bird-${A.withoutPlate}`, 'view-no-plate',
        ])
      })

      it('is the same two names for every card of the pack and every card without one, and none for a bonus card', () => {
        for (const card of [...birdCards, ...HummingbirdCards].filter((_, at) => at % 37 === 0)) {
          const { count, sent, pass } = browseAll()
          count.visit('card')
          count.drawn('card', card.id)
          pass(5000)
          expect(states(sent)).withContext(String(card.id)).toEqual([cardOf(card.id).plate ? 'view-plate' : 'view-no-plate'])
        }
        const bonus = browseAll()
        bonus.count.visit('card')
        bonus.count.drawn('card', A.bonus)
        holds(bonus.count)(A.bonus, 'view-fan-art')
        holds(bonus.count)(A.bonus, 'view-bird-maps', 'none')
        bonus.pass(5000)
        expect(states(bonus.sent)).toEqual([])
      })

      it('is a picture of fan art and the maps the page has, said by the page\'s parts for the card the router is at, once each', () => {
        const { count, sent, pass } = browseAll()
        count.visit('card')
        count.drawn('card', A.withPlate)
        pass(5000)

        count.holds(A.withPlate, 'view-fan-art')
        count.holds(A.withPlate, 'view-bird-maps', 'range')
        count.holds(A.withPlate, 'view-fan-art')
        count.holds(A.withPlate, 'view-bird-maps', 'range')
        pass(5000)

        expect(states(sent)).toEqual(['view-plate', 'view-fan-art', 'view-bird-maps-range'])
      })

      it('says each of the four words for the maps and no other, and nothing for a name that is not a page\'s to hold', () => {
        for (const maps of ['both', 'range', 'sightings', 'none'] as const) {
          const { count, sent, pass } = browseAll()
          count.visit('card')
          count.drawn('card', A.withoutPlate)
          count.holds(A.withoutPlate, 'view-bird-maps', maps)
          pass(5000)
          expect(states(sent)).toEqual(['view-no-plate', `view-bird-maps-${maps}`])
        }
        const { count, sent, pass } = browseAll()
        count.visit('card')
        count.drawn('card', A.withoutPlate)
        for (const state of [...CONTROL_NAMES, ...VIEW_NAMES, ...FAMILIES.filter(family => family !== 'view-bird-maps'),
          'list-empty', 'error-app', 'address-unknown', 'app-installed', 'visit-installed', 'view-plate', 'view-no-plate', WORD])
          for (const member of [undefined, 'range', 'language', 'fish', A.withoutPlate, WORD])
            holds(count)(A.withoutPlate, state, member)
        for (const member of [undefined, WORD, 'Range', 'seen', 'map', 3, null, {}])
          holds(count)(A.withoutPlate, 'view-bird-maps', member)
        pass(20000)
        expect(states(sent)).toEqual(['view-no-plate'])
      })

      it('is kept for the card it was said of: a part that speaks before the router '
        + 'arrives is counted when it does, and never for another card', () => {
        const { count, sent, pass } = browseAll()
        count.visit('list')
        count.drawn('list')
        count.holds(A.withPlate, 'view-fan-art')
        count.holds(A.withPlate, 'view-bird-maps', 'both')
        pass(5000)
        expect(states(sent)).toEqual([])

        // Another card: what was said of the first is not this card's.
        count.drawn('card', A.withoutPlate)
        pass(5000)
        expect(states(sent)).toEqual(['view-no-plate'])

        count.drawn('card', A.withPlate)
        pass(5000)
        expect(states(sent)).toEqual(['view-no-plate', 'view-plate', 'view-fan-art', 'view-bird-maps-both'])
      })

      it('is not counted over Birdle: a card that is open over the puzzle says nothing of its plate, its fan art or its maps', () => {
        const { count, said, pass } = browseAll()
        count.visit('birdle')
        count.drawn('birdle')
        pass(2000)

        // The page of a guessed bird is drawn over the puzzle: the router stays at Birdle.
        count.holds(A.withPlate, 'view-fan-art')
        count.holds(A.withPlate, 'view-bird-maps', 'range')
        count.used('birdle-card')
        pass(5000)

        expect(said()).toEqual([visit, puzzle, told('birdle-card')])
      })

      it('is not counted for a card that is reached from Birdle, which is '
        + 'counted by its kind alone, until the list was on the screen', () => {
        const { count, sent, pass } = browseAll()
        count.visit('birdle')
        count.drawn('birdle')
        count.holds(A.withPlate, 'view-fan-art')
        // A ruling's link in the card over the puzzle leads to the card's own address.
        count.used('card-link')
        count.drawn('card', A.withPlate)
        count.holds(A.withPlate, 'view-fan-art')
        count.holds(A.withPlate, 'view-bird-maps', 'range')
        pass(5000)
        // And on to another card, and back.
        count.drawn('card', A.withoutPlate)
        count.holds(A.withoutPlate, 'view-bird-maps', 'none')
        count.drawn('card', A.withPlate)
        pass(5000)

        expect(states(sent)).toEqual([])
        expect(names(sent).filter(name => /\d/.test(name))).toEqual([])

        // The list, and the same card from there: a card like any other, by what its page says of it then.
        count.drawn('list')
        count.drawn('card', A.withPlate)
        count.holds(A.withPlate, 'view-fan-art')
        pass(5000)
        expect(states(sent)).toEqual(['view-plate', 'view-fan-art'])
      })

      it('is not counted for a card whose page was loaded from Birdle: a link of a card over it, in a tab of its own', () => {
        const { count, sent, pass } = browseAll({ referrer: `https://${LIVE_HOST}/wingsearch/${DAILY_PATH}` })
        count.visit('card')
        count.drawn('card', A.withPlate)
        count.holds(A.withPlate, 'view-fan-art')
        count.holds(A.withPlate, 'view-bird-maps', 'range')
        pass(5000)

        expect(states(sent)).toEqual([])
        expect(names(sent)).toEqual(['/', 'view-card-bird', cardOf(A.withPlate).part ? 'view-bird-part' : 'view-no-bird-part'])
      })
    })

    // The plates' two files are asked for by the page of a bird that has a plate, and a file of
    // the part about the bird by the page of a bird that has the part. So that such a file did
    // not arrive says that the card has the thing, which of a card over Birdle is something of a
    // guessed bird or of the day's: it is told only where the card's own number is.
    describe('a file of a card\'s page that does not arrive', () => {
      /** The kinds a card's page asks for, written out: a kind that joins the code's list is looked at here. */
      const OF_A_CARD = ['bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings'] as const
      /** A language's file and Birdle's own code, which no card's page asks for. */
      const OF_NO_CARD = ['language', 'birdle'] as const
      const files = (sent: Sent[]) => names(sent).filter(name => name.startsWith('error-file-'))

      it('is one of six kinds, and the two others are asked for by no card', () => {
        expect(CARD_FILES).toEqual(OF_A_CARD)
        expect(FILE_KINDS.filter(kind => !CARD_FILES.includes(kind))).toEqual(OF_NO_CARD)
      })

      it('is not told over Birdle, whichever kind it is and whatever card is open: a language\'s file and Birdle\'s code are', () => {
        const { count, sent, said, pass } = browseAll()
        count.visit('birdle')
        count.drawn('birdle')
        count.used('birdle-card')
        for (const kind of OF_A_CARD)
          count.met('error-file', kind)
        pass(20000)
        expect(said()).toEqual([visit, puzzle, told('birdle-card')])

        for (const kind of OF_NO_CARD)
          count.met('error-file', kind)
        pass(5000)
        expect(files(sent)).toEqual(['error-file-language', 'error-file-birdle'])
      })

      it('is not told for a card that was reached from Birdle or gone on to '
        + 'from there, and is told once the list was on the screen', () => {
        const { count, sent, pass } = browseAll()
        count.visit('birdle')
        count.drawn('birdle')
        count.used('card-link')
        count.drawn('card', A.withPlate)
        for (const kind of OF_A_CARD)
          count.met('error-file', kind)
        count.drawn('card', A.birdWithPart)
        for (const kind of OF_A_CARD)
          count.met('error-file', kind)
        pass(20000)
        expect(files(sent)).toEqual([])

        // Nothing was kept of them: the list says none of what failed before it.
        count.drawn('list')
        pass(20000)
        expect(files(sent)).toEqual([])

        // A card from the list is a card like any other, and a file of its page that fails is told.
        count.drawn('card', A.withPlate)
        for (const kind of OF_A_CARD)
          count.met('error-file', kind)
        pass(20000)
        expect(files(sent)).toEqual(OF_A_CARD.map(kind => `error-file-${kind}`))
      })

      it('is not told for a card whose page was loaded from Birdle: a link of a card over it, in a tab of its own', () => {
        const { count, sent, pass } = browseAll({ referrer: `https://${LIVE_HOST}/wingsearch/${DAILY_PATH}` })
        // A file can fail before the router has spoken: the page it was loaded from is known from the start.
        for (const kind of OF_A_CARD)
          count.met('error-file', kind)
        count.visit('card')
        count.drawn('card', A.withPlate)
        for (const kind of OF_A_CARD)
          count.met('error-file', kind)
        pass(20000)

        expect(files(sent)).toEqual([])
      })

      it('is not told when it was asked for over Birdle and fails once the router is at the list, nor the other way round', () => {
        const { count, sent, pass } = browseAll()
        count.visit('list')
        count.drawn('list')
        expect(count.namesCards()).toBeTrue()
        count.drawn('birdle')
        // What asks for a file reads this when it asks (count-errors.ts).
        const asked = count.namesCards()
        expect(asked).toBeFalse()
        count.drawn('list')
        for (const kind of OF_A_CARD)
          count.met('error-file', kind, asked)
        pass(20000)
        expect(files(sent)).toEqual([])

        // Asked for on the list, and failed with Birdle on the screen.
        count.drawn('birdle')
        for (const kind of OF_A_CARD)
          count.met('error-file', kind, true)
        pass(20000)
        expect(files(sent)).toEqual([])

        // Anything but a plain yes for where it was asked is no yes.
        count.drawn('list')
        const met = count.met.bind(count) as (state: string, member: string, asked: unknown) => void
        for (const no of [false, null, 0, '', 'true', 1, {}])
          met('error-file', 'plates', no)
        pass(20000)
        expect(files(sent)).toEqual([])

        count.met('error-file', 'plates', true)
        pass(5000)
        expect(files(sent)).toEqual(['error-file-plates'])
      })

      it('says where a card\'s own number is sent: not at Birdle, not at a card '
        + 'reached from it, and again from the list or the rules question page on', () => {
        const { count } = browseAll()
        expect(count.namesCards()).toBeTrue()
        count.visit('list')
        count.drawn('list')
        count.drawn('card', A.withPlate)
        expect(count.namesCards()).toBeTrue()
        count.drawn('birdle')
        expect(count.namesCards()).toBeFalse()
        count.drawn('card', A.withPlate)
        count.drawn('card', A.bonus)
        expect(count.namesCards()).toBeFalse()
        count.drawn('rulings')
        expect(count.namesCards()).toBeTrue()
        count.drawn('birdle')
        // An address that names no card shows the list.
        count.drawn('card', 99999)
        expect(count.namesCards()).toBeTrue()

        const tab = browseAll({ referrer: `https://${LIVE_HOST}/wingsearch/${DAILY_PATH}` })
        expect(tab.count.namesCards()).toBeFalse()
      })
    })

    // Since 11 Dec 2026 a press on a card's page can say more of the card than it did: which
    // kind of source a link leads to (a plate's scan, a picture of fan art), which site a bird
    // is linked on, which of the two forms the page has, and that the page has a plate's credits.
    // Over Birdle each would say something of a guessed bird, so a press there says what it
    // said before, the fixed name of a link, and nothing more.
    describe('a press on the page of a card whose number is not sent', () => {
      /** Every member a press on a card's page can hand over beside a link's name, by its family. */
      const MEMBERS: [ControlName, string][] = [
        ['link-source', 'ruling'], ['link-source', 'scan'], ['link-source', 'licence'], ['link-source', 'fan-art'],
        ['link-source', 'bird-part'], ['link-species', 'ebird'], ['link-species', 'all-about-birds'], ['link-species', 'wikipedia'],
        ['bird-page-form', 'propose'], ['bird-page-form', 'correct'],
      ]
      /**
       * The controls that only some cards' pages have, written out: the last two are the sign under a
       * card that hand-made art is asked for and the link to the form in the place that sign opens.
       */
      const CONTROLS = [
        'plate-credits', 'translation-note', 'translation-english', 'ruling-original', 'correction-link',
        'art-wanted-sign', 'art-wanted-form',
      ] as const
      const press = (count: CountService) => {
        const used = count.used.bind(count) as (control: string, member?: string) => void
        for (const [control, member] of MEMBERS)
          used(control, member)
        for (const control of CONTROLS)
          used(control)
      }
      const LINKS = ['link-source', 'link-species', 'bird-page-form']
      const EVERYTHING = [...LINKS, ...MEMBERS.map(([control, member]) => `${control}-${member}`), ...CONTROLS]
      const pressed = (sent: Sent[]) => names(sent).filter(name => EVERYTHING.includes(name))

      it('is the code\'s two lists', () => {
        expect(CARDS_MEMBERS).toEqual(LINKS as Family[])
        expect(SOME_CARDS_CONTROLS).toEqual(CONTROLS)
        expect(MEMBERS.map(([control, member]) => `${control}-${member}`).sort())
          .toEqual(LINKS.flatMap(family => familyNames(family as Family)).sort())
      })

      it('says over Birdle the fixed name of a link, as it did, and not which: no kind of source, no site, no form, and no control '
        + 'that only some cards have', () => {
        const { count, sent, pass } = browse()
        count.visit('birdle')
        count.drawn('birdle')
        count.used('birdle-card')
        press(count)
        pass(60000)

        expect(names(sent)).toEqual(['/', '/birdle', 'birdle-card', ...LINKS])
      })

      it('says the same on a card that was reached from Birdle, and everything once the list was on the screen', () => {
        const { count, sent, pass } = browse()
        count.visit('birdle')
        count.drawn('birdle')
        count.used('card-link')
        count.drawn('card', A.withPlate)
        press(count)
        pass(60000)
        expect(pressed(sent)).toEqual(LINKS)

        // What was not said is not held against the control: from the list on each is counted.
        count.drawn('list')
        count.drawn('card', A.withPlate)
        press(count)
        pass(120000)
        expect(pressed(sent).sort()).toEqual([...EVERYTHING].sort())
      })

      it('says the same on a card whose page was loaded from Birdle', () => {
        const { count, sent, pass } = browse({ referrer: `https://${LIVE_HOST}/wingsearch/${DAILY_PATH}` })
        count.visit('card')
        count.drawn('card', A.withPlate)
        press(count)
        pass(60000)

        expect(pressed(sent)).toEqual(LINKS)
      })

      it('leaves Birdle\'s own names and the footer\'s as they are: which sheet, how a result went out, which link of the footer', () => {
        const { count, sent, pass } = browse()
        count.visit('birdle')
        count.drawn('birdle')
        count.used('birdle-sheet', 'how-to-play')
        count.used('birdle-share', 'copied')
        count.used('link-footer', 'what-is-counted')
        count.used('bird-part-jump', 'range')
        pass(60000)

        expect(names(sent).slice(2)).toEqual([
          'birdle-sheet', 'birdle-share', 'link-footer', 'bird-part-jump',
          'birdle-sheet-how-to-play', 'birdle-share-copied', 'link-footer-what-is-counted', 'bird-part-jump-range',
        ])
      })

      it('counts such a press as a press all the same: what the page meets after it is no longer held to four', () => {
        const { count, sent, pass } = browseAll()
        count.visit('birdle')
        count.drawn('birdle')
        count.used('plate-credits')
        for (const state of ['error-app', 'address-unknown'] as const)
          count.met(state)
        for (const kind of ['language', 'birdle'] as const)
          count.met('error-file', kind)
        count.met('first-visit-line', 'shown')
        pass(60000)

        expect(names(sent).slice(2))
          .toEqual(['error-app', 'address-unknown', 'error-file-language', 'error-file-birdle', 'first-visit-line-shown'])
      })
    })

    describe('and the limit', () => {
      it('never takes a turn from a control, a screen, a card or the language: sixteen of them wait apart, and leave last', () => {
        const { count, sent, pass } = browseAll()
        count.visit('list')
        count.drawn('list')
        count.shownIn('en')
        // A control, after which a page load says everything it meets; ten things met in one moment; and then three controls and a card.
        count.used('filter-reset')
        for (const kind of ['language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings', 'birdle'] as const)
          count.met('error-file', kind)
        count.met('error-app')
        count.met('address-unknown')
        for (const control of ['filters-opened', 'filter-rulings', 'language-opened'] as const)
          count.used(control)
        count.used('filter-food', 'fish')
        count.drawn('card', A.withPlate)
        pass(60000)

        const order = names(sent)
        const last = (group: string[]) => Math.max(...group.map(name => order.indexOf(name)))
        const first = (group: string[]) => Math.min(...group.map(name => order.indexOf(name)))
        const pressed = ['filter-reset', 'filters-opened', 'filter-rulings', 'language-opened', 'filter-food']
        const drawn = ['view-list', 'view-card-bird', 'filter-food-fish', `view-card-bird-${A.withPlate}`, 'language-shown-en']
        expect(order.length).toBe(1 + pressed.length + drawn.length + 1 + 10 + 1)
        expect(last(pressed)).toBeLessThan(first(states(sent)))
        expect(last(drawn)).toBeLessThan(first(states(sent)))
        // Never more than four in a second and a tenth.
        for (const { at } of sent)
          expect(sent.filter(other => other.at >= at && other.at < at + 1100).length).toBeLessThanOrEqual(4)
      })

      it('drops what it met where sixteen such names wait, and nothing else for it', () => {
        const { count, sent, pass } = browseAll()
        count.visit('list')
        count.drawn('list')
        // Four requests have just left; then twenty-one names of what a page can meet arrive at once.
        for (const control of ['filter-reset', 'filters-opened', 'filter-rulings'] as const)
          count.used(control)
        const all = [...familyNames('error-file'), ...familyNames('first-visit-line')]
        for (const kind of ['language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings', 'birdle'] as const)
          count.met('error-file', kind)
        for (const kind of ['shown', 'offered'] as const)
          count.met('first-visit-line', kind)
        count.met('error-app')
        count.met('address-unknown')
        count.listShows(true)
        count.used('filter-eggs')
        pass(60000)

        // All thirteen found room (sixteen can wait), behind the controls and the screen.
        expect(states(sent).sort()).toEqual([...all, 'address-unknown', 'error-app', 'list-empty'].sort())
        expect(names(sent).slice(0, 5)).toEqual(['/', 'filter-reset', 'filters-opened', 'filter-rulings', 'filter-eggs'])
      })
    })
  })

  describe('what it reads and writes', () => {
    it('touches nothing of the browser but the host, the origin, the referrer, whether the '
      + 'page is seen, whether it is a robot and whether it is the installed app', () => {
      const { count, reads, trespasses, pass, show, hear, asked, heard } = browse({
        visible: false, views: VIEWS,
        address: WORDY,
        referrer: `https://www.example.com/${WORD}?${WORD}#${WORD}`,
      })

      count.visit('card')
      show()
      for (const kind of ['card', 'list', 'rulings', 'birdle', 'list', 'card', 'card', 'card'] as const)
        count.page(kind)
      pass(10000)
      count.guessed(1, false)
      count.guessed(2, true)
      count.ended('lost')
      count.ended('gave')
      pass(10000)
      for (const control of [...CONTROL_NAMES, ...NO_CONTROLS]) {
        count.used(control as ControlName)
        pass(2000)
      }
      // What a page meets, and what the window says: an error is handed over as an event whose
      // every part is watched, and the service reads none of it.
      count.met('address-unknown')
      count.met('error-file', 'language')
      count.drawn('card', A.birdWithPart)
      count.holds(A.birdWithPart, 'view-bird-maps', 'range')
      count.listShows(true)
      for (const event of ['error', 'unhandledrejection', 'appinstalled'])
        hear(event)
      pass(10000)

      // No cookie, no storage, no title, no path, search or fragment of the address: none was asked for, and nothing was set.
      expect(trespasses).toEqual([])
      expect([...reads].sort()).toEqual([
        'document.addEventListener', 'document.referrer', 'document.removeEventListener', 'document.visibilityState',
        'location.hostname', 'location.origin', 'media.matches', 'navigator.standalone', 'navigator.webdriver', 'performance.now',
        'window.addEventListener', 'window.document', 'window.fetch', 'window.location', 'window.matchMedia', 'window.navigator',
        'window.parent', 'window.performance', 'window.setTimeout',
      ])
      // One question about how the page is shown, and three things heard at the window, each once.
      expect(asked).toEqual(['(display-mode: standalone)'])
      expect([...heard].map(([type, listeners]) => `${type} ${listeners.length}`))
        .toEqual(['appinstalled 1', 'error 1', 'unhandledrejection 1'])
    })

    it('sends nothing of the page\'s address or of the page the visitor came from but that page\'s host', () => {
      const { count, sent, pass } = browse({
        views: VIEWS,
        address: WORDY,
        referrer: `https://www.example.com/${WORD}?${WORD}#${WORD}`,
      })

      count.visit(pageKind(`/${WORD}/card/12?find=${WORD}`))
      for (const url of [`/card/12?find=${WORD}`, `/rulings?ask=${WORD}`, `/birdle#${WORD}`, `/${WORD}`, `/?find=${WORD}&other=${WORD}`])
        count.page(pageKind(url))
      pass(10000)

      // The visit, five views and Birdle's own line.
      expect(sent.length).toBe(7)
      for (const { url, init } of sent) {
        expect(url).not.toContain(WORD)
        expect(JSON.stringify(init)).not.toContain(WORD)
      }
      expect(sent[0].fields).toEqual({ p: '/', r: 'https://www.example.com' })
      // The page did not load on Birdle: its line names no site.
      expect(sent.filter(({ fields }) => fields.p === '/birdle').map(({ fields }) => fields)).toEqual([{ p: '/birdle' }])
    })
  })
})

describe('pageKind', () => {
  // With the rules question page, as above.
  beforeEach(() => tryRulesPage(true))
  afterEach(() => tryRulesPage())

  it('knows the router\'s three pages by their paths, and the list', () => {
    expect(pageKind('/card/182')).toBe('card')
    expect(pageKind(`/${RULINGS_PATH}`)).toBe('rulings')
    expect(pageKind(`/${DAILY_PATH}`)).toBe('birdle')
    expect(pageKind('/')).toBe('list')
    expect(pageKind('')).toBe('list')
  })

  it('is not moved by what follows the path', () => {
    expect(pageKind(`/card/182?find=${WORD}&utm_source=${WORD}`)).toBe('card')
    expect(pageKind(`/card/182#${WORD}`)).toBe('card')
    expect(pageKind(`/rulings?ask=${WORD}`)).toBe('rulings')
    expect(pageKind(`/birdle?${WORD}`)).toBe('birdle')
    expect(pageKind('/?find=card&plain=birdle')).toBe('list')
  })

  it('calls an address the router has no page for the list, which is what the site shows there', () => {
    const none = ['/card', '/card/', '/card/182/more', '/rulings/more', '/daily', `/${WORD}`, `/${WORD}/card/182`, '/cards/182', '/birdles']
    for (const url of none)
      expect(pageKind(url)).withContext(url).toBe('list')
  })

  it('answers with one of four words whatever it is handed', () => {
    for (const url of [`/${WORD}`, `/card/${WORD}`, `/birdle/${WORD}`, `/rulings?ask=${WORD}`, null, undefined])
      expect(['list', 'card', 'rulings', 'birdle']).toContain(pageKind(url))
  })
})

describe('knownAddress', () => {
  beforeEach(() => tryRulesPage(true))
  afterEach(() => tryRulesPage())

  it('knows the list\'s own address, Birdle, the rules question page\'s address and a card the card data has', () => {
    for (const url of ['', '/', '/index', '/index.html', `/${DAILY_PATH}`, `/${RULINGS_PATH}`, `/card/${birdCards[0].id}`,
      `/card/${HummingbirdCards[0].id}`, `/card/${BonusCards[0].id}`])
      expect(knownAddress(url)).withContext(url).toBeTrue()
  })

  it('is not moved by what follows the path: a search, a question, a fragment', () => {
    for (const url of [`/?find=${WORD}`, `/#${WORD}`, `/${RULINGS_PATH}?ask=${WORD}`, `/${DAILY_PATH}#${WORD}`,
      `/card/${birdCards[0].id}?find=${WORD}&lang=de`, `/card/${birdCards[0].id}#range`, `/card/${birdCards[0].id};x=1`])
      expect(knownAddress(url)).withContext(url).toBeTrue()
  })

  it('knows no address the app has no page for, and no card\'s address with a number that no card has', () => {
    for (const url of [`/${WORD}`, '/daily', '/cards', '/card', '/card/', '/card/0', '/card/1', '/card/9999', '/card/017', `/card/${WORD}`,
      `/card/${birdCards[0].id}/more`, `/${WORD}/card/${birdCards[0].id}`, '/rulings/more', '/404', '/404.html'])
      expect(knownAddress(url)).withContext(url).toBeFalse()
  })

  it('knows the address the rules question page had while the site has no such page: the app shows the list there by design', () => {
    tryRulesPage(false)
    expect(knownAddress(`/${RULINGS_PATH}`)).toBeTrue()
    expect(knownAddress(`/${RULINGS_PATH}?ask=${WORD}`)).toBeTrue()
  })

  it('answers yes or no whatever it is handed', () => {
    for (const url of [undefined, null, 12, {}, WORD] as string[])
      expect(typeof knownAddress(typeof url === 'string' ? url : '')).toBe('boolean')
  })
})

describe('where the counts go', () => {
  const meta = (name: string, content: string) => {
    const tag = document.createElement('meta')
    tag.name = name
    tag.content = content
    document.head.append(tag)
    return tag
  }
  let tags: HTMLMetaElement[] = []

  beforeEach(() => TestBed.resetTestingModule())
  afterEach(() => {
    for (const tag of tags)
      tag.remove()
    tags = []
  })

  it('is read from the two lines of the page, and a page without them counts nothing', () => {
    expect(TestBed.inject(COUNT_ADDRESSES)).toEqual({ visits: '', views: '' })
    expect(TestBed.inject(CountService).countsVisits).toBe(false)
  })

  it('takes each address as its line gives it', () => {
    tags = [meta('count-visits', ` ${VISITS} `), meta('count-views', VIEWS)]

    expect(TestBed.inject(COUNT_ADDRESSES)).toEqual({ visits: VISITS, views: VIEWS })
  })

  it('takes an empty line as no address', () => {
    tags = [meta('count-visits', VISITS), meta('count-views', '')]

    expect(TestBed.inject(COUNT_ADDRESSES)).toEqual({ visits: VISITS, views: '' })
    const count = TestBed.inject(CountService)
    expect([count.countsVisits, count.countsViews]).toEqual([true, false])
  })

  it('counts no view without a visits address', () => {
    tags = [meta('count-visits', ''), meta('count-views', VIEWS)]

    const count = TestBed.inject(CountService)
    expect([count.countsVisits, count.countsViews]).toEqual([false, false])
  })

  it('sends nothing from the page the specs run in, whatever the lines say', () => {
    tags = [meta('count-visits', VISITS), meta('count-views', VIEWS)]
    const asked = spyOn(window, 'fetch')

    const count = TestBed.inject(CountService)
    count.visit('birdle')
    count.page('card')
    count.guessed(3, true)
    count.ended('gave')

    expect(asked).not.toHaveBeenCalled()
  })
})

// The sentences about the count, and how they are put together by what a build counts. No page
// draws them at present: the footer has one short line, and the part of the README that line leads
// to says each of them word for word (test/count.test.mjs holds it to that).
describe('the sentences about the count', () => {
  const said = (countsVisits: boolean, countsViews: boolean, translate = (text: string) => `<${text}>`) =>
    countLines({ countsVisits, countsViews } as CountService, translate)
  const texts = (countsVisits: boolean, countsViews: boolean, translate?: (text: string) => string) =>
    said(countsVisits, countsViews, translate).map(({ text }) => text)
  const puzzleLine = COUNT_WORDS.puzzle.replace('{name}', 'Birdle')

  it('is nothing where nothing is counted, whatever the views address says', () => {
    expect(said(false, false)).toEqual([])
    expect(said(false, true)).toEqual([])
  })

  it('is the sentence about visits and the sentence about Birdle where visits are counted, each through the translation', () => {
    expect(texts(true, false)).toEqual([`<${COUNT_WORDS.visits}>`, `<${puzzleLine}>`])
  })

  it('adds the sentence about kinds of pages only where views are counted, between the two', () => {
    expect(texts(true, true)).toEqual([`<${COUNT_WORDS.visits}>`, `<${COUNT_WORDS.views}>`, `<${puzzleLine}>`])
  })

  // Birdle is a name: no row of the sheets spells it, and the sentence has a place for it.
  it('puts the puzzle\'s name in after the translation', () => {
    const german = (text: string) => text === COUNT_WORDS.puzzle ? 'Ein Besuch bei {name} wird eigens gezählt.' : text
    expect(texts(true, false, german)).toEqual([COUNT_WORDS.visits, 'Ein Besuch bei Birdle wird eigens gezählt.'])
  })

  it('does not use a translation that has lost the place of the name: it would not say whose games are counted', () => {
    const lost = (text: string) => text === COUNT_WORDS.puzzle ? 'Ein Besuch wird eigens gezählt.' : text
    expect(said(true, false, lost)).toEqual([{ text: COUNT_WORDS.visits, english: true }, { text: puzzleLine, english: true }])
  })

  it('says of each sentence whether it is the English one: a language can have one and lack another', () => {
    const some = (text: string) => text === COUNT_WORDS.visits ? 'Jeder Besuch wird gezählt.' : text
    expect(said(true, true, some)).toEqual([
      { text: 'Jeder Besuch wird gezählt.', english: false },
      { text: COUNT_WORDS.views, english: true },
      { text: puzzleLine, english: true },
    ])
    const all = (text: string) => `${text.replace('{name}', '«{name}»')} (übersetzt)`
    expect(said(true, true, all).map(({ english }) => english)).toEqual([false, false, false])
    expect(texts(true, false, all)[1]).toContain('«Birdle»')
  })

  it('holds the sentences whole', () => {
    expect(COUNT_WORDS).toEqual({
      visits: 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.',
      views: 'It also counts the kind of page you open.',
      puzzle: 'A visit to {name}, a game\'s guesses and how it ends are counted too.',
      footer: 'Visits are counted with GoatCounter, no cookies.',
      more: 'What is counted',
    })
  })

  // What the counter makes of a name it is sent twice by one visitor is the counter's: a page
  // says "counted" and never how often.
  it('promises of a guess no more than that it is counted: no sentence says every guess or each guess', () => {
    for (const sentence of [COUNT_WORDS.visits, COUNT_WORDS.views, COUNT_WORDS.puzzle])
      expect(sentence).not.toMatch(/\b(every|each|all)\b[^.]*\bguess/i)
    expect(COUNT_WORDS.puzzle).not.toMatch(/\b(every|each|all)\b/i)
  })
})
