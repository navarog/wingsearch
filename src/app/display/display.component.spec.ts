import { TestBed, ComponentFixture } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { Store } from '@ngrx/store'
import { MatDialog } from '@angular/material/dialog'
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router'
import { BehaviorSubject, NEVER, Subject, of } from 'rxjs'
import { DisplayComponent, HOME_TITLE, PLACE_HELD_FOR } from './display.component'
import { selectCard } from '../store/router'
import { tryRulesPage } from '../store/rules-page'
import { RouterTestingModule } from '@angular/router/testing'
import { ApplicationRef, ElementRef, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { changeLanguage, resetLanguage, scroll } from '../store/app.actions'
import { ListPlaceService } from '../list-place'
import { SearchComponent } from '../search/search.component'
import { appReducer, initialState } from '../store/app.reducer'
import { AppState, BirdCard, BonusCard, RulingCard } from '../store/app.interfaces'
import { WayBackService } from '../way-back.service'
import { InfiniteScrollDirective } from 'ngx-infinite-scroll'

// The list's own element, for a list that is made and not drawn: the list asks its element
// whether it is drawn when it hears a scroll.
const listElement = () => ({ provide: ElementRef, useValue: new ElementRef(document.createElement('app-display')) })

// A card's dialog as `MatDialog.open` hands it back: what the list listens to, and nothing more.
// `closed` is what ends it; `keys` and `backdrop` are what the visitor does to it.
class FakeCardDialog {
  closed = new Subject<void>()
  keys = new Subject<KeyboardEvent>()
  backdrop = new Subject<MouseEvent>()
  constructor(public config: {
    id: string, data: unknown, disableClose?: boolean, closeOnNavigation?: boolean, scrollStrategy?: { enable(): void }
  }) {}
  afterClosed = () => this.closed
  keydownEvents = () => this.keys
  backdropClick = () => this.backdrop
}

// A card page (tools/card-pages) is served with the card's own <title>, and the app never set
// the title itself, so without DisplayComponent putting HOME_TITLE back the card's name stayed in
// the tab -- and in history and bookmarks -- after the person closed the dialog and went on
// searching. These specs drive the subscription the dialogs hang off, with the dialogs stubbed.
describe('DisplayComponent title', () => {
  const osprey = { id: 182, CardType: 'Bird', 'Common name': 'Osprey' }
  const robin = { id: 4, CardType: 'Bird', 'Common name': 'American Robin' }
  let card$: BehaviorSubject<unknown>
  let title: Title

  function start(initialTitle: string) {
    card$ = new BehaviorSubject<unknown>(undefined)
    TestBed.configureTestingModule({
      providers: [
        // The lookup, for the words of the note above a guess.
        TranslatePipe,
        { provide: Store, useValue: { select: (s: unknown) => s === selectCard ? card$ : of([]), dispatch: () => {} } },
        { provide: MatDialog, useValue: {
          open: (_: unknown, config: FakeCardDialog['config']) => new FakeCardDialog(config),
          closeAll: () => {},
          getDialogById: () => ({ componentInstance: { showCard: () => {} } }),
        } },
        { provide: Router, useValue: { navigate: () => {}, events: NEVER } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: WayBackService, useValue: { leave: () => {} } },
        listElement(),
      ]
    })
    title = TestBed.inject(Title)
    title.setTitle(initialTitle)
    TestBed.runInInjectionContext(() => new DisplayComponent()).ngOnInit()
  }

  afterEach(() => {
    title.setTitle(HOME_TITLE)
    // These dialogs never close, so the width a page holds the list at is let go here.
    document.body.style.removeProperty('width')
  })

  it('keeps the card page title while the router resolves and the card is open', () => {
    start('Osprey – Wingspan bird card | Wingsearch')
    card$.next(osprey)
    expect(title.getTitle()).toBe('Osprey – Wingspan bird card | Wingsearch')
  })

  it('goes back to the home title when the dialog is closed', () => {
    start('Osprey – Wingspan bird card | Wingsearch')
    card$.next(osprey)
    card$.next(undefined)
    expect(title.getTitle()).toBe(HOME_TITLE)
  })

  it('goes back to the home title when another card is opened', () => {
    start('Osprey – Wingspan bird card | Wingsearch')
    card$.next(osprey)
    card$.next(robin)
    expect(title.getTitle()).toBe(HOME_TITLE)
  })

  it('leaves the home page title alone when a card is opened from the grid', () => {
    start(HOME_TITLE)
    card$.next(robin)
    expect(title.getTitle()).toBe(HOME_TITLE)
    card$.next(undefined)
    expect(title.getTitle()).toBe(HOME_TITLE)
  })
})

// While a page is open the window has no scrollbar of the list's (styles.scss), so the window is wider
// by it. The list must not follow: it is held at the width it has, and let go when no page is open.
describe('DisplayComponent, the list behind a card\'s page', () => {
  const osprey = { id: 182, CardType: 'Bird', 'Common name': 'Osprey' }
  const woodstar = { id: 2000, CardType: 'Hummingbird', 'Common name': 'Amethyst Woodstar' }
  const anatomist = { id: 1000, CardType: 'Bonus', 'Bonus card': 'Anatomist' }
  let card$: BehaviorSubject<unknown>
  // The dialogs that are open, by their id.
  let open: Map<string, FakeCardDialog>
  const close = (id: string) => {
    const { closed } = open.get(id)
    open.delete(id)
    closed.next()
    closed.complete()
  }
  const held = () => document.body.style.width

  beforeEach(() => {
    card$ = new BehaviorSubject<unknown>(undefined)
    open = new Map()
    TestBed.configureTestingModule({
      providers: [
        // The lookup, for the words of the note above a guess.
        TranslatePipe,
        { provide: Store, useValue: { select: (s: unknown) => s === selectCard ? card$ : of([]), dispatch: () => {} } },
        { provide: MatDialog, useValue: {
          open: (_: unknown, config: FakeCardDialog['config']) => {
            open.set(config.id, new FakeCardDialog(config))
            return open.get(config.id)
          },
          // The app closes a dialog of another kind when it opens one; what ends it comes later.
          closeAll: () => {},
          getDialogById: (id: string) => open.has(id) ? { componentInstance: { showCard: () => {} } } : undefined,
        } },
        { provide: Router, useValue: { navigateByUrl: () => {}, events: NEVER } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: WayBackService, useValue: { leave: () => {} } },
        listElement(),
      ]
    })
    TestBed.runInInjectionContext(() => new DisplayComponent()).ngOnInit()
  })

  afterEach(() => document.body.style.removeProperty('width'))

  it('is held at its width while a bird\'s page is open, and let go when the page has closed', () => {
    expect(held()).toBe('')
    card$.next(osprey)
    expect(held()).toBe(`${document.body.getBoundingClientRect().width}px`)
    close('0')
    expect(held()).toBe('')
  })

  it('stays held from one page to a page of the other kind, until the last has closed', () => {
    card$.next(osprey)
    const width = held()
    card$.next(woodstar)
    close('0')
    expect(held()).toBe(width)
    close('2')
    expect(held()).toBe('')
  })

  // A bonus card opens as a page of the window's size too, so the list behind it is held the same way.
  it('is held at its width while a bonus card\'s page is open as well, and let go when the page has closed', () => {
    expect(held()).toBe('')
    card$.next(anatomist)
    expect(held()).toBe(`${document.body.getBoundingClientRect().width}px`)
    close('1')
    expect(held()).toBe('')
  })

  it('stays held from a bird\'s page to a bonus card\'s page, until the last of them has closed', () => {
    card$.next(osprey)
    const width = held()
    card$.next(anatomist)
    close('0')
    expect(held()).toBe(width)
    close('1')
    expect(held()).toBe('')
  })

  // A dialog pins what is behind it only where that is taller than the window as the dialog opens, and the
  // router can come to a card's address before the list is drawn (from the daily puzzle). So the list hands
  // the page a pin of its own, and asks it once more when the list has been drawn.
  for (const [kind, card, id] of [['a bird\'s', osprey, '0'], ['a bonus card\'s', anatomist, '1']] as const) {
    it(`is pinned once more behind ${kind} page when the list has been drawn, once, by the pin the page was opened with`, () => {
      card$.next(card)
      const pinned = spyOn(open.get(id).config.scrollStrategy, 'enable')
      TestBed.inject(ApplicationRef).tick()
      expect(pinned).toHaveBeenCalledTimes(1)
      TestBed.inject(ApplicationRef).tick()
      expect(pinned).withContext('a later pass asks nothing').toHaveBeenCalledTimes(1)
    })

    it(`is not pinned behind ${kind} page that has closed before the list was drawn`, () => {
      card$.next(card)
      const pinned = spyOn(open.get(id).config.scrollStrategy, 'enable')
      close(id)
      TestBed.inject(ApplicationRef).tick()
      expect(pinned).not.toHaveBeenCalled()
    })
  }
})

// A card is open exactly while the address names it, and only the address closes it. So a card's
// dialog does not close itself, and what the visitor closes a card with asks to leave it instead:
// Escape and a click on the backdrop here, the card's own cross in the card's component. Where
// leaving leads is WayBackService's (way-back.service.spec.ts). The same for each kind of card.
describe('DisplayComponent leaving a card', () => {
  const osprey = { id: 182, CardType: 'Bird', 'Common name': 'Osprey' }
  const woodstar = { id: 2000, CardType: 'Hummingbird', 'Common name': 'Amethyst Woodstar' }
  const anatomist = { id: 1000, CardType: 'Bonus', 'Bonus card': 'Anatomist' }
  const kinds: [string, unknown, string][] = [
    ['a bird\'s page', osprey, '0'], ['a hummingbird\'s page', woodstar, '2'], ['a bonus card\'s dialog', anatomist, '1'],
  ]
  let card$: BehaviorSubject<unknown>
  let events$: Subject<unknown>
  // Every dialog that was opened, in order, and the ones that are open, by their id.
  let opened: FakeCardDialog[]
  let open: Map<string, FakeCardDialog>
  let closeAll: jasmine.Spy
  let leave: jasmine.Spy
  let router: jasmine.SpyObj<Router>
  const scrollRestoration = history.scrollRestoration

  const visit = (url: string) => events$.next(new NavigationEnd(1, url, url))
  const key = (init: KeyboardEventInit) => new KeyboardEvent('keydown', { cancelable: true, ...init })
  const close = (id: string) => {
    const { closed } = open.get(id)
    open.delete(id)
    closed.next()
    closed.complete()
  }

  beforeEach(() => {
    card$ = new BehaviorSubject<unknown>(undefined)
    events$ = new Subject<unknown>()
    opened = []
    open = new Map()
    closeAll = jasmine.createSpy('closeAll')
    leave = jasmine.createSpy('leave')
    router = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl'], { events: events$ })
    TestBed.configureTestingModule({
      providers: [
        { provide: Store, useValue: { select: (s: unknown) => s === selectCard ? card$ : of([]), dispatch: () => {} } },
        { provide: MatDialog, useValue: {
          open: (_: unknown, config: FakeCardDialog['config']) => {
            const dialog = new FakeCardDialog(config)
            opened.push(dialog)
            open.set(config.id, dialog)
            return dialog
          },
          closeAll,
          getDialogById: (id: string) => open.has(id) ? { componentInstance: { showCard: () => {} } } : undefined,
        } },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: {} },
        { provide: WayBackService, useValue: { leave } },
        // The lookup the component asks for the words of its note.
        TranslatePipe,
        listElement(),
      ]
    })
    TestBed.runInInjectionContext(() => new DisplayComponent()).ngOnInit()
  })

  afterEach(() => {
    history.scrollRestoration = scrollRestoration
    // Not every dialog here closes, so the width a page holds the list at is let go here.
    document.body.style.removeProperty('width')
    tryRulesPage()
  })

  for (const [kind, card, id] of kinds) {
    describe(kind, () => {
      beforeEach(() => card$.next(card))

      // Material would close it on Escape, on a click on the backdrop and on any change of the
      // address, each before the address had anything to say about it.
      it('is opened so that it does not close itself', () => {
        expect(opened.length).toBe(1)
        expect(opened[0].config.id).toBe(id)
        expect(opened[0].config.disableClose).toBe(true)
        expect(opened[0].config.closeOnNavigation).toBe(false)
      })

      it('is told its card, and nothing of where it was opened from', () => {
        expect(opened[0].config.data).toEqual({ card })
      })

      // With the key itself, by which a key that is held down is told from one that is pressed
      // (way-back.service.spec.ts).
      it('asks to leave on Escape, and keeps the key from anything else', () => {
        const escape = key({ key: 'Escape' })
        opened[0].keys.next(escape)

        expect(leave).toHaveBeenCalledOnceWith(escape)
        expect(escape.defaultPrevented).toBe(true)
      })

      it('leaves every other key alone, and Escape with a key held beside it', () => {
        const others = [
          key({ key: 'Enter' }), key({ key: ' ' }), key({ key: 'Backspace' }), key({ key: 'ArrowLeft' }),
          key({ key: 'Escape', shiftKey: true }), key({ key: 'Escape', ctrlKey: true }),
          key({ key: 'Escape', altKey: true }), key({ key: 'Escape', metaKey: true }),
        ]
        others.forEach(event => opened[0].keys.next(event))

        expect(leave).not.toHaveBeenCalled()
        expect(others.some(event => event.defaultPrevented)).toBe(false)
      })

      it('asks to leave on a click on the backdrop', () => {
        const click = new MouseEvent('click', { cancelable: true })
        opened[0].backdrop.next(click)

        expect(leave).toHaveBeenCalledOnceWith(click)
      })

      // The address has left the card (Back, or the step back that leaving is): `closeAll()` closes
      // the dialog. There is nowhere to go from there, and before a card was left by the address
      // the list went to the list here, or to the question the card was opened from.
      it('is closed by the address, and goes nowhere when it has closed', () => {
        const before = closeAll.calls.count()
        card$.next(undefined)
        expect(closeAll.calls.count()).toBe(before + 1)
        close(id)

        expect(leave).not.toHaveBeenCalled()
        expect(router.navigateByUrl).not.toHaveBeenCalled()
        expect(router.navigate).not.toHaveBeenCalled()
      })

      it('goes nowhere either when it closes with the address still on the card', () => {
        close(id)

        expect(leave).not.toHaveBeenCalled()
        expect(router.navigateByUrl).not.toHaveBeenCalled()
        expect(router.navigate).not.toHaveBeenCalled()
      })
    })
  }

  // A ruling's link in a bonus card's dialog leads to a bird, and a bird's row of bonus cards to a
  // bonus card: the dialog of the other kind is opened and the one before closes.
  it('listens to the card that is open, of whichever kind, after a card of another kind', () => {
    card$.next(anatomist)
    card$.next(osprey)
    close('1')
    expect(opened.map(dialog => dialog.config.id)).toEqual(['1', '0'])

    opened[1].keys.next(key({ key: 'Escape' }))
    expect(leave).toHaveBeenCalledTimes(1)
    opened[1].backdrop.next(new MouseEvent('click', { cancelable: true }))
    expect(leave).toHaveBeenCalledTimes(2)
    expect(router.navigateByUrl).not.toHaveBeenCalled()
  })

  it('opens no second dialog for the next card of the same kind: the open one is handed the card', () => {
    const showCard = jasmine.createSpy('showCard')
    card$.next(osprey)
    open.set('0', Object.assign(open.get('0'), { componentInstance: { showCard } }))
    TestBed.inject(MatDialog).getDialogById = ((id: string) => open.get(id)) as unknown as MatDialog['getDialogById']
    const robin = { id: 4, CardType: 'Bird', 'Common name': 'American Robin' }
    card$.next(robin)

    expect(opened.length).toBe(1)
    expect(showCard).toHaveBeenCalledOnceWith(robin)
  })

  it('keeps the page where it is behind the rules question, as behind a card', () => {
    tryRulesPage(true)
    visit('/rulings')
    expect(history.scrollRestoration).toBe('manual')
    visit('/')
    expect(history.scrollRestoration).toBe('auto')
    visit('/card/182')
    expect(history.scrollRestoration).toBe('manual')
    // Without the page (store/rules-page.ts) its address is the list's, and is kept as the list's is.
    tryRulesPage(false)
    visit('/rulings')
    expect(history.scrollRestoration).toBe('auto')
  })
})

