import { TestBed } from '@angular/core/testing'
import { NavigationEnd, Router } from '@angular/router'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Subject } from 'rxjs'
import { AnalyticsService } from './analytics.service'
import { CookiesService } from './cookies.service'
import { CountShown } from './count-shown'
import { CountService } from './count.service'
import { LANGUAGES, Language } from './store/languages'
import { tryRulesPage } from './store/rules-page'
import { FakeAddressBar } from './view-address.fake'
import { ADDRESS_BAR, BROWSER_LANGUAGES, SITE_LANGUAGES, ViewAddressService } from './view-address.service'
import Today from '../../test/languages-today.json'

// Which language the count without cookies is told the site is shown in, and when: the one a
// visit starts in once its words are on the page, and another when a visitor has picked it.
describe('CountShown', () => {
  let shownIn: jasmine.Spy
  let store: MockStore

  /** A visit that starts with this language asked for: by the visitor's own choice of an earlier visit, or by a link. */
  function start(asked: string) {
    shownIn = jasmine.createSpy('shownIn')
    TestBed.configureTestingModule({
      providers: [
        { provide: CountService, useValue: { shownIn } },
        { provide: ViewAddressService, useValue: { current: { language: asked } } },
        provideMockStore({ initialState: { app: { language: 'en' } } }),
      ],
    })
    store = TestBed.inject(MockStore)
    TestBed.inject(CountShown).follow()
  }
  const shows = (language: string) => store.setState({ app: { language } })
  const told = () => shownIn.calls.allArgs().map(([code]) => code)

  it('tells English at once for a visit that starts in English', () => {
    start('en')

    expect(told()).toEqual(['en'])
  })

  it('tells nothing while the words of another language are on their way, and that language when they are on the page', () => {
    start('de')
    expect(told()).toEqual([])

    shows('de')
    expect(told()).toEqual(['de'])
  })

  it('never tells English for the moment before another language\'s words arrive', () => {
    start('ja')
    // The store changes for other reasons meanwhile, and still says English.
    store.setState({ app: { language: 'en', query: {} } })
    store.setState({ app: { language: 'en', displayedCards: [] } })

    expect(told()).toEqual([])
  })

  it('tells a language whose file never arrives nothing at all: the page stays as it is', () => {
    start('pl')

    expect(told()).toEqual([])
  })

  it('tells the language a visitor picks once its words are on the page, and English when they go back to it', () => {
    start('en')

    shows('fr')
    shows('fr')
    shows('en')
    shows('uk')

    expect(told()).toEqual(['en', 'fr', 'en', 'uk'])
  })

  it('tells English when a visitor who started in another language picks it', () => {
    start('de')
    shows('de')
    shows('en')

    expect(told()).toEqual(['de', 'en'])
  })

  it('hands over the store\'s own code and nothing else, and English where the store has none', () => {
    start('en')
    shownIn.calls.reset()

    store.setState({ app: {} })
    shows('nl')

    // The store had English before, so a state without a code changes nothing.
    expect(shownIn.calls.allArgs()).toEqual([['nl']])
  })
})

