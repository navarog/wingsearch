import { TestBed } from '@angular/core/testing'
import { Dialog } from '@angular/cdk/dialog'
import { Title } from '@angular/platform-browser'
import { Router } from '@angular/router'
import { Store } from '@ngrx/store'
import { BehaviorSubject, Subject, of } from 'rxjs'
import { RulingFinderLinkComponent } from './ruling-finder-link.component'
import { RulingFinderComponent, RulingFinderPlace } from './ruling-finder.component'
import { HOME_TITLE } from '../display/display.component'
import { selectRulingQuestion } from '../store/router'

// The rules question's dialog is open exactly while the address is the rules question page. These
// specs drive the address (through the selector the component listens to) with the dialog stubbed.
describe('RulingFinderLinkComponent', () => {
  let question$: BehaviorSubject<string | null>
  let allClosed$: Subject<void> | null
  let opened: {
    config: any, closed: Subject<void>, close: jasmine.Spy, componentInstance: { showQuestion: jasmine.Spy, place: jasmine.Spy }
  }[]
  let navigate: jasmine.Spy
  let title: Title

  function start(question: string | null = null) {
    question$ = new BehaviorSubject<string | null>(question)
    opened = []
    navigate = jasmine.createSpy('navigate')
    TestBed.configureTestingModule({
      providers: [
        { provide: Store, useValue: { select: (s: unknown) => s === selectRulingQuestion ? question$ : of(undefined) } },
        { provide: Router, useValue: { navigate } },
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
    return TestBed.runInInjectionContext(() => new RulingFinderLinkComponent())
  }

  beforeEach(() => allClosed$ = null)
  afterEach(() => title.setTitle(HOME_TITLE))

  it('links to the rules question page', () => {
    expect(start().path).toBe('/rulings')
  })

  it('opens nothing on any other page', () => {
    start()
    expect(opened.length).toBe(0)
  })

  it('opens the dialog when the address becomes the rules question page, with the cursor in the box', () => {
    start()
    question$.next('')

    expect(opened.length).toBe(1)
    expect(opened[0].config.data).toEqual({ question: '' })
    expect(opened[0].config.autoFocus).toBe('input')
    expect(opened[0].config.ariaLabelledBy).toBe('ruling-finder-title')
    expect(opened[0].config.closeOnNavigation).toBeFalse()
  })

  it('opens a shared link on its question, with the focus on the dialog and not in the box', () => {
    start('Can the Bronzed Cowbird hold any eggs?')

    expect(opened.length).toBe(1)
    expect(opened[0].config.data).toEqual({ question: 'Can the Bronzed Cowbird hold any eggs?' })
    expect(opened[0].config.autoFocus).toBe('dialog')
  })

  it('hands a changed question to the open dialog instead of opening another', () => {
    start('')
    question$.next('pink power')

    expect(opened.length).toBe(1)
    expect(opened[0].componentInstance.showQuestion).toHaveBeenCalledOnceWith('pink power')
  })

  it('closes the dialog when the address moves on, and goes nowhere itself', () => {
    start('pink power')
    question$.next(null)

    expect(opened[0].close).toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('leaves the page when the person closes the dialog', () => {
    start('pink power')
    opened[0].closed.next()

    expect(navigate).toHaveBeenCalledOnceWith(['/'])
  })

  it('opens again on the way back, with the question the address carries', () => {
    start('pink power')
    question$.next(null)
    question$.next('pink power')

    expect(opened.length).toBe(2)
    expect(opened[1].config.data.question).toBe('pink power')
  })

  // A result's card takes the dialog away, and Back or closing the card brings it back. The grid
  // keeps its scroll position and puts the focus back on the tile; this is the same for a result.
  it('hands the reader\'s place back when the same question comes back', () => {
    start('pink power')
    const place: RulingFinderPlace = { question: 'pink power', top: 240, link: 3, expanded: [461] }
    opened[0].componentInstance.place.and.returnValue(place)
    question$.next(null)
    question$.next('pink power')

    expect(opened[1].config.data).toEqual({ question: 'pink power', place })
    // Once: the next time round it is where the reader was in the second dialog.
    question$.next(null)
    question$.next('pink power')
    expect(opened[2].config.data.place).toEqual({ question: 'pink power', top: 0, link: -1, expanded: [] })
  })

  it('starts at the top for another question', () => {
    start('pink power')
    opened[0].componentInstance.place.and.returnValue({ question: 'pink power', top: 240, link: 3, expanded: [] })
    question$.next(null)
    question$.next('brown power')

    expect(opened[1].config.data).toEqual({ question: 'brown power' })
  })

  it('starts at the top after the person closed the page', () => {
    start('pink power')
    opened[0].componentInstance.place.and.returnValue({ question: 'pink power', top: 240, link: 3, expanded: [] })
    opened[0].closed.next()
    question$.next(null)
    question$.next('pink power')

    expect(opened[0].componentInstance.place).not.toHaveBeenCalled()
    expect(opened[1].config.data).toEqual({ question: 'pink power' })
  })

  // Back from a card: the card's dialog is still closing and still holds the page.
  it('waits for a card\'s dialog to be gone before it opens', () => {
    allClosed$ = new Subject<void>()
    start()
    question$.next('pink power')
    expect(opened.length).toBe(0)

    allClosed$.next()
    expect(opened.length).toBe(1)
  })

  it('does not open after all when the address has moved on while it waited', () => {
    allClosed$ = new Subject<void>()
    start()
    question$.next('pink power')
    question$.next(null)
    allClosed$.next()

    expect(opened.length).toBe(0)
  })

  // The page's own file is served with its own title (tools/card-pages).
  it('puts the home title back when the person leaves the page, and not before', () => {
    start('pink power')
    title.setTitle('Rules questions – the closest Wingspan rulings | Wingsearch')

    question$.next('pink')
    expect(title.getTitle()).toBe('Rules questions – the closest Wingspan rulings | Wingsearch')
    question$.next(null)
    expect(title.getTitle()).toBe(HOME_TITLE)
  })

  it('leaves the title of a card\'s page alone', () => {
    start()
    title.setTitle('Osprey – Wingspan bird card | Wingsearch')
    question$.next(null)

    expect(title.getTitle()).toBe('Osprey – Wingspan bird card | Wingsearch')
  })
})
