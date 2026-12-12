import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { RULES_PAGE } from '../src/app/store/rules-page'
import { ANALYTICS, test, expect, searchBox, tiles, openFilters, pressesMissed } from './fixtures'
import { fromOwnServer } from './own-server'
import { device } from './analytics-stand-in'
import { paintedTexts } from './contrast'
import {
  BIRDLE, COUNTS, FOOTER, HEADING, LINES, LINES_AS_BUILT, OLD_HEADING, QUESTION, SAYS, STATE, WHAT, WHAT_ADDRESS, draws, ends, guesses,
  loads, meets, opens, says, shows, uses,
} from './count-lines'
import { cardOf, isControl, isMet, isUse, isView, metBy } from './count-names'
import {
  COUNTER, COUNTER_COOKIE, Counted, LIVE, LIVE_ORIGIN, NOTHING, SHIPPED_VIEWS, SHIPPED_VISITS, VIEWS, VISITS, counted, kept, leave,
} from './count-stand-in'

// The count without cookies (src/app/count.service.ts): one request to GoatCounter when a page is
// first seen, for every visitor, whatever they answered about Google Analytics, one more the first
// time Birdle is in sight, one for a guess and for the end of a game of Birdle (daily.spec.ts
// plays the games), and one for a control the first time it is used after a page has loaded
// (count-controls.spec.ts presses them all). A page that is loaded also says which screen is drawn
// and which language the site is shown in, and a control can say which one of the site's own
// things it was (count-usage.spec.ts holds those). The lists of this file (`said()`, `plain()`)
// leave every name of use out, see count-stand-in.ts; the tests of what a request carries read
// every request. The site counts only under its published name, so every test here shows the
// build under that name, with the counter answered by a stand-in (count-stand-in.ts). Nothing
// leaves the machine.
//
// What is held: what is sent and when; that it carries no cookie, no referrer and nothing of the
// address; that it keeps nothing in the browser; that Google is asked exactly as before; that the
// build under test sends what its own two lines say and nothing else; and that what the pages say
// about counting is what is sent.
//
// Most tests hand the page stand-in addresses in place of the build's two lines, and so hold each
// state a build can be in whatever the lines of this one are. The tests of the build as it is
// leave the lines alone and ask count-lines.ts what a build with those lines sends and says: they
// follow the lines, and none of them changes when a line does.

// The requests are the same at every size of the window. The words and the layout have tests of
// their own below, at both sizes.
const onDesktop = () => test.skip(({ isMobile }) => isMobile, 'what is sent does not depend on the window: the desktop project')

/** A word no page of the site holds, put wherever a visitor's own words can stand. */
const WORD = 'zzyzxq'
const OSPREY = 182

const visit = `${VISITS} p=/`
/** Birdle's own line: a path at the visits address, as the visit's is. */
const puzzle = `${VISITS} p=/birdle`
const view = (kind: 'list' | 'card' | 'rulings' | 'birdle') => `${VIEWS} p=wingsearch-view-${kind} e=true`
/** What a page that is loaded on the list in English says of its use, beside the visit: the language and the screen. */
const LIST_IN_ENGLISH = ['language-shown-en', 'view-list']
/** A request to the stand-in's visits address, by its name: a path, or an event. */
const sent = (name: string, mark = '&b=153') => name.startsWith('/') ? `${VISITS}?p=${encodeURIComponent(name)}${mark}` : `${VISITS}?p=${name}&e=true${mark}`
/** The requests that carry this name, in the order they were read. */
const named = (told: Counted, name: string) => told.counts.filter(({ fields }) => fields.p === name)
/** What the address of the rules question page is counted as: the page while the site has it (src/app/store/rules-page.ts), the list otherwise. */
const RULES = RULES_PAGE ? 'rulings' : 'list'
/** The links under the search panel: the puzzle's, and the rules question page's while the site has that page. */
const DOORS = RULES_PAGE ? 3 : 2

/** The sentence about Google Analytics in Birdle's two sheets, which they always had. */
const BIRDLE_GOOGLE = /^If you accepted cookies, Google Analytics counts/

const question = (page: Page) => page.locator('app-consent')

/** The page has loaded and nothing more is on its way: what was counted by now is what the visit counts. */
async function settled(told: Counted) {
  await told.page.waitForLoadState('load')
  // A count leaves when its page is drawn, or, where four have just left, within the next second and a tenth.
  await told.page.waitForTimeout(1500)
}

async function open(told: Counted, path = './') {
  await told.page.goto(path)
  await expect(tiles(told.page).first()).toBeVisible()
}

/** Every request to the counter so far, as its address: in the order of the addresses, not of the sending. */
const asked = (told: Counted) => told.counts.map(count => count.url).sort()

/** The footer's line about the count: the sentence and the words of its link, or no line at all where the site counts nothing. */
async function footerSays(page: Page, line: string) {
  if (line) await expect(page.locator('footer .counted')).toHaveText(line)
  else await expect(page.locator('footer .counted')).toHaveCount(0)
}

