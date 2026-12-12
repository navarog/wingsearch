import { Location } from '@angular/common'
import { SpyLocation } from '@angular/common/testing'
import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Dialog } from '@angular/cdk/dialog'
import { Title } from '@angular/platform-browser'
import { NavigationEnd, Router, UrlHandlingStrategy, UrlSerializer } from '@angular/router'
import { RouterTestingModule } from '@angular/router/testing'
import { Store } from '@ngrx/store'
import { provideMockStore } from '@ngrx/store/testing'
import { BehaviorSubject, Subject, firstValueFrom, of } from 'rxjs'
import { filter } from 'rxjs/operators'
import { AnalyticsService } from './analytics.service'
import { routes } from './app-routing.module'
import { AppComponent } from './app.component'
import { BandComponent } from './band/band.component'
import { CookiesService } from './cookies.service'
import { cardNumber } from './count-families'
import { COUNT_ADDRESSES, COUNT_WINDOW, CountService, LIVE_HOST, pageKind } from './count.service'
import { HOME_TITLE } from './display/display.component'
import { RulingFinderLinkComponent } from './ruling-finder/ruling-finder-link.component'
import { RulingFinderComponent } from './ruling-finder/ruling-finder.component'
import { RULINGS_PATH, isRulingsUrl, selectUrl } from './store/router'
import { RULES_PAGE, rulesPage, tryRulesPage } from './store/rules-page'
import { TranslatePipe } from './translate.pipe'
import { FakeAddressBar } from './view-address.fake'
import { ADDRESS_BAR, ViewAddressService } from './view-address.service'
import { LenientUrlSerializer, ViewUrlStrategy } from './view-url-strategy'
import { WORDS } from './words.directive'

// The rules question page is behind one flag, `RULES_PAGE` in store/rules-page.ts, which says
// whether the site has the page. These specs hold each door of the page in the app to that flag,
// both ways, whatever the flag says today:
//
// - the door to it in the band at the page's head, which is also the one thing that opens the page;
// - the page's dialog;
// - the page's address, with a question and without;
// - what the count is told.
//
// The fourth door, the page's file and its line of the sitemap, is the page tool's, and
// tools/card-pages/rules-page.test.mjs holds it. test/rules-page.test.mjs holds the flag to being
// one line that nothing a visitor does can change.

const WORD = 'zzyzxq'
const PINK = '?ask=pink%20power'

// The shell tells the address service when the cookie question is answered, and asks nothing else
// of it, so the specs that draw the shell hand it a stand-in, as app.component.spec.ts does: the
// service itself reads cookies, the router and Analytics, which those specs stand in for too.
const addressToldOnly = () => ({ provide: ViewAddressService, useValue: jasmine.createSpyObj('ViewAddressService', ['answered']) })

/** A page for the routes of the app's own table, in the place of the shell they name. */
@Component({ standalone: false, template: '' })
class PageComponent { }

/**
 * The search form as the shell needs it here, where the form is not under test: the shell asks it
 * whether the filters stand beside the list, and it holds what the shell hands it.
 */
@Component({ standalone: false, selector: 'app-search', template: '<ng-content></ng-content>' })
class SearchFormStandInComponent {
  readonly beside = signal(false)
}

