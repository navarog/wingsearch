import { TestBed } from '@angular/core/testing'
import { Title } from '@angular/platform-browser'
import { Store } from '@ngrx/store'
import { MatDialog } from '@angular/material/dialog'
import { ActivatedRoute, Router } from '@angular/router'
import { BehaviorSubject, NEVER, of } from 'rxjs'
import { DisplayComponent, HOME_TITLE } from './display.component'
import { selectCard } from '../store/router'
import { AnalyticsService } from '../analytics.service'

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
          getDialogById: () => ({ componentInstance: { initBonuses: () => {} } }),
        } },
        { provide: Router, useValue: { navigate: () => {} } },
        { provide: ActivatedRoute, useValue: {} },
        { provide: AnalyticsService, useValue: { sendEvent: () => {} } },
      ]
    })
    title = TestBed.inject(Title)
    title.setTitle(initialTitle)
    TestBed.runInInjectionContext(() => new DisplayComponent()).ngOnInit()
  }

  afterEach(() => title.setTitle(HOME_TITLE))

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
