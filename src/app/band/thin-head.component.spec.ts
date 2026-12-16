import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { RouterTestingModule } from '@angular/router/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CountDirective } from '../count.directive'
import { CountService } from '../count.service'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { BAND_LOGO, SITE_NAME } from './band.component'
import { HeadForm } from './head-form'
import { headStandIns } from './head-form.fake'
import { DOORS_FROM, THIN_FROM } from './head-widths'
import { ThinHeadComponent } from './thin-head.component'

/**
 * Whether a part takes no key and is not said to a screen reader: `inert`, and `aria-hidden` with
 * it, which is what a reader of roles goes by. The two go together, or the answer is neither word.
 */
function kept(part: Element): boolean | string {
  const [inert, unsaid] = [part.hasAttribute('inert'), part.getAttribute('aria-hidden') === 'true']
  return inert === unsaid ? inert : `inert: ${inert}, aria-hidden: ${unsaid}`
}

// The head's thin form: the twins of the band's name, bird and doors, which the search row holds.
// Drawn here by a stand-in for the row, with the window's width and the watcher of the head's two
// lines in the spec's hands.

/** The search row as the page's shell fills it: the name before the field, and after it the bird and the doors, with one door handed in. */
@Component({
  standalone: false,
  template: `
    <app-thin-head part="name"></app-thin-head>
    <input class="field">
    @if (withDoors()) {
      <app-thin-head part="doors"><a class="handed-in" href="#puzzle">Puzzle</a></app-thin-head>
    }`,
})
class RowComponent {
  readonly withDoors = signal(true)
}

