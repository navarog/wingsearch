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
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SearchComponent } from './search.component'
import { CookiesService } from '../cookies.service'
import { AnalyticsService } from '../analytics.service'
import { AnalyticsEventDirective } from '../analytics-event.directive'
import { bonusCardSearch, changeLanguage, resetLanguage, search } from '../store/app.actions'
import { LANGUAGES, defaultQuery } from '../store/view-address'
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

      expect(component.supportedLanguages.map(language => language.value)).toEqual(LANGUAGES)
    })

    it('puts every change into the address', () => {
      open()
      component.toggleNest('bowl')
      component.query.main = 'heron'
      component.onQueryChange()
      component.eggs = { min: 2, max: 4 }
      component.onEggsChange()

      // The click keeps the bowl nests and takes the other five away.
      expect(bar.entries).toEqual(['', '?nest=bowl', '?find=heron&nest=bowl', '?find=heron&nest=bowl&eggs=2-4'])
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

      expect(component.query.nest).toEqual({ bowl: true, cavity: false, ground: false, none: false, platform: false, wild: false })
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
      bar.routerWrites('?nest=bowl')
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
  let cookies: jasmine.SpyObj<CookiesService>
  let sendEvent: jasmine.Spy

  beforeEach(() => {
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.returnValue('')
    sendEvent = jasmine.createSpy('sendEvent')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatButtonModule,
        MatChipsModule, MatExpansionModule, MatFormFieldModule, MatInputModule, MatIconModule,
        MatSelectModule, MatTooltipModule, NgxSliderModule,
      ],
      declarations: [SearchComponent, TranslatePipe, AnalyticsEventDirective],
      providers: [
        provideMockStore({ initialState: { app: {
          activeBonusCards: [], bonusCards: [], translatedContent: {},
          displayedStats: { rulingCards: 0, fanArtCards: 255 },
        } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: {} },
        { provide: AnalyticsService, useValue: { pageAddress: () => {}, sendEvent } },
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar() },
        { provide: Router, useValue: { events: NEVER } },
      ],
      // app-stats is not under test.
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

  // The rows of filter buttons: what a click does, what the row then shows, and what the keyboard
  // and a screen reader get. Rendered, because the buttons and their state are the template's.
  describe('the rows of filter buttons', () => {
    const POWERS = ['brown power', 'pink power', 'white power', 'teal power', 'yellow power']
    const FOODS = ['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild (food)', 'no-food']
    const NESTS = ['bowl nest', 'cavity nest', 'ground nest', 'platform nest', 'wild nest', 'no nest']
    const BEAKS = ['beak pointing left', 'beak pointing right']
    const PACKS = [
      'Additional Asian Avians promo pack', 'British Birds promo pack', 'Birds of Canada promo pack',
      'Birds of Continental Europe promo pack', 'Birds of New Zealand promo pack', 'Birds of U.S.A. promo pack',
    ]

    const component = () => fixture.componentInstance
    const button = (name: string) =>
      fixture.nativeElement.querySelector(`[role="button"][aria-label="${name}"]`) as HTMLElement
    const click = (...names: string[]) => names.forEach(name => {
      button(name).click()
      fixture.detectChanges()
    })
    const where = (names: string[], test: (button: HTMLElement) => boolean) => names.filter(name => test(button(name)))
    /** The buttons a screen reader hears as pressed. */
    const pressed = (names: string[]) => where(names, each => each.getAttribute('aria-pressed') === 'true')
    /** The buttons with the mark of a value that was picked. */
    const marked = (names: string[]) => where(names, each => each.classList.contains('chosen'))
    /** The buttons drawn faint. */
    const faint = (names: string[]) => where(names, each => each.classList.contains('inactive'))
    /** The button at a row's end that takes the row's filter away, when the row has one. */
    const wayBack = (name: string) => fixture.nativeElement.querySelector(`button[aria-label="${name}"]`) as HTMLElement
    const WAYS_BACK = ['Show all power colors', 'Show all foods', 'Show all nest types', 'Show all beak directions']
    const key = (target: HTMLElement, name: 'Enter' | ' ', init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key: name, cancelable: true, bubbles: true, ...init })
      target.dispatchEvent(event)
      fixture.detectChanges()
      return event
    }

    it('are buttons the keyboard reaches, each named after what it shows', () => {
      for (const name of [...POWERS, ...FOODS, ...NESTS, ...BEAKS, ...PACKS]) {
        expect(button(name)).withContext(name).not.toBeNull()
        expect(button(name).getAttribute('tabindex')).withContext(name).toBe('0')
        // The picture says nothing a second time.
        expect(button(name).querySelector('img').getAttribute('alt')).withContext(name).toBe('')
      }
      expect(fixture.nativeElement.querySelectorAll('.filter-row [role="button"], .packs [role="button"]').length).toBe(27)
    })

    it('start with every power, nest and beak in the list, no food asked for, nothing marked and no way back to show', () => {
      expect(component().query.colors).toEqual(defaultQuery().colors)
      expect(marked([...POWERS, ...FOODS, ...NESTS, ...BEAKS])).toEqual([])
      expect(faint([...POWERS, ...NESTS, ...BEAKS])).toEqual([])
      expect(WAYS_BACK.filter(name => wayBack(name))).toEqual([])
    })

    // Five buttons that all said "pressed" would ask to be switched off one by one, which is what a
    // click no longer does. Nothing is pressed until something is picked.
    it('say "pressed" of the buttons that carry the mark and of an excluded food: of none in a row that shows everything', () => {
      const all = [...POWERS, ...FOODS, ...NESTS, ...BEAKS, ...PACKS]
      expect(pressed([...POWERS, ...FOODS, ...NESTS, ...BEAKS])).toEqual([])
      expect(pressed(all)).toEqual(marked(all))
      for (const name of all)
        expect(button(name).getAttribute('aria-pressed')).withContext(name).toMatch(/^(true|false)$/)

      click('yellow power', 'pink power', 'ground nest', 'beak pointing left', 'fish', 'British Birds promo pack')
      expect(pressed(all)).toEqual(marked(all))
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])

      // A food that must not be there is an answer too, and its name says which.
      click('fish')
      expect(button('fish excluded').getAttribute('aria-pressed')).toBe('true')
      expect(button('fish excluded').classList.contains('chosen')).toBe(false)
    })

    it('keep only the power colour that was clicked, mark it and draw the others faint', () => {
      click('yellow power')

      expect(component().query.colors).toEqual({ brown: false, pink: false, white: false, teal: false, yellow: true })
      expect(pressed(POWERS)).toEqual(['yellow power'])
      expect(marked(POWERS)).toEqual(['yellow power'])
      expect(faint(POWERS)).toEqual(['brown power', 'pink power', 'white power', 'teal power'])
      // The other rows are as they were.
      expect(component().query.nest).toEqual(defaultQuery().nest)
      expect(pressed(NESTS)).toEqual([])
      expect(marked(NESTS)).toEqual([])
    })

    it('add a second colour with the next click, and take a colour away with a click on one that is on', () => {
      click('yellow power', 'pink power')
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])
      expect(marked(POWERS)).toEqual(['pink power', 'yellow power'])

      click('yellow power')
      expect(pressed(POWERS)).toEqual(['pink power'])
    })

    it('show every colour again when the last one is switched off, and nothing is marked then', () => {
      click('yellow power', 'yellow power')

      expect(component().query.colors).toEqual(defaultQuery().colors)
      expect(pressed(POWERS)).toEqual([])
      expect(marked(POWERS)).toEqual([])
      expect(faint(POWERS)).toEqual([])
      expect(wayBack('Show all power colors')).toBeNull()
    })

    it('do the same for the nests', () => {
      click('ground nest')
      expect(component().query.nest).toEqual({ bowl: false, cavity: false, ground: true, none: false, platform: false, wild: false })
      expect(pressed(NESTS)).toEqual(['ground nest'])
      expect(marked(NESTS)).toEqual(['ground nest'])

      click('platform nest')
      expect(pressed(NESTS)).toEqual(['ground nest', 'platform nest'])

      click('ground nest', 'platform nest')
      expect(component().query.nest).toEqual(defaultQuery().nest)
    })

    it('keep the beak that was clicked, are left with neither when it is switched off, and show both after the way back', () => {
      click('beak pointing left')
      expect(component().query.beak).toEqual({ left: true, right: false })
      expect(marked(BEAKS)).toEqual(['beak pointing left'])

      click('beak pointing left')
      expect(component().query.beak).toEqual({ left: false, right: false })
      expect(pressed(BEAKS)).toEqual([])
      expect(faint(BEAKS)).toEqual(BEAKS)

      wayBack('Show all beak directions').click()
      fixture.detectChanges()
      expect(component().query.beak).toEqual({ left: true, right: true })
      expect(wayBack('Show all beak directions')).toBeNull()
    })

    it('have a way back at the end of each row that filters, and only there', () => {
      click('yellow power')
      expect(WAYS_BACK.filter(name => wayBack(name))).toEqual(['Show all power colors'])

      click('fish', 'platform nest', 'beak pointing right')
      expect(WAYS_BACK.filter(name => wayBack(name))).toEqual(WAYS_BACK)

      for (const name of WAYS_BACK) {
        wayBack(name).click()
        fixture.detectChanges()
      }
      expect(WAYS_BACK.filter(name => wayBack(name))).toEqual([])
      expect(component().query).toEqual(defaultQuery())
    })

    it('go back to everything in one step from a row with several values, without touching another row', () => {
      click('yellow power', 'pink power', 'brown power', 'ground nest')
      wayBack('Show all power colors').click()
      fixture.detectChanges()

      expect(component().query.colors).toEqual(defaultQuery().colors)
      expect(pressed(NESTS)).toEqual(['ground nest'])
    })

    it('put the focus on the row\'s first button when the way back is used, since that button goes', () => {
      // Nothing in a closed panel can take the focus.
      fixture.nativeElement.querySelector('mat-expansion-panel-header').click()
      fixture.detectChanges()
      click('teal power')
      const back = wayBack('Show all power colors')
      back.focus()
      back.click()
      fixture.detectChanges()

      expect(document.activeElement).toBe(button('brown power'))
    })

    it('tell a screen reader the three states of a food: not asked for, must have, must not have', () => {
      expect(button('fish').getAttribute('aria-pressed')).toBe('false')

      click('fish')
      expect(component().query.food.fish).toBe(1)
      expect(button('fish').getAttribute('aria-pressed')).toBe('true')
      expect(marked(FOODS)).toEqual(['fish'])
      expect(faint(FOODS)).toEqual(FOODS.filter(name => name !== 'fish'))

      click('fish')
      expect(component().query.food.fish).toBe(2)
      expect(button('fish')).toBeNull()
      expect(button('fish excluded').getAttribute('aria-pressed')).toBe('true')
      expect(button('fish excluded').classList.contains('exclude')).toBe(true)
      expect(button('fish excluded').classList.contains('chosen')).toBe(false)

      click('fish excluded')
      expect(component().query.food.fish).toBe(0)
      expect(button('fish').getAttribute('aria-pressed')).toBe('false')
      expect(wayBack('Show all foods')).toBeNull()
    })

    // A player's own sets: one click for each box, as it was.
    it('switch one promo pack with one click, which carries its mark from the start', () => {
      expect(marked(PACKS)).toEqual(PACKS)

      click('British Birds promo pack')

      expect(component().query.promoPack).toEqual({ ...defaultQuery().promoPack, promoUK: false })
      expect(pressed(PACKS)).toEqual(PACKS.filter(name => name !== 'British Birds promo pack'))
      expect(marked(PACKS)).toEqual(PACKS.filter(name => name !== 'British Birds promo pack'))
      expect(faint(PACKS)).toEqual(['British Birds promo pack'])
      expect(cookies.setCookie).toHaveBeenCalledWith('expansion.promoUK', '0', 365)

      click('British Birds promo pack')
      expect(component().query.promoPack).toEqual(defaultQuery().promoPack)
    })

    it('leave out the colours and the food no switched-on set has, and still keep one colour on a click', () => {
      // The base game alone: no teal or yellow power in it, and no nectar.
      component().expansionChange(['core'])
      click(...PACKS)
      expect(pressed(PACKS)).toEqual([])

      expect(button('teal power')).toBeNull()
      expect(button('yellow power')).toBeNull()
      expect(button('nectar')).toBeNull()
      expect(wayBack('Show all power colors')).toBeNull()

      click('pink power')
      expect(component().query.colors).toEqual({ brown: false, pink: true, white: false, teal: false, yellow: false })

      // With the three colours on screen all on, the two without a button are on again as well.
      click('brown power', 'white power')
      expect(component().query.colors).toEqual(defaultQuery().colors)
    })

    // A colour without a button can be off all the same: picked away while it had one, or left out
    // by a link (`?power=brown,pink,white&expansion=base&promo=`). No bird on the list has it, so
    // the row takes nothing out of the list and says so: no mark and no way back. The pick itself
    // is kept, in the query and in the address, and shows again when the buttons are back.
    it('keep a pick while the colours it left out have no button: nothing is marked until they are back', () => {
      const bar = TestBed.inject(ADDRESS_BAR) as FakeAddressBar
      click('brown power', 'pink power', 'white power')
      const picked = { brown: true, pink: true, white: true, teal: false, yellow: false }
      expect(marked(POWERS)).toEqual(['brown power', 'pink power', 'white power'])

      component().expansionChange(['core'])
      click(...PACKS)

      expect(button('teal power')).toBeNull()
      expect(button('yellow power')).toBeNull()
      expect(marked(POWERS.slice(0, 3))).toEqual([])
      expect(pressed(POWERS.slice(0, 3))).toEqual([])
      expect(faint(POWERS.slice(0, 3))).toEqual([])
      expect(wayBack('Show all power colors')).toBeNull()
      expect(component().query.colors).toEqual(picked)
      expect(bar.search()).toBe('?power=brown,pink,white&expansion=base&promo=')

      // The Asian promo pack has both a teal and a yellow power.
      click('Additional Asian Avians promo pack')

      expect(marked(POWERS)).toEqual(['brown power', 'pink power', 'white power'])
      expect(faint(POWERS)).toEqual(['teal power', 'yellow power'])
      expect(wayBack('Show all power colors')).not.toBeNull()
    })

    it('are pressed by Enter and by Space, once for each press, and Space does not scroll the page', () => {
      const enter = key(button('yellow power'), 'Enter')
      expect(pressed(POWERS)).toEqual(['yellow power'])
      expect(enter.defaultPrevented).toBe(true)

      const space = key(button('ground nest'), ' ')
      expect(pressed(NESTS)).toEqual(['ground nest'])
      expect(space.defaultPrevented).toBe(true)

      // A key that is held down repeats; the button was pressed once, and a held Space still does
      // not scroll the page.
      key(button('pink power'), 'Enter')
      key(button('pink power'), 'Enter', { repeat: true })
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])
      const held = key(button('pink power'), ' ', { repeat: true })
      expect(held.defaultPrevented).toBe(true)
      expect(pressed(POWERS)).toEqual(['pink power', 'yellow power'])

      key(button('fish'), ' ')
      key(button('beak pointing left'), 'Enter')
      key(button('British Birds promo pack'), ' ')
      expect(component().query.food.fish).toBe(1)
      expect(component().query.beak).toEqual({ left: true, right: false })
      expect(component().query.promoPack.promoUK).toBe(false)
    })

    // What Analytics hears of a click is the event and the label each button has always sent (five
    // of the promo packs have always sent an empty label), from the keyboard as from the mouse, and
    // nothing for the way back.
    it('tell Analytics what they always told it, and nothing new', () => {
      const told = () => sendEvent.calls.allArgs().map(([name, parameters]) => `${name}/${parameters.event_label}`)

      click(...POWERS)
      expect(told()).toEqual(['brown', 'pink', 'white', 'teal', 'yellow'].map(label => `Toggle power/${label}`))

      sendEvent.calls.reset()
      click(...FOODS)
      expect(told()).toEqual(
        ['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'wild', 'no-food'].map(label => `Toggle food/${label}`))

      sendEvent.calls.reset()
      click(...NESTS)
      expect(told()).toEqual(['bowl', 'cavity', 'ground', 'platform', 'wild', 'none'].map(label => `Toggle nest/${label}`))

      sendEvent.calls.reset()
      click(...BEAKS)
      expect(told()).toEqual(['Toggle beak/left', 'Toggle beak/right'])

      sendEvent.calls.reset()
      click(...PACKS)
      expect(told()).toEqual(['promoAsia', '', '', '', '', ''].map(label => `Toggle pack/${label}`))

      sendEvent.calls.reset()
      key(button('yellow power'), 'Enter')
      expect(told()).toEqual(['Toggle power/yellow'])

      sendEvent.calls.reset()
      click('platform nest')
      sendEvent.calls.reset()
      for (const name of WAYS_BACK.filter(each => wayBack(each))) {
        wayBack(name).click()
        fixture.detectChanges()
      }
      expect(told()).toEqual([])
    })
  })
})
