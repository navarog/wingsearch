import { keepLoadedFilesOffline } from './offline-files'

// keepLoadedFilesOffline against a stand-in for `window`: the real one has no service worker in
// the test browser's page, and a real fetch would go to the Karma server. What the worker then
// does with the requests is checked in the real build, by e2e/offline-pictures.spec.ts and
// e2e/offline-fonts.spec.ts.
describe('keepLoadedFilesOffline', () => {
  const ORIGIN = 'https://example.test'
  const SITE = `${ORIGIN}/wingsearch/`
  const JOST = `${SITE}media/jost-latin-wght-normal.woff2`
  const CARDENIO = `${SITE}media/CardenioModern-Bold.otf`
  const BIRD = `${SITE}assets/cards/birds/11.webp`
  const SYMBOL = `${SITE}assets/icons/png/forest.webp`
  const BACKGROUND = `${SITE}media/background.webp`
  const LANGUAGE = `${SITE}assets/data/i18n/de.json`
  const KEPT = [JOST, CARDENIO, BIRD, SYMBOL, BACKGROUND, LANGUAGE]
  const entries = [
    // The page and its scripts are the worker's own to fetch, and so is its list of files.
    SITE,
    `${SITE}main-ABC.js`,
    `${SITE}ngsw.json?ngsw-cache-bust=0.1`,
    JOST,
    CARDENIO,
    BIRD,
    SYMBOL,
    BACKGROUND,
    LANGUAGE,
    // The same file twice: once for the page, once for a card page opened in it.
    JOST,
    BIRD,
    // A file of another site is not the worker's to keep, whatever its address looks like.
    'https://fonts.example.com/s/jost/v20/abc.woff2',
    'https://example.com/wingsearch/assets/icons/png/forest.webp',
    // Nor is one of this host that is not the site's: a project site shares its host with others.
    `${ORIGIN}/assets/icons/png/forest.webp`,
    `${ORIGIN}/another-site/media/background.webp`,
    // And a folder of the site that only has `assets` in its name is not the assets folder.
    `${SITE}preview/assets/11.jpg`,
  ]

  /** A file as the browser reports it: its address and when the page asked for it. */
  interface Loaded { name: string, startTime: number }

  /**
   * `reported` is what the browser has told the observer by the time the worker takes control,
   * `pending` what it has measured and not yet delivered (takeRecords() hands that over). All of
   * those were asked for at 0 on the page's clock; `clock.now` is what that clock reads, and
   * `observers[0].report()` is the browser reporting a file later on.
   */
  function fakeWindow({
    fontsReady = Promise.resolve() as Promise<unknown>, reported = entries, pending = [] as string[], baseURI = SITE
  } = {}) {
    const workers = new EventTarget()
    const fetch = jasmine.createSpy('fetch').and.returnValue(Promise.resolve(new Response('')))
    const clock = { now: 1000 }
    const observers: FakeObserver[] = []
    const asked = (names: string[]): Loaded[] => names.map(name => ({ name, startTime: 0 }))
    class FakeObserver {
      connected = false
      constructor(private callback: (list: { getEntries: () => Loaded[] }) => void) {
        observers.push(this)
      }
      observe(options: PerformanceObserverInit) {
        expect(options).toEqual({ type: 'resource', buffered: true })
        this.connected = true
        this.callback({ getEntries: () => asked(reported) })
      }
      takeRecords() {
        return this.connected ? asked(pending) : []
      }
      disconnect() {
        this.connected = false
      }
      report(...files: Loaded[]) {
        if (this.connected) this.callback({ getEntries: () => files })
      }
    }
    const win = {
      navigator: { serviceWorker: workers },
      // `<base href="/wingsearch/">` makes this the site's folder on every address of the site.
      document: { baseURI, fonts: { ready: fontsReady } },
      // The browser's own list keeps the first 250 files and drops the rest.
      performance: { getEntriesByType: () => reported.slice(0, 250).map(name => ({ name })), now: () => clock.now },
      PerformanceObserver: FakeObserver,
      fetch,
    } as unknown as Window & typeof globalThis
    return { win, workers, fetch, observers, clock }
  }

  // The handler awaits document.fonts.ready; this is after that.
  const settled = () => new Promise(resolve => setTimeout(resolve))

  it('asks for nothing until a worker takes control', async () => {
    const { win, fetch } = fakeWindow()
    keepLoadedFilesOffline(win)
    await settled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('asks once for each file under assets/ and media/ that the page has loaded, and for nothing else', async () => {
    const { win, workers, fetch } = fakeWindow()
    keepLoadedFilesOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual(KEPT.map(url => [url]))
  })

  it('knows the site\'s folder from the base address, whatever the base href is written as', async () => {
    for (const baseURI of [SITE, `${SITE}index.html`]) {
      const { win, workers, fetch } = fakeWindow({ baseURI })
      keepLoadedFilesOffline(win)
      workers.dispatchEvent(new Event('controllerchange'))
      await settled()
      expect(fetch.calls.allArgs()).withContext(baseURI).toEqual(KEPT.map(url => [url]))
    }
    // A site served from the top of its host, as the development server serves it.
    const { win, workers, fetch } = fakeWindow({ baseURI: `${ORIGIN}/`, reported: [`${ORIGIN}/assets/icons/png/forest.webp`, BIRD] })
    keepLoadedFilesOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([[`${ORIGIN}/assets/icons/png/forest.webp`]])
  })

  it('waits for fonts that are still arriving', async () => {
    let arrive: () => void
    const { win, workers, fetch } = fakeWindow({ fontsReady: new Promise<void>(resolve => arrive = resolve) })
    keepLoadedFilesOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch).not.toHaveBeenCalled()
    arrive()
    await settled()
    expect(fetch).toHaveBeenCalledTimes(KEPT.length)
  })

  it('includes a file the browser has measured and not yet reported', async () => {
    const late = `${SITE}media/pangolin-latin-400-normal.woff2`
    const { win, workers, fetch } = fakeWindow({ pending: [late] })
    keepLoadedFilesOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([...KEPT, late].map(url => [url]))
  })

  // The browser's list of loaded files stops at 250. A page that has shown many cards before
  // the worker arrives is past that, and what it loaded after them was not handed over.
  it('hands over every file, however many the page loaded', async () => {
    const pictures = Array.from({ length: 400 }, (_, i) => `${SITE}assets/cards/birds/${i}.webp`)
    const { win, workers, fetch } = fakeWindow({ reported: [...pictures, JOST] })
    expect(win.performance.getEntriesByType('resource').some(entry => entry.name === JOST)).toBe(false)
    keepLoadedFilesOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([...pictures, JOST].map(url => [url]))
  })

  // A picture the page asked for before the worker was there, and that had not arrived when the
  // worker took control: its request did not pass through the worker, and the browser reports a
  // file only when it has arrived. On a slow connection that was most of the first screen's birds.
  it('asks for a file that was still arriving when the worker took control, once it has arrived', async () => {
    const arriving = `${SITE}assets/cards/birds/12.webp`
    const { win, workers, fetch, observers, clock } = fakeWindow()
    keepLoadedFilesOffline(win)
    clock.now = 1000
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch).toHaveBeenCalledTimes(KEPT.length)
    clock.now = 3000
    observers[0].report({ name: arriving, startTime: 400 }, { name: `${SITE}main-ABC.js`, startTime: 400 })
    expect(fetch.calls.allArgs().slice(KEPT.length)).toEqual([[arriving]])
    // The request this made for it is reported too, and so is the page's next one: neither is asked for again.
    observers[0].report({ name: arriving, startTime: 3000 }, { name: arriving, startTime: 400 })
    expect(fetch).toHaveBeenCalledTimes(KEPT.length + 1)
  })

  it('leaves alone a file that was asked for after the worker took control: that request passed through it', async () => {
    const { win, workers, fetch, observers, clock } = fakeWindow()
    keepLoadedFilesOffline(win)
    clock.now = 1000
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    clock.now = 3000
    const [atOnce, later] = [`${SITE}assets/cards/birds/13.webp`, `${SITE}assets/cards/birds/14.webp`]
    observers[0].report({ name: atOnce, startTime: 1000 }, { name: later, startTime: 2500 })
    expect(fetch).toHaveBeenCalledTimes(KEPT.length)
  })

  it('hands the same files to a later worker, with the ones that arrived late', async () => {
    const arriving = `${SITE}assets/cards/birds/12.webp`
    const { win, workers, fetch, observers, clock } = fakeWindow()
    keepLoadedFilesOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    observers[0].report({ name: arriving, startTime: 400 })
    expect(observers.map(observer => observer.connected)).toEqual([true])
    fetch.calls.reset()
    clock.now = 60_000
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([...KEPT, arriving].map(url => [url]))
    // What was asked for before this worker took control did not pass through it either.
    observers[0].report({ name: `${SITE}assets/cards/birds/15.webp`, startTime: 59_000 })
    expect(fetch.calls.allArgs().slice(KEPT.length + 1)).toEqual([[`${SITE}assets/cards/birds/15.webp`]])
  })

  it('does not mind a file that cannot be fetched', async () => {
    const { win, workers, fetch } = fakeWindow()
    fetch.and.returnValue(Promise.reject(new TypeError('Failed to fetch')))
    keepLoadedFilesOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch).toHaveBeenCalledTimes(KEPT.length)
  })

  it('does nothing in a browser without service workers', () => {
    const { win, observers } = fakeWindow()
    Object.assign(win.navigator, { serviceWorker: undefined })
    expect(() => keepLoadedFilesOffline(win)).not.toThrow()
    expect(observers).toEqual([])
  })
})