test.describe('what is sent', () => {
  onDesktop()

  test('a first visit: one POST to the visits address with the path /, one each for the language and the screen, and nothing else', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    // A cookie the browser already holds for the counter's host. It must not travel.
    await told.context.addCookies([{ name: 'held', value: WORD, url: VISITS, sameSite: 'None', secure: true }])
    await open(told)
    await settled(told)

    // The visit, and the two names every page load has: the language the site is shown in and the screen that is drawn.
    expect(asked(told), 'requests to the counter').toEqual(['/', ...LIST_IN_ENGLISH].map(name => sent(name)))
    expect(told.arrived[0], 'the visit first').toBe(sent('/'))
    for (const count of told.counts) {
      expect(count.method).toBe('POST')
      expect(count.body, 'the request has no body').toBeNull()
      // No cookie and no page: of the site, the request names its host, in the header every browser adds.
      expect(Object.keys(count.headers)).not.toContain('cookie')
      expect(Object.keys(count.headers)).not.toContain('referer')
      expect(count.headers.origin).toBe(LIVE_ORIGIN)
      expect(Object.keys(count.headers).filter(name => !/^(accept|accept-language|origin|user-agent|sec-ch-ua.*|content-length)$/.test(name)),
        'headers of the request other than the ones a browser sends with every request').toEqual([])
      expect(JSON.stringify(count.headers)).not.toContain(WORD)
    }

    // The counter's answer tried to set a cookie. Nothing is kept: not that cookie, and nothing of the site's.
    expect(await kept(told)).toEqual({ ...NOTHING, cookies: [`held=${WORD} (visits.count.invalid/)`] })
    // Google is not asked, as before.
    expect(told.google).toEqual([])
    expect(await told.page.evaluate(() => [typeof (window as never)['gtag'], typeof (window as never)['dataLayer']]))
      .toEqual(['undefined', 'undefined'])
    expect(await told.page.locator('script[src]').evaluateAll(scripts => scripts.map(script => new URL((script as HTMLScriptElement).src).origin)
      .filter(origin => origin !== location.origin)), 'scripts of another host on the page').toEqual([])

    // Loaded again: one more, the same.
    await told.page.reload()
    await expect(tiles(told.page).first()).toBeVisible()
    await settled(told)
    expect(told.said()).toEqual([`${visit} b=153`, `${visit} b=153`])
    expect(asked(told)).toEqual(['/', '/', ...LIST_IN_ENGLISH, ...LIST_IN_ENGLISH].sort().map(name => sent(name)))
    expect(await kept(told)).toEqual({ ...NOTHING, cookies: [`held=${WORD} (visits.count.invalid/)`] })
    await leave(told)
  })

  // The controls for the test above. The same counter, asked by a request that is made the other
  // way, does leave its cookie in the browser, and a second such request carries that cookie and
  // the page's address: so an empty list and the missing headers above are the request's doing,
  // and the stand-in would have seen them.
  test('the controls: a request that asks for it keeps the stand-in\'s cookie, sends it back, and names the page', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    await open(told)
    await settled(told)
    expect((await kept(told)).cookies).toEqual([])

    const ask = (address: string) => fetch(address, { method: 'POST', mode: 'no-cors', credentials: 'include', referrerPolicy: 'unsafe-url' })
    await told.page.evaluate(ask, `${VISITS}?p=control-1`)
    expect((await kept(told)).cookies).toEqual([`${COUNTER_COOKIE}=1 (visits.count.invalid/)`])
    await told.page.evaluate(ask, `${VISITS}?p=control-2`)

    const [count] = named(told, '/')
    const [second] = named(told, 'control-2')
    expect(second.headers.cookie).toBe(`${COUNTER_COOKIE}=1`)
    expect(second.headers.referer).toBe(LIVE)
    expect([count.headers.cookie, count.headers.referer]).toEqual([undefined, undefined])
    await leave(told)
  })

  test('a visitor who declines: the same count, one fixed name for the answer, and only the answer is kept', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    await open(told)
    await settled(told)
    expect(told.said()).toEqual([`${visit} b=153`])

    await question(told.page).getByRole('button', { name: 'Decline' }).click()
    await expect(question(told.page)).toHaveCount(0)
    await settled(told)
    expect(told.said(), 'the visit, once').toEqual([`${visit} b=153`])
    // The answer has a name of its own since the count is told of the question's two buttons
    // (count-met.spec.ts): one request more, with a fixed word for the answer and nothing of who gave it.
    expect(told.controls()).toEqual(['consent-declined'])
    const declined = { ...NOTHING, cookies: ['consent=denied (navarog.github.io/wingsearch/)'], documentCookie: 'consent=denied' }
    expect(await kept(told)).toEqual(declined)

    await told.page.reload()
    await expect(tiles(told.page).first()).toBeVisible()
    await settled(told)
    expect(told.said()).toEqual([`${visit} b=153`, `${visit} b=153`])
    for (const count of told.counts) {
      expect(Object.keys(count.headers), count.url).not.toContain('cookie')
      expect(Object.keys(count.headers), count.url).not.toContain('referer')
    }
    expect(await kept(told)).toEqual(declined)
    expect(told.google).toEqual([])
    expect(await told.page.evaluate(() => typeof (window as never)['dataLayer'])).toBe('undefined')
    await leave(told)
  })

  test('a visitor who accepts: the same count, field for field, and nothing of it in what Google is told', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    await open(told)
    await settled(told)
    await question(told.page).getByRole('button', { name: 'Accept' }).click()
    await expect(question(told.page)).toHaveCount(0)
    await expect.poll(() => told.hits.map(hit => hit.get('en'))).toEqual(['page_view'])
    await settled(told)
    expect(told.said(), 'the visit, once').toEqual([`${visit} b=153`])
    // The answer has a name of its own since the count is told of the question's two buttons
    // (count-met.spec.ts): one request more, with a fixed word for the answer and nothing of who gave it.
    expect(told.controls()).toEqual(['consent-accepted'])

    await told.page.reload()
    await expect(tiles(told.page).first()).toBeVisible()
    await expect.poll(() => told.hits.map(hit => hit.get('en'))).toEqual(['page_view', 'page_view'])
    await settled(told)
    // The second visit is counted as the first was, before the answer: the visit, the language and the screen.
    // Between the two stands the one name of the answer.
    expect(told.counts.length).toBe(7)
    expect(told.met(), 'the list of a visit says nothing of what it met').toEqual([])
    for (const name of ['/', ...LIST_IN_ENGLISH]) {
      const [before, after] = named(told, name)
      expect(named(told, name).length, name).toBe(2)
      expect({ ...after }).toEqual({ ...before })
      expect(Object.keys(after.headers)).not.toContain('cookie')
    }

    const queued = await told.page.evaluate(() => JSON.stringify(Array.from((window as never)['dataLayer'] as unknown[], entry => Array.from(entry as never))))
    expect(queued).not.toMatch(/count\.invalid|goatcounter|wingsearch-view|birdle-|view-list|language-shown|consent-accepted/i)
    for (const hit of told.hits) expect(hit.toString()).not.toMatch(/count\.invalid|goatcounter/i)
    expect((await kept(told)).cookies).toEqual(['consent=granted (navarog.github.io/wingsearch/)'])
    await leave(told)
  })

  test('a browser that is not automated sends no mark: the path alone, and a name with nothing but that it is an event', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL)
    await told.context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }))
    await open(told)
    await settled(told)

    expect(asked(told)).toEqual(['/', ...LIST_IN_ENGLISH].map(name => sent(name, '')))
    await leave(told)
  })

  test('with a views address: the visit, and one view of the kind of page for each page that is opened', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS, consent: 'denied' })
    const { page } = told
    await open(told)
    await expect.poll(told.plain).toEqual([visit, view('list')])

    // A card from the list, closed again: the card is a view, the list that never left is not.
    await tiles(page).first().click()
    await expect(page).toHaveURL(/\/card\/\d+$/)
    await expect.poll(told.plain).toEqual([visit, view('list'), view('card')])
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // Another card counts again, and so does the first one when Forward opens it once more.
    await tiles(page).nth(1).click()
    await expect(page).toHaveURL(/\/card\/\d+$/)
    await expect.poll(told.plain).toEqual([visit, view('list'), view('card'), view('card')])
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goForward()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect.poll(told.plain).toEqual([visit, view('list'), view('card'), view('card'), view('card')])
    await page.goBack()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // The rules question page, a card opened from a result, and back to the question: the page and the card.
    // While the site has no such page (src/app/store/rules-page.ts) the walk goes on without it.
    if (RULES_PAGE) {
      await page.getByRole('link', { name: /Rules question\?/ }).click()
      const finder = page.getByRole('dialog', { name: 'Rules questions' })
      await expect(finder).toBeVisible()
      await expect.poll(told.plain).toEqual([visit, view('list'), view('card'), view('card'), view('card'), view('rulings')])
      await finder.getByRole('textbox', { name: 'Ask a rules question' }).fill('brown-headed cowbird lay egg')
      await finder.locator('.finder-results > .ruling').first().getByRole('heading').getByRole('link').first().click()
      await expect(page).toHaveURL(/\/card\/\d+/)
      await expect.poll(told.plain).toEqual([visit, view('list'), view('card'), view('card'), view('card'), view('rulings'), view('card')])
      await page.goBack()
      await expect(finder).toBeVisible()
      await finder.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(finder).toHaveCount(0)
    }
    const soFar = [visit, view('list'), view('card'), view('card'), view('card'), ...(RULES_PAGE ? [view('rulings'), view('card'), view('list')] : [])]
    await expect.poll(told.plain).toEqual(soFar)

    // Birdle and back.
    await page.getByRole('link', { name: 'Birdle Guess today\'s bird Play', exact: true }).click()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    // Birdle's own line goes to the visits address, with a views address too, and before the view.
    await expect.poll(told.plain).toEqual([...soFar, puzzle, view('birdle')])
    await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
    await page.locator('.daily a.back').click()
    await expect(tiles(page).first()).toBeVisible()
    await expect.poll(told.plain).toEqual([...soFar, puzzle, view('birdle'), view('list')])
    // Birdle a second time is a view, and no second line of its own.
    await page.goBack()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await expect.poll(told.plain).toEqual([...soFar, puzzle, view('birdle'), view('list'), view('birdle')])

    await settled(told)
    expect(told.plain()).toEqual([...soFar, puzzle, view('birdle'), view('list'), view('birdle')])
    // The controls that were pressed on the way, each once though two tiles were pressed: to the visits
    // address. While the site has the rules question page, the link to it and the link to a card
    // under one of its results are two of them.
    // The way back from Birdle to the list is a control with a name of its own (count-met.spec.ts holds it).
    expect(told.controls()).toEqual(['card-opened-bird', ...(RULES_PAGE ? ['rules-link', 'card-link'] : []), 'birdle-link', 'birdle-to-list'])
    // And the screens that were drawn, each once however often: to the visits address too, and none to the views address.
    expect(told.views().filter(name => !/^view-(no-)?bird-part$/.test(name))).toEqual(['view-list', 'view-card-bird', ...(RULES_PAGE ? ['view-rulings'] : [])])
    // Two cards from the list, and with the rules question page the card of one of its results.
    expect(told.cards().length, 'the cards whose pages were drawn, each by its own name').toBe(RULES_PAGE ? 3 : 2)
    expect(told.languages()).toEqual(['language-shown-en'])
    // Every request is a POST of the same make, the views to the views address, and none carries a referrer or a cookie.
    for (const count of told.counts) {
      expect(count.method).toBe('POST')
      expect(Object.keys(count.fields).filter(name => !['p', 'r', 'e', 'b'].includes(name)), `fields of ${count.url}`).toEqual([])
      expect(Object.keys(count.headers)).not.toContain('cookie')
      expect(Object.keys(count.headers)).not.toContain('referer')
      if (count.to === VIEWS) expect(count.fields).toEqual({ p: expect.stringMatching(/^wingsearch-view-(list|card|rulings|birdle)$/), e: 'true', b: '153' })
    }
    expect((await kept(told)).cookies).toEqual(['consent=denied (navarog.github.io/wingsearch/)'])
    await leave(told)
  })

  for (const [path, kind] of [[`card/${OSPREY}`, 'card'], ['rulings', RULES], ['birdle', 'birdle']] as const)
    test(`with a views address, a visit that begins at ${path} is the visit and one view of ${kind}`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL, { views: VIEWS, consent: 'denied' })
      // On Birdle its own line stands between the two, at the visits address.
      const begins = kind === 'birdle' ? [visit, puzzle, view(kind)] : [visit, view(kind)]
      await told.page.goto(`./${path}`)
      await expect.poll(told.plain).toEqual(begins)
      if (kind === 'card') {
        // Closing the card the visit began on shows the list it was drawn over: no view.
        await told.page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
        await expect(told.page.getByRole('dialog')).toHaveCount(0)
      }
      await settled(told)
      expect(told.plain()).toEqual(begins)
      await leave(told)
    })

  // Birdle's own line (`/birdle`) is a path at the visits address, as `/` is. It is sent once for a
  // page load, when Birdle is first in sight: with the visit where the load itself opened Birdle,
  // and then with the site the visitor came from, as the visit has it; alone and without a site
  // the first time the router arrives at Birdle, where the page loaded elsewhere.
  test('Birdle\'s own line: with the visit and the site a visitor came from when the page loads on Birdle, alone when Birdle is opened from the list, once a page load', async ({ browser, baseURL }) => {
    const link = (to: string) => `<!doctype html><meta name="referrer" content="unsafe-url"><title>${WORD}</title><a id="go" href="${to}">go</a>`
    const told = await counted(browser, baseURL, {
      consent: 'denied',
      pages: { [`https://www.example.com/thread/${WORD}`]: link(`${LIVE}birdle`), [`https://forum.example/${WORD}`]: link(LIVE) },
    })
    const { page } = told

    // From another site straight to Birdle.
    await page.goto(`https://www.example.com/thread/${WORD}?search=${WORD}`)
    await page.locator('#go').click()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await expect.poll(told.plain).toEqual([`${visit} r=https://www.example.com`, `${puzzle} r=https://www.example.com`])
    expect(told.arrived.map(url => new URL(url).searchParams.get('p')).filter(name => !isUse(name)), 'the visit first').toEqual(['/', '/birdle'])
    // A path and no event, like the visit.
    expect(told.counts.filter(({ fields }) => !isUse(fields.p)).map(count => count.fields.e)).toEqual([undefined, undefined])
    // Birdle is no screen of the count's: its own line is that count. The language is told as on any page, a moment after the visit.
    await expect.poll(told.uses).toEqual(['language-shown-en'])
    // To the list and back to Birdle, a card over the list, Birdle again: nothing more.
    await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
    await page.locator('.daily a.back').click()
    await expect(tiles(page).first()).toBeVisible()
    await page.goBack()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await settled(told)
    expect(told.plain().slice(2), 'Birdle opened a second time after one page load').toEqual([])

    // Loaded again on Birdle: a page load, so both lines again. A browser goes on naming the page a
    // loaded page was first reached from, so both name the site again, as the visit's line always did.
    await page.reload()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await expect.poll(told.plain).toEqual([
      `${visit} r=https://www.example.com`, `${puzzle} r=https://www.example.com`,
      `${visit} r=https://www.example.com`, `${puzzle} r=https://www.example.com`,
    ])

    // From another site to the list, and from the list to Birdle: the visit names the site, Birdle's line names none.
    await page.goto(`https://forum.example/${WORD}`)
    await page.locator('#go').click()
    await expect(tiles(page).first()).toBeVisible()
    await expect.poll(() => told.plain().slice(4)).toEqual([`${visit} r=https://forum.example`])
    await page.getByRole('link', { name: 'Birdle Guess today\'s bird Play', exact: true }).click()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await expect.poll(() => told.plain().slice(4)).toEqual([`${visit} r=https://forum.example`, puzzle])
    await settled(told)
    expect(told.plain().slice(4)).toEqual([`${visit} r=https://forum.example`, puzzle])

    for (const count of told.counts) {
      expect(count.method).toBe('POST')
      expect(count.to).toBe(VISITS)
      expect(decodeURIComponent(count.url)).not.toContain(WORD)
      expect(Object.keys(count.headers)).not.toContain('cookie')
      expect(Object.keys(count.headers)).not.toContain('referer')
    }
    await leave(told)
  })

  test('never more than four requests in a second, however fast pages are opened; the rest follow', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS, consent: 'denied' })
    const { page } = told
    await open(told)
    await expect.poll(told.plain).toEqual([visit, view('list')])
    const left: number[] = []
    page.on('request', request => {
      if (COUNTER.test(request.url())) left.push(Date.now())
    })

    // Seven cards within one task, as fast as the router goes.
    await page.evaluate(async () => {
      for (const id of [10, 11, 12, 13, 14, 15, 16]) {
        history.pushState(null, '', `/wingsearch/card/${id}`)
        window.dispatchEvent(new PopStateEvent('popstate'))
        await new Promise(done => setTimeout(done, 30))
      }
    })
    await expect.poll(told.plain, { timeout: 10_000 }).toEqual([visit, view('list'), ...new Array(7).fill(view('card'))])
    for (let first = 0; first + 4 < left.length; first++)
      expect(left[first + 4] - left[first], `between the request ${first} and the fourth after it`).toBeGreaterThanOrEqual(1000)
    await leave(told)
  })
})

