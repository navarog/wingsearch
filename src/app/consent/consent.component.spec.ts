import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ConsentComponent } from './consent.component'
import { AnalyticsService } from '../analytics.service'
import { TranslatePipe } from '../translate.pipe'

describe('ConsentComponent', () => {
  let fixture: ComponentFixture<ConsentComponent>
  let analytics: jasmine.SpyObj<AnalyticsService>
  let emitted: string[]

  beforeEach(() => {
    analytics = jasmine.createSpyObj('AnalyticsService', ['accept', 'decline'])
    TestBed.configureTestingModule({
      declarations: [ConsentComponent],
      providers: [
        { provide: AnalyticsService, useValue: analytics },
        { provide: TranslatePipe, useValue: { transform: (text: string) => text === 'Decline' ? 'Ablehnen' : text } },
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
