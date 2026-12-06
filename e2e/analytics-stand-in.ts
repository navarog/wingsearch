import { Browser, BrowserContext, BrowserContextOptions, Page } from '@playwright/test'
import { test, expect, ANALYTICS, COUNTER } from './fixtures'

// A stand-in for Google's tag, for the tests of what Analytics is told. The analytics hosts are
// answered here, by a script that reports the address the way the real tag was measured to (the
// page address it was given, or else the address bar with its query string) and the page the
// visitor came from likewise (the one it was given, or else the browser's), so nothing reaches
// Google.

/** The screen and input of the project the test runs in, for a browser profile the test opens itself. */
export const device = () => {
  const { viewport, deviceScaleFactor, isMobile, hasTouch } = test.info().project.use
  return { viewport, deviceScaleFactor, isMobile, hasTouch, serviceWorkers: 'block' as const }
}

export const TAG = 'https://www.googletagmanager.com/gtag/js?id=G-G2MRDF5R18'

// Runs in the page in place of gtag.js, and learns of the page in each way Google's tag can:
// - It takes the commands the site queued and queues from then on, and sends a hit for every
//   page view and event, with the page address and the referrer it was given, or else the ones
//   it reads itself. An event's own parameters go into the hit the way the tag writes them:
//   `ep.<name>` for a text and `epn.<name>` for a number.
// - As the tag does for a property with "Site search" switched on, it looks in the address bar
//   itself when it starts, whatever page address it was given, for the names Google reads as a
//   search, and reports what it finds as a search term.
// - As the tag does for a property that counts changes of the address as page views, it
//   remembers the address bar when it starts, wraps the two history functions, and listens for
//   Back and Forward and for a change of the fragment, in the plain way the tag listens. After
//   a wrapped call and on each of those events it reports a page view of the address bar as it
//   is then, with the address it knew before as the page the visitor came from.
// - As the tag can, it reports a page view when the browser shows the page again from its
//   back/forward cache: the address bar, and the referrer as the browser has it.
// Each hit of the last two kinds says in `ep.heard` how the stand-in heard of the change. Its hits
// name a property that does not exist, so one that got past the route below would count nowhere.
export const STAND_IN = `(() => {
  const given = {}
  const send = (name, extra, address, cameFrom) => {
    if (address === undefined) address = 'page_location' in given ? given.page_location
      : location.protocol + '//' + location.hostname + location.pathname + location.search
    if (cameFrom === undefined) cameFrom = 'page_referrer' in given ? given.page_referrer : document.referrer
    const hit = new URLSearchParams({ v: '2', tid: 'G-STANDIN000', en: name, dl: address, dr: cameFrom, dt: document.title,
      ul: given.site_language || '', ...extra })
    fetch('https://www.google-analytics.com/g/collect?' + hit, { method: 'POST', mode: 'no-cors', keepalive: true }).catch(() => {})
  }
  const run = command => {
    const [what, first, second] = Array.from(command)
    if (what === 'set' && typeof first === 'string') given[first] = second
    else if (what === 'set') Object.assign(given, first)
    else if (what === 'config') {
      send('page_view', {})
      const inAddressBar = new URLSearchParams(location.search)
      const name = ['q', 's', 'search', 'query', 'keyword'].find(name => inAddressBar.get(name))
      if (name) send('view_search_results', { 'ep.search_term': inAddressBar.get(name) })
    }
    else if (what === 'event') {
      const { event_category: category = '', event_label: label = '', ...others } = second || {}
      const more = {}
      for (const [name, value] of Object.entries(others)) more[(typeof value === 'number' ? 'epn.' : 'ep.') + name] = String(value)
      send(first, { 'ep.category': category, 'ep.label': label, ...more })
    }
  }
  const queue = window.dataLayer = window.dataLayer || []
  queue.forEach(run)
  const push = queue.push.bind(queue)
  queue.push = (...commands) => { commands.forEach(run); return push(...commands) }
  let known = location.href
  const moved = how => {
    const now = location.href
    send('page_view', { 'ep.heard': how }, now, known)
    known = now
  }
  for (const method of ['pushState', 'replaceState']) {
    const original = history[method]
    history[method] = function () {
      original.apply(this, arguments)
      moved(method)
    }
  }
  window.addEventListener('popstate', () => moved('popstate'))
  window.addEventListener('hashchange', () => moved('hashchange'))
  window.addEventListener('pageshow', event => {
    if (event.persisted) send('page_view', { 'ep.heard': 'bfcache' }, location.href, document.referrer)
  })
})()`

export interface Told {
  /** Every request the page attempted to an analytics host. */
  attempts: string[]
  /** The Referer header of each of them. */
  referrers: string[]
  /** The hits the stand-in sent, as their parameters. */
  hits: URLSearchParams[]
  /**
   * Every request to a host of the counter's. They are refused like any request to another host,
   * and there must be none: the count without cookies is sent from the published site alone
   * (count.spec.ts shows the build under that name).
   */
  counted: string[]
  /** Uncaught errors in the page. */
  errors: string[]
  page: Page
  context: BrowserContext
}

/**
 * A visitor in a browser of their own, whose requests to the analytics hosts are answered here.
 * `more` is anything else about that browser, such as its time zone.
 */
export async function visitor(
  browser: Browser, baseURL: string, consent?: 'granted' | 'denied', more: BrowserContextOptions = {},
): Promise<Told> {
  const context = await browser.newContext({ ...device(), ...more, baseURL })
  const told: Told = { attempts: [], referrers: [], hits: [], counted: [], errors: [], page: null, context }
  if (consent) await context.addCookies([{ name: 'consent', value: consent, url: baseURL }])
  await context.route(url => !url.href.startsWith(new URL(baseURL).origin), route => {
    const url = route.request().url()
    if (!ANALYTICS.test(url)) {
      if (COUNTER.test(url)) told.counted.push(url)
      return route.abort('blockedbyclient')
    }
    told.attempts.push(url)
    told.referrers.push(route.request().headers().referer || '')
    if (url === TAG) return route.fulfill({ contentType: 'text/javascript', body: STAND_IN })
    if (url.startsWith('https://www.google-analytics.com/g/collect?')) {
      told.hits.push(new URL(url).searchParams)
      return route.fulfill({ status: 204, body: '' })
    }
    return route.abort('blockedbyclient')
  })
  told.page = await context.newPage()
  told.page.on('pageerror', error => told.errors.push(error.message))
  return told
}

/** The end of a visit: nothing went wrong in the page meanwhile. */
export async function leave(told: Told) {
  expect(told.errors, 'uncaught errors in the page').toEqual([])
  expect(told.counted, 'requests to the counter from a build that is not the published site').toEqual([])
  await told.context.close()
}

export const events = (told: Told) => told.hits.map(hit => hit.get('en'))

/** The changes of the address the stand-in heard of by itself: how it heard, and the address it then read. */
export const heard = (hits: URLSearchParams[]) =>
  hits.filter(hit => hit.get('ep.heard')).map(hit => `${hit.get('ep.heard')} ${hit.get('dl')}`)
