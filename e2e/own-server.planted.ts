import { Page } from '@playwright/test'
import { counted, leave } from './count-stand-in'
import { test, expect } from './fixtures'
import { fromOwnServer } from './own-server'

// Not tests of the suite: no run of the suite takes this file. own-server.spec.ts starts a run of these tests
// against a server of its own, which answers `answered.json`, hangs up on a request for `hangs-up.json` and
// resets the connection of one for `resets.json`, and reads from that run's report how each test ended.
//
// Every test here passes everything it checks itself. All but the last have to fail all the same, at their
// end, each with the one sentence that names the files its server did not answer for.

/** What a page gets for a file it asks for: an answer, or a request that failed. */
const asks = (page: Page, file: string) =>
  page.evaluate(file => fetch(file).then(answer => `answered ${answer.status}`, () => 'the request failed'), file)

/** A page whose requests for a `.json` file are answered by a handler that asks the server, as the specs' handlers do. */
async function open(page: Page) {
  await page.route('**/*.json', async route => {
    const response = await fromOwnServer(route)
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

test('every file is answered', async ({ page }) => {
  await open(page)
  expect(await asks(page, 'answered.json')).toBe('answered 200')
})
