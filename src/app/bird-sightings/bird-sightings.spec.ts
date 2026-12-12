import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { Observable, Subject, of } from 'rxjs'
import { BirdSideComponent } from '../bird-side/bird-side.component'
import { BirdSide, MAP_BASE, PART_SHEET_LOADER } from '../bird-side/bird-side.service'
import { TranslatePipe } from '../translate.pipe'
import Swan from '../../assets/data/bird-side/trumpeter-swan.json'
import Junglefowl from '../../assets/data/bird-side/red-junglefowl.json'
import Frogmouth from '../../assets/data/bird-side/sri-lanka-frogmouth.json'
import { ANSWER_WITHIN, BirdSightings, BirdSightingsService, SIGHTINGS_LIST } from './bird-sightings.service'
import { FRAME_WORDS, MapFrame } from './map-frame'

// Three parts as the site ships them. No bird of the site has a map of recorded sightings in these
// specs: the piece below is made up, in the shape the sightings' tool writes one, and says so.
const SHIPPED = [Swan, Junglefowl, Frogmouth] as BirdSide[]
const HEAD = 'Recorded sightings since 2000'
const DARKER = 'The darker a hexagon, the more records it holds.'
const COUNTED = 'Counted by half-degree square.'
const piece = (slug: string) => `<div class="sx-map seen" id="seen-${slug}"><p class="kicker seen-head"><span data-label>${HEAD}</span> `
  + '<span data-seen="made-up">(made-up counts, not data)</span></p><div class="maprow"><figure class="mapfig">'
  + `<svg id="map-${slug}-seen" class="rangemap seenmap" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" role="img" `
  + `data-frame="world" data-hexagon="10" aria-labelledby="map-${slug}-seen-t">\n`
  + `<title id="map-${slug}-seen-t">Map of recorded sightings since 2000, drawn from made-up counts, not data.</title>\n`
  + '<style>.rangemap{display:block;width:100%;height:auto;background:var(--map-sea,#f5f6f1)}'
  + '.rm-b .coast path{fill:var(--map-land,#e4dfd2);stroke:var(--map-line,#c7c1b3);stroke-width:.7px;stroke-linejoin:round;'
  + 'vector-effect:non-scaling-stroke}.rm-b :is(.land,.over) path{fill:none}.rangemap .s1{fill:var(--seen-1,#967961)}</style>\n'
  + `<g id="map-${slug}-seen-b" class="rm-b">\n<!--base--><!--/base-->\n</g>\n`
  + '<g class="hexagons">\n<path class="s1" d="M10 10l4.6 2.66 0 5.31 -4.6 2.66 -4.6 -2.66 0 -5.31z"/>\n</g>\n</svg></figure>'
  + `<div class="beside"><p class="seen-line"><span data-label>${DARKER}</span></p>`
  + '<p class="seen-rule"><span data-seen="left-out">Left out here: 3 records in 3 hexagons.</span></p></div></div>'
  + `<p class="seen-credit"><span data-seen="credit">Sightings: a made-up credit.</span> <span data-label>${COUNTED}</span></p></div>\n`
const seenOf = (side: { bird: string, slug: string }): BirdSightings => ({
  bird: side.bird, slug: side.slug, labels: [HEAD, DARKER, COUNTED], piece: piece(side.slug),
})
const ALONE: BirdSightings = seenOf({ bird: 'Avis sola', slug: 'made-up-alone' })
// The lands as the map base has them: a coast and two lands, each with its id.
const BASE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">\n<!-- lands -->\n<style>.coast path{fill:#eee}</style>\n'
  + '<!--base-->\n<g class="coast" transform="scale(.1)">\n<path id="a-coast" d="M0 0l9 9z"/>\n</g>\n'
  + '<g class="land"><path id="a-AAA" d="M0 0l5 5z"/><path id="a-BBB" d="M5 5l5 5z"/></g>\n<!--/base-->\n</svg>\n'
const STATE = { app: { bonusCards: [], birdCards: [], expansion: {}, translatedContent: {}, language: 'en' } }

