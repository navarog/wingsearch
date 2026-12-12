import { TestBed, ComponentFixture } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { Store } from '@ngrx/store'
import { MatDialog } from '@angular/material/dialog'
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router'
import { BehaviorSubject, NEVER, Subject, of } from 'rxjs'
import { DisplayComponent, HOME_TITLE } from './display.component'
import { selectCard } from '../store/router'
import { tryRulesPage } from '../store/rules-page'
import { AnalyticsService } from '../analytics.service'
import { RouterTestingModule } from '@angular/router/testing'
import { ElementRef, NO_ERRORS_SCHEMA } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { scroll } from '../store/app.actions'
import { initialState } from '../store/app.reducer'
import { AppState } from '../store/app.interfaces'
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
  constructor(public config: { id: string, data: unknown, disableClose?: boolean, closeOnNavigation?: boolean }) {}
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
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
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
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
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

  it('is left alone by a bonus card\'s dialog', () => {
    card$.next(anatomist)
    expect(held()).toBe('')
    close('1')
    expect(held()).toBe('')
  })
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
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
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
  let sendEvent: jasmine.Spy
  let list: DisplayComponent

  beforeEach(() => {
    // What the list stands in, as the search form's results hold it.
    around = document.body.appendChild(document.createElement('section'))
    const host = around.appendChild(document.createElement('app-display'))
    dispatch = jasmine.createSpy('dispatch')
    sendEvent = jasmine.createSpy('sendEvent')
    TestBed.configureTestingModule({
      providers: [
        TranslatePipe,
        { provide: Store, useValue: { select: () => of([]), dispatch } },
        { provide: MatDialog, useValue: {} },
        { provide: Router, useValue: { events: NEVER } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: AnalyticsService, useValue: { sendEvent } },
        { provide: WayBackService, useValue: { leave: () => {} } },
        { provide: ElementRef, useValue: new ElementRef(host) },
      ]
    })
    list = TestBed.runInInjectionContext(() => new DisplayComponent())
  })

  afterEach(() => around.remove())

  it('takes the next cards and tells Analytics of them while the list is drawn', () => {
    list.onScroll()

    expect(dispatch.calls.allArgs()).toEqual([[scroll()]])
    expect(sendEvent.calls.allArgs()).toEqual([['Scroll cards', { event_category: 'engagement' }]])
  })

  it('takes no cards and tells Analytics nothing while the list is not drawn, and takes cards again once it is', () => {
    around.style.display = 'none'
    list.onScroll()
    list.onScroll()

    expect(dispatch).not.toHaveBeenCalled()
    expect(sendEvent).not.toHaveBeenCalled()

    around.style.display = ''
    list.onScroll()

    expect(dispatch.calls.allArgs()).toEqual([[scroll()]])
    expect(sendEvent).toHaveBeenCalledTimes(1)
  })
})

// The library that tells of a scroll near the list's end remembers the height the list had when it
// last took a page of cards, and takes no page at that height again. A result that is as tall as
// the list was then is one the library would take nothing for, at any scroll: eighteen cards again
// after a filter, where nothing above the list is taller for it. The template makes the list's end
// anew for every result. These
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
  const taken = () => dispatch.calls.allArgs().filter(([action]) => action.type === scroll().type).length

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, InfiniteScrollDirective],
      declarations: [DisplayComponent, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: initialState } }),
        { provide: AnalyticsService, useValue: jasmine.createSpyObj('AnalyticsService', ['sendEvent']) },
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
        { provide: AnalyticsService, useValue: jasmine.createSpyObj('AnalyticsService', ['sendEvent']) },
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
