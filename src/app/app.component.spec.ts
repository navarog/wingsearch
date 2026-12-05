import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { RouterTestingModule } from '@angular/router/testing'
import { AppComponent } from './app.component'
import { CookiesService } from './cookies.service'
import { AnalyticsService, ConsentChoice } from './analytics.service'
import { provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from './translate.pipe'
import { WORDS } from './words.directive'

// AppComponent's template is just the app-search / app-display / app-consent
// shell, so NO_ERRORS_SCHEMA lets us assert on the component without pulling in
// the whole module graph (store, Material, every card component).
describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>
  let component: AppComponent
  let cookies: jasmine.SpyObj<CookiesService>
  let analytics: jasmine.SpyObj<AnalyticsService>
  let consent: ConsentChoice

  beforeEach(() => {
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie'])
    cookies.getCookie.and.returnValue('')
    consent = null
    analytics = jasmine.createSpyObj('AnalyticsService', ['start'])
    Object.defineProperty(analytics, 'consent', { get: () => consent })

    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [AppComponent, ...WORDS],
      providers: [
        { provide: CookiesService, useValue: cookies },
        { provide: AnalyticsService, useValue: analytics },
        provideMockStore({ initialState: { app: { translatedContent: {} } } }),
        TranslatePipe,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })

    fixture = TestBed.createComponent(AppComponent)
    component = fixture.componentInstance
  })

  it('creates the component', () => {
    expect(component).toBeTruthy()
  })

  it('has the title "wingsearch"', () => {
    expect(component.title).toEqual('wingsearch')
  })

  it('renders the search and display shell', () => {
    fixture.detectChanges()
    const compiled: HTMLElement = fixture.nativeElement

    expect(compiled.querySelector('app-search')).toBeTruthy()
    expect(compiled.querySelector('app-display')).toBeTruthy()
  })

  describe('consent banner', () => {
    it('shows when the visitor has not answered it', () => {
      component.ngOnInit()

      expect(component.displayConsent).toBe(true)
    })

    it('starts analytics with the stored language', () => {
      cookies.getCookie.and.callFake(name => name === 'language' ? 'de' : '')

      component.ngOnInit()

      expect(analytics.start).toHaveBeenCalledOnceWith('de')
    })

    for (const answer of ['granted', 'denied'] as const)
      it(`stays hidden once it has been answered (${answer})`, () => {
        consent = answer

        component.ngOnInit()

        expect(component.displayConsent).toBe(false)
      })

    it('hides once it is answered', () => {
      component.ngOnInit()

      component.onConsentChange()

      expect(component.displayConsent).toBe(false)
    })

    it('comes back from the footer link, so the answer can be changed', () => {
      consent = 'granted'
      fixture.detectChanges()
      const compiled: HTMLElement = fixture.nativeElement
      expect(compiled.querySelector('app-consent')).toBeNull()

      compiled.querySelector<HTMLButtonElement>('footer button.cookie-settings').click()
      fixture.detectChanges()

      expect(compiled.querySelector('app-consent')).toBeTruthy()
    })
  })
})
