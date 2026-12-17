import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { RouterTestingModule } from '@angular/router/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BandComponent } from '../band/band.component'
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
