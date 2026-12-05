import { DOCUMENT } from '@angular/common'
import { Injectable, InjectionToken, inject, signal } from '@angular/core'
import { CookiesService } from './cookies.service'
import { searchWithoutView } from './store/view-address'

/** The GA4 property's measurement id. The page used to load the Universal Analytics id
 * `UA-177825186-1`, which reached this property only through a connected-site tag. */
export const GA_MEASUREMENT_ID = 'G-G2MRDF5R18'
export const GTAG_URL = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`

export const CONSENT_COOKIE = 'consent'
const CONSENT_DAYS = 180

/** What a visitor answered the banner. `null` means they have not been asked yet, or were only
 * ever shown the old banner. */
export type ConsentChoice = 'granted' | 'denied' | null

/**
 * Adds the gtag.js script to the page. A token so that specs can replace it: a spec that
 * appended the real script would make the test browser fetch it from Google.
 */
export const GTAG_LOADER = new InjectionToken<(src: string) => void>('GTAG_LOADER', {
  providedIn: 'root',
  factory: () => {
    const document = inject(DOCUMENT)
    return (src: string) => {
      const script = document.createElement('script')
      script.async = true
      script.src = src
      document.head.appendChild(script)
    }
  },
})

/**
 * Google Analytics, and the visitor's decision about it. Nothing is requested from Google and
 * nothing is queued for it until the visitor accepts: before that, every method is a no-op.
 */
@Injectable({
  providedIn: 'root'
})
export class AnalyticsService {
  private cookies = inject(CookiesService)
  private document = inject(DOCUMENT)
  private loadScript = inject(GTAG_LOADER)

  /** Kept in memory as well as in the cookie, so a choice holds for the rest of the visit when
   * the browser refuses to store cookies. */
  private choice: ConsentChoice = null
  private loaded = false
  private language = 'en'
  /** The page address Analytics was last given; null while it reads the address bar itself. */
  private pageLocation: string | null = null

  /**
   * Whether events are being sent: the visitor has accepted. A signal, so that a page which counts
   * its own showing (the daily puzzle) can do so from the moment the visitor accepts on it.
   */
  readonly counting = signal(false)

  /** Reads the stored choice, and starts analytics if the visitor accepted on an earlier visit. */
  start(language: string) {
    this.language = language || 'en'
    this.choice = this.storedChoice()
    if (this.choice === 'granted')
      this.load()
  }

  private get active(): boolean {
    return this.loaded && this.choice === 'granted'
  }

  get consent(): ConsentChoice {
    return this.choice
  }

  accept() {
    this.remember('granted')
    this.load()
  }

  decline() {
    this.remember('denied')
    // Accepted earlier in this visit: gtag.js is already on the page, and this flag is how
    // Google documents switching it off without a reload.
    this.window()[`ga-disable-${GA_MEASUREMENT_ID}`] = true
    this.deleteAnalyticsCookies()
    this.counting.set(false)
  }

  setLanguage(language: string) {
    this.language = language || 'en'
    if (this.active)
      this.gtag('set', { site_language: this.language })
  }

  sendEvent(eventName: string, metaData = {}) {
    if (!this.active)
      return
    this.pageAddress()
    this.gtag('event', eventName, metaData)
  }

  /**
   * Keeps the view out of what Analytics is told. The tag reads the address bar for every hit it
   * sends, query string included, and since the view (search text, filters) is kept there, it would
   * report what each visitor searched for. So once the address holds anything of the view, the tag
   * is given the page address to use instead: the same address without the view's parameters, which
   * is what the address was before the view was kept in it. Any other parameter, such as a campaign
   * tag on a link, stays.
   *
   * `search` is the query string the address has, or is about to get. While the address has never
   * held anything of the view nothing is pushed, so a visit that filters nothing sends exactly the
   * commands it always did. The value is built the way the tag builds its own: no port, no fragment.
   */
  pageAddress(search: string = this.document.location.search) {
    if (!this.active)
      return
    const own = searchWithoutView(search)
    if (this.pageLocation === null && own === search)
      return
    const { protocol, hostname, pathname } = this.document.location
    const address = `${protocol}//${hostname}${pathname}${own}`
    if (address === this.pageLocation)
      return
    this.pageLocation = address
    this.gtag('set', 'page_location', address)
  }

  /**
   * The same for the page the visitor came from. A browser gives a page the whole address of the
   * page of the same site that led to it, and the tag sends that with the page view. So a card
   * opened in a new tab from a filtered list (a ruling's link to one of its cards), and every reload
   * of that tab, would report the list's view. When the referrer is an address of this site with
   * anything of the view in it, the tag is given the referrer without it: what the tag would have
   * read before the view was kept in the address. Any other referrer is left to the tag, and then
   * nothing is pushed.
   */
  private pageReferrer() {
    const withoutView = this.referrerWithoutView()
    if (withoutView !== null)
      this.gtag('set', 'page_referrer', withoutView)
  }

  /**
   * Whether the page the visitor came from is an address of this site with anything of the view in
   * it. A script reads that address from the browser whatever it is given here, so where a script
   * would report it by itself (a page shown again from the back/forward cache), ViewAddressService
   * asks.
   */
  cameFromView(): boolean {
    return this.referrerWithoutView() !== null
  }

  /** The referrer without the view, when it is an address of this site that holds one; null otherwise. */
  private referrerWithoutView(): string | null {
    let from: URL
    try {
      from = new URL(this.document.referrer)
    } catch {
      return null
    }
    const own = searchWithoutView(from.search)
    if (from.origin !== this.document.location.origin || !from.pathname.startsWith(this.basePath()) || own === from.search)
      return null
    return `${from.origin}${from.pathname}${own}`
  }

  /**
   * `'granted'` or `'denied'` from this banner. The old banner stored `'1'` from a single
   * "I understand" button, which told the visitor analytics was on and offered no way to say
   * no; that is not taken as a yes, so those visitors are asked once more. Their stored
   * preferences are kept either way (CookiesService.hasConsent still accepts `'1'`).
   */
  private storedChoice(): ConsentChoice {
    const answer = this.cookies.getCookies(CONSENT_COOKIE).find(v => v === 'granted' || v === 'denied')
    return (answer as ConsentChoice) ?? null
  }

  private remember(choice: 'granted' | 'denied') {
    this.choice = choice
    // On the app's base path rather than the current page's directory, so a choice made on a
    // /card/<id> page is the same choice on the front page.
    this.cookies.setCookie(CONSENT_COOKIE, choice, CONSENT_DAYS, true, this.basePath())
  }

  private load() {
    const w = this.window()
    w[`ga-disable-${GA_MEASUREMENT_ID}`] = false
    if (this.loaded) {
      // Accepted again after a Decline in the same visit: the address may have changed meanwhile.
      this.pageAddress()
      this.counting.set(true)
      return
    }
    this.loaded = true

    w.dataLayer = w.dataLayer || []
    this.gtag('js', new Date())
    this.gtag('set', { site_language: this.language })
    // Before `config`, which sends the page view.
    this.pageAddress()
    this.pageReferrer()
    this.gtag('config', GA_MEASUREMENT_ID)
    this.loadScript(GTAG_URL)
    this.counting.set(true)
  }

  /**
   * Google's snippet, exactly: gtag.js only runs a dataLayer entry as a command when it is an
   * `arguments` object. A plain array is read as a call to a method named by its first element,
   * so `dataLayer.push(['event', ...])` is silently dropped.
   */
  private gtag(..._args: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    this.window().dataLayer.push(arguments)
  }

  /** `_ga`, `_ga_<id>`, and the Universal Analytics `_gid` / `_gat*` an older visit may have left. */
  private deleteAnalyticsCookies() {
    const host = this.document.location?.hostname || ''
    const names = new Set(this.readCookieNames().filter(n => /^_ga($|_)|^_gid$|^_gat/.test(n)))
    for (const name of names)
      for (const domain of ['', host, `.${host}`])
        this.cookies.setCookie(name, '', -1, true, '/', domain)
  }

  private readCookieNames(): string[] {
    try {
      return this.document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(Boolean)
    } catch {
      return []
    }
  }

  private basePath(): string {
    try {
      return new URL('.', this.document.baseURI).pathname
    } catch {
      return '/'
    }
  }

  private window(): any {
    return this.document.defaultView
  }
}
