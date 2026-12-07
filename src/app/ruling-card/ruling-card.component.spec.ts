import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { RulingCardComponent } from './ruling-card.component'
import { IconizePipe } from '../iconize.pipe'
import { RulingSourcePipe } from '../ruling-source.pipe'
import { SafePipe } from '../safe.pipe'
import { TranslatePipe } from '../translate.pipe'
import { initialState } from '../store/app.reducer'
import { RulingCard } from '../store/app.interfaces'
import { rulingCorpus } from '../store/rulings'

// Every ruling the list can show: the general ones, as the rulings view holds them.
const corpus: RulingCard[] = rulingCorpus(initialState.birdCards, initialState.bonusCards).rulingCards

// A ruling's panel in the list. The Material parts and the router's links are left unrendered.
describe('RulingCardComponent', () => {
  let fixture: ComponentFixture<RulingCardComponent>

  const show = (card: RulingCard): HTMLElement => {
    fixture = TestBed.createComponent(RulingCardComponent)
    fixture.componentInstance.card = card
    fixture.detectChanges()
    return fixture.nativeElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [RulingCardComponent, IconizePipe, RulingSourcePipe, SafePipe, TranslatePipe],
      providers: [provideMockStore({ initialState: { app: { translatedContent: {} } } })],
      schemas: [NO_ERRORS_SCHEMA],
    })
  })

  it('heads a ruling with its heading and its source, and shows its text', () => {
    const card = corpus.find(ruling => ruling.source.startsWith('http') && ruling.cards.length)
    const el = show(card)
    const source = el.querySelector('.ruling-header > a')

    expect(el.querySelector('.ruling-header > h2').textContent.trim().length).toBeGreaterThan(0)
    expect(source.getAttribute('href')).toBe(card.source)
    expect(source.getAttribute('aria-label')).toMatch(/^Ruling source: \S/)
    expect(el.querySelector('.ruling-text').textContent.trim().length).toBeGreaterThan(0)
  })

  // A ruling's text is the site's summary of an answer, and the note beside it says so
  // (ruling-note.component.spec.ts has what it says, and of which ruling). Here: that no panel is
  // drawn without it, that each note is handed its panel's ruling, and that its link is counted
  // as the source's own link beside it is.
  it('puts the note in the heading of every ruling the list can show, after the source', () => {
    expect(corpus.length).toBeGreaterThan(50)
    for (const card of corpus) {
      const el = show(card)
      const row = Array.from(el.querySelectorAll('.ruling-header > *'))
      const note = row[2] as unknown as HTMLElement & { ruling: unknown, counted: unknown }

      expect(row.map(part => part.tagName)).withContext(card.id).toEqual(['H2', 'A', 'APP-RULING-NOTE'])
      expect(el.querySelectorAll('app-ruling-note').length).withContext(card.id).toBe(1)
      expect(note.ruling).withContext(card.id).toBe(card)
      expect(note.counted).withContext(card.id).toBe(true)
      expect(note.classList).withContext(card.id).toContain('in-row')
      // The source's own link is the one that tells Analytics, where the source is a link.
      expect(row[1].getAttribute('appAnalyticsEvent')).withContext(card.id)
        .toBe(card.source.startsWith('http') ? 'Ruling source' : null)
      fixture.destroy()
    }
  })
})