describe('BirdSightingsService', () => {
  let http: HttpTestingController
  let sightings: BirdSightingsService
  let sheet: Subject<boolean>
  let sheetsAsked: number
  const FILE = 'assets/data/bird-sightings/made-up-alone.json'
  const LIST = { birds: { 'Avis sola': 'made-up-alone', 'Avis altera': 'another', 'Avis mala': '../made-up-alone' } }

  beforeEach(() => {
    sheetsAsked = 0
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: PART_SHEET_LOADER, useValue: (): Observable<boolean> => {
          sheetsAsked++
          sheet = new Subject<boolean>()
          return sheet
        } },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    sightings = TestBed.inject(BirdSightingsService)
  })

  const arrives = (there = true) => { sheet.next(there); sheet.complete() }
  const ask = (bird: string) => {
    const answers: (BirdSightings | null)[] = []
    sightings.seenOf(bird).subscribe(seen => answers.push(seen))
    return answers
  }

  it('asks for nothing before a page asks, and for the list of the birds once in a visit', () => {
    http.expectNone(() => true)
    const first = ask('Turdus migratorius')
    const second = ask('Turdus merula')
    http.expectOne(SIGHTINGS_LIST).flush(LIST)
    const third = ask('Turdus pilaris')

    // A bird the list does not name: nothing, with no file and no style sheet asked for.
    expect([first, second, third]).toEqual([[null], [null], [null]])
    http.expectNone(() => true)
    expect(sheetsAsked).toBe(0)
  })

  it('fetches the file of a bird the list names, and hands it out with the part’s style sheet, each once', () => {
    const first = ask('Avis sola')
    http.expectOne(SIGHTINGS_LIST).flush(LIST)
    http.expectOne(FILE).flush(ALONE)
    // Not without the sheet: the piece is set by its rules, also on a page that has no part.
    expect(first).toEqual([])
    arrives()
    const second = ask('Avis sola')

    expect([first, second]).toEqual([[ALONE], [ALONE]])
    http.expectNone(() => true)
    expect(sheetsAsked).toBe(1)
  })

  it('answers with nothing when the list cannot be fetched, and the next page asks for it again', () => {
    const first = ask('Avis sola')
    http.expectOne(SIGHTINGS_LIST).error(new ProgressEvent('error'))
    expect(first).toEqual([null])
    http.expectNone(() => true)

    const second = ask('Avis sola')
    http.expectOne(SIGHTINGS_LIST).flush(LIST)
    http.expectOne(FILE).flush(ALONE)
    arrives()
    expect(second).toEqual([ALONE])
  })

  it('answers with nothing for a list that names no birds', () => {
    for (const file of [null, [], { birds: null }, { birds: ['Avis sola'] }, 'made-up-alone']) {
      const answers = ask('Avis sola')
      http.expectOne(SIGHTINGS_LIST).flush(file)
      expect(answers).withContext(JSON.stringify(file)).toEqual([null])
      http.expectNone(() => true)
    }
  })

  it('answers with nothing when the bird’s file cannot be fetched, and the next page asks for it again', () => {
    const first = ask('Avis sola')
    http.expectOne(SIGHTINGS_LIST).flush(LIST)
    http.expectOne(FILE).error(new ProgressEvent('error'))
    arrives()
    expect(first).toEqual([null])

    const second = ask('Avis sola')
    http.expectOne(FILE).flush(ALONE)
    expect(second).toEqual([ALONE])
    http.expectNone(() => true)
  })

  it('answers with nothing when the style sheet cannot be had, and asks for both again', () => {
    const first = ask('Avis sola')
    http.expectOne(SIGHTINGS_LIST).flush(LIST)
    http.expectOne(FILE).flush(ALONE)
    arrives(false)
    expect(first).toEqual([null])

    const second = ask('Avis sola')
    http.expectOne(FILE).flush(ALONE)
    arrives()
    expect(second).toEqual([ALONE])
    expect(sheetsAsked).toBe(2)
  })

  it('answers with nothing for a file that is not this bird’s map', () => {
    const NOT_IT: [string, unknown][] = [
      ['another bird’s', { ...ALONE, bird: 'Avis altera' }],
      ['without a piece', { bird: 'Avis sola', slug: 'made-up-alone', labels: [] }],
      ['with a piece that is no text', { ...ALONE, piece: { markup: ALONE.piece } }],
      ['without the list of its words', { bird: 'Avis sola', slug: 'made-up-alone', piece: ALONE.piece }],
      ['empty', null],
    ]
    http.expectNone(() => true)
    for (const [what, file] of NOT_IT) {
      const answers = ask('Avis sola')
      http.match(SIGHTINGS_LIST).forEach(request => request.flush(LIST))
      http.expectOne(FILE).flush(file)
      if (sheet && !sheet.closed)
        arrives()
      expect(answers).withContext(what).toEqual([null])
    }
  })

  it('never asks for a file whose name in the list is not a file’s name', () => {
    const answers = ask('Avis mala')
    http.expectOne(SIGHTINGS_LIST).flush(LIST)

    expect(answers).toEqual([null])
    http.expectNone(() => true)
  })

  it('holds a page for the page’s own limit and no longer, and no later page for a request that has had that long', fakeAsync(() => {
    // The list does not answer.
    const first = ask('Avis sola')
    tick(ANSWER_WITHIN - 1)
    expect(first).toEqual([])
    tick(1)
    expect(first).toEqual([null])
    // The next page, of any bird, is not held for it.
    const second = ask('Avis altera')
    tick(0)
    expect(second).toEqual([null])

    // The list arrives; the bird's file is a request of its own, with a limit of its own.
    http.expectOne(SIGHTINGS_LIST).flush(LIST)
    http.expectOne(FILE)
    http.expectOne('assets/data/bird-sightings/another.json')
    const third = ask('Avis sola')
    tick(ANSWER_WITHIN - 1)
    expect(third).toEqual([])
    tick(1)
    expect(third).toEqual([null])
  }))

  it('waits the limit for the file of a bird first asked for on a later page of a visit, counted from its own request', fakeAsync(() => {
    // The first page of the visit: the list and its bird's map arrive.
    const first = ask('Avis sola')
    http.expectOne(SIGHTINGS_LIST).flush(LIST)
    http.expectOne(FILE).flush(ALONE)
    arrives()
    expect(first).toEqual([ALONE])

    // A page that opens long after the list was asked for. Its bird's file is a request of its own.
    tick(4 * ANSWER_WITHIN)
    const other = seenOf({ bird: 'Avis altera', slug: 'another' })
    const later = ask('Avis altera')
    const file = http.expectOne('assets/data/bird-sightings/another.json')
    tick(ANSWER_WITHIN - 1)
    expect(later).toEqual([])
    file.flush(other)
    expect(later).toEqual([other])
    tick(ANSWER_WITHIN)
    expect(later).toEqual([other])
  }))

  it('hands a late answer to the next page of the bird', fakeAsync(() => {
    const first = ask('Avis sola')
    http.expectOne(SIGHTINGS_LIST).flush(LIST)
    const file = http.expectOne(FILE)
    tick(ANSWER_WITHIN)
    expect(first).toEqual([null])

    file.flush(ALONE)
    arrives()
    const second = ask('Avis sola')
    expect(second).toEqual([ALONE])
    http.expectNone(() => true)
    tick(ANSWER_WITHIN)
  }))
})

