import { TestBed } from '@angular/core/testing'
import { SitePlatformLocation, hearFirst, onBackOrForward, onShownAgain, ownHistory } from './browser-history'

// How the site writes to the browser's history and hears of Back and Forward: through the
// browser's own two functions, where an entry gets its mark, and with the router called before
// the site's own listener in every browser.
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

  // What the daily puzzle's entry keeps of the list that was left for it: the list's query as the
  // address had it and where the list stood. A door of the band that leads back from the puzzle
  // shows that list again (view-address.service.spec.ts). It is kept on the entry as the mark is.
  describe('the list that was left for the daily puzzle, kept on the puzzle\'s entry', () => {
    const entryIs = (state: unknown) => History.prototype.replaceState.call(history, state, '', here())
    const LEFT = { search: '?find=heron&nest=platform', place: { y: 1200, cards: 60, filters: false } }
    let before: unknown

    beforeEach(() => before = history.state)
    afterEach(() => entryIs(before))

    it('is kept beside the mark and whatever the entry holds, and the address stays as it is', () => {
      entryIs({ navigationId: 2, fromSite: true })
      const address = location.href

      ownHistory.keepList(LEFT)

      expect(history.state).toEqual({ navigationId: 2, fromSite: true, listLeft: LEFT })
      expect(ownHistory.listLeft()).toEqual(LEFT)
      expect(ownHistory.fromSite()).toBe(true)
      expect(location.href).toBe(address)
    })

    it('goes through the function the browser made, not through what a script has put on history since', () => {
      entryIs({ navigationId: 2 })
      const replaced = spyOn(history, 'replaceState')

      ownHistory.keepList(LEFT)

      expect(replaced).not.toHaveBeenCalled()
      expect(ownHistory.listLeft()).toEqual(LEFT)
    })

    // The router writes its entry again with a state of its own, and the view is written over the entry.
    it('is still there after the router has written its own state over the entry, and after the view has', () => {
      entryIs({ navigationId: 2, fromSite: true })
      ownHistory.keepList(LEFT)

      ownHistory.replace({ navigationId: 7 }, here())
      expect(history.state).toEqual({ navigationId: 7, fromSite: true, listLeft: LEFT })
      ownHistory.replace(null, here())
      expect(history.state).toEqual({ fromSite: true, listLeft: LEFT })
      ownHistory.replace(history.state, here())
      expect(ownHistory.listLeft()).toEqual(LEFT)
    })

    // After a reload the browser hands the entry's state back, and the router's first navigation
    // writes the entry again: with the state it found and its own number, or with its number alone.
    it('is still there after a reload\'s first navigation, on an entry with the mark and on one without', () => {
      for (const mark of [{ fromSite: true }, {}]) {
        entryIs({ navigationId: 5, ...mark, listLeft: LEFT })

        ownHistory.replace({ ...(history.state as object), navigationId: 1 }, here())
        expect(history.state).toEqual({ navigationId: 1, ...mark, listLeft: LEFT })
        ownHistory.replace({ navigationId: 1 }, here())
        expect(history.state).toEqual({ navigationId: 1, ...mark, listLeft: LEFT })
        expect(ownHistory.fromSite()).toBe('fromSite' in mark)
      }
    })

    it('is on no other entry: an entry that the site adds keeps nothing of it', () => {
      entryIs({ navigationId: 2, fromSite: true })
      ownHistory.keepList(LEFT)

      ownHistory.push({ navigationId: 3 }, here())

      expect(history.state).toEqual({ navigationId: 3, fromSite: true })
      expect(ownHistory.listLeft()).toBeNull()
    })

    it('is nothing on an entry that keeps none, and what a browser hands back is read as data', () => {
      entryIs(null)
      expect(ownHistory.listLeft()).toBeNull()
      entryIs({ navigationId: 1, fromSite: true })
      expect(ownHistory.listLeft()).toBeNull()
      entryIs({ listLeft: { search: 5 } })
      expect(ownHistory.listLeft()).toBeNull()
      entryIs({ listLeft: 'elsewhere' })
      expect(ownHistory.listLeft()).toBeNull()
      // A place that is not whole is no place: the view comes back, at the list's top.
      entryIs({ listLeft: { search: '?find=owl', place: { y: 'far', cards: 60, filters: true } } })
      expect(ownHistory.listLeft()).toEqual({ search: '?find=owl', place: null })
      entryIs({ listLeft: { search: '', place: null } })
      expect(ownHistory.listLeft()).toEqual({ search: '', place: null })
    })

    it('changes nothing of the state it is handed', () => {
      entryIs({ navigationId: 2, fromSite: true })
      ownHistory.keepList(LEFT)
      const state = { navigationId: 7 }

      ownHistory.replace(state, here())

      expect(state).toEqual({ navigationId: 7 })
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

    it('reach the router and then the site, each time, ahead of a listener that is added later', () => {
      hearFirst(page, 'popstate', hears('the router'))
      onBackOrForward(page, hears('the site'))
      laterScript('popstate')

      page.dispatchEvent(new PopStateEvent('popstate'))
      expect(heard.slice(0, 2)).toEqual(['the router', 'the site'])
      expect(heard.slice(2).sort()).toEqual(['a later script', 'a later script, capturing'])

      heard.length = 0
      page.dispatchEvent(new PopStateEvent('popstate'))
      expect(heard.slice(0, 2)).toEqual(['the router', 'the site'])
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
    const shown = (page: EventTarget, persisted: boolean) => page.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }))

    it('is told to the site when the browser had kept the page, and not when the page was loaded', () => {
      const page = new EventTarget()
      const heard: string[] = []
      onShownAgain(page, () => heard.push('the site'))
      page.addEventListener('pageshow', () => heard.push('another listener'))

      shown(page, false)
      expect(heard).toEqual(['another listener'])

      shown(page, true)
      expect(heard).toEqual(['another listener', 'the site', 'another listener'])
    })
  })
})
