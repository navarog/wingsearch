import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BACK_TO_THE_QUESTION, CardPageBarComponent, TO_THE_LIST } from './card-page-bar.component'
import { TranslatePipe } from '../../translate.pipe'
import { WORDS } from '../../words.directive'

// The bar of a card's page: the way back, the card's name, Close. The way back says where it leads,
// and what it closes the page with is what takes the visitor there: `DisplayComponent` goes to the
// list when it hears TO_THE_LIST, and to where the card was opened from when it hears anything else
// (display.component.spec.ts holds that half).
describe('CardPageBarComponent', () => {
  let fixture: ComponentFixture<CardPageBarComponent>
  let store: MockStore
  let closed: jasmine.Spy

  const app = (translatedContent = {}, language = 'en') => ({ app: { translatedContent, language } })
  const bar = (fromQuestion: boolean, wayBackWords?: () => string): HTMLElement => {
    fixture = TestBed.createComponent(CardPageBarComponent)
    fixture.componentRef.setInput('name', 'Bronzed Cowbird')
    fixture.componentRef.setInput('fromQuestion', fromQuestion)
    if (wayBackWords)
      fixture.componentRef.setInput('wayBack', wayBackWords)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const wayBack = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button.back')
  const close = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button.close')
  // The words a screen reader says for the way back: the arrow before them is hidden from it.
  const said = (button: HTMLElement) => Array.from(button.childNodes)
    .filter(node => !(node instanceof HTMLElement && node.getAttribute('aria-hidden') === 'true'))
    .map(node => node.textContent).join('').trim()
  /** What the page was closed with by the last press. */
  const closedWith = () => closed.calls.mostRecent().args[0]

  beforeEach(() => {
    closed = jasmine.createSpy('close')
    TestBed.configureTestingModule({
      imports: [MatDialogModule],
      declarations: [CardPageBarComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: app() }),
        { provide: MatDialogRef, useValue: { close: closed } },
        TranslatePipe,
      ],
      // The close button's icon is left undrawn.
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  })

  it('reads "All cards" and closes the page with the word for the list', () => {
    const el = bar(false)

    expect(el.querySelectorAll('button.back').length).toBe(1)
    expect(said(wayBack(el))).toBe('All cards')
    wayBack(el).click()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(closedWith()).toBe(TO_THE_LIST)
  })

  it('reads "Back to the question" on a card opened from a rules question, and closes the page as Close does', () => {
    const el = bar(true)

    expect(el.querySelectorAll('button.back').length).toBe(1)
    expect(said(wayBack(el))).toBe('Back to the question')
    expect(el.textContent).not.toContain('All cards')
    wayBack(el).click()
    expect(closed).toHaveBeenCalledTimes(1)
    const how = closedWith()
    expect(how).not.toBe(TO_THE_LIST)

    close(el).click()
    expect(closed).toHaveBeenCalledTimes(2)
    expect(closedWith()).toBe(how)
  })

  // A card opened from the daily puzzle is handed the words of its way back, which name the puzzle.
  it('reads the words it is handed, in the language they are in at the time, and closes the page as Close does', () => {
    const words = signal('Back to Birdle')
    const el = bar(false, () => words())

    expect(el.querySelectorAll('button.back').length).toBe(1)
    expect(said(wayBack(el))).toBe('Back to Birdle')
    expect(el.textContent).not.toContain('All cards')
    // The language file arrives after the bar is drawn.
    words.set('Zurück zu Birdle')
    fixture.detectChanges()
    expect(said(wayBack(el))).toBe('Zurück zu Birdle')

    wayBack(el).click()
    expect(closed).toHaveBeenCalledTimes(1)
    const how = closedWith()
    expect(how).not.toBe(TO_THE_LIST)
    close(el).click()
    expect(closedWith()).toBe(how)
    // The handed words win over the question's: the card was opened from one place.
    expect(said(wayBack(bar(true, () => 'Back to Birdle')))).toBe('Back to Birdle')
  })

  it('is the same button either way: the arrow, then the words, first in the bar', () => {
    for (const [fromQuestion, handed] of [[false], [true], [false, () => 'Back to Birdle']] as [boolean, (() => string)?][]) {
      const el = bar(fromQuestion, handed)
      const button = wayBack(el)

      expect(el.firstElementChild).toBe(button)
      expect(button.type).toBe('button')
      expect(button.className).toBe('back')
      expect(button.firstElementChild.textContent).toBe('‹')
      expect(button.firstElementChild.getAttribute('aria-hidden')).toBe('true')
      expect(el.querySelector('.bar-name').textContent).toBe('Bronzed Cowbird')
      expect(close(el).getAttribute('aria-label')).toBe('Close')
    }
  })

  // Both ways back are rows of the Other sheet, like the words of the pages they lead to: the
  // rules question page's texts are rows too. Until a language has a row the words are English
  // and say so.
  it('takes the words of both ways back from the Other sheet, and marks them as English where the language has none', () => {
    const translated = {
      'All cards': { Translated: 'Alle Karten' },
      [BACK_TO_THE_QUESTION]: { Translated: 'Zurück zur Frage' },
    }
    const list = bar(false)
    store.setState(app(translated, 'de'))
    fixture.detectChanges()
    expect(said(wayBack(list))).toBe('Alle Karten')

    const question = bar(true)
    expect(said(wayBack(question))).toBe('Zurück zur Frage')
    expect(wayBack(question).querySelector('[lang]')).toBeNull()

    // A language that has no row for it yet.
    store.setState(app({ 'All cards': { Translated: 'Alle Karten' } }, 'de'))
    fixture.detectChanges()
    expect(said(wayBack(question))).toBe('Back to the question')
    const marked = wayBack(question).querySelector('[lang]')
    expect([marked.getAttribute('lang'), marked.getAttribute('dir')]).toEqual(['en', 'ltr'])
    expect(marked.textContent.trim()).toBe('Back to the question')
  })
})
