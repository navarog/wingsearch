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

  // The view (search text, filters) is kept in the address, and the tag reports the address with
  // every hit. These run against the test page's real address, put back afterwards.
  describe('the page address', () => {
    const opened = location.pathname + location.search
    const openAt = (search: string) => history.replaceState(history.state, '', location.pathname + search)
    const page = `${location.protocol}//${location.hostname}${location.pathname}`
    const pageLocations = () => commands().filter(c => c[0] === 'set' && c[1] === 'page_location').map(c => c[2])

    afterEach(() => history.replaceState(history.state, '', opened))

    it('is left to the tag on a visit that never filters: the commands are the ones it always sent', () => {
      openAt('')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      analytics.pageAddress()
      analytics.sendEvent('Scroll cards', { event_category: 'engagement' })

      expect(commands().map(c => c[0])).toEqual(['js', 'set', 'config', 'event'])
      expect(pageLocations()).toEqual([])
    })

    it('is left to the tag for a link with a campaign tag and no view', () => {
      openAt('?utm_source=newsletter')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      analytics.sendEvent('Scroll cards', {})

      expect(pageLocations()).toEqual([])
    })

    it('is given without the view when the page was opened with one, before the page view is sent', () => {
      openAt('?find=heron&nest=bowl,cavity&eggs=2-4&lang=de')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()

      const cmds = commands()
      expect(cmds.map(c => c[0])).toEqual(['js', 'set', 'set', 'config'])
      expect(cmds[2]).toEqual(['set', 'page_location', page])
      expect(JSON.stringify(cmds)).not.toContain('heron')
    })

    // The rules question page keeps its question in the address as the list keeps the view.
    it('is given without the question of the rules question page, before the page view is sent', () => {
      openAt('?ask=Can%20I%20look%20through%20the%20discard%20pile%3F')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      analytics.pageAddress('?ask=Does%20a%20star%20nest%20count%3F')
      analytics.sendEvent('Ruling source', { event_category: 'engagement' })

      const cmds = commands()
      expect(cmds.map(c => c[0])).toEqual(['js', 'set', 'set', 'config', 'event'])
      expect(cmds[2]).toEqual(['set', 'page_location', page])
      expect(JSON.stringify(cmds)).not.toMatch(/ask=|discard|star|nest/)
    })

    it('is built the way the tag builds its own: no port, no fragment', () => {
      openAt('?fanart=on#rulings')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()

      expect(location.port).not.toBe('')
      expect(pageLocations()).toEqual([`${location.protocol}//${location.hostname}${location.pathname}`])
    })

    // A removed chip (`plain`) is words of the visitor's search, like `find`.
    it('is without the chips a visitor removed from a sentence', () => {
      openAt('?find=cheap%20wetland%20birds&plain=wetland&utm_source=x')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      analytics.sendEvent('Bird detail', { event_category: 'engagement' })

      expect(pageLocations()).toEqual([`${page}?utm_source=x`])
      expect(JSON.stringify(commands())).not.toMatch(/cheap|wetland|plain/)
    })

    it('keeps the parameters that are not the view\'s, as they are written', () => {
      openAt('?utm_source=news+letter&find=heron&utm_medium=e%2Dmail')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()

      expect(pageLocations()).toEqual([`${page}?utm_source=news+letter&utm_medium=e%2Dmail`])
    })

    it('is given as soon as the address is about to hold the view, and only when it changes', () => {
      openAt('')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      analytics.pageAddress('?fanart=on')
      analytics.pageAddress('?fanart=on&nest=bowl')
      analytics.pageAddress('?find=h&fanart=on&nest=bowl')

      expect(pageLocations()).toEqual([page])
    })

    it('is given before every event, so an event never reports the view', () => {
      openAt('')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      // The address changed with nobody telling the service.
      openAt('?find=heron')
      analytics.sendEvent('Bird detail', { event_category: 'engagement' })

      const cmds = commands()
      expect(cmds.slice(-2)).toEqual([
        ['set', 'page_location', page],
        ['event', 'Bird detail', { event_category: 'engagement' }],
      ])
      expect(JSON.stringify(cmds)).not.toContain('heron')
    })

    it('stays given for the rest of the visit, and follows the address', () => {
      openAt('?fanart=on')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      openAt('')
      analytics.pageAddress()
      openAt('?utm_source=x')
      analytics.pageAddress()
      analytics.sendEvent('Scroll cards', {})

      expect(pageLocations()).toEqual([page, `${page}?utm_source=x`])
    })

    it('is not given to anyone before an answer, or after Decline', () => {
      openAt('?find=heron')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.pageAddress()
      analytics.pageAddress('?find=heron&fanart=on')

      expect(win.dataLayer).toBeUndefined()

      analytics.decline()
      analytics.pageAddress()
      analytics.sendEvent('Scroll cards', {})

      expect(win.dataLayer).toBeUndefined()
    })

    it('is given on accepting again after a Decline, during which the address took a view', () => {
      openAt('')
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      analytics.decline()
      openAt('?find=heron')
      analytics.pageAddress()
      expect(pageLocations()).toEqual([])

      analytics.accept()

      expect(pageLocations()).toEqual([page])
    })
  })

  // A browser gives a page the whole address of the page of the same site that led to it, and the
  // tag sends that with the page view: a card opened in a new tab from a filtered list would report
  // the list's view. These put an address where the test page's own referrer is read.
  describe('the page the visitor came from', () => {
    const site = location.origin
    const cameFrom = (address: string) => Object.defineProperty(document, 'referrer', { configurable: true, get: () => address })
    const referrers = () => commands().filter(c => c[0] === 'set' && c[1] === 'page_referrer').map(c => c[2])
    const accept = () => {
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      analytics.accept()
      return analytics
    }

    afterEach(() => {
      delete (document as any).referrer
      document.querySelector('base[data-spec]')?.remove()
    })

    it('is given without the view when it is a page of this site that held one, before the page view is sent', () => {
      cameFrom(`${site}/?find=tuck&rulings=on`)
      accept()

      const cmds = commands()
      expect(cmds.map(c => c[0])).toEqual(['js', 'set', 'set', 'config'])
      expect(cmds[2]).toEqual(['set', 'page_referrer', `${site}/`])
      expect(JSON.stringify(cmds)).not.toContain('tuck')
    })

    // A result's card opened in a new tab: the page it came from is the question's address.
    it('is given without the question when it is the rules question page', () => {
      cameFrom(`${site}/rulings?ask=Can%20I%20look%20through%20the%20discard%20pile%3F`)
      accept()

      expect(referrers()).toEqual([`${site}/rulings`])
      expect(JSON.stringify(commands())).not.toMatch(/ask=|discard/)
    })

    it('keeps its path and the parameters that are not the view\'s, as they are written', () => {
      cameFrom(`${site}/card/270?utm_source=news+letter&find=moorhen&rulings=on`)
      accept()

      expect(referrers()).toEqual([`${site}/card/270?utm_source=news+letter`])
    })

    it('is given once: the page a visitor came from does not change while they stay', () => {
      cameFrom(`${site}/?nest=bowl`)
      const analytics = accept()
      analytics.sendEvent('Scroll cards', {})
      analytics.decline()
      analytics.accept()
      analytics.sendEvent('Scroll cards', {})

      expect(referrers()).toEqual([`${site}/`])
    })

    for (const [what, address] of [
      ['there is none', ''],
      ['it is a page of this site that held no view', `${site}/card/3`],
      ['it is a page of this site with a campaign tag and no view', `${site}/?utm_source=newsletter`],
      ['it is a page of another site, whatever its address holds', 'https://www.example.org/?find=heron&nest=bowl'],
    ]) {
      it(`is left to the tag when ${what}: the commands are the ones it always sent`, () => {
        cameFrom(address)
        accept()

        expect(commands().map(c => c[0])).toEqual(['js', 'set', 'config'])
        expect(referrers()).toEqual([])
      })
    }

    // The site lives under a path of a host it shares with others. What those keep in their own
    // addresses is not this site's view, and is left as the tag reads it.
    it('is left to the tag when it is a page of the same host outside this site', () => {
      const base = document.createElement('base')
      base.href = '/wingsearch/'
      base.dataset['spec'] = ''
      document.head.appendChild(base)
      // Stored beforehand, so that nothing here writes a cookie on the path the base names.
      document.cookie = 'consent=granted; path=/'

      cameFrom(`${site}/elsewhere/?find=heron`)
      TestBed.inject(AnalyticsService).start('en')
      expect(referrers()).toEqual([])

      delete win.dataLayer
      cameFrom(`${site}/wingsearch/card/3?find=heron`)
      freshService().start('en')
      expect(referrers()).toEqual([`${site}/wingsearch/card/3`])
    })

    it('is not given to anyone before an answer, or after Decline', () => {
      cameFrom(`${site}/?find=tuck&rulings=on`)
      const analytics = TestBed.inject(AnalyticsService)
      analytics.start('en')
      expect(win.dataLayer).toBeUndefined()

      analytics.decline()
      analytics.sendEvent('Scroll cards', {})
      expect(win.dataLayer).toBeUndefined()
    })

    // A script reads the page a visitor came from by itself wherever it reports one on its own, so
    // ViewAddressService asks before it lets a script hear of a page shown again.
    it('is known to be a view of this site, or not, whatever the visitor answered', () => {
      const analytics = TestBed.inject(AnalyticsService)
      for (const [address, held] of [
        [`${site}/?find=tuck&rulings=on`, true],
        [`${site}/card/270?utm_source=newsletter&nest=bowl`, true],
        [`${site}/rulings?ask=Does+a+star+nest+count`, true],
        [`${site}/rulings`, false],
        [`${site}/card/3`, false],
        [`${site}/?utm_source=newsletter`, false],
        ['https://www.example.org/?find=heron&nest=bowl', false],
        ['', false],
      ] as [string, boolean][]) {
        cameFrom(address)
        expect(analytics.cameFromView()).withContext(address).toBe(held)
      }
      expect(win.dataLayer).toBeUndefined()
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
