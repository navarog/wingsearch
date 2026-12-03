import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { RouterTestingModule } from '@angular/router/testing'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { DisplayComponent } from './display.component'
import { TranslatePipe } from '../translate.pipe'
import { selectCard } from '../store/router'
import { initialState } from '../store/app.reducer'
import { AppState } from '../store/app.interfaces'
import { AnalyticsService } from '../analytics.service'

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
