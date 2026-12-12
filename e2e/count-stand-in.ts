import { Browser, BrowserContext, BrowserContextOptions, Page, Route } from '@playwright/test'
import { STAND_IN, TAG, device } from './analytics-stand-in'
import { CONTROL_NAMES, isCard, isControl, isLanguage, isMember, isMet, isUse, isView } from './count-names'
import { ANALYTICS, COUNTER, expect } from './fixtures'
import { fromOwnServer } from './own-server'

// A stand-in for the counter (GoatCounter), for the tests of the count without cookies.
//
// The site counts only under its published name, so these tests show the build under that name:
// the browser asks for https://navarog.github.io/wingsearch/…, and every such request is answered
// here from the local server that serves the build. The live site is never asked. Requests to a
// count address are answered here too, and written down with everything they carry; a request to
// any other host is refused and listed. No request of a test leaves the machine.
//
// The names of use are kept apart from the rest: the controls a visitor used (`controls()`), the
// screens that were drawn (`views()`), which one of the site's own things it was (`members()`),
// the cards whose pages were drawn (`cards()`) and the language (`languages()`). What a page met
// without a press is a list of its own (`met()`): a plate on a bird's page, an empty list, a file
// that did not arrive. `uses()` is the first five together, as it was before a page said what it
// met, so a test that lists the names of a walk lists what a visitor did and what was drawn for
// it. A test of the visit, of the views address or of a game presses tiles, links and buttons on
// its way, and what it lists (`said()`, `plain()`, `inOrder()`) is what the visit, the pages and
// the game say. What the names of use say is held by count-controls.spec.ts, count-usage.spec.ts
// and count-met.spec.ts, and by every test that ends with `leave()`: no name of use twice
// between two visits, and none at the views address, what a page met among them.
// So none of these lists says where a name of use stands among the rest. One test of
// count-controls.spec.ts reads `arrived` whole for that: a visit, Birdle's line, the language, a
// control's name and a guess, in the order they were made.
//
// The page is handed stand-in count addresses in place of the two lines of the build
// (`<meta name="count-visits">` and `<meta name="count-views">` in src/index.html), so that a test
// can have the views address set or empty, whatever the build has. A test of the build as it ships
// asks for the lines to be left alone (`asBuilt`): the real addresses are then in the page, and
// the requests to them end here like any other.

/** The published site. */
export const LIVE_ORIGIN = 'https://navarog.github.io'
export const LIVE = `${LIVE_ORIGIN}/wingsearch/`

/** Stand-ins for the two count addresses. `.invalid` is a name no server can have. */
export const VISITS = 'https://visits.count.invalid/count'
export const VIEWS = 'https://views.count.invalid/count'
/** The addresses of the real counter: the one the build ships, and the one its views line is for. */
export const SHIPPED_VISITS = 'https://navarog-wingsearch.goatcounter.com/count'
export const SHIPPED_VIEWS = 'https://navarog.goatcounter.com/count'

export { CONTROL_NAMES, COUNTER }

/** A cookie the stand-in counter tries to set with every answer. A browser that kept it would show it. */
export const COUNTER_COOKIE = 'counter-stand-in'

export interface Count {
  /** The address without its query: where the request went. */
  to: string
  url: string
  method: string
  /** The query, by name. */
  fields: Record<string, string>
  /** Every header the browser sent, names in small letters. */
  headers: Record<string, string>
  body: string | null
  /** The service worker made the request (it passes on what the page asks for). */
  fromWorker: boolean
}

export interface Counted {
  page: Page
  context: BrowserContext
  /** Every request to a host of the counter's, in order. */
  counts: Count[]
  /**
   * The address of each of them, in the order the browser made them: written down the moment a
   * request arrives here, before anything of it is read. `counts` holds a request once its headers
   * have been read, so two requests that leave in the same moment can stand there either way round.
   */
  arrived: string[]
  /** Every request to one of Google's hosts, and the hits Google's stand-in tag sent. */
  google: string[]
  hits: URLSearchParams[]
  /** Requests to any other host. They are refused. */
  others: string[]
  /**
   * Requests to the site itself that are not a GET. The site only reads its own files: a count
   * sent to an empty address would be a POST to the page's own.
   */
  written: string[]
  /** Uncaught errors in the page, and what it wrote to the console as an error. */
  errors: string[]
  consoleErrors: string[]
  /** What was counted but for the names of use, as `address field=value …` for each request. */
  said(): string[]
  /** The same from `arrived`: in the order the browser made the requests, also where two left in one moment. */
  inOrder(): string[]
  /** The same without the mark of an automated browser, which every request of a test carries. */
  plain(): string[]
  /** The names of the controls that were counted, in the order the browser made the requests. */
  controls(): string[]
  /** The names of the screens that were drawn, in that order. */
  views(): string[]
  /** Which one of a control's own things it was: the names of members but for the cards' and the language's, in that order. */
  members(): string[]
  /** The cards whose pages were drawn, each by its own name, in that order. */
  cards(): string[]
  /** The languages the site was shown in, by their names, in that order. */
  languages(): string[]
  /** Every name of use, of each of those kinds, in that order. */
  uses(): string[]
  /** What the pages met without a press, in that order: the fixed names of states and the members of their three families. */
  met(): string[]
}