// The library that tells of a scroll near the list's end takes a list without a box for one that
// always ends in view. In a narrow window the open filters stand in the list's place, and a scroll
// of the page is then a scroll of the filters: a list that is not drawn takes no cards.
describe('DisplayComponent, a scroll near the list\'s end', () => {
  let around: HTMLElement
  let dispatch: jasmine.Spy
  let list: DisplayComponent

  beforeEach(() => {
    // What the list stands in, as the search form's results hold it.
    around = document.body.appendChild(document.createElement('section'))
    const host = around.appendChild(document.createElement('app-display'))
    dispatch = jasmine.createSpy('dispatch')
    TestBed.configureTestingModule({
      providers: [
        TranslatePipe,
        { provide: Store, useValue: { select: () => of([]), dispatch } },
        { provide: MatDialog, useValue: {} },
        { provide: Router, useValue: { events: NEVER } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: WayBackService, useValue: { leave: () => {} } },
        { provide: ElementRef, useValue: new ElementRef(host) },
      ]
    })
    list = TestBed.runInInjectionContext(() => new DisplayComponent())
    // The list's grid, which the list asks how many cards stand across: three here.
    const grid = host.appendChild(document.createElement('div'))
    grid.style.cssText = 'display: grid; grid-template-columns: repeat(3, 40px)'
    ;(list as unknown as { grid: ElementRef<HTMLElement> }).grid = new ElementRef(grid)
  })

  afterEach(() => around.remove())

  it('takes the next cards while the list is drawn, and tells the store how many stand across', () => {
    list.onScroll()

    expect(dispatch.calls.allArgs()).toEqual([[scroll({ across: 3 })]])
  })

  it('takes no cards while the list is not drawn, and takes cards again once it is', () => {
    around.style.display = 'none'
    list.onScroll()
    list.onScroll()

    expect(dispatch).not.toHaveBeenCalled()

    around.style.display = ''
    list.onScroll()

    expect(dispatch.calls.allArgs()).toEqual([[scroll({ across: 3 })]])
  })
})

