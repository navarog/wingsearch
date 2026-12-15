import { NgZone, Provider, EnvironmentProviders, provideZoneChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { SwUpdate, UnrecoverableStateEvent, VersionEvent } from '@angular/service-worker'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Subject } from 'rxjs'
import { scroll } from '../store/app.actions'
import { ViewAddressService } from '../view-address.service'
import {
  ASK_AGAIN_AFTER, ASK_EVERY, BRINGS_BACK_EVERY, KEPT_KEY, Kept, NewVersion, ONE_BY_ITSELF_IN, PLACE_HOLDS, REMEMBERS, SAME_TROUBLE,
  VERSION_BROWSER, digest,
} from './new-version.service'

// How a new version of the site reaches a visitor: the page asks the service worker for one, and
// when the worker says that one is ready the page loads itself anew, once for a version, at once,
// whatever the visitor is doing. These specs hold the rules with the worker, the browser and the
// clock stood in for: when the page asks, that it loads itself anew once and never in a loop, what
// it writes down before it does, and what it brings back after. A tab cannot be hidden in a test
// in a browser, so the hidden tab is held here. The stories in a real browser, with two versions
// of the built site, are e2e/new-version.spec.ts.
describe('NewVersion', () => {
  const A = 'a'.repeat(40)
  const B = 'b'.repeat(40)
  const C = 'c'.repeat(40)
  /** The address of the page the specs run in, as a place has it: a number made of it, and not the address. */
  const here = () => digest(location.pathname + location.search)

  let versions$: Subject<VersionEvent>
  let unrecoverable$: Subject<UnrecoverableStateEvent>
  let checkForUpdate: jasmine.Spy
  let reload: jasmine.Spy
  /** What the tab's storage held at the moment of each reload. */
  let atReload: (string | null)[]
  let age: number
  let now: number
  let hidden: boolean
  let controller: object | null
  let unregister: jasmine.Spy
  let scope: string
  let main: string
  let show: jasmine.Spy
  let planted: Element[]

  const ready = (hash: string, current = A) => versions$.next({
    type: 'VERSION_READY', currentVersion: { hash: current }, latestVersion: { hash },
  })
  const kept = (): Kept | null => JSON.parse(sessionStorage.getItem(KEPT_KEY) ?? 'null')
  /** The tab comes to the front, or goes out of sight. */
  const tab = (to: 'front' | 'hidden') => {
    hidden = to === 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
  }
  /** Time passes, on the page's clock and on the day's. */
  const pass = (ms: number) => {
    age += ms
    now += ms
    jasmine.clock().tick(ms)
  }
  const plant = (html: string): HTMLElement => {
    const holder = document.createElement('div')
    holder.innerHTML = html
    const element = holder.firstElementChild as HTMLElement
    document.body.appendChild(element)
    planted.push(element)
    return element
  }
  /** The search row's field, as the form draws it. */
  const searchField = (value = ''): HTMLInputElement => {
    const field = plant('<app-search><div class="perch"><input type="text"></div></app-search>').querySelector('input') as HTMLInputElement
    field.value = value
    return field
  }

  /** A page: the app starts, with or without the worker's part. */
  const page = (
    updates: 'enabled' | 'disabled' | 'none' = 'enabled', cards = { drawn: 18, more: 790 }, more: (Provider | EnvironmentProviders)[] = [],
  ): NewVersion => {
    TestBed.resetTestingModule()
    versions$ = new Subject()
    unrecoverable$ = new Subject()
    checkForUpdate = jasmine.createSpy('checkForUpdate').and.returnValue(Promise.resolve(false))
    // This page's own list: a load that a page of an earlier spec makes late is none of this one's.
    const seen = atReload
    reload = jasmine.createSpy('reload').and.callFake(() => seen.push(sessionStorage.getItem(KEPT_KEY)))
    show = jasmine.createSpy('show')
    const workers = {
      get controller() { return controller },
      getRegistration: () => Promise.resolve({ scope, unregister }),
    }
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({
          initialState: { app: { displayedCards: new Array(cards.drawn), displayedCardsHidden: new Array(cards.more) } },
        }),
        ...(updates === 'none' ? [] : [{
          provide: SwUpdate,
          useValue: { isEnabled: updates === 'enabled', versionUpdates: versions$, unrecoverable: unrecoverable$, checkForUpdate },
        }]),
        { provide: VERSION_BROWSER, useValue: { reload, age: () => age, now: () => now, hidden: () => hidden, workers: () => workers } },
        { provide: ViewAddressService, useValue: { get current() { return { query: { main } } }, show } },
        ...more,
      ],
    })
    const service = TestBed.inject(NewVersion)
    service.follow()
    return service
  }

  beforeEach(() => {
    sessionStorage.removeItem(KEPT_KEY)
    atReload = []
    age = 1_000
    now = Date.UTC(2026, 11, 13, 20, 0)
    hidden = false
    controller = {}
    scope = `${location.origin}/a-folder/`
    unregister = jasmine.createSpy('unregister').and.returnValue(Promise.resolve(true))
    main = ''
    planted = []
    jasmine.clock().install()
  })

  afterEach(() => {
    jasmine.clock().uninstall()
    TestBed.resetTestingModule()
    planted.forEach(element => element.remove())
    sessionStorage.removeItem(KEPT_KEY)
    history.scrollRestoration = 'auto'
  })

  describe('where the worker is not', () => {
    const why = { none: 'the app has no worker\'s part', disabled: 'the worker\'s part is off, as in a development build' }
    for (const updates of ['none', 'disabled'] as const)
      it(`asks nothing, hears nothing and loads nothing anew (${why[updates]})`, () => {
        page(updates)
        tab('hidden')
        tab('front')
        pass(ASK_EVERY * 2)
        ready(B)
        unrecoverable$.next({ type: 'UNRECOVERABLE_STATE', reason: 'a file is gone' })

        expect(checkForUpdate).not.toHaveBeenCalled()
        expect(reload).not.toHaveBeenCalled()
        expect(sessionStorage.getItem(KEPT_KEY)).toBeNull()
      })
  })

  describe('asks the worker for a new version', () => {
    it('once after the start, where a worker controls the page', () => {
      page()

      expect(checkForUpdate).toHaveBeenCalledTimes(1)
    })

    it('not at the start of a first visit, where no worker controls the page yet', () => {
      controller = null
      page()

      expect(checkForUpdate).not.toHaveBeenCalled()
    })

    it('when the tab comes back to the front, and no more than once in a minute', () => {
      page()
      pass(ASK_AGAIN_AFTER - 2_000)
      tab('hidden')
      tab('front')
      expect(checkForUpdate).toHaveBeenCalledTimes(1)

      pass(2_000)
      tab('hidden')
      expect(checkForUpdate).toHaveBeenCalledTimes(1)
      tab('front')
      expect(checkForUpdate).toHaveBeenCalledTimes(2)

      tab('hidden')
      tab('front')
      expect(checkForUpdate).toHaveBeenCalledTimes(2)
    })

    it('when the page is shown again out of the browser\'s store of pages, and not when it is shown for the first time', () => {
      page()
      pass(ASK_AGAIN_AFTER)
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }))
      expect(checkForUpdate).toHaveBeenCalledTimes(1)

      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      expect(checkForUpdate).toHaveBeenCalledTimes(2)
    })

    it('about every half hour while the tab is in front, and not while it is hidden', () => {
      page()
      pass(ASK_EVERY)
      expect(checkForUpdate).toHaveBeenCalledTimes(2)

      tab('hidden')
      pass(ASK_EVERY)
      expect(checkForUpdate).toHaveBeenCalledTimes(2)

      tab('front')
      expect(checkForUpdate).toHaveBeenCalledTimes(3)
      pass(ASK_EVERY)
      expect(checkForUpdate).toHaveBeenCalledTimes(4)
    })

    it('and a worker that cannot answer is no error', async () => {
      page()
      checkForUpdate.and.returnValue(Promise.reject(new Error('no connection')))
      pass(ASK_EVERY)
      await Promise.resolve()

      expect(checkForUpdate).toHaveBeenCalledTimes(2)
      expect(reload).not.toHaveBeenCalled()
    })

    // The app as it is built has no zone of Angular's (a page of the build makes none), so there the
    // part's "outside the zone" is a plain call. This spec gives the app a zone and holds the line for
    // such an app: a timer inside the zone is work that Angular waits for before it calls an app settled.
    it('with its timer and its listeners outside Angular\'s zone, where the app has one and starts the part inside it', () => {
      const inside: string[] = []
      let timers = 0
      // Put back by hand before the spec ends: the clock of these specs stands in for the timers,
      // and a spy that is taken off after the clock would leave the clock's own function behind.
      const every = window.setInterval
      const listensDocument = document.addEventListener
      const listensWindow = window.addEventListener
      window.setInterval = ((handler: TimerHandler, ms?: number) => {
        if (ms === ASK_EVERY) {
          timers++
          if (NgZone.isInAngularZone())
            inside.push('the half hour\'s timer')
        }
        return every.call(window, handler, ms)
      }) as typeof window.setInterval
      document.addEventListener = ((type: string, listener: EventListener, options?: AddEventListenerOptions) => {
        if (type === 'visibilitychange' && NgZone.isInAngularZone())
          inside.push('the tab in front')
        return listensDocument.call(document, type, listener, options)
      }) as typeof document.addEventListener
      window.addEventListener = ((type: string, listener: EventListener, options?: AddEventListenerOptions) => {
        if (type === 'pageshow' && NgZone.isInAngularZone())
          inside.push('the page shown again')
        return listensWindow.call(window, type, listener, options)
      }) as typeof window.addEventListener
      let started = false
      try {
        const service = page('disabled', undefined, [provideZoneChangeDetection()])
        const zone = TestBed.inject(NgZone)
        ;(TestBed.inject(SwUpdate) as { isEnabled: boolean }).isEnabled = true
        zone.run(() => {
          started = NgZone.isInAngularZone()
          service.follow()
        })
      } finally {
        window.setInterval = every
        document.addEventListener = listensDocument
        window.addEventListener = listensWindow
      }

      expect(started).withContext('the part is started inside Angular\'s zone').toBeTrue()
      expect(timers).withContext('the half hour\'s timer').toBe(1)
      expect(checkForUpdate).toHaveBeenCalledTimes(1)
      expect(inside).toEqual([])
    })

    it('and stops when the app is taken down', () => {
      page()
      TestBed.resetTestingModule()
      const asked = checkForUpdate.calls.count()
      tab('hidden')
      tab('front')
      pass(ASK_EVERY * 2)

      expect(checkForUpdate).toHaveBeenCalledTimes(asked)
    })
  })

  describe('when the worker says that a new version is ready', () => {
    it('loads the page anew, once, at once', () => {
      page()
      ready(B)

      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('writes down which version it was for before it does, with when and where the visitor was', () => {
      page()
      ready(B)

      expect(atReload.length).toBe(1)
      const mark = JSON.parse(atReload[0] as string) as Kept
      expect(mark.taken).toEqual([B])
      expect(mark.kind).toBe('new-version')
      expect(mark.at).toBe(now)
      expect(mark.place).toEqual({ at: here(), y: Math.round(window.scrollY), cards: 18, page: 0 })
      expect(mark.field).toBe(false)
    })

    it('writes down no address: a number made of the page\'s address, from which no letter of a search can be read', () => {
      const address = location.pathname + location.search
      history.replaceState(history.state, '', `${location.pathname}?find=heron&habitat=forest`)
      try {
        page()
        ready(B)
      } finally {
        history.replaceState(history.state, '', address)
      }

      const written = atReload[0] as string
      expect(written).not.toContain('heron')
      expect(written).not.toContain('find')
      expect(written).not.toContain('forest')
      expect(written).not.toContain(location.pathname)
      const place = (JSON.parse(written) as Kept).place
      expect(place?.at).toBe(digest(`${location.pathname}?find=heron&habitat=forest`))
      expect(place?.at).toMatch(/^[0-9a-z]{1,7}$/)
    })

    it('makes the same number of the same address and another of another', () => {
      expect(digest('/wingsearch/?find=heron')).toBe(digest('/wingsearch/?find=heron'))
      expect(digest('/wingsearch/?find=heron')).not.toBe(digest('/wingsearch/?find=herons'))
      expect(digest('/wingsearch/')).not.toBe(digest('/wingsearch/card/3'))
      expect(digest('')).toMatch(/^[0-9a-z]{1,7}$/)
    })

    it('tells the browser not to put the page back itself over that load: the place is put back by the part alone', () => {
      page()
      let said = ''
      reload.and.callFake(() => { said = history.scrollRestoration })
      ready(B)

      expect(said).toBe('manual')
    })

    it('whether the page was only just opened or has been open for an hour', () => {
      page()
      pass(60 * 60_000)
      ready(B)

      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('whether the tab is in front or hidden', () => {
      page()
      tab('hidden')
      ready(B)

      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('whether or not a field has the keyboard', () => {
      page()
      const field = plant('<input type="text">')
      field.focus()
      ready(B)

      expect(document.activeElement).toBe(field)
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('and for nothing else the worker says of a version', () => {
      page()
      versions$.next({ type: 'VERSION_DETECTED', version: { hash: B } })
      versions$.next({ type: 'NO_NEW_VERSION_DETECTED', version: { hash: A } })
      versions$.next({ type: 'VERSION_INSTALLATION_FAILED', version: { hash: B }, error: 'no connection' })

      expect(reload).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(KEPT_KEY)).toBeNull()
    })
  })

  describe('never in a loop', () => {
    it('once for a version on one page, however often the worker says it', () => {
      page()
      ready(B)
      ready(B)
      ready(C)

      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('not again for that version on the page that the load brought, whether or not it brought the version', () => {
      page()
      ready(B)
      page()
      ready(B, A)
      pass(ONE_BY_ITSELF_IN * 3)
      ready(B, A)
      tab('hidden')
      tab('front')

      expect(reload).not.toHaveBeenCalled()
    })

    it('not for another version within five minutes of a load of its own: a host with another version at every look', () => {
      page()
      ready(B)
      page()
      ready(C, B)
      pass(ONE_BY_ITSELF_IN - 1_000)
      tab('hidden')
      tab('front')

      expect(reload).not.toHaveBeenCalled()
    })

    it('takes a version that came within those minutes the next time it asks after them', () => {
      page()
      ready(B)
      page()
      ready(C, B)
      pass(ONE_BY_ITSELF_IN)
      expect(reload).not.toHaveBeenCalled()

      tab('hidden')
      tab('front')
      expect(reload).toHaveBeenCalledTimes(1)
      expect(kept()?.taken).toEqual([C, B])
    })

    it('never for a version it has loaded itself anew for before, two versions that take turns among them', () => {
      page()
      ready(B)
      page()
      pass(ONE_BY_ITSELF_IN)
      ready(A, B)
      expect(reload).toHaveBeenCalledTimes(1)
      page()
      pass(ONE_BY_ITSELF_IN)
      ready(B, A)
      ready(A, B)

      expect(reload).not.toHaveBeenCalled()
      expect(kept()?.taken).toEqual([A, B])
    })

    it(`remembers the last ${REMEMBERS} versions it loaded itself anew for`, () => {
      const hashes = Array.from({ length: REMEMBERS + 3 }, (_, index) => String(index).padStart(40, '0'))
      for (const hash of hashes) {
        page()
        pass(ONE_BY_ITSELF_IN)
        ready(hash)
        expect(reload).toHaveBeenCalledTimes(1)
      }

      expect(kept()?.taken).toEqual(hashes.slice(-REMEMBERS).reverse())
    })

    it('not at all where the browser refuses to keep the mark', () => {
      page()
      spyOn(Storage.prototype, 'setItem').and.throwError('the storage is refused')
      ready(B)

      expect(reload).not.toHaveBeenCalled()
    })

    it('not where the browser drops the mark without a word', () => {
      page()
      spyOn(Storage.prototype, 'setItem')
      ready(B)

      expect(reload).not.toHaveBeenCalled()
    })

    it('takes a mark that is no mark of its own for none', () => {
      sessionStorage.setItem(KEPT_KEY, '{"hash":"0123","kind":"pressed","at":1}')
      page()
      ready(B)

      expect(reload).toHaveBeenCalledTimes(1)
      expect(kept()?.taken).toEqual([B])
    })
  })

  describe('a worker that cannot recover', () => {
    const lost = () => unrecoverable$.next({ type: 'UNRECOVERABLE_STATE', reason: 'a file is gone' })
    /** What the worker does to take itself off is awaited. */
    const settle = async () => { for (let turn = 0; turn < 20; turn++) await Promise.resolve() }
    const STORES = [
      'ngsw:/a-folder/:db:control', 'ngsw:/a-folder/:1:assets:app:cache', 'ngsw:/another/:db:control', 'wingsearch:language-files:spec',
    ]
    /** The most a spec with the real clock waits for a page's load. No sleep: the wait ends when the load comes. */
    const LOADS_WITHIN = 3_000
    /**
     * The page that was made last loads itself anew: what a spec with the real clock goes on at. The
     * load is written into the page's own list, as the page's own stand-in writes it. A load that
     * never comes is told by the spec's statements: the wait is given up after `LOADS_WITHIN`, which
     * is inside the runner's five seconds for a spec.
     */
    const loads = () => {
      const own = atReload
      let bound: ReturnType<typeof setTimeout>
      return new Promise<void>(done => {
        reload.and.callFake(() => {
          own.push(sessionStorage.getItem(KEPT_KEY))
          done()
        })
        bound = setTimeout(done, LOADS_WITHIN)
      }).finally(() => clearTimeout(bound))
    }

    afterEach(async () => {
      for (const name of STORES)
        await caches.delete(name)
    })

    it('is one load by itself, with the mark written first', async () => {
      page()
      lost()
      await settle()

      expect(reload).toHaveBeenCalledTimes(1)
      expect((JSON.parse(atReload[0] as string) as Kept).kind).toBe('cannot-recover')
      expect(unregister).not.toHaveBeenCalled()
    })

    it('met again soon after: the worker is taken off with its stores, and the page is loaded once more', async () => {
      jasmine.clock().uninstall()
      for (const name of STORES)
        await caches.open(name)
      page()
      lost()
      await settle()
      page()
      // What the page does now ends with its load, and it does it in the browser's real Cache Storage:
      // how long that takes is the machine's. A fixed 300 ms stood here for it. Measured on 15 Dec
      // 2026: the load came 2 ms after the trouble in the mean of 200 runs, and after 338 ms in one of
      // 200 runs on two processors that twelve busy loops shared, which the 300 ms did not wait for.
      const loaded = loads()
      lost()
      await loaded
      // Once more, and not twice: a second load within 300 ms of the first is still seen.
      await new Promise(done => setTimeout(done, 300))

      expect(unregister).toHaveBeenCalledTimes(1)
      expect(reload).toHaveBeenCalledTimes(1)
      expect(atReload.map(mark => (JSON.parse(mark as string) as Kept).kind)).toEqual(['cannot-recover', 'worker-off'])
      const left = await caches.keys()
      expect(STORES.filter(name => left.includes(name))).toEqual(['ngsw:/another/:db:control', 'wingsearch:language-files:spec'])
      jasmine.clock().install()
    })

    it('met a third time: nothing by itself', async () => {
      page()
      lost()
      await settle()
      page()
      lost()
      await settle()
      jasmine.clock().tick(1)
      await settle()
      page()
      lost()
      await settle()
      ready(B)

      expect(reload).not.toHaveBeenCalled()
      expect(kept()?.kind).toBe('worker-off')
    })

    it('met again later than soon after: one load by itself, as the first time', async () => {
      page()
      lost()
      await settle()
      page()
      pass(SAME_TROUBLE)
      lost()
      await settle()

      expect(reload).toHaveBeenCalledTimes(1)
      expect(kept()?.kind).toBe('cannot-recover')
      expect(unregister).not.toHaveBeenCalled()
    })

    it('holds a new version back that comes right after it, and keeps the versions that were taken', async () => {
      page()
      ready(B)
      page()
      pass(ONE_BY_ITSELF_IN)
      lost()
      await settle()
      expect(kept()?.taken).toEqual([B])
      page()
      ready(C, B)

      expect(reload).not.toHaveBeenCalled()
    })

    it('does nothing where the browser refuses to keep the mark', async () => {
      page()
      spyOn(Storage.prototype, 'setItem').and.throwError('the storage is refused')
      lost()
      await settle()

      expect(reload).not.toHaveBeenCalled()
    })
  })

  describe('the search field', () => {
    it('is written down as having the keyboard where it has it, as a yes or a no', () => {
      page()
      const field = searchField('heron')
      main = 'heron'
      field.focus()
      ready(B)

      const mark = kept() as Kept
      expect(mark.field).toBe(true)
      expect(JSON.stringify(mark)).not.toContain('heron')
    })

    it('is not, where another field has the keyboard', () => {
      page()
      searchField('heron')
      main = 'heron'
      plant('<input type="text">').focus()
      ready(B)

      expect(kept()?.field).toBe(false)
    })

    it('is told that the putting together of its letters has ended where the form has not heard of them, before the load', () => {
      page()
      const field = searchField('her')
      main = 'he'
      const heard: string[] = []
      field.addEventListener('compositionend', () => heard.push(`${field.value}, ${reload.calls.count()} loads`))
      ready(B)

      expect(heard).toEqual(['her, 0 loads'])
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('is told nothing where the form has its letters, and a write of the address that is owed is made once more', () => {
      page()
      const field = searchField('her')
      main = 'her'
      const heard = jasmine.createSpy('compositionend')
      field.addEventListener('compositionend', heard)
      ready(B)

      expect(heard).not.toHaveBeenCalled()
      expect(show).toHaveBeenCalledOnceWith({ query: { main: 'her' } }, false)
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('that is not on the page is nothing to see to: the address is left alone', () => {
      page()
      ready(B)

      expect(show).not.toHaveBeenCalled()
      expect(kept()?.field).toBe(false)
    })

    it('whose form throws keeps no page from loading itself anew', () => {
      page()
      searchField('her')
      show.and.throwError('the address cannot be written')
      ready(B)

      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  describe('after a load of its own', () => {
    const mark = (more: Partial<Kept> = {}): Kept => ({
      taken: [B], kind: 'new-version', at: now - 2_000, place: { at: here(), y: 0, cards: 60, page: 0 }, ...more,
    })
    const grid = () => plant(
      '<app-display><div class="card-grid" style="display: grid; grid-template-columns: repeat(3, 40px)"></div></app-display>')

    it('uses the place once: a refresh of the visitor\'s own is the browser\'s to put right', () => {
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ field: true })))
      page()

      expect(kept()).toEqual({ taken: [B], kind: 'new-version', at: now - 2_000 })
    })

    it('gives the browser its say again about where a page is put back', () => {
      history.scrollRestoration = 'manual'
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark()))
      page()

      expect(history.scrollRestoration).toBe('auto')
    })

    it('asks the list for as many cards as it had drawn, a page of the list at a time', () => {
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark()))
      grid()
      const service = page()
      const dispatch = spyOn(TestBed.inject(MockStore), 'dispatch')
      pass(BRINGS_BACK_EVERY)

      expect(service).toBeTruthy()
      expect(dispatch).toHaveBeenCalledWith(scroll({ across: 3 }))
    })

    it('asks for no card where the list has as many, and for none where the list has no more', () => {
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ place: { at: here(), y: 0, cards: 18, page: 0 } })))
      grid()
      page()
      const dispatch = spyOn(TestBed.inject(MockStore), 'dispatch')
      pass(BRINGS_BACK_EVERY * 3)
      expect(dispatch).not.toHaveBeenCalled()

      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark()))
      page('enabled', { drawn: 18, more: 0 })
      const none = spyOn(TestBed.inject(MockStore), 'dispatch')
      pass(BRINGS_BACK_EVERY * 3)
      expect(none).not.toHaveBeenCalled()
    })

    it('leaves the page alone at another address, and when the load took longer than half a minute', () => {
      const elsewhere = { at: digest('/somewhere/else'), y: 0, cards: 60, page: 0 }
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ place: elsewhere, field: true })))
      grid()
      const field = searchField('heron')
      page()
      const dispatch = spyOn(TestBed.inject(MockStore), 'dispatch')
      pass(BRINGS_BACK_EVERY * 3)
      expect(dispatch).not.toHaveBeenCalled()
      expect(document.activeElement).not.toBe(field)

      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ at: now - PLACE_HOLDS - 1, field: true })))
      page()
      const late = spyOn(TestBed.inject(MockStore), 'dispatch')
      pass(BRINGS_BACK_EVERY * 3)
      expect(late).not.toHaveBeenCalled()
      expect(document.activeElement).not.toBe(field)
    })

    it('gives the search field the keyboard back where it had it, with the caret after its text', () => {
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ field: true })))
      page()
      // The form draws its field after the app has started.
      const field = searchField('heron')
      pass(BRINGS_BACK_EVERY)

      expect(document.activeElement).toBe(field)
      expect([field.selectionStart, field.selectionEnd]).toEqual([5, 5])
    })

    it('and not where it had not', () => {
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ field: false })))
      page()
      const field = searchField('heron')
      pass(BRINGS_BACK_EVERY * 3)

      expect(document.activeElement).not.toBe(field)
    })

    it('still gives it after a key was pressed meanwhile, which is a letter on its way to the field', () => {
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ field: true })))
      grid()
      page()
      const dispatch = spyOn(TestBed.inject(MockStore), 'dispatch')
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o' }))
      const field = searchField('heron')
      pass(BRINGS_BACK_EVERY)

      expect(document.activeElement).toBe(field)
      // The place is given up at a key: a letter begins the list anew.
      expect(dispatch).not.toHaveBeenCalled()
    })

    it('gives up the place and the keyboard when the visitor touches the page', () => {
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ field: true })))
      grid()
      page()
      const dispatch = spyOn(TestBed.inject(MockStore), 'dispatch')
      window.dispatchEvent(new Event('pointerdown'))
      const field = searchField('heron')
      pass(BRINGS_BACK_EVERY * 3)

      expect(document.activeElement).not.toBe(field)
      expect(dispatch).not.toHaveBeenCalled()
    })

    it('leaves the keyboard where the visitor has put it meanwhile', () => {
      sessionStorage.setItem(KEPT_KEY, JSON.stringify(mark({ field: true })))
      page()
      const other = plant('<input type="text">')
      other.focus()
      const field = searchField('heron')
      pass(BRINGS_BACK_EVERY * 3)

      expect(document.activeElement).toBe(other)
      expect(document.activeElement).not.toBe(field)
    })
  })
})