export interface Visit {
  /** The stored answer to the cookie question, if any. */
  consent?: 'granted' | 'denied'
  /** The views address the page is handed. Empty, as the build ships it, unless a test sets it. */
  views?: string
  /** The visits address the page is handed. */
  visits?: string
  /** Leave the two lines of the build as they are: the real visits address, and no views address. */
  asBuilt?: boolean
  /** The address the build is shown under. The published one unless a test says otherwise. */
  shownAt?: string
  /** What the counter does with a request: answer it (200), refuse it, answer with an error, or never answer. */
  counter?: 'answers' | 'refuses' | 'errors' | 'hangs' | 'too-many'
  /** Pages of other sites, by address: what the browser gets when it asks for one. */
  pages?: Record<string, string>
  /** Let the site's service worker register. */
  worker?: boolean
  more?: BrowserContextOptions
}

const line = (name: string, address: string) => `<meta name="${name}" content="${address}">`

/** The page's two count lines, replaced. Throws when the page has none: the build changed. */
export function withAddresses(html: string, visits: string, views: string): string {
  let found = 0
  const out = html
    .replace(/<meta name="count-visits"[^>]*>/, () => { found++; return line('count-visits', visits) })
    .replace(/<meta name="count-views"[^>]*>/, () => { found++; return line('count-views', views) })
  if (found !== 2) throw new Error('the page does not have the two lines that hold the count addresses')
  return out
}

/**
 * A visitor in a browser of their own that sees the build under the published name (or `shownAt`),
 * with the counter and Google answered here. `local` is the address the build is really served at.
 */
export async function counted(browser: Browser, local: string, visit: Visit = {}): Promise<Counted> {
  const { consent, views = '', visits = VISITS, asBuilt = false, shownAt = LIVE, counter = 'answers', pages = {}, worker = false,
    more = {} } = visit
  const shown = new URL(shownAt)
  const served = new URL(local)
  const context = await browser.newContext({ ...device(), serviceWorkers: worker ? 'allow' : 'block', ...more, baseURL: shownAt })
  const told: Counted = {
    page: null, context, counts: [], arrived: [], google: [], hits: [], others: [], written: [], errors: [], consoleErrors: [],
    said: () => told.counts.filter(({ fields }) => !isUse(fields.p))
      .map(({ to, fields }) => [to, ...Object.entries(fields).map(([name, value]) => `${name}=${value}`)].join(' ')),
    inOrder: () => told.arrived.map(address => new URL(address)).filter(url => !isUse(url.searchParams.get('p')))
      .map(url => [url.origin + url.pathname, ...[...url.searchParams].map(([name, value]) => `${name}=${value}`)].join(' ')),
    plain: () => told.said().map(count => count.replace(/ b=153$/, '')),
    controls: () => named().filter(isControl),
    views: () => named().filter(isView),
    members: () => named().filter(name => isMember(name) && !isCard(name) && !isLanguage(name) && !isMet(name)),
    cards: () => named().filter(isCard),
    languages: () => named().filter(isLanguage),
    uses: () => named().filter(name => isUse(name) && !isMet(name)),
    met: () => named().filter(isMet),
  }
  /** The name of every request, in the order the browser made them. */
  const named = () => told.arrived.map(address => new URL(address).searchParams.get('p'))
  if (consent) await context.addCookies([{ name: 'consent', value: consent, url: shownAt }])

  const count = async (route: Route) => {
    const request = route.request()
    const url = new URL(request.url())
    told.arrived.push(request.url())
    told.counts.push({
      to: url.origin + url.pathname, url: request.url(), method: request.method(),
      fields: Object.fromEntries(url.searchParams), headers: await request.allHeaders(), body: request.postData(),
      fromWorker: !!request.serviceWorker(),
    })
    if (counter === 'refuses') return route.abort('connectionrefused')
    if (counter === 'errors') return route.fulfill({ status: 500, body: '' })
    if (counter === 'too-many') return route.fulfill({ status: 429, headers: { 'Retry-After': '1' }, body: '' })
    if (counter === 'hangs') return
    // As the counter answers, and with a cookie of the stand-in's own: no cookie may come of it.
    return route.fulfill({
      status: 200, body: '',
      headers: { 'Set-Cookie': `${COUNTER_COOKIE}=1; Path=/; Max-Age=3600; Secure; SameSite=None`, 'Access-Control-Allow-Origin': '*' },
    })
  }

  await context.route(() => true, async route => {
    const address = route.request().url()
    if (!/^(https?|wss?):/.test(address)) return route.fallback()
    const url = new URL(address)
    if (COUNTER.test(address)) return count(route)
    if (ANALYTICS.test(address)) {
      told.google.push(address)
      if (address === TAG) return route.fulfill({ contentType: 'text/javascript', body: STAND_IN })
      if (address.startsWith('https://www.google-analytics.com/g/collect?')) {
        told.hits.push(url.searchParams)
        return route.fulfill({ status: 204, body: '' })
      }
      return route.abort('blockedbyclient')
    }
    const made = pages[url.origin + url.pathname]
    if (made !== undefined) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: made })
    // The site's own files, from the local server that serves the build.
    if (url.origin === shown.origin && url.pathname.startsWith(shown.pathname.replace(/\/$/, ''))) {
      if (route.request().method() !== 'GET') told.written.push(`${route.request().method()} ${address}`)
      const response = await fromOwnServer(route, { url: served.origin + url.pathname + url.search, maxRedirects: 0 })
      if (!response) return
      const html = !asBuilt && (response.headers()['content-type'] || '').startsWith('text/html')
      return route.fulfill({ response, ...(html ? { body: withAddresses(await response.text(), visits, views) } : {}) })
    }
    told.others.push(address)
    return route.abort('blockedbyclient')
  })

  told.page = await context.newPage()
  told.page.on('pageerror', error => told.errors.push(error.message))
  told.page.on('console', message => {
    if (message.type() === 'error') told.consoleErrors.push(message.text())
  })
  return told
}

