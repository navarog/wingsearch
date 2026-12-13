import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CardPageBarComponent } from './card-page-bar.component'
import { TranslatePipe } from '../../translate.pipe'
import { WORDS } from '../../words.directive'

// The bar of a card's page: the link to the list, "Back", on a bird's page the pair "Card" and
// "Bird", and the card's name. "Back" closes nothing itself: the bar tells the page that it was
// pressed, and the page leaves the card (bird-card-detail.component.spec.ts; where that leads is
// way-back.service.spec.ts). The pair moves nothing itself either: the bar tells the page which
// container was asked for.
describe('CardPageBarComponent', () => {
  let fixture: ComponentFixture<CardPageBarComponent>
  let store: MockStore
  let left: MouseEvent[]
  let jumps: string[]

  const app = (translatedContent = {}, language = 'en') => ({ app: { translatedContent, language } })
  const bar = (named = false): HTMLElement => {
    fixture = TestBed.createComponent(CardPageBarComponent)
    fixture.componentRef.setInput('name', 'Bronzed Cowbird')
    fixture.componentRef.setInput('named', named)
    left = []
    jumps = []
    fixture.componentInstance.left.subscribe(press => left.push(press))
    fixture.componentInstance.jump.subscribe(part => jumps.push(part))
    fixture.detectChanges()
    return fixture.nativeElement
  }
  /** The bar of a bird's page, which has the pair; `at` is the container that has reached the bar. */
  const paired = (at: 'card' | 'bird' | null = null): HTMLElement => {
    const el = bar()
    fixture.componentRef.setInput('pair', true)
    fixture.componentRef.setInput('at', at)
    fixture.detectChanges()
    return el
  }
  const back = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button.back')
  const pair = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('.pair button'))

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CardPageBarComponent, ...WORDS],
      providers: [provideMockStore({ initialState: app() }), TranslatePipe],
      // The router's link and the count's directive are left undrawn: the bar's words are the page's own text.
      schemas: [NO_ERRORS_SCHEMA],
    })
    store = TestBed.inject(MockStore)
  })

  it('has one control that leaves the card, "Back", after the link to the list and before the card\'s name', () => {
    const el = bar()

    expect(el.querySelectorAll('button, [role="button"], [tabindex]').length).toBe(1)
    expect(el.querySelectorAll('a').length).toBe(1)
    expect(Array.from(el.children).map(child => child.className)).toEqual(['home', 'back', 'bar-name'])
    expect(el.querySelector('.bar-name').textContent).toBe('Bronzed Cowbird')
    expect(back(el).type).toBe('button')
    // The cross is gone, and with it the name "Close": no second way out beside "Back".
    expect(el.querySelector('.close')).toBeNull()
    expect(el.textContent).not.toContain('×')
    expect(el.querySelector('[aria-label="Close"]')).toBeNull()
    // Nothing of the ways back the bar once had, each with its own words.
    expect(el.textContent).not.toContain('All cards')
    expect(el.textContent).not.toContain('Back to')
  })

  // A word of the page's own text, and not the name of an icon for the icon font to turn into one:
  // the icon font is a file, and while it is on its way an icon is a gap.
  it('draws "Back" as a word, which is its name for a screen reader too, and no icon of the icon font', () => {
    const el = bar()
    const button = back(el)

    expect(button.textContent.trim()).toBe('Back')
    expect(button.querySelector('mat-icon')).toBeNull()
    expect(el.querySelector('.material-icons')).toBeNull()
    // The word is the name: nothing of it is hidden, and no second name is written over it.
    expect(button.querySelector('[aria-hidden]')).toBeNull()
    expect(button.hasAttribute('aria-label')).toBe(false)
  })

  // With the press itself, by which the second press of a double press is told from a press of its own
  // (way-back.service.spec.ts).
  it('tells the page when "Back" is pressed, and with which press', () => {
    const el = bar()

    back(el).click()
    expect(left.length).toBe(1)
    expect(left[0]).toBeInstanceOf(MouseEvent)
    const second = new MouseEvent('click', { detail: 2, bubbles: true })
    back(el).dispatchEvent(second)
    expect(left).toEqual([left[0], second])
    expect(jumps).toEqual([])
  })

  // The logo's bird and the site's name lead to the list. Both are for the eye: the link's name says them.
  it('has the link to the list first, named by the site and where it leads, its picture and its word kept from a screen reader', () => {
    const el = bar()
    const home = el.querySelector<HTMLAnchorElement>('a.home')

    expect(el.firstElementChild).toBe(home)
    expect(home.getAttribute('routerLink')).toBe('/')
    expect(home.getAttribute('aria-label')).toBe('Wingsearch: all cards')
    expect(home.textContent.trim()).toBe('Wingsearch')
    expect(Array.from(home.children).map(child => [child.className, child.getAttribute('aria-hidden')]))
      .toEqual([['logo', 'true'], ['site', 'true']])
    // The picture is a file the site has, laid as a background: no drawing of the bar's own.
    expect(home.querySelector<HTMLElement>('.logo').style.backgroundImage).toContain('assets/icons/pwa/192-any-perch.png')
    expect(home.querySelector('img, svg, mat-icon')).toBeNull()

    store.setState(app({ 'Wingsearch: all cards': { Translated: 'Wingsearch: alle Karten' } }, 'de'))
    fixture.detectChanges()
    expect(home.getAttribute('aria-label')).toBe('Wingsearch: alle Karten')
    // The site's name is a name, and the same in every language.
    expect(home.textContent.trim()).toBe('Wingsearch')
  })

  // The pair leads to the page's two containers. A page that has only one of them has no pair.
  describe('the pair', () => {
    it('is not there unless the page says that it has both containers', () => {
      const el = bar()

      expect(el.querySelector('.pair')).toBeNull()
      expect(el.querySelectorAll('button').length).toBe(1)
    })

    it('is two buttons, "Card" and "Bird", in a named group between "Back" and the card\'s name', () => {
      const el = paired()
      const group = el.querySelector('.pair')

      expect(Array.from(el.children).map(child => child.className)).toEqual(['home', 'back', 'pair', 'bar-name'])
      expect(group.getAttribute('role')).toBe('group')
      expect(group.getAttribute('aria-label')).toBe('Go to a part of this page')
      expect(pair(el).map(button => [button.type, button.textContent.trim(), button.getAttribute('aria-controls')]))
        .toEqual([['button', 'Card', 'page-card'], ['button', 'Bird', 'page-bird']])
      expect(el.querySelectorAll('button').length).toBe(3)
    })

    it('marks neither button when the page opens, and then the one whose container has reached the bar, and no other', () => {
      const el = paired()
      const marked = () => pair(el).map(button => button.getAttribute('aria-current'))
      expect(marked()).toEqual([null, null])

      fixture.componentRef.setInput('at', 'card')
      fixture.detectChanges()
      expect(marked()).toEqual(['true', null])

      fixture.componentRef.setInput('at', 'bird')
      fixture.detectChanges()
      expect(marked()).toEqual([null, 'true'])

      fixture.componentRef.setInput('at', null)
      fixture.detectChanges()
      expect(marked()).toEqual([null, null])
      // "Back" is never marked.
      expect(back(el).hasAttribute('aria-current')).toBe(false)
    })

    it('tells the page which container a press asks for, and leaves nothing', () => {
      const el = paired()

      pair(el)[1].click()
      pair(el)[0].click()
      pair(el)[1].click()
      expect(jumps).toEqual(['bird', 'card', 'bird'])
      expect(left).toEqual([])
    })

    it('hands the count the pair\'s one name, and which of the two it was', () => {
      const el = paired()

      expect(pair(el).map(button => [button.getAttribute('appCount'), button.getAttribute('countOf')]))
        .toEqual([['card-page-jump', 'card'], ['card-page-jump', 'bird']])
      expect(el.querySelector('a.home').getAttribute('appCount')).toBe('list-link')
      // "Back" is not counted, as the cross was not.
      expect(back(el).hasAttribute('appCount')).toBe(false)
    })

    it('takes its words from the Other sheet, also when the language arrives after the bar is drawn, and says which are English', () => {
      const el = paired()
      const mark = (button: Element) => [button.getAttribute('lang'), button.getAttribute('dir')]
      expect(pair(el).map(mark)).toEqual([[null, null], [null, null]])

      store.setState(app({
        Card: { Translated: 'Karte' }, 'Go to a part of this page': { Translated: 'Zu einem Teil dieser Seite' },
      }, 'de'))
      fixture.detectChanges()
      expect(pair(el).map(button => button.textContent.trim())).toEqual(['Karte', 'Bird'])
      expect(pair(el).map(mark)).toEqual([[null, null], ['en', 'ltr']])
      expect(el.querySelector('.pair').getAttribute('aria-label')).toBe('Zu einem Teil dieser Seite')
    })
  })

  // A browser makes a click of every keydown of Enter that is not cancelled, on whatever button or
  // link has the keyboard, the repeats of a held key among them and with Shift held as well, and
  // the click does not say which it came from. Whether a key was cancelled is what the browser goes
  // by. The rule is `enterPressesOnce()`, which the bar hands every key on "Back".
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

    it('lets the first Enter press "Back" and no repeat of it', () => {
      const el = bar()

      expect(key(back(el), 'Enter')).toBe(false)
      expect(key(back(el), 'Enter', true)).toBe(true)
      expect(key(back(el), 'Enter', true)).toBe(true)
    })

    it('lets no repeat of an Enter that pressed "Back" press what has the keyboard next, until Enter is let go', () => {
      const el = bar()

      key(back(el), 'Enter')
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

        expect(key(back(el), 'Enter', false, held)).toBe(false)
        expect(key(back(el), 'Enter', true, held)).toBe(true)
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

      key(back(el), 'Enter')
      fixture.destroy()
      expect(key(opener, 'Enter', true)).toBe(true)
      expect(key(opener, 'Enter')).toBe(false)
      expect(key(opener, 'Enter', true)).toBe(false)
    })

    it('leaves alone an Enter that was pressed elsewhere, and Space and Escape on "Back"', () => {
      const el = bar()

      expect(key(opener, 'Enter')).toBe(false)
      expect(key(opener, 'Enter', true)).toBe(false)
      letGo('Enter')
      expect(key(back(el), ' ')).toBe(false)
      expect(key(back(el), ' ', true)).toBe(false)
      expect(key(opener, ' ', true)).toBe(false)
      expect(key(back(el), 'Escape', true)).toBe(false)
      expect(left).toEqual([])
    })

    // The rule is the control's that leaves a card: a button of the pair leaves nothing, and a held
    // Enter on it asks for its container again, which is where the page already is.
    it('is "Back"\'s alone: an Enter held on a button of the pair is not cancelled', () => {
      const el = paired()

      expect(key(pair(el)[1], 'Enter')).toBe(false)
      expect(key(pair(el)[1], 'Enter', true)).toBe(false)
    })
  })

  it('shows the card\'s name only when it is told to, and keeps it from a screen reader, which has the page\'s heading', () => {
    const hidden = bar(false).querySelector('.bar-name')
    expect(hidden.classList.contains('shown')).toBe(false)
    expect(hidden.getAttribute('aria-hidden')).toBe('true')

    expect(bar(true).querySelector('.bar-name').classList.contains('shown')).toBe(true)
  })

  // "Back" is a row of the Other sheet, said through the lookup (`appWords`), which writes the word
  // again when the language file arrives after the bar is drawn.
  it('takes the word "Back" from the Other sheet, also when the language arrives after the bar is drawn', () => {
    const el = bar()
    expect(back(el).textContent.trim()).toBe('Back')

    store.setState(app({ Back: { Translated: 'Zurück' } }, 'de'))
    fixture.detectChanges()
    expect(back(el).textContent.trim()).toBe('Zurück')
  })

  // Until a language has the row the word is English, and "Back" says so: a screen reader then
  // reads it as English. The English site marks nothing.
  it('says that the word "Back" is English where the language has no word for it, and not otherwise', () => {
    const el = bar()
    const mark = () => [back(el).getAttribute('lang'), back(el).getAttribute('dir')]
    expect(mark()).toEqual([null, null])

    store.setState(app({}, 'de'))
    fixture.detectChanges()
    expect(back(el).textContent.trim()).toBe('Back')
    expect(mark()).toEqual(['en', 'ltr'])

    store.setState(app({ Back: { Translated: 'Zurück' } }, 'de'))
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
