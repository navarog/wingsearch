import { NO_ERRORS_SCHEMA } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { IconizePipe } from './iconize.pipe'
import { RulingCardComponent } from './ruling-card/ruling-card.component'
import { RulingOriginalComponent } from './ruling-original/ruling-original.component'
import { RulingSourcePipe } from './ruling-source.pipe'
import Fixture from './ruling-texts.fixture.json'
import { RETRY_AFTER, RulingTexts, RulingsFile, fits } from './ruling-texts.service'
import { SafePipe } from './safe.pipe'
import { BirdCard, RulingCard } from './store/app.interfaces'
import { initialState } from './store/app.reducer'
import { rulingCorpus } from './store/rulings'
import { WORDS } from './words.directive'

// A language of the specs' own, which the site does not have: `zz`. Its language file says that it
// has a rulings file, as the builder writes it for a language whose rulings memory builds anything.
const site = (language: string, rulings = false) => ({
  app: {
    ...initialState, language, translatedContent: {},
    parameters: { ...initialState.parameters, ...(rulings ? { 'Translated rulings': { Value: true } } : {}) },
  }
})
const FILE = (language: string) => `assets/data/rulings/${language}.json`

const corpus: RulingCard[] = rulingCorpus(initialState.birdCards, initialState.bonusCards).rulingCards
// Two general rulings with a heading each, and a third that the made-up language has no line for.
const [first, second, third] = corpus.filter(ruling => ruling.name && !ruling.name.includes(' / '))
// A ruling whose text names a symbol, which the page draws as a picture, and the symbol.
const pictured = corpus.find(ruling => /\[[a-z-]+\]/.test(ruling.text) && ![first, second, third].includes(ruling))
const [symbol] = pictured?.text.match(/\[[a-z-]+\]/) ?? []
const translated = (texts: { [english: string]: string }) =>
  Object.fromEntries(Object.entries(texts).map(([english, t]) => [english, { t, m: true as const }]))
// Made when a spec asks for it: a card data without such rulings is then said by the first spec,
// and not by a file of specs that cannot be read.
const rulingsFile = (): RulingsFile => ({
  rulings: translated({ [first.text]: 'Zzz: das erste', [second.text]: 'Zzz: das zweite' }),
  headings: translated({ [first.name]: 'Zzz Kopf eins', [second.name]: 'Zzz Kopf zwei' }),
})