describe('ThinHeadComponent', () => {
  let stand: ReturnType<typeof headStandIns>
  let fixture: ComponentFixture<RowComponent>
  let row: HTMLElement
  let head: HeadForm
  let used: jasmine.Spy
  let scrollTo: jasmine.Spy
  /** The head's two lines, which the band draws. */
  let lower: HTMLElement
  let upper: HTMLElement

  const rows = (translated: { [text: string]: string }) =>
    Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
  const state = (language = 'en', translated: { [text: string]: string } = {}) =>
    ({ router: { state: { url: '/' }, navigationId: 1 }, app: { language, translatedContent: rows(translated) } })
  const one = <T extends HTMLElement = HTMLElement>(selector: string) => row.querySelector(selector) as T
  const name = () => one<HTMLAnchorElement>('app-thin-head.of-name a.home')
  const twin = () => one('app-thin-head.of-doors .twin')
  const cards = () => one<HTMLAnchorElement>('app-thin-head.of-doors nav.doors > a.door')
  const shown = (element: HTMLElement) => getComputedStyle(element).visibility === 'visible'
  const handed = () => {
    const calls = used.calls.allArgs()
    used.calls.reset()
    return calls
  }

  /** The row, drawn in a window of a width. */
  function draw(width = DOORS_FROM, withDoors = true) {
    stand = headStandIns(width)
    used = jasmine.createSpy('used')
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, CountDirective],
      declarations: [ThinHeadComponent, RowComponent, ...WORDS],
      providers: [provideMockStore({ initialState: state() }), TranslatePipe, { provide: CountService, useValue: { used } }],
    })
    scrollTo = spyOn(window, 'scrollTo')
    head = TestBed.inject(HeadForm)
    fixture = TestBed.createComponent(RowComponent)
    fixture.componentInstance.withDoors.set(withDoors)
    fixture.detectChanges()
    row = fixture.nativeElement
    lower = row.appendChild(document.createElement('span'))
    upper = row.appendChild(document.createElement('span'))
    head.watch({ thin: lower, tall: upper })
    stand.watcher().sees([lower, false], [upper, false])
  }
  /** The page is scrolled past both lines, or is back above both. */
  const scrolled = (down: boolean) => {
    stand.watcher().sees([lower, down], [upper, down])
    fixture.detectChanges()
  }

  afterEach(() => {
    head.watch(null)
    fixture.destroy()
    stand.restore()
  })

  describe('by the window\'s width', () => {
    it('draws nothing in a window narrower than 1024px', () => {
      draw(THIN_FROM - 1)
      expect(Array.from(row.querySelectorAll('app-thin-head'), part => part.childElementCount)).toEqual([0, 0])
      expect(row.querySelectorAll('a, nav, .bird').length).toBe(0)
    })

    it('draws the name alone from 1024px, and the bird and the doors with it from 1240px', () => {
      draw(THIN_FROM)
      expect(name()).not.toBeNull()
      expect(twin()).toBeNull()
      expect(row.querySelectorAll('nav, .bird, a.handed-in').length).toBe(0)
      stand.becomes(DOORS_FROM - 1)
      fixture.detectChanges()
      expect(twin()).toBeNull()
      stand.becomes(DOORS_FROM)
      fixture.detectChanges()
      expect(twin()).not.toBeNull()
      // And follows a window that becomes narrower again.
      stand.becomes(THIN_FROM - 1)
      fixture.detectChanges()
      expect(row.querySelectorAll('a, nav, .bird').length).toBe(0)
    })

    it('draws the name alone where the shell hands the row no doors, however wide the window', () => {
      draw(DOORS_FROM + 400, false)
      expect(name()).not.toBeNull()
      expect(row.querySelectorAll('nav, .bird').length).toBe(0)
      expect(head.flies()).toBe(false)
    })

    it('tells the head\'s form of the doors while they are in the row, and no longer once they have left it', () => {
      draw()
      expect(head.flies()).toBe(true)
      fixture.componentInstance.withDoors.set(false)
      fixture.detectChanges()
      expect(head.flies()).toBe(false)
    })
  })

  describe('the name', () => {
    beforeEach(() => draw())

    it('is the band\'s link to the list with the site\'s name, without the line under it', () => {
      expect(name().getAttribute('href')).toBe('/')
      expect(name().textContent.trim()).toBe(SITE_NAME)
      expect(name().querySelector('.wordmark').textContent).toBe(SITE_NAME)
      expect(name().querySelector('.tagline')).toBeNull()
      expect(row.textContent).not.toContain('Unofficial fan site')
      // Its letters fly: they are held by the box they come to rest in.
      expect(name().querySelector('.rest > .wordmark')).not.toBeNull()
    })

    it('is named for a screen reader as the band\'s link is, which says what the site is', () => {
      expect(name().getAttribute('aria-label')).toBe('Wingsearch, unofficial fan site: all cards')
    })

    it('stands before the field, and the doors after it', () => {
      expect(Array.from(row.children, part => ['of-name', 'field', 'of-doors'].find(kind => part.classList.contains(kind))).slice(0, 3))
        .toEqual(['of-name', 'field', 'of-doors'])
    })
  })

  describe('the bird and the doors', () => {
    beforeEach(() => draw())

    it('has the logo\'s bird, kept from a screen reader: the band\'s picture by its one address, which takes no press', () => {
      const bird = one('.logobird')
      expect(bird.getAttribute('aria-hidden')).toBe('true')
      expect(bird.classList).toContain('rest')
      expect(bird.querySelector<HTMLElement>('.hop-x > .hop-y > .bird').style.backgroundImage).toBe(`url("${BAND_LOGO}")`)
      expect(getComputedStyle(bird).pointerEvents).toBe('none')
      expect(row.querySelectorAll('img, picture, svg').length).toBe(0)
    })

    it('has the doors as a navigation named "Parts of the site": "Cards", the page a visitor is on, and what the shell hands in', () => {
      const doors = one('nav.doors')
      expect(doors.getAttribute('aria-label')).toBe('Parts of the site')
      expect(Array.from(doors.children, door => [door.textContent.trim(), door.getAttribute('href'), door.getAttribute('aria-current')]))
        .toEqual([['Cards', '/', 'page'], ['Puzzle', '#puzzle', null]])
      expect(row.querySelectorAll('nav').length).toBe(1)
      // The bird stands before the doors.
      expect(Array.from(twin().children, part => part.className.split(' ')[0])).toEqual(['logobird', 'doors'])
    })
  })

  describe('by the head\'s form', () => {
    beforeEach(() => draw())

    it('is laid out and not shown while the head is tall, and takes no key and is not said then', () => {
      for (const part of [name(), twin()]) {
        expect(part.getAttribute('data-head')).toBe('tall')
        expect(kept(part)).toBe(true)
        expect(shown(part)).toBe(false)
        // Not shown, and still a box of the row: nothing is taken out of the layout for it.
        expect(getComputedStyle(part).display).not.toBe('none')
      }
      expect(shown(cards())).toBe(false)
    })

    it('is shown while the head is thin, and hidden again when it is tall', () => {
      scrolled(true)
      for (const part of [name(), twin()]) {
        expect(part.getAttribute('data-head')).toBe('thin')
        expect(kept(part)).toBe(false)
        expect(shown(part)).toBe(true)
      }
      expect([shown(cards()), shown(one('.bird'))]).toEqual([true, true])
      scrolled(false)
      for (const part of [name(), twin()]) {
        expect(part.getAttribute('data-head')).toBe('tall')
        expect(kept(part)).toBe(true)
        expect(shown(part)).toBe(false)
      }
    })

    it('draws the phase in the same call that changes it, before the page\'s next pass', () => {
      stand.watcher().sees([lower, true], [upper, true])
      expect([name().getAttribute('data-head'), twin().getAttribute('data-head')]).toEqual(['thin', 'thin'])
    })
  })

  describe('a press', () => {
    beforeEach(() => {
      draw()
      scrolled(true)
    })

    it('on the name tells the count the name of the band\'s link, and brings the page to its top', () => {
      expect(handed()).toEqual([])
      name().click()
      expect(handed()).toEqual([['home-link']])
      expect(scrollTo.calls.allArgs()).toEqual([[0, 0]])
    })

    it('on "Cards" tells the count the name of the band\'s door on the list, once, and brings the page to its top', () => {
      cards().click()
      expect(handed()).toEqual([['cards-link']])
      expect(scrollTo.calls.allArgs()).toEqual([[0, 0]])
    })

    it('on a door that the shell handed in tells the count nothing of the thin head\'s own', () => {
      one<HTMLAnchorElement>('a.handed-in').addEventListener('click', press => press.preventDefault())
      one<HTMLAnchorElement>('a.handed-in').click()
      expect(handed()).toEqual([])
      expect(scrollTo).not.toHaveBeenCalled()
    })
  })

  describe('in another language', () => {
    it('says its words in the language where it has them, and in English where it has not', () => {
      draw()
      TestBed.inject(MockStore).setState(state('de', { 'Parts of the site': 'Teile der Seite' }))
      fixture.detectChanges()
      expect(one('nav.doors').getAttribute('aria-label')).toBe('Teile der Seite')
      expect(cards().textContent).toBe('Cards')
      expect([cards().getAttribute('lang'), cards().getAttribute('dir')]).toEqual(['en', 'ltr'])
      expect(name().getAttribute('aria-label')).toBe('Wingsearch, unofficial fan site: all cards')
    })
  })
})
