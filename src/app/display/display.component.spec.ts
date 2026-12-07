import { TestBed, ComponentFixture } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { Store } from '@ngrx/store'
import { MatDialog } from '@angular/material/dialog'
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router'
import { BehaviorSubject, NEVER, Subject, of } from 'rxjs'
import { DisplayComponent, HOME_TITLE } from './display.component'
import { TO_THE_LIST } from '../bird-card/card-page-bar/card-page-bar.component'
import { selectCard } from '../store/router'
import { AnalyticsService } from '../analytics.service'
import { RouterTestingModule } from '@angular/router/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { initialState } from '../store/app.reducer'
import { AppState } from '../store/app.interfaces'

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
          open: () => ({ afterClosed: () => NEVER }),
          closeAll: () => {},
          getDialogById: () => ({ componentInstance: { showCard: () => {} } }),
        } },
        { provide: Router, useValue: { navigate: () => {}, events: NEVER } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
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
  // The dialogs that are open, by their id, each with what ends it.
  let open: Map<string, Subject<void>>
  const close = (id: string) => {
    const closed = open.get(id)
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
          open: (_: unknown, config: { id: string }) => {
            open.set(config.id, new Subject<void>())
            return { afterClosed: () => open.get(config.id) }
          },
          // The app closes a dialog of another kind when it opens one; what ends it comes later.
          closeAll: () => {},
          getDialogById: (id: string) => open.has(id) ? { componentInstance: { showCard: () => {} } } : undefined,
        } },
        { provide: Router, useValue: { navigateByUrl: () => {}, events: NEVER } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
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

// Closing a card's dialog leaves the card. Where to is the page the card was opened from, which
// since the rules question page is no longer always the list; and when the dialog was closed
// because the address had already moved on, there is nowhere left to go.
describe('DisplayComponent leaving a card', () => {
  const osprey = { id: 182, CardType: 'Bird', 'Common name': 'Osprey' }
  const anatomist = { id: 1000, CardType: 'Bonus', 'Bonus card': 'Anatomist' }
  const woodstar = { id: 2000, CardType: 'Hummingbird', 'Common name': 'Amethyst Woodstar' }
  let card$: BehaviorSubject<unknown>
  let events$: Subject<unknown>
  let closed: Subject<void>[]
  // What each dialog was opened with: its `data` is what the card's page is told.
  let opened: { data: { card: unknown, fromQuestion?: boolean } }[]
  let navigateByUrl: jasmine.Spy
  const scrollRestoration = history.scrollRestoration

  const visit = (url: string) => events$.next(new NavigationEnd(1, url, url))

  beforeEach(() => {
    card$ = new BehaviorSubject<unknown>(undefined)
    events$ = new Subject<unknown>()
    closed = []
    opened = []
    navigateByUrl = jasmine.createSpy('navigateByUrl')
    TestBed.configureTestingModule({
      providers: [
        { provide: Store, useValue: { select: (s: unknown) => s === selectCard ? card$ : of([]), dispatch: () => {} } },
        { provide: MatDialog, useValue: {
          open: (_: unknown, config: { data: { card: unknown, fromQuestion?: boolean } }) => {
            closed.push(new Subject<void>())
            opened.push(config)
            return { afterClosed: () => closed[closed.length - 1] }
          },
          closeAll: () => {},
          getDialogById: () => undefined,
        } },
        { provide: Router, useValue: { navigateByUrl, events: events$ } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
        // The lookup the component asks for the words of its note.
        TranslatePipe,
      ]
    })
    TestBed.runInInjectionContext(() => new DisplayComponent()).ngOnInit()
  })

  afterEach(() => {
    history.scrollRestoration = scrollRestoration
    // Not every dialog here closes, so the width a page holds the list at is let go here.
    document.body.style.removeProperty('width')
  })

  it('goes back to the list when the card was opened from the list', () => {
    visit('/')
    card$.next(osprey)
    visit('/card/182')
    closed[0].next()

    expect(navigateByUrl).toHaveBeenCalledOnceWith('/')
  })

  it('goes back to the list when the card is the page the visit started on', () => {
    card$.next(osprey)
    visit('/card/182')
    closed[0].next()

    expect(navigateByUrl).toHaveBeenCalledOnceWith('/')
  })

  // The router's address of that page holds no question (ViewUrlStrategy); the page puts the question
  // the reader left back itself (ruling-finder-link.component.spec.ts).
  it('goes back to the rules question page the card was opened from, through other cards too', () => {
    visit('/rulings')
    card$.next(osprey)
    visit('/card/182')
    card$.next(anatomist)
    visit('/card/1000')
    closed[1].next()

    expect(navigateByUrl).toHaveBeenCalledOnceWith('/rulings')
  })

  // The way back in the bar of a bird's page says where it leads, and the bar is told which that is
  // when the page is opened: the question, for a card that was opened from one, and else the list.
  // The bar then reads "Back to the question" and closes the page as Close does, or reads "All
  // cards" and closes it with the word for the list (card-page-bar.component.spec.ts).
  it('tells a card\'s page that it was opened from a rules question, and the way back there returns to the question', () => {
    visit('/rulings')
    card$.next(osprey)
    visit('/card/182')

    expect(opened[0].data).toEqual({ card: osprey, fromQuestion: true })
    // What the bar's way back closes the page with on such a card: what Close closes it with.
    ;(closed[0] as Subject<unknown>).next('')
    expect(navigateByUrl).toHaveBeenCalledOnceWith('/rulings')
  })

  it('tells the page of a hummingbird card the same, and a page reached from the question through another card', () => {
    visit('/rulings')
    card$.next(anatomist)
    visit('/card/1000')
    card$.next(woodstar)
    visit('/card/2000')
    card$.next(osprey)
    visit('/card/182')

    expect(opened.map(dialog => dialog.data.fromQuestion)).toEqual([undefined, true, true])
  })

  it('tells a card\'s page nothing of a question when it was opened from the list or is where the visit started', () => {
    card$.next(osprey)
    visit('/card/182')
    expect(opened[0].data).toEqual({ card: osprey, fromQuestion: false })
    card$.next(undefined)

    visit('/')
    card$.next(woodstar)
    visit('/card/2000')
    expect(opened[1].data).toEqual({ card: woodstar, fromQuestion: false })
  })

  // A card of the list, after a question was asked and left: the question is no longer where the
  // card was opened from.
  it('tells a card\'s page nothing of a question that was left for the list before the card was opened', () => {
    visit('/rulings')
    visit('/')
    card$.next(osprey)
    visit('/card/182')

    expect(opened[0].data.fromQuestion).toBe(false)
  })

  it('goes to the list from "All cards"', () => {
    visit('/')
    card$.next(osprey)
    visit('/card/182')
    ;(closed[0] as Subject<unknown>).next(TO_THE_LIST)

    expect(navigateByUrl).toHaveBeenCalledOnceWith('/')
  })

  // Back from a card: `closeAll()` closes the dialog because the address no longer names a card.
  // Navigating from there used to be harmless, since the only place to be was the list.
  it('goes nowhere when the dialog closed because the address had already moved on', () => {
    visit('/rulings')
    card$.next(osprey)
    visit('/card/182')
    card$.next(undefined)
    closed[0].next()

    expect(navigateByUrl).not.toHaveBeenCalled()
  })

  it('keeps the page where it is behind the rules question, as behind a card', () => {
    visit('/rulings')
    expect(history.scrollRestoration).toBe('manual')
    visit('/')
    expect(history.scrollRestoration).toBe('auto')
    visit('/card/182')
    expect(history.scrollRestoration).toBe('manual')
  })
})

// The same for each kind of card, and for a card of one kind opened over a card of another. The
// daily puzzle's solved page links to its bird's card, and the list is not on the page while the
// puzzle is: the list drawn for that card has heard of no page before it. So closing the card leads
// to the list, and Back to the puzzle, which closes the card because the address has left it, leads
// nowhere from here.
describe('DisplayComponent, a card of each kind that has closed', () => {
  const osprey = { id: 182, CardType: 'Bird', 'Common name': 'Osprey' }
  const woodstar = { id: 2000, CardType: 'Hummingbird', 'Common name': 'Amethyst Woodstar' }
  const anatomist = { id: 1000, CardType: 'Bonus', 'Bonus card': 'Anatomist' }
  const kinds: [string, unknown, string][] = [
    ['a bird\'s page', osprey, '0'], ['a hummingbird\'s page', woodstar, '2'], ['a bonus card\'s dialog', anatomist, '1'],
  ]
  let card$: BehaviorSubject<unknown>
  let open: Map<string, Subject<void>>
  let navigateByUrl: jasmine.Spy
  const close = (id: string) => {
    const closed = open.get(id)
    open.delete(id)
    closed.next()
    closed.complete()
  }

  beforeEach(() => {
    card$ = new BehaviorSubject<unknown>(undefined)
    open = new Map()
    navigateByUrl = jasmine.createSpy('navigateByUrl')
    TestBed.configureTestingModule({
      providers: [
        { provide: Store, useValue: { select: (s: unknown) => s === selectCard ? card$ : of([]), dispatch: () => {} } },
        { provide: MatDialog, useValue: {
          open: (_: unknown, config: { id: string }) => {
            open.set(config.id, new Subject<void>())
            return { afterClosed: () => open.get(config.id) }
          },
          closeAll: () => {},
          getDialogById: (id: string) => open.has(id) ? { componentInstance: { showCard: () => {} } } : undefined,
        } },
        // No address is heard of: the list as it is drawn for a card that the puzzle linked to.
        { provide: Router, useValue: { navigateByUrl, events: NEVER } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
        // The lookup the component asks for the words of its note.
        TranslatePipe,
      ]
    })
    TestBed.runInInjectionContext(() => new DisplayComponent()).ngOnInit()
  })

  afterEach(() => document.body.style.removeProperty('width'))

  for (const [kind, card, id] of kinds) {
    it(`leads to the list when ${kind} is closed by the visitor`, () => {
      card$.next(card)
      close(id)
      expect(navigateByUrl.calls.allArgs()).toEqual([['/']])
    })

    it(`leads nowhere when ${kind} closes because the address has left the card`, () => {
      card$.next(card)
      card$.next(undefined)
      close(id)
      expect(navigateByUrl).not.toHaveBeenCalled()
    })
  }

  it('leads nowhere when a bonus card closes under a page that is still open', () => {
    card$.next(anatomist)
    card$.next(osprey)
    close('1')
    expect(navigateByUrl).not.toHaveBeenCalled()
    close('0')
    expect(navigateByUrl.calls.allArgs()).toEqual([['/']])
  })

  it('leads nowhere when a page closes under a bonus card that is still open', () => {
    card$.next(osprey)
    card$.next(anatomist)
    close('0')
    expect(navigateByUrl).not.toHaveBeenCalled()
    close('1')
    expect(navigateByUrl.calls.allArgs()).toEqual([['/']])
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
