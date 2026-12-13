import { Location } from '@angular/common'
import { TestBed } from '@angular/core/testing'
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, Router } from '@angular/router'
import { Subject } from 'rxjs'
import { ownHistory } from './browser-history'
import { NOWHERE_AFTER, WayBackService } from './way-back.service'

// Where a card leads when the visitor closes it: its cross, Escape and a click beside it all ask
// this service, so the three cannot disagree, and what it does for a card that was opened on the
// site is the browser's own step back, so they cannot disagree with Back either. These specs hold
// the rule with the router, the history and the mark of the entry stubbed; the browser tests
// (e2e/way-back.spec.ts) walk every way to a card on the built site.
describe('WayBackService', () => {
  let service: WayBackService
  let events$: Subject<unknown>
  let url: string
  let navigateByUrl: jasmine.Spy
  let back: jasmine.Spy
  // What the service hears when the browser has gone Back or Forward.
  let popped: () => void
  let fromSite: jasmine.Spy

  /** The router has arrived at `to`. */
  const arrive = (to: string) => {
    url = to
    events$.next(new NavigationEnd(1, to, to))
  }
  /** The browser has made the step back that was asked for, and the router has followed it. */
  const steppedBack = (to: string) => {
    popped()
    arrive(to)
  }

  beforeEach(() => {
    events$ = new Subject()
    url = '/'
    navigateByUrl = jasmine.createSpy('navigateByUrl')
    back = jasmine.createSpy('back')
    fromSite = spyOn(ownHistory, 'fromSite').and.returnValue(true)
    jasmine.clock().install()
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { get url() { return url }, events: events$, navigateByUrl } },
        { provide: Location, useValue: { back, subscribe: (heard: () => void) => { popped = heard } } },
      ]
    })
    service = TestBed.inject(WayBackService)
  })

  afterEach(() => jasmine.clock().uninstall())

  // The list, a rules question, the daily puzzle and another card are one case here: the entry
  // behind the card is the page it was opened from, and the browser knows which that is.
  describe('a card that was opened on the site', () => {
    beforeEach(() => arrive('/card/182'))

    it('is left by the browser\'s own step back, and by nothing else', () => {
      service.leave()

      expect(back).toHaveBeenCalledTimes(1)
      expect(navigateByUrl).not.toHaveBeenCalled()
    })

    it('adds no entry and writes no address: the step is all', () => {
      const push = spyOn(ownHistory, 'push')
      const replace = spyOn(ownHistory, 'replace')
      service.leave()
      steppedBack('/')
      jasmine.clock().tick(NOWHERE_AFTER * 2)

      expect(push).not.toHaveBeenCalled()
      expect(replace).not.toHaveBeenCalled()
      expect(navigateByUrl).not.toHaveBeenCalled()
    })

    // By the time the second press of a double press comes, the first may have led to the card
    // before, which has its cross in the same place; and a key that is held down repeats.
    it('takes the second press of a double press, and the repeats of a key, for the wish the first was', () => {
      const press = (detail: number) => new MouseEvent('click', { detail })
      const key = (repeat: boolean) => new KeyboardEvent('keydown', { key: 'Escape', repeat })

      service.leave(press(1))
      steppedBack('/card/4')
      service.leave(press(2))
      service.leave(press(3))
      expect(back).toHaveBeenCalledTimes(1)

      service.leave(key(false))
      steppedBack('/card/2')
      service.leave(key(true))
      service.leave(key(true))
      expect(back).toHaveBeenCalledTimes(2)

      // A press from the keyboard (Enter or Space on the cross) counts no presses, and is a wish.
      service.leave(press(0))
      expect(back).toHaveBeenCalledTimes(3)
    })

    // A second press of the cross, Escape straight after it, a click that follows a key.
    it('goes one step for a wish that is made twice before the address has moved', () => {
      service.leave()
      service.leave()
      service.leave()

      expect(back).toHaveBeenCalledTimes(1)
    })

    // From a card to the card before it: the address still names a card, and the next wish is a
    // wish of its own.
    it('goes one step more for the next wish, once the address has moved to the card before', () => {
      service.leave()
      steppedBack('/card/4')
      service.leave()

      expect(back).toHaveBeenCalledTimes(2)
    })

    it('does nothing more once the step has led off the cards', () => {
      service.leave()
      steppedBack('/rulings')
      service.leave()

      expect(back).toHaveBeenCalledTimes(1)
      expect(navigateByUrl).not.toHaveBeenCalled()
    })

    // A browser keeps a limited number of entries and a visitor can clear them: then the mark is
    // there and the page behind it is not, the browser goes nowhere and says nothing.
    it('is left for the list, in the card\'s place, when the step back is not heard of in time', () => {
      service.leave()
      jasmine.clock().tick(NOWHERE_AFTER - 1)
      expect(navigateByUrl).not.toHaveBeenCalled()
      jasmine.clock().tick(1)

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/', { replaceUrl: true })
    })

    it('is not left a second time once the step back was heard, however long the router then takes', () => {
      service.leave()
      popped()
      jasmine.clock().tick(NOWHERE_AFTER * 2)

      expect(navigateByUrl).not.toHaveBeenCalled()
    })

    it('can be left again after a step that came to nothing', () => {
      service.leave()
      jasmine.clock().tick(NOWHERE_AFTER)
      arrive('/')
      arrive('/card/182')
      service.leave()

      expect(back).toHaveBeenCalledTimes(2)
    })

    for (const [what, event] of [
      ['was cancelled', new NavigationCancel(2, '/', '')],
      ['failed', new NavigationError(2, '/', new Error('no'))],
      ['was skipped', new NavigationSkipped(2, '/', '')],
    ] as [string, unknown][]) {
      it(`can be left again when the router's move ${what}`, () => {
        service.leave()
        popped()
        events$.next(event)
        service.leave()

        expect(back).toHaveBeenCalledTimes(2)
      })
    }
  })

  // A link from elsewhere, a search engine, a bookmark, a new tab: nothing of the site is behind
  // the card, and a step back would leave the site.
  describe('a card the visit started on', () => {
    beforeEach(() => {
      fromSite.and.returnValue(false)
      arrive('/card/182')
    })

    it('is left for the list, which takes the card\'s place in the history', () => {
      service.leave()

      expect(navigateByUrl).toHaveBeenCalledOnceWith('/', { replaceUrl: true })
      expect(back).not.toHaveBeenCalled()
    })

    it('goes there once for a wish that is made twice', () => {
      service.leave()
      service.leave()

      expect(navigateByUrl).toHaveBeenCalledTimes(1)
    })

    it('starts no clock: there is no step back to wait for', () => {
      service.leave()
      arrive('/')
      jasmine.clock().tick(NOWHERE_AFTER * 2)

      expect(navigateByUrl).toHaveBeenCalledTimes(1)
    })

    // The mark is the entry's own, kept by the browser, so a card that is loaded again is still
    // what it was: read when the wish is made, not when the service is.
    it('is told from a card that was opened on the site at the moment of the wish', () => {
      fromSite.and.returnValue(true)
      service.leave()

      expect(back).toHaveBeenCalledTimes(1)
      expect(navigateByUrl).not.toHaveBeenCalled()
    })
  })

  // What lies over a card's page at an address of its own under the card's: the place that says
  // what a hand-made picture is asked to be, at the card's address with a name after it.
  describe('a place over a card\'s page', () => {
    const PLACE = '/card/263#draw-this-bird'

    describe('that was opened from the card\'s page', () => {
      beforeEach(() => arrive(PLACE))

      it('is left by the browser\'s own step back, which ends at the card\'s page as it was', () => {
        service.leaveOver('/card/263')

        expect(back).toHaveBeenCalledTimes(1)
        expect(navigateByUrl).not.toHaveBeenCalled()
      })

      it('goes one step for a wish that is made twice, for the second press of a double press and for a key that is held', () => {
        service.leaveOver('/card/263')
        service.leaveOver('/card/263')
        steppedBack('/card/263')
        arrive(PLACE)
        service.leaveOver('/card/263', new MouseEvent('click', { detail: 2 }))
        service.leaveOver('/card/263', new KeyboardEvent('keydown', { key: 'Escape', repeat: true }))

        expect(back).toHaveBeenCalledTimes(1)
      })

      it('puts the card\'s address in the place\'s stead when the step back is not heard of in time', () => {
        service.leaveOver('/card/263')
        jasmine.clock().tick(NOWHERE_AFTER)

        expect(navigateByUrl).toHaveBeenCalledOnceWith('/card/263', { replaceUrl: true })
      })

      it('starts no second step once the step back was heard, and leaves the card itself to its own wish', () => {
        service.leaveOver('/card/263')
        steppedBack('/card/263')
        jasmine.clock().tick(NOWHERE_AFTER * 2)

        expect(navigateByUrl).not.toHaveBeenCalled()
        // The card is then left as a card is.
        service.leave()
        expect(back).toHaveBeenCalledTimes(2)
      })
    })

    describe('that the visit started on, by a copied address', () => {
      beforeEach(() => {
        fromSite.and.returnValue(false)
        arrive(PLACE)
      })

      it('is left for the card\'s page, which takes its place in the history: no step back, which would leave the site', () => {
        service.leaveOver('/card/263')

        expect(navigateByUrl).toHaveBeenCalledOnceWith('/card/263', { replaceUrl: true })
        expect(back).not.toHaveBeenCalled()
      })

      it('goes there once for a wish that is made twice', () => {
        service.leaveOver('/card/263')
        service.leaveOver('/card/263')

        expect(navigateByUrl).toHaveBeenCalledTimes(1)
      })
    })

    for (const address of ['/', '/birdle', '/card/26', '/card/182#draw-this-bird']) {
      it(`does nothing while the address is not that card's (${address})`, () => {
        arrive(address)
        service.leaveOver('/card/263')
        jasmine.clock().tick(NOWHERE_AFTER * 2)

        expect(back).not.toHaveBeenCalled()
        expect(navigateByUrl).not.toHaveBeenCalled()
      })
    }
  })

  describe('while the address names no card', () => {
    for (const address of ['/', '/rulings', '/birdle']) {
      it(`does nothing at ${address}`, () => {
        arrive(address)
        service.leave()
        jasmine.clock().tick(NOWHERE_AFTER * 2)

        expect(back).not.toHaveBeenCalled()
        expect(navigateByUrl).not.toHaveBeenCalled()
      })
    }
  })
})
