// A first visit loads its fonts before the service worker exists. The worker keeps a font only
// once a request for it has passed through the worker (most fonts are in the `lazy` group of
// ngsw-config.json), so after one visit it had none of them, and a visitor who came back
// without a connection got the page in system fonts, with every icon as its name spelt out.
// While four of the families came from Google's host, the browser's own cache hid this: those
// files stay fresh for a year. The site's own files are fresh for ten minutes on GitHub Pages.
//
// So when the worker takes control of the page, the font files the page has already loaded are
// asked for once more. The browser answers from its cache, so nothing is downloaded twice, and
// the request passes through the worker, which keeps the file. Fonts first used later in the
// visit pass through the worker anyway.
//
// The seven fonts of the first screen do not depend on this: the worker fetches those itself
// with every version (the `first-screen-fonts` group). This is for the rest: the italic and the
// other subsets a card's page or another language uses.

const FONT_FILE = /\.(woff2?|otf|ttf)$/

/** Hands the fonts this page has loaded to the service worker, once one controls the page. */
export function keepFontsOffline(win: Window & typeof globalThis = window): void {
  const workers = win.navigator.serviceWorker
  if (!workers) return
  const site = win.location.origin + '/'
  const loaded = new Set<string>()
  const note = (entries: PerformanceEntryList) => {
    for (const { name } of entries) {
      if (name.startsWith(site) && FONT_FILE.test(new URL(name).pathname)) loaded.add(name)
    }
  }
  // An observer, not performance.getEntriesByType(): that list stops growing at 250 entries,
  // which a page that has loaded many card pictures before the worker arrives can reach. An
  // observer is told of every file, and `buffered` gives it those loaded before this ran.
  const observer = new win.PerformanceObserver(list => note(list.getEntries()))
  observer.observe({ type: 'resource', buffered: true })
  workers.addEventListener('controllerchange', async () => {
    // A font that is still arriving has not been reported yet.
    await win.document.fonts.ready
    note(observer.takeRecords())
    observer.disconnect()
    for (const url of loaded) win.fetch(url).catch(() => undefined)
  })
}
