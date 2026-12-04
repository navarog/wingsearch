import { TestBed, fakeAsync, tick } from '@angular/core/testing'
import { DefaultUrlSerializer, NavigationEnd, NavigationSkipped, NavigationStart, Router } from '@angular/router'
import { Subject } from 'rxjs'
import { AnalyticsService } from './analytics.service'
import { CookiesService } from './cookies.service'
import { AddressView, defaultQuery } from './store/view-address'
import { FakeAddressBar } from './view-address.fake'
import { ADDRESS_BAR, ViewAddressService } from './view-address.service'
import { LenientUrlSerializer, ViewUrlStrategy } from './view-url-strategy'

// When the view goes into the address, and how: the rules a visitor meets as Back and Forward. What
// is written is store/view-address.spec.ts; the browser tests (e2e/view-address.spec.ts) check the
// same rules with a real address bar and the real router.
describe('ViewAddressService', () => {
  let bar: FakeAddressBar
  let cookieJar: { [name: string]: string }
  let routerEvents: Subject<unknown>
  let analytics: jasmine.SpyObj<AnalyticsService>

  /** The service, as a page opened at `search` builds it. */
  function open(search = ''): ViewAddressService {
    bar = new FakeAddressBar(search)
    TestBed.configureTestingModule({
      providers: [
        { provide: ADDRESS_BAR, useValue: bar },
        { provide: CookiesService, useValue: {
          getCookie: (name: string) => cookieJar[name] || '',
          hasConsent: () => !!cookieJar.consent,
        } },
        { provide: AnalyticsService, useValue: analytics },
        { provide: Router, useValue: { events: routerEvents } },
      ],
    })
    return TestBed.inject(ViewAddressService)
  }

  /** The view the visitor is looking at after `change`: what SearchComponent hands over. */
  const changed = (address: ViewAddressService, change: (view: AddressView) => void): AddressView => {
    const view = address.current
    change(view)
    return view
  }

  const navigationEnds = () => routerEvents.next(new NavigationEnd(1, '/', '/'))

  beforeEach(() => {
    cookieJar = {}
    routerEvents = new Subject()
    analytics = jasmine.createSpyObj('AnalyticsService', ['pageAddress', 'cameFromView'])
    analytics.cameFromView.and.returnValue(false)
  })

  describe('opening the page', () => {
    it('at the plain address shows nothing filtered, and writes nothing', () => {
      const address = open()
      navigationEnds()

      expect(address.current).toEqual({ query: defaultQuery(), language: 'en' })
      expect(bar.writes).toEqual([])
    })

    it('at the plain address shows the sets and the language the visitor keeps in cookies', () => {
      cookieJar = { consent: 'granted', language: 'de', 'expansion.oceania': '0', 'expansion.promoUK': '0' }
      const address = open()
      navigationEnds()

      expect(address.current.language).toBe('de')
      expect(address.current.query.expansion).toEqual({ core: true, european: true, oceania: false, asia: true, americas: true })
      expect(address.current.query.promoPack.promoUK).toBe(false)
      expect(address.home.expansion.oceania).toBe(false)
      expect(bar.writes).toEqual([])
    })

    it('does not take a language cookie that was stored without an answer to the banner', () => {
      cookieJar = { language: 'de' }

      expect(open().current.language).toBe('en')
    })

    it('with parameters shows what they say, whatever the cookies hold', () => {
      cookieJar = { consent: 'granted', language: 'de', 'expansion.oceania': '0' }
      const address = open('?nest=platform&lang=fr')

      expect(address.current.query.nest).toEqual({ bowl: false, cavity: false, ground: false, none: false, platform: true, wild: false })
      expect(address.current.query.expansion.oceania).toBe(true)
      expect(address.current.language).toBe('fr')
      // What the visitor keeps is still theirs.
      expect(address.home.expansion.oceania).toBe(false)
      expect(address.home.language).toBe('de')
    })

    it('tidies the address in place once the router has settled, and not before', () => {
      open('?beak=LEFT&nest=burrow&utm_source=x&eggs=4-2')
      expect(bar.writes).toEqual([])

      navigationEnds()

      expect(bar.writes).toEqual([['replace', '?utm_source=x&beak=left&eggs=2-4']])
      expect(bar.entries).toEqual(['?utm_source=x&beak=left&eggs=2-4'])
    })

    it('hands out copies of the view, so the form can change its own', () => {
      const address = open('?find=owl')
      address.current.query.main = 'changed'

      expect(address.current.query.main).toBe('owl')
    })
  })

  describe('a change of view', () => {
    it('is a new history entry for every filter', () => {
      const address = open()
      address.show(changed(address, view => view.query.nest.bowl = false))
      address.show(changed(address, view => view.query.colors.brown = false))
      address.show(changed(address, view => view.query.stats.habitat.wetland = 1))

      expect(bar.writes.map(([how]) => how)).toEqual(['push', 'push', 'push'])
      expect(bar.entries).toEqual([
        '',
        '?nest=cavity,ground,platform,wild,none',
        '?power=pink,white,teal,yellow&nest=cavity,ground,platform,wild,none',
        '?habitat=wetland&power=pink,white,teal,yellow&nest=cavity,ground,platform,wild,none',
      ])
    })

    it('is one entry for a search however many letters it has', () => {
      const address = open()
      for (const text of ['h', 'he', 'her', 'hero', 'heron'])
        address.show(changed(address, view => view.query.main = text))

      expect(bar.writes.map(([how]) => how)).toEqual(['push', 'replace', 'replace', 'replace', 'replace'])
      expect(bar.entries).toEqual(['', '?find=heron'])
    })

    it('is one entry for consecutive moves of one slider, and a new one for the next slider', () => {
      const address = open()
      address.show(changed(address, view => view.query.eggs = { min: 1, max: 6 }))
      address.show(changed(address, view => view.query.eggs = { min: 2, max: 6 }))
      address.show(changed(address, view => view.query.eggs = { min: 2, max: 4 }))
      address.show(changed(address, view => view.query.points = { min: 0, max: 5 }))

      expect(bar.entries).toEqual(['', '?eggs=2-4', '?eggs=2-4&points=0-5'])
    })

    it('starts a new entry for a search after a filter, and for a search continued after one', () => {
      const address = open()
      address.show(changed(address, view => view.query.main = 'he'))
      address.show(changed(address, view => view.query.fanArt = true))
      address.show(changed(address, view => view.query.main = 'her'))
      address.show(changed(address, view => view.query.main = 'hero'))

      expect(bar.entries).toEqual(['', '?find=he', '?find=he&fanart=on', '?find=hero&fanart=on'])
    })

    it('starts a new entry when two things change at once, as Reset does', () => {
      const address = open()
      address.show(changed(address, view => view.query.main = 'heron'))
      address.show(changed(address, view => view.query.eggs = { min: 2, max: 6 }))
      address.show({ query: defaultQuery(), language: 'en' })
      address.show(changed(address, view => { view.query.main = 'owl'; view.query.fanArt = true }))

      expect(bar.entries).toEqual(['', '?find=heron', '?find=heron&eggs=2-6', '', '?find=owl&fanart=on'])
    })

    // A chip removed from a sentence (store/sentence-search.ts): its words are plain text from then on.
    it('starts a new entry for a chip removed from a sentence, and Back hands the form the view with the chip', () => {
      const address = open()
      const moved: AddressView[] = []
      address.moved.subscribe(view => moved.push(view))
      for (const text of ['cheap wetland bird', 'cheap wetland birds'])
        address.show(changed(address, view => view.query.main = text))
      address.show(changed(address, view => view.query.asText = ['wetland']))

      expect(bar.entries).toEqual(['', '?find=cheap%20wetland%20birds', '?find=cheap%20wetland%20birds&plain=wetland'])

      bar.back()

      expect(moved.map(view => [view.query.main, view.query.asText])).toEqual([['cheap wetland birds', []]])
    })

    // The form forgets a removed chip when its words leave the search box, in the same change as the
    // letter that took them out. That is still typing, not a filter switched beside the text.
    it('keeps typing one entry when a letter takes a removed chip\'s words out of the search', () => {
      const address = open()
      address.show(changed(address, view => view.query.main = 'cheap wetland birds'))
      address.show(changed(address, view => view.query.asText = ['wetland']))
      address.show(changed(address, view => view.query.main = 'cheap wetland birds t'))
      address.show(changed(address, view => { view.query.main = 'cheap wetlan birds t'; view.query.asText = [] }))
      address.show(changed(address, view => view.query.main = 'cheap wetla birds t'))

      expect(bar.entries).toEqual([
        '', '?find=cheap%20wetland%20birds', '?find=cheap%20wetland%20birds&plain=wetland', '?find=cheap%20wetla%20birds%20t',
      ])
    })

    it('writes nothing when the address already says it', () => {
      const address = open('?fanart=on')
      address.show(address.current)

      expect(bar.writes).toEqual([])
    })

    it('keeps the parameters that are not the view\'s', () => {
      const address = open('?utm_source=newsletter')
      address.show(changed(address, view => view.query.fanArt = true))
      address.show(changed(address, view => view.query.fanArt = false))

      expect(bar.entries).toEqual(['?utm_source=newsletter', '?utm_source=newsletter&fanart=on', '?utm_source=newsletter'])
    })

    it('survives a browser that refuses to change the address, and writes the whole view with the next change', () => {
      const address = open()
      const write = spyOn(bar, 'write').and.throwError('The operation is insecure.')

      expect(() => address.show(changed(address, view => view.query.fanArt = true))).not.toThrow()
      expect(address.current.query.fanArt).toBe(true)
      expect(bar.search()).toBe('')

      write.and.callThrough()
      address.show(changed(address, view => view.query.nest.bowl = false))

      expect(bar.search()).toBe('?nest=cavity,ground,platform,wild,none&fanart=on')
    })

    it('still adds the step of a run whose first letter the browser refused', () => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      const write = spyOn(bar, 'write').and.throwError('The operation is insecure.')
      address.show(changed(address, view => view.query.main = 'h'))
      write.and.callThrough()
      address.show(changed(address, view => view.query.main = 'he'))
      address.show(changed(address, view => view.query.main = 'her'))

      // Not ['', '?find=her&fanart=on']: the entry before the run is still there to go back to.
      expect(bar.entries).toEqual(['', '?fanart=on', '?find=her&fanart=on'])
    })

    it('tells Analytics the address before it is written', () => {
      const address = open()
      analytics.pageAddress.and.callFake(() => expect(bar.search()).toBe(''))
      address.show(changed(address, view => view.query.fanArt = true))

      expect(analytics.pageAddress).toHaveBeenCalledOnceWith('?fanart=on')
      expect(bar.search()).toBe('?fanart=on')
    })
  })

  describe('the visitor\'s own sets and language', () => {
    it('leave the plain address plain when they change', () => {
      const address = open()
      address.home.expansion = { ...address.home.expansion, oceania: false }
      address.show(changed(address, view => view.query.expansion.oceania = false))

      expect(bar.writes).toEqual([])
    })

    it('are written out beside a filter', () => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      address.home.expansion = { ...address.home.expansion, oceania: false }
      address.show(changed(address, view => view.query.expansion.oceania = false))

      expect(bar.entries).toEqual(['', '?fanart=on', '?fanart=on&expansion=base,european,asia,americas'])
    })

    it('a change of language is written in place, not as a step', () => {
      const address = open()
      address.show(changed(address, view => view.query.main = 'Fischadler'))
      address.home.language = 'de'
      address.show(changed(address, view => view.language = 'de'), false)

      expect(bar.entries).toEqual(['', '?find=Fischadler&lang=de'])

      // And typing on after it is a new step.
      address.show(changed(address, view => view.query.main = 'Fischadle'))

      expect(bar.entries).toEqual(['', '?find=Fischadler&lang=de', '?find=Fischadle&lang=de'])
    })

    it('a language needs no parameter while nothing is searched for', () => {
      const address = open()
      address.home.language = 'de'
      address.show(changed(address, view => view.language = 'de'), false)

      expect(bar.writes).toEqual([])
    })
  })

  describe('Back and Forward', () => {
    let address: ViewAddressService
    let moved: AddressView[]

    beforeEach(() => {
      address = open()
      moved = []
      address.moved.subscribe(view => moved.push(view))
      address.show(changed(address, view => view.query.nest.bowl = false))
      address.show(changed(address, view => view.query.fanArt = true))
    })

    it('show the view of the entry they reach', () => {
      bar.back()

      expect(moved.length).toBe(1)
      expect(moved[0].query.fanArt).toBe(false)
      expect(moved[0].query.nest.bowl).toBe(false)
      expect(address.current).toEqual(moved[0])

      bar.back()

      expect(moved[1]).toEqual({ query: defaultQuery(), language: 'en' })

      bar.forward()
      bar.forward()

      expect(moved[3].query.fanArt).toBe(true)
      expect(bar.writes.length).withContext('reading an entry writes nothing').toBe(2)
    })

    it('say nothing when the entry they reach has the same view, as a card over the list does', () => {
      bar.routerWrites('')
      navigationEnds()
      bar.back()
      bar.forward()

      expect(moved).toEqual([])
    })

    it('end a run of typing: the next letter is a new entry', () => {
      address.show(changed(address, view => view.query.main = 'he'))
      address.show(changed(address, view => view.query.main = 'her'))
      bar.back()
      bar.forward()
      address.show(changed(address, view => view.query.main = 'hero'))

      expect(bar.entries.slice(-2)).toEqual([
        '?find=her&nest=cavity,ground,platform,wild,none&fanart=on', '?find=hero&nest=cavity,ground,platform,wild,none&fanart=on',
      ])
    })

    it('read a plain entry as the sets the visitor has now, not the ones they had when it was made', () => {
      address.home.expansion = { ...address.home.expansion, asia: false }
      bar.back()
      bar.back()

      expect(moved[1].query.expansion.asia).toBe(false)
    })
  })

  describe('a card', () => {
    // The router pushes /card/<id> and, on closing, /: addresses of its own, without the view.
    it('gets the view put back on the entry the router made, in place', () => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      bar.routerWrites('')
      expect(bar.search()).toBe('')

      navigationEnds()

      expect(bar.entries).toEqual(['', '?fanart=on', '?fanart=on'])
      expect(bar.writes[bar.writes.length - 1]).toEqual(['replace', '?fanart=on'])
    })

    it('gets it back after Back and Forward too, which the router answers by writing the address again', () => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      bar.routerWrites('')
      navigationEnds()
      bar.back()
      bar.routerWrites('', 'replace')
      routerEvents.next(new NavigationEnd(2, '/', '/'))

      expect(bar.entries).toEqual(['', '?fanart=on', '?fanart=on'])
      expect(bar.index).toBe(1)
    })

    it('gets it back when the router decides there is nothing to do', () => {
      const address = open('?fanart=on')
      bar.routerWrites('', 'replace')
      routerEvents.next(new NavigationSkipped(1, '/', ''))

      expect(bar.search()).toBe('?fanart=on')
      expect(address.current.query.fanArt).toBe(true)
    })

    it('is not touched while the navigation is still under way', () => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      bar.routerWrites('')
      routerEvents.next(new NavigationStart(1, '/card/5'))

      expect(bar.search()).toBe('')
    })

    it('ends a run of typing when it is opened or closed: a search typed on afterwards is a new entry', () => {
      const address = open()
      navigationEnds()
      address.show(changed(address, view => view.query.main = 'os'))
      address.show(changed(address, view => view.query.main = 'osp'))
      bar.routerWrites('')
      routerEvents.next(new NavigationEnd(2, '/card/182', '/card/182'))
      bar.routerWrites('')
      routerEvents.next(new NavigationEnd(3, '/', '/'))
      address.show(changed(address, view => view.query.main = 'ospr'))

      // The list, the card, the list after the card, and the search typed on.
      expect(bar.entries).toEqual(['', '?find=osp', '?find=osp', '?find=osp', '?find=ospr'])
    })

    it('does not end a run when the router stays where it is: the page opening, a link to the open card', () => {
      const address = open()
      address.show(changed(address, view => view.query.main = 'o'))
      navigationEnds()
      address.show(changed(address, view => view.query.main = 'os'))
      routerEvents.next(new NavigationEnd(2, '/', '/'))
      routerEvents.next(new NavigationSkipped(3, '/', ''))
      address.show(changed(address, view => view.query.main = 'osp'))

      expect(bar.entries).toEqual(['', '?find=osp'])
    })

    it('has Analytics told the page address after every navigation', () => {
      open()
      navigationEnds()

      expect(analytics.pageAddress).toHaveBeenCalledOnceWith()
    })
  })

  // The visitor went to another site and came Back, and the browser had kept the page (its
  // back/forward cache). Scripts on the page are told, and a tag may report a page view of the
  // address bar as it is at that moment, whatever page address it was given.
  describe('a page the browser shows again as it was left', () => {
    it('has no view in its address while other scripts hear of it, and has it back right after', fakeAsync(() => {
      const address = open('?utm_source=newsletter')
      address.show(changed(address, view => view.query.main = 'heron'))
      address.show(changed(address, view => view.query.fanArt = true))
      const entries = bar.entries.length

      expect(bar.shownAgain()).toBe('?utm_source=newsletter')
      tick()

      expect(bar.search()).toBe('?utm_source=newsletter&find=heron&fanart=on')
      expect(address.current.query.main).toBe('heron')
      expect(bar.entries.length).withContext('no step is added for it').toBe(entries)
      expect(bar.writes.slice(-2)).toEqual([
        ['replace', '?utm_source=newsletter'], ['replace', '?utm_source=newsletter&find=heron&fanart=on'],
      ])
    }))

    it('is left as it is when its address holds no view', fakeAsync(() => {
      open('?utm_source=newsletter')

      expect(bar.shownAgain()).toBe('?utm_source=newsletter')
      tick()

      expect(bar.writes).toEqual([])
    }))

    it('is kept from the other scripts when the browser refuses to change the address', fakeAsync(() => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      spyOn(bar, 'write').and.throwError('The operation is insecure.')

      expect(bar.shownAgain()).toBeNull()
      tick()

      expect(bar.search()).toBe('?fanart=on')
    }))

    it('is kept from them when the browser drops the change without a word', fakeAsync(() => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      spyOn(bar, 'write')

      expect(bar.shownAgain()).toBeNull()
      tick()

      expect(bar.search()).toBe('?fanart=on')
    }))

    // A tag names the page the visitor first came from with such a page view, and reads it from
    // the browser: a card opened in a new tab from a filtered list came from that list.
    it('is kept from them when the page the visitor first came from is a view of this site', fakeAsync(() => {
      const address = open()
      analytics.cameFromView.and.returnValue(true)

      expect(bar.shownAgain()).withContext('at the plain address').toBeNull()

      address.show(changed(address, view => view.query.fanArt = true))
      expect(bar.shownAgain()).withContext('at a view').toBeNull()
      tick()

      expect(bar.writes).withContext('the address is not touched for it').toEqual([['push', '?fanart=on']])
    }))

    it('ends a run of typing: the next letter is a new entry', fakeAsync(() => {
      const address = open()
      address.show(changed(address, view => view.query.main = 'he'))
      address.show(changed(address, view => view.query.main = 'her'))
      bar.shownAgain()
      tick()
      address.show(changed(address, view => view.query.main = 'hero'))

      expect(bar.entries).toEqual(['', '?find=her', '?find=hero'])
    }))
  })
})

