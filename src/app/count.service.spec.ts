import { TestBed } from '@angular/core/testing'
import {
  CONTROL_NAMES, COUNT_ADDRESSES, COUNT_WINDOW, COUNT_WORDS, ControlName, CountService, GameEnd, LIVE_HOST, PageKind, countLines, pageKind,
} from './count.service'
import { GUESS_LIMIT } from './daily/daily-clues'
import { DAILY_PATH } from './daily/daily-route'
import { RULINGS_PATH } from './store/router'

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
}

/**
 * A browser for the service, as much of one as it may touch, and a watch on the rest. Every part is
 * an object that answers only for the names listed here: a read of anything else (the address's
 * path or search, the title, a cookie, a storage) and every write is written down in `trespasses`.
 */
function browse({ host = LIVE_HOST, address = `https://${host}/wingsearch/`, referrer = '', visible = true, webdriver = false,
  framed = false, fails = 'no', visits = VISITS, views = '' }: Visit = {}) {
  const sent: Sent[] = []
  const trespasses: string[] = []
  const reads = new Set<string>()
  const listeners = new Set<() => void>()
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
    navigator: only('navigator', { webdriver }),
    get parent() { return framed ? ({} as Window) : window },
    fetch: (url: string, init: RequestInit) => {
      // An address without a host is a request to the page's own, as a browser makes it: it is
      // written down like any other, so that a count sent to an empty address is seen.
      const asked = new URL(url, address)
      sent.push({ url, to: asked.origin + asked.pathname, fields: Object.fromEntries(asked.searchParams), init, at: now })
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

  return {
    count,
    sent,
    trespasses,
    reads,
    listeners,
    /** What was sent, as `address field=value …`, in order. */
    said: () => sent.map(({ to, fields }) => [to, ...Object.entries(fields).map(([name, value]) => `${name}=${value}`)].join(' ')),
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
  'search-typed', 'filters-opened', 'bonus-filter',
  'filter-power', 'filter-food', 'filter-nest', 'filter-beak',
  'filter-eggs', 'filter-points', 'filter-wingspan', 'filter-food-cost',
  'filter-rulings', 'filter-expansions', 'filter-packs', 'filter-card-kinds', 'filter-habitats', 'filter-reset',
  'language-opened',
  'card-opened-bird', 'card-opened-hummingbird', 'card-opened-bonus',
  'card-words-fold', 'related-rulings-fold', 'ruling-note',
  'bird-part-jump', 'bird-part-box', 'bird-map-switched',
  'link-species', 'link-source', 'fan-art-submit',
  'rules-link', 'birdle-link', 'birdle-sheet', 'birdle-hint', 'birdle-share',
]
const EVERY_NAME = ['/', '/birdle', ...TRIES, ...ENDS, ...CONTROLS]
/** What is no name of a control, each handed to the service as if it were one. */
const NO_CONTROLS = [
  WORD, '', ' ', 'filter', 'filter-', 'Filter-Nest', 'FILTER-NEST', 'filter-nest ', ' filter-nest', 'filter-nest-2', 'filter-nest-osprey',
  'card-opened-bird-182', 'card-opened-182', 'card-opened', 'link-source-20201003', 'language-opened-de', 'search-typed-heron',
  // The service's other names are not a control's to send.
  '/', '/birdle', 'birdle-gave-up', 'birdle-out-of-tries', 'birdle-try-1-successful', 'wingsearch-view-card',
  // Names every object answers to.
  'constructor', 'toString', 'has', 'size', '__proto__', 'hasOwnProperty',
]
const EVERY_VIEW = ['list', 'card', 'rulings', 'birdle'].map(kind => `wingsearch-view-${kind}`)

describe('CountService', () => {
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
        told('birdle-hint'), told('birdle-try-1-unsuccessful'), told('birdle-try-2-unsuccessful'), told('birdle-share'), told('birdle-gave-up'),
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
      // Fewer than sixty names of controls; and with a game of eight guesses, fewer than sixty of
      // everything the service can send, the four views among them.
      expect(CONTROL_NAMES.length).toBeLessThan(60)
      if (GUESS_LIMIT === 8)
        expect(EVERY_NAME.length + EVERY_VIEW.length).toBeLessThan(60)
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

  describe('what it reads and writes', () => {
    it('touches nothing of the browser but the host, the origin, the referrer, whether the page is seen and whether it is a robot', () => {
      const { count, reads, trespasses, pass, show } = browse({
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

      // No cookie, no storage, no title, no path, search or fragment of the address: none was asked for, and nothing was set.
      expect(trespasses).toEqual([])
      expect([...reads].sort()).toEqual([
        'document.addEventListener', 'document.referrer', 'document.removeEventListener', 'document.visibilityState',
        'location.hostname', 'location.origin', 'navigator.webdriver', 'performance.now',
        'window.document', 'window.fetch', 'window.location', 'window.navigator', 'window.parent', 'window.performance',
        'window.setTimeout',
      ])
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

describe('what the pages say about the count', () => {
  const said = (countsVisits: boolean, countsViews: boolean, translate = (text: string) => `<${text}>`) =>
    countLines({ countsVisits, countsViews } as CountService, translate)
  const texts = (countsVisits: boolean, countsViews: boolean, translate?: (text: string) => string) =>
    said(countsVisits, countsViews, translate).map(({ text }) => text)
  const puzzleLine = COUNT_WORDS.puzzle.replace('{name}', 'Birdle')

  it('is nothing where nothing is counted, whatever the views address says', () => {
    expect(said(false, false)).toEqual([])
    expect(said(false, true)).toEqual([])
  })

  it('is the sentence about visits, the sentence about Birdle and the sentence about the controls where visits are counted, each through the translation', () => {
    expect(texts(true, false)).toEqual([`<${COUNT_WORDS.visits}>`, `<${puzzleLine}>`, `<${COUNT_WORDS.controls}>`])
  })

  it('adds the sentence about kinds of pages only where views are counted, after the sentence about visits', () => {
    expect(texts(true, true)).toEqual([`<${COUNT_WORDS.visits}>`, `<${COUNT_WORDS.views}>`, `<${puzzleLine}>`, `<${COUNT_WORDS.controls}>`])
  })

  // Birdle is a name: no row of the sheets spells it, and the sentence has a place for it.
  it('puts the puzzle\'s name in after the translation', () => {
    const german = (text: string) => text === COUNT_WORDS.puzzle ? 'Ein Besuch bei {name} wird eigens gezählt.' : text
    expect(texts(true, false, german)).toEqual([COUNT_WORDS.visits, 'Ein Besuch bei Birdle wird eigens gezählt.', COUNT_WORDS.controls])
  })

  it('does not use a translation that has lost the place of the name: it would not say whose games are counted', () => {
    const lost = (text: string) => text === COUNT_WORDS.puzzle ? 'Ein Besuch wird eigens gezählt.' : text
    expect(said(true, false, lost)).toEqual([
      { text: COUNT_WORDS.visits, english: true }, { text: puzzleLine, english: true }, { text: COUNT_WORDS.controls, english: true },
    ])
  })

  it('says of each sentence whether it is the English one: a language can have one and lack another', () => {
    const some = (text: string) => text === COUNT_WORDS.visits ? 'Jeder Besuch wird gezählt.' : text
    expect(said(true, true, some)).toEqual([
      { text: 'Jeder Besuch wird gezählt.', english: false },
      { text: COUNT_WORDS.views, english: true },
      { text: puzzleLine, english: true },
      { text: COUNT_WORDS.controls, english: true },
    ])
    const all = (text: string) => `${text.replace('{name}', '«{name}»')} (übersetzt)`
    expect(said(true, true, all).map(({ english }) => english)).toEqual([false, false, false, false])
    expect(texts(true, false, all)[1]).toContain('«Birdle»')
  })

  it('holds the sentences whole', () => {
    expect(COUNT_WORDS).toEqual({
      heading: 'May Google Analytics count your visit too?',
      visits: 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.',
      views: 'It also counts the kind of page you open.',
      puzzle: 'A visit to {name}, a game\'s guesses and how it ends are counted too.',
      controls: 'Which buttons, filters and links get used is counted, never what you type or which card you open.',
    })
  })

  // The names of the controls say which control was used, once for a page load. So the sentence
  // says which ones get used, and what no name holds: nothing typed and no card. It does not say
  // that every button is counted, or how often.
  it('says of the controls which get used and what is never counted, and promises no count of every one', () => {
    expect(COUNT_WORDS.controls).toMatch(/buttons, filters and links/)
    expect(COUNT_WORDS.controls).toMatch(/never what you type or which card you open/)
    expect(COUNT_WORDS.controls).not.toMatch(/\b(every|each|all|how often|how many)\b/i)
    expect(COUNT_WORDS.controls).not.toContain('{')
  })

  // What the counter makes of a name it is sent twice by one visitor is the counter's: a page
  // says "counted" and never how often.
  it('promises of a guess no more than that it is counted: no sentence says every guess or each guess', () => {
    for (const sentence of [COUNT_WORDS.visits, COUNT_WORDS.views, COUNT_WORDS.puzzle])
      expect(sentence).not.toMatch(/\b(every|each|all)\b[^.]*\bguess/i)
    expect(COUNT_WORDS.puzzle).not.toMatch(/\b(every|each|all)\b/i)
  })
})