// The build under test, with its own two lines in the page. What it sends follows them: with the
// visits address the visit, Birdle's own line and what is told of a game of Birdle, all to that
// address; with a views address also the page views by kind, to that one; with no visits address
// nothing. The title says which of the three this build is.
test.describe(`the build as it is (${STATE})`, () => {
  onDesktop()

  test('counts what its two lines say, at their addresses, in order, and nothing else: a walk through every kind of page and a game of Birdle', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { asBuilt: true })
    const { page } = told
    await open(told)
    await settled(told)
    expect(told.counts.map(count => count.method).filter(method => method !== 'POST'), 'requests that are not a POST').toEqual([])
    // The visit first; the screen and the language leave a moment later.
    expect(told.arrived[0], 'the visit first').toBe(loads('list')[0])
    expect([...told.arrived].sort(), 'what loading the list asked the counter for').toEqual(loads('list').sort())

    // A walk through every kind of page, and a game of Birdle played to its end.
    await tiles(page).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    // The card of the list's first tile: its page is counted by its kind, by whether it ends with the part about the bird, and by its number.
    // The address is read once it is the card's: a press is not drawn inside its click.
    await expect(page).toHaveURL(/\/card\/\d+/)
    const first = cardOf(Number(/\/card\/(\d+)/.exec(page.url())[1]))
    expect(first.number, 'the first tile is not the bird this test guesses on Birdle').not.toBe(OSPREY)
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
    if (RULES_PAGE) {
      await page.getByRole('link', { name: /Rules question\?/ }).click()
      await page.getByRole('dialog', { name: 'Rules questions' }).getByRole('button', { name: 'Close', exact: true }).click()
    }
    await page.getByRole('link', { name: 'Birdle Guess today\'s bird Play', exact: true }).click()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
    await page.locator('#daily-guess').fill('Osprey')
    await page.locator('#daily-options li[role=option]').first().click()
    await expect(page.locator('app-daily-row')).toHaveCount(1)
    // The day's bird follows the date: on the day it is the Osprey the game is over with that guess.
    const solved = !(await page.locator('.give-up').count())
    if (!solved) {
      await page.locator('.give-up').click()
      await page.locator('.give-yes').click()
    }
    await expect(page.locator('app-daily-reveal .result')).toBeVisible()
    // Back to the list and to Birdle once more: its own line is not sent a second time.
    await page.locator('.daily a.back').click()
    await expect(tiles(page).first()).toBeVisible()
    await page.goBack()
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')

    // The tile, the link to the rules question page and the link to Birdle are controls: each is
    // named when it is pressed, before the page it opens is counted. A screen says its name the
    // first time it is drawn: the card's page and the rules question page once each, the list at
    // the load and not again, and Birdle never (its own line is that count). The link to the
    // rules question page and that page's name are sent only while the site has the page
    // (src/app/store/rules-page.ts): without it the walk goes on from the card to Birdle.
    const everything = [
      ...loads('list'), ...uses('card-opened-bird'), ...opens('card'), ...draws('card', first), ...meets(first),
      ...(RULES_PAGE ? [...uses('rules-link'), ...opens('rulings'), ...draws('rulings'), ...opens('list')] : []),
      ...uses('birdle-link'), ...opens('birdle', true),
      ...guesses(1, solved), ...(solved ? [] : ends('gave-up')), ...uses('birdle-to-list'), ...opens('list'), ...opens('birdle'),
    ]
    // No more than four leave in a second, so the last of them follow a little later.
    await expect.poll(() => asked(told), { timeout: 10_000 }).toEqual([...everything].sort())
    await settled(told)
    expect(asked(told)).toEqual([...everything].sort())
    // In the order it was sent. A control's name leaves at the press and what the page it opens
    // sends leaves a moment later, and of two requests that close together the stand-in can hear
    // of the second first: the order is held among the controls' names, among the fixed names of
    // the screens (but for the two of one card's page, which leave together), among the names
    // that say which one it was (the language, the card's own name) and among everything else.
    // A name that says which one waits for its turn behind the fixed names: with a views address,
    // where a card that is opened is a request more, the card's own name leaves after the name
    // of the rules question page, which was drawn after the card's page (while the site has
    // that page).
    const kind = (address: string) => {
      const name = new URL(address).searchParams.get('p')
      // What the card's page met without a press (a plate or none, its maps) leaves last and is held by the sorted list above:
      // the two can leave in one moment, and the stand-in can then hear of the second first.
      return isControl(name) ? 'control' : isView(name) ? 'screen' : isMet(name) ? 'met' : isUse(name) ? 'which one' : 'other'
    }
    const ofKind = (addresses: string[], which: string) => addresses.filter(address => kind(address) === which)
    expect(ofKind(told.arrived, 'control'), 'the names of the controls, in the order they were sent').toEqual(ofKind(everything, 'control'))
    expect(ofKind(told.arrived, 'other'), 'everything else that was counted, in the order it was sent').toEqual(ofKind(everything, 'other'))
    const ofCard = draws('card', first)
    const screens = (addresses: string[]) => ofKind(addresses, 'screen').map(address => ofCard.includes(address) ? 'the card\'s page' : address)
    expect(screens(told.arrived), 'the fixed names of the screens, in the order they were sent').toEqual(screens(everything))
    expect(ofKind(told.arrived, 'which one'), 'the language and the card\'s own name, in the order they were sent').toEqual(ofKind(everything, 'which one'))
    for (const count of told.counts) {
      expect(count.method).toBe('POST')
      expect(count.body).toBeNull()
      expect(Object.keys(count.headers)).not.toContain('cookie')
      expect(Object.keys(count.headers)).not.toContain('referer')
      // A path or an event, the mark of an automated browser, and nothing else.
      expect(Object.keys(count.fields).filter(name => !['p', 'e', 'b'].includes(name)), `fields of ${count.url}`).toEqual([])
      // No name holds a number but the number of a guess and the number of the card that was
      // opened from the list: no puzzle's number, no day, and no card of Birdle's.
      expect(count.fields.p.replace(/^birdle-try-[1-9][0-9]?-/, '').replace(new RegExp(`^(view-card-${first.kind})-${first.number}$`), '$1'), count.fields.p)
        .not.toMatch(/[0-9]/)
      expect(decodeURIComponent(count.url)).not.toMatch(/osprey|pandion/i)
    }
    // With no views address nothing is sent to that address or to any but the visits address,
    // and every event is a control's name, one of a game of Birdle, or a name of a screen or of
    // the language (those are held above).
    if (!COUNTS.views) {
      expect(told.counts.filter(count => count.to === SHIPPED_VIEWS)).toEqual([])
      expect(told.counts.filter(count => count.to !== LINES.visits)).toEqual([])
      expect(told.arrived.map(url => new URL(url).searchParams).filter(fields => fields.get('e')).map(fields => fields.get('p'))
        .filter(name => isControl(name) || !isUse(name)))
        .toEqual(COUNTS.visits ? [
          'card-opened-bird', 'rules-link', 'birdle-link',
          `birdle-try-1-${solved ? 'successful' : 'unsuccessful'}`, ...(solved ? [] : ['birdle-gave-up']),
        ] : [])
    }
    await leave(told)
  })

  test('holds the two lines, the same on every page it serves, each empty or the one address it is for', async ({ browser, baseURL }) => {
    expect(['', SHIPPED_VISITS], 'the visits line').toContain(LINES.visits)
    expect(['', SHIPPED_VIEWS], 'the views line').toContain(LINES.views)
    const context = await browser.newContext({ ...device(), baseURL })
    for (const path of ['./', `card/${OSPREY}`, 'rulings', 'birdle', `no-such-page-${WORD}`]) {
      const html = await (await context.request.get(path)).text()
      expect(html.match(/<meta name="count-[^>]*>/g), path).toEqual(LINES_AS_BUILT)
      // The addresses stand in those lines and nowhere else on the page, and no script of another host is on it.
      expect(html.match(/goatcounter/g)?.length ?? 0, `${path}: places that name the counter's host`)
        .toBe([LINES.visits, LINES.views].filter(Boolean).length)
      expect(html.match(/<script[^>]+src="(?:https?:)?\/\/[^"]*"/g) ?? [], `${path}: scripts of another host`).toEqual([])
    }
    await context.close()
  })

  // What a suite browser does with the real address when nothing answers for it: every context of
  // the suite refuses a host that is not the site's, and the count is such a request. It is ended
  // before it leaves the browser, and the page goes on.
  test('a request to the real count address is refused before it leaves, where no stand-in answers', async ({ browser, baseURL }) => {
    test.skip(!COUNTS.visits, 'this build counts nothing: it makes no request that could be refused')
    const context = await browser.newContext({ ...device(), baseURL: LIVE })
    const ended: string[] = []
    const answered: string[] = []
    await context.route(() => true, async route => {
      const url = new URL(route.request().url())
      // As fixtures.ts does it: the site's own files are served, everything else is refused.
      if (url.origin !== LIVE_ORIGIN) return route.abort('blockedbyclient')
      const response = await fromOwnServer(route, { url: new URL(baseURL).origin + url.pathname + url.search })
      if (!response) return
      return route.fulfill({ response })
    })
    context.on('requestfailed', request => {
      if (COUNTER.test(request.url())) ended.push(`${request.method()} ${request.url()} ${request.failure()?.errorText}`)
    })
    context.on('response', response => {
      if (COUNTER.test(response.url())) answered.push(response.url())
    })
    const page = await context.newPage()
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()

    // Chromium names who refused it: the test's own rule, before any connection was made.
    await expect.poll(() => [...ended].sort())
      .toEqual(loads('list').map(url => `POST ${url} net::ERR_BLOCKED_BY_CLIENT.Inspector`).sort())
    await page.waitForLoadState('networkidle')
    expect(answered, 'answers from the counter').toEqual([])
    expect(errors).toEqual([])
    await searchBox(page).fill('osprey')
    await expect(tiles(page)).toHaveCount(1)
    // A file of the site that is still on its way when the context closes is no failure of the test.
    await context.unrouteAll({ behavior: 'ignoreErrors' })
    await context.close()
  })
})

test.describe('where nothing is counted', () => {
  onDesktop()

  test('on a local address, through a whole visit: no request to the counter', async ({ page, guard }) => {
    await page.goto('./')
    await expect(tiles(page)).toHaveCount(18)
    await searchBox(page).fill('osprey')
    await expect(tiles(page)).toHaveCount(1)
    await tiles(page).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
    await page.goto('birdle')
    await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
    await page.locator('#daily-guess').fill('Osprey')
    await page.locator('#daily-options li[role=option]').first().click()
    await expect(page.locator('app-daily-row')).toHaveCount(1)
    // The game given up, where that guess did not end it: no guess and no end is told from a local address.
    if (await page.locator('.give-up').count()) {
      await page.locator('.give-up').click()
      await page.locator('.give-yes').click()
    }
    await expect(page.locator('app-daily-reveal .result')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1300)

    expect(guard.requests.filter(url => COUNTER.test(url))).toEqual([])
    // The page says what the published site does: the build is the same.
    await footerSays(page, SAYS.line)
  })

  for (const shownAt of ['https://somebody.github.io/wingsearch/', 'https://navarog.github.io.example.com/wingsearch/'])
    test(`under another name (${new URL(shownAt).host}): no request to the counter`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL, { shownAt, views: VIEWS })
      await open(told)
      // The search field, the filter panel and a tile, which are controls the published site counts the use of.
      await searchBox(told.page).fill('heron')
      await openFilters(told.page)
      await tiles(told.page).first().click()
      await expect(told.page.getByRole('dialog')).toBeVisible()
      // Birdle and a guess there, too.
      await told.page.goto('./birdle')
      await told.page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
      await told.page.locator('#daily-guess').fill('Osprey')
      await told.page.locator('#daily-options li[role=option]').first().click()
      await expect(told.page.locator('app-daily-row')).toHaveCount(1)
      await settled(told)

      expect(told.counts).toEqual([])
      await leave(told)
    })

  test('with no visits address the site is the one it was: nothing is sent, and no page speaks of a count', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { visits: '', views: VIEWS })
    const { page } = told
    await open(told)
    await expect(page.getByRole('region', { name: OLD_HEADING })).toBeVisible()
    await expect(question(page).locator('#consent-heading')).toHaveText(OLD_HEADING)
    await expect(question(page)).not.toContainText('GoatCounter')
    await expect(page.locator('footer .counted')).toHaveCount(0)
    await expect(page.locator('footer')).not.toContainText('GoatCounter')
    await tiles(page).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.goto('birdle')
    await expect(page.locator('app-daily-help .counted')).toHaveCount(1)
    await expect(page.locator('app-daily-help')).not.toContainText('without cookies')
    await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
    await page.locator('#daily-guess').fill('Osprey')
    await page.locator('#daily-options li[role=option]').first().click()
    await expect(page.locator('app-daily-row')).toHaveCount(1)
    await settled(told)

    expect(told.counts).toEqual([])
    // The browser keeps the game that was begun, as it always did, and nothing else.
    expect(await kept(told)).toEqual({ ...NOTHING, localStorage: ['wingsearch.daily'] })
    await leave(told)
  })

  test('inside a frame of another site, and of this one', async ({ browser, baseURL }) => {
    const frame = `<!doctype html><title>A page that frames the site</title><iframe src="${LIVE}" style="width:900px;height:700px"></iframe>`
    const told = await counted(browser, baseURL, {
      views: VIEWS,
      pages: { 'https://frames.example/page': frame, [`${LIVE_ORIGIN}/framing/page`]: frame },
    })
    for (const outer of ['https://frames.example/page', `${LIVE_ORIGIN}/framing/page`]) {
      await told.page.goto(outer)
      const inner = told.page.frameLocator('iframe')
      await expect(inner.locator('.card-grid .card-tile').first()).toBeVisible()
      // A control used inside the frame: a tile, which opens its card there.
      await inner.locator('.card-grid .card-tile').first().click()
      await expect(inner.getByRole('dialog')).toBeVisible()
      await settled(told)
      expect(told.counts, `counted from a frame of ${outer}`).toEqual([])
    }
    await leave(told)
  })

  test('while the page is hidden; once, with the page that is shown, when it is first seen', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS, consent: 'denied' })
    // A tab opened in the background. The test browser has no such tab, so the page is told it is one.
    await told.context.addInitScript(() => {
      let hidden = true
      Object.defineProperty(Document.prototype, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible' })
      Object.assign(window, { cometoFront: () => { hidden = false; document.dispatchEvent(new Event('visibilitychange')) } })
    })
    await open(told)
    await tiles(told.page).first().click()
    await expect(told.page.getByRole('dialog')).toBeVisible()
    await settled(told)
    expect(told.counts, 'counted while the page was hidden').toEqual([])

    // The tile that was pressed while the page was hidden is not counted either, then or later.
    await told.page.evaluate(() => (window as never as { cometoFront(): void }).cometoFront())
    await expect.poll(told.plain).toEqual([visit, view('card')])
    expect(told.controls()).toEqual([])
    // The screen that is drawn when the page is first seen is told then: the card's page, and not
    // the list that was drawn while the page was hidden.
    await expect.poll(told.views).toHaveLength(2)
    expect(told.views()[0]).toBe('view-card-bird')
    expect(told.views()).not.toContain('view-list')
    await expect.poll(told.cards).toHaveLength(1)
    // Hidden and seen again: nothing more.
    await told.page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await settled(told)
    expect(told.plain()).toEqual([visit, view('card')])
    expect(told.uses().length, 'the language, the two names of the card\'s screen and the card\'s own').toBe(4)
    // A control that is used once the page has been seen is counted as on any page.
    await told.page.getByRole('dialog').locator('details.fold > summary').click()
    await expect.poll(told.controls).toEqual(['card-words-fold'])
    await leave(told)
  })
})

