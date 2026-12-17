import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { RouterTestingModule } from '@angular/router/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BandComponent } from '../band/band.component'
import { HeadForm } from '../band/head-form'
import { headStandIns } from '../band/head-form.fake'
import { DOORS_FROM, THIN_FROM } from '../band/head-widths'
import { CountDirective } from '../count.directive'
import { CountService } from '../count.service'
import { DailyLinkComponent } from '../daily/daily-link.component'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { bandAbovePuzzle } from './band-beside'

/** The shell as it draws the band: it says which page it is, to the band and to Birdle's door. */
@Component({
  standalone: false,
  template: '<app-site-band [puzzle]="puzzle()"><app-daily-link [current]="puzzle()"></app-daily-link></app-site-band>',
})
class ShellComponent {
  readonly puzzle = signal(false)
}

// The copy of the band that stands above the puzzle while a finger drags the list's page away, held
// to the band itself: the real band and Birdle's real door, drawn above the list and above the
// puzzle. A band that comes to say which page it is in another place of its markup fails here.
describe('the band above the puzzle that is drawn beside the list', () => {
  let fixture: ComponentFixture<ShellComponent>
  let used: jasmine.Spy

  const band = () => (fixture.nativeElement as HTMLElement).querySelector('app-site-band')
  const show = (puzzle: boolean) => {
    fixture.componentInstance.puzzle.set(puzzle)
    fixture.detectChanges()
  }
  /** An element as it is drawn: its tag, its attributes by name, and what it holds, whatever order the attributes were written in. */
  const drawn = (element: Element): unknown => [
    element.tagName.toLowerCase(),
    Array.from(element.attributes, ({ name, value }) => `${name}=${name === 'class' ? value.split(/\s+/).filter(Boolean).sort().join(' ') : value}`).sort(),
    Array.from(element.childNodes).filter(node => node.nodeType !== Node.COMMENT_NODE)
      .map(node => node instanceof Element ? drawn(node) : node.textContent),
  ]

  beforeEach(() => {
    used = jasmine.createSpy('used')
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, CountDirective],
      declarations: [BandComponent, ShellComponent, DailyLinkComponent, ...WORDS],
      providers: [
        provideMockStore({
          initialState: { router: { state: { url: '/' }, navigationId: 1 }, app: { language: 'en', translatedContent: {} } },
        }),
        TranslatePipe,
        { provide: CountService, useValue: { used } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    TestBed.inject(MockStore)
    fixture = TestBed.createComponent(ShellComponent)
    fixture.detectChanges()
  })

  it('is, mark for mark, the band the shell draws above the puzzle: its room at its foot, and Birdle\'s door as the page\'s own', () => {
    const copy = bandAbovePuzzle(band())
    expect(copy.querySelector('header.band').classList.contains('ends')).toBe(true)
    expect(copy.querySelector('nav.doors > a.door').hasAttribute('aria-current')).withContext('"Cards"').toBe(false)
    expect(copy.querySelector('nav.doors app-daily-link > a').getAttribute('aria-current')).withContext('Birdle\'s door').toBe('page')

    show(true)

    expect(drawn(copy)).toEqual(drawn(band()))
  })

  it('leaves the page\'s own band as it is: above the list, "Cards" is the page\'s own door', () => {
    const before = drawn(band())

    const copy = bandAbovePuzzle(band())

    expect(copy).not.toBe(band())
    expect(drawn(band())).toEqual(before)
    expect(band().querySelector('nav.doors > a.door').getAttribute('aria-current')).toBe('page')
    expect(band().querySelector('header.band').classList.contains('ends')).toBe(false)
  })

  it('is a picture and no part of the app: a press on a door of it tells the count nothing and leads nowhere', () => {
    const copy = bandAbovePuzzle(band())
    // The spec's own page goes nowhere either: a link that is pressed is the browser's to follow.
    copy.addEventListener('click', event => event.preventDefault())
    document.body.append(copy)

    for (const door of Array.from(copy.querySelectorAll<HTMLElement>('a')))
      door.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))

    expect(used).not.toHaveBeenCalled()
    copy.remove()
  })
})

