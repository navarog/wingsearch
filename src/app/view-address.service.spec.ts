import { TestBed } from '@angular/core/testing'
import { DefaultUrlSerializer, NavigationEnd, NavigationSkipped, NavigationStart, Router } from '@angular/router'
import { Subject } from 'rxjs'
import { CookiesService } from './cookies.service'
import { tryFanArtFilter } from './store/fan-art-filter'
import { LANGUAGES, Language } from './store/languages'
import { tryRulesPage } from './store/rules-page'
import { AddressView, defaultQuery } from './store/view-address'
import { ListPlaceService } from './list-place'
import { FakeAddressBar } from './view-address.fake'
import { ADDRESS_BAR, BROWSER_LANGUAGES, SITE_LANGUAGES, ViewAddressService } from './view-address.service'
import { LenientUrlSerializer, ViewUrlStrategy } from './view-url-strategy'

// When the view goes into the address, and how: the rules a visitor meets as Back and Forward. What
// is written is store/view-address.spec.ts; the browser tests (e2e/view-address.spec.ts) check the
// same rules with a real address bar and the real router.
describe('ViewAddressService', () => {
  let bar: FakeAddressBar
  let cookieJar: { [name: string]: string }
  let routerEvents: Subject<unknown>
  /** The languages the visitor's browser asks for, and the site's languages, where a spec sets them. */
  let browser: string[] | undefined
  let languages: Language[] | undefined

  /** The service, as a page opened at `search` builds it: on the list, or on the page that `path` names. */
  function open(search = '', path = '/'): ViewAddressService {
    bar = new FakeAddressBar(search, path)
    TestBed.configureTestingModule({
      providers: [
        { provide: ADDRESS_BAR, useValue: bar },
        { provide: CookiesService, useValue: {
          getCookie: (name: string) => cookieJar[name] || '',
          setCookie: (name: string, value: string) => { cookieJar[name] = value },
        } },
        ...(browser ? [{ provide: BROWSER_LANGUAGES, useValue: browser }] : []),
        ...(languages ? [{ provide: SITE_LANGUAGES, useValue: languages }] : []),
        { provide: Router, useValue: { events: routerEvents } },
      ],
    })
    return TestBed.inject(ViewAddressService)
  }

  /** The page loaded again, or opened later: another service, with the cookies as they are by then. */
  const reopen = (search = '', path = '/'): ViewAddressService => {
    TestBed.resetTestingModule()
    return open(search, path)
  }

  /** The view the visitor is looking at after `change`: what SearchComponent hands over. */
  const changed = (address: ViewAddressService, change: (view: AddressView) => void): AddressView => {
    const view = address.current
    change(view)
    return view
  }

  const navigationEnds = () => routerEvents.next(new NavigationEnd(1, '/', '/'))

  // Many of these rules are tried with the Fan Art Pack filter as the filter that is switched: one
  // switch, one word in the address. The filter is hidden (store/fan-art-filter.ts), so they run
  // with it shown, as it is when the flag is set. The last describe is the site as it is while the
  // filter is hidden: what a visitor meets who comes with the filter in an address.
  beforeEach(() => {
    tryFanArtFilter(true)
    cookieJar = {}
    browser = undefined
    languages = undefined
    routerEvents = new Subject()
  })

  afterEach(() => tryFanArtFilter())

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

    it('takes a language cookie with nothing else stored: no answer to a question is waited for', () => {
      cookieJar = { language: 'de' }

      expect(open().current.language).toBe('de')
    })

    // Danish was `dk` and Japanese `jp` until the site took the languages' own codes, and a cookie
    // from then lasts 180 days from the visitor's last choice.
    it('reads a language cookie that holds a code the site once used', () => {
      cookieJar = { consent: 'granted', language: 'dk' }
      const address = open()

      expect(address.home.language).toBe('da')
      expect(address.current.language).toBe('da')
    })

    it('takes a language cookie that names no language of the site as English', () => {
      cookieJar = { consent: 'granted', language: 'xx' }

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

    // A typed range reports every letter, as a slider reported every move.
    it('is one entry for consecutive letters of one typed range, and a new one for the next range', () => {
      const address = open()
      address.show(changed(address, view => view.query.wingspan = { min: 4, max: 500 }))
      address.show(changed(address, view => view.query.wingspan = { min: 41, max: 500 }))
      address.show(changed(address, view => view.query.wingspan = { min: 41, max: 50 }))
      address.show(changed(address, view => view.query.points = { min: 0, max: 5 }))

      expect(bar.entries).toEqual(['', '?wingspan=41-50', '?points=0-5&wingspan=41-50'])
    })

    // A pill under the fields and the button for the flightless birds set the same range by a press:
    // the form ends the run before and after one, so that each is a step back of its own.
    it('is a new entry for a change of a typed range after the run was ended, and for the next letter after that', () => {
      const address = open()
      address.show(changed(address, view => view.query.points = { min: 3, max: 9 }))
      address.endRun()
      address.show(changed(address, view => view.query.points = { min: 5, max: 6 }))
      address.endRun()
      address.show(changed(address, view => view.query.points = { min: 5, max: 7 }))
      address.show(changed(address, view => view.query.points = { min: 5, max: 8 }))

      expect(bar.entries).toEqual(['', '?points=3-9', '?points=5-6', '?points=5-8'])
    })

    // A step is a button: each press is a choice of its own, as a press on a tile is.
    it('is a new entry for every press on a step', () => {
      const address = open()
      address.show(changed(address, view => view.query.eggs = { min: 2, max: 2 }))
      address.show(changed(address, view => view.query.eggs = { min: 2, max: 4, only: [2, 4] }))
      address.show(changed(address, view => view.query.eggs = { min: 2, max: 4 }))
      address.show(changed(address, view => view.query.foodCost = { min: 1, max: 1 }))

      expect(bar.entries).toEqual(['', '?eggs=2', '?eggs=2,4', '?eggs=2-4', '?eggs=2-4&cost=1'])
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
      cookieJar = { consent: 'denied' }
      const address = open()
      address.show(changed(address, view => view.query.main = 'Fischadler'))
      address.choose('de')
      address.show(changed(address, view => view.language = 'de'), false)

      expect(bar.entries).toEqual(['', '?find=Fischadler&lang=de'])

      // And typing on after it is a new step.
      address.show(changed(address, view => view.query.main = 'Fischadle'))

      expect(bar.entries).toEqual(['', '?find=Fischadler&lang=de', '?find=Fischadle&lang=de'])
    })

    it('a language the visitor keeps needs no parameter while nothing is searched for', () => {
      cookieJar = { consent: 'denied' }
      const address = open()
      address.choose('de')
      address.show(changed(address, view => view.language = 'de'), false)

      expect(bar.writes).toEqual([])
      expect(cookieJar.language).toBe('de')
    })
  })

  // What is remembered of a language, and where. A choice is a pick: in the picker, "English", or
  // "Keep <language>". It is kept in the cookie from the moment it is made, and nothing is asked
  // first. A language that an address only names is shown and not kept.
  describe('the language a visitor picks', () => {
    /** What SearchComponent does with a pick. */
    const pick = (address: ViewAddressService, language: string) => {
      address.choose(language)
      address.show(changed(address, view => view.language = language), false)
    }
    /** German as a language that has shipped with a printed edition behind it: shown by itself to a German browser. */
    const germanShips = () => {
      languages = LANGUAGES.map(one => one.code === 'de' ? { ...one, state: 'shipped' as const, edition: 'Feuerland' } : one)
      browser = ['de-DE', 'en']
    }

    it('English is kept at once, as `en`, on a first visit too, and the address stays plain', () => {
      germanShips()
      const address = open()
      expect(address.current.language).toBe('de')

      pick(address, 'en')

      expect(cookieJar).toEqual({ language: 'en' })
      expect(bar.writes).toEqual([])
      // A reload: from the cookie.
      expect(reopen().current.language).toBe('en')
    })

    it('picked, and back by the plain address: the picked language, and the visitor has said what they want', () => {
      germanShips()
      pick(open(), 'en')

      const later = reopen()

      expect(later.current.language).toBe('en')
      expect(later.saidLanguage()).toBe(true)
    })

    it('"Keep German" is kept like any pick, though German is what the plain address shows, and the address stays plain', () => {
      germanShips()
      const address = open()

      pick(address, 'de')

      expect(bar.writes).toEqual([])
      expect(cookieJar).toEqual({ language: 'de' })

      // A reload: German, from the cookie, and the address still says nothing.
      const again = reopen()
      navigationEnds()
      expect(again.current.language).toBe('de')
      expect(again.saidLanguage()).toBe(true)
      expect(bar.search()).toBe('')
    })

    it('a language the address only names is shown and not kept: it was no pick', () => {
      germanShips()
      const address = open('?lang=en')
      navigationEnds()

      expect(address.current.language).toBe('en')
      expect(cookieJar).toEqual({})
      // English is not what the plain address shows this visitor, so the address still says it.
      expect(bar.search()).toBe('?lang=en')
      // Back by the plain address: the browser's language again.
      const later = reopen()
      expect(later.current.language).toBe('de')
      expect(later.saidLanguage()).toBe(false)
    })

    it('a page view without a pick keeps nothing', () => {
      germanShips()
      const address = open()
      navigationEnds()
      address.show(changed(address, view => view.query.fanArt = true))

      expect(cookieJar).toEqual({})
    })

    it('a pick beside filters is kept, and the address goes on saying the filters alone', () => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      pick(address, 'fr')

      expect(cookieJar).toEqual({ language: 'fr' })
      expect(bar.search()).toBe('?fanart=on')
    })

    it('says whether the visitor has said what they want: by a cookie, by the address, by a pick', () => {
      expect(open().saidLanguage()).toBe(false)
      expect(reopen('?lang=fr').saidLanguage()).toBe(true)
      cookieJar = { consent: 'denied', language: 'en' }
      expect(reopen().saidLanguage()).toBe(true)
      cookieJar = {}
      const address = reopen()
      address.choose('en')
      expect(address.saidLanguage()).toBe(true)
    })

    it('a cookie that holds English is a choice: the browser\'s language is not shown by itself', () => {
      germanShips()
      cookieJar = { consent: 'denied', language: 'en' }

      const address = open()

      expect(address.visitor.chosen).toBe('en')
      expect(address.current.language).toBe('en')
    })

    it('a link with a search text and no language is English, whatever the browser asks for', () => {
      germanShips()

      expect(open('?find=heron').current.language).toBe('en')
    })
  })

  // The first visit's line and the picker stand in the list's form. A page view that opens anywhere
  // else has neither in reach, so there the language the site would follow the browser to is held
  // back until the list is seen: the router is at the list's own address and the form is listening.
  describe('a page view that opens off the list', () => {
    const OFF_THE_LIST: [string, string][] = [
      ['a card', '/card/182'], ['the rules question page', '/rulings'], ['the daily puzzle', '/birdle'],
    ]
    let moved: AddressView[]
    let step: number

    /** German as a language that has shipped with a printed edition behind it, and a browser that asks for it. */
    beforeEach(() => {
      languages = LANGUAGES.map(one => one.code === 'de' ? { ...one, state: 'shipped' as const, edition: 'Feuerland' } : one)
      browser = ['de-DE', 'en']
      moved = []
      step = 0
    })
    // The rules question page is one of those pages while the site has it (store/rules-page.ts), and
    // these specs are about the site with it. Without it its address is the list's: the last spec.
    beforeEach(() => tryRulesPage(true))
    afterEach(() => tryRulesPage())

    /** The router arrives at `url`: the entry is the router's own until the service has put the view back. */
    const arrives = (url: string, how: 'push' | 'replace' | 'first' = 'push') => {
      if (how !== 'first')
        bar.routerWrites('', how)
      routerEvents.next(new NavigationEnd(++step, url, url))
    }
    /** The list's form is on the page: it listens for as long as it is drawn. */
    const formDrawn = (address: ViewAddressService) => address.moved.subscribe(view => moved.push(view))
    /** A page opened at `path`, with the form behind it where a page has one, and the router arrived. */
    const opened = (path: string, search = '') => {
      const address = open(search, path)
      const form = path === '/birdle' ? null : formDrawn(address)
      arrives(path, 'first')
      return { address, form }
    }

    it('is English on a card, on the rules question page and on the daily puzzle, and says so to nobody', () => {
      for (const [page, path] of OFF_THE_LIST) {
        const { address } = opened(path)

        expect(address.current.language).withContext(page).toBe('en')
        expect(address.home.language).withContext(page).toBe('en')
        // The browser's language is still the one the site would follow: it is only held back.
        expect(address.visitor.followed).withContext(page).toBe('de')
        expect(address.saidLanguage()).withContext(page).toBe(false)
        expect(moved).withContext(page).toEqual([])
        expect(bar.search()).withContext(`${page}: the address stays plain`).toBe('')
        TestBed.resetTestingModule()
      }
    })

    it('is in the browser\'s language at once on the list, as it always was', () => {
      const address = open()
      formDrawn(address)
      arrives('/', 'first')

      expect(address.current.language).toBe('de')
      expect(moved).withContext('the form took the view when it was made').toEqual([])
      expect(bar.search()).toBe('')
    })

    it('without the rules question page is in the browser\'s language at once at the address that page had: it is the list\'s', () => {
      tryRulesPage(false)
      const address = open('', '/rulings')
      formDrawn(address)
      // The router turns the address to the list's.
      routerEvents.next(new NavigationEnd(++step, '/rulings', '/'))

      expect(address.current.language).toBe('de')
      expect(address.home.language).toBe('de')
      expect(moved).withContext('the form took the view when it was made').toEqual([])
    })

    it('shows the browser\'s language when a card is closed over the list: the form is told, once', () => {
      const { address } = opened('/card/182')

      // The cross of a card the visit started on puts the list in the card's place.
      arrives('/', 'replace')

      expect(moved.map(view => view.language)).toEqual(['de'])
      expect(moved[0].query).toEqual(defaultQuery())
      expect(address.current.language).toBe('de')
      expect(address.home.language).toBe('de')
      expect(address.saidLanguage()).withContext('the line is for a visitor who has not said').toBe(false)
      expect(bar.search()).withContext('German is what the plain address shows on the list').toBe('')
      expect(cookieJar).toEqual({})

      // From here on the page view is as one that opened on the list: a card, and the list again.
      arrives('/card/263')
      expect(address.current.language).toBe('de')
      arrives('/')

      expect(moved.length).toBe(1)
      expect(bar.search()).toBe('')
    })

    it('shows it when the rules question page is closed over the list', () => {
      const { address } = opened('/rulings')

      arrives('/')

      expect(moved.map(view => view.language)).toEqual(['de'])
      expect(address.current.language).toBe('de')
    })

    it('coming from the daily puzzle, shows it when the form is drawn, which is after the router has arrived', () => {
      const { address } = opened('/birdle')

      arrives('/')

      // The puzzle stood in the form's place: nobody listens yet, and nothing is given up.
      expect(address.current.language).toBe('en')
      expect(address.home.language).toBe('en')

      formDrawn(address)

      expect(moved.map(view => view.language)).toEqual(['de'])
      expect(address.current.language).toBe('de')
      expect(address.home.language).toBe('de')

      // Back on the puzzle, later in the same page view: in the language the list was seen in.
      arrives('/birdle')
      expect(address.current.language).toBe('de')
      expect(bar.search()).toBe('')
    })

    it('tells a form that is drawn later nothing a second time', () => {
      const { address } = opened('/birdle')
      arrives('/')
      const first = formDrawn(address)
      arrives('/birdle')
      first.unsubscribe()
      arrives('/')

      formDrawn(address)

      expect(moved.length).toBe(1)
    })

    it('holds it through every page that is not the list: card to card, the rules question, the puzzle', () => {
      const { address, form } = opened('/card/13')

      arrives('/card/77')
      arrives('/rulings')
      expect(address.current.language).toBe('en')
      // The puzzle takes the form's place.
      form.unsubscribe()
      arrives('/birdle')
      // Back, to the card: the form is drawn again, and the address is still a card's.
      bar.back()
      formDrawn(address)
      arrives('/rulings', 'first')
      bar.back()
      arrives('/card/77', 'first')

      expect(address.current.language).toBe('en')
      expect(address.home.language).toBe('en')
      expect(moved).toEqual([])
    })

    it('does not count the list as seen at a card\'s address that names no card, though the form is drawn there', () => {
      const { address } = opened('/card/99999')

      expect(address.current.language).toBe('en')
      expect(moved).toEqual([])

      arrives('/')

      expect(moved.map(view => view.language)).toEqual(['de'])
    })

    it('does not count a form that listens before the router has said where the page is', () => {
      const address = open('', '/card/182')

      formDrawn(address)

      expect(moved).toEqual([])
      expect(address.current.language).toBe('en')
    })

    it('reads filters alone in the browser\'s language once the list is seen, and keeps them', () => {
      const { address } = opened('/card/182', '?nest=platform')
      expect(address.current.language).toBe('en')
      expect(bar.search()).toBe('?nest=platform')

      arrives('/', 'replace')

      expect(moved.length).toBe(1)
      expect(moved[0].language).toBe('de')
      expect(moved[0].query.nest).toEqual({ ...defaultQuery().nest, bowl: false, cavity: false, ground: false, wild: false, none: false })
      expect(bar.search()).toBe('?nest=platform')
    })

    it('leaves a search text English when the list is seen, as a link with a text always was', () => {
      const { address } = opened('/card/182', '?find=osprey')

      arrives('/', 'replace')

      expect(moved).withContext('the view is the one the form has').toEqual([])
      expect(address.current.language).toBe('en')
      expect(address.current.query.main).toBe('osprey')
      expect(bar.search()).toBe('?find=osprey')
      // As in a page view that opens on the list with that text.
      expect(address.home.language).toBe('de')
      expect(reopen('?find=osprey').home.language).toBe('de')
    })

    it('follows a choice that is kept on every page, English like any other, and tells the form nothing', () => {
      for (const kept of ['de', 'en', 'fr']) {
        for (const [page, path] of [['the list', '/'], ...OFF_THE_LIST]) {
          cookieJar = { consent: 'denied', language: kept }
          moved = []
          const { address } = opened(path)

          expect(address.current.language).withContext(`${kept} kept, ${page}`).toBe(kept)
          expect(address.saidLanguage()).withContext(`${kept} kept, ${page}`).toBe(true)

          arrives('/')
          formDrawn(address)

          expect(address.current.language).withContext(`${kept} kept, ${page}, then the list`).toBe(kept)
          expect(moved).withContext(`${kept} kept, ${page}, then the list`).toEqual([])
          expect(bar.search()).withContext(`${kept} kept, ${page}, then the list`).toBe('')
          TestBed.resetTestingModule()
        }
      }
    })

    it('follows a language the address names on every page, and tells the form nothing', () => {
      for (const named of ['de', 'en', 'fr']) {
        for (const [page, path] of [['the list', '/'], ...OFF_THE_LIST]) {
          const where = `lang=${named}, ${page}`
          moved = []
          const address = open(`?lang=${named}`, path)

          // What the page is drawn in is read as the page opens (AppEffects).
          expect(address.current.language).withContext(where).toBe(named)
          expect(address.saidLanguage()).withContext(where).toBe(true)
          // Nothing is held back: the visitor's own language is the browser's, as on the list.
          expect(address.home.language).withContext(where).toBe('de')

          if (path !== '/birdle')
            formDrawn(address)
          arrives(path, 'first')
          arrives('/')
          if (path === '/birdle')
            formDrawn(address)

          expect(moved).withContext(`${where}, then the list`).toEqual([])
          // Every page but the puzzle goes on in the language the address named, and the address goes
          // on saying it where it is not the visitor's own. The puzzle's address carries nothing of
          // the list, a language included, so the list after it is in the visitor's own language.
          const afterPuzzle = path === '/birdle'
          expect(address.current.language).withContext(`${where}, then the list`).toBe(afterPuzzle ? 'de' : named)
          expect(bar.search()).withContext(`${where}, then the list`).toBe(afterPuzzle || named === 'de' ? '' : `?lang=${named}`)
          expect(cookieJar).withContext(`${where}: a language that is only named is not kept`).toEqual({})
          TestBed.resetTestingModule()
        }
      }
    })

    it('holds nothing back once the visitor has picked a language in the page view', () => {
      // The list drawn at a card's address that names no card has the picker in reach.
      for (const picked of ['en', 'de', 'fr']) {
        moved = []
        cookieJar = {}
        const { address } = opened('/card/99999')

        address.choose(picked)
        address.show(changed(address, view => view.language = picked), false)
        arrives('/')

        expect(address.current.language).withContext(picked).toBe(picked)
        expect(address.home.language).withContext(picked).toBe(picked)
        expect(moved).withContext(picked).toEqual([])
        expect(cookieJar).withContext(`${picked}: the pick is kept`).toEqual({ language: picked })
        expect(bar.search()).withContext(`${picked}: the pick is kept, so the address is plain`).toBe('')
        TestBed.resetTestingModule()
      }
    })

    it('keeps nothing while the language is held back, and nothing when the list is seen', () => {
      const { address } = opened('/birdle')

      expect(cookieJar).toEqual({})
      expect(address.current.language).toBe('en')
      expect(bar.search()).toBe('')

      arrives('/')
      formDrawn(address)

      expect(moved.map(view => view.language)).toEqual(['de'])
      expect(cookieJar).withContext('seeing the list is no choice').toEqual({})
      expect(bar.search()).toBe('')
    })

    it('starts again with a reload off the list: nothing is kept that says the list was seen', () => {
      opened('/card/182')
      arrives('/', 'replace')
      arrives('/card/263')

      const again = reopen('', '/card/263')

      expect(again.current.language).toBe('en')
    })

    it('has nothing to hold back for a browser the site shows English to', () => {
      for (const wanted of [['en-US', 'de'], ['pl'], ['xx']]) {
        browser = wanted
        moved = []
        const { address } = opened('/card/182')

        arrives('/')

        expect(address.current.language).withContext(wanted.join()).toBe('en')
        expect(moved).withContext(wanted.join()).toEqual([])
        TestBed.resetTestingModule()
      }
    })

    it('reads Back and Forward in English while the language is held back, and in the browser\'s language after', () => {
      const { address } = opened('/card/13')
      arrives('/card/77')
      bar.back()
      arrives('/card/13', 'first')

      expect(address.current.language).toBe('en')
      expect(moved).toEqual([])

      arrives('/')
      bar.back()
      arrives('/card/13', 'first')

      expect(address.current.language).toBe('de')
      expect(moved.length).withContext('told once, when the list was seen').toBe(1)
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

  })

  // The daily puzzle's address is the one people share, and the puzzle is no view of the list.
  describe('the daily puzzle', () => {
    it('has nothing of the list\'s view in its address, and Back finds the list as it was left', () => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      // The link in the list: the router pushes /birdle.
      bar.routerWrites('')
      routerEvents.next(new NavigationEnd(2, '/birdle', '/birdle'))

      expect(bar.entries).toEqual(['', '?fanart=on', ''])
      expect(address.current).toEqual({ query: defaultQuery(), language: 'en' })

      bar.back()
      routerEvents.next(new NavigationEnd(3, '/', '/'))

      expect(address.current.query.fanArt).toBe(true)
      expect(bar.entries).toEqual(['', '?fanart=on', ''])
    })

    it('opened from a card over a filtered list, still has a plain address', () => {
      const address = open('?find=heron')
      navigationEnds()
      bar.routerWrites('')
      routerEvents.next(new NavigationEnd(2, '/card/182', '/card/182'))
      expect(bar.search()).toBe('?find=heron')
      bar.routerWrites('')
      routerEvents.next(new NavigationEnd(3, '/birdle', '/birdle'))

      expect(bar.search()).toBe('')
      expect(address.current.query.main).toBe('')
    })

    // Since December 2026 a door of the band that leads from the puzzle back to the list shows the
    // list as it was left: the view, kept on the puzzle's own entry, and the place, handed to the
    // list that is drawn. Before, both doors led to the plain list. The browser tests walk it
    // (e2e/filters-kept-across-birdle.spec.ts).
    describe('and the list that was left for it', () => {
      const LEFT = '?find=heron&nest=platform'
      const PLACE = { y: 1200, cards: 60, filters: false }
      let step: number
      let places: ListPlaceService

      beforeEach(() => step = 0)

      /** The router goes somewhere by a link or a door of the site: it sets out, adds an entry of its own and arrives. */
      const goes = (url: string) => {
        routerEvents.next(new NavigationStart(++step, url, 'imperative'))
        bar.routerWrites('')
        routerEvents.next(new NavigationEnd(step, url, url))
      }
      /** Back or Forward: the address bar is at another entry, and the router follows. */
      const moves = (by: 'back' | 'forward', url: string) => {
        bar[by]()
        routerEvents.next(new NavigationStart(++step, url, 'popstate'))
        routerEvents.next(new NavigationEnd(step, url, url))
      }
      /** A page opened at `path` with `search`, and the router arrived there. */
      const opened = (search = '', path = '/') => {
        const address = open(search, path)
        places = TestBed.inject(ListPlaceService)
        routerEvents.next(new NavigationStart(++step, path, 'imperative'))
        routerEvents.next(new NavigationEnd(step, path, path))
        return address
      }
      /** The list is on the page and says where it stands; what is handed back takes it off the page. */
      const listDrawn = (place = PLACE) => places.says(() => place)
      /** A list with a view, left for the puzzle by its door. */
      const leftForThePuzzle = (search = LEFT) => {
        const address = opened(search)
        const gone = listDrawn()
        goes('/birdle')
        gone()
        bar.writes.length = 0
        return address
      }
      const plain = { query: defaultQuery(), language: 'en' }

      it('comes back when the router arrives at the list by a door, and is written on that entry in place', () => {
        const address = leftForThePuzzle()

        goes('/')

        expect(address.current.query.main).toBe('heron')
        expect(address.current.query.nest).toEqual({ bowl: false, cavity: false, ground: false, none: false, platform: true, wild: false })
        expect(bar.entries).toEqual([LEFT, '', LEFT])
        expect(bar.writes).withContext('one write, in place of the entry the router made').toEqual([['replace', LEFT]])
      })

      it('comes back whole: the sets and the language of a link\'s view, and no cookie is written', () => {
        const link = '?habitat=wetland&expansion=base,european&promo=uk&lang=de'
        const address = opened(link)
        const left = address.current
        const gone = listDrawn()
        goes('/birdle')
        gone()

        goes('/')

        expect(address.current).toEqual(left)
        expect(address.current.language).toBe('de')
        expect(address.current.query.expansion).toEqual({ core: true, european: true, oceania: false, asia: false, americas: false })
        expect(bar.search()).toBe(link)
        expect(cookieJar).toEqual({})
      })

      it('gives a visitor their own plain list back: the sets and the language they keep, with nothing written on the address', () => {
        cookieJar = { language: 'de', 'expansion.oceania': '0', 'expansion.promoUK': '0' }
        const address = opened('')
        const own = address.current
        expect(own.language).toBe('de')
        expect(own.query.expansion.oceania).toBe(false)
        const gone = listDrawn()
        goes('/birdle')
        gone()
        expect(bar.left().search).withContext('what the puzzle\'s entry keeps of a visitor\'s own plain list').toBe('')

        goes('/')

        expect(address.current).toEqual(own)
        expect(bar.search()).toBe('')
        expect(cookieJar).toEqual({ language: 'de', 'expansion.oceania': '0', 'expansion.promoUK': '0' })
      })

      it('leaves the puzzle\'s address plain: what was left is kept on the puzzle\'s entry, and `current` there is the plain view', () => {
        const address = leftForThePuzzle()

        expect(bar.entries).toEqual([LEFT, ''])
        expect(bar.writes).withContext('nothing is written to the puzzle\'s address').toEqual([])
        expect(bar.left()).toEqual({ search: LEFT, place: PLACE })
        expect(bar.kept).withContext('the list\'s own entry keeps nothing of it').toEqual([null, { search: LEFT, place: PLACE }])
        expect(address.current).toEqual(plain)
      })

      it('is not what Back and Forward show: the entry they reach has its own view', () => {
        const address = leftForThePuzzle()
        goes('/')
        // The list that came back is given another view in place, as a change of language is written.
        address.show(changed(address, view => view.query.main = 'owl'), false)
        expect(bar.entries).toEqual([LEFT, '', '?find=owl&nest=platform'])

        moves('back', '/birdle')
        expect(address.current).toEqual(plain)
        moves('forward', '/')
        expect(address.current.query.main).withContext('Forward: the entry\'s own view, not the one that was left').toBe('owl')
        moves('back', '/birdle')
        moves('back', '/')
        expect(address.current.query.main).withContext('Back to the list\'s first entry').toBe('heron')
        expect(bar.entries).toEqual([LEFT, '', '?find=owl&nest=platform'])
      })

      it('is the one the puzzle\'s entry was reached with, where two could be meant', () => {
        const address = leftForThePuzzle()
        goes('/')
        address.show(changed(address, view => view.query.main = 'owl'), false)
        moves('back', '/birdle')

        goes('/')

        expect(address.current.query.main).toBe('heron')
        expect(bar.entries).toEqual([LEFT, '', LEFT])
      })

      it('stays on the puzzle\'s entry when the router follows two steps of the history late, the older one ending in between', () => {
        const address = leftForThePuzzle()
        goes('/')
        // A search more on the list that came back, which is an entry more.
        address.show(changed(address, view => view.query.main = 'owl'))
        expect(bar.entries).toEqual([LEFT, '', LEFT, '?find=owl&nest=platform'])

        // Back twice in a hurry: the address bar is at the puzzle's entry before the router has followed the first step.
        bar.back()
        bar.back()
        // The router follows the first step now. It is at the list's address already, so it goes nowhere.
        routerEvents.next(new NavigationSkipped(++step, '/', ''))
        // And then the second, to the puzzle.
        routerEvents.next(new NavigationStart(++step, '/birdle', 'popstate'))
        routerEvents.next(new NavigationEnd(step, '/birdle', '/birdle'))
        expect(bar.left().search).withContext('what the puzzle\'s entry keeps').toBe(LEFT)

        goes('/')

        expect(address.current.query.main).toBe('heron')
      })

      it('is nothing for a page view that opens on the puzzle: the door leads to the plain list', () => {
        const address = opened('', '/birdle')

        goes('/')

        expect(address.current).toEqual(plain)
        expect(bar.search()).toBe('')
        expect(bar.writes).toEqual([])
        expect(places.again()).toBeNull()
      })

      it('is nothing beside an address: a page that opens on the list with a query shows that query', () => {
        const address = opened('?find=owl')

        expect(address.current.query.main).toBe('owl')
        expect(places.again()).toBeNull()
      })

      it('comes back after a reload on the puzzle: the service made anew takes what the entry keeps', () => {
        const address = open('', '/birdle')
        places = TestBed.inject(ListPlaceService)
        // The entry as a browser hands it back after a reload: it kept what was left.
        bar.keep({ search: LEFT, place: PLACE })
        routerEvents.next(new NavigationStart(++step, '/birdle', 'imperative'))
        routerEvents.next(new NavigationEnd(step, '/birdle', '/birdle'))
        expect(address.current).toEqual(plain)
        expect(bar.search()).toBe('')

        goes('/')

        expect(address.current.query.main).toBe('heron')
        expect(bar.search()).toBe(LEFT)
        expect(places.again()).toEqual({ ...PLACE, language: 'en' })
      })

      it('is not lost by Birdle\'s own door pressed on the puzzle, where the router has nothing to do', () => {
        const address = leftForThePuzzle()
        routerEvents.next(new NavigationStart(++step, '/birdle', 'imperative'))
        routerEvents.next(new NavigationSkipped(step, '/birdle', ''))
        expect(bar.left()).toEqual({ search: LEFT, place: PLACE })

        goes('/')

        expect(address.current.query.main).toBe('heron')
      })

      it('is the view of the list under a card, when the puzzle is reached from a card over a filtered list', () => {
        const address = opened(LEFT)
        const gone = listDrawn({ y: 640, cards: 40, filters: true })
        goes('/card/182')
        expect(bar.search()).toBe(LEFT)
        goes('/birdle')
        gone()
        expect(bar.left()).toEqual({ search: LEFT, place: { y: 640, cards: 40, filters: true } })

        goes('/')

        expect(address.current.query.main).toBe('heron')
        expect(bar.search()).withContext('the list, and no card').toBe(LEFT)
        expect(places.again()).toEqual({ y: 640, cards: 40, filters: true, language: 'en' })
      })

      it('is nothing for a card that lies over the puzzle, whose entry keeps nothing: a link in it leads to the plain list', () => {
        const address = leftForThePuzzle()
        // The puzzle's page adds an entry of its own for a guessed bird's card, at the puzzle's address.
        bar.routerWrites('')
        expect(bar.left()).toBeNull()

        goes('/card/403')

        expect(address.current).toEqual(plain)
        expect(bar.search()).toBe('')
        expect(places.again()).toBeNull()
      })

      it('is kept as the address had it: a language that is held back is given up as on any list that is seen, with no cookie', () => {
        // German as a language that has shipped with a printed edition behind it, and a browser that asks for it.
        languages = LANGUAGES.map(one => one.code === 'de' ? { ...one, state: 'shipped' as const, edition: 'Feuerland' } : one)
        browser = ['de-DE', 'en']
        const moved: AddressView[] = []
        // The page view opens on a card over a filtered list: the browser's language is held back.
        const address = opened('?habitat=wetland', '/card/182')
        const form = address.moved.subscribe(view => moved.push(view))
        expect(address.current.language).toBe('en')
        goes('/birdle')
        form.unsubscribe()

        goes('/')
        expect(address.current.language).withContext('the form is not drawn yet: nothing is given up').toBe('en')
        address.moved.subscribe(view => moved.push(view))

        expect(moved.map(view => view.language)).toEqual(['de'])
        expect(moved[0].query.stats.habitat).toEqual(address.current.query.stats.habitat)
        expect(address.current.language).toBe('de')
        expect(address.current.query.stats.habitat.wetland).toBe(1)
        expect(bar.search()).toBe('?habitat=wetland')
        expect(cookieJar).toEqual({})
      })

      it('tells the form nothing through `moved`: the form that is drawn anew takes the view as it takes any', () => {
        const moved: AddressView[] = []
        const address = opened(LEFT)
        const form = address.moved.subscribe(view => moved.push(view))
        const gone = listDrawn()
        goes('/birdle')
        form.unsubscribe()
        gone()

        goes('/')
        address.moved.subscribe(view => moved.push(view))

        expect(moved).toEqual([])
        expect(address.current.query.main).toBe('heron')
      })

      it('leads to the plain list where the browser refuses to keep it', () => {
        const address = opened(LEFT)
        bar.keep = () => { throw new Error('refused') }
        goes('/birdle')

        goes('/')

        expect(address.current).toEqual(plain)
      })

      describe('the place', () => {
        it('is noted when the list is left for the puzzle by its door, and kept with the view', () => {
          leftForThePuzzle()

          expect(bar.left().place).toEqual(PLACE)
        })

        it('is handed to the list that is drawn after a door, once, with the language of the view', () => {
          leftForThePuzzle()

          goes('/')

          expect(places.again()).toEqual({ ...PLACE, language: 'en' })
          expect(places.again()).toBeNull()
        })

        // Since December 2026 the browser's Back and Forward between the puzzle and the list it was
        // left for bring the list back where it was left, as a door does. Before, the place was
        // handed over only after a door: a list that Back reached from the puzzle stood at its top.
        it('is handed at Back to the list that was left and at Forward to the list a door made, each an entry that shows the view the puzzle\'s entry keeps', () => {
          leftForThePuzzle()

          moves('back', '/')
          expect(places.again()).withContext('Back to the list\'s first entry').toEqual({ ...PLACE, language: 'en' })
          expect(places.again()).withContext('once').toBeNull()

          moves('forward', '/birdle')
          goes('/')
          expect(places.again()).withContext('the door').toEqual({ ...PLACE, language: 'en' })
          moves('back', '/birdle')
          moves('forward', '/')
          expect(places.again()).withContext('Forward to the list\'s second entry').toEqual({ ...PLACE, language: 'en' })
        })

        it('is the place the puzzle\'s entry keeps, also for a list that Back and Forward reach more than once', () => {
          leftForThePuzzle()
          moves('back', '/')
          places.again()
          // The list stands somewhere else by now, and Forward leads to the puzzle: its entry keeps what it was reached with.
          const gone = listDrawn({ y: 40, cards: 18, filters: true })
          moves('forward', '/birdle')
          gone()

          moves('back', '/')

          expect(places.again()).toEqual({ ...PLACE, language: 'en' })
        })

        it('is handed at Back after a reload on the puzzle: the service made anew reads once what the entry keeps', () => {
          open('', '/birdle')
          places = TestBed.inject(ListPlaceService)
          // The history as a browser has it after a reload on the puzzle: the list's entry behind the puzzle's, which kept what was left.
          bar.entries = [LEFT, '']
          bar.kept = [null, { search: LEFT, place: PLACE }]
          bar.index = 1
          routerEvents.next(new NavigationStart(++step, '/birdle', 'imperative'))
          routerEvents.next(new NavigationEnd(step, '/birdle', '/birdle'))

          moves('back', '/')

          expect(places.again()).toEqual({ ...PLACE, language: 'en' })
        })

        it('goes by what a step of the history hands over with it: the state of the entry the step leads to', () => {
          leftForThePuzzle()
          moves('back', '/')
          places.again()
          // Forward to the puzzle. The router follows a step of the history a task later, and the
          // history can have gone on by then: the step says itself what its entry keeps.
          const handed = { y: 300, cards: 36, filters: true }
          bar.forward()
          routerEvents.next(new NavigationStart(++step, '/birdle', 'popstate', { navigationId: 2, listLeft: { search: LEFT, place: handed } }))
          routerEvents.next(new NavigationEnd(step, '/birdle', '/birdle'))

          moves('back', '/')

          expect(places.again()).toEqual({ ...handed, language: 'en' })
        })

        // What stays as it was, each of the three.
        it('is not handed at an entry with another view: two steps back from the puzzle, past the list that was left', () => {
          const address = opened('?nest=platform')
          address.show(changed(address, view => view.query.main = 'heron'))
          expect(bar.entries).toEqual(['?nest=platform', LEFT])
          const gone = listDrawn()
          goes('/birdle')
          gone()
          expect(bar.left()).toEqual({ search: LEFT, place: PLACE })

          bar.back()
          bar.back()
          routerEvents.next(new NavigationStart(++step, '/', 'popstate'))
          routerEvents.next(new NavigationEnd(step, '/', '/'))

          expect(address.current.query.main).withContext('the entry\'s own view').toBe('')
          expect(places.again()).toBeNull()
        })

        it('is not handed at an entry whose view was changed since the door led back to it: the entry\'s own view is shown', () => {
          const address = leftForThePuzzle()
          goes('/')
          places.again()
          address.show(changed(address, view => view.query.main = 'owl'), false)
          moves('back', '/birdle')

          moves('forward', '/')

          expect(address.current.query.main).toBe('owl')
          expect(places.again()).toBeNull()
        })

        it('is not handed after a puzzle that an address opened, whose entry keeps nothing: Forward to the list a door made', () => {
          opened('', '/birdle')
          goes('/')
          const gone = listDrawn()
          moves('back', '/birdle')
          gone()
          expect(bar.left()).toBeNull()

          moves('forward', '/')

          expect(places.again()).toBeNull()
        })

        it('is handed at Back to the list after a card lay over the puzzle: the puzzle\'s entry keeps it, and the card\'s entry keeps nothing', () => {
          leftForThePuzzle()
          // The puzzle's page adds an entry of its own for a guessed bird's card, at the puzzle's
          // address, and Back leaves that entry: the router has nothing to do either time.
          bar.routerWrites('')
          expect(bar.left()).toBeNull()
          bar.back()
          routerEvents.next(new NavigationSkipped(++step, '/birdle', ''))

          moves('back', '/')

          expect(places.again()).toEqual({ ...PLACE, language: 'en' })
        })

        it('is not handed to a list that is drawn later for another reason', () => {
          leftForThePuzzle()
          goes('/')

          goes('/card/182')
          goes('/')

          expect(places.again()).toBeNull()
        })

        it('is none where no list was on the page: the view comes back, and the list stands as a list that is drawn anew', () => {
          const address = opened(LEFT)
          goes('/birdle')
          expect(bar.left()).toEqual({ search: LEFT, place: null })

          goes('/')

          expect(address.current.query.main).toBe('heron')
          expect(places.again()).toBeNull()
        })

        it('is not noted when Forward leads to the puzzle: the entry keeps what it was reached with', () => {
          leftForThePuzzle()
          moves('back', '/')
          const gone = listDrawn({ y: 5, cards: 18, filters: true })

          moves('forward', '/birdle')
          gone()

          expect(bar.left()).toEqual({ search: LEFT, place: PLACE })
        })
      })
    })
  })

  // The visitor went to another site and came Back, and the browser had kept the page (its
  // back/forward cache): what they type from here on is a new step, as on a page loaded again.
  describe('a page the browser shows again as it was left', () => {
    it('ends a run of typing: the next letter is a new entry', () => {
      const address = open()
      address.show(changed(address, view => view.query.main = 'he'))
      address.show(changed(address, view => view.query.main = 'her'))
      bar.shownAgain()
      address.show(changed(address, view => view.query.main = 'hero'))

      expect(bar.entries).toEqual(['', '?find=her', '?find=hero'])
    })

    it('leaves the address as it is, the view in it', () => {
      const address = open('?utm_source=newsletter')
      address.show(changed(address, view => view.query.main = 'heron'))
      const writes = bar.writes.length

      bar.shownAgain()

      expect(bar.search()).toBe('?utm_source=newsletter&find=heron')
      expect(bar.writes.length).toBe(writes)
    })
  })

  describe('with the Fan Art Pack filter hidden', () => {
    beforeEach(() => tryFanArtFilter(false))

    it('opens an address that asks for the filter as the same view without it', () => {
      cookieJar = { consent: 'granted', language: 'fr', 'expansion.asia': '0' }
      const address = open('?find=heron&nest=bowl&eggs=2-4&fanart=on&expansion=base,european&lang=de')
      const { query, language } = address.current

      expect(query.fanArt).toBe(false)
      expect(query.main).toBe('heron')
      expect(query.nest).toEqual({ bowl: true, cavity: false, ground: false, none: false, platform: false, wild: false })
      expect(query.eggs).toEqual({ min: 2, max: 4 })
      expect(query.expansion).toEqual({ core: true, european: true, oceania: false, asia: false, americas: false })
      expect(query.promoPack).toEqual(defaultQuery().promoPack)
      expect(language).toBe('de')
      // What the visitor keeps is still theirs.
      expect(address.home.language).toBe('fr')
      expect(address.home.expansion.asia).toBe(false)
    })

    it('puts the address right in place once the router has settled: no new entry, and the rest as it was written', () => {
      open('?utm_source=x&find=heron&nest=bowl&fanart=on&lang=de')
      expect(bar.writes).toEqual([])

      navigationEnds()

      expect(bar.writes).toEqual([['replace', '?utm_source=x&find=heron&nest=bowl&lang=de']])
      expect(bar.entries).toEqual(['?utm_source=x&find=heron&nest=bowl&lang=de'])
    })

    it('opens the filter alone as the plain address', () => {
      const address = open('?fanart=on')
      navigationEnds()

      expect(address.current).toEqual({ query: defaultQuery(), language: 'en' })
      expect(bar.writes).toEqual([['replace', '']])
      expect(bar.entries).toEqual([''])
    })

    it('never writes the filter, for a view that asks for it either', () => {
      const address = open()
      address.show(changed(address, view => view.query.fanArt = true))
      address.show(changed(address, view => view.query.nest.bowl = false))
      navigationEnds()

      expect(bar.entries).toEqual(['', '?nest=cavity,ground,platform,wild,none'])
    })

    // The tab's earlier entries were made while the site had the filter, and the page was loaded
    // again since. Back reaches them in the page as it is now.
    describe('Back and Forward to an entry made while the site had the filter', () => {
      let address: ViewAddressService
      let moved: AddressView[]
      /** The router answers Back and Forward with an event when it has looked at the address. */
      const routerSettles = () => routerEvents.next(new NavigationSkipped(2, '/', ''))

      beforeEach(() => {
        address = open('?find=heron')
        navigationEnds()
        bar.entries = ['?fanart=on', '?find=owl&fanart=on&expansion=base', '?find=heron']
        bar.index = 2
        bar.writes = []
        moved = []
        address.moved.subscribe(view => moved.push(view))
      })

      it('show the entry\'s view without the filter', () => {
        bar.back()

        expect(moved.length).toBe(1)
        expect(moved[0].query.fanArt).toBe(false)
        expect(moved[0].query.main).toBe('owl')
        expect(moved[0].query.expansion).toEqual({ core: true, european: false, oceania: false, asia: false, americas: false })
        expect(address.current).toEqual(moved[0])

        routerSettles()
        bar.back()

        expect(moved[1]).toEqual({ query: defaultQuery(), language: 'en' })
      })

      it('put the entry\'s address right in place, and add no entry', () => {
        bar.back()
        routerSettles()

        expect(bar.entries).toEqual(['?fanart=on', '?find=owl&expansion=base', '?find=heron'])
        expect(bar.index).toBe(1)

        bar.back()
        routerSettles()

        expect(bar.entries).toEqual(['', '?find=owl&expansion=base', '?find=heron'])
        expect(bar.index).toBe(0)
        expect(bar.writes).toEqual([['replace', '?find=owl&expansion=base'], ['replace', '']])

        // And the way forward is through the same three entries, as they are now.
        bar.forward()
        routerSettles()
        bar.forward()
        routerSettles()

        expect(bar.entries).toEqual(['', '?find=owl&expansion=base', '?find=heron'])
        expect(bar.index).toBe(2)
        expect(moved.map(view => [view.query.main, view.query.fanArt]))
          .toEqual([['owl', false], ['', false], ['owl', false], ['heron', false]])
      })

      it('say nothing when the entry differs from the one before only in the filter', () => {
        bar.entries = ['?find=heron&fanart=on', '?find=heron']
        bar.index = 1
        bar.back()
        routerSettles()

        expect(moved).toEqual([])
        expect(bar.entries).toEqual(['?find=heron', '?find=heron'])
      })
    })
  })
})

