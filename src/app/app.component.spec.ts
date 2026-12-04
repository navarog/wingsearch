import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { RouterTestingModule } from '@angular/router/testing'
import { AppComponent } from './app.component'
import { CookiesService } from './cookies.service'
import { AnalyticsService, ConsentChoice } from './analytics.service'
import { TranslatePipe } from './translate.pipe'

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
      declarations: [AppComponent],
      providers: [
        { provide: CookiesService, useValue: cookies },
        { provide: AnalyticsService, useValue: analytics },
        { provide: TranslatePipe, useValue: { transform: (text: string) => text } },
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

    // The search form has a row of its own under the panel (how a sentence was read), where the question
    // of a first visit used to be laid over it. The form can only hold the two apart if the question is
    // its own content, and it lays the two out side by side only when told there is a question.
    it('is handed to the search form on a first visit, which is told that it has it', () => {
      fixture.detectChanges()
      const compiled: HTMLElement = fixture.nativeElement

      expect(compiled.querySelectorAll('app-consent').length).toBe(1)
      expect(compiled.querySelector('app-search > app-consent')).toBeTruthy()
      expect(compiled.querySelector('app-search').classList).toContain('with-question')
      expect(compiled.querySelector('app-consent').classList).not.toContain('floating')
    })

    it('leaves the search form once it is answered', () => {
      fixture.detectChanges()
      const compiled: HTMLElement = fixture.nativeElement

      // The answer, as the question reports it (the question itself is not rendered here).
      compiled.querySelector('app-consent').dispatchEvent(new Event('consentChange'))
      fixture.detectChanges()

      expect(compiled.querySelector('app-consent')).toBeNull()
      expect(compiled.querySelector('app-search').classList).not.toContain('with-question')
    })

    it('floats outside the search form when it comes back from the footer link', () => {
      consent = 'denied'
      fixture.detectChanges()
      const compiled: HTMLElement = fixture.nativeElement

      compiled.querySelector<HTMLButtonElement>('footer button.cookie-settings').click()
      fixture.detectChanges()

      expect(compiled.querySelectorAll('app-consent').length).toBe(1)
      expect(compiled.querySelector('app-consent').classList).toContain('floating')
      expect(compiled.querySelector('app-search app-consent')).toBeNull()
      expect(compiled.querySelector('app-search').classList).not.toContain('with-question')
    })
  })
})