// The same copy from a band that says more than which page it is (the head's two forms, since
// December 2026): above the list, in a window from 1024px wide, the band draws the two lines the
// head's form goes by and says the form, and while the head is thin it does not show, say or give
// a key to its name, nor to its bird and its doors where the thin head has them. Above the puzzle
// the band is tall. A copy of a band that stood thin was a band without its name, its bird and its
// doors beside the list for the time of a drag. The window's width and the lines' watcher are the
// spec's (head-form.fake.ts).
describe('the band above the puzzle that is drawn beside a list whose head is not tall', () => {
  let fixture: ComponentFixture<ShellComponent>
  let stand: ReturnType<typeof headStandIns>

  const band = () => (fixture.nativeElement as HTMLElement).querySelector('app-site-band')
  const header = () => band().querySelector('header.band')
  const drawn = (element: Element): unknown => [
    element.tagName.toLowerCase(),
    Array.from(element.attributes, ({ name, value }) => `${name}=${name === 'class' ? value.split(/\s+/).filter(Boolean).sort().join(' ') : value}`).sort(),
    Array.from(element.childNodes).filter(node => node.nodeType !== Node.COMMENT_NODE)
      .map(node => node instanceof Element ? drawn(node) : node.textContent),
  ]
  /** The band above the list in a window of a width, with the thin head's doors in the search row or without them. */
  function above(width: number, doors: boolean) {
    stand = headStandIns(width)
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, CountDirective],
      declarations: [BandComponent, ShellComponent, DailyLinkComponent, ...WORDS],
      providers: [
        provideMockStore({
          initialState: { router: { state: { url: '/' }, navigationId: 1 }, app: { language: 'en', translatedContent: {} } },
        }),
        TranslatePipe,
        { provide: CountService, useValue: { used: () => {} } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    TestBed.inject(MockStore)
    fixture = TestBed.createComponent(ShellComponent)
    fixture.detectChanges()
    if (doors) {
      TestBed.inject(HeadForm).join('doors', { root: document.createElement('div'), draw: () => {} })
      fixture.detectChanges()
    }
  }
  /** What the watcher of the band's two lines is told: the page is past both, or above both. */
  const scrolled = (down: boolean) => {
    const [lower, upper] = Array.from(band().querySelectorAll('.head-line'))
    stand.watcher().sees([lower, down], [upper, down])
  }
  /** What the copy shows of the band's parts once it is in a page, by what the page computes for each. */
  const shows = (copy: Element) => {
    document.body.append(copy)
    const of = (selector: string) => getComputedStyle(copy.querySelector(selector))
    const seen = {
      name: of('.wordmark').visibility, line: of('.tagline').opacity, link: of('a.home').visibility,
      bird: of('.logobird').visibility, doors: `${of('nav.doors').visibility} ${of('nav.doors').opacity}`,
      kept: copy.querySelectorAll('[inert], a[aria-hidden], .mid[aria-hidden]').length,
    }
    copy.remove()
    return seen
  }
  const whole = { name: 'visible', line: '1', link: 'visible', bird: 'visible', doors: 'visible 1', kept: 0 }

  afterEach(() => {
    fixture.destroy()
    stand.restore()
  })

  for (const [width, doors, where] of [
    [THIN_FROM, false, 'a window of 1024px, where the thin head has the name alone'],
    [DOORS_FROM, true, 'a window of 1240px, where the thin head has the bird and the doors as well'],
  ] as const) {
    it(`is the band above the puzzle, mark for mark, from a band that stands thin in ${where}: ` +
      'tall, with no line, and its name, its bird and its doors shown, said and given a key', () => {
      above(width, doors)
      // The first word of the watcher is where the page stands: far down the list, the head thin.
      scrolled(true)
      expect(header().getAttribute('data-head')).withContext('the list\'s band').toBe('thin')
      expect(header().classList.contains('flies')).withContext('the bird and the doors are the thin head\'s').toBe(doors)
      expect(band().querySelectorAll('.head-line').length).withContext('the lines the form goes by').toBe(2)
      const before = drawn(band())

      const copy = bandAbovePuzzle(band())

      expect(shows(copy)).toEqual(whole)
      expect(drawn(band())).withContext('the page\'s own band, left as it stands').toEqual(before)
      fixture.componentInstance.puzzle.set(true)
      fixture.detectChanges()
      expect(drawn(copy)).toEqual(drawn(band()))
    })
  }

  for (const [phase, first] of [['thinning', false], ['growing', true]] as const) {
    it(`is the band above the puzzle from a band whose head is on its way (${phase}), too`, async () => {
      above(DOORS_FROM, true)
      // Something of the head still moves: the form stays on its way until it has come to rest.
      const part = document.createElement('div')
      document.body.append(part)
      TestBed.inject(HeadForm).join('name', { root: part, draw: () => {} })
      const moving = part.animate([{ opacity: 0 }, { opacity: 1 }], 60_000)
      scrolled(first)
      scrolled(!first)
      expect(header().getAttribute('data-head')).withContext('the list\'s band').toBe(phase)

      const copy = bandAbovePuzzle(band())

      expect(shows(copy)).toEqual(whole)
      moving.finish()
      part.remove()
      await new Promise<void>(done => setTimeout(done))
      fixture.componentInstance.puzzle.set(true)
      fixture.detectChanges()
      expect(drawn(copy)).toEqual(drawn(band()))
    })
  }

  it('is the band above the puzzle from a tall band that draws its two lines, at the list\'s top in a wide window', () => {
    above(DOORS_FROM, true)
    scrolled(false)
    expect(header().getAttribute('data-head')).withContext('the list\'s band').toBe('tall')
    expect(band().querySelectorAll('.head-line').length).withContext('the lines the form goes by').toBe(2)

    const copy = bandAbovePuzzle(band())

    expect(shows(copy)).toEqual(whole)
    fixture.componentInstance.puzzle.set(true)
    fixture.detectChanges()
    expect(drawn(copy)).toEqual(drawn(band()))
  })
})
