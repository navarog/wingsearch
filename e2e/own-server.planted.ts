import { Page, Route, test as unguarded } from '@playwright/test'
import { counted, leave } from './count-stand-in'
import { test, expect } from './fixtures'
import { fromOwnServer } from './own-server'

// Not tests of the suite: no run of the suite takes this file. own-server.spec.ts starts a run of these tests
// against a server of its own and reads from that run's report how each test ended. That server answers
// `answered.json`, hangs up on a request for `hangs-up.json`, resets the connection of one for `resets.json`,
// ends the connection in the middle of its answer for `cut-short.json` and never answers for `silent.json`;
// PLANTED_GONE is an address at which no server listens.
//
// Every test here passes everything it checks itself. The first six have to fail all the same, at their end,
// each with the one sentence that names the files its server did not answer for. The next two have to fail as
// a test failed before there was a helper, with the error of `route.fetch` itself: one whose handler asked
// for something that is no address, which is no silence of the server's, and one without the guard of
// fixtures.ts, in which nothing would read what the helper writes down. The last has to pass.

type Asked = Parameters<Route['fetch']>[0]

/**
 * What a page gets for a file it asks for: an answer, or a request that failed. A page that has neither after
 * two seconds was left without an answer, and the test says so in place of waiting out its time.
 */
const asks = (page: Page, file: string) =>
  page.evaluate(file => Promise.race([
    fetch(file).then(answer => `answered ${answer.status}`, () => 'the request failed'),
    new Promise<string>(waited => setTimeout(() => waited('no answer came'), 2_000)),
  ]), file)

/**
 * A page whose requests for a `.json` file are answered by a handler that asks the server, as the specs'
 * handlers do: for the file the page asked for, or as `asked` says.
 */
async function open(page: Page, asked?: Asked) {
  await page.route('**/*.json', async route => {
    const response = await fromOwnServer(route, asked)
    if (!response) return
    await route.fulfill({ response })
  })
  await page.goto('./')
}

test('a handler of the page asks, and the server hangs up', async ({ page }) => {
  await open(page)
  expect(await asks(page, 'answered.json')).toBe('answered 200')
  expect(await asks(page, 'hangs-up.json')).toBe('the request failed')
})

test('the stand-in of the count asks, and the connection is reset', async ({ browser, baseURL }) => {
  const told = await counted(browser, baseURL, { asBuilt: true })
  await told.page.goto('./')
  expect(await asks(told.page, 'answered.json')).toBe('answered 200')
  expect(await asks(told.page, 'resets.json')).toBe('the request failed')
  await leave(told)
})

test('two files of one test', async ({ page }) => {
  await open(page)
  expect(await asks(page, 'hangs-up.json')).toBe('the request failed')
  expect(await asks(page, 'resets.json')).toBe('the request failed')
  expect(await asks(page, 'answered.json')).toBe('answered 200')
})

test('the answer is cut short', async ({ page }) => {
  await open(page)
  expect(await asks(page, 'cut-short.json')).toBe('the request failed')
})

test('the server is gone', async ({ page }) => {
  await open(page, { url: process.env.PLANTED_GONE })
  expect(await asks(page, 'gone.json')).toBe('the request failed')
})

test('the server stays silent', async ({ page }) => {
  await open(page, { timeout: 500 })
  expect(await asks(page, 'silent.json')).toBe('the request failed')
})

test('a handler asks for something that is no address', async ({ page }) => {
  await open(page, { url: 'http://[no-address/' })
  await asks(page, 'answered.json')
})

unguarded('a test without the guard', async ({ page, baseURL }) => {
  // The guard is what keeps a test's page from other hosts, so this test does it itself.
  await page.context().route(url => /^(https?|wss?):/.test(url.href) && !url.href.startsWith(new URL(baseURL).origin), route => route.abort('blockedbyclient'))
  await open(page)
  await asks(page, 'hangs-up.json')
})

test('every file is answered', async ({ page }) => {
  await open(page)
  expect(await asks(page, 'answered.json')).toBe('answered 200')
})
