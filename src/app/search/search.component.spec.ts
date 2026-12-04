import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { FormsModule, ReactiveFormsModule } from '@angular/forms'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatAutocompleteModule } from '@angular/material/autocomplete'
import { MatButtonModule } from '@angular/material/button'
import { MatChipsModule } from '@angular/material/chips'
import { MatExpansionModule } from '@angular/material/expansion'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatIconModule } from '@angular/material/icon'
import { MatSelectModule } from '@angular/material/select'
import { MatTooltipModule } from '@angular/material/tooltip'
import { NgxSliderModule } from '@angular-slider/ngx-slider'
import { TranslatePipe } from '../translate.pipe'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SearchComponent } from './search.component'
import { CookiesService } from '../cookies.service'
import { AnalyticsService } from '../analytics.service'
import { search } from '../store/app.actions'

// The component's state handling only: it is built in an injection context rather than rendered, so the
// template's Material, slider and chip dependencies stay out of it.
describe('SearchComponent', () => {
  let store: MockStore
  let cookies: jasmine.SpyObj<CookiesService>
  let component: SearchComponent

  const lastSearch = () => {
    const calls = (store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0])
      .filter(action => action.type === search.type)
    return calls[calls.length - 1]
  }

  beforeEach(() => {
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.returnValue('')
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({ initialState: { app: { displayedStats: { rulingCards: 0, fanArtCards: 0 } } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: {} },
        { provide: AnalyticsService, useValue: {} },
      ],
    })
    store = TestBed.inject(MockStore)
    spyOn(store, 'dispatch').and.callThrough()
    component = TestBed.runInInjectionContext(() => new SearchComponent())
  })

  it('starts with the Fan Art Pack filter off', () => {
    expect(component.query.fanArt).toBe(false)
    expect(lastSearch().fanArt).toBe(false)
  })

  it('searches again with the filter on, and off again', () => {
    component.toggleFanArt()
    expect(lastSearch().fanArt).toBe(true)

    component.toggleFanArt()
    expect(lastSearch().fanArt).toBe(false)
  })

  it('switches it off on Reset', () => {
    component.toggleFanArt()
    component.clearFilter()

    expect(component.query.fanArt).toBe(false)
    expect(lastSearch().fanArt).toBe(false)
  })

  // Expansions and promo packs persist because they describe a player's collection; this narrows the
  // list, and a site that came back showing 255 birds would look broken.
  it('keeps no cookie for it', () => {
    component.toggleFanArt()

    expect(cookies.setCookie).not.toHaveBeenCalled()
  })
})