/**
 * What is wrong with the names of use among a visit's requests, in the order the browser made
 * them. A name of use (a control's, a screen's, a member's) is an event at the visits address
 * with nothing beside it, and it is sent once for a page that is loaded: every page load begins
 * with the visit (the path `/`), so no name stands twice between two visits. A test with two
 * tabs open at once mixes their requests. One has two (count-usage.spec.ts, a name of the row of
 * the part about the bird opened in a tab of its own): there the first tab says two names after
 * the second is open, which stand before the second tab's visit or after it, and neither is a
 * name the second tab's page load says.
 */
export function controlFaults(arrived: string[], visits: string[]): string[] {
  const faults: string[] = []
  let since = new Set<string>()
  for (const address of arrived) {
    const url = new URL(address)
    const name = url.searchParams.get('p')
    if (name === '/') since = new Set()
    if (!isUse(name)) continue
    if (!visits.includes(url.origin + url.pathname)) faults.push(`${name} was sent to ${url.origin + url.pathname}, which is not the visits address`)
    const fields = [...url.searchParams.keys()].filter(field => field !== 'b').join(',')
    if (fields !== 'p,e' || url.searchParams.get('e') !== 'true') faults.push(`${name} was sent with the fields ${fields}: ${url.search}`)
    if (since.has(name)) faults.push(`${name} was sent twice after one page load`)
    since.add(name)
  }
  return faults
}

/** The end of a visit: nothing went wrong in the page, and it asked no host but the site, the counter and Google. */
export async function leave(told: Counted) {
  expect(told.errors, 'uncaught errors in the page').toEqual([])
  expect(told.others, 'requests to a host that is neither the site, the counter nor Google').toEqual([])
  expect(told.written, 'requests to the site itself that are not a GET').toEqual([])
  expect(controlFaults(told.arrived, [VISITS, SHIPPED_VISITS]), 'the names of use among what was counted').toEqual([])
  // A file of the site can still be on its way through the handler above when the test is done
  // (the worker's, or a font's). Closing the context then ends its answer under the handler, which
  // would throw ("Fetch response has been disposed") and fail a test that has passed. The routes
  // are taken off first, and what is in flight is let go.
  await told.context.unrouteAll({ behavior: 'ignoreErrors' })
  await told.context.close()
}

/** What a browser keeps for a site, by name: every cookie of every host, and every store a page can write. */
export async function kept(told: Counted) {
  const cookies = (await told.context.cookies()).map(cookie => `${cookie.name}=${cookie.value} (${cookie.domain}${cookie.path})`).sort()
  const stores = await told.page.evaluate(async () => ({
    documentCookie: document.cookie,
    localStorage: Object.keys(localStorage).sort(),
    sessionStorage: Object.keys(sessionStorage).sort(),
    indexedDB: (await indexedDB.databases()).map(database => database.name).sort(),
    caches: (await caches.keys()).sort(),
    workers: (await navigator.serviceWorker.getRegistrations()).map(registration => registration.scope).sort(),
  }))
  return { cookies, ...stores }
}

/** What a visitor who has kept nothing has: no cookie on any host and nothing in any store. */
export const NOTHING = { cookies: [], documentCookie: '', localStorage: [], sessionStorage: [], indexedDB: [], caches: [], workers: [] }
