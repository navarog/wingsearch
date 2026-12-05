import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA, provideZonelessChangeDetection } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { ConsentComponent } from './consent.component'
import { AnalyticsService } from '../analytics.service'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'

describe('ConsentComponent', () => {
  let fixture: ComponentFixture<ConsentComponent>
  let analytics: jasmine.SpyObj<AnalyticsService>
  let emitted: string[]

  beforeEach(() => {
    analytics = jasmine.createSpyObj('AnalyticsService', ['accept', 'decline'])
    TestBed.configureTestingModule({
      declarations: [ConsentComponent, ...WORDS],
      providers: [
        { provide: AnalyticsService, useValue: analytics },
        provideMockStore({ initialState: { app: { language: 'de', translatedContent: { Decline: { Translated: 'Ablehnen' } } } } }),
        TranslatePipe,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(ConsentComponent)
    emitted = []
    fixture.componentInstance.consentChange.subscribe(v => emitted.push(v))
    fixture.detectChanges()
  })

  const buttons = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('button'))

  it('offers two choices that look the same, so declining is as easy as accepting', () => {
    const [accept, decline] = buttons()

    expect(buttons().length).toBe(2)
    expect(accept.className).toBe(decline.className)
    expect(accept.type).toBe('button')
    expect(decline.type).toBe('button')
  })

  it('shows its text through the translation lookup', () => {
    expect(buttons().map(b => b.textContent.trim())).toEqual(['Accept', 'Ablehnen'])
  })

  it('says of a text the language does not have that it is English, and of the others nothing', () => {
    const [accept, decline] = buttons()

    expect([accept.getAttribute('lang'), accept.getAttribute('dir')]).toEqual(['en', 'ltr'])
    expect([decline.getAttribute('lang'), decline.getAttribute('dir')]).toEqual([null, null])
  })

  it('accepts', () => {
    buttons()[0].click()

    expect(analytics.accept).toHaveBeenCalledTimes(1)
    expect(analytics.decline).not.toHaveBeenCalled()
    expect(emitted).toEqual(['granted'])
  })

  it('declines', () => {
    buttons()[1].click()

    expect(analytics.decline).toHaveBeenCalledTimes(1)
    expect(analytics.accept).not.toHaveBeenCalled()
    expect(emitted).toEqual(['denied'])
  })
})

describe('ConsentComponent with the real translation lookup', () => {
  // The banner is usually on screen before the visitor's language file has loaded. Nothing else
  // about the banner changes when it arrives, so unless the lookup itself is reactive the banner
  // stays in English: that is what the first build of it did.
  it('switches language when the language file arrives while it is showing', async () => {
    TestBed.configureTestingModule({
      declarations: [ConsentComponent, ...WORDS],
      providers: [
        provideZonelessChangeDetection(),
        provideMockStore({ initialState: { app: { translatedContent: {} } } }),
        TranslatePipe,
        { provide: AnalyticsService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    const fixture = TestBed.createComponent(ConsentComponent)
    const heading = () => fixture.nativeElement.querySelector('strong').textContent.trim()
    fixture.autoDetectChanges()
    await fixture.whenStable()
    expect(heading()).toBe('May we count your visit?')

    TestBed.inject(MockStore).setState({
      app: { translatedContent: { 'May we count your visit?': { Translated: 'Dürfen wir deinen Besuch zählen?' } } },
    })
    await fixture.whenStable()

    expect(heading()).toBe('Dürfen wir deinen Besuch zählen?')
  })
})
