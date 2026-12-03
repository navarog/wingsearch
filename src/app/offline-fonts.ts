// A first visit loads its fonts before the service worker exists. The worker keeps a font only
// once a request for it has passed through the worker (the fonts are in the `lazy` group of
// ngsw-config.json), so after one visit it had none of them, and a visitor who came back
// without a connection got the page in system fonts, with every icon as its name spelt out.
// While four of the families came from Google's host, the browser's own cache hid this: those
// files stay fresh for a year. The site's own files are fresh for ten minutes on GitHub Pages.
//
// So when the worker takes control of the page, the font files the page has already loaded are
// asked for once more. The browser answers from its cache, so nothing is downloaded twice, and
// the request passes through the worker, which keeps the file. Fonts first used later in the
// visit pass through the worker anyway.

const FONT_FILE = /\.(woff2?|otf|ttf)$/

/** Hands the fonts this page has loaded to the service worker, once one controls the page. */
export function keepFontsOffline(win: Window = window): void {
  const workers = win.navigator.serviceWorker
  if (!workers) return
  workers.addEventListener('controllerchange', async () => {
    // A font that is still arriving has no entry in the resource timings yet.
    await win.document.fonts.ready
    const loaded = win.performance.getEntriesByType('resource')
      .map(entry => entry.name)
      .filter(url => url.startsWith(win.location.origin + '/') && FONT_FILE.test(new URL(url).pathname))
    for (const url of new Set(loaded)) win.fetch(url).catch(() => undefined)
  })
}
