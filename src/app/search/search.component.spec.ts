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
})
