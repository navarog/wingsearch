import { Location } from '@angular/common'
import { TestBed, ComponentFixture } from '@angular/core/testing'
import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { FormsModule, ReactiveFormsModule } from '@angular/forms'
import { MatAutocompleteModule } from '@angular/material/autocomplete'
import { MatButtonModule } from '@angular/material/button'
import { MatChipsModule } from '@angular/material/chips'
import { MatDialog } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatIconModule } from '@angular/material/icon'
import { MatInputModule } from '@angular/material/input'
import { MatSelectModule } from '@angular/material/select'
import { MatTooltipModule } from '@angular/material/tooltip'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { NgxSliderModule } from '@angular-slider/ngx-slider'
import { Title } from '@angular/platform-browser'
import { Router } from '@angular/router'
import { RouterTestingModule } from '@angular/router/testing'
import { AppComponent } from './app.component'
import { CookiesService } from './cookies.service'
import { COUNT_WORDS, CountService } from './count.service'
import { AnalyticsService, ConsentChoice } from './analytics.service'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { DAILY_TITLE, SHELL_WORDS, dailyTitle, isDailyUrl } from './daily/daily-route'
import { HOME_TITLE } from './display/display.component'
import { PlateCreditsDialogComponent } from './plates/plate-credits-dialog.component'
import { FILTERS_BESIDE } from './search/filters-beside'
import { SearchComponent } from './search/search.component'
import { tryRulesPage } from './store/rules-page'
import { TranslatePipe } from './translate.pipe'
import { FakeAddressBar } from './view-address.fake'
import { ADDRESS_BAR, ViewAddressService } from './view-address.service'
import { WORDS } from './words.directive'

// The shell tells the address service when the cookie question is answered, and asks nothing else
// of it. The service itself reads cookies, the router and Analytics, which these specs stand in
// for with a few members each; so it is a stand-in here too.
const address = () => ({ provide: ViewAddressService, useValue: jasmine.createSpyObj('ViewAddressService', ['answered']) })

/**
 * The search form as the shell needs it where the form itself is not under test: the shell asks it
 * whether the filters stand beside the list, and it holds what the shell hands it. The form is
 * drawn for real in the last suite of this file.
 */
@Component({ standalone: false, selector: 'app-search', template: '<ng-content></ng-content>' })
class SearchFormStandInComponent {
  readonly beside = signal(false)
}