describe('the rules question page behind its flag', () => {
  afterEach(() => {
    tryRulesPage()
    TestBed.inject(Title).setTitle(HOME_TITLE)
  })

  it('is there or not as the flag says, until a spec tries it the other way, and again after', () => {
    expect(rulesPage()).toBe(RULES_PAGE)
    tryRulesPage(!RULES_PAGE)
    expect(rulesPage()).toBe(!RULES_PAGE)
    tryRulesPage()
    expect(rulesPage()).toBe(RULES_PAGE)
  })

  for (const on of [false, true]) {
    describe(on ? 'with the page' : 'without the page', () => {
      beforeEach(() => tryRulesPage(on))

      // ---- the door in the band ----

      /** The shell, drawn with its own template and with the band, which holds the doors; the other parts it names are not built. */
      function shell(path = ''): HTMLElement {
        const analytics = jasmine.createSpyObj('AnalyticsService', ['start'])
        Object.defineProperty(analytics, 'consent', { get: () => 'denied' })
        TestBed.configureTestingModule({
          imports: [RouterTestingModule],
          declarations: [AppComponent, BandComponent, SearchFormStandInComponent, ...WORDS],
          providers: [
            { provide: CookiesService, useValue: jasmine.createSpyObj('CookiesService', { getCookie: '', setCookie: undefined }) },
            { provide: AnalyticsService, useValue: analytics },
            addressToldOnly(),
            {
              provide: CountService,
              useValue: jasmine.createSpyObj('CountService', ['visit', 'page', 'drawn', 'met', 'listShows'],
                { countsVisits: false, countsViews: false }),
            },
            provideMockStore({ initialState: { app: { translatedContent: {} } } }),
            TranslatePipe,
          ],
          schemas: [NO_ERRORS_SCHEMA],
        })
        TestBed.inject(Location).go(path)
        const fixture = TestBed.createComponent(AppComponent)
        fixture.detectChanges()
        return fixture.nativeElement
      }

      const doors = on
        ? 'draws the door to it in the band, after the door to the cards and before the puzzle\'s'
        : 'draws no door to it in the band: the doors to the cards and to the puzzle share the band, with no gap for a third'
      it(doors, () => {
        const el = shell()
        const band: HTMLElement = el.querySelector('app-site-band nav.doors')
        const row = Array.from(band.children) as HTMLElement[]

        expect(row.map(door => door.tagName.toLowerCase()))
          .toEqual(on ? ['a', 'app-ruling-finder-link', 'app-daily-link'] : ['a', 'app-daily-link'])
        expect(row[0].textContent).toBe('Cards')
        expect(el.querySelectorAll('app-ruling-finder-link').length).toBe(on ? 1 : 0)
        // The doors fill the band's row between them, each beginning where the one before ends:
        // no room is kept for a door that is not there.
        const boxes = row.map(door => door.getBoundingClientRect())
        const style = getComputedStyle(band)
        const [left, right] = [band.getBoundingClientRect().left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
          band.getBoundingClientRect().right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight)]
        expect(right - left).toBeGreaterThan(100)
        expect(boxes[0].left).toBeCloseTo(left, 0)
        expect(boxes[boxes.length - 1].right).toBeCloseTo(right, 0)
        for (const [at, box] of boxes.entries()) {
          expect(box.width).withContext(`door ${at}`).toBeGreaterThan(44)
          if (at > 0) {
            expect(box.left).withContext(`door ${at}`).toBeCloseTo(boxes[at - 1].right, 0)
          }
        }
        // The band is the first thing of the page, above the search form, and the form holds the list.
        expect(Array.from(el.children, child => child.tagName.toLowerCase()).slice(0, 2)).toEqual(['app-site-band', 'app-search'])
        expect(el.querySelector('app-search > app-display')).not.toBeNull()
      })

      it(`${on ? 'draws the door' : 'draws no door'} on the address the page had, too`, () => {
        const el = shell(`/${RULINGS_PATH}${PINK}`)

        expect(el.querySelectorAll('app-ruling-finder-link').length).toBe(on ? 1 : 0)
        expect(el.querySelectorAll('app-site-band nav.doors > app-daily-link').length).toBe(1)
        expect(el.querySelectorAll('app-daily-link').length).toBe(1)
      })

      // ---- the dialog ----

      /**
       * The link's component, which opens the page's dialog, made at the router's address `url` with
       * the query string `search`: the store hears where the router is, the address service that
       * the navigation has ended, as in the component's own spec. Answers the dialogs it opened.
       */
      function linkAt(url: string, search = '') {
        const url$ = new BehaviorSubject<string>(undefined)
        const routerEvents = new Subject<unknown>()
        const opened: { data: unknown }[] = []
        let navigations = 0
        TestBed.configureTestingModule({
          providers: [
            { provide: Store, useValue: { select: (s: unknown) => s === selectUrl ? url$ : of(undefined) } },
            { provide: Router, useValue: { navigate: jasmine.createSpy('navigate'), events: routerEvents } },
            { provide: ADDRESS_BAR, useValue: new FakeAddressBar(search) },
            { provide: CookiesService, useValue: { getCookie: () => '', hasConsent: () => false } },
            { provide: AnalyticsService, useValue: jasmine.createSpyObj('AnalyticsService', ['pageAddress', 'cameFromView']) },
            { provide: Dialog, useValue: {
              afterAllClosed: of(undefined),
              open: (component: unknown, config: { data: unknown }) => {
                expect(component).toBe(RulingFinderComponent)
                opened.push({ data: config.data })
                const componentInstance = { showQuestion: () => { }, place: (): null => null }
                return { closed: new Subject<void>(), close: () => { }, componentInstance }
              },
            } },
          ],
        })
        TestBed.inject(ViewAddressService)
        const arrive = (to: string) => {
          url$.next(to)
          routerEvents.next(new NavigationEnd(++navigations, to, to))
        }
        TestBed.runInInjectionContext(() => new RulingFinderLinkComponent())
        arrive(url)
        return { opened, arrive }
      }

      it(`${on ? 'opens' : 'never opens'} its dialog on the page's address`, () => {
        const { opened, arrive } = linkAt(`/${RULINGS_PATH}`)

        expect(opened.length).toBe(on ? 1 : 0)
        arrive('/')
        arrive(`/${RULINGS_PATH}`)
        expect(opened.length).toBe(on ? 2 : 0)
      })

      it(`${on ? 'opens' : 'never opens'} its dialog on an address that asks a question`, () => {
        const { opened } = linkAt(`/${RULINGS_PATH}`, PINK)

        expect(opened).toEqual(on ? [{ data: { question: 'pink power' } }] : [])
      })

      // ---- the address ----

      it(on ? 'is what the app takes its address for' : 'is what the app takes no address for', () => {
        for (const url of [`/${RULINGS_PATH}`, `/${RULINGS_PATH}?utm_source=${WORD}`, `/${RULINGS_PATH}#top`])
          expect(isRulingsUrl(url)).withContext(url).toBe(on)
        for (const url of ['/', '/card/182', '/birdle', `/${RULINGS_PATH}book`, `/${RULINGS_PATH}/more`, undefined, null])
          expect(isRulingsUrl(url)).withContext(String(url)).toBeFalse()
      })

      /**
       * The router with the app's own table of routes, as a page that is opened at `address`: the
       * first navigation is the one a browser's load starts, in place of the entry that is there.
       */
      async function routerAt(address: string) {
        const table = routes.map(route => route.component ? { ...route, component: PageComponent } : route)
        TestBed.configureTestingModule({
          imports: [RouterTestingModule.withRoutes(table)],
          declarations: [PageComponent],
          providers: [
            // As in the app: the router does not see the view or the question, and writes neither.
            { provide: UrlHandlingStrategy, useClass: ViewUrlStrategy },
            { provide: UrlSerializer, useClass: LenientUrlSerializer },
          ],
        })
        const location = TestBed.inject(Location) as SpyLocation
        const router = TestBed.inject(Router)
        const settled = () => firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)))
        location.setInitialPath(address)
        const first = settled()
        router.initialNavigation()
        await first
        /** The route the router is at, as the table names it, or nothing for the list. */
        const route = () => router.routerState.snapshot.root.firstChild?.routeConfig?.path ?? ''
        return { router, location, settled, route }
      }

      for (const [what, address, list] of [
        ['', `/${RULINGS_PATH}`, '/'],
        [' with a question', `/${RULINGS_PATH}${PINK}`, '/'],
        [' with something else in it', `/${RULINGS_PATH}?utm_source=${WORD}`, `/?utm_source=${WORD}`],
      ])
        it(`a page opened at its address${what} is ${on ? 'the page' : 'the list, whose address takes that entry\'s place'}`, async () => {
          const { router, location, route } = await routerAt(address)

          // The router's own address has nothing of the question either way: that is not its to know.
          const own = on ? address.replace(PINK, '') : list

          expect(route()).toBe(on ? RULINGS_PATH : '')
          expect(router.url).toBe(own)
          // The router writes its address over the entry the page was opened on, and adds none. Without
          // the page that is the list's address, so Back does not come by here again.
          expect(location.urlChanges).toEqual(own === address ? [] : [`replace: ${own}`])
        })

      it(`Back or Forward to an entry of its address is ${on ? 'the page' : 'the list, whose address takes its place'}`, async () => {
        const { router, location, settled, route } = await routerAt('/card/182')
        expect(route()).toBe('card/:id')

        const there = settled()
        location.simulateUrlPop(`/${RULINGS_PATH}`)
        await there

        expect(route()).toBe(on ? RULINGS_PATH : '')
        expect(router.url).toBe(on ? `/${RULINGS_PATH}` : '/')
        expect(location.urlChanges.at(-1)).toBe(on ? `replace: /${RULINGS_PATH}` : 'replace: /')
      })

      it(`a link inside the app to its address ${on ? 'opens the page' : 'opens the list'}`, async () => {
        const { router, route } = await routerAt('/')

        await router.navigateByUrl(`/${RULINGS_PATH}`)

        expect(route()).toBe(on ? RULINGS_PATH : '')
        expect(router.url).toBe(on ? `/${RULINGS_PATH}` : '/')
      })

      it('leaves every other address of the table as it is', async () => {
        const { router, route } = await routerAt('/card/182')
        expect([route(), router.url]).toEqual(['card/:id', '/card/182'])

        await router.navigateByUrl('/birdle')
        expect([route(), router.url]).toEqual(['birdle', '/birdle'])
        await router.navigateByUrl('/')
        expect([route(), router.url]).toEqual(['', '/'])
      })

      // ---- a question in the address ----

      /** The address service over a fake address bar that holds `search`, and a router that says where it arrived. */
      function addressAt(search: string) {
        const bar = new FakeAddressBar(search)
        const routerEvents = new Subject<unknown>()
        let navigations = 0
        TestBed.configureTestingModule({
          providers: [
            { provide: ADDRESS_BAR, useValue: bar },
            { provide: CookiesService, useValue: { getCookie: () => '', hasConsent: () => false } },
            { provide: AnalyticsService, useValue: jasmine.createSpyObj('AnalyticsService', ['pageAddress', 'cameFromView']) },
            { provide: Router, useValue: { events: routerEvents } },
          ],
        })
        const address = TestBed.inject(ViewAddressService)
        /** The router was asked for `from` and has arrived at `to`: it has written its own address over the entry that was there. */
        const arrive = (from: string, to = from) => {
          bar.routerWrites('', 'replace')
          routerEvents.next(new NavigationEnd(++navigations, from, to))
        }
        return { bar, address, arrive }
      }

      it(`a question in the address ${on ? 'stays there, on the page' : 'is taken out once the router has arrived at the list'}`, () => {
        const { bar, address, arrive } = addressAt(`${PINK}&find=heron`)
        expect(address.question).toBe('pink power')

        // The page's own address with the page, the list's without it (the route above).
        arrive(`/${RULINGS_PATH}`, on ? `/${RULINGS_PATH}` : '/')

        expect(address.question).toBe(on ? 'pink power' : '')
        // One entry either way. The view beside the question is the list's and stays.
        expect(bar.entries).toEqual([on ? `${PINK}&find=heron` : '?find=heron'])
      })

      it(`a question ${on ? 'is kept' : 'is not kept'} where the router stays at the page's address`, () => {
        const { bar, address, arrive } = addressAt(PINK)

        arrive(`/${RULINGS_PATH}`)
        expect(bar.entries).toEqual([on ? PINK : ''])

        address.ask('brown power')
        expect(bar.entries).toEqual([on ? '?ask=brown%20power' : ''])
      })

      // ---- the count ----

      it(`the count ${on ? 'has a word for the page' : 'takes the page\'s address for the list'}`, () => {
        for (const url of [`/${RULINGS_PATH}`, `/${RULINGS_PATH}?ask=${WORD}`, `/${RULINGS_PATH}#${WORD}`])
          expect(pageKind(url)).withContext(url).toBe(on ? 'rulings' : 'list')
        expect(['/', '/card/182', '/birdle'].map(pageKind)).toEqual(['list', 'card', 'birdle'])
      })

      it(`the shell tells the count ${on ? 'of the page' : 'nothing of the page'}, started at its address and on the way`, async () => {
        const count = jasmine.createSpyObj('CountService', ['visit', 'page', 'drawn', 'met', 'listShows'],
          { countsVisits: true, countsViews: true })
        const analytics = jasmine.createSpyObj('AnalyticsService', ['start'])
        Object.defineProperty(analytics, 'consent', { get: () => 'denied' })
        TestBed.configureTestingModule({
          imports: [RouterTestingModule],
          declarations: [AppComponent, SearchFormStandInComponent],
          providers: [
            { provide: CookiesService, useValue: jasmine.createSpyObj('CookiesService', { getCookie: '', setCookie: undefined }) },
            { provide: AnalyticsService, useValue: analytics },
            addressToldOnly(),
            { provide: CountService, useValue: count },
            { provide: TranslatePipe, useValue: { transform: (text: string) => text } },
          ],
          schemas: [NO_ERRORS_SCHEMA],
        })
        TestBed.inject(Location).go(`/${RULINGS_PATH}?ask=${WORD}`)
        const router = TestBed.inject(Router)
        // The app's own table: its routes name the shell, which is what is drawn here.
        router.resetConfig(routes)
        TestBed.createComponent(AppComponent).detectChanges()

        for (const url of [`/${RULINGS_PATH}`, '/card/182', `/${RULINGS_PATH}`, '/card/5'])
          await router.navigateByUrl(url)

        expect(count.visit.calls.allArgs()).toEqual([[on ? 'rulings' : 'list']])
        expect(count.page.calls.allArgs().map(([kind]) => kind))
          .toEqual(on ? ['rulings', 'card', 'rulings', 'card'] : ['list', 'card', 'list', 'card'])
        // The screen that is drawn, which the count is told beside the page: at the start and on
        // the way, the page's own only while the site has it, and of the address a card's number
        // and nothing else, so nothing of a question.
        const page = on ? 'rulings' : 'list'
        expect(count.drawn.calls.allArgs())
          .toEqual([[page, undefined], [page, undefined], ['card', 182], [page, undefined], ['card', 5]])
      })

      it(`the count ${on ? 'sends the page\'s name' : 'never sends the page\'s name'}, with a views address set`, () => {
        const sent: string[] = []
        const window = {
          location: { hostname: LIVE_HOST, origin: `https://${LIVE_HOST}` },
          document: { referrer: '', visibilityState: 'visible', addEventListener: () => { }, removeEventListener: () => { } },
          navigator: { webdriver: false },
          fetch: (url: string) => {
            sent.push(new URL(url).searchParams.get('p'))
            return Promise.resolve(new Response(null))
          },
          performance: { now: () => 1000 },
          // More than four requests in a second wait for their turn; this spec sends four.
          setTimeout: () => 0,
        } as unknown as Window
        Object.defineProperty(window, 'parent', { value: window })
        TestBed.configureTestingModule({
          providers: [
            { provide: COUNT_WINDOW, useValue: window },
            // Stand-ins: no request leaves a spec, `fetch` is the stand-in browser's.
            {
              provide: COUNT_ADDRESSES,
              useValue: { visits: 'https://visits.count.invalid/count', views: 'https://views.count.invalid/count' },
            },
          ],
        })
        const count = TestBed.inject(CountService)

        // A visit that starts at the page's address, a card from there, and the address again.
        count.visit(pageKind(`/${RULINGS_PATH}?ask=${WORD}`))
        count.page(pageKind(`/${RULINGS_PATH}`))
        count.page(pageKind('/card/182'))
        count.page(pageKind(`/${RULINGS_PATH}`))

        expect(sent).toEqual(['/', on ? 'wingsearch-view-rulings' : 'wingsearch-view-list', 'wingsearch-view-card'])
        expect(sent.some(name => name.includes('rulings'))).toBe(on)
      })

      const screen = on
        ? 'says the page\'s screen by its name for the address the page has'
        : 'says the list\'s screen, never the page\'s, for the address the page had'
      it(`the count ${screen}`, () => {
        const sent: string[] = []
        const window = {
          location: { hostname: LIVE_HOST, origin: `https://${LIVE_HOST}` },
          document: { referrer: '', visibilityState: 'visible', addEventListener: () => { }, removeEventListener: () => { } },
          navigator: { webdriver: false },
          fetch: (url: string) => {
            sent.push(new URL(url).searchParams.get('p'))
            return Promise.resolve(new Response(null))
          },
          performance: { now: () => 1000 },
          // A screen's name leaves in the task after the one that brought it: this spec runs that task itself.
          setTimeout: (run: () => void) => {
            run()
            return 0
          },
        } as unknown as Window
        Object.defineProperty(window, 'parent', { value: window })
        TestBed.configureTestingModule({
          providers: [
            { provide: COUNT_WINDOW, useValue: window },
            // A stand-in: no request leaves a spec, `fetch` is the stand-in browser's. No views address:
            // a screen's name goes to the visits address.
            { provide: COUNT_ADDRESSES, useValue: { visits: 'https://visits.count.invalid/count', views: '' } },
          ],
        })
        const count = TestBed.inject(CountService)

        // A visit that starts at the page's address with a question, and the address again on the way.
        const opened = `/${RULINGS_PATH}?ask=${WORD}`
        count.visit(pageKind(opened))
        count.drawn(pageKind(opened), cardNumber(opened))
        count.drawn(pageKind(`/${RULINGS_PATH}`), cardNumber(`/${RULINGS_PATH}`))

        expect(sent).toEqual(['/', on ? 'view-rulings' : 'view-list'])
        expect(sent.some(name => name.includes('rulings'))).toBe(on)
        expect(sent.join(' ')).not.toContain(WORD)
      })
    })
  }
})
