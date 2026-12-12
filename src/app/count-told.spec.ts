import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { ErrorHandler, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog'
import { provideLocationMocks } from '@angular/common/testing'
import { MatDialog } from '@angular/material/dialog'
import { RouterModule, provideRouter } from '@angular/router'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { of } from 'rxjs'
import { ApplinkDirective } from './applink.directive'
import { BirdTextsNoteComponent } from './bird-side/bird-texts-note.component'
import { PART_NAME } from './bird-side/bird-texts-words'
import { CorrectionComponent, NEW_TAB } from './correction/correction.component'
import { COUNTED_ERRORS, COUNTED_FILES, countedElsewhere } from './count-errors'
import { FILE_KINDS } from './count-families'
import { CountList, LIST_RESTS } from './count-list'
import { CountDirective } from './count.directive'
import { COUNT_ADDRESSES, COUNT_WINDOW, CountService, LIVE_HOST } from './count.service'
import { CommunityArtService } from './fan-art/community-art.service'
import { FanArtComponent } from './fan-art/fan-art.component'
import { FirstVisitComponent } from './first-visit/first-visit.component'
import { IconizePipe } from './iconize.pipe'
import { LanguagePickerComponent } from './language-picker/language-picker.component'
import { SAVE_FILE } from './language-sheet/language-sheet.component'
import { RulingFinderComponent, RulingFinderData } from './ruling-finder/ruling-finder.component'
import { RulingSourcePipe } from './ruling-source.pipe'
import { SafePipe } from './safe.pipe'
import { BirdCard } from './store/app.interfaces'
import { initialState } from './store/app.reducer'
import { hasRobbieDrawing } from './store/asset-packs'
import { visitorOf } from './store/language-choice'
import { Language } from './store/languages'
import Fixture from './store/ruling-finder.fixture.json'
import { tryRulesPage } from './store/rules-page'
import { TranslatePipe } from './translate.pipe'
import { BROWSER_LANGUAGES, SITE_LANGUAGES, ViewAddressService } from './view-address.service'
import { WORDS } from './words.directive'

// What the parts of the app tell the count without cookies beyond a press on a control that a
// template names: an error, a file that did not arrive, a list that shows no card, a first
// visit's line, something typed into the picker's field, a rules question, a picture of fan art.
// Each part is drawn or made for real, with a stand-in for the service that writes down what it
// is told, so that what is held is what is handed over: a name written out and a word of the
// site's own, and never a text, an address or anything a visitor typed.

/** A word no list of the site holds, put wherever a visitor's or a server's own words can stand. */
const WORD = 'zzyzxq'

/** A stand-in for the service: everything it is told, call by call. */
const listener = () => {
  const told: unknown[][] = []
  const write = (method: string) => (...handed: unknown[]) => told.push([method, ...handed])
  /** Whether a card's own number is sent where the router is, as the service says it when it is asked. */
  const router = { namesCards: true }
  const count = {
    used: write('used'), met: write('met'), holds: write('holds'), listShows: write('listShows'), namesCards: () => router.namesCards,
  }
  return { told, router, count }
}

describe('an error, to the count without cookies', () => {
  let heard: ReturnType<typeof listener>

  beforeEach(() => {
    heard = listener()
    TestBed.configureTestingModule({ providers: [COUNTED_ERRORS, { provide: CountService, useValue: heard.count }] })
    // The error goes on to the console, as it always did.
    spyOn(console, 'error')
  })

  it('is told as one fixed name, with nothing of the error handed over, and goes on to the console', () => {
    const handler = TestBed.inject(ErrorHandler)
    const error = new TypeError(`${WORD} is not a function at https://navarog.github.io/wingsearch/card/182?find=${WORD}`)

    handler.handleError(error)

    expect(heard.told).toEqual([['met', 'error-app']])
    expect(console.error).toHaveBeenCalledTimes(1)
    expect((console.error as jasmine.Spy).calls.mostRecent().args).toContain(error)
  })

  it('is told for whatever is thrown: an error, a text, a number, nothing at all', () => {
    const handler = TestBed.inject(ErrorHandler)

    for (const thrown of [new Error(WORD), WORD, 404, null, undefined, { message: WORD }, { rejection: new Error(WORD) }])
      handler.handleError(thrown)

    expect(heard.told).toEqual(Array(7).fill(['met', 'error-app']))
  })

  it('is not told for a request that failed, which is counted by the kind of file, '
    + 'nor for an address without a route, which is counted as one', () => {
    const handler = TestBed.inject(ErrorHandler)
    const url = `https://navarog.github.io/wingsearch/assets/data/i18n/${WORD}.json`
    const failed = new HttpErrorResponse({ status: 404, statusText: 'Not Found', url })
    // The router's own error for an address it has no route for, as Angular makes it.
    const noRoute = Object.assign(new Error(`NG04002: '${WORD}'`), { code: 4002 })

    handler.handleError(failed)
    handler.handleError(noRoute)
    // A promise nobody waited for hands its reason over inside another error.
    handler.handleError(Object.assign(new Error('Uncaught (in promise)'), { rejection: failed }))
    handler.handleError(Object.assign(new Error('Uncaught (in promise)'), { rejection: noRoute }))

    expect(heard.told).toEqual([])
    expect(console.error).toHaveBeenCalledTimes(4)
    expect(countedElsewhere(failed)).toBeTrue()
    expect(countedElsewhere(noRoute)).toBeTrue()
    // Another error of Angular's, and an error that only says the router's number, are the app's.
    expect(countedElsewhere(Object.assign(new Error('NG0100'), { code: -100 }))).toBeFalse()
    expect(countedElsewhere(new Error('NG04002: no route'))).toBeFalse()
    expect(countedElsewhere(null)).toBeFalse()
  })
})

describe('a file of the site that does not arrive, to the count without cookies', () => {
  let heard: ReturnType<typeof listener>
  let http: HttpClient
  let server: HttpTestingController
  /** One address of each kind of file, as the code that asks for it writes it. */
  const FILES: [string, string][] = [
    ['assets/data/i18n/de.json', 'language'], ['assets/data/bird-side/osprey.json', 'bird-part'],
    ['assets/bird-side/map-base.svg', 'bird-part'],
    ['assets/data/bird-sightings/index.json', 'sightings'], ['assets/data/bird-sightings/osprey.json', 'sightings'],
    ['assets/data/plates.json', 'plates'], ['assets/data/plate-boxes.json', 'plates'], ['assets/data/community-art.json', 'fan-art'],
    ['assets/data/species/en.json', 'species'], ['assets/data/rulings/de.json', 'rulings'],
  ]

  beforeEach(() => {
    heard = listener()
    TestBed.configureTestingModule({
      providers: [provideHttpClient(COUNTED_FILES), provideHttpClientTesting(), { provide: CountService, useValue: heard.count }],
    })
    http = TestBed.inject(HttpClient)
    server = TestBed.inject(HttpTestingController)
  })

  afterEach(() => server.verify())

  it('is told by the kind of file it is, one of a few fixed words, when the server has no such file', () => {
    for (const [file] of FILES) {
      http.get(file).subscribe({ error: () => undefined })
      server.expectOne(file).flush(`<html>${WORD}</html>`, { status: 404, statusText: `Not Found ${WORD}` })
    }

    expect(heard.told).toEqual(FILES.map(([, kind]) => ['met', 'error-file', kind, true]))
    // Every kind of the list but the puzzle's code, which is no file of the data and is the shell's to say.
    expect([...new Set(FILES.map(([, kind]) => kind))]).toEqual(FILE_KINDS.filter(kind => kind !== 'birdle'))
  })

  // An answer that is not what the file should be (a page where JSON was asked for) is such an
  // error as well, to the browser's own client; the stand-in server of a spec does not read an
  // answer, so the browser tests hold that one (e2e/count-met.spec.ts).
  it('is told the same for a server that fails and for no connection', () => {
    const file = 'assets/data/plates.json'
    http.get(file).subscribe({ error: () => undefined })
    server.expectOne(file).flush('', { status: 503, statusText: 'Service Unavailable' })
    http.get(file).subscribe({ error: () => undefined })
    server.expectOne(file).error(new ProgressEvent('error'))

    expect(heard.told).toEqual([['met', 'error-file', 'plates', true], ['met', 'error-file', 'plates', true]])
  })

  // A file of a card's page that was asked for over Birdle says something of a guessed bird, so
  // the service is told where the file was asked for, which it cannot know when the file fails.
  it('is handed over with whether a card\'s own number was sent where the file was asked for, read then and not when it fails', () => {
    const file = 'assets/data/plates.json'
    // Asked for over Birdle, and failed once the router has gone on to the list.
    heard.router.namesCards = false
    http.get(file).subscribe({ error: () => undefined })
    heard.router.namesCards = true
    server.expectOne(file).flush('', { status: 404, statusText: 'Not Found' })
    // Asked for on the list, and failed over Birdle.
    http.get(file).subscribe({ error: () => undefined })
    heard.router.namesCards = false
    server.expectOne(file).error(new ProgressEvent('error'))

    expect(heard.told).toEqual([['met', 'error-file', 'plates', false], ['met', 'error-file', 'plates', true]])
  })

  it('hands the error on to whoever asked for the file, unchanged, and asks for nothing again', () => {
    const got: unknown[] = []
    http.get('assets/data/species/en.json').subscribe({ next: () => got.push('a file'), error: error => got.push(error) })
    server.expectOne('assets/data/species/en.json').flush('', { status: 404, statusText: 'Not Found' })

    expect(got.length).toBe(1)
    expect(got[0] instanceof HttpErrorResponse).toBeTrue()
    expect((got[0] as HttpErrorResponse).status).toBe(404)
    // `verify()` after each spec: no second request was made.
  })

  it('is told nothing of a file that arrives, and nothing of a request that is for no kind of file', () => {
    for (const [file] of FILES) {
      http.get(file, { responseType: 'text' }).subscribe()
      server.expectOne(file).flush('{}')
    }
    // The spreadsheet of a language's texts, a card's picture, a file of another host, and an address a visitor could have made.
    for (const other of ['translations/de.xlsx', 'assets/cards/birds/2.webp', 'assets/data/master.json',
      `https://${WORD}.invalid/assets/data/i18n/de.json`,
      `/assets/data/i18n/${WORD}.json`, `card/182?find=${WORD}`]) {
      http.get(other, { responseType: 'text' }).subscribe({ error: () => undefined })
      server.expectOne(other).flush('', { status: 404, statusText: 'Not Found' })
    }

    expect(heard.told).toEqual([])
  })
})

// The handler and the hearer of requests with the service itself, in a stand-in browser: what
// leaves is a name, and nothing of the error or of the request.
describe('an error and a file that does not arrive, as the service sends them', () => {
  it('are two names at the visits address, once each for a page load, with no text of the error and no address of the file', () => {
    const sent: string[] = []
    const timers: (() => void)[] = []
    const window = {
      location: { hostname: LIVE_HOST, origin: `https://${LIVE_HOST}` },
      document: { referrer: '', visibilityState: 'visible', addEventListener: () => undefined, removeEventListener: () => undefined },
      navigator: { webdriver: false },
      get parent() { return window },
      fetch: (url: string) => {
        sent.push(url)
        return Promise.resolve(new Response(null))
      },
      performance: { now: () => 1000 },
      // What waits for its turn is run when the spec says so, as a browser runs a timer: later.
      setTimeout: (run: () => void) => timers.push(run),
      addEventListener: () => undefined,
      matchMedia: () => ({ matches: false }),
    }
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(COUNTED_FILES), provideHttpClientTesting(), COUNTED_ERRORS,
        { provide: COUNT_WINDOW, useValue: window },
        { provide: COUNT_ADDRESSES, useValue: { visits: 'https://visits.count.invalid/count', views: '' } },
      ],
    })
    spyOn(console, 'error')
    const count = TestBed.inject(CountService)
    count.visit('list')
    const http = TestBed.inject(HttpClient)
    const server = TestBed.inject(HttpTestingController)

    for (let times = 0; times < 3; times++) {
      TestBed.inject(ErrorHandler).handleError(new Error(`${WORD} at https://navarog.github.io/wingsearch/?find=${WORD}`))
      http.get(`assets/data/i18n/${WORD}.json`).subscribe({ error: () => undefined })
      server.expectOne(`assets/data/i18n/${WORD}.json`).flush(WORD, { status: 404, statusText: WORD })
    }
    while (timers.length)
      timers.shift()()

    expect(sent).toEqual([
      'https://visits.count.invalid/count?p=%2F',
      'https://visits.count.invalid/count?p=error-app&e=true',
      'https://visits.count.invalid/count?p=error-file-language&e=true',
    ])
    expect(sent.join(' ')).not.toContain(WORD)
  })
})

