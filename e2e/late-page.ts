import { Browser, BrowserContext } from '@playwright/test'

// A late page: the way to find a test that reads the page once, straight after a press.
//
// A press is not drawn inside its click. The click's handler runs, and the page draws what the press
// changed in its next pass, which Angular asks for through a timer and an animation frame at once and
// runs at whichever comes first (CLAUDE.md, "Tests"). A test that reads the page once, straight after
// the press, is green while its read comes after that pass and red when it comes before it, and which
// of the two it is goes by the speed of the machine.
//
// On a late page that goes by luck far less. Every timer and every frame's callback of the page runs
// some tens of milliseconds later than it was asked for, so the pass that draws a press comes that much
// later than the press. A read that is sent straight after the press comes before it: every time, in
// the runs that were counted. A read that waits (`expect.poll`, an assertion on a locator) is as green
// there as on the page as built. A key or a press that does not wait for what the step before it
// draws, and a read behind a wait that holds nothing, are early there far more often than on the page
// as built and not every time, so one green run does not clear a test: repeat it.
//
//   E2E_LATE_MS=100 npx playwright test e2e/<file>.spec.ts --trace=off --repeat-each=8
//
// The suite does not set the variable and neither does the workflow: without it no page is touched.
// With it, every context of a test that takes its `test` from fixtures.ts is late, the ones a test
// makes itself with `browser.newContext` among them. A browser that a test starts itself
// (`chromium.launch`) is not. README.md, "After a press a test waits", says what such a run shows and
// what it does not.

/** How late the pages of this run are, in ms: `E2E_LATE_MS`, or 0, which is the page as built. */
export const LATE_MS = Math.max(0, Number(process.env.E2E_LATE_MS) || 0)

/**
 * Runs in the page, before any script of the page's own: from then on each timer and each frame's
 * callback of the page runs `ms` later than it was asked for.
 *
 * Late: `setTimeout` (the callback runs after the time asked for and `ms` more), `setInterval` (each
 * tick comes that much later than the one before) and `requestAnimationFrame` (the frame is asked for
 * `ms` later, so the callback runs in the first frame after that).
 * Not late: a listener's own run inside its event, a microtask, what the browser does by itself
 * inside an event (a `<details>` that opens, the focus, a selection), a transition or an animation of
 * a stylesheet, `requestIdleCallback`, a message, the clock, and the test runner's own waiting.
 */
export function late(ms: number): void {
  const page = window as unknown as { latePage?: number }
  if (page.latePage !== undefined) return
  page.latePage = ms
  const timer = window.setTimeout.bind(window)
  const untimer = window.clearTimeout.bind(window)
  const every = window.setInterval.bind(window)
  const frame = window.requestAnimationFrame.bind(window)
  const unframe = window.cancelAnimationFrame.bind(window)
  window.setTimeout = ((callback: TimerHandler, wait?: number, ...rest: unknown[]) =>
    timer(callback, (Number(wait) || 0) + ms, ...rest)) as typeof window.setTimeout
  window.setInterval = ((callback: TimerHandler, wait?: number, ...rest: unknown[]) =>
    every(callback, (Number(wait) || 0) + ms, ...rest)) as typeof window.setInterval
  // A frame that was asked for is first a timer and then a frame of the browser's: the number handed
  // back stands for whichever of the two it is at the moment, so that it can still be cancelled.
  let asked = 0
  const waiting = new Map<number, { timer: number | null, frame: number | null }>()
  window.requestAnimationFrame = callback => {
    const id = ++asked
    const entry: { timer: number | null, frame: number | null } = { timer: null, frame: null }
    entry.timer = timer(() => {
      entry.timer = null
      entry.frame = frame(time => { waiting.delete(id); callback(time) })
    }, ms)
    waiting.set(id, entry)
    return id
  }
  window.cancelAnimationFrame = id => {
    const entry = waiting.get(id)
    if (!entry) return
    waiting.delete(id)
    if (entry.timer !== null) untimer(entry.timer)
    else if (entry.frame !== null) unframe(entry.frame)
  }
}

/** Makes every page of the context late by `ms`. With 0, which is what the suite runs with, it does nothing. */
export async function latePage(context: BrowserContext, ms = LATE_MS): Promise<void> {
  if (ms > 0) await context.addInitScript(late, ms)
}

/**
 * Makes every page of every context that the browser makes from now on late by `ms`: the context of
 * Playwright's own `page`, and the ones a test makes with `browser.newContext`. With 0 its contexts
 * are left as they are. Either way the browser is marked with how late its pages are, once, so that a
 * test can see that it was handed over (`latePagesOf`), and a second hand-over changes nothing.
 */
export function lateContexts(browser: Browser, ms = LATE_MS): void {
  const made = browser as Browser & { latePages?: number }
  if (made.latePages !== undefined) return
  made.latePages = Math.max(0, ms)
  if (ms <= 0) return
  const newContext = browser.newContext.bind(browser)
  browser.newContext = async options => {
    const context = await newContext(options)
    await latePage(context, ms)
    return context
  }
}

/** How late the pages of a browser are that was handed to `lateContexts`, in ms; `undefined` for one that was not. */
export const latePagesOf = (browser: Browser): number | undefined => (browser as Browser & { latePages?: number }).latePages
