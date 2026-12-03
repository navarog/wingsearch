import { keepFontsOffline } from './offline-fonts'

// keepFontsOffline against a stand-in for `window`: the real one has no service worker in the
// test browser's page, and a real fetch would go to the Karma server. What the worker then does
// with the requests is checked in the real build, by e2e/offline-fonts.spec.ts.
describe('keepFontsOffline', () => {
  const ORIGIN = 'https://example.test'
  const entries = [
    `${ORIGIN}/wingsearch/main-ABC.js`,
    `${ORIGIN}/wingsearch/media/jost-latin-wght-normal.woff2`,
    `${ORIGIN}/wingsearch/media/CardenioModern-Bold.otf`,
    `${ORIGIN}/wingsearch/assets/cards/birds/11.webp`,
    // The same file twice: once for the page, once for a card page opened in it.
    `${ORIGIN}/wingsearch/media/jost-latin-wght-normal.woff2`,
    // A font of another site is not the worker's to keep.
    'https://fonts.example.com/s/jost/v20/abc.woff2',
    // Not a font, whatever its address ends in.
    `${ORIGIN}/wingsearch/assets/data/woff2.json?file=x.woff2`,
  ]

  function fakeWindow(fontsReady: Promise<unknown> = Promise.resolve()) {
    const workers = new EventTarget()
    const fetch = jasmine.createSpy('fetch').and.returnValue(Promise.resolve(new Response('')))
    const win = {
      navigator: { serviceWorker: workers },
      document: { fonts: { ready: fontsReady } },
      performance: { getEntriesByType: (type: string) => (type === 'resource' ? entries.map(name => ({ name })) : []) },
      location: { origin: ORIGIN },
      fetch,
    } as unknown as Window
    return { win, workers, fetch }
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
    expect(fetch.calls.allArgs()).toEqual([
      [`${ORIGIN}/wingsearch/media/jost-latin-wght-normal.woff2`],
      [`${ORIGIN}/wingsearch/media/CardenioModern-Bold.otf`],
    ])
  })

  it('waits for fonts that are still arriving', async () => {
    let arrive: () => void
    const { win, workers, fetch } = fakeWindow(new Promise<void>(resolve => arrive = resolve))
    keepFontsOffline(win)
    workers.dispatchEvent(new Event('controllerchange'))
    await settled()
    expect(fetch).not.toHaveBeenCalled()
    arrive()
    await settled()
    expect(fetch).toHaveBeenCalledTimes(2)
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
    const { win } = fakeWindow()
    Object.assign(win.navigator, { serviceWorker: undefined })
    expect(() => keepFontsOffline(win)).not.toThrow()
  })
})
