import { TestBed } from '@angular/core/testing'
import { AnalyticsService, CONSENT_COOKIE, GA_MEASUREMENT_ID, GTAG_LOADER, GTAG_URL } from './analytics.service'
import { CookiesService } from './cookies.service'

// These run against the test browser's real document.cookie, so "the choice persists" is checked
// the way a returning visitor would exercise it: a fresh service reading what the last one wrote.
// The script loader is always a spy -- the real one would fetch gtag.js from Google.
describe('AnalyticsService', () => {
  const win = window as any
  const DISABLE = `ga-disable-${GA_MEASUREMENT_ID}`
  let loader: jasmine.Spy
  let cookies: CookiesService

  const expire = (name: string, extra = '') =>
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${extra}`

  function clearCookies() {
    for (const name of document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(Boolean))
      expire(name)
  }

  /** A new service, as on the next page load: nothing in memory, only the cookies. */
  function freshService(): AnalyticsService {
    return TestBed.runInInjectionContext(() => new AnalyticsService())
  }

  /** The dataLayer entries gtag.js would run as commands, as plain arrays. */
  function commands(): unknown[][] {
    return (win.dataLayer || [])
      .filter(e => Object.prototype.toString.call(e) === '[object Arguments]')
      .map(e => Array.from(e))
  }

  beforeEach(() => {
    clearCookies()
    delete win.dataLayer
    delete win[DISABLE]
    loader = jasmine.createSpy('gtag loader')

    TestBed.configureTestingModule({
      providers: [CookiesService, { provide: GTAG_LOADER, useValue: loader }],
    })
    cookies = TestBed.inject(CookiesService)
  })

  afterEach(() => {
    clearCookies()
    delete win.dataLayer
    delete win[DISABLE]
  })

  describe('a first visit', () => {
    it('requests nothing from Google and queues nothing for it', () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.sendEvent('Scroll cards', { event_category: 'engagement' })
      analytics.setLanguage('de')

      expect(analytics.consent).toBeNull()
      expect(loader).not.toHaveBeenCalled()
      expect(win.dataLayer).toBeUndefined()
      expect(document.cookie).not.toContain(CONSENT_COOKIE)
    })
  })

  describe('accepting', () => {
    it('loads the GA4 tag once, with the standard gtag commands', () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('de')
      analytics.accept()
      analytics.accept()

      expect(loader).toHaveBeenCalledOnceWith(GTAG_URL)
      expect(GTAG_URL).toBe('https://www.googletagmanager.com/gtag/js?id=G-G2MRDF5R18')
      const cmds = commands()
      expect(cmds.map(c => c[0])).toEqual(['js', 'set', 'config'])
      expect(cmds[1]).toEqual(['set', { site_language: 'de' }])
      expect(cmds[2]).toEqual(['config', 'G-G2MRDF5R18'])
      expect(JSON.stringify(cmds)).not.toContain('UA-')
    })

    it('pushes `arguments` objects, which are the only entries gtag.js runs as commands', () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()

      // gtag.js reads a plain array as a call to the method its first element names, so an
      // array here would be dropped without a word. Every entry has to be an `arguments` object.
      expect(win.dataLayer.length).toBe(3)
      expect(commands().length).toBe(3)
    })

    it('sends events and language changes from then on', () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.sendEvent('Before', {})
      analytics.accept()
      analytics.sendEvent('Scroll cards', { event_category: 'engagement' })
      analytics.setLanguage('fr')

      const cmds = commands()
      expect(cmds.find(c => c[1] === 'Before')).toBeUndefined()
      expect(cmds).toContain(['event', 'Scroll cards', { event_category: 'engagement' }])
      expect(cmds[cmds.length - 1]).toEqual(['set', { site_language: 'fr' }])
    })

    it('is remembered: the next visit loads the tag without asking', () => {
      TestBed.inject(AnalyticsService).accept()
      expect(cookies.getCookies(CONSENT_COOKIE)).toEqual(['granted'])
      loader.calls.reset()
      delete win.dataLayer

      const next = freshService()
      next.start('en')

      expect(next.consent).toBe('granted')
      expect(loader).toHaveBeenCalledOnceWith(GTAG_URL)
    })
  })

  describe('declining', () => {
    it('never loads the tag, and is remembered', () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.decline()
      analytics.sendEvent('Scroll cards', {})

      expect(loader).not.toHaveBeenCalled()
      expect(win.dataLayer).toBeUndefined()
      expect(cookies.getCookies(CONSENT_COOKIE)).toEqual(['denied'])

      const next = freshService()
      next.start('en')
      next.sendEvent('Scroll cards', {})

      expect(next.consent).toBe('denied')
      expect(loader).not.toHaveBeenCalled()
      expect(win.dataLayer).toBeUndefined()
    })

    it('after accepting switches gtag off, stops events and removes the analytics cookies', () => {
      document.cookie = '_ga=GA1.1.1.1; path=/'
      document.cookie = `_ga_${GA_MEASUREMENT_ID.slice(2)}=GS1.1.1; path=/`
      document.cookie = '_gid=GA1.1.1.1; path=/'
      document.cookie = 'language=de; path=/'
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      const before = win.dataLayer.length

      analytics.decline()
      analytics.sendEvent('Scroll cards', {})

      expect(win[DISABLE]).toBe(true)
      expect(win.dataLayer.length).toBe(before)
      expect(document.cookie).not.toMatch(/(^|; )_g/)
      expect(cookies.getCookie('language')).toBe('de')
      expect(cookies.getCookies(CONSENT_COOKIE)).toEqual(['denied'])
    })

    it('then accepting again in the same visit switches gtag back on without a second script', () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      analytics.decline()
      analytics.accept()

      expect(win[DISABLE]).toBe(false)
      expect(loader).toHaveBeenCalledTimes(1)
    })
  })

  describe('cookies from the old one-button banner', () => {
    it('`consent=1` is not taken as a yes: the visitor is asked again and nothing loads', () => {
      document.cookie = 'consent=1; path=/'
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')

      expect(analytics.consent).toBeNull()
      expect(loader).not.toHaveBeenCalled()
      expect(win.dataLayer).toBeUndefined()
    })

    it('`consent=1` still lets preferences be remembered', () => {
      document.cookie = 'consent=1; path=/'

      expect(cookies.hasConsent()).toBe(true)
    })

    it('a new answer wins over an old `1` still stored under another path', () => {
      // The old banner wrote without a path, so a `1` from a card page sits under /card and is
      // listed before the base-path cookie on that page. The real answer must still be found.
      spyOn(cookies, 'getCookies').and.returnValue(['1', 'granted'])
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')

      expect(analytics.consent).toBe('granted')
      expect(loader).toHaveBeenCalledTimes(1)
    })
  })

  describe('when the browser refuses cookies', () => {
    beforeEach(() => {
      spyOn(cookies, 'getCookies').and.returnValue([])
      spyOn(cookies, 'setCookie')
    })

    it('shows the banner on every visit, since nothing can be remembered', () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')

      expect(analytics.consent).toBeNull()
    })

    it('still honours the answer for the rest of the visit', () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.decline()

      expect(analytics.consent).toBe('denied')
      expect(loader).not.toHaveBeenCalled()

      analytics.accept()
      expect(analytics.consent).toBe('granted')
      expect(loader).toHaveBeenCalledTimes(1)
    })
  })

  describe('preferences', () => {
    it('are not stored before the banner is answered, and are after either answer', () => {
      cookies.setCookie('language', 'de', 1, false, '/')
      expect(cookies.getCookie('language')).toBe('')

      TestBed.inject(AnalyticsService).decline()
      cookies.setCookie('language', 'de', 1, false, '/')
      expect(cookies.getCookie('language')).toBe('de')
    })
  })
})