// The library that tells of a scroll near the list's end remembers the height the list had when it
// last took a page of cards, and takes no page at that height again. A result that is as tall as
// the list was then is one the library would take nothing for, at any scroll: eighteen cards again
// after a filter, where nothing above the list is taller for it. The template makes the list's edge,
// where the library listens, anew for every result. These
// specs draw the template with the library's own directive, on stand-ins for the cards, and scroll
// the page the specs run in.
describe('DisplayComponent, a list that begins anew', () => {
  let fixture: ComponentFixture<DisplayComponent>
  let store: MockStore
  let dispatch: jasmine.Spy
  let room: HTMLElement
  let stood: number

  const cards = [1, 2, 3].map(id => ({ id, CardType: 'Bird', 'Common name': `Bird ${id}` })) as unknown as AppState['displayedCards']
  // A result: its counts are an object of its own, as every search makes one.
  const result = (app: Partial<AppState> = {}) => {
    const displayedStats = { ...initialState.displayedStats }
    store.setState({ app: { ...initialState, displayedCards: cards, scrollDisabled: false, displayedStats, ...app } })
    fixture.detectChanges()
  }
  // A scroll down the page by a few pixels, and the time the library takes to tell of it. The first
  // one brings the list to the window's top, so that the list's end is in the window whatever else
  // the page the specs run in holds above the list.
  let steps = 0
  const scrollOn = async () => {
    const list = fixture.nativeElement.getBoundingClientRect().top + window.scrollY
    window.scrollTo(0, list + 4 * ++steps)
    window.dispatchEvent(new Event('scroll'))
    await new Promise(done => setTimeout(done, 120))
  }
  // The pages of cards the list took: a last row that the list makes whole (`rowOnly`) is none.
  const taken = () => dispatch.calls.allArgs().filter(([action]) => action.type === scroll().type && !action.rowOnly).length

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, InfiniteScrollDirective],
      declarations: [DisplayComponent, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: initialState } }),
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open', 'closeAll', 'getDialogById']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    store.overrideSelector(selectCard, undefined)
    dispatch = spyOn(store, 'dispatch')
    stood = window.scrollY
    steps = 0
    fixture = TestBed.createComponent(DisplayComponent)
    // Room under the list, so that the page can be scrolled.
    room = document.body.appendChild(document.createElement('div'))
    room.style.height = '4000px'
  })

  afterEach(() => {
    room.remove()
    window.scrollTo(0, stood)
  })

  it('takes a page of cards once while the list is as tall as it was, which is the library\'s rule', async () => {
    result()

    await scrollOn()
    expect(taken()).toBe(1)

    await scrollOn()
    await scrollOn()
    expect(taken()).toBe(1)
  })

  it('takes a page of cards again for a new result that is as tall as the list was when it took one', async () => {
    result()
    await scrollOn()
    expect(taken()).toBe(1)

    result()
    await scrollOn()
    expect(taken()).toBe(2)

    await scrollOn()
    expect(taken()).toBe(2)
  })

  it('keeps what the library remembers for a page of cards that the list takes, whose counts are the result\'s', async () => {
    const displayedStats = { ...initialState.displayedStats }
    result({ displayedStats })
    await scrollOn()
    expect(taken()).toBe(1)

    result({ displayedStats, displayedCards: [...cards] })
    await scrollOn()
    expect(taken()).toBe(1)
  })

  it('takes nothing for a new result that has no cards to take', async () => {
    result()
    await scrollOn()
    expect(taken()).toBe(1)

    result({ scrollDisabled: true })
    await scrollOn()
    result({ scrollDisabled: true })
    await scrollOn()
    expect(taken()).toBe(1)
  })
})

