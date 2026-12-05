// What a card's page does while it loads, written down by the page itself. card-page.spec.ts and
// plates.spec.ts both hold the page to nothing moving in it, and both read what is written here.

type LayoutShift = PerformanceEntry & { value: number, hadRecentInput: boolean, sources: { node: Node }[] }

/** One layout shift the browser reported: its score, whether it was inside the card's page, and of what. */
export type Shift = { value: number, inPage: boolean, what: string }

/** One frame of a page: how long after the page came, whether its content is drawn, what is outstanding. */
export type Frame = { after: number, shown: boolean, pictures: number, fonts: boolean, faces: number }

/**
 * Runs in the page before anything of it does (`page.addInitScript(watchThePage)`). It writes down
 * every layout shift the browser reports, as `window.shifts`, and, frame by frame from when a card's
 * page is in the document, whether the page shows what it holds, as `window.frames`.
 * `window.shiftsSince()` hands over the shifts since it was last asked and leaves the list empty,
 * for a test of what one thing moves.
 *
 * A shift is the page's when what moved is inside the page. What moved can be gone by the time the
 * browser hands its report over, and then it cannot be placed: the plain summary a card's address is
 * served with moves when the stylesheet arrives, Angular takes it away when it starts, and the
 * report can come after that. Such a shift is counted as the page's only when it happened once the
 * page was in the document.
 */
export const watchThePage = () => {
  const shifts: Shift[] = []
  const frames: Frame[] = []
  Object.assign(window, { shifts, frames })
  // From when the card's page is in the document. Before that the address shows the card's plain
  // summary, which Angular takes away when it starts and which is no part of the page.
  let pageSince = Infinity
  const watcher = new MutationObserver(() => {
    if (!document.querySelector('.card-page')) return
    pageSince = performance.now()
    watcher.disconnect()
    // From here on, frame by frame: whether a part of the sheet or the way back is drawn, how many
    // pictures of the sheet have not arrived, whether a font is on its way and how many have come.
    const look = () => {
      const page = document.querySelector('.card-page')
      if (!page || frames.length === 600) return
      frames.push({
        after: performance.now() - pageSince,
        shown: Array.from(page.querySelectorAll('.sheet > *, app-card-page-bar .back'))
          .some(el => el.checkVisibility({ visibilityProperty: true })),
        pictures: Array.from(page.querySelectorAll<HTMLImageElement>('.sheet img')).filter(picture => !picture.complete).length,
        fonts: document.fonts.status === 'loading',
        faces: Array.from(document.fonts).filter(face => face.status === 'loaded').length,
      })
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  watcher.observe(document, { childList: true, subtree: true })
  const note = (entries: PerformanceEntry[]) => {
    for (const entry of entries as LayoutShift[]) {
      if (entry.hadRecentInput) continue
      for (const source of entry.sources || []) {
        const node = source.node instanceof Element ? source.node : source.node?.parentElement
        shifts.push({
          value: entry.value,
          // A node that is gone by now cannot be placed. It is counted as the page's when it moved
          // once the page was there: the browser hands its report over late, and by then the summary
          // that moved before the page was drawn is gone too.
          inPage: node ? !!node.closest('.cdk-overlay-container') : entry.startTime >= pageSince,
          what: node ? `${node.tagName.toLowerCase()}.${node.className}` : '(gone)',
        })
      }
    }
  }
  const observer = new PerformanceObserver(list => note(list.getEntries()))
  observer.observe({ type: 'layout-shift', buffered: true })
  // The shifts since the last time this was asked, those the browser has not handed over yet
  // included, and the list is empty again.
  Object.assign(window, { shiftsSince: () => {
    note(observer.takeRecords())
    return shifts.splice(0)
  } })
}
