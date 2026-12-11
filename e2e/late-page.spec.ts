import { Browser, BrowserContextOptions, Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { LATE_MS, lateContexts, latePage, latePagesOf } from './late-page'

// The late page (late-page.ts) is a tool for whoever writes a browser test: on it a page draws a
// press late, so a read that is sent straight after the press comes before the page has drawn it.
// These tests hold the tool itself, on a page of their own that draws a press as the site does: in
// its next pass, which it asks for through a timer and a frame at once. Nothing here is measured
// against a clock from outside the page: a late timer can only be later still, so every number is a
// least one.
//
// All but one run in every run of the suite. The one that does not is the last: that a run with
// E2E_LATE_MS set is a late one. The suite and the workflow never set the variable, so that test is
// tried only by whoever runs a late page. What the suite holds of the switch without it: that the
// fixtures hand every worker's browser over, and that a browser which is handed over with a number
// makes late contexts.

/** How late these tests make their page: what the run was told, or 80 ms in a run that was told nothing. */
const MS = LATE_MS || 80
/** A timer may be reported a fraction of a millisecond short of its time: the page's clock is coarse. */
const SHORT = 1

const STAND_IN = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>A stand-in page</title></head>
<body>
<button type="button">Press</button>
<p>before the press</p>
<script>
  // A press is drawn in the page's next pass, which is asked for through a timer and a frame at once.
  document.querySelector('button').addEventListener('click', () => {
    const pressed = performance.now()
    window.inTheClick = true
    let drawn = false
    const pass = how => () => {
      if (drawn) return
      drawn = true
      document.querySelector('p').textContent = 'after the press'
      window.pass = { how, after: performance.now() - pressed }
    }
    setTimeout(pass('timer'))
    requestAnimationFrame(pass('frame'))
  })
</script>
</body>
</html>`

/** Opens the stand-in page, which the test answers itself under the site's own address. */
async function standIn(page: Page) {
  await page.route('**/late-page-stand-in.html', route => route.fulfill({ contentType: 'text/html', body: STAND_IN }))
  await page.goto('./late-page-stand-in.html')
  await expect(page.getByRole('button', { name: 'Press' })).toBeVisible()
}

/**
 * A context that the test makes itself. The guard of fixtures.ts hangs on the test's own context and
 * not on this one, so it gets the route that keeps every request on the site.
 */
async function ownContext(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ baseURL })
  await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
  return context
}

/** What the page's own `setTimeout` and `requestAnimationFrame` are: the browser's, or the late page's. */
const timersOf = (page: Page) => page.evaluate(() => ({
  late: (window as unknown as { latePage?: number }).latePage ?? null,
  native: [window.setTimeout, window.setInterval, window.requestAnimationFrame, window.cancelAnimationFrame]
    .every(own => /\[native code\]/.test(Function.prototype.toString.call(own))),
}))

test('on a late page a timer, an interval and a frame run that much later than they were asked for', async ({ page, context }) => {
  await latePage(context, MS)
  await standIn(page)
  expect((await timersOf(page)).late).toBe(MS)

  const took = await page.evaluate(async () => {
    const after = async (ask: (done: () => void) => void) => {
      const from = performance.now()
      await new Promise<void>(done => ask(done))
      return performance.now() - from
    }
    return {
      timer: await after(done => setTimeout(done)),
      timerOf30: await after(done => setTimeout(done, 30)),
      frame: await after(done => requestAnimationFrame(() => done())),
      secondTick: await after(done => {
        let ticks = 0
        const id = setInterval(() => { if (++ticks === 2) { clearInterval(id); done() } }, 10)
      }),
    }
  })
  expect(took.timer, 'a timer of no time').toBeGreaterThanOrEqual(MS - SHORT)
  expect(took.timerOf30, 'a timer of 30 ms').toBeGreaterThanOrEqual(MS + 30 - SHORT)
  expect(took.frame, 'a frame').toBeGreaterThanOrEqual(MS - SHORT)
  expect(took.secondTick, 'the second tick of an interval of 10 ms').toBeGreaterThanOrEqual(2 * (MS + 10) - 2 * SHORT)
})

test('on a late page a timer that is cleared and a frame that is cancelled never run, whichever half of its way the frame is on', async ({ page, context }) => {
  await latePage(context, MS)
  await standIn(page)
  const ran = await page.evaluate(async () => {
    const ran: string[] = []
    clearTimeout(setTimeout(() => ran.push('a cleared timer')))
    // Cancelled while it still waits for its time.
    cancelAnimationFrame(requestAnimationFrame(() => ran.push('a frame cancelled at once')))
    // Cancelled by the frame before it, in the frame both run in: by then it is a frame of the browser's.
    let second = 0
    requestAnimationFrame(() => { ran.push('the first frame'); cancelAnimationFrame(second) })
    second = requestAnimationFrame(() => ran.push('a frame cancelled by the frame before it'))
    requestAnimationFrame(() => ran.push('the third frame'))
    // Three more frames, and a timer after them: what was to run has run.
    for (let frames = 0; frames < 3; frames++) await new Promise(done => requestAnimationFrame(done))
    await new Promise(done => setTimeout(done))
    return ran
  })
  expect(ran).toEqual(['the first frame', 'the third frame'])
})

test('on a late page a press is handled inside its click and drawn late, and a read that waits sees it', async ({ page, context }) => {
  await latePage(context, MS)
  await standIn(page)
  await page.getByRole('button', { name: 'Press' }).click()
  // The handler is not late: it ran inside the click.
  expect(await page.evaluate(() => (window as unknown as { inTheClick?: boolean }).inTheClick)).toBe(true)
  // The pass is: a read that waits for it sees what the press changed, and the page says how long it took.
  await expect(page.locator('p')).toHaveText('after the press')
  const pass = await page.evaluate(() => (window as unknown as { pass: { how: string, after: number } }).pass)
  expect(pass.after, `the pass, which ran in a ${pass.how}'s callback, came this long after the click`).toBeGreaterThanOrEqual(MS - SHORT)
})