// Only the note above the grid: whether it appears, and what it says. NO_ERRORS_SCHEMA keeps the card
// components and the infinite scroll directive out of it, so nothing here renders a card.
describe('DisplayComponent suggestion note', () => {
  let fixture: ComponentFixture<DisplayComponent>
  let store: MockStore

  const render = (app: Partial<AppState>): HTMLElement => {
    store.setState({ app: { ...initialState, displayedCards: [], ...app } })
    fixture.detectChanges()
    return fixture.nativeElement.querySelector('.suggestion-note')
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [DisplayComponent, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: initialState } }),
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open', 'closeAll', 'getDialogById']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    store.overrideSelector(selectCard, undefined)
    fixture = TestBed.createComponent(DisplayComponent)
  })

  it('says the cards are a guess, quoting the query, when they are', () => {
    const note = render({ suggestionsFor: 'ospray' })

    expect(note).toBeTruthy()
    expect(note.textContent.trim()).toBe('No card matches “ospray”. Showing the closest names instead.')
    expect(note.getAttribute('role')).toBe('status')
  })

  it('says nothing when the cards are what the query found', () => {
    expect(render({ suggestionsFor: null })).toBeNull()
  })

  it('translates both halves of the note', () => {
    const note = render({
      suggestionsFor: 'fischadlr',
      translatedContent: {
        'No card matches': { Translated: 'Keine Karte passt zu' },
        'Showing the closest names instead.': { Translated: 'Stattdessen die ähnlichsten Namen.' },
      },
    })

    expect(note.textContent.trim()).toBe('Keine Karte passt zu “fischadlr”. Stattdessen die ähnlichsten Namen.')
  })
})

