import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Dialog } from '@angular/cdk/dialog'
import { RouterTestingModule } from '@angular/router/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { NEVER, of } from 'rxjs'
import { CountDirective } from '../count.directive'
import { CountService } from '../count.service'
import { DailyLinkComponent } from '../daily/daily-link.component'
import { RulingFinderLinkComponent } from '../ruling-finder/ruling-finder-link.component'
import { RULINGS_PATH } from '../store/router'
import { tryRulesPage } from '../store/rules-page'
import { TranslatePipe } from '../translate.pipe'
import { ViewAddressService } from '../view-address.service'
import { WORDS } from '../words.directive'
import { BAND_LOGO, BandComponent, SITE_NAME } from './band.component'
import { HeadForm } from './head-form'
import { headStandIns } from './head-form.fake'
import { DOORS_FROM, THIN_FROM } from './head-widths'

/**
 * Whether a part takes no key and is not said to a screen reader: `inert`, and `aria-hidden` with
 * it, which is what a reader of roles goes by. The two go together, or the answer is neither word.
 */
function kept(part: Element): boolean | string {
  const [inert, unsaid] = [part.hasAttribute('inert'), part.getAttribute('aria-hidden') === 'true']
  return inert === unsaid ? inert : `inert: ${inert}, aria-hidden: ${unsaid}`
}

// The band at the head of the page, the list's and Birdle's alike: the site's name with what the
// site is, which together are one link to the list, the logo's bird, and the doors to the parts of
// the site. The first door, "Cards", is the band's own; the others are handed in by the page's shell.

/** The page's shell around the band: it hands in two doors, as the shell hands in its own. */
@Component({
  standalone: false,
  template: `
    <app-site-band>
      <a class="handed-in" href="#rules">Rules</a>
      <a class="handed-in" href="#puzzle">Puzzle</a>
    </app-site-band>`,
})
class ShellComponent {}

/** The shell with the door to the rules question page as the site hands it in. */
@Component({
  standalone: false,
  template: '<app-site-band><app-ruling-finder-link></app-ruling-finder-link></app-site-band>',
})
class ShellWithRulesComponent {}

/** The shell as it draws the band above the list and above Birdle: it says which page it is, to the band and to Birdle's door. */
@Component({
  standalone: false,
  template: '<app-site-band [puzzle]="puzzle()"><app-daily-link [current]="puzzle()"></app-daily-link></app-site-band>',
})
class ShellWithPuzzleComponent {
  readonly puzzle = signal(false)
}

