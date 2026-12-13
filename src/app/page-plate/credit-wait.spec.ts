import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { CREDIT_WITHIN, PagePlates, Plate } from './page-plates.service'
import { PLATE_PACK, PlatePack } from '../plates/plates.service'

// A card's page waits for the credit of its plate before it shows itself, so that the credit is
// there when the page is first seen and the page need hold no room for it (the page's own specs and
// e2e/credits-gap.spec.ts hold the page). `PagePlates.settled()` is what the page waits for: it
// answers once, when what `plateOf()` says of the card is settled or when the files have had their
// time. A stand-in pack of two plates, as in page-plate.spec.ts; the second pack frames its birds,
// so its plates need the file of boxes as well.
const STAND_IN: PlatePack = {
  cards: { 2: true, 2000: true },
  picture: id => `assets/cards/birds/${id}.webp`,
  credits: 'stand-in/plates.json',
}
const FRAMED: PlatePack = { ...STAND_IN, boxes: 'stand-in/plate-boxes.json', frames: 'PP' }
const CREDITS = { plates: {
  2: {
    artist: 'A. Painter', year: '1850', source: 'Wikimedia Commons',
    page: 'https://commons.wikimedia.org/wiki/File:Stand-in.jpg', ground: 'artist',
  },
  2000: {
    artist: 'B. Engraver', year: 'c. 1800', source: 'Wikimedia Commons',
    page: 'https://commons.wikimedia.org/wiki/File:Stand-in_2.jpg', ground: 'before-1870',
  },
} }
const BOXES = { boxes: { 2: [10, 10, 300, 300], 2000: [20, 20, 200, 300] } }

