import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BonusCardDetailComponent } from './bonus-card-detail.component'
import { IconizePipe } from '../../iconize.pipe'
import { RulingSourcePipe } from '../../ruling-source.pipe'
import { SafePipe } from '../../safe.pipe'
import { WORDS } from '../../words.directive'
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
      declarations: [BonusCardDetailComponent, IconizePipe, RulingSourcePipe, SafePipe, ...WORDS],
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

  // The note on a card's texts that are not a printed edition's (translation-note.component.spec.ts
  // has what it says). Here: which cards have it, where it stands in the dialog, and what "Show the
  // English text" does. The card is the site's own with a made-up German laid over it.
  describe('the note on texts that are not a printed edition\'s', () => {
    const note = (el: HTMLElement) =>
      el.querySelector('app-translation-note') as unknown as HTMLElement & { card: BonusCard, english: boolean }
    const anatomist = bonuses.find(card => card['Bonus card'] === 'Anatomist')
    const mixed: BonusCard = {
      ...anatomist, 'Bonus card': 'Anatom', Condition: 'Vögel mit Körperteilen im Namen', Note: 'Ein Eintrag des Anhangs.',
      translated: ['Bonus card', 'Condition', 'Note'], m: ['Condition', 'Note'],
    }
    const order = (el: HTMLElement) => Array.from(el.querySelector('.card-wrapper').children)
      .map(part => part.tagName === 'DIV' ? part.className.split(' ')[0] : part.tagName.toLowerCase())

    it('is on no bonus card that is printed throughout, in English or in another language', () => {
      for (const card of bonuses) {
        expect(note(open(card))).withContext(card['Bonus card']).toBeNull()
        fixture.destroy()
      }
      const el = open({ ...mixed, m: undefined })
      expect(note(el)).toBeNull()
      expect(el.querySelector('.card-wrapper').hasAttribute('data-names')).toBeFalse()
    })

    it('stands under the card\'s texts and before its rulings, and nothing is added to the card', () => {
      const el = open(mixed)
      expect(order(el)).toEqual(['card-content', 'note', 'app-translation-note', 'rulings'])
      expect(note(el).card).toBe(mixed)
      expect(note(el).english).toBeFalse()
      expect(el.querySelector('.card-content').children.length).toBe(1)
    })

    it('stands right under a card that has no appendix entry, and the rulings follow it where they stand', () => {
      const el = open({ ...mixed, Note: null, translated: ['Bonus card', 'Condition'], m: ['Condition'] })
      expect(order(el)).toEqual(['card-content', 'app-translation-note', 'rulings'])
      expect(note(el).classList).toContain('alone')
      // Without the note the rulings are drawn up to the card; with it they follow the note.
      expect(el.querySelector('.rulings').classList).not.toContain('negative-margin')
      fixture.destroy()
      expect(open({ ...anatomist, Note: null }).querySelector('.rulings').classList).toContain('negative-margin')
    })

    it('shows the named texts in English in place when asked, says that they are English, and leaves the printed ones', () => {
      const store = TestBed.inject(MockStore)
      store.setState({ app: { ...initialState, language: 'de' } })
      const el = open(mixed)
      const entry = () => el.querySelector<HTMLElement>('.note > div')
      const card = () => (el.querySelector('.card-content app-bonus-card') as unknown as { card: BonusCard }).card
      expect(entry().textContent).toBe('Ein Eintrag des Anhangs.')
      expect(entry().getAttribute('lang')).toBeNull()

      fixture.componentInstance.showEnglish(true)
      fixture.detectChanges()
      expect(card().Condition).toBe(anatomist.Condition)
      expect(card()['Bonus card']).toBe('Anatom')
      expect(card().translated).toEqual(['Bonus card'])
      expect(entry().getAttribute('lang')).toBe('en')
      expect(entry().getAttribute('dir')).toBe('ltr')
      expect(note(el).card).toBe(mixed)
      expect(note(el).english).toBeTrue()

      fixture.componentInstance.showEnglish(false)
      fixture.detectChanges()
      expect(card()).toBe(mixed)
      expect(entry().textContent).toBe('Ein Eintrag des Anhangs.')

      // Another card is shown as the language has it.
      fixture.componentInstance.showEnglish(true)
      fixture.componentInstance.showCard(anatomist)
      fixture.detectChanges()
      expect(note(el)).toBeNull()
      expect(card()).toBe(anatomist)
    })
  })
})
