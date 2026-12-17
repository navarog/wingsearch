// What a card's page does while it loads, written down by the page itself. card-page.spec.ts and
// plates.spec.ts both hold the page to nothing moving in it, card-page-sign.spec.ts holds the bar's
// cross and the sign of a page that waits to their frames, and all three read what is written here.
import { Page } from '@playwright/test'

type LayoutShift = PerformanceEntry & { value: number, hadRecentInput: boolean, sources: { node: Node }[] }

/** One layout shift the browser reported: its score, whether it was inside the card's page, and of what. */
export type Shift = { value: number, inPage: boolean, what: string }

/** One frame of a page: how long after the page came, whether its content is drawn, what is outstanding. */
export type Frame = {
  after: number, shown: boolean, pictures: number, fonts: boolean, faces: number,
  /** The browser's own clock for the frame, in milliseconds: the one a stylesheet's animation runs by. */
  clock: number,
  /**
   * How strongly the page's bar is seen, from 0 to 1. A page is put into the document in a frame
   * in which it is not seen: its dialog fades in from the frame after.
   */
  barSeen: number,
  /** Whether the bar's way out is drawn: the button "Back", with its word, in the bar, with a box. */
  control: boolean,
  /** How strongly the sign of a page that waits is seen, from 0 to 1. 0 when the page has no sign. */
  sign: number,
  /** How long the sign's own clock has run, in milliseconds: it is seen once that is past half a second. */
  signClock: number | null,
  /** What the sign's status line says to a screen reader. */
  told: string,
}

/** Answers the requests for an address only when let go, and all that were waiting then together. */
export async function holdBack(page: Page, address: string | RegExp) {
  let waiting: (() => void)[] | null = null
  await page.route(address, async route => {
    if (waiting) await new Promise<void>(done => waiting.push(done))
    await route.continue()
  })
  return {
    hold: () => { waiting = [] },
    letGo: () => {
      waiting?.forEach(done => done())
      waiting = null
    },
  }
}

/**
 * Holds the requests for an address as `holdBack` does, and when it is told to lose them ends those
 * that are waiting without an answer, as a connection that is gone does: the page is then told that
 * the file could not be fetched. A request that comes while nothing is held is answered.
 */
export async function holdToLose(page: Page, address: string | RegExp) {
  let waiting: ((answered: boolean) => void)[] | null = null
  const end = (answered: boolean) => {
    waiting?.forEach(done => done(answered))
    waiting = null
  }
  await page.route(address, async route => {
    const answered = waiting ? await new Promise<boolean>(done => waiting.push(done)) : true
    await (answered ? route.continue() : route.abort('connectionfailed'))
  })
  return { hold: () => { waiting = [] }, letGo: () => end(true), lose: () => end(false) }
}

/**
 * Runs in the page before anything of it does (`page.addInitScript(watchThePage)`). It writes down
 * every layout shift the browser reports, as `window.shifts`, and, frame by frame from when a card's
 * page is in the document, whether the page shows what it holds, as `window.frames`.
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
    // From here on, frame by frame: whether a part of the sheet is drawn, how many pictures of the
    // sheet have not arrived, whether a font is on its way and how many have come; and whether the
    // bar has its way out, the word "Back", how strongly the sign of a page that waits is seen, and what it has told.
    const look = () => {
      const page = document.querySelector('.card-page')
      if (!page || frames.length === 600) return
      const back = page.querySelector('app-card-page-bar button.back')
      // Its word: "Back" wherever the button says that it is English (on the English site, and in a
      // language that has no word for it), and the language's own word otherwise.
      const word = back?.textContent.trim() ?? ''
      const saysBack = back?.closest('[lang]')?.getAttribute('lang') === 'en' ? word === 'Back' : word.length > 0
      const sign = document.querySelector('app-card-page-sign .sign')
      let barSeen = page.querySelector('app-card-page-bar') ? 1 : 0
      for (let el = page.querySelector('app-card-page-bar'); el; el = el.parentElement)
        barSeen *= Number(getComputedStyle(el).opacity)
      frames.push({
        after: performance.now() - pageSince,
        clock: document.timeline.currentTime as number,
        barSeen,
        shown: Array.from(page.querySelectorAll('.sheet > *')).some(el => el.checkVisibility({ visibilityProperty: true })),
        // Not the pictures of the "Fan art" part: they are asked for when a reader comes near them,
        // and their places are held, so the page does not wait for them.
        pictures: Array.from(page.querySelectorAll<HTMLImageElement>('.sheet img'))
          .filter(picture => !picture.complete && !picture.closest('app-fan-art .piece')).length,
        fonts: document.fonts.status === 'loading',
        faces: Array.from(document.fonts).filter(face => face.status === 'loaded').length,
        control: !!back && saysBack && back.checkVisibility({ visibilityProperty: true })
          && back.getBoundingClientRect().width > 0,
        sign: sign ? Number(getComputedStyle(sign).opacity) : 0,
        signClock: sign ? (sign.getAnimations()[0]?.currentTime as number ?? null) : null,
        told: document.querySelector('app-card-page-sign [role="status"]')?.textContent ?? '',
      })
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  watcher.observe(document, { childList: true, subtree: true })
  new PerformanceObserver(list => {
    for (const entry of list.getEntries() as LayoutShift[]) {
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
  }).observe({ type: 'layout-shift', buffered: true })
}
