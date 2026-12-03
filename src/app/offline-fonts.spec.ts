import { keepFontsOffline } from './offline-fonts'

// keepFontsOffline against a stand-in for `window`: the real one has no service worker in the
// test browser's page, and a real fetch would go to the Karma server. What the worker then does
// with the requests is checked in the real build, by e2e/offline-fonts.spec.ts.
describe('keepFontsOffline', () => {
  const ORIGIN = 'https://example.test'
  const JOST = `${ORIGIN}/wingsearch/media/jost-latin-wght-normal.woff2`
  const CARDENIO = `${ORIGIN}/wingsearch/media/CardenioModern-Bold.otf`
  const entries = [
    `${ORIGIN}/wingsearch/main-ABC.js`,
    JOST,
    CARDENIO,
    `${ORIGIN}/wingsearch/assets/cards/birds/11.webp`,
    // The same file twice: once for the page, once for a card page opened in it.
    JOST,
    // A font of another site is not the worker's to keep.
    'https://fonts.example.com/s/jost/v20/abc.woff2',
    // Not a font, whatever its address ends in.
    `${ORIGIN}/wingsearch/assets/data/woff2.json?file=x.woff2`,
  ]

  /**
   * `reported` is what the browser has told the observer by the time the worker takes control,
   * `pending` what it has measured and not yet delivered (takeRecords() hands that over).
   */
  function fakeWindow({ fontsReady = Promise.resolve() as Promise<unknown>, reported = entries, pending = [] as string[] } = {}) {
    const workers = new EventTarget()
    const fetch = jasmine.createSpy('fetch').and.returnValue(Promise.resolve(new Response('')))
    const observers: FakeObserver[] = []
    class FakeObserver {
      connected = false
      constructor(private callback: (list: { getEntries: () => { name: string }[] }) => void) {
        observers.push(this)
      }
      observe(options: PerformanceObserverInit) {
        expect(options).toEqual({ type: 'resource', buffered: true })
        this.connected = true
        this.callback({ getEntries: () => reported.map(name => ({ name })) })
      }
      takeRecords() {
        return this.connected ? pending.map(name => ({ name })) : []
      }
      disconnect() {
        this.connected = false
      }
    }
    const win = {
      navigator: { serviceWorker: workers },
      document: { fonts: { ready: fontsReady } },
      // The browser's own list keeps the first 250 files and drops the rest.
      performance: { getEntriesByType: () => reported.slice(0, 250).map(name => ({ name })) },
      PerformanceObserver: FakeObserver,
      location: { origin: ORIGIN },
      fetch,
    } as unknown as Window & typeof globalThis
    return { win, workers, fetch, observers }
  }

  // The handler awaits document.fonts.ready; this is after that.
  const settled = () => new Promise(resolve => setTimeout(resolve))

  it('asks for nothing until a worker takes control', async () => {
    const { win, fetch } = fakeWindow()
    keepFontsOffline(win)
    await settled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('asks once for each font file of the site that the page has loaded, and for nothing else', async () => {
    const { win, workers, fetch } = fakeWindow()
    keepFontsOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([[JOST], [CARDENIO]])
  })

  it('waits for fonts that are still arriving', async () => {
    let arrive: () => void
    const { win, workers, fetch } = fakeWindow({ fontsReady: new Promise<void>(resolve => arrive = resolve) })
    keepFontsOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch).not.toHaveBeenCalled()
    arrive()
    await settled()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('includes a font the browser has measured and not yet reported', async () => {
    const late = `${ORIGIN}/wingsearch/media/pangolin-latin-400-normal.woff2`
    const { win, workers, fetch } = fakeWindow({ pending: [late] })
    keepFontsOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([[JOST], [CARDENIO], [late]])
  })

  // The browser's list of loaded files stops at 250. A page that has shown many cards before
  // the worker arrives is past that, and a font it used after them was not handed over.
  it('hands over a font however many files the page loaded before it', async () => {
    const pictures = Array.from({ length: 400 }, (_, i) => `${ORIGIN}/wingsearch/assets/cards/birds/${i}.webp`)
    const { win, workers, fetch } = fakeWindow({ reported: [...pictures, JOST] })
    expect(win.performance.getEntriesByType('resource').some(entry => entry.name === JOST)).toBe(false)
    keepFontsOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([[JOST]])
  })

  it('stops listening once the fonts are handed over, and hands the same ones to a later worker', async () => {
    const { win, workers, fetch, observers } = fakeWindow()
    keepFontsOffline(win)
    expect(observers.map(observer => observer.connected)).toEqual([true])
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(observers.map(observer => observer.connected)).toEqual([false])
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([[JOST], [CARDENIO], [JOST], [CARDENIO]])
  })

  it('does not mind a font that cannot be fetched', async () => {
    const { win, workers, fetch } = fakeWindow()
    fetch.and.returnValue(Promise.reject(new TypeError('Failed to fetch')))
    keepFontsOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('does nothing in a browser without service workers', () => {
    const { win, observers } = fakeWindow()
    Object.assign(win.navigator, { serviceWorker: undefined })
    expect(() => keepFontsOffline(win)).not.toThrow()
    expect(observers).toEqual([])
  })
})
