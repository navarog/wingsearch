import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Subject } from 'rxjs'
import { AnalyticsService } from './analytics.service'
import { CookiesService } from './cookies.service'
import { CountShown } from './count-shown'
import { CountService } from './count.service'
import { LANGUAGES, Language } from './store/languages'
import { FakeAddressBar } from './view-address.fake'
import { ADDRESS_BAR, BROWSER_LANGUAGES, SITE_LANGUAGES, ViewAddressService } from './view-address.service'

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

  /** A first visit by the plain address: nothing kept, the cookie question unanswered. */
  function start(browser: string[], list: readonly Language[]) {
    shownIn = jasmine.createSpy('shownIn')
    TestBed.configureTestingModule({
      providers: [
        { provide: CountService, useValue: { shownIn } },
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar('') },
        { provide: CookiesService, useValue: { getCookie: () => '', hasConsent: () => false, setCookie: () => undefined } },
        { provide: BROWSER_LANGUAGES, useValue: browser },
        { provide: SITE_LANGUAGES, useValue: list },
        { provide: AnalyticsService, useValue: jasmine.createSpyObj('AnalyticsService', ['setLanguage', 'pageAddress']) },
        { provide: Router, useValue: { events: new Subject<unknown>() } },
        provideMockStore({ initialState: { app: { language: 'en' } } }),
      ],
    })
    store = TestBed.inject(MockStore)
    TestBed.inject(CountShown).follow()
    return TestBed.inject(ViewAddressService)
  }
  const shows = (language: string) => store.setState({ app: { language } })
  const told = () => shownIn.calls.allArgs().map(([code]) => code)
  /** The site's list with one language said to have shipped. */
  const shipped = (code: string): Language[] =>
    LANGUAGES.map(language => language.code === code ? { ...language, state: 'shipped' } : language)
  const GERMAN_BROWSER = ['de-AT', 'de', 'en']

  it('tells English at once on the site as it is, whatever the browser asks for: English is the one language that has shipped', () => {
    expect(LANGUAGES.filter(language => language.state === 'shipped').map(language => language.code)).toEqual(['en'])

    const address = start(GERMAN_BROWSER, LANGUAGES)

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
    const portuguese = LANGUAGES.find(language => language.code === 'pt')
    expect([portuguese.edition, portuguese.read]).toEqual([undefined, undefined])

    const address = start(['pt-BR', 'pt'], shipped('pt'))

    expect(address.current.language).toBe('en')
    expect(told()).toEqual(['en'])
  })
})