describe('RulingTexts', () => {
  let store: MockStore
  let http: HttpTestingController
  let texts: RulingTexts

  const start = (state: object, extra: object = {}) => {
    TestBed.configureTestingModule({
      providers: [provideMockStore({ initialState: state }), provideHttpClient(), provideHttpClientTesting()],
      ...extra,
    })
    store = TestBed.inject(MockStore)
    http = TestBed.inject(HttpTestingController)
    texts = TestBed.inject(RulingTexts)
  }

  beforeEach(() => http = undefined)
  afterEach(() => http?.verify())

  it('has rulings to translate in the card data', () => {
    expect([first, second, third].every(ruling => ruling?.text && ruling.name)).toBe(true)
    expect(new Set([first, second, third].map(ruling => ruling?.text)).size).toBe(3)
  })

  it('asks for nothing in English, and says every ruling in English', () => {
    start(site('en'))

    expect(texts.text(first.text)).toBe(first.text)
    expect(texts.inEnglish(first.text)).toBe(true)
    expect(texts.heading(first.name)).toBe(first.name)
    expect(texts.headingInEnglish(first.name)).toBe(true)
    http.expectNone(() => true)
  })

  it('asks for nothing in a language that has no rulings file', () => {
    start(site('de'))

    expect(texts.text(first.text)).toBe(first.text)
    expect(texts.inEnglish(first.text)).toBe(true)
    expect(texts.heading(first.name)).toBe(first.name)
    expect(texts.headingInEnglish(first.name)).toBe(true)
    http.expectNone(() => true)
  })

  it('asks for the language\'s rulings file when a ruling is first asked for, and not before', () => {
    start(site('zz', true))
    http.expectNone(() => true)

    // The first ruling that is drawn: English until the file is there, and one request for the file.
    expect(texts.text(first.text)).toBe(first.text)
    expect(texts.inEnglish(first.text)).toBe(true)
    const request = http.expectOne(FILE('zz'))
    expect(request.request.method).toBe('GET')

    // More rulings while the request is out: no second request.
    texts.text(second.text)
    texts.heading(first.name)
    texts.inEnglish(third.text)
    http.expectNone(() => true)

    request.flush(rulingsFile())
    expect(texts.text(first.text)).toBe('Zzz: das erste')
    expect(texts.inEnglish(first.text)).toBe(false)
    expect(texts.heading(second.name)).toBe('Zzz Kopf zwei')
    expect(texts.headingInEnglish(second.name)).toBe(false)
    // A ruling the file has no translation of is said in English, and says so.
    expect(texts.text(third.text)).toBe(third.text)
    expect(texts.inEnglish(third.text)).toBe(true)
    expect(texts.heading(third.name)).toBe(third.name)
    expect(texts.headingInEnglish(third.name)).toBe(true)
    http.expectNone(() => true)
  })

  it('says who wrote a translation: a machine, people with their credit, or nobody the file names', () => {
    start(site('zz', true))
    texts.text(first.text)
    http.expectOne(FILE('zz')).flush({
      rulings: {
        [first.text]: { t: 'Zzz: das erste', m: true },
        [second.text]: { t: 'Zzz: das zweite', c: 'Ada and Grace' },
        [third.text]: { t: 'Zzz: das dritte' },
      },
      headings: {},
    })

    expect(texts.writer(first.text)).toEqual({ by: 'machine' })
    expect(texts.writer(second.text)).toEqual({ by: 'people', credit: 'Ada and Grace' })
    expect(texts.inEnglish(third.text)).toBe(false)
    expect(texts.writer(third.text)).toBeNull()
    // A ruling that is shown in English has no translation to have a writer.
    expect(texts.writer(pictured.text)).toBeNull()
  })

  it('names no writer in English, and none before the file is there', () => {
    start(site('en'))
    expect(texts.writer(first.text)).toBeNull()
    TestBed.resetTestingModule()
    start(site('zz', true))
    expect(texts.writer(first.text)).toBeNull()
    http.expectOne(FILE('zz')).flush(rulingsFile())
    expect(texts.writer(first.text)).toEqual({ by: 'machine' })
  })

  it('finds a ruling by its English text as it is: a changed text has no translation', () => {
    start(site('zz', true))
    texts.text(first.text)
    http.expectOne(FILE('zz')).flush(rulingsFile())

    expect(texts.text(`${first.text} And one sentence more.`)).toBe(`${first.text} And one sentence more.`)
    expect(texts.inEnglish(`${first.text} And one sentence more.`)).toBe(true)
  })

  it('translates a heading the list joined from two when it has both, and leaves it English otherwise', () => {
    start(site('zz', true))
    texts.heading(first.name)
    http.expectOne(FILE('zz')).flush(rulingsFile())

    expect(texts.heading(`${first.name} / ${second.name}`)).toBe('Zzz Kopf eins / Zzz Kopf zwei')
    expect(texts.headingInEnglish(`${first.name} / ${second.name}`)).toBe(false)
    expect(texts.heading(`${first.name} / ${third.name}`)).toBe(`${first.name} / ${third.name}`)
    expect(texts.headingInEnglish(`${first.name} / ${third.name}`)).toBe(true)
  })

  it('says the rulings in English when the file cannot be fetched, and asks again later', () => {
    jasmine.clock().install()
    try {
      jasmine.clock().mockDate(new Date(2026, 11, 7, 12, 0, 0))
      start(site('zz', true))

      texts.text(first.text)
      http.expectOne(FILE('zz')).error(new ProgressEvent('error'))
      expect(texts.text(first.text)).toBe(first.text)
      expect(texts.inEnglish(first.text)).toBe(true)
      // A ruling drawn straight after the failure does not ask again.
      http.expectNone(() => true)
      jasmine.clock().tick(RETRY_AFTER - 1)
      texts.text(second.text)
      http.expectNone(() => true)

      jasmine.clock().tick(1)
      expect(texts.text(second.text)).toBe(second.text)
      http.expectOne(FILE('zz')).flush(rulingsFile())
      expect(texts.text(second.text)).toBe('Zzz: das zweite')
    } finally {
      jasmine.clock().uninstall()
    }
  })

  it('follows the language: English again, another language\'s own file, and a file it has is not asked for twice', () => {
    start(site('zz', true))
    texts.text(first.text)
    http.expectOne(FILE('zz')).flush(rulingsFile())
    expect(texts.text(first.text)).toBe('Zzz: das erste')

    store.setState(site('en'))
    expect(texts.text(first.text)).toBe(first.text)
    expect(texts.inEnglish(first.text)).toBe(true)

    store.setState(site('de'))
    expect(texts.text(first.text)).toBe(first.text)
    http.expectNone(() => true)

    store.setState(site('yy', true))
    expect(texts.text(first.text)).toBe(first.text)
    http.expectOne(FILE('yy')).flush({ rulings: translated({ [first.text]: 'Yyy' }), headings: {} })
    expect(texts.text(first.text)).toBe('Yyy')
    expect(texts.heading(first.name)).toBe(first.name)

    store.setState(site('zz', true))
    expect(texts.text(first.text)).toBe('Zzz: das erste')
    http.expectNone(() => true)
  })

  it('shows no translation that has markup its English text does not have', () => {
    const linked = (initialState.birdCards as BirdCard[]).flatMap(card => card.rulings ?? []).find(ruling => /<strong applink=/.test(ruling.text))
    expect(linked).toBeDefined()
    const [tag] = linked.text.match(/<strong applink="[^"]*">/)
    start(site('zz', true))
    texts.text(first.text)
    http.expectOne(FILE('zz')).flush({
      rulings: translated({
        [first.text]: 'Zzz <img src="x" onerror="alert(1)">',
        [second.text]: 'Zzz <a href="https://example.com">hier</a>',
        [linked.text]: `Zzz ${tag}die Karte</strong>`,
        [third.text]: '',
      }),
      headings: translated({ [first.name]: 'Zzz <b>Kopf</b>' }),
    })

    expect(texts.text(first.text)).toBe(first.text)
    expect(texts.inEnglish(first.text)).toBe(true)
    expect(texts.text(second.text)).toBe(second.text)
    expect(texts.heading(first.name)).toBe(first.name)
    // The tags of the English text are a translation's to use.
    expect(texts.text(linked.text)).toBe(`Zzz ${tag}die Karte</strong>`)
    // An empty translation is none.
    expect(texts.inEnglish(third.text)).toBe(true)
  })

  it('takes a translation by the builder\'s rule: every example of the list the two share', () => {
    const { english, translations } = Fixture
    expect(translations.filter(one => one.fits).length).toBeGreaterThan(2)
    expect(translations.filter(one => !one.fits).length).toBeGreaterThan(2)
    for (const one of translations)
      expect(fits(english, one.text)).withContext(one.what).toBe(one.fits)
    // A tag is one `<` and the next `>`: a less-than sign before a tag is no part of the tag.
    expect(fits('Zzz 3 < 5 <i>so</i>', 'Zzz 3 < 5 <i>so</i>')).toBe(false)
    expect(fits('Zzz 3 &lt; 5 <i>so</i>', 'Zzz 3 &lt; 5 <i>so</i>')).toBe(true)
    // And through the file, as the page is given it: what does not fit is shown in English.
    start(site('zz', true))
    translations.forEach((one, at) => {
      store.setState(site(`z${at}`, true))
      texts.text(english)
      const row = translated({ [english]: one.text })
      http.expectOne(FILE(`z${at}`)).flush({ rulings: row, headings: row })
      expect(texts.text(english)).withContext(one.what).toBe(one.fits ? one.text : english)
      expect(texts.inEnglish(english)).withContext(one.what).toBe(!one.fits)
      expect(texts.heading(english)).withContext(`${one.what}, as a heading`).toBe(one.fits ? one.text : english)
    })
  })

  it('shows no translation with a tag that is not closed, or with a `<` that opens none', () => {
    expect(symbol).toBeDefined()
    start(site('zz', true))
    texts.text(first.text)
    http.expectOne(FILE('zz')).flush({
      rulings: translated({
        // The picture of the symbol would close the tag, and the page would then hold it.
        [pictured.text]: `Zzz <img src=x onerror=alert(1) ${symbol}`,
        [first.text]: 'Zzz 3 < 5',
        [second.text]: 'Zzz >65 cm',
      }),
      headings: translated({ [first.name]: 'Zzz <b', [second.name]: 'Zzz > Kopf' }),
    })

    expect(texts.text(pictured.text)).toBe(pictured.text)
    expect(texts.inEnglish(pictured.text)).toBe(true)
    expect(texts.text(first.text)).toBe(first.text)
    expect(texts.heading(first.name)).toBe(first.name)
    expect(texts.headingInEnglish(first.name)).toBe(true)
    // A `>` alone opens nothing, and is a translation's to use.
    expect(texts.text(second.text)).toBe('Zzz >65 cm')
    expect(texts.heading(second.name)).toBe('Zzz > Kopf')
  })

  it('shows no translation with a symbol its English text does not have', () => {
    expect(symbol).toBeDefined()
    start(site('zz', true))
    texts.text(first.text)
    http.expectOne(FILE('zz')).flush({
      rulings: translated({ [first.text]: 'Zzz [kein-symbol]', [pictured.text]: `Zzz ${symbol} und ${symbol}` }),
      headings: translated({ [first.name]: 'Zzz [kein-symbol]' }),
    })

    expect(texts.text(first.text)).toBe(first.text)
    expect(texts.inEnglish(first.text)).toBe(true)
    expect(texts.heading(first.name)).toBe(first.name)
    // The symbols of the English text are a translation's to use.
    expect(texts.text(pictured.text)).toBe(`Zzz ${symbol} und ${symbol}`)
  })

  it('takes a file that is not a rulings file as one without translations', () => {
    // What a reader of the file throws is handed on in a later task, which the clock makes this spec's own.
    jasmine.clock().install()
    try {
      start(site('en'))
      const answers: [string, unknown][] = [['za', ['not', 'a', 'rulings', 'file']], ['zb', 'nothing'], ['zc', null],
        ['zd', { rulings: 'none', headings: 7 }], ['ze', { rulings: { [first.text]: 'Zzz' }, headings: { [first.name]: { t: 7 } } }]]
      for (const [language, answer] of answers) {
        store.setState(site(language, true))
        texts.text(first.text)
        http.expectOne(FILE(language)).flush(answer as object)
        jasmine.clock().tick(1)

        expect(texts.text(first.text)).withContext(language).toBe(first.text)
        expect(texts.inEnglish(first.text)).withContext(language).toBe(true)
        expect(texts.heading(first.name)).withContext(language).toBe(first.name)
        // The file has arrived, such as it is: it is not asked for again.
        jasmine.clock().tick(RETRY_AFTER)
        texts.text(second.text)
        http.expectNone(() => true)
      }
    } finally {
      jasmine.clock().uninstall()
    }
  })

  // The list's panel of a ruling, which is OnPush like every component: drawn before the file is
  // there, it has to be drawn again when the file arrives.
  describe('in a place that draws a ruling', () => {
    const marked = (el: Element) => el.getAttribute('lang') === 'en' && el.getAttribute('dir') === 'ltr'
    const unmarked = (el: Element) => !el.hasAttribute('lang') && !el.hasAttribute('dir')
    const panel = (state: object, card: RulingCard) => {
      start(state, {
        declarations: [RulingCardComponent, RulingOriginalComponent, IconizePipe, RulingSourcePipe, SafePipe, ...WORDS],
        schemas: [NO_ERRORS_SCHEMA],
      })
      const fixture = TestBed.createComponent(RulingCardComponent)
      fixture.componentInstance.card = card
      const el: HTMLElement = fixture.nativeElement
      return {
        fixture, heading: () => el.querySelector('.ruling-header > h2'), text: () => el.querySelector('.ruling-text'),
        // "English original": the button under a ruling that is shown in translation, and what it opens.
        original: () => el.querySelector<HTMLButtonElement>('app-ruling-original button'),
        english: () => el.querySelector('app-ruling-original .english .text'),
      }
    }

    it('asks for the file when the panel is drawn, shows English with its mark meanwhile, and then the translation without', () => {
      const { fixture, heading, text, original } = panel(site('zz', true), first)
      http.expectNone(() => true)

      fixture.detectChanges()
      const request = http.expectOne(FILE('zz'))
      expect(text().textContent.trim().length).toBeGreaterThan(0)
      expect(text().textContent).not.toContain('Zzz')
      expect(marked(text())).toBe(true)
      expect(marked(heading())).toBe(true)
      // In English there is no English original to open.
      expect(original()).toBeNull()

      request.flush(rulingsFile())
      fixture.detectChanges()
      expect(text().textContent).toBe('Zzz: das erste')
      expect(unmarked(text())).toBe(true)
      expect(heading().textContent).toBe('Zzz Kopf eins')
      expect(unmarked(heading())).toBe(true)
      http.expectNone(() => true)
    })

    it('has "English original" under a ruling that is shown in translation, which opens that ruling\'s English text', () => {
      const { fixture, text, original, english } = panel(site('zz', true), first)
      fixture.detectChanges()
      http.expectOne(FILE('zz')).flush(rulingsFile())
      fixture.detectChanges()

      // Right after the ruling's text, closed.
      expect(text().nextElementSibling.tagName).toBe('APP-RULING-ORIGINAL')
      expect(original().getAttribute('aria-expanded')).toBe('false')
      expect(english()).toBeNull()
      original().click()
      fixture.detectChanges()
      // The English text as the card data has it, said to be English, with the translation still above it.
      const drawn = (html: string) => { const div = document.createElement('div'); div.innerHTML = html; return div.textContent }
      expect(english().textContent).toBe(drawn(english().innerHTML))
      expect(english().textContent.replace(/\s+/g, ' ').trim()).toBe(drawn(first.text.replace(/\[[a-z-]+\]/g, ' ')).replace(/\s+/g, ' ').trim())
      expect(marked(english())).toBe(true)
      expect(text().textContent).toBe('Zzz: das erste')
    })

    it('marks a ruling the file has no translation of as English, and its heading, and has no "English original" under it', () => {
      const { fixture, heading, text, original } = panel(site('zz', true), third)
      fixture.detectChanges()
      http.expectOne(FILE('zz')).flush(rulingsFile())
      fixture.detectChanges()

      expect(text().innerHTML).not.toContain('Zzz')
      expect(marked(text())).toBe(true)
      expect(marked(heading())).toBe(true)
      expect(original()).toBeNull()
      expect(fixture.nativeElement.querySelector('app-ruling-original')).toBeNull()
    })

    it('draws a ruling whose translation opens a tag and does not close it in English, with no picture but its symbols\'', () => {
      const { fixture, text } = panel(site('zz', true), pictured)
      fixture.detectChanges()
      // What the tag would run opens no box: a box stops the specs' browser until Karma gives up on it.
      const notClosed = `Zzz <img src=x-not-closed onerror=void(0) ${symbol}`
      http.expectOne(FILE('zz')).flush({ rulings: translated({ [pictured.text]: notClosed }), headings: {} })
      fixture.detectChanges()

      expect(text().textContent).not.toContain('Zzz')
      expect(marked(text())).toBe(true)
      // The symbols are drawn, as pictures of the site's own, and no other picture is.
      const pictures = [...text().querySelectorAll('img')]
      expect(pictures.length).toBe(pictured.text.match(/\[[a-z-]+\]/g).length)
      expect(pictures.filter(img => !img.getAttribute('src').startsWith('assets/icons/png/') || img.hasAttribute('onerror'))).toEqual([])
    })

    it('goes on in English, marked, when the file cannot be fetched', () => {
      const { fixture, heading, text } = panel(site('zz', true), first)
      fixture.detectChanges()
      http.expectOne(FILE('zz')).error(new ProgressEvent('error'))
      fixture.detectChanges()

      expect(text().innerHTML).not.toContain('Zzz')
      expect(marked(text())).toBe(true)
      expect(marked(heading())).toBe(true)
    })

    it('draws the English site and a language without a rulings file as they were, and asks for nothing', () => {
      for (const [language, mark] of [['en', unmarked], ['de', marked]] as const) {
        const { fixture, heading, text } = panel(site(language), first)
        fixture.detectChanges()

        expect(mark(text())).withContext(language).toBe(true)
        expect(mark(heading())).withContext(language).toBe(true)
        expect(text().innerHTML).withContext(language).not.toContain('Zzz')
        http.expectNone(() => true)
        TestBed.resetTestingModule()
      }
    })
  })
})
