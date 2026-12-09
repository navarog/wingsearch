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

// Visits are counted without cookies for every visitor, so the question is no longer the place
// where counting begins: its heading asks about Google Analytics alone and a line above its
// text says what is counted anyway. What it says follows what the build sends, never ahead of it.
describe('ConsentComponent and the count without cookies', () => {
  const GA = 'If you accept, Google Analytics counts visits and which features get used. '
    + 'Your language and expansion settings are kept in cookies on this device either way.'
  const VISITS = 'Every visit is counted without cookies by GoatCounter: the site you came from and your country.'
  /** The sentence about Birdle, with the puzzle's name in its place. */
  const PUZZLE = COUNT_WORDS.puzzle.replace('{name}', 'Birdle')
  /** The sentence about the controls, the line's last, written out: it is what a visitor reads. */
  const CONTROLS = 'Which buttons, filters and links get used is counted, never what you type or which card you open.'

  function show(count: Partial<CountService> | null, translated: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      declarations: [ConsentComponent],
      providers: [
        { provide: AnalyticsService, useValue: {} },
        { provide: TranslatePipe, useValue: { transform: (text: string) => translated[text] ?? text } },
        ...(count ? [{ provide: CountService, useValue: count }] : []),
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    const fixture = TestBed.createComponent(ConsentComponent)
    fixture.detectChanges()
    const element: HTMLElement = fixture.nativeElement
    const card = element.querySelector('mat-card')
    return {
      element,
      /** How wide the question may get, and how far its heading and its sentence keep from the falcon at its right. */
      shape: {
        widest: getComputedStyle(card).maxWidth,
        headingKeeps: getComputedStyle(element.querySelector('#consent-heading')).paddingRight,
        textKeeps: getComputedStyle(element.querySelector('.text')).paddingRight,
        textLeast: getComputedStyle(element.querySelector('.text')).minHeight,
      },
      heading: element.querySelector('#consent-heading').textContent.trim(),
      line: element.querySelector('.counted')?.textContent.trim() ?? null,
      /** The line sentence by sentence: each is an element of its own. */
      sentences: [...element.querySelectorAll('.counted > span')].map(sentence => sentence.textContent),
      text: element.querySelector('.text').textContent.trim(),
      all: element.textContent,
    }
  }

  it('is the question it always was where nothing is counted without cookies, with no line about a count', () => {
    for (const count of [null, { countsVisits: false, countsViews: false }, { countsVisits: false, countsViews: true }]) {
      const { heading, line, text, all } = show(count)

      expect(heading).toBe('May we count your visit?')
      expect(line).toBeNull()
      expect(text).toBe(GA)
      expect(all).not.toContain('GoatCounter')
      expect(all).not.toContain('without cookies')
      TestBed.resetTestingModule()
    }
  })

  // The question grew wider for its line about the count. Without the line it is the box it was:
  // 347px at the most, with the heading and the sentence one text that keeps clear of the falcon.
  it('has the shape it always had where nothing is counted, and is wider only with its line about the count', () => {
    expect(show({ countsVisits: false, countsViews: false }).shape)
      .toEqual({ widest: '347px', headingKeeps: '82px', textKeeps: '82px', textLeast: '0px' })
    TestBed.resetTestingModule()
    expect(show(null).shape).toEqual({ widest: '347px', headingKeeps: '82px', textKeeps: '82px', textLeast: '0px' })
    TestBed.resetTestingModule()

    for (const countsViews of [false, true]) {
      expect(show({ countsVisits: true, countsViews }).shape)
        .toEqual({ widest: '460px', headingKeeps: '0px', textKeeps: '82px', textLeast: '84px' })
      TestBed.resetTestingModule()
    }
  })

  it('asks about Google Analytics alone and says what is counted of a visit, of Birdle and of the controls, where they are counted', () => {
    const { heading, line, sentences, text, all } = show({ countsVisits: true, countsViews: false })

    expect(heading).toBe('May Google Analytics count your visit too?')
    expect(sentences).toEqual([VISITS, PUZZLE, CONTROLS])
    expect(COUNT_WORDS.controls).toBe(CONTROLS)
    // One line of text, its sentences a space apart.
    expect(line).toBe(`${VISITS} ${PUZZLE} ${CONTROLS}`)
    expect(text).toBe(GA)
    // Nothing is said of what is not counted yet.
    expect(all).not.toContain('kind of page')
  })

  it('adds the kinds of pages only where they are counted, before the sentence about Birdle', () => {
    const { heading, line, sentences, text } = show({ countsVisits: true, countsViews: true })

    expect(heading).toBe('May Google Analytics count your visit too?')
    expect(sentences).toEqual([VISITS, 'It also counts the kind of page you open.', PUZZLE, CONTROLS])
    expect(line).toBe(`${VISITS} It also counts the kind of page you open. ${PUZZLE} ${CONTROLS}`)
    expect(text).toBe(GA)
  })

  it('shows the heading and the line through the translation lookup', () => {
    const { heading, line } = show({ countsVisits: true, countsViews: true }, {
      [COUNT_WORDS.heading]: 'Darf Google Analytics deinen Besuch auch zählen?',
      [COUNT_WORDS.visits]: 'Jeder Besuch wird gezählt.',
      [COUNT_WORDS.views]: 'Auch die Art der Seite.',
      [COUNT_WORDS.puzzle]: 'Ein Besuch bei {name} zählt eigens.',
      [COUNT_WORDS.controls]: 'Welche Knöpfe benutzt werden, wird gezählt.',
    })

    expect(heading).toBe('Darf Google Analytics deinen Besuch auch zählen?')
    expect(line).toBe('Jeder Besuch wird gezählt. Auch die Art der Seite. Ein Besuch bei Birdle zählt eigens. '
      + 'Welche Knöpfe benutzt werden, wird gezählt.')
  })

  it('offers no link and no word about looking at the counts', () => {
    const { element, all } = show({ countsVisits: true, countsViews: true })

    expect(element.querySelectorAll('a').length).toBe(0)
    expect(all).not.toMatch(/dashboard|statistics|numbers|public|see (the|them|it)|look at/i)
  })

  it('switches the line\'s language when the language file arrives while it is showing', async () => {
    TestBed.configureTestingModule({
      declarations: [ConsentComponent],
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
    const line = () => fixture.nativeElement.querySelector('.counted').textContent.trim()
    const heading = () => fixture.nativeElement.querySelector('#consent-heading').textContent.trim()
    fixture.autoDetectChanges()
    await fixture.whenStable()
    expect(line()).toBe(`${COUNT_WORDS.visits} ${PUZZLE} ${CONTROLS}`)

    TestBed.inject(MockStore).setState({
      app: { translatedContent: {
        [COUNT_WORDS.visits]: { Translated: 'Elk bezoek wordt zonder cookies geteld.' },
        [COUNT_WORDS.heading]: { Translated: 'Mag Google Analytics je bezoek ook tellen?' },
      } },
    })
    await fixture.whenStable()

    expect(line()).toBe(`Elk bezoek wordt zonder cookies geteld. ${PUZZLE} ${CONTROLS}`)
    expect(heading()).toBe('Mag Google Analytics je bezoek ook tellen?')
  })
})
