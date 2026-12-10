import { Directionality } from '@angular/cdk/bidi'
import { TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { PageLanguage } from './page-language'
import { LANGUAGES, Language } from './store/languages'

describe('the language the page says it is in', () => {
  const page = document.documentElement
  let store: MockStore
  let directionality: Directionality
  let before: { lang: string | null, dir: string | null }

  // Every language of the site runs left to right, so one that does not is put on the list for the
  // length of a spec: the code a browser knows Arabic by, which the site does not have.
  const RIGHT_TO_LEFT: Language = { code: 'ar', name: 'العربية', english: 'Arabic', dir: 'rtl', state: 'listed' }

  const start = (language: string | undefined) => {
    TestBed.configureTestingModule({ providers: [provideMockStore({ initialState: { app: { language } } })] })
    store = TestBed.inject(MockStore)
    directionality = TestBed.inject(Directionality)
    TestBed.inject(PageLanguage).follow()
  }
  const show = (language: string) => store.setState({ app: { language } })
  const said = () => [page.getAttribute('lang'), page.getAttribute('dir')]

  beforeEach(() => {
    before = { lang: page.getAttribute('lang'), dir: page.getAttribute('dir') }
    LANGUAGES.push(RIGHT_TO_LEFT)
  })

  afterEach(() => {
    LANGUAGES.splice(LANGUAGES.indexOf(RIGHT_TO_LEFT), 1)
    for (const [name, value] of Object.entries(before))
      if (value === null) page.removeAttribute(name)
      else page.setAttribute(name, value)
  })

  it('is the store\'s language from the start', () => {
    start('de')

    expect(said()).toEqual(['de', 'ltr'])
  })

  it('is English while the store has no language yet', () => {
    start(undefined)

    expect(said()).toEqual(['en', 'ltr'])
  })

  it('follows a change of language, and back to English', () => {
    start('en')
    expect(said()).toEqual(['en', 'ltr'])

    show('ja')
    expect(said()).toEqual(['ja', 'ltr'])

    show('en')
    expect(said()).toEqual(['en', 'ltr'])
  })

  it('turns the page for a language written right to left, and back', () => {
    start('en')

    show('ar')
    expect(said()).toEqual(['ar', 'rtl'])

    show('pl')
    expect(said()).toEqual(['pl', 'ltr'])
  })

  it('tells the CDK the direction, which reads the page only once', () => {
    start('en')
    const told: string[] = []
    directionality.change.subscribe(direction => told.push(direction))
    expect(directionality.value).toBe('ltr')

    show('ar')
    expect(directionality.value).toBe('rtl')

    show('de')
    expect(directionality.value).toBe('ltr')
    expect(told).toEqual(['rtl', 'ltr'])
  })

  it('tells the CDK nothing when the direction stays as it is', () => {
    start('en')
    const told: string[] = []
    directionality.change.subscribe(direction => told.push(direction))

    show('de')
    show('ja')

    expect(told).toEqual([])
  })

  it('runs left to right for a code the list does not have', () => {
    start('en')

    show('xx')

    expect(said()).toEqual(['xx', 'ltr'])
  })
})
