import { TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SEARCH_KINDS } from './count-families'
import { CountSearch, SearchOutcome, TYPING_RESTS, searchKind } from './count-search'
import { CountService } from './count.service'

/** A word no page of the site holds, as a visitor's search. */
const WORD = 'zzyzxq'

const outcome = (main: string, more: Partial<SearchOutcome> = {}): SearchOutcome =>
  ({ query: { main } as SearchOutcome['query'], understood: null, suggestionsFor: null, displayedCards: [], ...more })
const card = {} as SearchOutcome['displayedCards'][number]
const understood = { chips: [], text: '', either: false, unused: '' } as SearchOutcome['understood']

describe('searchKind', () => {
  it('is what the list shows of a search: cards the text found, the closest names, a sentence, or nothing', () => {
    expect(searchKind(outcome('heron', { displayedCards: [card] }))).toBe('text')
    expect(searchKind(outcome('ospray', { displayedCards: [card], suggestionsFor: 'ospray' }))).toBe('names')
    expect(searchKind(outcome('cheap wetland birds', { displayedCards: [card], understood }))).toBe('sentence')
    expect(searchKind(outcome(WORD))).toBe('nothing')
  })

  it('is a sentence wherever the search was read as one, with cards or without, and with a guessed name among its words', () => {
    expect(searchKind(outcome('wetland birds', { understood }))).toBe('sentence')
    expect(searchKind(outcome('wetland ospray', { understood, suggestionsFor: 'ospray', displayedCards: [card] }))).toBe('sentence')
  })

  it('is nothing to tell while the search box is empty', () => {
    for (const main of ['', ' ', '   ', undefined, null])
      expect(searchKind(outcome(main, { displayedCards: [card] }))).withContext(JSON.stringify(main)).toBeUndefined()
    expect(searchKind(null)).toBeUndefined()
    expect(searchKind(undefined)).toBeUndefined()
    expect(searchKind({} as SearchOutcome)).toBeUndefined()
  })

  it('answers with one of four words whatever was typed', () => {
    for (const main of [WORD, `${WORD} ${WORD}`, 'text', 'names', '<b>', '182'])
      for (const more of [{}, { displayedCards: [card] }, { suggestionsFor: main }, { understood }])
        expect(SEARCH_KINDS as readonly string[]).toContain(searchKind(outcome(main, more)))
  })
})

describe('CountSearch', () => {
  let used: jasmine.Spy
  let store: MockStore
  let search: CountSearch
  const state = (app: SearchOutcome) => store.setState({ app })

  beforeEach(() => {
    used = jasmine.createSpy('used')
    TestBed.configureTestingModule({
      providers: [{ provide: CountService, useValue: { used } }, provideMockStore({ initialState: { app: outcome('') } })],
    })
    store = TestBed.inject(MockStore)
    search = TestBed.inject(CountSearch)
    jasmine.clock().install()
  })

  afterEach(() => jasmine.clock().uninstall())

  // The waits of these two are written in milliseconds and not in the constant: measured in the
  // constant they pass for any value of it, and a search that is told at every letter counts
  // typing and not searches.
  it('rests for a second: the wait is 1000 ms', () => {
    expect(TYPING_RESTS).toBe(1000)
  })

  it('tells the count what the search came to once the typing has rested for a second, and not before', () => {
    state(outcome('heron', { displayedCards: [card] }))
    search.typed()

    jasmine.clock().tick(999)
    expect(used).not.toHaveBeenCalled()

    jasmine.clock().tick(1)
    expect(used.calls.allArgs()).toEqual([['search-typed', 'text']])
  })

  it('waits for the last letter: a word half typed is a search that finds nothing, and is not told', () => {
    for (const typed of ['h', 'he', 'her', 'hero']) {
      state(outcome(typed))
      search.typed()
      jasmine.clock().tick(900)
    }
    expect(used).not.toHaveBeenCalled()

    state(outcome('heron', { displayedCards: [card] }))
    search.typed()
    jasmine.clock().tick(TYPING_RESTS)

    expect(used.calls.allArgs()).toEqual([['search-typed', 'text']])
  })

  it('tells what the list shows when the typing rests, by one of four words, and never a word of the search', () => {
    const typed = (app: SearchOutcome) => {
      state(app)
      search.typed()
      jasmine.clock().tick(TYPING_RESTS)
    }

    typed(outcome(WORD))
    typed(outcome(`${WORD} birds`, { understood }))
    typed(outcome(WORD, { suggestionsFor: WORD, displayedCards: [card] }))
    typed(outcome(WORD, { displayedCards: [card] }))

    expect(used.calls.allArgs()).toEqual([
      ['search-typed', 'nothing'], ['search-typed', 'sentence'], ['search-typed', 'names'], ['search-typed', 'text'],
    ])
    expect(JSON.stringify(used.calls.allArgs())).not.toContain(WORD)
  })

  it('tells nothing of a search box that the typing left empty', () => {
    state(outcome('heron', { displayedCards: [card] }))
    search.typed()
    state(outcome('', { displayedCards: [card] }))
    search.typed()
    jasmine.clock().tick(TYPING_RESTS * 3)

    expect(used).not.toHaveBeenCalled()
  })

  it('tells nothing of a search nobody typed: one that an address or a step back brings', () => {
    state(outcome('heron', { displayedCards: [card] }))
    state(outcome(WORD))
    jasmine.clock().tick(TYPING_RESTS * 3)

    expect(used).not.toHaveBeenCalled()
  })
})

describe('CountSearch, where a control is drawn without the store', () => {
  it('tells nothing, and breaks nothing', () => {
    const used = jasmine.createSpy('used')
    TestBed.configureTestingModule({ providers: [{ provide: CountService, useValue: { used } }] })
    jasmine.clock().install()

    TestBed.inject(CountSearch).typed()
    jasmine.clock().tick(TYPING_RESTS * 2)
    jasmine.clock().uninstall()

    expect(used).not.toHaveBeenCalled()
  })
})