describe('a list that shows no card, to the count without cookies', () => {
  let heard: ReturnType<typeof listener>
  let store: MockStore
  const shows = (cards: number) => ({ app: { displayedCards: Array(cards).fill({}) } })

  beforeEach(() => {
    heard = listener()
    TestBed.configureTestingModule({
      providers: [provideMockStore({ initialState: shows(18) }), { provide: CountService, useValue: heard.count }],
    })
    store = TestBed.inject(MockStore)
  })

  it('is told once the list has shown none for a second, by the watch\'s own clock, and not before', fakeAsync(() => {
    TestBed.inject(CountList).follow()
    expect(heard.told).toEqual([['listShows', false]])

    store.setState(shows(0))
    tick(LIST_RESTS - 1)
    expect(heard.told).toEqual([['listShows', false]])
    tick(1)
    expect(heard.told).toEqual([['listShows', false], ['listShows', true]])
    expect(LIST_RESTS).toBe(1000)
  }))

  it('is not told for a word half typed: a list that shows cards again within the second was never empty to the count', fakeAsync(() => {
    TestBed.inject(CountList).follow()

    for (const cards of [0, 3, 0, 1, 0, 18]) {
      store.setState(shows(cards))
      tick(LIST_RESTS - 100)
    }
    tick(5 * LIST_RESTS)

    expect(heard.told.filter(([, nothing]) => nothing === true)).toEqual([])
    // A list that shows cards is told at once, each time it comes back.
    expect(heard.told).toEqual(Array(4).fill(['listShows', false]))
  }))

  it('is told for a list that starts empty, as an address can leave it, and '
    + 'hands over a yes or a no and nothing of the search', fakeAsync(() => {
    store.setState({ app: { displayedCards: [], query: { main: WORD }, suggestionsFor: WORD } })
    TestBed.inject(CountList).follow()
    tick(LIST_RESTS)

    expect(heard.told).toEqual([['listShows', true]])
    expect(JSON.stringify(heard.told)).not.toContain(WORD)
  }))
})

