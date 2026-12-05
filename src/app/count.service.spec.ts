import { TestBed } from '@angular/core/testing'
import { COUNT_ADDRESSES, COUNT_WINDOW, COUNT_WORDS, CountService, LIVE_HOST, PageKind, countLine, pageKind } from './count.service'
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
const view = (kind: PageKind) => `${VIEWS} p=wingsearch-view-${kind} e=true`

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
      count.birdle('start', 3)

      expect(sent.map(({ fields }) => fields.b)).toEqual(['153', '153', '153'])
      expect(sent[0].url).toBe(`${VISITS}?p=%2F&b=153`)
    })

    it('never carries a field but p, r, e and b', () => {
      const { count, sent } = browse({ webdriver: true, views: VIEWS, referrer: 'https://example.com/' })

      count.visit('card')
      count.page('rulings')
      count.birdle('finish', 3)

      expect([...new Set(sent.flatMap(({ fields }) => Object.keys(fields)))].sort()).toEqual(['b', 'e', 'p', 'r'])
    })
  })

  describe('when it counts', () => {
    for (const host of ['localhost', '127.0.0.1', 'navarog.github.io.example.com', 'somebody.github.io', 'wingsearch.invalid'])
      it(`sends nothing from a build shown under another name (${host})`, () => {
        const { count, sent } = browse({ host, views: VIEWS })

        count.visit('list')
        count.page('card')
        count.birdle('start', 3)

        expect(sent).toEqual([])
      })

    it('sends nothing from inside a frame', () => {
      const { count, sent } = browse({ framed: true, views: VIEWS })

      count.visit('list')
      count.page('card')
      count.birdle('start', 3)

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
    it('sends the visit and nothing for a page that is opened or a game of Birdle', () => {
      const { count, said } = browse()

      count.visit('list')
      for (const kind of ['card', 'card', 'list', 'rulings', 'birdle', 'list'] as const)
        count.page(kind)
      count.birdle('start', 3)
      count.birdle('finish', 3)

      expect(said()).toEqual([visit])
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
        count.birdle('start', 3)
        count.birdle('finish', 3)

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

        expect(said()).toEqual([visit, view(kind)])
      }
    })

    it('does not count the page the load opened a second time when the router arrives at it', () => {
      for (const kind of ['list', 'card', 'rulings', 'birdle'] as const) {
        const { count, said } = browse({ views: VIEWS })

        count.visit(kind)
        count.page(kind)

        expect(said()).toEqual([visit, view(kind)])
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

      expect(said()).toEqual([visit, view('list'), view('rulings'), view('list'), view('birdle'), view('list')])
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

    it('names a game of Birdle by its number, at its start and at its end, and nothing else of it', () => {
      const { count, said } = browse({ views: VIEWS })

      count.birdle('start', 12)
      count.birdle('finish', 12)

      expect(said()).toEqual([`${VIEWS} p=wingsearch-birdle-start-12 e=true`, `${VIEWS} p=wingsearch-birdle-finish-12 e=true`])
    })

    it('sends nothing for a puzzle number that is no whole number above zero', () => {
      const { count, sent } = browse({ views: VIEWS })

      for (const number of [0, -1, 1.5, NaN, Infinity, '7' as unknown as number, undefined as unknown as number])
        count.birdle('start', number)

      expect(sent).toEqual([])
    })

    it('sends every name as wingsearch-view-<one of four> or wingsearch-birdle-<start or finish>-<number>', () => {
      const { count, sent, pass } = browse({ views: VIEWS })

      count.visit('list')
      for (const kind of ['card', 'rulings', 'birdle', 'list'] as const)
        count.page(kind)
      pass(2000)
      count.birdle('start', 1700)
      count.birdle('finish', 1700)

      const names = sent.filter(({ to }) => to === VIEWS).map(({ fields }) => fields.p)
      expect(names.length).toBe(7)
      for (const name of names)
        expect(name).toMatch(/^wingsearch-(view-(list|card|rulings|birdle)|birdle-(start|finish)-[0-9]+)$/)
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
      count.birdle('start', 3)
      count.birdle('finish', 3)
      pass(10000)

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

      expect(sent.length).toBe(6)
      for (const { url, init } of sent) {
        expect(url).not.toContain(WORD)
        expect(JSON.stringify(init)).not.toContain(WORD)
      }
      expect(sent[0].fields).toEqual({ p: '/', r: 'https://www.example.com' })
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
    count.visit('list')
    count.page('card')
    count.birdle('start', 3)

    expect(asked).not.toHaveBeenCalled()
  })
})

describe('what the pages say about the count', () => {
  const said = (countsVisits: boolean, countsViews: boolean) =>
    countLine({ countsVisits, countsViews } as CountService, text => `<${text}>`)

  it('is nothing where nothing is counted', () => {
    expect(said(false, false)).toBe('')
  })

  it('is the sentence about visits where visits are counted, through the translation', () => {
    expect(said(true, false)).toBe(`<${COUNT_WORDS.visits}>`)
  })

  it('adds the sentence about pages and Birdle only where views are counted', () => {
    const views = 'It also counts the kind of page you open and each Birdle game started and finished.'
    expect(said(true, true)).toBe(`<${COUNT_WORDS.visits}> <${views}>`)
  })

  // Birdle is a name: no row of the sheets spells it, and the sentence has a place for it.
  it('puts the puzzle\'s name in after the translation', () => {
    const german = (text: string) => text === COUNT_WORDS.views ? 'Auch die Art der Seite und jede {name}-Partie.' : text
    expect(countLine({ countsVisits: true, countsViews: true } as CountService, german))
      .toBe(`${COUNT_WORDS.visits} Auch die Art der Seite und jede Birdle-Partie.`)
  })

  it('does not use a translation that has lost the place of the name: it would not say whose games are counted', () => {
    const lost = (text: string) => text === COUNT_WORDS.views ? 'Auch die Art der Seite und jede Partie.' : text
    expect(countLine({ countsVisits: true, countsViews: true } as CountService, lost))
      .toBe(`${COUNT_WORDS.visits} ${COUNT_WORDS.views.replace('{name}', 'Birdle')}`)
  })

  it('holds the sentences whole', () => {
    expect(COUNT_WORDS).toEqual({
      heading: 'May Google Analytics count your visit too?',
      visits: 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.',
      views: 'It also counts the kind of page you open and each {name} game started and finished.',
    })
  })
})