describe('BandComponent', () => {
  let fixture: ComponentFixture<unknown>
  let used: jasmine.Spy
  let scrollTo: jasmine.Spy
  let band: HTMLElement

  const rows = (translated: { [text: string]: string }) =>
    Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
  /** What the store holds: where the router is, the language and the rows its file has. */
  const state = (url = '/', language = 'en', translated: { [text: string]: string } = {}) =>
    ({ router: { state: { url }, navigationId: 1 }, app: { language, translatedContent: rows(translated) } })
  const show = (app: ReturnType<typeof state>) => {
    TestBed.inject(MockStore).setState(app)
    fixture.detectChanges()
  }
  const one = <T extends HTMLElement = HTMLElement>(selector: string) => band.querySelector(selector) as T
  const home = () => one<HTMLAnchorElement>('a.home')
  const cards = () => one<HTMLAnchorElement>('nav.doors > a.door')
  const mark = (element: Element) => [element.getAttribute('lang'), element.getAttribute('dir')]
  /** What the count was handed since the last look, call by call. */
  const handed = () => {
    const calls = used.calls.allArgs()
    used.calls.reset()
    return calls
  }

  type Shell = typeof ShellComponent | typeof ShellWithRulesComponent | typeof ShellWithPuzzleComponent

  /** The band, drawn by a shell at the router's address `url`. */
  function draw(url = '/', shell: Shell = ShellComponent) {
    used = jasmine.createSpy('used')
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, CountDirective],
      declarations: [BandComponent, ShellComponent, ShellWithRulesComponent, ShellWithPuzzleComponent, RulingFinderLinkComponent,
        DailyLinkComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: state(url) }),
        TranslatePipe,
        { provide: CountService, useValue: { used } },
        // What the door to the rules question page asks for: it opens that page, which is not under test here.
        { provide: ViewAddressService, useValue: { question: '', questionMoved: NEVER } },
        { provide: Dialog, useValue: {
          afterAllClosed: of(undefined),
          open: () => ({ closed: NEVER, close: () => {}, componentInstance: { showQuestion: () => {}, place: (): null => null } }),
        } },
      ],
      // The door to the rules question page draws a symbol and tells Analytics of a press: neither is built.
      schemas: [NO_ERRORS_SCHEMA],
    })
    // The page the specs run in stays where it is.
    scrollTo = spyOn(window, 'scrollTo')
    fixture = TestBed.createComponent(shell)
    fixture.detectChanges()
    band = (fixture.nativeElement as HTMLElement).querySelector('app-site-band')
  }

  afterEach(() => tryRulesPage())

  describe('the site\'s name', () => {
    beforeEach(() => draw())

    it('is drawn with what the site is, the two as one link to the list', () => {
      expect(SITE_NAME).toBe('Wingsearch')
      expect(Array.from(home().children, part => [part.className, part.textContent]))
        .toEqual([['wordmark', SITE_NAME], ['tagline', 'Unofficial fan site']])
      expect(home().getAttribute('href')).toBe('/')
      // One link, and no second one inside it or around it.
      expect(band.querySelectorAll('a.home').length).toBe(1)
      expect(home().querySelector('a')).toBeNull()
      expect(home().parentElement.closest('a')).toBeNull()
    })

    it('is named for a screen reader by the site\'s name, what the site is and where the link leads', () => {
      expect(home().getAttribute('aria-label')).toBe('Wingsearch, unofficial fan site: all cards')
    })

    it('stands in the page\'s header, before the logo\'s bird and the doors', () => {
      expect(band.firstElementChild.tagName).toBe('HEADER')
      expect(Array.from(one('.band-in').children, part => part.className)).toEqual(['home', 'mid'])
      expect(Array.from(one('.mid').children, part => part.className)).toEqual(['logobird', 'doors'])
      // The page's heading is the list's own, which says how many cards it holds: the band has none.
      expect(band.querySelector('h1, h2, h3')).toBeNull()
    })
  })

  describe('the logo\'s bird', () => {
    beforeEach(() => draw())

    it('is kept from a screen reader, which is told the site\'s name by the link beside it', () => {
      expect(one('.logobird').getAttribute('aria-hidden')).toBe('true')
      expect(one('.logobird').textContent).toBe('')
    })

    // The file the app's manifest names for the installed app's icon, at the one address it has
    // there: the band shows the part of it that holds the bird.
    it('is a background picture of the logo as the installed app has it, and no picture of its own', () => {
      expect(BAND_LOGO).toBe('assets/icons/pwa/512-maskable-perch.png')
      expect(one('.logobird > .bird').style.backgroundImage).toBe(`url("${BAND_LOGO}")`)
      expect(band.querySelector('img, picture, svg')).toBeNull()
    })
  })

  describe('the doors', () => {
    beforeEach(() => draw())

    it('are a navigation named "Parts of the site"', () => {
      expect(one('.doors').tagName).toBe('NAV')
      expect(one('.doors').getAttribute('aria-label')).toBe('Parts of the site')
      expect(band.querySelectorAll('nav').length).toBe(1)
    })

    it('begin with the door "Cards", which leads to the list and says that it is the page a visitor is on', () => {
      expect(one('.doors').firstElementChild).toBe(cards())
      expect(cards().textContent).toBe('Cards')
      expect(cards().getAttribute('href')).toBe('/')
      expect(cards().getAttribute('aria-current')).toBe('page')
    })

    it('draw what the page\'s shell hands in inside the navigation, after "Cards", in the shell\'s order', () => {
      expect(Array.from(one('.doors').children, door => door.textContent)).toEqual(['Cards', 'Rules', 'Puzzle'])
      expect(Array.from(one('.doors').children, door => door.className)).toEqual(['door', 'handed-in', 'handed-in'])
      // Nowhere else in the band, and nothing of it twice.
      expect(band.querySelectorAll('.handed-in').length).toBe(2)
    })
  })

  // The band is drawn on every page of the list's shell. The list, with whatever is searched for
  // and filtered, and a card over it are the cards' page; the rules question page is not.
  describe('the page a visitor is on', () => {
    it('is the cards\' at a card\'s address, and with a search in the address', () => {
      draw('/card/182')
      expect(cards().getAttribute('aria-current')).toBe('page')

      show(state('/?find=heron'))
      expect(cards().getAttribute('aria-current')).toBe('page')

      // Before the router has said where it is.
      show({ ...state(), router: undefined })
      expect(cards().getAttribute('aria-current')).toBe('page')
    })

    it('is not the cards\' on the rules question page: its own door says so, and only that one', () => {
      tryRulesPage(true)
      draw(`/${RULINGS_PATH}`, ShellWithRulesComponent)
      const rules = one('nav.doors > app-ruling-finder-link > a')

      expect(cards().hasAttribute('aria-current')).toBe(false)
      expect(rules.getAttribute('aria-current')).toBe('page')
      expect(band.querySelectorAll('[aria-current]').length).toBe(1)

      show(state('/'))
      expect(cards().getAttribute('aria-current')).toBe('page')
      expect(rules.hasAttribute('aria-current')).toBe(false)
      expect(band.querySelectorAll('[aria-current]').length).toBe(1)
    })

    // Without that page (store/rules-page.ts) its address is the list's.
    it('is the cards\' at the address the rules question page had, while the site has no such page', () => {
      tryRulesPage(false)
      draw(`/${RULINGS_PATH}?ask=pink%20power`)

      expect(cards().getAttribute('aria-current')).toBe('page')
    })
  })

  // The shell draws the one band above Birdle as above the list, and says which of the two the
  // page is. Above Birdle the door of the page a visitor is on is Birdle's, the band ends under
  // its doors, and the door "Cards" is the way back to the list: the count is told the name that
  // way always had.
  describe('above Birdle', () => {
    const birdle = () => one<HTMLAnchorElement>('nav.doors > app-daily-link > a')
    const press = () => new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })
    /** The shell says that the page is Birdle's, or the list's again. */
    const onPuzzle = (puzzle: boolean) => {
      (fixture.componentInstance as ShellWithPuzzleComponent).puzzle.set(puzzle)
      fixture.detectChanges()
    }

    beforeEach(() => draw('/', ShellWithPuzzleComponent))

    it('says that Birdle\'s door is the page a visitor is on, and that "Cards" is not: one door alone, on either page', () => {
      expect(cards().getAttribute('aria-current')).toBe('page')
      expect(birdle().hasAttribute('aria-current')).toBe(false)
      expect(band.querySelectorAll('[aria-current]').length).toBe(1)

      onPuzzle(true)
      expect(birdle().getAttribute('aria-current')).toBe('page')
      expect(cards().hasAttribute('aria-current')).toBe(false)
      expect(band.querySelectorAll('[aria-current]').length).toBe(1)

      onPuzzle(false)
      expect(cards().getAttribute('aria-current')).toBe('page')
      expect(birdle().hasAttribute('aria-current')).toBe(false)
    })

    it('goes by what the shell says and not by where the router is, which a page that opens on Birdle has not said yet', () => {
      show({ ...state(), router: undefined })
      onPuzzle(true)

      expect(birdle().getAttribute('aria-current')).toBe('page')
      expect(cards().hasAttribute('aria-current')).toBe(false)
    })

    it('is the same band with the same doors in the same order, which ends under its doors there and not above the list', () => {
      const header = one('header.band')
      const doors = () => Array.from(one('.doors').children, door => door.tagName.toLowerCase())
      expect(doors()).toEqual(['a', 'app-daily-link'])
      expect(header.classList.contains('ends')).toBe(false)

      onPuzzle(true)
      expect(one('header.band')).toBe(header)
      expect(doors()).toEqual(['a', 'app-daily-link'])
      expect(header.classList.contains('ends')).toBe(true)
      expect(cards().getAttribute('href')).toBe('/')
      expect(birdle().getAttribute('href')).toBe('/birdle')

      onPuzzle(false)
      expect(header.classList.contains('ends')).toBe(false)
    })

    it('hands the count the name of the way back to the list for "Cards", once, and the name of the door on the list', () => {
      onPuzzle(true)
      expect(handed()).toEqual([])

      cards().dispatchEvent(press())
      expect(handed()).toEqual([['birdle-to-list']])

      onPuzzle(false)
      expect(handed()).toEqual([])
      cards().dispatchEvent(press())
      expect(handed()).toEqual([['cards-link']])
    })

    it('hands the count the same name for the site\'s name and for Birdle\'s door on either page', () => {
      for (const puzzle of [true, false]) {
        onPuzzle(puzzle)
        home().dispatchEvent(press())
        expect(handed()).toEqual([['home-link']])
        birdle().dispatchEvent(press())
        expect(handed()).toEqual([['birdle-link']])
      }
    })

    // On Birdle the router is at the door's address already, so a press moves nothing in the
    // address: it brings the page to its top, as "Cards" does on the list. On the list the router
    // goes to the puzzle, and the page is not moved under the press.
    it('brings the page to its top when Birdle\'s door is pressed on Birdle, and not when it is pressed on the list', () => {
      const pressed = press()
      birdle().dispatchEvent(pressed)
      expect(scrollTo).not.toHaveBeenCalled()
      // The router follows the link: the browser loads no page for it.
      expect(pressed.defaultPrevented).toBe(true)

      onPuzzle(true)
      birdle().dispatchEvent(press())
      expect(scrollTo.calls.allArgs()).toEqual([[0, 0]])
    })

    it('says Birdle\'s name, what the puzzle is and "Play" in its door on either page', () => {
      for (const puzzle of [false, true]) {
        onPuzzle(puzzle)
        expect(birdle().textContent.replace(/\s+/g, ' ').trim()).toBe('Birdle Guess today\'s bird Play')
      }
    })
  })

  // On the list the router is at the list's address already, whatever is searched for, so a press
  // on either link moves nothing in the address: it brings the page to its top.
  // The band is the tall form of the head of the list's page (head-form.ts). In a window from
  // 1024px wide it draws the two lines the head's form goes by, and while the head is thin it
  // shows, says and gives a key to what the form leaves it: not its name, and not its bird and its
  // doors where the thin head has them. The window's width and the lines' watcher are the spec's.
  describe('the head\'s two forms', () => {
    let stand: ReturnType<typeof headStandIns>
    const head = () => TestBed.inject(HeadForm)
    const header = () => one('header.band')
    const lines = () => Array.from(band.querySelectorAll<HTMLElement>('.head-line'))
    const hidden = (selector: string) => getComputedStyle(one(selector)).visibility === 'hidden'
    /** The band above the list or above Birdle, in a window of a width. */
    function drawn(width: number, puzzle = false) {
      stand = headStandIns(width)
      draw('/', ShellWithPuzzleComponent)
      if (puzzle) {
        (fixture.componentInstance as ShellWithPuzzleComponent).puzzle.set(true)
        fixture.detectChanges()
      }
    }
    /**
     * The page is scrolled past both lines, or back above both, and what the band's stylesheet
     * moves for the change has come to its end. The first word of the watcher is where the page
     * stands as it opens.
     */
    const scrolled = async (down: boolean) => {
      const [lower, upper] = lines()
      stand.watcher().sees([lower, down], [upper, down])
      band.getAnimations({ subtree: true }).forEach(moving => moving.finish())
      await new Promise<void>(done => setTimeout(done))
    }

    afterEach(() => {
      fixture.destroy()
      stand.restore()
    })

    it('draws the two lines, before everything the band holds, and has them watched, above the list in a window from 1024px', () => {
      drawn(THIN_FROM)
      expect(lines().map(line => line.className)).toEqual(['head-line goes-thin', 'head-line goes-tall'])
      expect(Array.from(header().children, part => part.className.split(' ')[0])).toEqual(['head-line', 'head-line', 'band-in'])
      expect(stand.watcher().watched).toEqual(lines())
      expect(header().getAttribute('data-head')).toBe('tall')
      // Nothing is drawn of a line: it has no height.
      expect(lines().map(line => getComputedStyle(line).height)).toEqual(['0px', '0px'])
    })

    it('draws no line and watches nothing in a narrower window, and follows a window that changes its width', () => {
      drawn(THIN_FROM - 1)
      expect(lines()).toEqual([])
      expect(stand.watchers().filter(watcher => watcher.watched.length)).toEqual([])
      stand.becomes(THIN_FROM)
      fixture.detectChanges()
      expect(lines().length).toBe(2)
      expect(stand.watcher().watched).toEqual(lines())
      stand.becomes(THIN_FROM - 1)
      fixture.detectChanges()
      expect(lines()).toEqual([])
      expect(stand.watchers().filter(watcher => watcher.watched.length)).toEqual([])
    })

    it('draws no line above Birdle, whose page has no thin head, and is tall there whatever the head was above the list', async () => {
      drawn(DOORS_FROM)
      await scrolled(false)
      await scrolled(true)
      expect(header().getAttribute('data-head')).toBe('thin')
      ;(fixture.componentInstance as ShellWithPuzzleComponent).puzzle.set(true)
      fixture.detectChanges()
      expect(lines()).toEqual([])
      expect(header().getAttribute('data-head')).toBe('tall')
      expect(band.querySelectorAll('[inert]').length).toBe(0)
      expect([hidden('a.home'), hidden('.logobird'), hidden('nav.doors')]).toEqual([false, false, false])
      expect(head().phase()).toBe('tall')
      expect(stand.watchers().filter(watcher => watcher.watched.length)).toEqual([])
    })

    it('does not show, say or give a key to its name while the head is thin, and keeps its bird and doors where the thin head has none',
      async () => {
        drawn(THIN_FROM)
        await scrolled(false)
        expect([kept(home()), hidden('a.home')]).toEqual([false, false])
        await scrolled(true)
        expect(header().getAttribute('data-head')).toBe('thin')
        expect([kept(home()), hidden('a.home'), hidden('.wordmark')]).toEqual([true, true, true])
        // The bird and the doors are the band's own in this window: shown, said and given a key as at the top.
        expect(header().classList).not.toContain('flies')
        expect([kept(one('.mid')), hidden('.logobird'), hidden('nav.doors'), getComputedStyle(one('nav.doors')).opacity])
          .toEqual([false, false, false, '1'])
        await scrolled(false)
        expect(header().getAttribute('data-head')).toBe('tall')
        expect([kept(home()), hidden('a.home'), hidden('.wordmark')]).toEqual([false, false, false])
      })

    it('does not show, say or give a key to its bird and its doors either, while the head is thin and the thin head has them', async () => {
      drawn(DOORS_FROM)
      // The thin head has its doors in the search row.
      head().join('doors', { root: document.createElement('div'), draw: () => {} })
      fixture.detectChanges()
      await scrolled(false)
      expect(header().classList).toContain('flies')
      expect([kept(one('.mid')), hidden('.logobird'), hidden('nav.doors')]).toEqual([false, false, false])
      await scrolled(true)
      expect([kept(home()), kept(one('.mid'))]).toEqual([true, true])
      expect([hidden('a.home'), hidden('.logobird'), hidden('nav.doors'), hidden('nav.doors > a.door')]).toEqual([true, true, true, true])
      await scrolled(false)
      expect(band.querySelectorAll('[inert]').length).toBe(0)
      expect([hidden('a.home'), hidden('.logobird'), hidden('nav.doors')]).toEqual([false, false, false])
    })

    it('draws the form in the same call that changes it, and lets go of the watcher when it leaves the page', async () => {
      drawn(THIN_FROM)
      await scrolled(false)
      const watcher = stand.watcher()
      const [lower, upper] = lines()
      watcher.sees([lower, true], [upper, true])
      // On its way, or there already where the stylesheet has nothing to move in this window.
      expect(['thinning', 'thin']).toContain(header().getAttribute('data-head'))
      expect(kept(home())).toBe(true)
      fixture.destroy()
      expect(watcher.watched).toEqual([])
      expect(head().phase()).toBe('tall')
    })
  })

  describe('a press on a link to the list', () => {
    beforeEach(() => draw())

    for (const [link, name] of [['a.home', 'home-link'], ['nav.doors > a.door', 'cards-link']]) {
      it(`hands the count the link's own name (${name}) and brings the page to its top`, () => {
        expect(handed()).toEqual([])
        const press = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })

        one(link).dispatchEvent(press)

        expect(handed()).toEqual([[name]])
        expect(scrollTo.calls.allArgs()).toEqual([[0, 0]])
        // The router follows the link: the browser loads no page for it.
        expect(press.defaultPrevented).toBe(true)
      })
    }

    it('hands the count nothing while the band is drawn, and nothing for a door that the shell handed in', () => {
      one('.handed-in').addEventListener('click', press => press.preventDefault())
      one('.handed-in').click()

      expect(handed()).toEqual([])
      expect(scrollTo).not.toHaveBeenCalled()
    })
  })

  // The site's name is a name. The other words are rows of the translators' sheet: the language's
  // where it has them, and English, which says that it is English, where it has not.
  describe('in another language', () => {
    const GERMAN = {
      'Unofficial fan site': 'Inoffizielle Fanseite',
      Cards: 'Karten',
      'Parts of the site': 'Teile der Seite',
      'Wingsearch, unofficial fan site: all cards': 'Wingsearch, inoffizielle Fanseite: alle Karten',
    }

    beforeEach(() => draw())

    it('marks nothing as English on the English site', () => {
      expect(band.querySelectorAll('[lang], [dir]').length).toBe(0)
    })

    it('says its words in the language where it has them, and marks nothing then', () => {
      show(state('/', 'de', GERMAN))

      expect(one('.wordmark').textContent).toBe('Wingsearch')
      expect(one('.tagline').textContent).toBe('Inoffizielle Fanseite')
      expect(cards().textContent).toBe('Karten')
      expect(one('.doors').getAttribute('aria-label')).toBe('Teile der Seite')
      expect(home().getAttribute('aria-label')).toBe('Wingsearch, inoffizielle Fanseite: alle Karten')
      expect(band.querySelectorAll('[lang], [dir]').length).toBe(0)
    })

    it('says in English what the language lacks, and that it is English, each text for itself', () => {
      show(state('/', 'de', { Cards: 'Karten' }))

      expect(one('.tagline').textContent).toBe('Unofficial fan site')
      expect(mark(one('.tagline'))).toEqual(['en', 'ltr'])
      expect(cards().textContent).toBe('Karten')
      expect(mark(cards())).toEqual([null, null])
      // The name is the same in every language, and says nothing of one.
      expect(mark(one('.wordmark'))).toEqual([null, null])

      show(state('/', 'de', { 'Unofficial fan site': 'Inoffizielle Fanseite' }))
      expect(mark(one('.tagline'))).toEqual([null, null])
      expect(cards().textContent).toBe('Cards')
      expect(mark(cards())).toEqual(['en', 'ltr'])
    })

    // A name of an element that holds texts of its own cannot say a language: that would be the
    // language of everything inside it. So the link's name and the navigation's are said in
    // English without a mark, as such names are everywhere on the site.
    it('says the names of the link and of the navigation in English without a mark where the language lacks them', () => {
      show(state('/', 'de', {}))

      expect(home().getAttribute('aria-label')).toBe('Wingsearch, unofficial fan site: all cards')
      expect(mark(home())).toEqual([null, null])
      expect(one('.doors').getAttribute('aria-label')).toBe('Parts of the site')
      expect(mark(one('.doors'))).toEqual([null, null])
    })

    it('follows a language file that arrives after the band is drawn, and English again after it', () => {
      show(state('/', 'de', {}))
      expect(one('.tagline').textContent).toBe('Unofficial fan site')

      show(state('/', 'de', GERMAN))
      expect(one('.tagline').textContent).toBe('Inoffizielle Fanseite')
      expect(cards().textContent).toBe('Karten')

      show(state())
      expect(one('.tagline').textContent).toBe('Unofficial fan site')
      expect(cards().textContent).toBe('Cards')
      expect(band.querySelectorAll('[lang], [dir]').length).toBe(0)
    })
  })
})