test.describe('what is never sent', () => {
  onDesktop()

  /** Every request to the counter, whole: its address and every header. */
  const everything = (told: Counted) => told.counts.map(count => decodeURIComponent(count.url) + ' ' + JSON.stringify(count.headers))

  test('nothing of the address but the number of a card it names: a made-up word in every place a visitor\'s words can stand', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS })
    const { page } = told
    const words = `find=${WORD}&q=${WORD}&plain=${WORD}&ask=${WORD}&other=${WORD}`

    await page.goto(`./?${words}#${WORD}`)
    await expect(searchBox(page)).toHaveValue(WORD)
    await expect.poll(told.plain).toEqual([visit, view('list')])

    await page.goto(`./card/${OSPREY}?${words}#${WORD}`)
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect.poll(told.plain).toEqual([visit, view('list'), visit, view('card')])
    // A card's own address asks for more than four requests leave in a second: the card's own name
    // follows a second later, and the page is not left for another before it has.
    await expect.poll(told.cards, { timeout: 10_000 }).toEqual([`view-card-bird-${OSPREY}`])

    await page.goto(`./rulings?ask=${WORD}%20${WORD}&find=${WORD}#${WORD}`)
    // The page while the site has it, and otherwise the list: the question is a visitor's words either way.
    await expect(page.getByRole('dialog', { name: 'Rules questions' })).toHaveCount(RULES_PAGE ? 1 : 0)
    await expect.poll(told.plain).toEqual([visit, view('list'), visit, view('card'), visit, view(RULES)])

    // An address the site has no page for is the list, and its path is a visitor's word too.
    await page.goto(`./${WORD}/${WORD}?${words}#${WORD}`)
    await expect(searchBox(page)).toHaveValue(WORD)
    await expect.poll(told.plain).toEqual([visit, view('list'), visit, view('card'), visit, view(RULES), visit, view('list')])

    await page.goto(`./birdle?${words}#${WORD}`)
    await expect(page.locator('app-daily-page h1')).toHaveText('Birdle')
    await settled(told)
    expect(told.plain())
      .toEqual([visit, view('list'), visit, view('card'), visit, view(RULES), visit, view('list'), visit, puzzle, view('birdle')])

    // The control: the word was in the address each time, and the tab's title names the card.
    expect(page.url()).toContain(WORD)
    for (const request of everything(told)) {
      expect(request).not.toContain(WORD)
      expect(request).not.toMatch(/osprey|pandion/i)
      expect(request).not.toContain('/wingsearch/')
    }
    // Of the address the count is told which screen it opened, and for a card's the card's number,
    // read as a number the card data has. An address the site has no page for is the list.
    expect(told.cards()).toEqual([`view-card-bird-${OSPREY}`])
    // The address of the rules question page is that page's screen while the site has it, and the list's otherwise.
    expect(told.views().filter(name => !/^view-(no-)?bird-part$/.test(name))).toEqual(['view-list', 'view-card-bird', `view-${RULES}`, 'view-list'])
    // A search that the address brings is no use of the search field.
    expect(told.controls()).toEqual([])
    expect(told.members()).toEqual([])
    // The address the site has no page for was answered with status 404 and the router said it has no
    // route for it. Nothing else went wrong.
    expect(told.consoleErrors.filter(text => !/NG04002/.test(text)))
      .toEqual(['Failed to load resource: the server responded with a status of 404 (Not Found)'])
    await leave(told)
  })

  test('from use the names of the controls, of what a search came to and of the colour that was pressed, and nothing else: a search, the filters, Back and Forward, the question and its answer', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS })
    const { page } = told
    await open(told)
    await expect.poll(told.plain).toEqual([visit, view('list')])

    await searchBox(page).fill(`${WORD} heron`)
    await searchBox(page).fill('heron')
    await expect(page).toHaveURL(/find=heron/)
    await openFilters(page)
    await page.getByRole('button', { name: 'brown power', exact: true }).click()
    await expect(page).toHaveURL(/power=/)
    await searchBox(page).fill('cheap wetland birds that tuck cards')
    await expect(page.locator('app-understood button').first()).toBeVisible()
    await page.locator('app-understood button').first().click()
    await page.goBack()
    await page.goBack()
    await page.goForward()
    // A page shown again from the browser's own store of pages, as the browser announces it.
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await page.locator('footer .cookie-settings').evaluate((link: HTMLElement) => link.click())
    await question(page).getByRole('button', { name: 'Decline' }).click()
    await page.locator('footer .cookie-settings').evaluate((link: HTMLElement) => link.click())
    await question(page).getByRole('button', { name: 'Accept' }).click()
    await expect.poll(() => told.hits.length).toBeGreaterThan(0)
    await settled(told)

    expect(told.plain(), 'everything counted through all of that, but for the names of the controls').toEqual([visit, view('list')])
    // The search field and the row of power colours each said that they were used, once. The filters
    // stand open beside the list when the page opens in this window, so no press opened them and
    // nothing was said for them (count-controls.spec.ts holds the press that opens them, on both screens).
    // A chip that was taken away and Back and Forward said nothing. The footer's button and the two answers
    // say their own names since the count is told of them (count-met.spec.ts holds each): three fixed
    // words, which say that the button and each answer was pressed and nothing of what else was done here.
    expect(told.controls()).toEqual(['search-typed', 'filter-power', 'cookie-settings', 'consent-declined', 'consent-accepted'])
    // The row of power colours also said which colour: the button's own, a value of the site's
    // list. And the search field what the typing came to once it rested, which is one of four words.
    expect(told.members().filter(name => !name.startsWith('search-typed-'))).toEqual(['filter-power-brown'])
    for (const name of told.members().filter(name => name.startsWith('search-typed-'))) expect(name).toMatch(/^search-typed-(text|names|sentence|nothing)$/)
    // No word of the search, and of the answers nothing but those two names: not what is kept of an answer (`granted`, `denied`).
    const answers = /[?&]p=consent-(?:accepted|declined)&/
    for (const request of everything(told).filter(request => !answers.test(request)))
      expect(request).not.toMatch(new RegExp(`${WORD}|heron|wetland|tuck|cheap|decline|granted|denied|consent`, 'i'))
    expect(everything(told).filter(request => answers.test(request)).length, 'the two answers, each by its one name').toBe(2)
    await leave(told)
  })

  test('of the page a visitor came from, its host and nothing else', async ({ browser, baseURL }) => {
    // A page of another site that hands its whole address on (a browser hands on the host alone unless
    // the page asks for more), a page of a sister site, and a page elsewhere on the site's host.
    const link = (to: string) => `<!doctype html><meta name="referrer" content="unsafe-url"><title>${WORD}</title><a id="go" href="${to}">go</a>`
    const told = await counted(browser, baseURL, {
      pages: {
        [`https://www.example.com/thread/${WORD}`]: link(LIVE),
        [`${LIVE_ORIGIN}/wyrmsearch/`]: link(`${LIVE}card/${OSPREY}`),
        [`${LIVE_ORIGIN}/${WORD}/page`]: link(LIVE),
      },
    })
    const { page } = told
    const arrive = async (from: string) => {
      await page.goto(from)
      await page.locator('#go').click()
      await expect(tiles(page).first()).toBeVisible()
      await settled(told)
      return page.evaluate(() => document.referrer)
    }

    // The control each time: the browser did give the page the whole address.
    expect(await arrive(`https://www.example.com/thread/${WORD}?search=${WORD}#${WORD}`))
      .toBe(`https://www.example.com/thread/${WORD}?search=${WORD}`)
    expect(told.plain()).toEqual([`${visit} r=https://www.example.com`])

    expect(await arrive(`${LIVE_ORIGIN}/wyrmsearch/?find=${WORD}`)).toBe(`${LIVE_ORIGIN}/wyrmsearch/?find=${WORD}`)
    expect(told.plain().slice(1)).toEqual([`${visit} r=${LIVE_ORIGIN}/wyrmsearch/`])

    expect(await arrive(`${LIVE_ORIGIN}/${WORD}/page?x=${WORD}`)).toBe(`${LIVE_ORIGIN}/${WORD}/page?x=${WORD}`)
    expect(told.plain().slice(2)).toEqual([`${visit} r=${LIVE_ORIGIN}`])

    // From the site itself: a reload, and a card opened in a tab of its own from a filtered list.
    await page.goto(`./?find=${WORD}`)
    await expect.poll(() => named(told, '/').length).toBe(4)
    await page.reload()
    await expect.poll(() => named(told, '/').length).toBe(5)
    await page.evaluate(to => {
      const own = Object.assign(document.createElement('a'), { href: to, textContent: 'card', id: 'own' })
      document.body.append(own)
    }, `${LIVE}card/${OSPREY}`)
    await page.locator('#own').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await settled(told)
    expect(await page.evaluate(() => document.referrer)).toContain(`find=${WORD}`)
    expect(told.plain().slice(3)).toEqual([visit, visit, visit])

    for (const count of told.counts) {
      expect(decodeURIComponent(count.url)).not.toContain(WORD)
      expect(Object.keys(count.headers)).not.toContain('referer')
    }
    await leave(told)
  })
})