// AppComponent's template is just the shell: the band, the search form with the cookie question
// and the list handed to it, and the footer. So NO_ERRORS_SCHEMA lets us assert on the component
// without pulling in the whole module graph (store, Material, every card component).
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
      declarations: [AppComponent, SearchFormStandInComponent, ...WORDS],
      providers: [
        { provide: CookiesService, useValue: cookies },
        { provide: AnalyticsService, useValue: analytics },
        address(),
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

  it('renders the band, the search form with the list in it, and the footer', () => {
    fixture.detectChanges()
    const compiled: HTMLElement = fixture.nativeElement

    expect(Array.from(compiled.children, part => part.tagName.toLowerCase())).toEqual(['app-site-band', 'app-search', 'footer'])
    expect(compiled.querySelectorAll('app-display').length).toBe(1)
    expect(compiled.querySelector('app-search > app-display')).toBeTruthy()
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

    it('tells the address service of the answer, which can keep a language only from then on', () => {
      const told = TestBed.inject(ViewAddressService) as jasmine.SpyObj<ViewAddressService>
      component.ngOnInit()
      expect(told.answered).not.toHaveBeenCalled()

      component.onConsentChange()

      expect(told.answered).toHaveBeenCalledTimes(1)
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

    // The search form has a row of its own above the list (how a sentence was read), where the question
    // of a first visit used to be laid over it. The form can only hold the two apart if the question is
    // its own content: it is handed to the form, before the list, and the form is told that it has it.
    it('is handed to the search form on a first visit, before the list, and the form is told that it has it', () => {
      fixture.detectChanges()
      const compiled: HTMLElement = fixture.nativeElement

      expect(compiled.querySelectorAll('app-consent').length).toBe(1)
      expect(compiled.querySelector('app-search > app-consent')).toBeTruthy()
      expect(Array.from(compiled.querySelector('app-search').children, part => part.tagName.toLowerCase()))
        .toEqual(['app-consent', 'app-display'])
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
      expect(compiled.querySelector('app-search > app-display')).toBeTruthy()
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

  // A visitor who chose no display is shown the historical plates and no note about them. The
  // footer says what the painted birds are, and its button is the way to who drew each.
  describe('the footer\'s line about the plates', () => {
    const line = () => fixture.nativeElement.querySelector('footer .pictures') as HTMLElement

    it('says what the painted birds are and that they are not the game\'s art, and ends with the way to their credits', () => {
      fixture.detectChanges()

      expect(line().textContent).toBe('The painted birds are plates from old bird books, not the game\'s art. Plate credits')
      expect(line().querySelector('[lang], [dir]')).toBeNull()
      expect(Array.from(line().querySelectorAll('button')).map(button => [button.type, button.className, button.textContent]))
        .toEqual([['button', 'plate-credits', 'Plate credits']])
    })

    // Pinned as it is: the line does not follow the display. The plates such a visitor is shown are
    // those of the birds' pages; whether the line should be theirs too is the site owner's to rule.
    for (const [visitor, assetPack] of [['the silhouettes', 'silhouette'], ['Robbie\'s birds', 'robbie']])
      it(`is said to a visitor who chose ${visitor} as well`, () => {
        TestBed.inject(MockStore).setState({ app: { translatedContent: {}, assetPack } })
        fixture.detectChanges()

        expect(line().textContent).toBe('The painted birds are plates from old bird books, not the game\'s art. Plate credits')
      })

    it('stands under who made the site and its data, before the fonts', () => {
      fixture.detectChanges()
      const text = fixture.nativeElement.querySelector('footer .text') as HTMLElement
      const after = (node: Element, other: Element) => !!(node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_PRECEDING)

      expect(after(line(), text.querySelector('[appSentence^="Using"]'))).toBe(true)
      expect(after(text.querySelector('[appWords="Uses the following fonts:"]'), line())).toBe(true)
    })

    it('opens the list of plate credits when its button is pressed, and nothing before that', () => {
      const open = spyOn(TestBed.inject(MatDialog), 'open')
      fixture.detectChanges()
      expect(open).not.toHaveBeenCalled()

      line().querySelector('button').click()

      expect(open).toHaveBeenCalledTimes(1)
      expect(open.calls.mostRecent().args[0]).toBe(PlateCreditsDialogComponent)
    })
  })

  // Birdle, the daily puzzle, is a page of its own at /birdle: the shell shows it in place of the band,
  // the search form and the list, and fetches its code when the address first asks for it.
  describe('the daily puzzle', () => {
    let router: Router
    let load: jasmine.Spy

    beforeEach(() => {
      router = TestBed.inject(Router)
      router.resetConfig([{ path: 'birdle', component: AppComponent }, { path: 'card/:id', component: AppComponent }])
      load = spyOn(component, 'loadDaily')
      fixture.detectChanges()
    })

    afterEach(() => TestBed.inject(Title).setTitle(HOME_TITLE))

    it('is not loaded, and not shown, while the address is the list\'s', async () => {
      await router.navigateByUrl('/')
      fixture.detectChanges()
      expect(component.onDaily()).toBe(false)
      expect(load).not.toHaveBeenCalled()
      expect(fixture.nativeElement.querySelector('app-search')).toBeTruthy()
      // The way to the puzzle is a door of the band.
      expect(fixture.nativeElement.querySelector('app-site-band > app-daily-link')).toBeTruthy()
      expect(fixture.nativeElement.querySelectorAll('app-daily-link').length).toBe(1)
      expect(fixture.nativeElement.querySelector('.daily-wait')).toBeNull()
    })

    it('takes the place of the band, the search form and the list at /birdle, with its own tab title', async () => {
      await router.navigateByUrl('/birdle')
      fixture.detectChanges()
      expect(component.onDaily()).toBe(true)
      expect(load).toHaveBeenCalledTimes(1)
      expect(fixture.nativeElement.querySelector('app-site-band')).toBeNull()
      expect(fixture.nativeElement.querySelector('app-search')).toBeNull()
      expect(fixture.nativeElement.querySelector('app-display')).toBeNull()
      expect(fixture.nativeElement.querySelector('app-daily-link')).toBeNull()
      expect(fixture.nativeElement.querySelector('.daily-wait')).toBeTruthy()
      expect(fixture.nativeElement.querySelector('footer')).toBeTruthy()
      expect(TestBed.inject(Title).getTitle()).toBe(DAILY_TITLE)
    })

    it('gives the list back, and its title, when the address leaves /birdle', async () => {
      await router.navigateByUrl('/birdle')
      await router.navigateByUrl('/card/182')
      fixture.detectChanges()
      expect(component.onDaily()).toBe(false)
      expect(fixture.nativeElement.querySelector('app-site-band')).toBeTruthy()
      expect(fixture.nativeElement.querySelector('app-search')).toBeTruthy()
      expect(fixture.nativeElement.querySelector('app-display')).toBeTruthy()
      expect(TestBed.inject(Title).getTitle()).toBe(HOME_TITLE)
    })

    it('says so when its code cannot be fetched, and offers to try again', async () => {
      await router.navigateByUrl('/birdle')
      component.dailyFailed.set(true)
      fixture.detectChanges()
      const wait: HTMLElement = fixture.nativeElement.querySelector('.daily-wait')
      expect(wait.textContent).toContain('The puzzle could not be loaded.')
      wait.querySelector('button').click()
      expect(load).toHaveBeenCalledTimes(2)
    })

    it('names no bird in its title', () => {
      expect(DAILY_TITLE).toBe('Birdle – a daily Wingspan puzzle | Wingsearch')
      expect(isDailyUrl('/birdle')).toBe(true)
      expect(isDailyUrl('/birdle?x=1')).toBe(true)
      expect(isDailyUrl('/birdlex')).toBe(false)
      // Where the puzzle was while it was being built. It is no address of the site.
      expect(isDailyUrl('/daily')).toBe(false)
      expect(isDailyUrl('/card/5')).toBe(false)
      expect(isDailyUrl('/')).toBe(false)
    })
  })
})

// A visitor who has the service worker gets the list's page, with the list's title, for every
// address of the site. So a shell that starts at the puzzle's address sets the puzzle's title
// itself: no navigation comes to do it, the address is the puzzle's from the start.
describe('AppComponent, started at an address', () => {
  afterEach(() => TestBed.inject(Title).setTitle(HOME_TITLE))

  /** Builds the shell with the address already `path` and the tab's title `served`. */
  function startAt(path: string, served: string) {
    const analytics = jasmine.createSpyObj('AnalyticsService', ['start'])
    Object.defineProperty(analytics, 'consent', { get: () => 'denied' })
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [AppComponent, SearchFormStandInComponent],
      providers: [
        { provide: CookiesService, useValue: jasmine.createSpyObj('CookiesService', { getCookie: '', setCookie: undefined }) },
        { provide: AnalyticsService, useValue: analytics },
        address(),
        { provide: TranslatePipe, useValue: { transform: (text: string) => text } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    TestBed.inject(Title).setTitle(served)
    TestBed.inject(Location).go(path)
    const load = spyOn(AppComponent.prototype, 'loadDaily')
    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
    return { fixture, load }
  }

  it('has the puzzle\'s tab title and fetches its code at /birdle, with no navigation to tell it', () => {
    const { fixture, load } = startAt('/birdle', HOME_TITLE)
    expect(fixture.componentInstance.onDaily()).toBe(true)
    expect(TestBed.inject(Title).getTitle()).toBe(DAILY_TITLE)
    expect(load).toHaveBeenCalledTimes(1)
    expect(fixture.nativeElement.querySelector('app-search')).toBeNull()
  })

  it('leaves the title it was served with at a card\'s address, and fetches nothing of the puzzle', () => {
    const { fixture, load } = startAt('/card/182', 'Osprey | Wingsearch')
    expect(fixture.componentInstance.onDaily()).toBe(false)
    expect(TestBed.inject(Title).getTitle()).toBe('Osprey | Wingsearch')
    expect(load).not.toHaveBeenCalled()
  })
})

// The count without cookies (CountService). The shell tells it the kind of page, one of four
// words, when the page loads and whenever the router arrives somewhere; the address itself, with
// whatever a visitor typed into it, is never handed over. Of a game of Birdle the shell tells it
// nothing: the puzzle's page does. And the footer says in one short line that visits are counted,
// with a link to the part of the README that says what is counted.
describe('AppComponent and the count without cookies', () => {
  const WORD = 'zzyzxq'
  /** The footer's line as it is read: the sentence, a space, and the link's words. */
  const LINE = `${COUNT_WORDS.footer} ${COUNT_WORDS.more}`

  function startAt(path: string, countsVisits = true, countsViews = false, language = 'en', translated: Record<string, string> = {}) {
    const translatedContent = Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
    // `met` and `listShows` are what the shell tells of an address it has no page for and of a list that shows no card.
    const methods = ['visit', 'page', 'drawn', 'guessed', 'ended', 'met', 'listShows']
    const count = jasmine.createSpyObj('CountService', methods, { countsVisits, countsViews })
    const analytics = jasmine.createSpyObj('AnalyticsService', ['start'])
    Object.defineProperty(analytics, 'consent', { get: () => 'denied' })
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [AppComponent, SearchFormStandInComponent, ...WORDS],
      providers: [
        { provide: CookiesService, useValue: jasmine.createSpyObj('CookiesService', { getCookie: '', setCookie: undefined }) },
        { provide: AnalyticsService, useValue: analytics },
        address(),
        { provide: CountService, useValue: count },
        provideMockStore({ initialState: { app: { language, translatedContent } } }),
        TranslatePipe,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    TestBed.inject(Location).go(path)
    spyOn(AppComponent.prototype, 'loadDaily')
    const router = TestBed.inject(Router)
    router.resetConfig([
      { path: 'birdle', component: AppComponent },
      { path: 'rulings', component: AppComponent },
      { path: 'card/:id', component: AppComponent },
    ])
    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
    const told = () => [...count.visit.calls.allArgs(), ...count.page.calls.allArgs()]
    return { fixture, count, router, told, footer: fixture.nativeElement.querySelector('footer') as HTMLElement }
  }

  afterEach(() => TestBed.inject(Title).setTitle(HOME_TITLE))
  // The kinds of page below include the rules question page: these are about the site that has it
  // (store/rules-page.ts). What the count is told without it is in rules-page.spec.ts.
  beforeEach(() => tryRulesPage(true))
  afterEach(() => tryRulesPage())

  for (const [path, kind] of [
    ['', 'list'], [`/?find=${WORD}`, 'list'], ['/card/182', 'card'], [`/card/182?find=${WORD}`, 'card'],
    [`/rulings?ask=${WORD}`, 'rulings'], ['/birdle', 'birdle'], [`/${WORD}`, 'list'],
  ])
    it(`counts the visit when it starts, as the kind of page the address is (${path || '/'}: ${kind})`, () => {
      const { count } = startAt(path)

      expect(count.visit.calls.allArgs()).toEqual([[kind]])
    })

  it('tells the count that an address is one the app has no page for, at the start and on the way, and never the address', async () => {
    const { count, router } = startAt(`/${WORD}?find=${WORD}`)
    expect(count.met.calls.allArgs()).toEqual([['address-unknown']])
    count.met.calls.reset()

    // A card's address with a number that no card has shows the list, and is such an address too.
    for (const url of ['/', '/card/182', '/card/9999', '/birdle', `/card/${WORD}`, '/rulings', '/'])
      await router.navigateByUrl(url)

    expect(count.met.calls.allArgs()).toEqual([['address-unknown'], ['address-unknown']])
  })

  for (const path of ['', `/?find=${WORD}`, '/card/182', `/card/182?find=${WORD}#${WORD}`, `/rulings?ask=${WORD}`, '/birdle'])
    it(`tells the count nothing of an address the app has a page for (${path || '/'})`, () => {
      const { count } = startAt(path)

      expect(count.met).not.toHaveBeenCalled()
    })

  it('tells the count the kind of each page the router arrives at', async () => {
    const { count, router } = startAt('')

    for (const url of ['/', '/card/182', '/card/183', '/', '/rulings', '/card/5', '/rulings', '/birdle', '/'])
      await router.navigateByUrl(url)

    expect(count.page.calls.allArgs().map(([kind]) => kind))
      .toEqual(['list', 'card', 'card', 'list', 'rulings', 'card', 'rulings', 'birdle', 'list'])
  })

  it('hands the count one of four words and never anything of the address', async () => {
    const { router, told } = startAt(`/card/182?find=${WORD}&q=${WORD}&plain=${WORD}&other=${WORD}`)

    for (const url of [`/?find=${WORD}`, `/card/182?find=${WORD}&other=${WORD}#${WORD}`, `/rulings?ask=${WORD}`, `/birdle?${WORD}`, '/'])
      await router.navigateByUrl(url)

    expect(told().length).toBe(6)
    for (const words of told()) {
      expect(words.length).toBe(1)
      expect(['list', 'card', 'rulings', 'birdle']).toContain(words[0])
    }
  })

  it('tells the count what is drawn at the start and at each page the router arrives at: its kind, a card by its number', async () => {
    const { count, router } = startAt(`/card/182?find=${WORD}`)
    expect(count.drawn.calls.allArgs()).toEqual([['card', 182]])
    count.drawn.calls.reset()

    for (const url of ['/', '/card/183', '/card/1023', '/card/2003', '/rulings', '/birdle', `/card/${WORD}`, '/card/017', '/'])
      await router.navigateByUrl(url)

    expect(count.drawn.calls.allArgs()).toEqual([
      ['list', undefined], ['card', 183], ['card', 1023], ['card', 2003], ['rulings', undefined], ['birdle', undefined],
      ['card', undefined], ['card', undefined], ['list', undefined],
    ])
  })

  it('hands the count a kind of page and a whole number, and never anything else of the address', async () => {
    const { count, router } = startAt(`/card/182?find=${WORD}&q=${WORD}&plain=${WORD}&other=${WORD}`)

    for (const url of [`/?find=${WORD}`, `/card/182?find=${WORD}&other=${WORD}#${WORD}`, `/rulings?ask=${WORD}`, `/birdle?${WORD}`,
      `/card/${WORD}?card=5`, `/${WORD}/card/7`, '/'])
      await router.navigateByUrl(url).catch(() => {})

    expect(count.drawn.calls.count()).toBeGreaterThanOrEqual(7)
    for (const words of count.drawn.calls.allArgs()) {
      expect(words.length).toBe(2)
      expect(['list', 'card', 'rulings', 'birdle']).toContain(words[0])
      expect(words[1] === undefined || words[1] === 182).withContext(String(words[1])).toBeTrue()
    }
    expect(JSON.stringify(count.drawn.calls.allArgs())).not.toContain(WORD)
  })

  it('tells the count nothing of a game: on Birdle\'s address it hands over the kind of page, like anywhere', async () => {
    const { count, router } = startAt('/birdle')

    for (const url of ['/', '/birdle', '/card/182', '/birdle'])
      await router.navigateByUrl(url)

    expect(count.visit.calls.allArgs()).toEqual([['birdle']])
    expect(count.page.calls.allArgs().map(([kind]) => kind)).toEqual(['list', 'birdle', 'card', 'birdle'])
    expect(count.guessed).not.toHaveBeenCalled()
    expect(count.ended).not.toHaveBeenCalled()
  })

  it('says in the footer, in one short line, that visits are counted without cookies, and after it a link to what is counted', () => {
    const { footer } = startAt('')
    const line = footer.querySelector('.counted')
    const [sentence, link] = [line.querySelector(':scope > span'), line.querySelector('a')]

    expect(line.textContent.trim()).toBe(LINE)
    expect(LINE).toBe('Visits are counted with GoatCounter, no cookies. What is counted')
    // The sentence ends with the space that parts it from the link, as one run of text.
    expect(sentence.textContent).toBe(`${COUNT_WORDS.footer} `)
    expect(link.textContent).toBe(COUNT_WORDS.more)
    expect(line.querySelectorAll('a').length).toBe(1)
    expect(line.compareDocumentPosition(footer.querySelector('.cookie-settings')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The sentences the footer had until the question became one line are the README's.
    expect(footer.textContent).not.toContain('the site you came from')
    expect(footer.textContent).not.toContain('kind of page')
    expect(footer.textContent).not.toContain('are counted too')
  })

  it('leads from that link to the part of the README of that name, in a tab of its own, and tells Analytics nothing of it', () => {
    const link = startAt('').footer.querySelector<HTMLAnchorElement>('.counted a')

    expect(link.getAttribute('href')).toBe('https://github.com/navarog/wingsearch#what-is-counted')
    expect([link.target, link.rel]).toEqual(['_blank', 'noopener noreferrer'])
    expect(link.hasAttribute('appAnalyticsEvent')).toBe(false)
  })

  it('says the same line whether the kinds of pages are counted or not', () => {
    const { footer } = startAt('', true, true)

    expect(footer.querySelector('.counted').textContent.trim()).toBe(LINE)
  })

  it('has no such line where nothing is counted, and the footer is the one it was', () => {
    const { footer } = startAt('', false, false)

    expect(footer.querySelector('.counted')).toBeNull()
    expect(footer.textContent).not.toContain('GoatCounter')
    expect(footer.textContent).not.toContain('counted')
    expect(footer.querySelector('.cookie-settings')).toBeTruthy()
  })

  it('says the same on Birdle\'s page, whose footer is the shell\'s', () => {
    const { footer } = startAt('/birdle')

    expect(footer.querySelector('.counted').textContent.trim()).toBe(LINE)
  })

  // The sentence and the link are two rows of the translators' sheet, so each says for itself
  // whether it is English: a mark on the whole line would speak for both.
  it('says the line in the language\'s words, and of the sentence and of the link each for itself whether it is English', () => {
    const german = { [COUNT_WORDS.footer]: 'Besuche werden mit GoatCounter gezählt, ohne Cookies.' }
    const line = startAt('', true, true, 'de', german).footer.querySelector('.counted')
    const [sentence, link] = [line.querySelector(':scope > span'), line.querySelector('a')]

    expect(line.textContent.trim()).toBe(`Besuche werden mit GoatCounter gezählt, ohne Cookies. ${COUNT_WORDS.more}`)
    expect([sentence.getAttribute('lang'), sentence.getAttribute('dir')]).toEqual([null, null])
    expect([link.getAttribute('lang'), link.getAttribute('dir')]).toEqual(['en', 'ltr'])
    expect(line.hasAttribute('lang')).toBe(false)
  })
})

describe('AppComponent with the real count service', () => {
  it('shows no line about counting in the page the specs run in, which names no count address', () => {
    const analytics = jasmine.createSpyObj('AnalyticsService', ['start'])
    Object.defineProperty(analytics, 'consent', { get: () => null })
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [AppComponent, SearchFormStandInComponent],
      providers: [
        { provide: CookiesService, useValue: jasmine.createSpyObj('CookiesService', { getCookie: '', setCookie: undefined }) },
        { provide: AnalyticsService, useValue: analytics },
        address(),
        { provide: TranslatePipe, useValue: { transform: (text: string) => text } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    const asked = spyOn(window, 'fetch')
    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()

    expect(fixture.nativeElement.querySelector('footer .counted')).toBeNull()
    expect(asked).not.toHaveBeenCalled()
  })
})

// The two texts the shell shows when the puzzle's code cannot be fetched are rows of the
// translators' sheet, like the puzzle's own: English shown in another language says so. So are the
// words of the puzzle's tab title between its two names.
describe('AppComponent, in another language', () => {
  afterEach(() => TestBed.inject(Title).setTitle(HOME_TITLE))

  /** The shell at the puzzle's address, with the puzzle's code not fetched, in a language with these rows. */
  async function failedPuzzle(language: string, translatedContent: { [text: string]: { Translated: string } }) {
    const analytics = jasmine.createSpyObj('AnalyticsService', ['start'])
    Object.defineProperty(analytics, 'consent', { get: () => 'denied' })
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [AppComponent, SearchFormStandInComponent, ...WORDS],
      providers: [
        { provide: CookiesService, useValue: jasmine.createSpyObj('CookiesService', { getCookie: '', setCookie: undefined }) },
        { provide: AnalyticsService, useValue: analytics },
        address(),
        provideMockStore({ initialState: { app: { language, translatedContent } } }),
        TranslatePipe,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    const router = TestBed.inject(Router)
    router.resetConfig([{ path: 'birdle', component: AppComponent }, { path: '', component: AppComponent }])
    const fixture = TestBed.createComponent(AppComponent)
    spyOn(fixture.componentInstance, 'loadDaily')
    await router.navigateByUrl('/birdle')
    fixture.componentInstance.dailyFailed.set(true)
    fixture.detectChanges()
    return { fixture, router, wait: fixture.nativeElement.querySelector('.daily-wait') as HTMLElement }
  }

  // The footer's line about the plates is a row no language has yet; "Plate credits" is an older one.
  it('marks the footer\'s line about the plates as English where the language lacks it, and words its button', async () => {
    const { fixture } = await failedPuzzle('de', { 'Plate credits': { Translated: 'Bildnachweise der Tafeln' } })
    const line = fixture.nativeElement.querySelector('footer .pictures') as HTMLElement
    const [sentence, button] = [line.querySelector('span'), line.querySelector('button')]

    expect(sentence.textContent).toBe('The painted birds are plates from old bird books, not the game\'s art. ')
    expect([sentence.getAttribute('lang'), sentence.getAttribute('dir')]).toEqual(['en', 'ltr'])
    expect(button.textContent).toBe('Bildnachweise der Tafeln')
    expect(button.hasAttribute('lang')).toBe(false)
  })

  // The sentence was text and the button stood after it on a line of its own, which a browser draws
  // as a space. Now that the sentence is an element, the space is the element's own: without it
  // the button stood 5px nearer and the page read "…loaded.Try again".
  it('keeps the space between the sentence about a puzzle that cannot be fetched and its button, as the page always had it', async () => {
    const { wait } = await failedPuzzle('en', {})
    expect(wait.textContent).toBe('The puzzle could not be loaded. Try again')
    expect(wait.querySelector('[lang], [dir]')).toBeNull()
  })

  it('marks what it says of a puzzle that cannot be fetched as English where the language lacks it, and words the title', async () => {
    const { fixture, router, wait } = await failedPuzzle('de', { 'Try again': { Translated: 'Noch einmal' } })
    const [failed, retry] = [wait.querySelector('span'), wait.querySelector('button')]
    expect(failed.textContent).toBe('The puzzle could not be loaded. ')
    expect(wait.textContent).toBe('The puzzle could not be loaded. Noch einmal')
    expect([failed.getAttribute('lang'), failed.getAttribute('dir')]).toEqual(['en', 'ltr'])
    expect(retry.textContent).toBe('Noch einmal')
    expect(retry.hasAttribute('lang')).toBe(false)
    // The language has no row for the title's words: the tab has the English title, which is
    // the two names with the row's own words between them.
    expect(TestBed.inject(Title).getTitle()).toBe(DAILY_TITLE)
    expect(dailyTitle(SHELL_WORDS.title)).toBe(DAILY_TITLE)

    // A language file that has the row arrives: the names stay, the words are the language's.
    const german = { 'a daily Wingspan puzzle': { Translated: 'ein tägliches Wingspan-Rätsel' } }
    TestBed.inject(MockStore).setState({ app: { language: 'de', translatedContent: german } })
    fixture.detectChanges()
    expect(TestBed.inject(Title).getTitle()).toBe('Birdle – ein tägliches Wingspan-Rätsel | Wingsearch')

    // Away from the puzzle the tab has the list's title, and a later language file leaves it alone.
    await router.navigateByUrl('/')
    fixture.detectChanges()
    expect(TestBed.inject(Title).getTitle()).toBe(HOME_TITLE)
    TestBed.inject(MockStore).setState({ app: { language: 'de', translatedContent: {} } })
    fixture.detectChanges()
    expect(TestBed.inject(Title).getTitle()).toBe(HOME_TITLE)
  })
})

// The shell with the search form drawn for real. The form lays out what the shell hands it, the
// cookie question of a first visit and the list, and the shell says on the list's own element
// whether the filters stand beside it: the list then has less of the window's width, and its own
// style sets fewer cards across.
describe('AppComponent with the search form drawn', () => {
  /**
   * The shell on the list's page, in a window that is wide enough for the filters beside the list
   * or in one that is not. `becomes` changes the window's width under the page, as a browser
   * tells of it.
   */
  function shell(wide: boolean, consent: ConsentChoice = 'denied') {
    const cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.returnValue('')
    cookies.hasConsent.and.returnValue(false)
    const analytics = jasmine.createSpyObj('AnalyticsService', ['start', 'pageAddress', 'cameFromView', 'sendEvent', 'setLanguage'])
    Object.defineProperty(analytics, 'consent', { get: () => consent })
    TestBed.configureTestingModule({
      imports: [
        RouterTestingModule, NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatButtonModule,
        MatChipsModule, MatFormFieldModule, MatInputModule, MatIconModule, MatSelectModule, MatTooltipModule, NgxSliderModule,
      ],
      declarations: [AppComponent, SearchComponent, TranslatePipe, ...WORDS],
      providers: [
        { provide: CookiesService, useValue: cookies },
        { provide: AnalyticsService, useValue: analytics },
        // The form reads the view from the address: the real one is the address of the page the specs run in.
        { provide: ADDRESS_BAR, useValue: new FakeAddressBar() },
        provideMockStore({ initialState: { app: {
          activeBonusCards: [], bonusCards: [], translatedContent: {},
          displayedStats: { birdCards: 707, hummingbirdCards: 40, bonusCards: 61, rulingCards: 0, fanArtCards: 255 },
        } } }),
        TranslatePipe,
      ],
      // The band, the list, the question and the parts of the form are not built.
      schemas: [NO_ERRORS_SCHEMA],
    })
    // The window's width, as the form asks the browser for it and is told of a change.
    const ask = window.matchMedia.bind(window)
    const asked = `(min-width: ${FILTERS_BESIDE}px)`
    const listening = new Set<(now: MediaQueryListEvent) => void>()
    const answer = {
      matches: wide,
      addEventListener: (_change: string, listener: (now: MediaQueryListEvent) => void) => listening.add(listener),
      removeEventListener: (_change: string, listener: (now: MediaQueryListEvent) => void) => listening.delete(listener),
    }
    spyOn(window, 'matchMedia').and.callFake((query: string) => query === asked ? answer as unknown as MediaQueryList : ask(query))
    // The page the specs run in stays where it is.
    spyOn(window, 'scrollTo')

    const fixture = TestBed.createComponent(AppComponent)
    fixture.detectChanges()
    const page: HTMLElement = fixture.nativeElement
    return {
      fixture,
      page,
      list: () => page.querySelector('app-display'),
      /** A press on the button that shows and hides the filters. */
      press: () => {
        page.querySelector<HTMLButtonElement>('app-search .filters-toggle').click()
        fixture.detectChanges()
      },
      becomes: (nowWide: boolean) => {
        answer.matches = nowWide
        listening.forEach(listener => listener({ matches: nowWide } as MediaQueryListEvent))
        fixture.detectChanges()
      },
    }
  }

  const beside = (list: Element) => list.classList.contains('beside-filters')

  it('says on the list that the filters stand beside it while they are open in a wide window, and not once a press has hidden them', () => {
    const { list, press } = shell(true)
    expect(beside(list())).withContext('wide, open').toBe(true)

    press()
    expect(beside(list())).withContext('wide, hidden by the button').toBe(false)

    press()
    expect(beside(list())).withContext('wide, shown again by the button').toBe(true)
  })

  it('says nothing of it on the list in a narrow window, with the filters closed or opened by the button', () => {
    const { list, press } = shell(false)
    expect(beside(list())).withContext('narrow, closed').toBe(false)

    press()
    expect(beside(list())).withContext('narrow, opened by the button').toBe(false)

    press()
    expect(beside(list())).withContext('narrow, closed again').toBe(false)
  })

  it('follows a window that changes its width under the page', () => {
    const { list, press, becomes } = shell(false)

    becomes(true)
    expect(beside(list())).withContext('wide now, which opens the filters').toBe(true)

    becomes(false)
    expect(beside(list())).withContext('narrow again, which closes them').toBe(false)

    // Opened in the narrow window, they stand in the list's place, and beside it once the window is wide.
    press()
    expect(beside(list())).toBe(false)
    becomes(true)
    expect(beside(list())).toBe(true)
  })

  it('has the list drawn once, inside the form, as the last thing of the form\'s results', () => {
    const { page, list } = shell(true)
    const results = page.querySelector<HTMLElement>('app-search section.results')

    expect(page.querySelectorAll('app-display').length).toBe(1)
    expect(list().parentElement).toBe(results)
    expect(results.lastElementChild).toBe(list())
    expect(Array.from(page.children, part => part.tagName.toLowerCase())).toEqual(['app-site-band', 'app-search', 'footer'])
  })

  it('has the cookie question of a first visit inside the form\'s results too, before the list', () => {
    const { page, list } = shell(true, null)
    const results = page.querySelector<HTMLElement>('app-search section.results')
    const question = page.querySelector('app-consent')

    expect(page.querySelectorAll('app-consent').length).toBe(1)
    expect(results.contains(question)).toBe(true)
    // In the box above the list, after the form's own row there.
    expect(question.parentElement).toBe(results.querySelector(':scope > .below-panel'))
    expect(question.previousElementSibling.tagName.toLowerCase()).toBe('app-understood')
    expect(question.compareDocumentPosition(list()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(page.querySelector('app-search').classList).toContain('with-question')
    // Neither is in the search row or in the filters.
    for (const part of [question, list()]) {
      expect(part.closest('.fieldrow')).toBeNull()
      expect(part.closest('aside.filters')).toBeNull()
    }
  })

  it('leaves the list where it is when the question is answered and goes', () => {
    const { fixture, page, list } = shell(true, null)

    page.querySelector('app-consent').dispatchEvent(new Event('consentChange'))
    fixture.detectChanges()

    expect(page.querySelector('app-consent')).toBeNull()
    expect(list().parentElement).toBe(page.querySelector('app-search section.results'))
    expect(beside(list())).toBe(true)
    expect(page.querySelector('app-search').classList).not.toContain('with-question')
  })
})