// The observer the component watches the places of its pictures and of its maps with, in the spec's hands.
class Watcher {
  static made: Watcher[] = []
  watched: Element[] = []
  constructor(private told: (entries: Partial<IntersectionObserverEntry>[]) => void, public options: IntersectionObserverInit) {
    Watcher.made.push(this)
  }
  observe(element: Element) { this.watched.push(element) }
  unobserve(element: Element) { this.watched = this.watched.filter(e => e !== element) }
  disconnect() { this.watched = [] }
  near(element: Element) { this.told([{ target: element, isIntersecting: true }]) }
}

describe('the frame of a bird’s two maps', () => {
  let fixture: ComponentFixture<BirdSideComponent>
  let host: HTMLElement
  let http: HttpTestingController
  let store: MockStore
  let said: jasmine.Spy
  const observer = window.IntersectionObserver

  beforeEach(() => {
    Watcher.made = []
    window.IntersectionObserver = Watcher as unknown as typeof IntersectionObserver
    TestBed.configureTestingModule({
      declarations: [BirdSideComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideMockStore({ initialState: STATE }), TranslatePipe,
        { provide: PART_SHEET_LOADER, useValue: () => of(true) },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    store = TestBed.inject(MockStore)
    said = spyOn(console, 'error')
    fixture = TestBed.createComponent(BirdSideComponent)
    host = fixture.nativeElement
    document.body.appendChild(host)
  })

  afterEach(() => {
    fixture.destroy()
    host.remove()
    window.IntersectionObserver = observer
  })

  const draw = (side: BirdSide | null, seen: BirdSightings | null) => {
    fixture.componentRef.setInput('side', side)
    fixture.componentRef.setInput('seen', seen)
    fixture.detectChanges()
  }
  const watcher = () => Watcher.made[Watcher.made.length - 1]
  const speak = (translated: Record<string, string>, language = 'de') => {
    const translatedContent = Object.fromEntries(Object.entries(translated).map(([k, v]) => [k, { Translated: v }]))
    store.setState({ app: { ...STATE.app, translatedContent, language } })
    fixture.detectChanges()
    TestBed.tick()
  }
  const frame = () => host.querySelector('.map-frame')
  const chips = () => Array.from(host.querySelectorAll<HTMLButtonElement>('.mf-chips button'))
  const chip = (word: string) => chips().find(button => button.textContent === word)
  const arrow = (name: string) => host.querySelector<HTMLButtonElement>(`button.mf-arrow[aria-label="${name}"]`)
  const pressed = () => chips().map(button => `${button.textContent}: ${button.getAttribute('aria-pressed')}`)
  // The views that are drawn, each by its own two classes (a view that has just come in carries the side it came from, too).
  const on = () => Array.from(host.querySelectorAll('.mf-view.on')).map(view => Array.from(view.classList).slice(0, 2).join(' '))
  const told = () => host.querySelector('.mf-said').textContent
  const BOTH_OFF_ON = ['Sightings: false', 'Range (books): true']
  const BOTH_ON_OFF = ['Sightings: true', 'Range (books): false']
  // The same part, drawn by itself: what the page is today.
  const today = (side: BirdSide) => {
    draw(side, null)
    return host.innerHTML
  }
  const twice = () => {
    const ids = Array.from(document.querySelectorAll('[id]')).map(element => element.id)
    return ids.filter((id, at) => ids.indexOf(id) !== at)
  }
  const lands = (map: string) => Array.from(host.querySelectorAll(`${map} g.rm-b > g`)).map(group => group.getAttribute('class'))
  const RANGE = 'svg.rangemap:not(.seenmap)'
  const SEEN = 'svg.seenmap'

  describe('on the page of a bird that has both maps', () => {
    it('stands in the Range section where the range map stood, with the sightings on and two chips that say so', () => {
      for (const side of SHIPPED) {
        draw(side, seenOf(side))

        const section = host.querySelector('section.sx-range')
        expect(Array.from(section.children).slice(0, 2).map(e => e.className)).withContext(side.slug).toEqual(['', 'map-frame'])
        expect(host.querySelectorAll('.map-frame').length).withContext(side.slug).toBe(1)
        expect(pressed()).withContext(side.slug).toEqual(BOTH_ON_OFF)
        expect(on()).withContext(side.slug).toEqual(['mf-view mf-seen'])
        expect(chips().map(button => button.type)).toEqual(['button', 'button'])
        const group = host.querySelector('.mf-chips')
        expect([group.getAttribute('role'), group.getAttribute('aria-label')]).toEqual(['group', 'Map'])
        // Nothing is told of a page that has just been drawn.
        expect(told()).withContext(side.slug).toBe('')
        expect(host.querySelector('.mf-said').getAttribute('role')).toBe('status')
        // That line is taken out of the flow by the part's sheet, so it is laid out against the nearest box above
        // it that is positioned. The frame is that box: with none inside the page it was the dialog around the
        // page, which then held some thousands of pixels more than it showed and scrolled beside the page.
        expect(getComputedStyle(frame()).position).withContext(side.slug).toBe('relative')
        expect(host.querySelector<HTMLElement>('.mf-said').offsetParent).withContext(side.slug).toBe(frame() as HTMLElement)
      }
      expect(said).not.toHaveBeenCalled()
      http.expectNone(() => true)
    })

    it('keeps the range view as the bird’s file has it: its map, its legend, its quotes and every small “i”', () => {
      for (const side of SHIPPED) {
        const before = new DOMParser().parseFromString(today(side), 'text/html').body
        draw(side, seenOf(side))

        const view = host.querySelector('.mf-range > div.sx-map')
        expect(view.outerHTML).withContext(side.slug).toBe(before.querySelector('section.sx-range > div.sx-map').outerHTML)
        expect(view.querySelectorAll('button.i').length).withContext(side.slug).toBeGreaterThan(0)
        // And around the frame the part is the part of today: take the frame out and put the range view in its place.
        frame().replaceWith(view)
        expect(host.innerHTML).withContext(side.slug).toBe(before.innerHTML)
      }
    })

    it('draws the piece of sightings as its file has it, and writes no word of a bird', () => {
      const side = SHIPPED[0]
      const seen = seenOf(side)
      draw(side, seen)

      const read = new DOMParser().parseFromString(`<!doctype html><body>${seen.piece}`, 'text/html').body
      expect(host.querySelector('.mf-seen').innerHTML).toBe(read.innerHTML.trim())
      // What the frame adds in words: its two chips, and nothing else that is seen.
      const added = Array.from(frame().querySelectorAll('.mf-chips, .mf-arrow, .mf-said')).map(e => e.textContent)
      expect(added).toEqual(['SightingsRange (books)', '‹', '›', ''])
    })

    it('turns to the other view by its chip, and says which is on', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))

      chip('Range (books)').click()
      expect(pressed()).toEqual(BOTH_OFF_ON)
      expect(on()).toEqual(['mf-view mf-range'])
      expect(told()).toBe('Map shown: Range (books)')

      // The chip that is on stays on when it is pressed again.
      chip('Range (books)').click()
      expect(pressed()).toEqual(BOTH_OFF_ON)

      chip('Sightings').click()
      expect(pressed()).toEqual(BOTH_ON_OFF)
      expect(on()).toEqual(['mf-view mf-seen'])
      expect(told()).toBe('Map shown: Sightings')
    })

    it('lets the view that comes in slide the last of its way, from the side it comes from', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      const slides = () => Array.from(host.querySelectorAll('.mf-view'))
        .map(view => Array.from(view.classList).filter(name => name.startsWith('from-')).join())
      expect(slides()).toEqual(['', ''])

      chip('Range (books)').click()
      expect(slides()).toEqual(['', 'from-right'])
      chip('Sightings').click()
      expect(slides()).toEqual(['from-left', ''])
      // Round the two: the next of the last is the first, and it comes from the right as the next does.
      arrow('Next map').click()
      arrow('Next map').click()
      expect(slides()).toEqual(['from-right', ''])
      arrow('Previous map').click()
      expect(slides()).toEqual(['', 'from-left'])
    })

    it('has an arrow at either side, each a button with a name, and both go round the two views', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      const arrows = Array.from(host.querySelectorAll<HTMLButtonElement>('.mf-arrow'))
      expect(arrows.map(button => [button.localName, button.type, button.getAttribute('aria-label')]))
        .toEqual([['button', 'button', 'Previous map'], ['button', 'button', 'Next map']])
      // The sign is not what a screen reader is told.
      expect(arrows.map(button => button.querySelector('[aria-hidden="true"]').textContent)).toEqual(['‹', '›'])

      for (const name of ['Next map', 'Previous map']) {
        arrow(name).click()
        expect(pressed()).withContext(name).toEqual(BOTH_OFF_ON)
        arrow(name).click()
        expect(pressed()).withContext(name).toEqual(BOTH_ON_OFF)
      }
    })

    // The arrows stand at the middle of the lower of the two maps, at one height whichever view is on:
    // the stylesheet has the map's width, and the frame says the shape.
    it('tells the stylesheet the shape of the lower of its two maps, for the arrows’ place', () => {
      for (const side of SHIPPED) {
        draw(side, seenOf(side))
        const shapes = [SEEN, RANGE].map(map => {
          const [, , wide, high] = host.querySelector(`.map-frame ${map}`).getAttribute('viewBox').split(/\s+/).map(Number)
          return wide / high
        })
        const told = host.querySelector<HTMLElement>('.map-frame').style.getPropertyValue('--mf-ratio')
        expect(Number(told)).withContext(side.slug).toBeCloseTo(Math.max(...shapes), 3)
      }
    })

    it('goes by the maps’ own shapes: the lower map is the one that is more times as wide as high', () => {
      const view = (classes: string, box: string | null) => {
        const made = document.createElement('div')
        made.className = classes
        made.innerHTML = `<figure><svg xmlns="http://www.w3.org/2000/svg"${box === null ? '' : ` viewBox="${box}"`}></svg></figure>`
        return made
      }
      const shape = (seen: string | null, range: string | null) => {
        const made = new MapFrame(view('seen', seen), view('sx-map', range), () => undefined, () => '')
        return made.element.style.getPropertyValue('--mf-ratio')
      }
      expect(shape('0 0 1000 1000', '0 0 2400 1200')).toBe('2')
      expect(shape('0 0 2400 1200', '0 0 1000 1000')).toBe('2')
      expect(shape('0 0 1000 500', '0 0 1780 1000')).toBe('2')
      expect(shape('0,0,1500,1000', '0 0 1000 1000')).toBe('1.5')
      // A map that does not say its shape, or says none that can be one, is not counted.
      expect(shape('0 0 1000 1000', null)).toBe('1')
      expect(shape('0 0 1000 0', '0 0 1460 1000')).toBe('1.46')
      expect(shape('0 0 -4 3', 'a b c d')).toBe('')
      expect(shape(null, null)).toBe('')
    })

    it('says no shape where the map stands alone: there are no arrows to place', () => {
      draw(null, ALONE)
      expect(host.querySelector<HTMLElement>('.map-frame').style.getPropertyValue('--mf-ratio')).toBe('')
    })

    // A touch: what a browser tells of a finger that is put down and lifted.
    const touch = (kind: string, x: number, y: number, more: PointerEventInit = {}) => host.querySelector('.mf-views .on .mapfig')
      .dispatchEvent(new PointerEvent(kind, {
        bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, ...more,
      }))
    const drag = (dx: number, dy: number, more: PointerEventInit = {}) => {
      touch('pointerdown', 200, 300, more)
      touch('pointerup', 200 + dx, 300 + dy, more)
    }

    it('is turned by a finger that goes sideways, to the left for the next view and to the right for the one before', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      // With two views the next and the one before are the same view: which of the two a finger asked for
      // is told by the side the view comes in from, which is the side the finger came from.
      const comesFrom = () => Array.from(host.querySelectorAll('.mf-view'))
        .map(view => Array.from(view.classList).filter(name => name.startsWith('from-')).join())

      drag(-80, 10)
      expect(pressed()).toEqual(BOTH_OFF_ON)
      expect(comesFrom()).toEqual(['', 'from-right'])
      drag(80, -10)
      expect(pressed()).toEqual(BOTH_ON_OFF)
      expect(comesFrom()).toEqual(['from-left', ''])
      // Round the two: there are two views.
      drag(80, 0)
      expect(pressed()).toEqual(BOTH_OFF_ON)
      expect(comesFrom()).toEqual(['', 'from-left'])
    })

    it('is not turned by a finger that scrolls the page, by a short touch, by a second finger or by a mouse', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      const NOT_A_TURN: [string, () => void][] = [
        ['a drag that goes down more than sideways', () => drag(-80, 120)],
        ['a drag that goes hardly more sideways than up', () => drag(-80, -60)],
        ['a short touch', () => drag(-40, 0)],
        ['a tap', () => drag(0, 0)],
        ['a mouse that is dragged', () => drag(-200, 0, { pointerType: 'mouse' })],
        ['a second finger', () => drag(-200, 0, { isPrimary: false })],
        ['a touch the browser took for the page’s scroll', () => {
          touch('pointerdown', 200, 300)
          touch('pointercancel', 200, 380)
          touch('pointerup', 80, 300)
        }],
        ['the lifting of another finger than was put down', () => {
          touch('pointerdown', 200, 300)
          touch('pointerup', 80, 300, { pointerId: 8 })
        }],
      ]
      for (const [what, move] of NOT_A_TURN) {
        move()
        expect(pressed()).withContext(what).toEqual(BOTH_ON_OFF)
      }
      expect(told()).toBe('')
    })

    it('lets the browser scroll the page under a finger: the views take a sideways touch and no other', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      // The rule is the style sheet's (`touch-action: pan-y`); the frame cancels no touch and no scroll.
      const cancelled = (kind: string) => {
        const event = new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true })
        host.querySelector('.mf-views .on .mapfig').dispatchEvent(event)
        return event.defaultPrevented
      }
      expect(['pointerdown', 'pointermove', 'pointerup'].map(cancelled)).toEqual([false, false, false])
    })

    it('gives the keyboard to the chip of the view that is on when what had it is no longer shown', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      chip('Range (books)').click()
      const i = host.querySelector<HTMLButtonElement>('.mf-range button.i')
      i.focus()
      expect(document.activeElement).toBe(i)

      arrow('Next map').focus()
      arrow('Next map').click()
      // The arrow is still shown, and keeps it.
      expect(document.activeElement).toBe(arrow('Next map'))

      chip('Range (books)').click()
      i.focus()
      // A finger turns the frame while the keyboard is on a small "i" of the view that goes.
      touch('pointerdown', 200, 300)
      touch('pointerup', 100, 300)
      expect(pressed()).toEqual(BOTH_ON_OFF)
      expect(document.activeElement).toBe(chip('Sightings'))
    })

    // A box behind a small "i" stands after the part, outside the view its "i" is in. A press beside an
    // open box closes it by the browser's own doing; a key on a chip does not.
    it('closes an open box of the view it turns away, and opens none', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      chip('Range (books)').click()
      const i = host.querySelector<HTMLButtonElement>('.mf-range button[popovertarget]')
      const box = document.getElementById(i.getAttribute('popovertarget'))
      expect(host.contains(box)).toBeTrue()
      expect(box.closest('.map-frame')).toBeNull()
      const open = () => Array.from(host.querySelectorAll('[popover]')).filter(one => one.matches(':popover-open')).map(one => one.id)
      box.showPopover()
      expect(open()).toEqual([box.id])

      chip('Sightings').click()
      expect(pressed()).toEqual(BOTH_ON_OFF)
      expect(open()).toEqual([])

      chip('Range (books)').click()
      expect(open()).toEqual([])
      // By an arrow and by a finger as by a chip.
      box.showPopover()
      arrow('Next map').click()
      expect(open()).toEqual([])
      chip('Range (books)').click()
      box.showPopover()
      touch('pointerdown', 200, 300)
      touch('pointerup', 100, 300)
      expect(pressed()).toEqual(BOTH_ON_OFF)
      expect(open()).toEqual([])
    })

    it('opens with the sightings on every page: nothing is kept of a switch', () => {
      const [first, second] = SHIPPED
      draw(first, seenOf(first))
      chip('Range (books)').click()

      draw(second, seenOf(second))
      expect(pressed()).toEqual(BOTH_ON_OFF)
      draw(first, seenOf(first))
      expect(pressed()).toEqual(BOTH_ON_OFF)
      expect(told()).toBe('')
    })
  })

  describe('one base', () => {
    it('has the lands of the world in the page once, in the map of the view that is on, and they go with the view', () => {
      const side = SHIPPED[0]
      draw(side, seenOf(side))
      expect(twice()).toEqual([])
      expect([lands(SEEN), lands(RANGE)]).toEqual([[], []])

      watcher().near(host.querySelector(SEEN))
      http.expectOne(MAP_BASE).flush(BASE)
      expect([lands(SEEN), lands(RANGE)]).toEqual([['coast', 'land'], []])
      expect(twice()).toEqual([])

      chip('Range (books)').click()
      expect([lands(SEEN), lands(RANGE)]).toEqual([[], ['coast', 'land']])
      expect(twice()).toEqual([])
      // Between the two marks of the map's place, as when the lands arrive there.
      const group = host.querySelector(`${RANGE} g.rm-b`)
      const marks = Array.from(group.childNodes).filter(node => node.nodeType === Node.COMMENT_NODE)
      expect(marks.map(mark => (mark as Comment).data)).toEqual(['base', '/base'])
      expect(marks[0].compareDocumentPosition(group.querySelector('g.coast')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(marks[1].compareDocumentPosition(group.querySelector('g.land')) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()

      arrow('Next map').click()
      expect([lands(SEEN), lands(RANGE)]).toEqual([['coast', 'land'], []])
      expect(twice()).toEqual([])
      // The same nodes, moved: asked for once.
      http.expectNone(() => true)
      expect(said).not.toHaveBeenCalled()
    })

    it('puts lands that arrive after a switch into the map that is shown then', () => {
      const side = SHIPPED[0]
      draw(side, seenOf(side))
      watcher().near(host.querySelector(SEEN))
      const asked = http.expectOne(MAP_BASE)
      chip('Range (books)').click()
      // The other map comes near when it is shown; the lands are on their way already.
      watcher().near(host.querySelector(RANGE))
      http.expectNone(() => true)

      asked.flush(BASE)
      expect([lands(SEEN), lands(RANGE)]).toEqual([[], ['coast', 'land']])
      expect(twice()).toEqual([])
    })

    it('asks for the lands when the map of the view that is on comes near, and when the other is turned to', () => {
      const side = SHIPPED[0]
      draw(side, seenOf(side))
      expect(watcher().watched).toContain(host.querySelector(SEEN))
      expect(watcher().watched).toContain(host.querySelector(RANGE))
      http.expectNone(() => true)

      // A map that is not shown is nowhere, and near no screen: a browser says so when it is turned to.
      chip('Range (books)').click()
      watcher().near(host.querySelector(RANGE))
      http.expectOne(MAP_BASE).flush(BASE)
      expect([lands(SEEN), lands(RANGE)]).toEqual([[], ['coast', 'land']])
    })

    it('asks for the lands of the view that is on when the page is about to be printed', () => {
      const side = SHIPPED[0]
      draw(side, seenOf(side))
      chip('Range (books)').click()

      window.dispatchEvent(new Event('beforeprint'))
      http.expectOne(MAP_BASE).flush(BASE)
      expect([lands(SEEN), lands(RANGE)]).toEqual([[], ['coast', 'land']])
    })
  })

  describe('on the page of a bird without sightings', () => {
    it('is not there: the part is the part of today, with no chip and no arrow', () => {
      for (const side of SHIPPED) {
        const before = today(side)
        fixture.componentRef.setInput('side', { ...side })
        fixture.detectChanges()

        expect(host.innerHTML).withContext(side.slug).toBe(before)
        expect(host.querySelector('.map-frame, .mf-chip, .mf-arrow, .mf-view, .mf-said')).withContext(side.slug).toBeNull()
        const read = new DOMParser().parseFromString(`<!doctype html><body>${side.part}${side.boxes}`, 'text/html').body
        expect(Array.from(host.querySelectorAll('*')).map(e => e.localName)).withContext(side.slug)
          .toEqual(Array.from(read.querySelectorAll('*')).map(e => e.localName))
      }
    })

    it('goes when the page moves on to such a bird, and comes for the next that has sightings', () => {
      const [first, second] = SHIPPED
      draw(first, seenOf(first))
      expect(frame()).not.toBeNull()

      draw(second, null)
      expect(frame()).toBeNull()
      expect(host.innerHTML).toBe(today({ ...second }))

      draw(first, seenOf(first))
      expect(frame()).not.toBeNull()
      draw(null, null)
      expect(host.innerHTML).toBe('')
    })
  })

  describe('on the page of a bird that has sightings and no part about the bird', () => {
    it('stands alone under a heading of its own, with no chip, no arrow and nothing to tell', () => {
      draw(null, ALONE)

      expect(Array.from(host.children).map(e => `${e.localName}.${e.className}`)).toEqual(['main.bird sx'])
      const section = host.querySelector('main > section')
      expect(section.className).toBe('part sx-part sx-seen first')
      expect(Array.from(section.children).map(e => `${e.localName}.${e.className}`)).toEqual(['h2.', 'div.map-frame mf-alone'])
      expect(section.querySelector('h2').textContent).toBe('Sightings')
      expect(host.querySelector('.mf-chips, .mf-chip, .mf-arrow, .mf-said, button')).toBeNull()
      expect(on()).toEqual(['mf-view mf-seen'])
      const read = new DOMParser().parseFromString(`<!doctype html><body>${ALONE.piece}`, 'text/html').body
      expect(host.querySelector('.mf-seen').innerHTML).toBe(read.innerHTML.trim())
      expect(host.getAttribute('lang')).toBe('en')
      expect(said).not.toHaveBeenCalled()
    })

    it('gets the lands when its map comes near, and no finger turns it', () => {
      draw(null, ALONE)
      http.expectNone(() => true)

      watcher().near(host.querySelector(SEEN))
      http.expectOne(MAP_BASE).flush(BASE)
      expect(lands(SEEN)).toEqual(['coast', 'land'])
      expect(twice()).toEqual([])

      const map = host.querySelector('.mapfig')
      const touch = (kind: string, x: number) => map.dispatchEvent(
        new PointerEvent(kind, { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: 300 }))
      touch('pointerdown', 300)
      touch('pointerup', 100)
      expect(on()).toEqual(['mf-view mf-seen'])
      expect(lands(SEEN)).toEqual(['coast', 'land'])
    })

    it('stands at the end of a part that has no range map, alone under its heading', () => {
      const side = SHIPPED[0]
      const part = new DOMParser().parseFromString(`<!doctype html><body>${side.part}`, 'text/html').body
      part.querySelector('section.sx-range').remove()
      const without = { ...side, part: part.innerHTML }
      const before = today(without)

      draw(without, seenOf(side))
      const last = host.querySelector('main.bird').lastElementChild
      expect(last.className).toBe('part sx-part sx-seen')
      expect(last.querySelector('h2').textContent).toBe('Sightings')
      expect(host.querySelector('.mf-chips, .mf-arrow')).toBeNull()
      last.remove()
      expect(host.innerHTML).toBe(before)
    })

    // No part of the site is without its `main`; a part that were would still be the part.
    it('stands after a part that has neither a range map nor the part’s own `main`, and takes nothing of it away', () => {
      const side = SHIPPED[0]
      const part = new DOMParser().parseFromString(`<!doctype html><body>${side.part}`, 'text/html').body
      part.querySelector('section.sx-range').remove()
      const main = part.querySelector('main.bird')
      main.replaceWith(...Array.from(main.childNodes))
      const without = { ...side, part: part.innerHTML }
      const before = today(without)
      expect(before).toContain('sx-part')
      expect(host.querySelector('main.bird')).toBeNull()

      draw(without, seenOf(side))
      const alone = host.querySelector('main.bird')
      expect(alone.querySelector('h2').textContent).toBe('Sightings')
      expect(alone.querySelector('.map-frame.mf-alone svg.seenmap')).not.toBeNull()
      alone.remove()
      expect(host.innerHTML).toBe(before)
      expect(said).not.toHaveBeenCalled()
    })
  })

  describe('a piece that is not a map of sightings', () => {
    const side = SHIPPED[0]
    const good = seenOf(side)
    const RAN = 'window.sightingsRan = true'
    const into = (place: string, more: string, after = true) => good.piece.replace(place, after ? place + more : more + place)
    const REFUSED: [string, string, RegExp][] = [
      ['a script', into('</figure>', `<script>${RAN}</script>`), /<script>/],
      ['a script inside the map', into('</svg>', `<script>${RAN}</script>`, false), /<script>/],
      ['a handler', into('<figure class="mapfig"', ` onclick="${RAN}"`), /a handler: onclick/],
      ['a handler on a picture that cannot load', into('</figure>', `<img alt="" src="x" onerror="${RAN}">`, false),
        /a handler: onerror|a picture with an address of its own/],
      ['a link that runs a script', into('Sightings: a made-up credit.', `<a href="javascript:${RAN}">x</a>`),
        /neither a place of the page nor an https address/],
      ['a link', into('Sightings: a made-up credit.', '<a href="https://doi.org/10.15468/dl.made-up">a made-up credit</a>'),
        /a link, a button or a picture/],
      ['a button', into('</figure>', '<button type="button">i</button>'), /a link, a button or a picture/],
      ['the band of a made-up map',
        into('</svg>', '<g class="stamp"><rect width="100" height="9"/><text>Made-up counts, not data</text></g>', false), /<rect>|<text>/],
      ['a rule for the page around it', good.piece.replace('<style>', '<style>body{display:none}'), /./],
      ['two pieces', good.piece + good.piece.replace(/made-up|trumpeter-swan/g, 'another'), /not one piece of a page/],
      ['something that is no piece', '<p class="seen">Recorded sightings</p>', /not one piece of a page/],
      ['nothing', '', /not one piece of a page/],
      ['an id that the part has', good.piece.replace(`id="seen-${side.slug}"`, 'id="range"'), /an id of it is an id of the part/],
    ]
    for (const [what, markup, why] of REFUSED) {
      it(`is not drawn when it holds ${what}: the page is the page without it, and says why`, () => {
        const before = today(side)
        delete (window as unknown as { sightingsRan?: boolean }).sightingsRan
        draw({ ...side }, { ...good, piece: markup })

        expect(host.innerHTML).toBe(before)
        expect(frame()).toBeNull()
        expect(said).toHaveBeenCalledTimes(1)
        expect(said.calls.mostRecent().args[0]).toMatch(/^The map of recorded sightings was not drawn \(trumpeter-swan\): /)
        expect(said.calls.mostRecent().args[0]).toMatch(why)
        expect((window as unknown as { sightingsRan?: boolean }).sightingsRan).toBeUndefined()
      })
    }

    it('leaves a page without the part empty', () => {
      draw(null, { ...ALONE, piece: ALONE.piece.replace('</figure>', '</figure><script>window.sightingsRan = true</script>') })

      expect(host.innerHTML).toBe('')
      expect(said).toHaveBeenCalledTimes(1)
    })
  })

  describe('the frame’s words', () => {
    const GERMAN = {
      Sightings: 'Sichtungen', 'Range (books)': 'Verbreitung (Bücher)', 'Previous map': 'Vorige Karte', 'Next map': 'Nächste Karte',
      Map: 'Karte', 'Map shown: {view}': 'Gezeigte Karte: {view}', [HEAD]: 'Gemeldete Sichtungen seit 2000',
      [COUNTED]: 'Gezählt je halbem Grad.',
    }
    const words = () => ({
      chips: chips().map(button => button.textContent),
      group: host.querySelector('.mf-chips').getAttribute('aria-label'),
      arrows: Array.from(host.querySelectorAll('.mf-arrow')).map(button => button.getAttribute('aria-label')),
      head: host.querySelector('.seen-head [data-label]').textContent,
      counted: host.querySelector('.seen-credit [data-label]').textContent,
    })

    it('are the six that the frame names, in English until a language has them', () => {
      expect(Object.values(FRAME_WORDS)).toEqual(['Sightings', 'Range (books)', 'Previous map', 'Next map', 'Map', 'Map shown: {view}'])
      draw(SHIPPED[0], seenOf(SHIPPED[0]))

      expect(words()).toEqual({
        chips: ['Sightings', 'Range (books)'], group: 'Map', arrows: ['Previous map', 'Next map'], head: HEAD, counted: COUNTED,
      })
      // English inside a part that says it is English: no word says another language.
      expect(host.querySelectorAll('.map-frame [lang]').length).toBe(0)
    })

    it('go through the translation with the piece’s own, follow a language that arrives late, and a bird’s texts do not', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      speak({ ...GERMAN, 'Left out here: 3 records in 3 hexagons.': 'NEVER', 'Sightings: a made-up credit.': 'NEVER', [DARKER]: '' })

      expect(words()).toEqual({
        chips: ['Sichtungen', 'Verbreitung (Bücher)'], group: 'Karte', arrows: ['Vorige Karte', 'Nächste Karte'],
        head: 'Gemeldete Sichtungen seit 2000', counted: 'Gezählt je halbem Grad.',
      })
      // A word the language has says the site's language, inside a part that says English.
      expect(chips().map(button => button.getAttribute('lang'))).toEqual(['de', 'de'])
      expect(host.querySelector('.seen-head [data-label]').getAttribute('lang')).toBe('de')
      // A word the language lacks stays English and says nothing; a text of the bird's record is never handed over.
      expect(host.querySelector('.seen-line [data-label]').textContent).toBe(DARKER)
      expect(host.querySelector('.seen-line [data-label]').hasAttribute('lang')).toBeFalse()
      expect(host.querySelector('[data-seen="left-out"]').textContent).toBe('Left out here: 3 records in 3 hexagons.')
      expect(host.querySelector('[data-seen="credit"]').textContent).toBe('Sightings: a made-up credit.')

      // Back to English: the words and the marks go.
      speak({}, 'en')
      expect(words().chips).toEqual(['Sightings', 'Range (books)'])
      expect(host.querySelectorAll('.map-frame [lang]').length).toBe(0)
    })

    it('tell a screen reader which map is shown in the language of the site, marked so', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      speak(GERMAN)
      chip('Verbreitung (Bücher)').click()
      expect(told()).toBe('Gezeigte Karte: Verbreitung (Bücher)')
      expect(host.querySelector('.mf-said').getAttribute('lang')).toBe('de')

      // A language that has the chip's word and not the sentence: the sentence is English, and says nothing of a language.
      speak({ Sightings: 'Sichtungen' })
      chip('Sichtungen').click()
      expect(told()).toBe('Map shown: Sichtungen')
      expect(host.querySelector('.mf-said').hasAttribute('lang')).toBeFalse()
    })

    it('do not use a translation of the sentence that has lost the place of the map’s name', () => {
      draw(SHIPPED[0], seenOf(SHIPPED[0]))
      speak({ ...GERMAN, 'Map shown: {view}': 'Gezeigte Karte' })

      arrow('Nächste Karte').click()
      expect(told()).toBe('Map shown: Verbreitung (Bücher)')
    })

    it('are the heading of a map that stands alone, in the language of the site', () => {
      draw(null, ALONE)
      speak(GERMAN)

      const heading = host.querySelector('section.sx-seen > h2')
      expect([heading.textContent, heading.getAttribute('lang')]).toEqual(['Sichtungen', 'de'])
    })
  })
})
