import { TestBed, ComponentFixture } from '@angular/core/testing'
import { NO_ERRORS_SCHEMA, provideZonelessChangeDetection } from '@angular/core'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { ConsentComponent } from './consent.component'
import { AnalyticsService } from '../analytics.service'
import { COUNT_WORDS, CountService } from '../count.service'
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

// Visits are counted without cookies for every visitor, so the question is not the place where
// counting begins: its one line asks about Google Analytics alone. What is counted anyway is said
// by the footer's line and by the part of the README that line leads to, and the question holds
// its line, its two choices and nothing else. Until December 2026 it had a paragraph about the
// count and one about what an answer changes, on a picture.
describe('ConsentComponent, one line and two choices', () => {
  const EVERY_STATE: (Partial<CountService> | null)[] = [
    null, { countsVisits: false, countsViews: false }, { countsVisits: false, countsViews: true },
    { countsVisits: true, countsViews: false }, { countsVisits: true, countsViews: true },
  ]

  function show(count: Partial<CountService> | null, translated: Record<string, string> = {}, language = 'en') {
    const translatedContent = Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
    TestBed.configureTestingModule({
      declarations: [ConsentComponent, ...WORDS],
      providers: [
        { provide: AnalyticsService, useValue: {} },
        provideMockStore({ initialState: { app: { language, translatedContent } } }),
        TranslatePipe,
        ...(count ? [{ provide: CountService, useValue: count }] : []),
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    const fixture = TestBed.createComponent(ConsentComponent)
    fixture.detectChanges()
    const element: HTMLElement = fixture.nativeElement
    const card = element.querySelector('mat-card')
    const line = element.querySelector('#consent-heading')
    const ownWords = (el: Element) => [...el.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
    return {
      element,
      heading: line.textContent.trim(),
      headingSays: [line.getAttribute('lang'), line.getAttribute('dir')],
      /** Every element of the box that holds words of its own, in the order of the page. */
      words: [...element.querySelectorAll('*')].filter(ownWords).map(el => el.tagName.toLowerCase()),
      all: element.textContent.trim().replace(/\s+/g, ' '),
      shape: {
        widest: getComputedStyle(card).maxWidth,
        pictures: [element, card].map(el => getComputedStyle(el).backgroundImage),
        choices: [...element.querySelectorAll('button')].map(button => getComputedStyle(button))
          .map(style => [style.minHeight, style.whiteSpace]),
      },
    }
  }

  it('asks whether the visit may be counted where nothing is counted without cookies', () => {
    for (const count of EVERY_STATE.filter(state => !state?.countsVisits)) {
      expect(show(count).heading).toBe('May we count your visit?')
      TestBed.resetTestingModule()
    }
  })

  it('asks about Google Analytics alone where visits are counted, whether page views are or not', () => {
    for (const countsViews of [false, true]) {
      expect(show({ countsVisits: true, countsViews }).heading).toBe('May Google Analytics count your visit?')
      TestBed.resetTestingModule()
    }
    expect(COUNT_WORDS.heading).toBe('May Google Analytics count your visit?')
  })

  it('holds its line and its two choices and nothing else, whatever is counted', () => {
    for (const count of EVERY_STATE) {
      const { element, heading, words, all } = show(count)

      expect(words).toEqual(['strong', 'button', 'button'])
      expect(all).toBe(`${heading}AcceptDecline`)
      // No paragraph, no list, no picture and no link.
      expect(element.querySelectorAll('p, ul, ol, li, a, img, picture, svg, .counted, .text').length).toBe(0)
      // Not the counter's name, and none of the sentences the box had.
      expect(all).not.toMatch(/goat\s*counter/i)
      expect(all).not.toContain('without cookies')
      expect(all).not.toContain('If you accept')
      expect(all).not.toMatch(/dashboard|statistics|numbers|public|see (the|them|it)|look at/i)
      TestBed.resetTestingModule()
    }
  })

  it('draws no picture, is as wide as its line and its choices take, and its choices are a finger\'s height on one row each', () => {
    for (const count of EVERY_STATE) {
      expect(show(count).shape).toEqual({
        widest: '640px', pictures: ['none', 'none'], choices: [['44px', 'nowrap'], ['44px', 'nowrap']],
      })
      TestBed.resetTestingModule()
    }
  })

  it('shows the line through the translation lookup, and says that it is English where the language has no words for it', () => {
    const german = show({ countsVisits: true, countsViews: true }, {
      [COUNT_WORDS.heading]: 'Darf Google Analytics deinen Besuch zählen?',
    }, 'de')
    expect(german.heading).toBe('Darf Google Analytics deinen Besuch zählen?')
    expect(german.headingSays).toEqual([null, null])
    TestBed.resetTestingModule()

    const turkish = show({ countsVisits: true, countsViews: true }, {}, 'tr')
    expect(turkish.heading).toBe(COUNT_WORDS.heading)
    expect(turkish.headingSays).toEqual(['en', 'ltr'])
    TestBed.resetTestingModule()

    expect(show({ countsVisits: true, countsViews: true }).headingSays).toEqual([null, null])
  })

  it('switches the line\'s language when the language file arrives while it is showing', async () => {
    TestBed.configureTestingModule({
      declarations: [ConsentComponent, ...WORDS],
      providers: [
        provideZonelessChangeDetection(),
        provideMockStore({ initialState: { app: { translatedContent: {} } } }),
        TranslatePipe,
        { provide: AnalyticsService, useValue: {} },
        { provide: CountService, useValue: { countsVisits: true, countsViews: false } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    const fixture = TestBed.createComponent(ConsentComponent)
    const heading = () => fixture.nativeElement.querySelector('#consent-heading').textContent.trim()
    fixture.autoDetectChanges()
    await fixture.whenStable()
    expect(heading()).toBe(COUNT_WORDS.heading)

    TestBed.inject(MockStore).setState({
      app: { translatedContent: { [COUNT_WORDS.heading]: { Translated: 'Mag Google Analytics je bezoek tellen?' } } },
    })
    await fixture.whenStable()

    expect(heading()).toBe('Mag Google Analytics je bezoek tellen?')
  })
})