test.describe('a counter that fails', () => {
  onDesktop()

  // Chromium writes one line to the console for a request that is refused or answered with an
  // error, and no option of the request stops it. The page's own code hears nothing: no error, no
  // rejection, and it does not ask again.
  for (const [counter, says] of [
    ['refuses', /^Failed to load resource: net::ERR_CONNECTION_REFUSED$/],
    ['errors', /^Failed to load resource: the server responded with a status of 500/],
    ['too-many', /^Failed to load resource: the server responded with a status of 429/],
    ['hangs', null],
  ] as const)
    test(`a counter that ${counter}: the page works, nothing is uncaught, and nothing is sent twice`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL, { counter, views: VIEWS, consent: 'denied' })
      const { page } = told
      const rejections: string[] = []
      await page.exposeFunction('rejected', (reason: string) => rejections.push(reason))
      await told.context.addInitScript(() => window.addEventListener('unhandledrejection',
        event => (window as never as { rejected(reason: string): void }).rejected(String(event.reason))))
      await open(told)
      await tiles(page).first().click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await expect(page).toHaveURL(/\/card\/\d+/)
      const card = cardOf(Number(/\/card\/(\d+)/.exec(page.url())[1]))
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
      await searchBox(page).fill('osprey')
      await expect(tiles(page)).toHaveCount(1)
      // What the typing came to is told once it has rested, and is the last request of the walk.
      await expect.poll(told.members, { timeout: 10_000 }).toEqual(['search-typed-text'])
      await settled(told)

      expect(told.plain(), 'each request once').toEqual([visit, view('list'), view('card')])
      // The tile and the search field are controls: a name each, once, and not asked again either.
      expect(told.controls()).toEqual(['card-opened-bird', 'search-typed'])
      // The language, the list, and the card's page by its kind, by its part and by its number: each once.
      expect(told.uses().length - told.controls().length - told.members().length, 'the names of the screens and the language').toBe(5)
      // And what the card's page met without a press: a plate or none, a picture of fan art, its maps. Each once, and not asked again.
      expect([...told.met()].sort()).toEqual(metBy(card).sort())
      expect(new Set(told.arrived).size, 'no request twice').toBe(told.arrived.length)
      expect(told.errors).toEqual([])
      expect(rejections).toEqual([])
      const lines = told.consoleErrors
      // One line of the console for each request that was refused or answered with an error.
      expect(told.counts.length).toBe(11 + metBy(card).length)
      expect(lines.length, `console errors: ${lines.join(' | ')}`).toBe(says ? told.counts.length : 0)
      for (const text of lines) expect(text).toMatch(says)
      await leave(told)
    })
})