// What the language of a first visit says of the visitor. Until a visitor has said which language
// they want, the site goes by what their browser asks for (store/language-choice.ts), and shows
// by itself a language that has shipped with an edition or a reader behind it. So these specs
// build the real ViewAddressService, for a visitor who has kept nothing, with a browser and a
// list of their own.
describe('CountShown, on a first visit', () => {
  let shownIn: jasmine.Spy
  let store: MockStore
  let routerEvents: Subject<unknown>

  // The rules question page is one of the pages off the list while the site has it
  // (store/rules-page.ts), and these specs are about the site with it. Without it its address is
  // the list's: the last spec.
  beforeEach(() => tryRulesPage(true))
  afterEach(() => tryRulesPage())

  /** A first visit by the plain address of the list, or of the page at `path`: nothing kept, the cookie question unanswered. */
  function start(browser: string[], list: readonly Language[], path = '/') {
    shownIn = jasmine.createSpy('shownIn')
    routerEvents = new Subject<unknown>()
    TestBed.configureTestingModule({
      providers: [
        { provide: CountService, useValue: { shownIn } },
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar('', path) },
        { provide: CookiesService, useValue: { getCookie: () => '', hasConsent: () => false, setCookie: () => undefined } },
        { provide: BROWSER_LANGUAGES, useValue: browser },
        { provide: SITE_LANGUAGES, useValue: list },
        { provide: AnalyticsService, useValue: jasmine.createSpyObj('AnalyticsService', ['setLanguage', 'pageAddress']) },
        { provide: Router, useValue: { events: routerEvents } },
        provideMockStore({ initialState: { app: { language: 'en' } } }),
      ],
    })
    store = TestBed.inject(MockStore)
    TestBed.inject(CountShown).follow()
    return TestBed.inject(ViewAddressService)
  }
  /** The router arrives at `url`. */
  const arrives = (url: string) => routerEvents.next(new NavigationEnd(1, url, url))
  const shows = (language: string) => store.setState({ app: { language } })
  const told = () => shownIn.calls.allArgs().map(([code]) => code)
  /** The site's list with one language said to have shipped. */
  const shipped = (code: string): Language[] =>
    LANGUAGES.map(language => language.code === code ? { ...language, state: 'shipped' } : language)
  const GERMAN_BROWSER = ['de-AT', 'de', 'en']

  it('tells English at once on the site as it is, for a browser that asks for a language the site does not show by itself', () => {
    // Which languages those are is said in test/languages-today.json: a language that changes its state changes no line here.
    const today = Today.languages as { [code: string]: { firstVisit: string } }
    const notShown = LANGUAGES.filter(language => language.code !== 'en' && today[language.code].firstVisit !== 'shown')
    expect(notShown.length).toBeGreaterThan(0)

    const address = start([notShown[0].code, 'en'], LANGUAGES)

    expect(address.current.language).toBe('en')
    expect(told()).toEqual(['en'])
  })

  it('tells the language the browser asks for once a list has it shipped with an edition behind it, and never English first', () => {
    expect(LANGUAGES.find(language => language.code === 'de').edition).toBeTruthy()

    const address = start(GERMAN_BROWSER, shipped('de'))

    // The site shows German by itself, and its file is on the way: nothing is told for the English of that moment.
    expect(address.current.language).toBe('de')
    expect(told()).toEqual([])

    shows('de')

    expect(told()).toEqual(['de'])
  })

  it('tells English for a browser that asks for English before such a language', () => {
    start(['en-GB', 'de'], shipped('de'))

    expect(told()).toEqual(['en'])
  })

  it('tells English where the browser\'s language has shipped with neither an edition nor a reader: the site only offers it', () => {
    const portuguese = LANGUAGES.find(language => language.code === 'pt-BR')
    expect([portuguese.edition, portuguese.read]).toEqual([undefined, undefined])

    const address = start(['pt-BR', 'pt'], shipped('pt-BR'))

    expect(address.current.language).toBe('en')
    expect(told()).toEqual(['en'])
  })

  // A page view that opens off the list holds the browser's language back until the list is seen
  // (`seeList` in view-address.service.ts), so its one page load can be told two languages.
  for (const [page, path] of [['a card', '/card/182'], ['the rules question page', '/rulings'], ['the daily puzzle', '/birdle']]) {
    it(`tells English at once for a page view that opens on ${page}, and the browser's language once the list is seen in it`, () => {
      const address = start(GERMAN_BROWSER, shipped('de'), path)
      // The list's form listens for as long as it is drawn, which on the daily puzzle is once the puzzle is left.
      const moved: string[] = []
      const formDrawn = () => address.moved.subscribe(view => moved.push(view.language))
      if (path !== '/birdle')
        formDrawn()
      arrives(path)

      // Held back: the page is English, its words are on the page, and English is what is told.
      expect(address.current.language).toBe('en')
      expect(told()).toEqual(['en'])

      // The page is left for the list. No choice was made: the site follows the browser from here on.
      arrives('/')
      if (path === '/birdle')
        formDrawn()

      expect(address.current.language).toBe('de')
      expect(address.saidLanguage()).toBe(false)
      expect(moved).toEqual(['de'])
      // Nothing more until German's words are on the page.
      expect(told()).toEqual(['en'])

      shows('de')

      expect(told()).toEqual(['en', 'de'])
    })
  }

  it('tells English alone for such a page view on the site as it is: no language is held back', () => {
    const address = start(GERMAN_BROWSER, LANGUAGES, '/card/182')
    const moved: string[] = []
    address.moved.subscribe(view => moved.push(view.language))
    arrives('/card/182')
    arrives('/')

    expect(address.current.language).toBe('en')
    expect(moved).toEqual([])
    expect(told()).toEqual(['en'])
  })

  it('without the rules question page tells the browser\'s language, and never English, at the address that page had: the list\'s', () => {
    tryRulesPage(false)
    const address = start(GERMAN_BROWSER, shipped('de'), '/rulings')
    // The router turns the address to the list's.
    routerEvents.next(new NavigationEnd(1, '/rulings', '/'))

    // Nothing is held back: the site shows German by itself, and nothing is told for the English of the moment before its file.
    expect(address.current.language).toBe('de')
    expect(told()).toEqual([])

    shows('de')

    expect(told()).toEqual(['de'])
  })
})
