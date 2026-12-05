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
        { provide: Router, useValue: { navigate: () => {}, events: NEVER } },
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