test.describe('with the service worker', () => {
  onDesktop()
  // The worker takes the page as the build has it (it checks every file it keeps against the build's
  // own list), so these tests leave the two lines alone and follow them.
  test.skip(!COUNTS.visits, 'this build counts nothing: no count leaves it, through the worker or otherwise')

  /** How many requests a page that is loaded on the list makes to the counter: the visit, with a views address its view, the language and the screen. */
  const each = loads('list').length
  /** What a page that is loaded on a card's own address asks for. */
  const onCard = loads('card', cardOf(OSPREY))
  /** The same requests whatever order they were written down in. */
  const inOrder = (counts: Counted['counts']) => [...counts].sort((one, other) => one.url.localeCompare(other.url))

  // The worker passes on every request the page makes that is not for one of its own files, a
  // POST to another host among them. So the count leaves the page through the worker, as it was
  // made: the same method, address and headers.
  test('the build under the published name works with its worker, and the count leaves through it unchanged', async ({ browser, baseURL }) => {
    test.setTimeout(120_000)
    const told = await counted(browser, baseURL, { asBuilt: true, worker: true })
    const { page } = told
    await open(told)
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30_000 }).toBe(true)
    await settled(told)
    expect(inOrder(told.counts).map(count => [count.url, count.fromWorker])).toEqual(loads('list').sort().map(url => [url, false]))

    // The second visit is the worker's: the page comes from its store, and the count goes through it.
    await page.reload()
    await expect(tiles(page)).toHaveCount(18)
    await expect.poll(() => told.counts.length).toBe(2 * each)
    await settled(told)
    const first = inOrder(told.counts.slice(0, each))
    const second = inOrder(told.counts.slice(each))
    for (const [index, count] of second.entries()) {
      expect(count.fromWorker, 'the worker made the second request').toBe(true)
      expect({ ...count, fromWorker: false }).toEqual(first[index])
      expect(count.method).toBe('POST')
      expect(Object.keys(count.headers)).not.toContain('cookie')
      expect(Object.keys(count.headers)).not.toContain('referer')
    }

    // A card's own address is answered by the worker from the list's page, and is counted the same.
    await page.goto(`./card/${OSPREY}`)
    await expect(page.getByRole('dialog')).toBeVisible()
    // More than four leave for such a page, so the last of them follow a second later.
    await expect.poll(() => told.counts.length, { timeout: 10_000 }).toBe(2 * each + onCard.length)
    await settled(told)
    expect(asked(told)).toEqual([...loads('list'), ...loads('list'), ...onCard].sort())

    const has = await kept(told)
    expect(has.cookies).toEqual([])
    expect(has.workers).toEqual([LIVE])
    expect(has.caches.filter(name => !name.startsWith('ngsw:/wingsearch/')), 'stores that are not the worker\'s own').toEqual([])
    expect([has.localStorage, has.sessionStorage, has.indexedDB]).toEqual([[], [], []])
    expect(told.consoleErrors).toEqual([])
    await leave(told)
  })

  // The worker answers for a request it could not pass on with an answer of its own, 504, and
  // Chromium writes that to the console as it writes a refused request.
  test('a counter that cannot be reached, behind the worker: one console line for each count and a page that works', async ({ browser, baseURL }) => {
    test.setTimeout(120_000)
    const told = await counted(browser, baseURL, { asBuilt: true, worker: true, counter: 'refuses' })
    const { page } = told
    await open(told)
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30_000 }).toBe(true)
    await page.reload()
    await expect(tiles(page)).toHaveCount(18)
    await expect.poll(() => told.counts.length).toBe(2 * each)
    await settled(told)

    expect(told.counts.map(count => count.fromWorker).sort()).toEqual([...new Array(each).fill(false), ...new Array(each).fill(true)])
    expect(told.errors).toEqual([])
    expect(told.consoleErrors.length, told.consoleErrors.join(' | ')).toBe(2 * each)
    for (const text of told.consoleErrors.slice(0, each)) expect(text).toMatch(/^Failed to load resource: net::ERR_CONNECTION_REFUSED$/)
    for (const text of told.consoleErrors.slice(each)) expect(text).toMatch(/^Failed to load resource: the server responded with a status of 504/)
    await searchBox(page).fill('osprey')
    await expect(tiles(page)).toHaveCount(1)
    await leave(told)
  })
})