// The list in the site's new look: what a tile is, the two lines under the list, and the last row
// made whole. NO_ERRORS_SCHEMA keeps the card components out of it: a card's place is drawn, with
// an element of the card's name in it that draws nothing.
describe('DisplayComponent, the tiles and the lines under the list', () => {
  let fixture: ComponentFixture<DisplayComponent>
  let store: MockStore
  const all = [...initialState.displayedCards, ...initialState.displayedCardsHidden] as (BirdCard | BonusCard)[]
  const bird = all.find(card => card.CardType === 'Bird') as BirdCard
  const hummingbird = all.find(card => card.CardType === 'Hummingbird') as BirdCard
  const bonus = all.find(card => card.CardType === 'Bonus' && !card['Bonus card'].startsWith('[')) as BonusCard
  const automa = all.find(card => card.CardType === 'Bonus' && card['Bonus card'].startsWith('[automa]')) as BonusCard
  const ruling = {
    CardType: 'Ruling', id: '20200101', name: 'Action', text: 'A ruling.', source: 'European Expansion', cards: [],
  } as unknown as RulingCard
  const second = { ...ruling, id: '20200102', text: 'Another ruling.' } as RulingCard

  const element = (): HTMLElement => fixture.nativeElement
  const show = (shown: unknown[], hidden: unknown[] = [], app: Partial<AppState> = {}) => {
    store.setState({ app: { ...initialState, displayedCards: shown, displayedCardsHidden: hidden, ...app } })
    fixture.detectChanges()
  }
  const pill = () => element().querySelector('.shown-pill')
  const end = () => element().querySelector('.list-end')
  const tile = (n: number) => element().querySelectorAll<HTMLElement>('.card-grid .card-tile')[n]

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [DisplayComponent, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: initialState } }),
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open', 'closeAll', 'getDialogById']) },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    store.overrideSelector(selectCard, undefined)
    fixture = TestBed.createComponent(DisplayComponent)
  })

  describe('a tile', () => {
    for (const [kind, card, name, counted] of [
      ['a bird', bird, bird['Common name'], 'card-opened-bird'],
      ['a hummingbird', hummingbird, hummingbird['Common name'], 'card-opened-hummingbird'],
      ['a bonus card', bonus, bonus['Bonus card'], 'card-opened-bonus'],
    ] as const) {
      it(`of ${kind} is what a press opens: the card in its place and nothing under it, named after the card`, () => {
        show([card])
        const opens = tile(0).querySelector('mat-card')
        // The element that is pressed is the one that was: it leads to the card, takes the keys,
        // is named after the card and is counted. It is the tile's one element, on a card that
        // hand-made art is asked for too: the sign that asks for it is on the card's page alone.
        expect([...tile(0).children].map(child => child.localName)).toEqual(['mat-card'])
        expect(opens.getAttribute('aria-label')).toBe(name)
        expect(opens.getAttribute('appcount')).toBe(counted)
        expect(opens.hasAttribute('apppresstoopen')).toBe(true)
        expect(opens.getAttribute('tabindex')).toBe('0')
        // In it: the card's place with the card, and nothing else. The card prints its name, and the
        // control says it to a screen reader, once.
        expect([...opens.children].map(child => child.className)).toEqual(['card-face'])
        expect(opens.querySelector('.card-face').children.length).toBe(1)
        expect(opens.querySelector('.card-face').firstElementChild.tagName.toLowerCase())
          .toBe(kind === 'a bird' ? 'app-bird-card' : kind === 'a hummingbird' ? 'app-hummingbird-card' : 'app-bonus-card')
        expect(opens.textContent.trim()).toBe('')
      })
    }

    it('says the mark of a bonus card of the Automa\'s own as a word to a screen reader', () => {
      show([automa])
      const plain = automa['Bonus card'].replace('[automa] ', '')
      expect(tile(0).querySelector('mat-card').getAttribute('aria-label')).toBe(`Automa: ${plain}`)
    })

    it('names a tile in another language by the name the language has, and by the English one where it has none', () => {
      const translated = { ...bird, 'Common name': 'Fischadler', translated: ['Common name'] }
      const english = { ...hummingbird, translated: [] as string[] }
      show([translated, english], [], { language: 'de' })
      expect(tile(0).querySelector('mat-card').getAttribute('aria-label')).toBe('Fischadler')
      expect(tile(1).querySelector('mat-card').getAttribute('aria-label')).toBe(hummingbird['Common name'])
      // The name is the control's name and no element of the tile: a name cannot say its language,
      // and the card's own print, which is the card component's, says that it is English.
      for (const at of [0, 1]) expect(tile(at).querySelector('[lang]')).toBeNull()
    })

    it('leaves a ruling as it was: a panel that spans the list, and no control of a card', () => {
      show([ruling, bird])
      const first = element().querySelector('.card-grid').firstElementChild
      expect(first.className).toBe('ruling-tile')
      expect(first.querySelector('.opens')).toBeNull()
      expect(element().querySelectorAll('.card-grid .card-tile').length).toBe(1)
    })
  })

  describe('the two lines under the list', () => {
    it('say how many of the cards found are shown, while cards are still to come', () => {
      show(all.slice(0, 18), all.slice(18))
      expect(pill().textContent).toBe(`18 of ${all.length} cards`)
      expect(end()).toBeNull()
      // The small line is not read out: the list's count is the search form's to tell.
      expect(pill().getAttribute('aria-hidden')).toBe('true')
      expect(element().querySelector('[role="status"], [aria-live]')).toBeNull()
    })

    it('say that every card is shown once the last has come, after the list', () => {
      show(all.slice(0, 12))
      expect(end().textContent).toBe('All 12 cards are shown.')
      expect(pill().textContent).toBe('12 of 12 cards')
      // After the list, in this order, and neither is a live region.
      expect([...element().children].map(child => child.className)).toEqual(['card-grid', 'list-edge', 'list-end', 'shown-pill'])
      expect(end().hasAttribute('role')).toBe(false)
      expect(end().hasAttribute('aria-live')).toBe(false)
      expect(end().hasAttribute('aria-hidden')).toBe(false)
    })

    it('say it of one card in words of their own', () => {
      show([bird])
      expect(end().textContent).toBe('The one card is shown.')
      expect(pill().textContent).toBe('1 of 1 card')
    })

    it('are not there when no card was found, with a guess\'s note or without', () => {
      show([])
      expect(pill()).toBeNull()
      expect(end()).toBeNull()
      // The grid, and the line of no height at the list's edge that hears a scroll near it.
      expect(Array.from(element().children, child => child.className)).toEqual(['card-grid', 'list-edge'])
    })

    it('count cards and not rulings', () => {
      show([ruling, second, bird, hummingbird], [bonus])
      expect(pill().textContent).toBe('2 of 3 cards')
      show([ruling, second], all.slice(0, 5))
      expect(pill().textContent).toBe('0 of 5 cards')
      show([ruling, second])
      expect(pill()).toBeNull()
      expect(end()).toBeNull()
    })

    it('follow the language, and say that they are English where the language lacks them', () => {
      const translatedContent = { 'All {n} cards are shown.': { Translated: 'Alle {n} Karten werden gezeigt.' } }
      show(all.slice(0, 12), [], { language: 'de', translatedContent })
      expect(end().textContent).toBe('Alle 12 Karten werden gezeigt.')
      expect(end().hasAttribute('lang')).toBe(false)
      expect(pill().textContent).toBe('12 of 12 cards')
      expect(pill().getAttribute('lang')).toBe('en')
    })
  })

  describe('the last row', () => {
    const scrolls = (dispatch: jasmine.Spy) =>
      dispatch.calls.allArgs().map(([action]) => action).filter(action => action.type === '[App] Scroll')
    const across = (columns: number) =>
      element().querySelector<HTMLElement>('.card-grid').style.setProperty('grid-template-columns', `repeat(${columns}, minmax(0, 1fr))`)

    it('is made whole when the store shows a page that ends in a short row, while cards are still to come', () => {
      show([])
      across(5)
      const dispatch = spyOn(store, 'dispatch')

      show(all.slice(0, 18), all.slice(18))
      expect(scrolls(dispatch)).toEqual([jasmine.objectContaining({ across: 5, rowOnly: true })])

      // A whole row asks for nothing, and neither does a short row that is the list's last.
      dispatch.calls.reset()
      show(all.slice(0, 20), all.slice(20))
      show(all.slice(0, 18))
      show([ruling, ...all.slice(0, 5)], all.slice(5))
      expect(scrolls(dispatch)).toEqual([])

      // Rulings are no cards of a row.
      show([ruling, second, ...all.slice(0, 4)], all.slice(4))
      expect(scrolls(dispatch)).toEqual([jasmine.objectContaining({ across: 5, rowOnly: true })])
    })

    it('is made whole when the cards across change under a list that stays', async () => {
      show([])
      across(5)
      show(all.slice(0, 20), all.slice(20))
      const dispatch = spyOn(store, 'dispatch')
      expect(scrolls(dispatch)).toEqual([])

      // A wider window, or the filters gone from beside the list: six across, and 20 cards end a row of two.
      across(6)
      const until = Date.now() + 2000
      while (!scrolls(dispatch).length && Date.now() < until) await new Promise(done => requestAnimationFrame(done))
      expect(scrolls(dispatch)[0]).toEqual(jasmine.objectContaining({ across: 6, rowOnly: true }))
    })

    it('ends the page a scroll takes: the list tells the store how many cards stand across', () => {
      show(all.slice(0, 18), all.slice(18))
      across(4)
      const dispatch = spyOn(store, 'dispatch')
      fixture.componentInstance.onScroll()
      expect(scrolls(dispatch)).toEqual([jasmine.objectContaining({ across: 4 })])
      expect(scrolls(dispatch)[0].rowOnly).toBeUndefined()
    })
  })
})

