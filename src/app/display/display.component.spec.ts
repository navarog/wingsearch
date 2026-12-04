import { TestBed, ComponentFixture } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { Store } from '@ngrx/store'
import { MatDialog } from '@angular/material/dialog'
import { ActivatedRoute, Router } from '@angular/router'
import { BehaviorSubject, NEVER, Subject, of } from 'rxjs'
import { DisplayComponent, HOME_TITLE } from './display.component'
import { selectCard } from '../store/router'
import { AnalyticsService } from '../analytics.service'
import { RouterTestingModule } from '@angular/router/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from '../translate.pipe'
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
        // The address a card has while it is open: what closes a card reads it (next group).
        { provide: Router, useValue: { navigate: () => {}, events: NEVER, url: '/card/182' } },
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

// A card has closed. Closed by the visitor (the way back in a page's bar, Close, Escape, a click
// beside the sheet), the address still names the card, and the app goes to the list. Closed because
// the address moved off the card (Back to the daily puzzle that linked to it), the visitor is where
// they meant to go, and the app stays there.
describe('DisplayComponent, a card that has closed', () => {
  const osprey = { id: 182, CardType: 'Bird', 'Common name': 'Osprey' }
  const woodstar = { id: 2000, CardType: 'Hummingbird', 'Common name': 'Amethyst Woodstar' }
  const anatomist = { id: 1000, CardType: 'Bonus', 'Bonus card': 'Anatomist' }
  const kinds: [string, unknown, string][] = [
    ['a bird\'s page', osprey, '0'], ['a hummingbird\'s page', woodstar, '2'], ['a bonus card\'s dialog', anatomist, '1'],
  ]
  let card$: BehaviorSubject<unknown>
  let open: Map<string, Subject<void>>
  let router: { navigate: jasmine.Spy, events: typeof NEVER, url: string }
  const close = (id: string) => {
    const closed = open.get(id)
    open.delete(id)
    closed.next()
    closed.complete()
  }

  beforeEach(() => {
    card$ = new BehaviorSubject<unknown>(undefined)
    open = new Map()
    router = { navigate: jasmine.createSpy('navigate'), events: NEVER, url: '/' }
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
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: {} },
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
      ]
    })
    TestBed.runInInjectionContext(() => new DisplayComponent()).ngOnInit()
  })

  afterEach(() => document.body.style.removeProperty('width'))

  for (const [kind, card, id] of kinds) {
    it(`leads to the list when ${kind} is closed on the card's own address`, () => {
      router.url = '/card/182?find=osprey'
      card$.next(card)
      close(id)
      expect(router.navigate.calls.allArgs()).toEqual([[['/']]])
    })

    it(`leads nowhere when ${kind} closes because the address has left the card`, () => {
      router.url = '/card/182'
      card$.next(card)
      router.url = '/birdle'
      close(id)
      expect(router.navigate).not.toHaveBeenCalled()
    })
  }

  it('leads nowhere while a card of another kind is still open', () => {
    router.url = '/card/182'
    card$.next(anatomist)
    card$.next(osprey)
    close('1')
    expect(router.navigate).not.toHaveBeenCalled()
    close('0')
    expect(router.navigate.calls.allArgs()).toEqual([[['/']]])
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
      declarations: [DisplayComponent, TranslatePipe],
      providers: [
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