// What the pages say about counting is what is sent, in each of the three states a build can be in.
// The question asks in one line and says nothing of the count without cookies; the footer says in
// one line that visits are counted, and its link leads to the part of the README that says what.
test.describe('the words', () => {
  const said = async (page: Page) => ({
    heading: await question(page).locator('#consent-heading').innerText(),
    choices: await question(page).locator('button').allInnerTexts(),
  })
  const CHOICES = ['Accept', 'Decline']
  /** The sentences of one of Birdle's sheets about what is counted: the count's own, wherever visits are counted, and Google Analytics'. */
  const sheetSays = (games: boolean) => games ? [BIRDLE, BIRDLE_GOOGLE] : [BIRDLE_GOOGLE]
  /** The footer's sentence and the link after it: each is an element of its own. */
  const sentence = (page: Page) => page.locator('footer .counted > span')
  const link = (page: Page) => page.locator('footer .counted > a')

  test(`the build as it is (${STATE}): the question, the footer and Birdle's sheets say that, and that is what is sent`, async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { asBuilt: true })
    const { page } = told
    await open(told)
    await expect(page.getByRole('region', { name: QUESTION })).toBeVisible()
    expect(await said(page)).toEqual({ heading: SAYS.heading, choices: CHOICES })
    // The question does not name the counter. The footer does, above the button that opens the
    // question again, and after its sentence stands the link to what is counted.
    await expect(question(page)).not.toContainText('GoatCounter')
    await footerSays(page, SAYS.line)
    if (COUNTS.visits) {
      await expect(sentence(page)).toHaveText(FOOTER)
      await expect(link(page)).toHaveText(WHAT)
      // The link is read and not followed: it leads to another site.
      expect(await link(page).evaluate((a: HTMLAnchorElement) => [a.getAttribute('href'), a.target, a.rel]))
        .toEqual([WHAT_ADDRESS, '_blank', 'noopener noreferrer'])
    }
    // Nothing is said of a count where this build counts nothing, and no page says the sentences
    // that are the README's: what is counted of a visit, of Birdle, of the kinds of pages.
    if (!COUNTS.visits) await expect(page.locator('body')).not.toContainText('GoatCounter')
    await expect(page.locator('body')).not.toContainText('are counted too')
    await expect(page.locator('body')).not.toContainText('kind of page')
    // On the English site no sentence says of itself that it is English.
    await expect(page.locator('app-consent [lang], footer .counted [lang]')).toHaveCount(0)
    await page.goto('birdle')
    await expect(page.locator('app-daily-help dialog')).toBeVisible()
    await expect(page.locator('app-daily-help .counted')).toHaveText(sheetSays(SAYS.games))
    await expect(page.locator('app-daily-stats .counted')).toHaveText(sheetSays(SAYS.games))
    if (!SAYS.games) {
      await expect(page.locator('app-daily-help')).not.toContainText('without cookies')
      await expect(page.locator('app-daily-stats')).not.toContainText('without cookies')
    }
    await footerSays(page, SAYS.line)
    await expect.poll(() => asked(told)).toEqual([...loads('list'), ...loads('birdle')].sort())
    await settled(told)
    // And that is what was sent: for each of the two pages what a build in this state sends.
    expect(asked(told)).toEqual([...loads('list'), ...loads('birdle')].sort())
    await leave(told)
  })

  for (const consent of ['granted', 'denied'] as const)
    test(`a visitor who answered long ago (${consent}) is not asked again and reads the footer, which says that this build counts`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL, { asBuilt: true, consent })
      await open(told)
      await expect(question(told.page)).toHaveCount(0)
      await footerSays(told.page, SAYS.line)
      // The footer's button brings the question back, with its one line.
      await told.page.locator('footer .cookie-settings').evaluate((button: HTMLElement) => button.click())
      expect(await said(told.page)).toEqual({ heading: SAYS.heading, choices: CHOICES })
      // The press says the button's own name, after what the page load sent. A wait for the page
      // load's number alone was met before the name had left, and was red when both came at once.
      await expect.poll(() => asked(told)).toEqual([...loads('list'), ...uses('cookie-settings')].sort())
      await settled(told)
      expect(asked(told)).toEqual([...loads('list'), ...uses('cookie-settings')].sort())
      await leave(told)
    })

  // The states a build can be in, whatever the lines of this one are: the page is handed the addresses.
  // (Both addresses are the next test's, and a views address without a visits address is in
  // "where nothing is counted" above.)
  for (const [visits, views] of [[VISITS, ''], ['', '']] as const)
    test(`handed ${visits ? 'a visits address' : 'no visits address'} and ${views ? 'a views address' : 'no views address'}, the pages say what such a build counts`, async ({ browser, baseURL }) => {
      const told = await counted(browser, baseURL, { visits, views })
      const { page } = told
      const state = says(!!visits)
      await open(told)
      await expect(page.getByRole('region', { name: state.heading })).toBeVisible()
      expect(await said(page)).toEqual({ heading: state.heading, choices: CHOICES })
      await footerSays(page, state.line)
      await page.goto('birdle')
      await expect(page.locator('app-daily-help dialog')).toBeVisible()
      await expect(page.locator('app-daily-help .counted')).toHaveText(sheetSays(state.games))
      await expect(page.locator('app-daily-stats .counted')).toHaveText(sheetSays(state.games))
      await footerSays(page, state.line)
      await leave(told)
    })

  test('with a views address the question and the footer say what they say without one: what else is counted is the README\'s to say', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS })
    const { page } = told
    await open(told)
    expect(await said(page)).toEqual({ heading: HEADING, choices: CHOICES })
    await expect(page.locator('footer .counted')).toHaveText(`${FOOTER} ${WHAT}`)
    await expect(page.locator('body')).not.toContainText('kind of page')
    await page.goto('birdle')
    await expect(page.locator('app-daily-help dialog')).toBeVisible()
    await expect(page.locator('app-daily-help .counted')).toHaveText([BIRDLE, BIRDLE_GOOGLE])
    await page.locator('app-daily-help dialog').getByRole('button', { name: 'Start guessing' }).click()
    await page.locator('.open-stats').click()
    await expect(page.locator('app-daily-stats .counted')).toHaveText([BIRDLE, BIRDLE_GOOGLE])
    await leave(told)
  })

  // The question's line, the footer's sentence and its link are three rows of the language's file.
  // One the language has is shown in that language; one it lacks is shown in English, and says so
  // (`lang="en"`), each for itself. The question names the counter in no language.
  test('in another language the question\'s line, the footer\'s sentence and its link are that language\'s where it has them, and say that they are English where not', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS })
    const { page } = told
    for (const language of ['de', 'ja', 'uk', 'tr']) {
      const { other }: { other: Record<string, { Translated: string | null }> } =
        JSON.parse(readFileSync(join(__dirname, '..', 'src', 'assets', 'data', 'i18n', `${language}.json`), 'utf8'))
      const words = (english: string) => other[english].Translated
      /** A text as the page shows it: the language's, or the English one where it has none. */
      const shown = (row: string) => ({ text: words(row) || row, lang: words(row) ? null : 'en' })
      const [heading, counted, more] = [HEADING, FOOTER, WHAT].map(shown)
      await page.goto(`./?lang=${language}`)
      await expect(page.locator('html')).toHaveAttribute('lang', language)
      await expect(question(page).locator('#consent-heading')).toHaveText(heading.text)
      // A line that the language lacks is the English one before the language's file is here too: what says that the
      // page has drawn the language is the mark on it, so the mark is waited for.
      await expect.poll(() => question(page).locator('#consent-heading').getAttribute('lang'), `${language}: the question's line`).toBe(heading.lang)
      await expect(question(page)).not.toContainText('GoatCounter')
      await expect(sentence(page)).toHaveText(counted.text)
      await expect(link(page)).toHaveText(more.text)
      await expect.poll(() => page.locator('footer .counted > *').evaluateAll(all => all.map(part => part.getAttribute('lang'))),
        `${language}: the footer's line`).toEqual([counted.lang, more.lang])
      await expect(page.locator('footer .counted')).toHaveText(`${counted.text} ${more.text}`)
      if (words(HEADING)) expect(words(HEADING), `${language}: the question's line names Google Analytics`).toMatch(/Google/)
      if (words(FOOTER)) expect(words(FOOTER), `${language}: the footer's sentence names the counter`).toContain('GoatCounter')
      // Three languages that had the question in their own words before it was one line have it still.
      if (language !== 'tr') expect([heading.lang, counted.lang, more.lang], `${language}: the three texts are the language's`).toEqual([null, null, null])
    }
    await leave(told)
  })

  test('no page offers a way to look at the counts', async ({ browser, baseURL }) => {
    const told = await counted(browser, baseURL, { views: VIEWS })
    const { page } = told
    await open(told)
    const links = () => page.locator('a[href]').evaluateAll(all => all.map(link => (link as HTMLAnchorElement).href))
    expect((await links()).filter(href => /goatcounter|count\.invalid|zgo\.at/.test(href))).toEqual([])
    await page.goto('birdle')
    await expect(page.locator('app-daily-help dialog')).toBeVisible()
    expect((await links()).filter(href => /goatcounter|count\.invalid|zgo\.at/.test(href))).toEqual([])
    for (const text of await page.locator('.counted').allInnerTexts())
      expect(text).not.toMatch(/dashboard|statistics page|see the (numbers|counts)|public/i)
    await leave(told)
  })

  // The footer's line is short: one row in a wide window. Where it takes two, in a window 720px
  // wide, where the footer's picture stands beside its text, and on a phone, the rows are made
  // alike in length, so that the last is not a word alone.
  test('the footer\'s line is one row in a wide window, and on a narrow one its rows are alike in length', async ({ browser, baseURL, isMobile }) => {
    const told = await counted(browser, baseURL, { consent: 'denied' })
    const { page } = told
    await open(told, './?find=osprey')
    await expect(page.locator('footer .counted')).toHaveText(says(true).line)
    await page.evaluate(() => document.fonts.ready)
    for (const width of isMobile ? [390, 320] : [1280, 1000, 720]) {
      await page.setViewportSize({ width, height: 800 })
      const rows = await page.locator('footer .counted').evaluate(line => {
        // One box for each row of each run of text (the sentence and the link are elements of
        // their own, and a range over the whole line would count each box beside its text's):
        // the boxes that share a top are one row.
        const wide = new Map<number, number>()
        const range = document.createRange()
        const texts = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
        for (let text = texts.nextNode(); text; text = texts.nextNode()) {
          range.selectNodeContents(text)
          for (const box of Array.from(range.getClientRects()))
            wide.set(Math.round(box.top), (wide.get(Math.round(box.top)) ?? 0) + box.width)
        }
        return [...wide.values()].map(Math.round)
      })
      if (width >= 1000) expect(rows.length, `${width}px: rows of the footer's line`).toBe(1)
      expect(rows.length, `${width}px: rows of the footer's line`).toBeLessThanOrEqual(2)
      expect(Math.min(...rows), `${width}px: the shortest of the rows ${rows.join(', ')}px`).toBeGreaterThan(Math.max(...rows) * 0.6)
    }
    await leave(told)
  })

  // Birdle's sentence about the count is two lines of the how-to-play sheet on such a phone. A
  // third line, which a longer sentence was, made the sheet taller than the screen leaves it, and
  // a newcomer found its last sentence cut by the button until the sheet was scrolled.
  test('with its sentence about the count the how-to-play sheet still shows all it says on a phone 390 by 844', async ({ browser, baseURL, isMobile }) => {
    test.skip(!isMobile, 'a phone')
    const told = await counted(browser, baseURL)
    const { page } = told
    await page.goto('birdle')
    const sheet = page.locator('app-daily-help dialog')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('.counted')).toHaveText([BIRDLE, BIRDLE_GOOGLE])
    await page.evaluate(() => document.fonts.ready)
    const inside = () => sheet.locator('.inside').evaluate(room => ({
      holds: room.scrollHeight, shows: room.clientHeight,
      lines: Math.round(room.querySelector('.counted-all').getBoundingClientRect().height
        / parseFloat(getComputedStyle(room.querySelector('.counted-all')).lineHeight)),
    }))
    await expect.poll(async () => (await inside()).lines, 'lines of the sentence about the count').toBe(2)
    const { holds, shows } = await inside()
    expect(holds, `what the sheet holds (${holds}px) is no taller than what it shows (${shows}px)`).toBeLessThanOrEqual(shows)
    // The last sentence ends above the button's row.
    const last = await sheet.locator('.counted').last().boundingBox()
    const button = await sheet.locator('.actions').boundingBox()
    expect(last.y + last.height, 'where the last sentence ends').toBeLessThanOrEqual(button.y)
    await leave(told)
  })
})

