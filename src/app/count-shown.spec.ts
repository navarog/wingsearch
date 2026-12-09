import { TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CountShown } from './count-shown'
import { CountService } from './count.service'
import { ViewAddressService } from './view-address.service'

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