test('without E2E_LATE_MS no page of the suite is late: the timers and the frames are the browser\'s own', async ({ page, browser, baseURL }) => {
  test.skip(LATE_MS > 0, 'this run is a late one')
  await standIn(page)
  expect(await timersOf(page)).toEqual({ late: null, native: true })
  // And in a context that a test makes itself.
  const context = await ownContext(browser, baseURL)
  const other = await context.newPage()
  await standIn(other)
  expect(await timersOf(other)).toEqual({ late: null, native: true })
  await context.close()
})

test('the fixtures hand every worker\'s browser to the late page, with what the run was told', async ({ browser }) => {
  // Without E2E_LATE_MS that is 0, and the browser's contexts are left as they are (the test above).
  expect(latePagesOf(browser)).toBe(LATE_MS)
})

test('a browser that is handed to the late page with a number makes late contexts, and is handed over once', async ({ browser, baseURL }) => {
  // A stand-in for a worker's browser, which makes its contexts with the worker's: the worker's own
  // stays as the run has it, for the tests that come after this one.
  const handed = { newContext: (options?: BrowserContextOptions) => browser.newContext(options) } as unknown as Browser
  expect(latePagesOf(handed)).toBeUndefined()
  lateContexts(handed, MS)
  expect(latePagesOf(handed)).toBe(MS)
  const context = await ownContext(handed, baseURL)
  const page = await context.newPage()
  await standIn(page)
  expect(await timersOf(page)).toEqual({ late: MS, native: false })
  await context.close()
  // A second hand-over, with another number, changes nothing.
  lateContexts(handed, MS + 50)
  expect(latePagesOf(handed)).toBe(MS)
  // And one that is handed over with 0 is marked and makes its contexts as it did.
  const left = { newContext: (options?: BrowserContextOptions) => browser.newContext(options) } as unknown as Browser
  const makes = left.newContext
  lateContexts(left, 0)
  expect(latePagesOf(left)).toBe(0)
  expect(left.newContext).toBe(makes)
})

test('with E2E_LATE_MS every page of the suite is that late, also in a context that a test makes itself', async ({ page, browser, baseURL }) => {
  test.skip(LATE_MS === 0, 'the suite is not run late: set E2E_LATE_MS to try it')
  await standIn(page)
  expect(await timersOf(page)).toEqual({ late: LATE_MS, native: false })
  const context = await ownContext(browser, baseURL)
  const other = await context.newPage()
  await standIn(other)
  expect(await timersOf(other)).toEqual({ late: LATE_MS, native: false })
  await context.close()
})

test('a context that these tests make themselves asks no other host for anything', async ({ browser, baseURL }) => {
  const context = await ownContext(browser, baseURL)
  const page = await context.newPage()
  await standIn(page)
  // A name that no server can have. The request ends at the context's route, before any network: its
  // error is the one of a request that a route refused, and not the one of a network that was tried.
  const refused = page.waitForEvent('requestfailed')
  await page.evaluate(() => { fetch('https://elsewhere.invalid/').catch(() => undefined) })
  const request = await refused
  expect(request.url()).toBe('https://elsewhere.invalid/')
  expect(request.failure().errorText).toBe('net::ERR_BLOCKED_BY_CLIENT.Inspector')
  await context.close()
})