// A first visit, with the question unanswered: the question is whole in the window, and its two
// buttons and what stands near it each take a press of their own. As the build ships and with a
// views address, in English and in German, whose words are longer.
test.describe('the question on a first visit', () => {
  const SIZES = [[1280, 800], [1000, 800], [390, 844]] as const

  for (const [width, height] of SIZES)
    for (const views of ['', VIEWS])
      for (const language of ['en', 'de'])
        test(`${width}x${height}, ${views ? 'with a views address' : 'as the build ships'}, ${language}: every control near it takes its press`, async ({ browser, baseURL, isMobile }) => {
          test.skip(isMobile !== (width < 600), 'each size in the project that has its kind of screen')
          const told = await counted(browser, baseURL, { views, more: { viewport: { width, height } } })
          const { page } = told
          await page.goto(language === 'en' ? './' : `./?lang=${language}`)
          await expect(tiles(page).first()).toBeVisible()
          if (language !== 'en') await expect(question(page).locator('#consent-heading')).not.toHaveText(HEADING)
          await page.evaluate(() => document.fonts.ready)

          const { tried, missed } = await pressesMissed(page, 'app-consent .choice, app-site-band nav.doors a')
          expect(tried).toBe((2 + DOORS) * 3)
          expect(missed).toEqual([])
          const box = await page.evaluate(() => {
            const card = document.querySelector('app-consent mat-card').getBoundingClientRect()
            return {
              left: card.left, right: card.right, wide: document.documentElement.clientWidth,
              sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            }
          })
          expect(box.left, 'the question begins inside the window').toBeGreaterThanOrEqual(0)
          expect(box.right, 'the question ends inside the window').toBeLessThanOrEqual(box.wide)
          expect(box.sideways, 'the page does not scroll sideways').toBe(0)

          // The question's ground is one plain colour, and each of its texts is held to it.
          const texts = await paintedTexts(page, { root: 'app-consent', mark: true })
          expect(texts.length, 'the line and the two choices').toBe(3)
          expect(texts.map(text => text.ratio), 'no text of the question stands on a picture').not.toContain(null)
          expect(texts.filter(text => text.ratio < text.line).map(text => `"${text.text}": ${text.ratio.toFixed(2)} to 1 on ${text.ground}`)).toEqual([])
          await leave(told)
        })
})

// A site that counts nothing has the same box with the line it always had, "May we count your
// visit?". The question stands above the list, in the flow, so the list goes up by the room the
// question took when it is answered, at every width.
// (question-leaves.spec.ts holds the same for a site that counts.)
test.describe('with no visits address the question is the same box with the line it always had', () => {
  for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]] as const)
    test(`${width}x${height}: one line and two buttons, every control near it takes its press, and the list goes up by the question's room at the answer`, async ({ browser, baseURL, isMobile }) => {
      test.skip(isMobile !== (width < 600), 'each size in the project that has its kind of screen')
      const told = await counted(browser, baseURL, { visits: '', views: VIEWS, more: { viewport: { width, height } } })
      const { page } = told
      await open(told)
      await expect(page.getByRole('region', { name: OLD_HEADING })).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const box = () => page.evaluate(() => {
        const card = document.querySelector('app-consent mat-card')?.getBoundingClientRect()
        const first = document.querySelector('.card-grid .card-tile').getBoundingClientRect()
        const round = (length: number) => Math.round(length * 10) / 10
        // The room the question takes above the list: its element with the margins it keeps.
        const host = document.querySelector<HTMLElement>('app-search app-consent')
        const margins = host ? parseFloat(getComputedStyle(host).marginTop) + parseFloat(getComputedStyle(host).marginBottom) : 0
        return {
          wide: card ? round(card.width) : null, tall: card ? round(card.height) : null, list: round(first.top + scrollY),
          room: host ? round(host.getBoundingClientRect().height + margins) : 0,
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }
      })
      const before = await box()
      // One row from 850px, and on a phone the line with the two buttons under it or beside it.
      expect(before.tall, 'how tall the question\'s box is').toBeLessThanOrEqual(width >= 850 ? 72 : 120)
      expect(before.wide, 'how wide the question\'s box is').toBeLessThanOrEqual(width - 5)
      expect(before.sideways, 'the page does not scroll sideways').toBe(0)

      const { tried, missed } = await pressesMissed(page, 'app-consent .choice, app-site-band nav.doors a')
      expect(tried).toBe((2 + DOORS) * 3)
      expect(missed).toEqual([])
      // Its three texts are held to the plain ground under them.
      const texts = await paintedTexts(page, { root: 'app-consent', mark: true })
      expect(texts.length, 'the line and the two choices').toBe(3)
      expect(texts.map(text => text.ratio), 'no text of the question stands on a picture').not.toContain(null)
      expect(texts.filter(text => text.ratio < text.line).map(text => `"${text.text}": ${text.ratio.toFixed(2)} to 1 on ${text.ground}`)).toEqual([])

      await question(page).getByRole('button', { name: 'Decline' }).click()
      await expect(question(page)).toHaveCount(0)
      // The question stood above the list, in the flow: the list is higher by the room the question took.
      // The question keeps 5px free above itself and 16px under itself (app.component.scss).
      expect(before.room, 'the room the question took').toBeCloseTo(before.tall + 21, 1)
      await expect.poll(async () => (await box()).list, 'where the list starts once the question has left').toBeCloseTo(before.list - before.room, 0)
      await settled(told)
      expect(told.counts, 'requests to the counter').toEqual([])
      await leave(told)
    })
})

test('Google\'s hosts and the counter\'s are two lists: the pattern for Google names no host of the counter', () => {
  for (const address of [VISITS, VIEWS, SHIPPED_VISITS, SHIPPED_VIEWS, 'https://gc.zgo.at/count.js']) {
    expect(ANALYTICS.test(address), address).toBe(false)
    expect(COUNTER.test(address), address).toBe(true)
  }
  for (const address of ['https://www.googletagmanager.com/gtag/js', 'https://www.google-analytics.com/g/collect', LIVE, 'http://127.0.0.1:4173/wingsearch/'])
    expect(COUNTER.test(address), address).toBe(false)
})
