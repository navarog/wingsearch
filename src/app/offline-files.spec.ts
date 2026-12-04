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

  /**
   * `reported` is what the browser has told the observer by the time the worker takes control,
   * `pending` what it has measured and not yet delivered (takeRecords() hands that over).
   */
  function fakeWindow({
    fontsReady = Promise.resolve() as Promise<unknown>, reported = entries, pending = [] as string[], baseURI = SITE
  } = {}) {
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
      // `<base href="/wingsearch/">` makes this the site's folder on every address of the site.
      document: { baseURI, fonts: { ready: fontsReady } },
      // The browser's own list keeps the first 250 files and drops the rest.
      performance: { getEntriesByType: () => reported.slice(0, 250).map(name => ({ name })) },
      PerformanceObserver: FakeObserver,
      fetch,
    } as unknown as Window & typeof globalThis
    return { win, workers, fetch, observers }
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

  it('stops listening once the files are handed over, and hands the same ones to a later worker', async () => {
    const { win, workers, fetch, observers } = fakeWindow()
    keepLoadedFilesOffline(win)
    expect(observers.map(observer => observer.connected)).toEqual([true])
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(observers.map(observer => observer.connected)).toEqual([false])
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch.calls.allArgs()).toEqual([...KEPT, ...KEPT].map(url => [url]))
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
