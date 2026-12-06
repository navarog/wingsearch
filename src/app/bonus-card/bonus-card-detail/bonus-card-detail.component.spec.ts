import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { provideMockStore } from '@ngrx/store/testing'
import { BonusCardDetailComponent } from './bonus-card-detail.component'
import { IconizePipe } from '../../iconize.pipe'
import { RulingSourcePipe } from '../../ruling-source.pipe'
import { SafePipe } from '../../safe.pipe'
import { initialState } from '../../store/app.reducer'
import { BonusCard } from '../../store/app.interfaces'

const bonuses = initialState.bonusCards as BonusCard[]

// The rulings in a bonus card's dialog. The card, the carousel and the Material parts are left
// unrendered; the pipes are real, because the texts are built out of them.
describe('BonusCardDetailComponent', () => {
  let fixture: ComponentFixture<BonusCardDetailComponent>
  const data: { card: BonusCard } = { card: null }

  const open = (card: BonusCard): HTMLElement => {
    data.card = card
    fixture = TestBed.createComponent(BonusCardDetailComponent)
    fixture.detectChanges()
    return fixture.nativeElement
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [BonusCardDetailComponent, IconizePipe, RulingSourcePipe, SafePipe],
      providers: [
        provideMockStore({ initialState: { app: initialState } }),
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
  })

  it('shows a card\'s rulings under their heading, each with its text and its source', () => {
    const anatomist = bonuses.find(card => card['Bonus card'] === 'Anatomist')
    const el = open(anatomist)
    const drawn = Array.from(el.querySelectorAll<HTMLElement>('.rulings .ruling'))

    expect(el.querySelector('.rulings h2').textContent).toBe('Official rulings')
    expect(drawn.length).toBe(anatomist.rulings.length)
    expect(drawn.length).toBeGreaterThan(1)
    drawn.forEach((ruling, index) => {
      const source = ruling.querySelector(':scope > .marks > a')
      expect(source.getAttribute('aria-label')).toMatch(/^Ruling source: \S/)
      expect(source.getAttribute('href')).toBe(anatomist.rulings[index].source)
    })
  })

  // A ruling's text is the site's summary of an answer, and the note beside it says so
  // (ruling-note.component.spec.ts has what it says, and of which ruling). Here: that no ruling
  // of any bonus card is drawn without it, and that each note is handed the ruling it stands beside.
  it('puts the note beside every ruling of every bonus card, after the source', () => {
    let rulings = 0
    for (const card of bonuses) {
      const drawn = Array.from(open(card).querySelectorAll<HTMLElement>('.rulings .ruling'))
      const beside = drawn.map(ruling => {
        const marks = Array.from(ruling.querySelectorAll(':scope > .marks > *'))
        return marks.length === 2 && marks[0].matches('a[aria-label^="Ruling source: "]')
          && marks[1].matches('app-ruling-note') && ruling.querySelectorAll('app-ruling-note').length === 1
          ? (marks[1] as unknown as { ruling: unknown }).ruling : null
      })
      expect(beside.length).withContext(card['Bonus card']).toBe(card.rulings.length)
      expect(beside.every((ruling, index) => ruling === card.rulings[index])).withContext(card['Bonus card']).toBe(true)
      expect(!!fixture.nativeElement.querySelector('.rulings')).withContext(card['Bonus card']).toBe(card.rulings.length > 0)
      rulings += drawn.length
      fixture.destroy()
    }
    expect(rulings).toBe(bonuses.reduce((sum, card) => sum + card.rulings.length, 0))
    expect(rulings).toBeGreaterThan(50)
  })
})