describe('the wait for the credit of a card\'s plate', () => {
  let http: HttpTestingController
  let plates: PagePlates

  const configure = (pack: PlatePack) => {
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({ initialState: { app: { assetPack: 'silhouette' } } }),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATE_PACK, useValue: pack },
      ],
    })
    http = TestBed.inject(HttpTestingController)
    plates = TestBed.inject(PagePlates)
  }
  /** What a page that waits is told, as it is told it: nothing yet, or the one answer. */
  const wait = (id: number) => {
    const told: boolean[] = []
    const waiting = plates.settled(id).subscribe(answer => told.push(answer))
    return { told, waiting }
  }

  beforeEach(() => {
    configure(STAND_IN)
    jasmine.clock().install()
    jasmine.clock().mockDate()
  })

  afterEach(() => {
    jasmine.clock().uninstall()
  })

  it('answers at once for a card the pack has no plate for, and asks for nothing', () => {
    expect(wait(3).told).toEqual([true])
    http.expectNone(() => true)
  })

  it('answers when the credit comes, once, and at once for every card after that', () => {
    const { told } = wait(2)
    expect(told).toEqual([])
    jasmine.clock().tick(CREDIT_WITHIN - 1)
    expect(told).toEqual([])
    http.expectOne('stand-in/plates.json').flush(CREDITS)
    expect(told).toEqual([true])
    // The limit that was running is given up with the answer.
    jasmine.clock().tick(CREDIT_WITHIN)
    expect(told).toEqual([true])

    // The next card of the visit: the file is here, and so is the answer, before anything else runs.
    expect(wait(2000).told).toEqual([true])
    http.expectNone(() => true)
  })

  it('counts a file that cannot be fetched as an answer: the plate\'s place is given up, '
    + 'and the next card waits for a file asked for anew', () => {
    const first = wait(2)
    http.expectOne('stand-in/plates.json').flush('', { status: 503, statusText: 'Service Unavailable' })
    expect(first.told).toEqual([true])
    let plate: Plate | null | undefined
    plates.plateOf(2).subscribe(answer => plate = answer)
    http.expectOne('stand-in/plates.json').flush('', { status: 503, statusText: 'Service Unavailable' })
    expect(plate).toBeNull()

    // Long after: the request that failed is forgotten, so this card has the whole limit for a new one.
    jasmine.clock().tick(10 * CREDIT_WITHIN)
    const next = wait(2000)
    expect(next.told).toEqual([])
    jasmine.clock().tick(CREDIT_WITHIN - 1)
    expect(next.told).toEqual([])
    http.expectOne('stand-in/plates.json').flush(CREDITS)
    expect(next.told).toEqual([true])
  })

  it('gives files that do not answer up at the limit, and holds no later card for them', () => {
    const first = wait(2)
    const request = http.expectOne('stand-in/plates.json')
    jasmine.clock().tick(CREDIT_WITHIN - 1)
    expect(first.told).toEqual([])
    jasmine.clock().tick(1)
    expect(first.told).toEqual([false])

    // The request is still out. It has had its time: the next card waits no longer than a timer of no length takes.
    expect(request.cancelled).toBe(false)
    const second = wait(2000)
    expect(second.told).toEqual([])
    jasmine.clock().tick(1)
    expect(second.told).toEqual([false])
    http.expectNone('stand-in/plates.json')

    // The request went on, and the page that is open has the credit when it comes.
    const seen: (Plate | null)[] = []
    plates.plateOf(2000).subscribe(plate => seen.push(plate))
    expect(seen.map(plate => plate?.credit ?? null)).toEqual([null])
    request.flush(CREDITS)
    expect(seen.at(-1).credit.artist).toBe('B. Engraver')
    expect(wait(2).told).toEqual([true])
  })

  it('counts the limit from when a page first waited, so a second card that waits meanwhile has what is left of it', () => {
    const first = wait(2)
    jasmine.clock().tick(CREDIT_WITHIN - 1000)
    const second = wait(2000)
    jasmine.clock().tick(999)
    expect([first.told, second.told]).toEqual([[], []])
    jasmine.clock().tick(1)
    expect([first.told, second.told]).toEqual([[false], [false]])
    http.expectOne('stand-in/plates.json')
  })

  it('does not wait longer than the limit when the clock is set back', () => {
    const first = wait(2)
    first.waiting.unsubscribe()
    jasmine.clock().mockDate(new Date(Date.now() - 60_000))
    const second = wait(2000)
    jasmine.clock().tick(CREDIT_WITHIN)
    expect(second.told).toEqual([false])
    http.expectOne('stand-in/plates.json')
  })

  it('waits for the file of boxes as well, where the pack frames its birds: a plate without its box is no plate', () => {
    configure(FRAMED)
    const first = wait(2)
    http.expectOne('stand-in/plates.json').flush(CREDITS)
    expect(first.told).toEqual([])
    http.expectOne('stand-in/plate-boxes.json').flush(BOXES)
    expect(first.told).toEqual([true])

    // Boxes that cannot be fetched are an answer too, and the next card waits for boxes asked for anew.
    configure(FRAMED)
    const failed = wait(2)
    http.expectOne('stand-in/plates.json').flush(CREDITS)
    http.expectOne('stand-in/plate-boxes.json').flush('', { status: 503, statusText: 'Service Unavailable' })
    expect(failed.told).toEqual([true])
    jasmine.clock().tick(10 * CREDIT_WITHIN)
    const next = wait(2000)
    expect(next.told).toEqual([])
    jasmine.clock().tick(CREDIT_WITHIN - 1)
    expect(next.told).toEqual([])
    http.expectOne('stand-in/plate-boxes.json').flush(BOXES)
    expect(next.told).toEqual([true])
  })

  it('ends its clock when the page that waited is gone', () => {
    const { told, waiting } = wait(2)
    waiting.unsubscribe()
    jasmine.clock().tick(CREDIT_WITHIN)
    expect(told).toEqual([])
    // The request outlives the page that made it: the next page finds the file on its way or here.
    const request = http.expectOne('stand-in/plates.json')
    expect(request.cancelled).toBe(false)
  })
})