describe('ViewUrlStrategy', () => {
  const urls = new DefaultUrlSerializer()
  const strategy = new ViewUrlStrategy()
  const routed = (url: string) => urls.serialize(strategy.extract(urls.parse(url)))

  it('takes the view out of the address the router routes on', () => {
    expect(routed('/card/182?find=heron&nest=bowl,cavity&eggs=2-4&lang=de')).toBe('/card/182')
    expect(routed('/?fanart=on')).toBe('/')
  })

  it('leaves the path, the fragment and the parameters of others', () => {
    expect(routed('/card/182?utm_source=x&find=heron&fbclid=y#rulings')).toBe('/card/182?utm_source=x&fbclid=y#rulings')
  })

  it('hands back the very same address when there is nothing of the view in it', () => {
    const url = urls.parse('/card/182?utm_source=x')

    expect(strategy.extract(url)).toBe(url)
  })

  it('lets the router write its own address, without the view', () => {
    const url = urls.parse('/card/182')

    expect(strategy.merge(url)).toBe(url)
    expect(strategy.shouldProcessUrl()).toBe(true)
  })
})

describe('LenientUrlSerializer', () => {
  const urls = new LenientUrlSerializer()
  const plain = new DefaultUrlSerializer()

  it('routes an address on its path alone when its query string cannot be read', () => {
    expect(() => plain.parse('/card/182?find=%')).toThrow()
    expect(urls.serialize(urls.parse('/card/182?find=%'))).toBe('/card/182')
    expect(urls.serialize(urls.parse('/card/182?find=heron&utm_source=%E0%A4%A#rulings'))).toBe('/card/182')
    expect(urls.serialize(urls.parse('/?find=%'))).toBe('/')
  })

  it('reads every other address as the router always did', () => {
    for (const url of ['/', '/card/182', '/card/182?find=heron%20x&nest=bowl,cavity#rulings', '/?utm_source=news+letter'])
      expect(urls.serialize(urls.parse(url))).toBe(plain.serialize(plain.parse(url)))
  })

  it('still refuses an address whose path it cannot read, as the router always did', () => {
    expect(() => urls.parse('/card/%')).toThrow()
  })
})
