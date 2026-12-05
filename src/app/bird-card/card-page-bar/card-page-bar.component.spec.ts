import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CardPageBarComponent } from './card-page-bar.component'
import { TranslatePipe } from '../../translate.pipe'
import { WayBackService } from '../../way-back.service'

// The bar of a card's page: the card's name, and one control, the cross. The cross closes nothing
// itself: it asks to leave the card, and where that leads is WayBackService's (way-back.service.spec.ts).
describe('CardPageBarComponent', () => {
  let fixture: ComponentFixture<CardPageBarComponent>
  let store: MockStore
  let left: jasmine.Spy

  const app = (translatedContent = {}) => ({ app: { translatedContent, language: 'en' } })
  const bar = (named = false): HTMLElement => {
    fixture = TestBed.createComponent(CardPageBarComponent)
    fixture.componentRef.setInput('name', 'Bronzed Cowbird')
    fixture.componentRef.setInput('named', named)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const cross = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button.close')

  beforeEach(() => {
    left = jasmine.createSpy('leave')
    TestBed.configureTestingModule({
      declarations: [CardPageBarComponent],
      providers: [
        provideMockStore({ initialState: app() }),
        { provide: WayBackService, useValue: { leave: left } },
        TranslatePipe,
      ],
      // Material's button is left undrawn: the cross is the page's own text.
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  })

  it('has one control, the cross, after the card\'s name', () => {
    const el = bar()

    expect(el.querySelectorAll('button, a, [role="button"], [tabindex]').length).toBe(1)
    expect(Array.from(el.children).map(child => child.className)).toEqual(['bar-name', 'close'])
    expect(el.querySelector('.bar-name').textContent).toBe('Bronzed Cowbird')
    expect(cross(el).type).toBe('button')
    // Nothing of the two ways back the bar used to have.
    expect(el.querySelector('.back')).toBeNull()
    expect(el.textContent).not.toContain('All cards')
    expect(el.textContent).not.toContain('Back to the question')
  })

  // A character of whatever font the device has, and not the name of an icon for the icon font to
  // turn into one: the icon font is a file, and while it is on its way an icon is a gap.
  it('draws the cross as a character, hidden from a screen reader, which is told "Close"', () => {
    const el = bar()
    const button = cross(el)

    expect(button.textContent.trim()).toBe('×')
    expect(button.querySelector('mat-icon')).toBeNull()
    expect(el.querySelector('.material-icons')).toBeNull()
    expect(button.querySelector('.cross').getAttribute('aria-hidden')).toBe('true')
    expect(button.getAttribute('aria-label')).toBe('Close')
  })

  // With the press itself, by which the second press of a double press is told from a press of its own
  // (way-back.service.spec.ts).
  it('asks to leave the card when the cross is pressed, and says with which press', () => {
    const el = bar()

    cross(el).click()
    expect(left).toHaveBeenCalledTimes(1)
    expect(left.calls.mostRecent().args[0]).toBeInstanceOf(MouseEvent)
    const second = new MouseEvent('click', { detail: 2, bubbles: true })
    cross(el).dispatchEvent(second)
    expect(left).toHaveBeenCalledTimes(2)
    expect(left.calls.mostRecent().args[0]).toBe(second)
  })

  it('shows the card\'s name only when it is told to, and keeps it from a screen reader, which has the page\'s heading', () => {
    const hidden = bar(false).querySelector('.bar-name')
    expect(hidden.classList.contains('shown')).toBe(false)
    expect(hidden.getAttribute('aria-hidden')).toBe('true')

    expect(bar(true).querySelector('.bar-name').classList.contains('shown')).toBe(true)
  })

  // "Close" is a row of the Other sheet. The pipe is pure, so the name is read through the
  // component, which follows the language file when it arrives after the bar is drawn.
  it('takes the cross\'s name from the Other sheet, also when the language arrives after the bar is drawn', () => {
    const el = bar()
    expect(cross(el).getAttribute('aria-label')).toBe('Close')

    store.setState(app({ Close: { Translated: 'Schließen' } }))
    fixture.detectChanges()
    expect(cross(el).getAttribute('aria-label')).toBe('Schließen')
  })
})