describe('a first visit\'s line about its language, to the count without cookies', () => {
  const language = (code: string, name: string, english: string, more: Partial<Language> = {}): Language =>
    ({ code, name, english, dir: 'ltr', state: 'shipped', ...more })
  // A made-up list: of the site's own languages none but English has shipped, so the site's own list never shows the line.
  const LIST: Language[] = [
    language('en', 'English', 'English'),
    language('de', 'Deutsch', 'German', { edition: 'Feuerland' }),
    language('fi', 'suomi', 'Finnish'),
    language('pl', 'Polski', 'Polish', { state: 'listed', edition: 'Rebel' }),
  ]
  let heard: ReturnType<typeof listener>
  let fixture: ComponentFixture<FirstVisitComponent>

  const show = (browser: string[], inUse: string, said = false) => {
    heard = listener()
    TestBed.configureTestingModule({
      declarations: [FirstVisitComponent, ...WORDS],
      imports: [CountDirective],
      providers: [
        provideMockStore({ initialState: { app: { language: inUse, translatedContent: {}, displayedCards: [], query: {} } } }),
        TranslatePipe,
        { provide: SITE_LANGUAGES, useValue: LIST },
        {
          provide: ViewAddressService,
          useValue: { visitor: visitorOf({ list: LIST, browser, answered: false, stored: null }), saidLanguage: signal(said) },
        },
        { provide: CountService, useValue: heard.count },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(FirstVisitComponent)
    fixture.detectChanges()
    TestBed.tick()
    return fixture.nativeElement as HTMLElement
  }
  const press = (el: HTMLElement, way: string) => {
    const button = el.querySelector<HTMLButtonElement>(`.way[data-way="${way}"]`)
    expect(button).withContext(way).not.toBeNull()
    button.click()
  }

  it('is told by which of its two kinds it is when it is drawn: that the page is shown in the browser\'s language', () => {
    const el = show(['de-DE', 'en'], 'de')

    expect(el.querySelector('.first-visit')).not.toBeNull()
    expect(heard.told).toEqual([['met', 'first-visit-line', 'shown']])
    // Never the language the line is about, and nothing of what the browser asks for.
    expect(JSON.stringify(heard.told)).not.toMatch(/"de"|de-DE|German|Deutsch/)
  })

  it('is told as the other kind where the page is English and offers the browser\'s language', () => {
    const el = show(['fi', 'de'], 'en')

    expect(el.querySelector('.first-visit')).not.toBeNull()
    expect(heard.told).toEqual([['met', 'first-visit-line', 'offered']])
    expect(JSON.stringify(heard.told)).not.toMatch(/"fi"|Finnish|suomi/)
  })

  it('is told nothing of where no line is drawn: a browser set to English, a language '
    + 'that is only listed, a visitor who has said which language they want', () => {
    for (const [browser, inUse, said] of [[['en-GB'], 'en', false], [['pl'], 'en', false], [['de'], 'de', true]] as const) {
      TestBed.resetTestingModule()
      const el = show([...browser], inUse, said)

      expect(el.querySelector('.first-visit')).withContext(browser.join()).toBeNull()
      expect(heard.told).withContext(browser.join()).toEqual([])
    }
  })

  it('says of a button of the line that was pressed which of the three it was, by a fixed word and never by the language', () => {
    const shown = show(['de-DE'], 'de')
    press(shown, 'en')
    press(shown, 'de')
    expect(heard.told.slice(1)).toEqual([['used', 'first-visit-way', 'english'], ['used', 'first-visit-way', 'kept']])

    TestBed.resetTestingModule()
    const offered = show(['fi'], 'en')
    press(offered, 'fi')
    expect(heard.told.slice(1)).toEqual([['used', 'first-visit-way', 'taken']])
  })
})

describe('the language picker\'s field, to the count without cookies', () => {
  const language = (code: string, name: string, english: string): Language => ({ code, name, english, dir: 'ltr', state: 'shipped' })
  const LIST = [language('en', 'English', 'English'), language('de', 'Deutsch', 'German'), language('ko', '한국어', 'Korean')]
  let heard: ReturnType<typeof listener>
  let picker: LanguagePickerComponent

  beforeEach(() => {
    heard = listener()
    TestBed.configureTestingModule({
      declarations: [LanguagePickerComponent, ...WORDS],
      imports: [CountDirective],
      providers: [
        provideMockStore({ initialState: { app: { language: 'en', translatedContent: {}, displayedCards: [], query: {} } } }),
        TranslatePipe,
        { provide: SITE_LANGUAGES, useValue: LIST },
        { provide: BROWSER_LANGUAGES, useValue: ['en-US'] },
        { provide: MatDialog, useValue: { open: () => undefined } },
        provideHttpClient(), provideHttpClientTesting(),
        { provide: SAVE_FILE, useValue: () => undefined },
        { provide: CountService, useValue: heard.count },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    const fixture = TestBed.createComponent(LanguagePickerComponent)
    fixture.detectChanges()
    picker = fixture.componentInstance
  })

  it('is told when something typed into it finds a language: by one fixed name, with nothing of what was typed or found', () => {
    picker.typed('deu')
    picker.typed('한')
    picker.typed('Ger')

    expect(heard.told).toEqual([['used', 'language-searched'], ['used', 'language-searched'], ['used', 'language-searched']])
  })

  it('is told nothing of for a text that finds no language, and nothing for a field that was emptied', () => {
    picker.typed(WORD)
    picker.typed('')
    picker.typed('   ')

    expect(heard.told).toEqual([])
  })
})

describe('a rules question, to the count without cookies', () => {
  let heard: ReturnType<typeof listener>
  let fixture: ComponentFixture<RulingFinderComponent>
  const data: RulingFinderData = { question: '' }

  beforeEach(() => {
    tryRulesPage(true)
    heard = listener()
    delete data.place
    TestBed.configureTestingModule({
      declarations: [RulingFinderComponent, IconizePipe, RulingSourcePipe, SafePipe, ApplinkDirective, ...WORDS],
      imports: [RouterModule, CountDirective],
      providers: [
        provideRouter([]), provideLocationMocks(), provideMockStore({ initialState: { app: initialState } }),
        { provide: DialogRef, useValue: jasmine.createSpyObj('DialogRef', ['close']) },
        { provide: DIALOG_DATA, useValue: data },
        { provide: ViewAddressService, useValue: jasmine.createSpyObj('ViewAddressService', ['ask']) },
        TranslatePipe,
        { provide: CountService, useValue: heard.count },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
  })

  afterEach(() => tryRulesPage())

  const open = (question = '') => {
    data.question = question
    fixture = TestBed.createComponent(RulingFinderComponent)
    fixture.detectChanges()
    return fixture.componentInstance
  }
  /** A question of the fixture that a ruling settles, and one that none does: the page calls the first close and not the second. */
  const SETTLED: string = Fixture.answered[0].question
  const UNSETTLED: string = Fixture.unanswered[0].question
  const about = (told: unknown[][]) => told.filter(([, name]) => String(name).startsWith('rulings-'))

  it('is told once the typing has rested, by whether the page calls a ruling close: one of two words, and never the question', () => {
    const page = open()
    page.onInput(SETTLED)
    expect(about(heard.told)).toEqual([])
    page.rest()
    expect(page.verdict().close).toBeTrue()

    page.onInput(UNSETTLED)
    page.rest()
    expect(page.verdict().close).toBeFalse()

    expect(about(heard.told)).toEqual([['used', 'rulings-asked', 'found'], ['used', 'rulings-asked', 'nothing']])
    for (const word of [...SETTLED.split(' '), ...UNSETTLED.split(' ')].filter(word => word.length > 3))
      expect(JSON.stringify(heard.told)).not.toContain(word)
  })

  it('is told once for a question however often it rests, and nothing for a box that was emptied', () => {
    const page = open()
    page.onInput(SETTLED)
    page.rest()
    page.rest()
    page.onInput('')
    page.rest()

    expect(about(heard.told)).toEqual([['used', 'rulings-asked', 'found']])
  })

  it('is told nothing of for a question the address brings, or one that Back and Forward bring', () => {
    const page = open(SETTLED)
    page.rest()
    page.showQuestion(UNSETTLED)
    page.rest()

    expect(about(heard.told)).toEqual([])
  })

  it('says of an example that was pressed that an example was, by its button, and does not count it as a question asked', () => {
    const page = open()
    const example = fixture.nativeElement.querySelector('.examples button') as HTMLButtonElement
    expect(example).not.toBeNull()

    example.click()

    expect(page.question()).toBe(page.examples[0])
    expect(about(heard.told)).toEqual([['used', 'rulings-example']])
  })
})

describe('a picture of fan art, to the count without cookies', () => {
  let heard: ReturnType<typeof listener>
  const birds = initialState.birdCards as BirdCard[]
  const withDrawing = birds.find(card => hasRobbieDrawing(card.id))
  const without = birds.find(card => !hasRobbieDrawing(card.id))

  const show = (card: BirdCard) => {
    heard = listener()
    const nothing = { about: '', pictures: {} }
    TestBed.configureTestingModule({
      declarations: [FanArtComponent, IconizePipe, TranslatePipe],
      imports: [CountDirective],
      providers: [
        provideMockStore({ initialState: { app: { ...initialState, assetPack: 'silhouette' } } }),
        TranslatePipe, provideHttpClient(), provideHttpClientTesting(),
        { provide: CommunityArtService, useValue: { answer: signal(nothing), art: () => of(nothing) } },
        { provide: CountService, useValue: heard.count },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    const fixture = TestBed.createComponent(FanArtComponent)
    fixture.componentRef.setInput('card', card)
    fixture.detectChanges()
    return fixture
  }

  it('is told of the card whose page has one, by one fixed name and the card\'s '
    + 'number, which the service sends only where the card\'s own name is', () => {
    const fixture = show(withDrawing)
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelectorAll('.frame').length).toBeGreaterThan(0)
    expect(heard.told.length).toBeGreaterThan(0)
    for (const told of heard.told)
      expect(told).toEqual(['holds', withDrawing.id, 'view-fan-art'])
  })

  it('is told nothing of on the page of a bird the site has no picture of', () => {
    const fixture = show(without)
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelectorAll('.frame').length).toBe(0)
    expect(heard.told).toEqual([])
  })
})

// The mark at the head of a part about the bird that is shown in a machine's translation is the
// site's own and stands inside the part, whose one listener leaves it alone. So the mark and the
// buttons of its box say their own names by their own elements: the names the mark on a card's
// texts and the buttons of its box have, because a name says the kind of control and not where
// it stands. The note is drawn for real here, with the directive a template counts a control with.
describe('the mark of a part about the bird that shows a machine\'s texts, to the count without cookies', () => {
  let heard: ReturnType<typeof listener>
  let fixture: ComponentFixture<BirdTextsNoteComponent>
  let opened: jasmine.Spy
  let el: HTMLElement

  const show = () => {
    heard = listener()
    opened = jasmine.createSpy('new tab')
    TestBed.configureTestingModule({
      declarations: [BirdTextsNoteComponent, CorrectionComponent, ...WORDS],
      imports: [CountDirective],
      providers: [
        provideMockStore({ initialState: { app: { language: 'de', translatedContent: {} } } }),
        TranslatePipe,
        { provide: NEW_TAB, useValue: opened },
        { provide: CountService, useValue: heard.count },
      ],
      // mat-icon is left unrendered, as in the note's own spec.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(BirdTextsNoteComponent)
    fixture.componentRef.setInput('language', 'de')
    fixture.componentRef.setInput('rest', true)
    fixture.componentRef.setInput('form', { language: 'de', title: `Trumpeter Swan ${WORD}`, card: 208, field: PART_NAME })
    fixture.detectChanges()
    el = fixture.nativeElement
    // At the top of the window, so that the box has room under its mark.
    el.style.cssText = 'position: fixed; top: 0; left: 0; width: 600px'
    document.body.appendChild(el)
  }
  const press = (selector: string) => {
    const control = el.querySelector<HTMLElement>(selector)
    expect(control).withContext(selector).not.toBeNull()
    control.click()
    fixture.detectChanges()
  }

  afterEach(() => {
    fixture?.destroy()
    el?.remove()
  })

  it('says of the mark, of "Show the English text" and of the button to the form the name each has '
    + 'on a card\'s texts, and no word beside it', () => {
    show()
    press('.texts-mark')
    expect(heard.told).toEqual([['used', 'translation-note']])
    press('.texts-swap')
    expect(heard.told.slice(1)).toEqual([['used', 'translation-english']])
    press('app-correction button')
    expect(heard.told.slice(2)).toEqual([['used', 'correction-link']])

    // The form was opened once, with the card's name in its address, and nothing of that address was handed to the count.
    expect(opened).toHaveBeenCalledTimes(1)
    expect(String(opened.calls.mostRecent().args[0])).toContain(WORD)
    expect(JSON.stringify(heard.told)).not.toContain(WORD)
    expect(JSON.stringify(heard.told)).not.toMatch(/Swan|208|"de"|bird/i)
  })

  it('says the mark\'s name for a press on the icon inside the mark, and nothing for a press on the box\'s words', () => {
    show()
    press('.texts-mark mat-icon')
    expect(heard.told).toEqual([['used', 'translation-note']])
    for (const words of ['.texts-title', '.texts-says p', '.texts-rest', '.texts-checked', '.texts-actions', '.texts-box'])
      press(words)
    expect(heard.told).toEqual([['used', 'translation-note']])
  })

  it('names nothing in its template but those two controls and the button to the form, each once', () => {
    show()
    const named = Array.from(el.querySelectorAll('[appCount]'))
      .map(control => [control.getAttribute('appCount'), control.localName, control.className])
    expect(named).toEqual([
      ['translation-note', 'button', 'texts-mark'],
      ['translation-english', 'button', 'texts-swap'],
      ['correction-link', 'button', 'correction'],
    ])
    expect(el.querySelectorAll('a, [href]').length).toBe(0)
  })
})