// The list is taken off the page while the daily puzzle is shown, and drawn anew afterwards. A
// list that was left for the puzzle and that a door of the band leads back to stands again where
// it stood (ListPlaceService): the cards that were drawn, the place on the page, the filters shown
// or hidden, in the language of its view. When, is ViewAddressService's (its spec); the browser
// tests walk it (e2e/filters-kept-across-birdle.spec.ts).
describe('DisplayComponent, the place of the list across the daily puzzle', () => {
  let fixture: ComponentFixture<DisplayComponent>
  let store: MockStore
  let places: ListPlaceService
  let dispatch: jasmine.Spy
  let scrolled: jasmine.Spy
  let tall: HTMLElement
  /** The search form the list is drawn in, as far as the list looks at it: whether the filters are shown. */
  let form: { filtersOpen: ReturnType<typeof signal<boolean>> }
  const all = [...initialState.displayedCards, ...initialState.displayedCardsHidden] as (BirdCard | BonusCard)[]
  const BACK = { y: 900, cards: 40, filters: false, language: 'en' }

  /**
   * What the list asked the store for so as to stand again: the cards that were drawn, as what a row of that
   * many cards lacks. (The list also makes its last row whole by itself, by the cards that stand across.)
   */
  const scrolls = (cards = BACK.cards) => dispatch.calls.allArgs().map(([action]) => action)
    .filter(action => action.type === scroll().type && action.across === cards)
  const languages = () => dispatch.calls.allArgs().map(([action]) => action)
    .filter(action => action.type === changeLanguage.type || action.type === resetLanguage.type)
  /** Rulings as the list shows them among its cards: they span the list and stand before the cards. */
  const rulings = (many: number) => Array.from({ length: many }, (_, at) => (
    { CardType: 'Ruling', id: `2020010${at}`, name: 'Action', text: 'A ruling.', source: 'European Expansion', cards: [] }
  )) as unknown as RulingCard[]
  /** The store shows these cards of the list, and the page is drawn. */
  const show = (shown: number, app: Partial<AppState> = {}) => {
    store.setState({ app: { ...initialState, displayedCards: all.slice(0, shown), displayedCardsHidden: all.slice(shown), ...app } })
    fixture.detectChanges()
    TestBed.inject(ApplicationRef).tick()
  }
  /** The list is drawn anew: with the place it is to stand at again, where one was handed over. */
  const drawn = (back: typeof BACK | null = null, app: Partial<AppState> = {}) => {
    store.setState({ app: { ...initialState, ...app } })
    places.comesBack(back)
    dispatch = jasmine.isSpy(store.dispatch) ? store.dispatch as jasmine.Spy : spyOn(store, 'dispatch')
    dispatch.calls.reset()
    fixture = TestBed.createComponent(DisplayComponent)
    show(18, app)
  }

  beforeEach(() => {
    form = { filtersOpen: signal(true) }
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [DisplayComponent, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: initialState } }),
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open', 'closeAll', 'getDialogById']) },
        { provide: SearchComponent, useValue: form },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
    store.overrideSelector(selectCard, undefined)
    places = TestBed.inject(ListPlaceService)
    // The spec's page is as long as a list of many cards: long enough to stand 900px down.
    tall = document.body.appendChild(document.createElement('div'))
    tall.style.height = `${window.innerHeight + 3000}px`
    // The specs' own page stands at its top, wherever a spec before these left it.
    window.scrollTo(0, 0)
    scrolled = spyOn(window, 'scrollTo')
  })

  afterEach(() => {
    fixture?.destroy()
    tall.remove()
    document.documentElement.classList.remove('cdk-global-scrollblock')
    document.documentElement.style.removeProperty('top')
  })

  describe('says where it stands', () => {
    it('for as long as it is on the page: how far down the page, how many cards are drawn, and whether the filters are shown', () => {
      drawn()
      show(40)
      spyOnProperty(window, 'scrollY').and.returnValue(1234.4)

      expect(places.now()).toEqual({ y: 1234, cards: 40, filters: true })
      form.filtersOpen.set(false)
      expect(places.now()).toEqual({ y: 1234, cards: 40, filters: false })

      fixture.destroy()
      expect(places.now()).withContext('the list is off the page').toBeNull()
    })

    it('behind a card\'s page, where the dialog holds the list at the window\'s top and keeps its place as an offset', () => {
      drawn()
      document.documentElement.classList.add('cdk-global-scrollblock')
      document.documentElement.style.top = '-777px'

      expect(places.now().y).toBe(777)
    })

    it('by everything it has drawn: its cards, and the rulings that stand before them', () => {
      drawn()
      const displayedCards = [...rulings(3), ...all.slice(0, 20)]
      store.setState({ app: { ...initialState, displayedCards, displayedCardsHidden: all.slice(20) } })
      fixture.detectChanges()

      expect(places.now().cards).toBe(23)
    })
  })

  describe('stands again where it stood', () => {
    it('asks for exactly the cards that were drawn, in one step, and brings the page to its place once they are drawn', () => {
      drawn(BACK)

      expect(scrolls()).toEqual([jasmine.objectContaining({ across: 40, rowOnly: true })])
      expect(scrolled).withContext('the cards are not there yet').not.toHaveBeenCalled()

      show(40)
      expect(scrolls().length).withContext('the cards are there: nothing more is asked for').toBe(1)
      expect(scrolled).toHaveBeenCalledWith(0, 900)
    })

    it('does not bring the page to a place that the page is not long enough for', () => {
      tall.style.height = '0'
      drawn({ ...BACK, y: 100_000 })
      show(40)

      expect(scrolled).not.toHaveBeenCalled()
    })

    it('brings the page there when the page has become long enough, once', () => {
      const long = spyOnProperty(document.documentElement, 'scrollHeight').and.returnValue(window.innerHeight + 100)
      drawn(BACK)
      show(40)
      expect(scrolled).withContext('the page is too short to stand 900px down').not.toHaveBeenCalled()

      long.and.returnValue(window.innerHeight + 5000)
      show(40)
      expect(scrolled.calls.allArgs()).toEqual([[0, 900]])
      show(40)
      expect(scrolled.calls.count()).withContext('and not at the pass after it').toBe(1)
    })

    it('brings the page there once, not at a later pass: what scrolls it with no wheel, touch, pointer or key is the visitor\'s', () => {
      drawn(BACK)
      show(40)
      expect(scrolled).toHaveBeenCalledWith(0, 900)
      scrolled.calls.reset()

      // The page stands elsewhere, and the list is drawn again: with what it had, and with the next cards it takes there.
      spyOnProperty(window, 'scrollY').and.returnValue(2400)
      show(40)
      show(58)
      show(58)

      expect(scrolled).withContext('the list is as whole as it was: the page stays where it was scrolled to').not.toHaveBeenCalled()
      expect(scrolls()).withContext('and nothing more was asked for').toEqual([jasmine.objectContaining({ across: 40, rowOnly: true })])
    })

    it('with its rulings among the cards, takes whole pages while no card is drawn, and then exactly what it lacks', () => {
      // 57 rulings stand before the cards, and 57 rulings and 40 cards were drawn when the list was left.
      const list = [...rulings(57), ...all]
      let app: AppState = { ...initialState, displayedCards: list.slice(0, 18), displayedCardsHidden: list.slice(18) }
      store.setState({ app })
      places.comesBack({ ...BACK, cards: 97 })
      // The store's own rule for a scroll: the list gets what it asks for.
      dispatch = spyOn(store, 'dispatch').and.callFake((action => {
        app = appReducer(app, action)
        store.setState({ app })
      }) as typeof store.dispatch)
      fixture = TestBed.createComponent(DisplayComponent)
      fixture.detectChanges()
      TestBed.inject(ApplicationRef).tick()

      const drawnNow = app.displayedCards as { CardType: string }[]
      expect(drawnNow.filter(card => card.CardType === 'Ruling').length).withContext('rulings drawn').toBe(57)
      expect(drawnNow.filter(card => card.CardType !== 'Ruling').length).withContext('cards drawn').toBe(40)
      const asked = dispatch.calls.allArgs().map(([action]) => action).filter(action => action.type === scroll().type)
      expect(asked.filter(action => !action.rowOnly)).withContext('whole pages, while nothing but rulings is drawn')
        .toEqual([scroll(), scroll(), scroll()])
      expect(asked.filter(action => action.rowOnly && action.across === 40).length).withContext('what the list lacks, by its cards')
        .toBeGreaterThan(0)
      expect(scrolled).toHaveBeenCalledWith(0, 900)
    })

    it('left among its rulings, with no card drawn, takes the pages of rulings it had', () => {
      const list = [...rulings(57), ...all]
      drawn({ ...BACK, cards: 54 }, { displayedCards: list.slice(0, 18), displayedCardsHidden: list.slice(18) })
      const pages = () => dispatch.calls.allArgs().map(([action]) => action)
        .filter(action => action.type === scroll().type && !action.rowOnly)
      expect(pages()).toEqual([scroll()])
      expect(scrolled).not.toHaveBeenCalled()

      show(0, { displayedCards: list.slice(0, 36), displayedCardsHidden: list.slice(36) })
      expect(pages()).toEqual([scroll(), scroll()])
      show(0, { displayedCards: list.slice(0, 54), displayedCardsHidden: list.slice(54) })
      expect(pages().length).withContext('the rulings are there: nothing more is asked for').toBe(2)
      expect(scrolled).toHaveBeenCalledWith(0, 900)
    })

    it('leaves a list that was left at its top with its first cards as it is drawn', () => {
      drawn({ ...BACK, y: 0, cards: 18 })

      expect(scrolls(18)).toEqual([])
      expect(scrolled).not.toHaveBeenCalled()
    })

    it('with a list shorter than it was, stands with all the cards there are', () => {
      store.setState({ app: { ...initialState } })
      places.comesBack({ ...BACK, cards: 4000 })
      dispatch = spyOn(store, 'dispatch')
      fixture = TestBed.createComponent(DisplayComponent)
      store.setState({ app: { ...initialState, displayedCards: all, displayedCardsHidden: [] } })
      fixture.detectChanges()
      TestBed.inject(ApplicationRef).tick()

      expect(scrolls(4000)).toEqual([])
      expect(scrolled).toHaveBeenCalledWith(0, 900)
    })

    it('with the filters shown or hidden as they were left, before the list is first laid out', () => {
      drawn(BACK)
      expect(form.filtersOpen()).toBe(false)
      fixture.destroy()

      form.filtersOpen.set(false)
      drawn({ ...BACK, filters: true })
      expect(form.filtersOpen()).toBe(true)
    })

    it('is brought there again when the list begins anew meanwhile, as it does when a language\'s file arrives', () => {
      drawn(BACK)
      show(40)
      scrolled.calls.reset()

      show(18)
      expect(scrolls().length).toBe(2)
      show(40)
      expect(scrolled).toHaveBeenCalledWith(0, 900)
    })

    it('is let go when the visitor touches the page or presses a key: the list is theirs', () => {
      for (const touch of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
        drawn(BACK)
        show(40)
        scrolled.calls.reset()
        dispatch.calls.reset()

        window.dispatchEvent(new Event(touch))
        show(18)
        show(40)

        expect(scrolls()).withContext(touch).toEqual([])
        expect(scrolled).withContext(touch).not.toHaveBeenCalled()
        fixture.destroy()
      }
    })

    it('is let go by itself after a while, and with the list', () => {
      jasmine.clock().install()
      try {
        drawn(BACK)
        show(40)
        scrolled.calls.reset()
        dispatch.calls.reset()
        jasmine.clock().tick(PLACE_HELD_FOR - 1)
        show(18)
        expect(scrolls().length).withContext('still held').toBe(1)

        dispatch.calls.reset()
        jasmine.clock().tick(1)
        show(17)
        expect(scrolls()).withContext('let go').toEqual([])
      } finally {
        jasmine.clock().uninstall()
      }
    })

    it('asks for nothing and moves nothing where no place was handed over: a list that is drawn anew stands at its top', () => {
      drawn()
      show(40)

      expect(scrolls()).toEqual([])
      expect(scrolled).not.toHaveBeenCalled()
      expect(languages()).toEqual([])
      expect(form.filtersOpen()).toBe(true)
    })

    it('takes the place once: the list that is drawn after it stands as a list that is drawn anew', () => {
      drawn(BACK)
      fixture.destroy()
      fixture = TestBed.createComponent(DisplayComponent)
      dispatch.calls.reset()
      show(18)

      expect(scrolls()).toEqual([])
    })

    // A list that is drawn again asks for its faces and its symbols then, and is some pixels shorter
    // until they are here. Where a ruling stood in the window the browser held the page by it while
    // the list grew, and the page ended that much further down than it was left (32px on a phone and
    // 42px in a wide window, after a reload on the puzzle). Since December 2026 a ruling's panel is
    // not what the browser holds the page by, as a card's tile is none: the page stays where it was
    // brought. The list itself brings the page nowhere a second time.
    describe('and stays there while its faces and pictures arrive', () => {
      let y: number

      /** A picture of the list that is still on its way: what is handed back says that it has arrived. */
      const late = () => {
        const picture = document.createElement('img')
        let here = false
        Object.defineProperty(picture, 'complete', { get: () => here })
        fixture.nativeElement.append(picture)
        return () => {
          here = true
          picture.dispatchEvent(new Event('load'))
        }
      }
      /** The frames after which the list has looked at the page again. */
      const looked = async () => {
        await new Promise(done => setTimeout(done))
        for (let frame = 0; frame < 3; frame++)
          await new Promise(done => requestAnimationFrame(done))
      }

      beforeEach(() => {
        // The spec's page goes where it is told to, and stands where the spec says.
        y = 0
        spyOnProperty(window, 'scrollY').and.callFake(() => y)
        scrolled.and.callFake((_x: number, to: number) => { y = to })
      })

      it('holds the page by no ruling\'s panel and by no card\'s tile: by its own box, whose top does not move', () => {
        drawn(null, { displayedCards: [...rulings(3), ...all.slice(0, 18)], displayedCardsHidden: all.slice(18) })
        const list: HTMLElement = fixture.nativeElement
        const panels = Array.from(list.querySelectorAll('.card-grid .ruling-tile'))
        const tiles = Array.from(list.querySelectorAll('.card-grid .card-tile'))

        expect([panels.length, tiles.length]).toEqual([3, 18])
        for (const part of [...panels, ...tiles])
          expect(getComputedStyle(part).overflowAnchor).withContext(part.className).toBe('none')
        expect(getComputedStyle(list.querySelector('.card-grid')).overflowAnchor).withContext('the list\'s own box').toBe('auto')
      })

      it('is not brought there a second time when they have arrived: what has scrolled the page meanwhile is the visitor\'s', async () => {
        drawn(BACK)
        const arrives = late()
        show(40)
        expect(scrolled.calls.allArgs()).toEqual([[0, 900]])

        // A script, a screen reader or a find in the page has moved the page on.
        y = 5200
        arrives()
        await looked()

        expect(scrolled.calls.allArgs()).toEqual([[0, 900]])
        expect(y).toBe(5200)
      })

      it('is brought there when they have arrived where the page was too short for its place until then, once', async () => {
        const long = spyOnProperty(document.documentElement, 'scrollHeight').and.returnValue(window.innerHeight + 880)
        drawn(BACK)
        const arrives = late()
        show(40)
        expect(scrolled).withContext('the page is 20px too short to stand 900px down').not.toHaveBeenCalled()

        // The faces are here, and the rulings are as tall as they were.
        long.and.returnValue(window.innerHeight + 920)
        arrives()
        await looked()
        expect(scrolled.calls.allArgs()).toEqual([[0, 900]])

        y = 5200
        show(40)
        await looked()
        expect(scrolled.calls.count()).withContext('and not again').toBe(1)
      })

      it('is not brought anywhere once the visitor has touched the page, or once the list is off the page', async () => {
        const long = spyOnProperty(document.documentElement, 'scrollHeight').and.returnValue(window.innerHeight + 880)
        for (const ends of ['a touch', 'the list taken off the page']) {
          long.and.returnValue(window.innerHeight + 880)
          drawn(BACK)
          const arrives = late()
          show(40)

          if (ends === 'a touch')
            window.dispatchEvent(new Event('touchstart'))
          else
            fixture.destroy()
          long.and.returnValue(window.innerHeight + 920)
          arrives()
          await looked()

          expect(scrolled).withContext(ends).not.toHaveBeenCalled()
          fixture.destroy()
        }
      })
    })

    // Whoever shows something in the list's stead until the list stands is told when it does: the
    // layer of a finger's drag back from the puzzle (PageSwipe).
    describe('and says when it stands', () => {
      let stands: jasmine.Spy

      const looked = async () => {
        await new Promise(done => setTimeout(done))
        for (let frame = 0; frame < 3; frame++)
          await new Promise(done => requestAnimationFrame(done))
      }

      beforeEach(() => {
        stands = jasmine.createSpy('stands')
        places.whenStands(stands)
      })

      it('at once where no place was handed over: a list that is drawn anew stands as it is drawn', () => {
        drawn()

        expect(stands).toHaveBeenCalledTimes(1)
      })

      it('not before it is whole and at its place with its faces and pictures here', async () => {
        drawn(BACK)
        expect(stands).withContext('the cards are not there yet').not.toHaveBeenCalled()

        show(40)
        expect(stands).withContext('at its place, in the pass that brought it there').not.toHaveBeenCalled()
        await looked()

        expect(stands).toHaveBeenCalledTimes(1)
      })

      it('when the visitor touches the page before that: the list is theirs', () => {
        drawn(BACK)

        window.dispatchEvent(new Event('pointerdown'))

        expect(stands).toHaveBeenCalledTimes(1)
      })

      it('where it is whole and the page is too short for its place, as in a window of another width: once nothing is on its way',
        async () => {
        const long = spyOnProperty(document.documentElement, 'scrollHeight').and.returnValue(window.innerHeight + 100)
        drawn(BACK)
        show(40)
        expect(stands).not.toHaveBeenCalled()
        await looked()

        expect(stands).toHaveBeenCalledTimes(1)
        expect(scrolled).withContext('the page is too short to stand 900px down').not.toHaveBeenCalled()

        // And it is still brought to its place where the page comes to be that long.
        long.and.returnValue(window.innerHeight + 5000)
        show(40)
        expect(scrolled.calls.allArgs()).toEqual([[0, 900]])
      })
    })
  })

  describe('in the language of its view', () => {
    it('asks for that language where the page shows another, with the sets of the view', () => {
      const query = { ...initialState.query, expansion: { ...initialState.query.expansion, oceania: false } }
      drawn({ ...BACK, language: 'de' }, { query })

      expect(languages()).toEqual([changeLanguage({ language: 'de', expansion: query.expansion, promoPack: query.promoPack })])
    })

    it('asks for English where the page shows another language', () => {
      drawn({ ...BACK, language: 'en' }, { language: 'de' })

      expect(languages()).toEqual([resetLanguage({ expansion: initialState.query.expansion })])
    })

    it('asks for nothing where the page shows it', () => {
      drawn({ ...BACK, language: 'de' }, { language: 'de' })

      expect(languages()).toEqual([])
    })
  })
})
