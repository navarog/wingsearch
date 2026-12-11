import { TestBed } from '@angular/core/testing'
import { Dialog } from '@angular/cdk/dialog'
import { Title } from '@angular/platform-browser'
import { NavigationEnd, NavigationSkipped, Router } from '@angular/router'
import { Store } from '@ngrx/store'
import { BehaviorSubject, Subject, of } from 'rxjs'
import { RulingFinderLinkComponent } from './ruling-finder-link.component'
import { RulingFinderComponent, RulingFinderPlace } from './ruling-finder.component'
import { AnalyticsService } from '../analytics.service'
import { CookiesService } from '../cookies.service'
import { HOME_TITLE } from '../display/display.component'
import { selectUrl } from '../store/router'
import { tryRulesPage } from '../store/rules-page'
import { FakeAddressBar } from '../view-address.fake'
import { ADDRESS_BAR, ViewAddressService } from '../view-address.service'

// The rules question's dialog is open exactly while the address is the rules question page, with the
// question the address asks. The address has two keepers: the router knows the page and nothing of
// the question, and ViewAddressService keeps the question. These specs drive both as a browser
// does (the store hears where the router is, the service hears when the navigation has ended), with
// the real service over a fake address bar and the dialog stubbed.
describe('RulingFinderLinkComponent', () => {
  let url$: BehaviorSubject<string>
  let routerEvents: Subject<unknown>
  let bar: FakeAddressBar
  let address: ViewAddressService
  // The router's address of every history entry, beside the query strings the bar keeps.
  let paths: string[]
  let navigations: number
  let allClosed$: Subject<void> | null
  let opened: {
    config: any, closed: Subject<void>, close: jasmine.Spy, componentInstance: { showQuestion: jasmine.Spy, place: jasmine.Spy }
  }[]
  let navigate: jasmine.Spy
  let title: Title

  const PINK = '?ask=pink%20power'
  const BROWN = '?ask=brown%20power'

  /** The router is at `url`: the store hears of it first, the address service once the navigation has ended. */
  const arrive = (url: string) => {
    url$.next(url)
    routerEvents.next(new NavigationEnd(++navigations, url, url))
  }

  /** The router goes to `url`, with an entry of its own: an address without a question. */
  const go = (url: string) => {
    paths = [...paths.slice(0, bar.index + 1), url]
    bar.routerWrites('')
    arrive(url)
  }

  /** Back: the service reads the entry, then the router follows and writes its own address over it. */
  const back = () => {
    bar.back()
    bar.routerWrites('', 'replace')
    arrive(paths[bar.index])
  }

  /** The page is opened at the router's address `url`, with the query string `search`. */
  function start(url = '/', search = '') {
    url$ = new BehaviorSubject<string>(undefined)
    routerEvents = new Subject()
    bar = new FakeAddressBar(search)
    paths = [url]
    navigations = 0
    opened = []
    navigate = jasmine.createSpy('navigate')
    const analytics = jasmine.createSpyObj('AnalyticsService', ['pageAddress', 'cameFromView'])
    TestBed.configureTestingModule({
      providers: [
        { provide: Store, useValue: { select: (s: unknown) => s === selectUrl ? url$ : of(undefined) } },
        { provide: Router, useValue: { navigate, events: routerEvents } },
        { provide: ADDRESS_BAR, useValue: bar },
        { provide: CookiesService, useValue: { getCookie: () => '', hasConsent: () => false } },
        { provide: AnalyticsService, useValue: analytics },
        { provide: Dialog, useValue: {
          get afterAllClosed() { return allClosed$ || of(undefined) },
          open: (component: unknown, config: any) => {
            expect(component).toBe(RulingFinderComponent)
            // Where the reader is in a dialog that was only opened: at the top, on no link.
            const place: RulingFinderPlace = { question: config.data.question, top: 0, link: -1, expanded: [] }
            const ref = {
              config, closed: new Subject<void>(), close: null,
              componentInstance: { showQuestion: jasmine.createSpy(), place: jasmine.createSpy('place').and.returnValue(place) },
            }
            // The CDK closes at once, and tells whoever listens.
            ref.close = jasmine.createSpy('close').and.callFake(() => ref.closed.next())
            opened.push(ref)
            return ref
          },
        } },
      ]
    })
    title = TestBed.inject(Title)
    address = TestBed.inject(ViewAddressService)
    const component = TestBed.runInInjectionContext(() => new RulingFinderLinkComponent())
    arrive(url)
    return component
  }

  beforeEach(() => allClosed$ = null)
  afterEach(() => title.setTitle(HOME_TITLE))
  // These are about the site that has the page (store/rules-page.ts). What the site does without it
  // is in rules-page.spec.ts: the dialog then never opens.
  beforeEach(() => tryRulesPage(true))
  afterEach(() => tryRulesPage())

  it('links to the rules question page', () => {
    expect(start().path).toBe('/rulings')
  })

  it('opens nothing on any other page', () => {
    start()
    go('/card/182')

    expect(opened.length).toBe(0)
  })

  // The link is a door of the band at the page's head, and its template says of it what the band
  // says of its own door: that it is the door of the page a visitor is on.
  it('says that it leads to the page a visitor is on exactly while the address is the rules question page', () => {
    const link = start()
    expect(link.onPage()).toBe(false)

    go('/rulings')
    expect(link.onPage()).toBe(true)

    go('/card/182')
    expect(link.onPage()).toBe(false)

    back()
    expect(link.onPage()).toBe(true)

    go('/')
    expect(link.onPage()).toBe(false)
  })

  it('says so from the start on a page that is opened at the rules question page\'s address', () => {
    expect(start('/rulings', PINK).onPage()).toBe(true)
  })

  it('opens the dialog when the address becomes the rules question page, with the cursor in the box', () => {
    start()
    go('/rulings')

    expect(opened.length).toBe(1)
    expect(opened[0].config.data).toEqual({ question: '' })
    expect(opened[0].config.autoFocus).toBe('input')
    expect(opened[0].config.ariaLabelledBy).toBe('ruling-finder-title')
    expect(opened[0].config.closeOnNavigation).toBeFalse()
  })

  it('opens a shared link on its question, with the focus on the dialog and not in the box', () => {
    start('/rulings', '?ask=Can%20the%20Bronzed%20Cowbird%20hold%20any%20eggs%3F')

    expect(opened.length).toBe(1)
    expect(opened[0].config.data).toEqual({ question: 'Can the Bronzed Cowbird hold any eggs?' })
    expect(opened[0].config.autoFocus).toBe('dialog')
    // The address is as the link wrote it.
    expect(bar.entries).toEqual(['?ask=Can%20the%20Bronzed%20Cowbird%20hold%20any%20eggs%3F'])
  })

  // The router's address of the page never holds the question (ViewUrlStrategy), and the old name
  // is nobody's: `q` is what Google's tag reads from the address bar as a site search.
  it('does not take a question from `q`', () => {
    start('/rulings', '?q=pink%20power')

    expect(opened[0].config.data).toEqual({ question: '' })
  })

  // Two entries of the page that differ only in the question. The page writes a question in place of
  // its entry, so it never leaves two behind; should the history hold them all the same, the router
  // sees no move between them, and the address service is what says the question is another.
  it('hands a changed question to the open dialog instead of opening another', () => {
    start('/rulings', PINK)
    bar.routerWrites(PINK)
    address.ask('brown power')
    expect(bar.entries).toEqual([PINK, BROWN])

    bar.back()
    routerEvents.next(new NavigationSkipped(++navigations, '/rulings', ''))

    expect(opened.length).toBe(1)
    expect(opened[0].componentInstance.showQuestion).toHaveBeenCalledOnceWith('pink power')
  })

  it('closes the dialog when the address moves on, and goes nowhere itself', () => {
    start('/rulings', PINK)
    go('/')

    expect(opened[0].close).toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('leaves the page when the person closes the dialog', () => {
    start('/rulings', PINK)
    opened[0].closed.next()

    expect(navigate).toHaveBeenCalledOnceWith(['/'])
  })

  it('opens again on the way Back from a card, with the question that entry carries', () => {
    start('/rulings', PINK)
    go('/card/182')
    expect(bar.search()).withContext('the card\'s entry holds no question').toBe('')
    back()

    expect(opened.length).toBe(2)
    expect(opened[1].config.data.question).toBe('pink power')
    expect(bar.entries).toEqual([PINK, ''])
  })

  // A result's card takes the dialog away, and Back or closing the card brings it back. The grid
  // keeps its scroll position and puts the focus back on the tile; this is the same for a result.
  it('hands the reader\'s place back when the same question comes back', () => {
    start('/rulings', PINK)
    const place: RulingFinderPlace = { question: 'pink power', top: 240, link: 3, expanded: [461] }
    opened[0].componentInstance.place.and.returnValue(place)
    go('/card/182')
    back()

    expect(opened[1].config.data).toEqual({ question: 'pink power', place })
    // Once: the next time round it is where the reader was in the second dialog.
    go('/card/182')
    back()
    expect(opened[2].config.data.place).toEqual({ question: 'pink power', top: 0, link: -1, expanded: [] })
  })

  // A card is left by a step back, by its cross and by Escape as by the browser's Back, and a card
  // that was reached from another card by one more. The entry they end at is the one the reader
  // left, with its question in it: no entry is added for the way back, and the one write is the
  // question put back over what the router wrote on that entry when it arrived.
  it('finds the question and the reader\'s place after two cards, each left by a step back, and adds no entry', () => {
    start('/rulings', PINK)
    const place: RulingFinderPlace = { question: 'pink power', top: 240, link: 3, expanded: [461] }
    opened[0].componentInstance.place.and.returnValue(place)
    go('/card/182')
    go('/card/1000')
    back()
    expect(opened.length).withContext('the card before is no question').toBe(1)
    back()

    expect(opened.length).toBe(2)
    expect(opened[1].config.data).toEqual({ question: 'pink power', place })
    expect(bar.entries).toEqual([PINK, '', ''])
    expect(bar.index).toBe(0)
    expect(bar.writes).toEqual([['replace', PINK]])
  })

  it('opens with an empty box from the list, whatever was asked before a card', () => {
    start('/rulings', PINK)
    go('/card/182')
    go('/')
    go('/rulings')

    expect(opened[1].config.data).toEqual({ question: '' })
    expect(bar.search()).toBe('')
  })

  it('starts at the top for another question', () => {
    start('/rulings', BROWN)
    go('/card/182')
    // From the card to the list, to the page anew, and another question is asked there.
    go('/')
    go('/rulings')
    address.ask('pink power')
    opened[1].componentInstance.place.and.returnValue({ question: 'pink power', top: 240, link: 3, expanded: [] })
    go('/card/1000')
    expect(bar.entries).toEqual([BROWN, '', '', PINK, ''])
    back()
    back()
    back()
    back()

    expect(opened.length).toBe(4)
    expect(opened[2].config.data.question).toBe('pink power')
    expect(opened[3].config.data).toEqual({ question: 'brown power' })
  })

  it('starts at the top after the person closed the page', () => {
    start('/rulings', PINK)
    opened[0].componentInstance.place.and.returnValue({ question: 'pink power', top: 240, link: 3, expanded: [] })
    opened[0].closed.next()
    go('/')
    back()

    expect(opened[0].componentInstance.place).not.toHaveBeenCalled()
    expect(opened[1].config.data).toEqual({ question: 'pink power' })
  })

  // Back from a card: the card's dialog is still closing and still holds the page.
  it('waits for a card\'s dialog to be gone before it opens', () => {
    allClosed$ = new Subject<void>()
    start('/rulings', PINK)
    expect(opened.length).toBe(0)

    allClosed$.next()
    expect(opened.length).toBe(1)
  })

  it('does not open after all when the address has moved on while it waited', () => {
    allClosed$ = new Subject<void>()
    start('/rulings', PINK)
    go('/')
    allClosed$.next()

    expect(opened.length).toBe(0)
  })

  // The page's own file is served with its own title (tools/card-pages).
  it('puts the home title back when the person leaves the page, and not before', () => {
    start('/rulings', PINK)
    title.setTitle('Rules questions – the closest Wingspan rulings | Wingsearch')

    address.ask('pink')
    arrive('/rulings')
    expect(title.getTitle()).toBe('Rules questions – the closest Wingspan rulings | Wingsearch')
    go('/')
    expect(title.getTitle()).toBe(HOME_TITLE)
  })

  it('leaves the title of a card\'s page alone', () => {
    start('/card/182')
    title.setTitle('Osprey – Wingspan bird card | Wingsearch')
    go('/')

    expect(title.getTitle()).toBe('Osprey – Wingspan bird card | Wingsearch')
  })
})