// The question of the rules question page (`/rulings?ask=…`) is a visitor's own words in the address,
// as the search text is. It is written here and nowhere else, the way the view is.
describe('ViewAddressService, for the rules question', () => {
  let bar: FakeAddressBar
  let routerEvents: Subject<unknown>
  let navigations: number

  const PINK = '?ask=pink%20power'

  afterEach(() => tryFanArtFilter())
  // These are about the site that has the rules question page (store/rules-page.ts). What becomes
  // of a question in the address without it is in rules-page.spec.ts.
  beforeEach(() => tryRulesPage(true))
  afterEach(() => tryRulesPage())

  function open(search = ''): ViewAddressService {
    bar = new FakeAddressBar(search)
    routerEvents = new Subject()
    navigations = 0
    TestBed.configureTestingModule({
      providers: [
        { provide: ADDRESS_BAR, useValue: bar },
        { provide: CookiesService, useValue: { getCookie: () => '' } },
        { provide: Router, useValue: { events: routerEvents } },
      ],
    })
    return TestBed.inject(ViewAddressService)
  }

  /** The router has arrived at `url`. */
  const arrive = (url: string) => routerEvents.next(new NavigationEnd(++navigations, url, url))
  /** The router goes to `url`, with an entry of its own: an address without the question or the view. */
  const go = (url: string, others = '') => {
    bar.routerWrites(others)
    arrive(url)
  }

  it('is the one the page was opened with, before the router has said which page this is', () => {
    const address = open('?ask=Can+I+look+through+the+discard+pile%3F&utm_source=x')

    expect(address.question).toBe('Can I look through the discard pile?')
    expect(bar.writes).toEqual([])
  })

  it('is none on a page opened without one, and is not read from `q`', () => {
    expect(open('?find=heron').question).toBe('')
    TestBed.resetTestingModule()
    expect(open('?q=pink+power').question).toBe('')
  })

  it('stays in the address when the router has settled on the rules question page', () => {
    const address = open(PINK)
    arrive('/rulings')

    expect(address.question).toBe('pink power')
    expect(bar.entries).toEqual([PINK])
  })

  it('is taken out of the address of any other page', () => {
    // The view that stays behind is the Fan Art Pack filter, which the site has only with its flag
    // set (store/fan-art-filter.ts).
    tryFanArtFilter(true)
    const address = open('?ask=pink%20power&fanart=on')
    arrive('/card/182')

    expect(address.question).toBe('')
    expect(bar.entries).toEqual(['?fanart=on'])
  })

  it('is taken out of the address of any other page, and with it a Fan Art Pack filter that the site hides', () => {
    tryFanArtFilter(false)
    const address = open('?ask=pink%20power&fanart=on&nest=bowl')
    arrive('/card/182')

    expect(address.question).toBe('')
    expect(bar.entries).toEqual(['?nest=bowl'])
  })

  it('stays on the rules question page when the address also asks for a Fan Art Pack filter that the site hides', () => {
    tryFanArtFilter(false)
    const address = open('?ask=pink%20power&fanart=on')
    arrive('/rulings')

    expect(address.question).toBe('pink power')
    expect(bar.entries).toEqual([PINK])
  })

  it('is written in place of the entry that is there, however often it changes', () => {
    const address = open()
    arrive('/')
    go('/rulings')
    address.ask('p')
    address.ask('pink')
    address.ask('pink power')

    expect(address.question).toBe('pink power')
    expect(bar.entries).toEqual(['', PINK])
    expect(bar.writes).toEqual([['replace', '?ask=p'], ['replace', '?ask=pink'], ['replace', PINK]])
  })

  it('is taken out again when the box is emptied', () => {
    const address = open(PINK)
    arrive('/rulings')
    address.ask('')

    expect(bar.entries).toEqual([''])
  })

  it('is written after the parameters of others and before the view, and a change of view keeps it', () => {
    const address = open('?utm_source=x&find=Osprey')
    arrive('/')
    go('/rulings', '?utm_source=x')
    address.ask('pink power')
    expect(bar.search()).toBe('?utm_source=x&ask=pink%20power&find=Osprey')

    const view = address.current
    view.language = 'de'
    address.show(view, false)
    expect(bar.search()).toBe('?utm_source=x&ask=pink%20power&find=Osprey&lang=de')
    expect(address.question).toBe('pink power')
  })

  it('is not written on any other page', () => {
    const address = open()
    arrive('/card/182')
    address.ask('pink power')

    expect(bar.writes).toEqual([])
  })

  it('leaves the address when the router goes to a card, and the card\'s entry gets none', () => {
    const address = open(PINK)
    arrive('/rulings')
    go('/card/182')

    expect(address.question).toBe('')
    expect(bar.entries).toEqual([PINK, ''])
  })

  // The router on its way to `/rulings`, an address of its own without the question, and a question
  // asked before it has arrived. (A closed card went this way until a card was left by a step back.)
  it('asked while the router is still on its way to the page, is written when it arrives', () => {
    const address = open(PINK)
    arrive('/rulings')
    go('/card/182')
    bar.routerWrites('')
    address.ask('pink power')
    expect(bar.search()).toBe('')

    arrive('/rulings')

    expect(bar.entries).toEqual([PINK, '', PINK])
    expect(bar.writes).toEqual([['replace', PINK]])
  })

  describe('Back and Forward', () => {
    let address: ViewAddressService
    let moved: string[]

    beforeEach(() => {
      address = open(PINK)
      moved = []
      address.questionMoved.subscribe(question => moved.push(question))
      arrive('/rulings')
    })

    it('read the question of the entry they reach, before the router has moved', () => {
      go('/card/182')
      bar.back()

      expect(address.question).toBe('pink power')
    })

    it('have the question put back on the entry, which the router answers by writing its own address', () => {
      go('/card/182')
      bar.back()
      bar.routerWrites('', 'replace')
      arrive('/rulings')
      expect(bar.entries).toEqual([PINK, ''])

      bar.forward()
      bar.routerWrites('', 'replace')
      arrive('/card/182')
      expect(bar.entries).toEqual([PINK, ''])
      expect(address.question).toBe('')
    })

    // Two entries of the page that differ only in the question. The page never leaves two behind (a
    // question is written in place of its entry); should the history hold them all the same, the
    // router has nothing to do, so nothing but this says that the question is another.
    it('say so when they reach another question on the same page, once the router has settled', () => {
      bar.routerWrites(PINK)
      address.ask('brown power')
      bar.back()
      expect(moved).toEqual([])

      routerEvents.next(new NavigationSkipped(++navigations, '/rulings', ''))

      expect(moved).toEqual(['pink power'])
      expect(address.question).toBe('pink power')
    })

    it('say nothing when the question is the same, or when the entry is another page\'s', () => {
      bar.routerWrites(PINK)
      bar.back()
      routerEvents.next(new NavigationSkipped(++navigations, '/rulings', ''))
      go('/')
      bar.back()
      bar.forward()
      arrive('/')

      expect(moved).toEqual([])
    })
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

  // So the router never writes the question, and the page a card closes onto is `/rulings`.
  it('takes the rules question out of it too', () => {
    expect(routed('/rulings?ask=Can%20I%20look%20through%20the%20discard%20pile%3F')).toBe('/rulings')
    expect(routed('/rulings?utm_source=x&ask=pink+power&find=heron')).toBe('/rulings?utm_source=x')
    // `q` is not the site's: it stays as whoever wrote it left it.
    expect(routed('/rulings?q=pink')).toBe('/rulings?q=pink')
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
