import { TestBed } from '@angular/core/testing'
import { SitePlatformLocation, hearFirst, onBackOrForward, onShownAgain, ownHistory } from './browser-history'

// What a script that follows the address could learn from the site, and does not: a tag can wrap
// the history functions, listen for Back and Forward, and listen for a page shown again from the
// back/forward cache. The browser tests (e2e/view-address.spec.ts) play such a script against the
// built site; these hold the pieces.
describe('the browser\'s history, as the site uses it', () => {
  /** This page's address as it is: written again, it changes nothing. */
  const here = () => location.pathname + location.search + location.hash

  describe('a write', () => {
    it('goes through the functions the browser made, not through what a script has put on history since', () => {
      const address = location.href
      const state = history.state
      const pushed = spyOn(history, 'pushState')
      const replaced = spyOn(history, 'replaceState')

      ownHistory.replace(state, here())
      ownHistory.push(state, here())

      expect(pushed).not.toHaveBeenCalled()
      expect(replaced).not.toHaveBeenCalled()
      expect(location.href).toBe(address)
    })

    it('of the router\'s goes the same way', () => {
      const platform = TestBed.configureTestingModule({ providers: [SitePlatformLocation] }).inject(SitePlatformLocation)
      const pushed = spyOn(history, 'pushState')
      const replaced = spyOn(history, 'replaceState')
      const push = spyOn(ownHistory, 'push')
      const replace = spyOn(ownHistory, 'replace')

      platform.pushState({ navigationId: 2 }, '', '/card/182')
      platform.replaceState({ navigationId: 3 }, '', '/')

      expect(push).toHaveBeenCalledOnceWith({ navigationId: 2 }, '/card/182')
      expect(replace).toHaveBeenCalledOnceWith({ navigationId: 3 }, '/')
      expect(pushed).not.toHaveBeenCalled()
      expect(replaced).not.toHaveBeenCalled()
    })
  })

  // Which entries the visitor reached from a page of this site: a card is closed by it
  // (way-back.service.spec.ts). The spec page's own entry is put back as it was after each.
  describe('the mark of an entry that was reached from a page of the site', () => {
    // The browser's own function, to put the entry of the spec page into a known state.
    const entryIs = (state: unknown) => History.prototype.replaceState.call(history, state, '', here())
    let before: unknown

    beforeEach(() => before = history.state)
    afterEach(() => entryIs(before))

    it('is on every entry the site adds, beside whatever the entry holds', () => {
      entryIs(null)
      expect(ownHistory.fromSite()).toBe(false)

      ownHistory.push({ navigationId: 2 }, here())
      expect(history.state).toEqual({ navigationId: 2, fromSite: true })
      expect(ownHistory.fromSite()).toBe(true)

      ownHistory.push(null, here())
      expect(history.state).toEqual({ fromSite: true })
    })

    // The router writes its entry again after Back and Forward, and the view is written over the
    // entry at every letter typed: the entry is still reached from where it was reached from.
    it('stays on an entry that is written again, whatever it is written with', () => {
      entryIs({ navigationId: 2, fromSite: true })

      ownHistory.replace({ navigationId: 7 }, here())
      expect(history.state).toEqual({ navigationId: 7, fromSite: true })
      ownHistory.replace(null, here())
      expect(history.state).toEqual({ fromSite: true })
      expect(ownHistory.fromSite()).toBe(true)
    })

    it('is never given to the entry a visit started on, however often that is written again', () => {
      entryIs({ navigationId: 1 })

      ownHistory.replace({ navigationId: 1 }, here())
      ownHistory.replace({ navigationId: 3, fromSite: true }, here())
      expect(history.state).toEqual({ navigationId: 3 })
      ownHistory.replace(null, here())
      expect(history.state).toBeNull()
      expect(ownHistory.fromSite()).toBe(false)
    })

    it('is read from the entry the visitor is at, and from nothing the site remembers', () => {
      entryIs({ navigationId: 1 })
      expect(ownHistory.fromSite()).toBe(false)
      entryIs({ navigationId: 1, fromSite: true })
      expect(ownHistory.fromSite()).toBe(true)
    })

    it('changes nothing of the state it is handed', () => {
      entryIs(null)
      const state = { navigationId: 2 }
      ownHistory.push(state, here())

      expect(state).toEqual({ navigationId: 2 })
    })
  })

  describe('Back and Forward', () => {
    let page: EventTarget
    let heard: string[]
    const hears = (name: string) => () => heard.push(name)
    /** A script that comes to the page later and listens both ways a script can. */
    const laterScript = (event: string) => {
      page.addEventListener(event, hears('a later script'))
      page.addEventListener(event, hears('a later script, capturing'), true)
    }

    beforeEach(() => {
      page = new EventTarget()
      heard = []
    })

    it('reach the router, then the site, and end there: a script that listens from later on hears nothing', () => {
      hearFirst(page, 'popstate', hears('the router'))
      onBackOrForward(page, hears('the site'))
      laterScript('popstate')

      page.dispatchEvent(new PopStateEvent('popstate'))
      page.dispatchEvent(new PopStateEvent('popstate'))

      expect(heard).toEqual(['the router', 'the site', 'the router', 'the site'])
    })

    it('end at the site for a change of the fragment too, once the router has heard it', () => {
      hearFirst(page, 'hashchange', hears('the router'))
      onBackOrForward(page, hears('the site'))
      laterScript('hashchange')

      page.dispatchEvent(new HashChangeEvent('hashchange'))

      expect(heard).toEqual(['the router'])
    })

    it('are no longer heard by a listener that was taken off', () => {
      const off = hearFirst(page, 'popstate', hears('the router'))
      off()

      page.dispatchEvent(new PopStateEvent('popstate'))

      expect(heard).toEqual([])
    })

    it('reach the router through the window, ahead of a listener added later', () => {
      const platform = TestBed.configureTestingModule({ providers: [SitePlatformLocation] }).inject(SitePlatformLocation)
      const later = hears('a later script, capturing')
      const offs = [
        platform.onPopState(event => heard.push(`the router: ${event.type}`)),
        platform.onHashChange(event => heard.push(`the router: ${event.type}`)),
      ]
      window.addEventListener('popstate', later, true)
      window.addEventListener('hashchange', later, true)
      try {
        window.dispatchEvent(new PopStateEvent('popstate'))
        window.dispatchEvent(new HashChangeEvent('hashchange'))
      } finally {
        offs.forEach(off => off())
        window.removeEventListener('popstate', later, true)
        window.removeEventListener('hashchange', later, true)
      }
      window.dispatchEvent(new PopStateEvent('popstate'))

      expect(heard).toEqual([
        'the router: popstate', 'a later script, capturing', 'the router: hashchange', 'a later script, capturing',
      ])
    })
  })

  describe('a page shown again as it was left', () => {
    let page: EventTarget
    let heard: string[]
    const shown = (persisted: boolean) => page.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }))
    /** A script that comes to the page later and listens both ways a script can. */
    const laterScript = () => {
      page.addEventListener('pageshow', () => heard.push('a later script'))
      page.addEventListener('pageshow', () => heard.push('a later script, capturing'), true)
    }

    beforeEach(() => {
      page = new EventTarget()
      heard = []
    })

    it('is told to the site first, and to the others when the site lets it go on', () => {
      onShownAgain(page, () => heard.push('the site') > 0)
      laterScript()

      shown(true)

      expect(heard[0]).toBe('the site')
      expect(heard.slice(1).sort()).toEqual(['a later script', 'a later script, capturing'])
    })

    it('ends at the site when the site says so', () => {
      onShownAgain(page, () => heard.push('the site') < 0)
      laterScript()

      shown(true)

      expect(heard).toEqual(['the site'])
    })

    it('is none of the site\'s business when the page was loaded, not kept', () => {
      onShownAgain(page, () => heard.push('the site') < 0)
      laterScript()

      shown(false)

      expect(heard.sort()).toEqual(['a later script', 'a later script, capturing'])
    })
  })
})