// Rendered for real this time, because the keyboard handling lives in the template: the toggle is a
// span with role="button", so Enter and Space both have to be wired up by hand.
describe('SearchComponent template', () => {
  let fixture: ComponentFixture<SearchComponent>
  let toggle: HTMLElement

  beforeEach(() => {
    const cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.returnValue('')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatButtonModule,
        MatChipsModule, MatExpansionModule, MatFormFieldModule, MatInputModule, MatIconModule,
        MatSelectModule, MatTooltipModule, NgxSliderModule,
      ],
      declarations: [SearchComponent, TranslatePipe],
      providers: [
        provideMockStore({ initialState: { app: {
          activeBonusCards: [], bonusCards: [], translatedContent: {},
          displayedStats: { rulingCards: 0, fanArtCards: 255 },
        } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: {} },
        { provide: AnalyticsService, useValue: {} },
      ],
      // app-stats and the analytics directive are not under test.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(SearchComponent)
    fixture.detectChanges()
    toggle = fixture.nativeElement.querySelector('.fan-art-toggle')
  })

  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true })
    toggle.dispatchEvent(event)
    fixture.detectChanges()
    return event
  }

  it('shows the count of birds on display that have a Fan Art card', () => {
    expect(toggle.textContent).toContain('Fan Art Pack')
    expect(toggle.querySelector('.fan-art-count').textContent.trim()).toBe('255')
  })

  it('toggles on click, and reports its state', () => {
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    toggle.click()
    fixture.detectChanges()

    expect(fixture.componentInstance.query.fanArt).toBe(true)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
  })

  it('toggles on Enter', () => {
    press('Enter')

    expect(fixture.componentInstance.query.fanArt).toBe(true)
  })

  it('toggles on Space without scrolling the page', () => {
    const event = press(' ')

    expect(fixture.componentInstance.query.fanArt).toBe(true)
    expect(event.defaultPrevented).toBe(true)
  })

  // The search field and its clear button are inside the panel's header, and the header opens or
  // closes the panel on every Enter and Space keydown that reaches it, cancelling the key as it
  // does. A cancelled key is one the browser does nothing with: no space typed, no button pressed.
  describe('keys in the panel header', () => {
    let header: HTMLElement
    let input: HTMLInputElement

    // With the keyCode a browser sends, because that is what the header reads.
    const keydown = (target: HTMLElement, key: 'Enter' | ' ', init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', {
        key, keyCode: key === 'Enter' ? 13 : 32, cancelable: true, bubbles: true, ...init
      })
      target.dispatchEvent(event)
      fixture.detectChanges()
      return event
    }
    const expanded = () => header.getAttribute('aria-expanded')
    const clearButton = () => {
      input.value = 'osprey'
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      return fixture.nativeElement.querySelector('mat-panel-title button[aria-label="Clear"]') as HTMLElement
    }
    // What the component asks to tell a phone from a desktop, answered here and not by the
    // machine the specs run on.
    const mainPointerIs = (pointer: 'finger' | 'mouse') => {
      const matchMedia = window.matchMedia.bind(window)
      spyOn(window, 'matchMedia').and.callFake((query: string) =>
        query === '(pointer: coarse)' ? { matches: pointer === 'finger' } as MediaQueryList : matchMedia(query))
    }

    beforeEach(() => {
      header = fixture.nativeElement.querySelector('mat-expansion-panel-header')
      input = fixture.nativeElement.querySelector('mat-panel-title input')
    })

    it('leaves the panel closed on Enter in the search field', () => {
      const event = keydown(input, 'Enter')

      expect(expanded()).toBe('false')
      expect(event.defaultPrevented).toBe(false)
    })

    it('leaves the panel open on Enter in the search field', () => {
      header.click()
      fixture.detectChanges()
      expect(expanded()).toBe('true')

      keydown(input, 'Enter')

      expect(expanded()).toBe('true')
    })

    it('leaves Space in the search field to type a space', () => {
      const event = keydown(input, ' ')

      expect(expanded()).toBe('false')
      expect(event.defaultPrevented).toBe(false)
    })

    it('leaves Enter and Space on the clear button to press the button', () => {
      const clear = clearButton()

      for (const key of ['Enter', ' '] as const) {
        const event = keydown(clear, key)

        expect(expanded()).toBe('false')
        expect(event.defaultPrevented).toBe(false)
      }
    })

    // Nothing else in the header can take the focus today: the count chips are click-only. The keys
    // stop at the header's title all the same, so a control that one day can is covered.
    it('keeps Enter and Space from anywhere else in the title away from the header', () => {
      const stats = fixture.nativeElement.querySelector('mat-panel-title app-stats') as HTMLElement
      expect(stats).withContext('the count chips are in the header from 600px up').not.toBeNull()

      for (const key of ['Enter', ' '] as const) {
        const event = keydown(stats, key)

        expect(expanded()).toBe('false')
        expect(event.defaultPrevented).toBe(false)
      }
    })

    it('still opens and closes the panel on Enter, on Space and on a click on the header itself', () => {
      expect(keydown(header, 'Enter').defaultPrevented).toBe(true)
      expect(expanded()).toBe('true')

      expect(keydown(header, ' ').defaultPrevented).toBe(true)
      expect(expanded()).toBe('false')

      header.click()
      fixture.detectChanges()
      expect(expanded()).toBe('true')
    })

    it('keeps the focus in the field on Enter where the main pointer is a mouse', () => {
      mainPointerIs('mouse')
      input.focus()
      keydown(input, 'Enter')

      expect(document.activeElement).toBe(input)
    })

    // A phone: giving up the focus is what puts the on-screen keyboard away.
    it('gives up the focus on Enter where the main pointer is a finger', () => {
      mainPointerIs('finger')
      input.focus()
      keydown(input, 'Enter')

      expect(document.activeElement).not.toBe(input)
      expect(expanded()).toBe('false')
    })

    it('keeps the focus on Space, and on an Enter that belongs to an input method', () => {
      mainPointerIs('finger')
      input.focus()

      keydown(input, ' ')
      expect(document.activeElement).toBe(input)

      keydown(input, 'Enter', { isComposing: true, keyCode: 229 })
      expect(document.activeElement).toBe(input)

      keydown(input, 'Enter', { keyCode: 229 })
      expect(document.activeElement).toBe(input)
    })

    // The header never acted on Enter with a modifier held, so such an Enter did nothing before
    // and does nothing now. Only a hardware keyboard can send one.
    it('keeps the focus on Enter with Shift, Ctrl, Alt or Meta held', () => {
      mainPointerIs('finger')
      input.focus()

      for (const modifier of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey'] as const) {
        keydown(input, 'Enter', { [modifier]: true })

        expect(document.activeElement).withContext(modifier).toBe(input)
        expect(expanded()).withContext(modifier).toBe('false')
      }
    })

    it('keeps the focus on the clear button when Enter presses it', () => {
      mainPointerIs('finger')
      const clear = clearButton()
      clear.focus()
      keydown(clear, 'Enter')

      expect(document.activeElement).toBe(clear)
    })
  })
})
