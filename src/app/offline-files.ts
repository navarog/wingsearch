// A first visit loads its files before the service worker exists. The worker fetches a short
// list by itself (the `first-screen-fonts` and `first-screen-pictures` groups of
// ngsw-config.json); everything else under assets/ and media/ it keeps only once a request for
// it has passed through the worker. So after one visit it had none of what that visit showed
// beyond the lists: the bird pictures of the cards on screen, the language file, the fonts of
// another language. A visitor who came back without a connection got the cards without their
// birds, in English, with those letters in a system font.
//
// So when the worker takes control of the page, the files of those two folders that the page has
// already loaded are asked for once more. The browser answers from its cache, so nothing is
// downloaded twice, and the request passes through the worker, which keeps the file. Files
// first used later in the visit pass through the worker anyway.
//
// A file that is still arriving at that moment is neither: the page asked for it before the
// worker was there, and the browser reports a file only once it has arrived. On a connection
// where the pictures take longer than the worker, those were most of the first screen's birds,
// and none of them was kept. So the page goes on listening, and asks again for each file that
// was asked for before the worker took control, as it arrives.
//
// The worker's own lists do not depend on this: it fetches those itself with every version. They
// hold what any screen of cards needs, the symbols above all. This is for what only this
// visitor's screen showed.

/** The folders of the build whose files the worker keeps once asked (`/assets/**`, `/media/**`). */
const KEPT_ONCE_ASKED = /^(assets|media)\//

/** Hands the files this page has loaded to the service worker, once one controls the page. */
export function keepLoadedFilesOffline(win: Window & typeof globalThis = window): void {
  const workers = win.navigator.serviceWorker
  if (!workers) return
  // The folder the site is served from: `<base href>` names it, also on a card's own address.
  const site = new URL('.', win.document.baseURI).href
  const loaded = new Set<string>()
  // Null until a worker has taken control and has been handed what the page had loaded. From then
  // on, the moment it took control, on the clock the browser times the page's requests by.
  let controlledAt: number | null = null
  const keep = (url: string) => win.fetch(url).catch(() => undefined)
  const note = (entries: PerformanceEntryList) => {
    for (const { name, startTime } of entries) {
      if (!name.startsWith(site) || !KEPT_ONCE_ASKED.test(name.slice(site.length))) continue
      if (controlledAt === null) loaded.add(name)
      // Reported after the hand-over. A file the page asked for before the worker took control
      // did not pass through it. Any other did, this function's own requests among them.
      else if (startTime < controlledAt && !loaded.has(name)) {
        loaded.add(name)
        keep(name)
      }
    }
  }
  // An observer, not performance.getEntriesByType(): that list stops growing at 250 entries,
  // which a page that has loaded many card pictures before the worker arrives can reach. An
  // observer is told of every file, and `buffered` gives it those loaded before this ran.
  const observer = new win.PerformanceObserver(list => note(list.getEntries()))
  observer.observe({ type: 'resource', buffered: true })
  workers.addEventListener('controllerchange', async () => {
    const now = win.performance.now()
    controlledAt = null
    // A font that is still arriving has not been reported yet.
    await win.document.fonts.ready
    note(observer.takeRecords())
    for (const url of loaded) keep(url)
    controlledAt = now
  })
}
