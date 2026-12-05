import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ChangeDetectorRef, NO_ERRORS_SCHEMA } from '@angular/core'
import { Router } from '@angular/router'
import { NEVER } from 'rxjs'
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
import { WORDS } from '../words.directive'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SearchComponent } from './search.component'
import { CookiesService } from '../cookies.service'
import { AnalyticsService } from '../analytics.service'
import { bonusCardSearch, changeLanguage, resetLanguage, search } from '../store/app.actions'
import { defaultQuery } from '../store/view-address'
import { LANGUAGE_CODES } from '../store/languages'
import { FakeAddressBar } from '../view-address.fake'
import { ADDRESS_BAR } from '../view-address.service'

// The component's state handling only: it is built in an injection context rather than rendered, so the
// template's Material, slider and chip dependencies stay out of it.
describe('SearchComponent', () => {
  let store: MockStore
  let cookies: jasmine.SpyObj<CookiesService>
  let analytics: jasmine.SpyObj<AnalyticsService>
  let changeDetector: jasmine.SpyObj<ChangeDetectorRef>
  let bar: FakeAddressBar
  let cookieJar: { [name: string]: string }
  let component: SearchComponent

  const dispatched = (type: string) => (store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0])
    .filter(action => action.type === type)

  const lastSearch = () => {
    const calls = dispatched(search.type)
    return calls[calls.length - 1]
  }

  /** The cookies the component has written, by name: the last value of each. */
  const stored = () => Object.fromEntries(cookies.setCookie.calls.allArgs().map(([name, value]) => [name, value]))

  /** The component, as a page opened at `address` builds it. */
  function open(address = ''): SearchComponent {
    bar = new FakeAddressBar(address)
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.callFake((name: string) => cookieJar[name] || '')
    cookies.hasConsent.and.callFake(() => !!cookieJar.consent)
    analytics = jasmine.createSpyObj('AnalyticsService', ['pageAddress', 'setLanguage'])
    changeDetector = jasmine.createSpyObj('ChangeDetectorRef', ['markForCheck'])
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({ initialState: { app: { displayedStats: { rulingCards: 0, fanArtCards: 0 } } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: {} },
        { provide: AnalyticsService, useValue: analytics },
        { provide: ADDRESS_BAR, useValue: bar },
        { provide: Router, useValue: { events: NEVER } },
        { provide: ChangeDetectorRef, useValue: changeDetector },
        // The lookup: the sliders' names go through it.
        TranslatePipe,
      ],
    })
    store = TestBed.inject(MockStore)
    spyOn(store, 'dispatch').and.callThrough()
    component = TestBed.runInInjectionContext(() => new SearchComponent())
    component.ngOnInit()
    return component
  }

  beforeEach(() => {
    cookieJar = {}
  })

  describe('the Fan Art Pack filter', () => {
    beforeEach(() => open())

    it('starts off', () => {
      expect(component.query.fanArt).toBe(false)
      expect(lastSearch().fanArt).toBe(false)
    })

    it('searches again with the filter on, and off again', () => {
      component.toggleFanArt()
      expect(lastSearch().fanArt).toBe(true)

      component.toggleFanArt()
      expect(lastSearch().fanArt).toBe(false)
    })

    it('is switched off on Reset', () => {
      component.toggleFanArt()
      component.clearFilter()

      expect(component.query.fanArt).toBe(false)
      expect(lastSearch().fanArt).toBe(false)
    })

    // Expansions and promo packs persist because they describe a player's collection; this narrows the
    // list, and a site that came back showing 255 birds would look broken.
    it('keeps no cookie', () => {
      component.toggleFanArt()

      expect(cookies.setCookie).not.toHaveBeenCalled()
    })
  })

  // The view in the address (ViewAddressService): what the form takes from it and hands to it.
  describe('at the plain address', () => {
    it('starts as the form a first visit shows, searching with it and writing nothing to the address', () => {
      open()

      expect(component.query).toEqual(defaultQuery())
      expect(lastSearch()).toEqual({ ...defaultQuery(), type: search.type })
      expect(component.language).toBe('en')
      expect(component.selectedExpansions).toEqual(['core', 'european', 'oceania', 'asia', 'americas'])
      expect(bar.writes).toEqual([])
      expect(cookies.setCookie).not.toHaveBeenCalled()
      // Nothing more than the one search it always started with.
      expect((store.dispatch as jasmine.Spy).calls.count()).toBe(1)
    })

    it('starts with the sets and the language the visitor keeps in cookies', () => {
      cookieJar = { consent: 'granted', language: 'de', 'expansion.asia': '0', 'expansion.promoNZ': '0' }
      open()

      expect(component.query.expansion).toEqual({ core: true, european: true, oceania: true, asia: false, americas: true })
      expect(component.query.promoPack.promoNZ).toBe(false)
      expect(component.selectedExpansions).toEqual(['core', 'european', 'oceania', 'americas'])
      expect(component.language).toBe('de')
      expect(bar.writes).toEqual([])
    })

    it('offers the languages the address knows', () => {
      open()

      expect(component.supportedLanguages.map(language => language.value)).toEqual(LANGUAGE_CODES)
    })

    it('puts every change into the address', () => {
      open()
      component.toggleNest('bowl')
      component.query.main = 'heron'
      component.onQueryChange()
      component.eggs = { min: 2, max: 4 }
      component.onEggsChange()

      expect(bar.entries).toEqual([
        '', '?nest=cavity,ground,platform,wild,none', '?find=heron&nest=cavity,ground,platform,wild,none',
        '?find=heron&nest=cavity,ground,platform,wild,none&eggs=2-4',
      ])
    })

    it('stores the sets when the visitor switches one, and the address stays plain', () => {
      open()
      component.togglePack('promoUK')
      component.expansionChange(['core', 'european', 'asia', 'americas'])

      expect(stored()).toEqual({
        'expansion.promoAsia': '1', 'expansion.promoCA': '1', 'expansion.promoEurope': '1', 'expansion.promoNZ': '1',
        'expansion.promoUK': '0', 'expansion.promoUS': '1',
        'expansion.core': '1', 'expansion.european': '1', 'expansion.oceania': '0', 'expansion.asia': '1', 'expansion.americas': '1',
      })
      expect(lastSearch().expansion.oceania).toBe(false)
      expect(lastSearch().promoPack.promoUK).toBe(false)
      expect(bar.writes).toEqual([])
    })

    it('clears everything but the sets on Reset, sliders included, back to the plain address', () => {
      cookieJar = { 'expansion.asia': '0' }
      open()
      component.toggleNest('bowl')
      component.toggleFood('fish')
      component.points = { min: 2, max: 5 }
      component.onPointsChange()
      component.clearFilter()

      expect(component.query).toEqual({ ...defaultQuery(), expansion: { ...defaultQuery().expansion, asia: false } })
      expect(component.points).toEqual({ min: 0, max: 9 })
      expect(bar.search()).toBe('')
    })
  })

  describe('at an address with parameters', () => {
    it('starts with the view it asks for: text, filters, sliders, sets and language', () => {
      cookieJar = { consent: 'granted', language: 'fr', 'expansion.core': '0' }
      open('?find=Reiher&habitat=wetland&eggs=2-4&wingspan=30-75&bonus=1016&expansion=base,european&lang=de')

      expect(component.query.main).toBe('Reiher')
      expect(component.query.stats.habitat.wetland).toBe(1)
      expect(component.query.bonus).toEqual([1016])
      expect(component.eggs).toEqual({ min: 2, max: 4 })
      expect(component.wingspan).toEqual({ min: 30, max: 75 })
      expect(component.points).toEqual({ min: 0, max: 9 })
      expect(component.selectedExpansions).toEqual(['core', 'european'])
      expect(component.language).toBe('de')
      expect(lastSearch()).toEqual({ ...component.query, type: search.type })
    })

    it('takes the bonus cards it names out of the ones on offer', () => {
      open('?bonus=1016,1000&expansion=base')

      expect(dispatched(bonusCardSearch.type).map(action => action.bonus)).toEqual([[1016, 1000]])
      expect(dispatched(bonusCardSearch.type)[0].expansion.european).toBe(false)
    })

    it('stores nothing and reports no language for it', () => {
      cookieJar = { consent: 'granted' }
      open('?expansion=base&promo=&lang=de')

      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
      expect(analytics.setLanguage).not.toHaveBeenCalled()
    })

    it('stores only the set the visitor switches, not the sets the link asked for', () => {
      cookieJar = { consent: 'granted', 'expansion.americas': '0' }
      open('?expansion=base&promo=')
      component.expansionChange(['core', 'european'])
      component.togglePack('promoUK')

      // The view: the link's sets with the two switches.
      expect(lastSearch().expansion).toEqual({ core: true, european: true, oceania: false, asia: false, americas: false })
      expect(lastSearch().promoPack).toEqual({
        promoAsia: false, promoCA: false, promoEurope: false, promoNZ: false, promoUK: true, promoUS: false,
      })
      // What is kept: the visitor's own sets, in which both were already on.
      expect(stored()).toEqual({
        'expansion.core': '1', 'expansion.european': '1', 'expansion.oceania': '1', 'expansion.asia': '1', 'expansion.americas': '0',
        'expansion.promoAsia': '1', 'expansion.promoCA': '1', 'expansion.promoEurope': '1', 'expansion.promoNZ': '1',
        'expansion.promoUK': '1', 'expansion.promoUS': '1',
      })
      expect(bar.search()).toBe('?expansion=base,european&promo=uk')
    })

    it('stores a set the visitor switches off', () => {
      open('?fanart=on')
      component.expansionChange(['core', 'european', 'oceania', 'americas'])

      expect(stored()['expansion.asia']).toBe('0')
      expect(bar.search()).toBe('?fanart=on&expansion=base,european,oceania,americas')
    })
  })

  describe('the language', () => {
    it('chosen by the visitor is stored, loaded and reported, and is not a step in the history', () => {
      open()
      component.query.main = 'Fischadler'
      component.onQueryChange()
      component.language = 'de'
      component.languageChange('de')

      expect(cookies.setCookie).toHaveBeenCalledOnceWith('language', 'de', 180)
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de'])
      expect(analytics.setLanguage).toHaveBeenCalledOnceWith('de')
      expect(bar.entries).toEqual(['', '?find=Fischadler&lang=de'])
    })

    it('chosen back to English forgets the cookie and needs no parameter', () => {
      cookieJar = { consent: 'granted', language: 'de' }
      open()
      component.language = 'en'
      component.languageChange('en')

      expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('language')
      expect(dispatched(resetLanguage.type).length).toBe(1)
      expect(analytics.setLanguage).toHaveBeenCalledOnceWith('en')
      expect(bar.writes).toEqual([])
    })
  })

  describe('Back and Forward', () => {
    it('put the view of the entry into the form and search with it, without a new entry', () => {
      open()
      component.toggleNest('bowl')
      component.eggs = { min: 2, max: 4 }
      component.onEggsChange()
      const writes = bar.writes.length

      bar.back()

      expect(component.query.nest.bowl).toBe(false)
      expect(component.query.eggs).toEqual({ min: 0, max: 6 })
      expect(component.eggs).toEqual({ min: 0, max: 6 })
      expect(lastSearch()).toEqual({ ...component.query, type: search.type })
      expect(changeDetector.markForCheck).toHaveBeenCalledTimes(1)

      bar.back()

      expect(component.query).toEqual(defaultQuery())

      bar.forward()
      bar.forward()

      expect(component.eggs).toEqual({ min: 2, max: 4 })
      expect(bar.writes.length).toBe(writes)
    })

    it('do not search again for an entry with the same view, so a card closed with Back leaves the list as it was', () => {
      open()
      component.toggleNest('bowl')
      bar.routerWrites('?nest=cavity,ground,platform,wild,none')
      const searches = dispatched(search.type).length

      bar.back()
      bar.forward()

      expect(dispatched(search.type).length).toBe(searches)
      expect(changeDetector.markForCheck).not.toHaveBeenCalled()
    })

    it('load the language of the entry, without storing or reporting it', () => {
      open()
      component.query.main = 'owl'
      component.onQueryChange()
      component.toggleFanArt()
      component.language = 'de'
      component.languageChange('de')
      cookies.setCookie.calls.reset()
      analytics.setLanguage.calls.reset()

      // The entry made before the language was changed has an English search in it.
      bar.back()

      expect(component.language).toBe('en')
      expect(dispatched(resetLanguage.type).length).toBe(1)

      bar.forward()

      expect(component.language).toBe('de')
      expect(dispatched(changeLanguage.type).map(action => action.language)).toEqual(['de', 'de'])
      expect(cookies.setCookie).not.toHaveBeenCalled()
      expect(cookies.deleteCookie).not.toHaveBeenCalled()
      expect(analytics.setLanguage).not.toHaveBeenCalled()
    })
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
      declarations: [SearchComponent, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: {
          activeBonusCards: [], bonusCards: [], translatedContent: {},
          displayedStats: { rulingCards: 0, fanArtCards: 255 },
        } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: {} },
        { provide: AnalyticsService, useValue: { pageAddress: () => {} } },
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar() },
        { provide: Router, useValue: { events: NEVER } },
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
