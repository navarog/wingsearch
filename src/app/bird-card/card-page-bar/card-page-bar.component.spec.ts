import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CardPageBarComponent } from './card-page-bar.component'
import { TranslatePipe } from '../../translate.pipe'
import { WORDS } from '../../words.directive'

// The bar of a card's page: the card's name, and one control, the cross. The cross closes nothing
// itself: the bar tells the page that it was pressed, and the page leaves the card
// (bird-card-detail.component.spec.ts; where that leads is way-back.service.spec.ts).
describe('CardPageBarComponent', () => {
  let fixture: ComponentFixture<CardPageBarComponent>
  let store: MockStore
  let left: MouseEvent[]

  const app = (translatedContent = {}, language = 'en') => ({ app: { translatedContent, language } })
  const bar = (named = false): HTMLElement => {
    fixture = TestBed.createComponent(CardPageBarComponent)
    fixture.componentRef.setInput('name', 'Bronzed Cowbird')
    fixture.componentRef.setInput('named', named)
    left = []
    fixture.componentInstance.left.subscribe(press => left.push(press))
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const cross = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button.close')

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CardPageBarComponent, ...WORDS],
      providers: [provideMockStore({ initialState: app() }), TranslatePipe],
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
    // Nothing of the ways back the bar used to have, each with its own words.
    expect(el.querySelector('.back')).toBeNull()
    expect(el.textContent).not.toContain('All cards')
    expect(el.textContent).not.toContain('Back to')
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
  it('tells the page when the cross is pressed, and with which press', () => {
    const el = bar()

    cross(el).click()
    expect(left.length).toBe(1)
    expect(left[0]).toBeInstanceOf(MouseEvent)
    const second = new MouseEvent('click', { detail: 2, bubbles: true })
    cross(el).dispatchEvent(second)
    expect(left).toEqual([left[0], second])
  })

  // A browser makes a click of every keydown of Enter that is not cancelled, on whatever button or
  // link has the keyboard, the repeats of a held key among them and with Shift held as well, and
  // the click does not say which it came from. Whether a key was cancelled is what the browser goes
  // by. The rule is `enterPressesOnce()`, which the bar hands every key on its cross.
  describe('Enter that is held', () => {
    const key = (on: EventTarget, name: string, repeat = false, held: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key: name, repeat, bubbles: true, cancelable: true, ...held })
      on.dispatchEvent(event)
      return event.defaultPrevented
    }
    const letGo = (name: string) => document.body.dispatchEvent(new KeyboardEvent('keyup', { key: name, bubbles: true }))
    // What the keyboard is on when the repeats come and the card is gone: the button it was opened with.
    let opener: HTMLButtonElement

    beforeEach(() => {
      opener = document.createElement('button')
      document.body.appendChild(opener)
    })
    afterEach(() => {
      letGo('Enter')
      opener.remove()
    })

    it('lets the first Enter press the cross and no repeat of it', () => {
      const el = bar()

      expect(key(cross(el), 'Enter')).toBe(false)
      expect(key(cross(el), 'Enter', true)).toBe(true)
      expect(key(cross(el), 'Enter', true)).toBe(true)
    })

    it('lets no repeat of an Enter that pressed the cross press what has the keyboard next, until Enter is let go', () => {
      const el = bar()

      key(cross(el), 'Enter')
      // The card is left, and its bar with it.
      fixture.destroy()
      expect(key(opener, 'Enter', true)).toBe(true)
      expect(key(opener, 'Enter', true)).toBe(true)
      letGo('Enter')
      expect(key(opener, 'Enter', true)).toBe(false)
      expect(key(opener, 'Enter')).toBe(false)
    })

    // `keydown.enter` in a template hears the bare key only, and a browser clicks at Shift+Enter too.
    for (const [name, held] of [['Shift', { shiftKey: true }], ['Control', { ctrlKey: true }], ['Alt', { altKey: true }],
      ['Meta', { metaKey: true }]] as [string, KeyboardEventInit][]) {
      it(`takes an Enter with ${name} held for the Enter it is, also once ${name} is let go before it`, () => {
        const el = bar()

        expect(key(cross(el), 'Enter', false, held)).toBe(false)
        expect(key(cross(el), 'Enter', true, held)).toBe(true)
        fixture.destroy()
        expect(key(opener, 'Enter', true, held)).toBe(true)
        // The other key is let go first: Enter is still down, and still repeats.
        letGo(name)
        expect(key(opener, 'Enter', true)).toBe(true)
        letGo('Enter')
        expect(key(opener, 'Enter', true)).toBe(false)
      })
    }

    // A key that is let go while another window has the keyboard is not heard of.
    it('is over at the next press of Enter, whether or not the page heard the key let go', () => {
      const el = bar()

      key(cross(el), 'Enter')
      fixture.destroy()
      expect(key(opener, 'Enter', true)).toBe(true)
      expect(key(opener, 'Enter')).toBe(false)
      expect(key(opener, 'Enter', true)).toBe(false)
    })

    it('leaves alone an Enter that was pressed elsewhere, and Space and Escape on the cross', () => {
      const el = bar()

      expect(key(opener, 'Enter')).toBe(false)
      expect(key(opener, 'Enter', true)).toBe(false)
      letGo('Enter')
      expect(key(cross(el), ' ')).toBe(false)
      expect(key(cross(el), ' ', true)).toBe(false)
      expect(key(opener, ' ', true)).toBe(false)
      expect(key(cross(el), 'Escape', true)).toBe(false)
      expect(left).toEqual([])
    })
  })

  it('shows the card\'s name only when it is told to, and keeps it from a screen reader, which has the page\'s heading', () => {
    const hidden = bar(false).querySelector('.bar-name')
    expect(hidden.classList.contains('shown')).toBe(false)
    expect(hidden.getAttribute('aria-hidden')).toBe('true')

    expect(bar(true).querySelector('.bar-name').classList.contains('shown')).toBe(true)
  })

  // "Close" is a row of the Other sheet, said through the lookup (`appLabel`), which writes the name
  // again when the language file arrives after the bar is drawn.
  it('takes the cross\'s name from the Other sheet, also when the language arrives after the bar is drawn', () => {
    const el = bar()
    expect(cross(el).getAttribute('aria-label')).toBe('Close')

    store.setState(app({ Close: { Translated: 'Schließen' } }, 'de'))
    fixture.detectChanges()
    expect(cross(el).getAttribute('aria-label')).toBe('Schließen')
  })

  // Until a language has the row the name is English, and the cross says so: a screen reader then
  // reads it as English. The English site marks nothing.
  it('says that the cross\'s name is English where the language has no word for it, and not otherwise', () => {
    const el = bar()
    const mark = () => [cross(el).getAttribute('lang'), cross(el).getAttribute('dir')]
    expect(mark()).toEqual([null, null])

    store.setState(app({}, 'de'))
    fixture.detectChanges()
    expect(cross(el).getAttribute('aria-label')).toBe('Close')
    expect(mark()).toEqual(['en', 'ltr'])

    store.setState(app({ Close: { Translated: 'Schließen' } }, 'de'))
    fixture.detectChanges()
    expect(mark()).toEqual([null, null])
  })

  // The name is set in capitals, and a browser makes capitals by the rules of the language a text
  // is said to be in: a card that has no name in the site's language is told to the bar as English.
  it('marks the card\'s name as English where the page says it is, on a site in another language', () => {
    const el = bar()
    const name = el.querySelector('.bar-name')
    const mark = () => [name.getAttribute('lang'), name.getAttribute('dir')]
    store.setState(app({}, 'tr'))
    fixture.detectChanges()
    expect(mark()).toEqual([null, null])

    fixture.componentRef.setInput('english', true)
    fixture.detectChanges()
    expect(mark()).toEqual(['en', 'ltr'])

    store.setState(app())
    fixture.detectChanges()
    expect(mark()).toEqual([null, null])
  })
})
