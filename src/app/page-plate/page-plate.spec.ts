import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { firstValueFrom, lastValueFrom } from 'rxjs'
import { take, toArray } from 'rxjs/operators'
import { PagePlateComponent } from './page-plate.component'
import { PagePlates, Plate } from './page-plates.service'
import { GROUND_TEXT, PLATE_PACK, PlateCredit, PlatePack, creditLine, groundDetail } from '../plates/plates.service'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { birdCards } from '../store/card-data'

// A stand-in pack of two plates: one for a bird, one for a hummingbird card. The pictures are two the
// site has anyway (the cards' silhouettes), so the browser the specs run in has something to load.
// The plates the site ships are held to the same things in src/app/plates/plates.spec.ts.
const STAND_IN: PlatePack = {
  cards: { 2: true, 2000: true },
  picture: id => `assets/cards/birds/${id}.webp`,
  credits: 'stand-in/plates.json',
}
const CREDITS: { about: string, plates: Record<number, PlateCredit> } = {
  about: 'A stand-in for the file of credits.',
  plates: {
    2: {
      artist: 'A. Painter', work: 'Birds of a Stand-in Land', year: '1850', source: 'Wikimedia Commons',
      page: 'https://commons.wikimedia.org/wiki/File:Stand-in_plate_2.jpg', ground: 'artist', last: 'A. Painter', died: 1890,
    },
    2000: {
      artist: 'B. Engraver', year: 'c. 1800', source: 'A Stand-in Library',
      page: 'https://library.example/stand-in/leaf/2000', ground: 'before-1870', also: ['Calliphlox mitchellii'],
    },
  },
}

const until = async (done: () => boolean, what: string) => {
  for (let i = 0; i < 200; i++) {
    if (done())
      return
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw new Error(`waited 5 s for ${what}`)
}
const frames = (count: number) => new Promise<void>(resolve => {
  const next = (left: number) => left ? requestAnimationFrame(() => next(left - 1)) : resolve()
  next(count)
})

// What the browser has asked for since `listen()`. Not `performance.getEntriesByType('resource')`:
// that list stops at 250 entries, which a run of every spec passes, and from then on it would say
// of every picture that it was never asked for. An observer is told of each request whatever the
// list holds.
const asked: string[] = []
let listener: PerformanceObserver | undefined
const listen = () => {
  asked.length = 0
  listener = new PerformanceObserver(list => asked.push(...list.getEntries().map(entry => entry.name)))
  listener.observe({ type: 'resource' })
}
const requested = (address: string) => {
  asked.push(...listener.takeRecords().map(entry => entry.name))
  return asked.some(name => name.endsWith(address))
}

// The answer once the file of credits has been heard from: what follows the plate's place.
const answer = (plates: PagePlates, id: number) =>
  lastValueFrom(plates.plateOf(id).pipe(take(2), toArray())).then(seen => seen[seen.length - 1])

describe('the plate of a card\'s page', () => {
  let http: HttpTestingController

  // The plate is shown to every visitor, whatever they chose for the cards, so the choice here is
  // the one of a visitor who chose nothing. The store is there for the words alone.
  const configure = (pack?: PlatePack, assetPack = 'silhouette') => {
    TestBed.configureTestingModule({
      declarations: [PagePlateComponent, ...WORDS],
      providers: [
        provideMockStore({ initialState: { app: { translatedContent: {}, assetPack } } }),
        provideHttpClient(),
        provideHttpClientTesting(),
        TranslatePipe,
        // The caption's way to the list of every credit opens a dialog, which is not under test here.
        { provide: MatDialog, useValue: { open: () => undefined } },
        ...(pack ? [{ provide: PLATE_PACK, useValue: pack }] : []),
      ],
      // The link's icon comes from Material's registry, which is not what is under test.
      schemas: [NO_ERRORS_SCHEMA],
    })
    http = TestBed.inject(HttpTestingController)
  }

  // Not every spec asks for anything, and they run in any order.
  afterEach(() => {
    http?.verify()
    http = undefined
  })

  describe('is there a plate for this card, and what is its credit', () => {
    it('answers none for a card the site has no plate for, without asking for anything', async () => {
      configure()
      const plates = TestBed.inject(PagePlates)
      // The plates the build ships are the `plates` entry of extra-assets.json. Where there is no such
      // entry, that is every card.
      const shipped: Record<string, unknown> = (ExtraAssets as Record<string, Record<string, unknown>>)['plates'] ?? {}
      const without = birdCards.map(card => card.id).filter(id => !shipped[id])
      expect(without.length).toBeGreaterThan(0)

      for (const id of without)
        expect(await firstValueFrom(plates.plateOf(id))).toBeNull()
      http.expectNone(() => true)
    })

    it('answers with the picture and the credit of a card that has one', async () => {
      configure(STAND_IN)
      const plates = TestBed.inject(PagePlates)

      // At once the plate's place, without a credit and so without a picture to show; the credit follows.
      const woodpecker = lastValueFrom(plates.plateOf(2).pipe(take(2), toArray()))
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      expect(await woodpecker).toEqual([
        { picture: 'assets/cards/birds/2.webp', credit: null },
        { picture: 'assets/cards/birds/2.webp', credit: CREDITS.plates[2] },
      ])

      // The file is asked for once: the second card's credit comes from the same answer.
      expect(await answer(plates, 2000)).toEqual({ picture: 'assets/cards/birds/2000.webp', credit: CREDITS.plates[2000] })
      // A card the pack does not list has none, and the file would not have been asked for either.
      expect(await firstValueFrom(plates.plateOf(3))).toBeNull()
    })

    it('answers none for a picture without a credit: the one is never shown without the other', async () => {
      configure({ ...STAND_IN, cards: { 2: true, 2000: true, 3: true } })
      const plates = TestBed.inject(PagePlates)

      const uncredited = answer(plates, 3)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      expect(await uncredited).toBeNull()
    })

    it('answers none when the credits cannot be fetched, and asks again for the next card', async () => {
      configure(STAND_IN)
      const plates = TestBed.inject(PagePlates)

      const offline = answer(plates, 2)
      http.expectOne('stand-in/plates.json').flush(null, { status: 504, statusText: 'Gateway Timeout' })
      expect(await offline).toBeNull()

      const online = answer(plates, 2)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      expect((await online).credit.artist).toBe('A. Painter')
    })

    // The plate of a card's page is not a matter of the "Bird display" list, which says how the cards
    // are painted. For a time it was: only a visitor who had chosen the plates there was shown one.
    it('answers with the plate whatever the visitor has chosen for the cards, and asks for the credits once', async () => {
      configure(STAND_IN, 'silhouette')
      const plates = TestBed.inject(PagePlates)
      const store = TestBed.inject(MockStore)

      const first = answer(plates, 2)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      expect(await first).toEqual({ picture: 'assets/cards/birds/2.webp', credit: CREDITS.plates[2] })

      for (const assetPack of ['robbie', 'plates', 'a pack the site no longer has', undefined, 'silhouette']) {
        store.setState({ app: { translatedContent: {}, assetPack } })
        expect(await answer(plates, 2)).withContext(String(assetPack))
          .toEqual({ picture: 'assets/cards/birds/2.webp', credit: CREDITS.plates[2] })
        http.expectNone('stand-in/plates.json')
      }
    })

    // A page that is open while the choice changes keeps its plate: one place, then one credit, and nothing after.
    it('says nothing new to an open page when the choice changes', () => {
      configure(STAND_IN, 'silhouette')
      const store = TestBed.inject(MockStore)
      const seen: unknown[] = []
      const page = TestBed.inject(PagePlates).plateOf(2).subscribe(plate => seen.push(plate))
      http.expectOne('stand-in/plates.json').flush(CREDITS)

      for (const assetPack of ['plates', 'robbie', 'silhouette'])
        store.setState({ app: { translatedContent: {}, assetPack } })

      expect(seen).toEqual([
        { picture: 'assets/cards/birds/2.webp', credit: null },
        { picture: 'assets/cards/birds/2.webp', credit: CREDITS.plates[2] },
      ])
      http.expectNone('stand-in/plates.json')
      page.unsubscribe()
    })

    it('writes the credit as artist, work and year, leaving out what is not known', () => {
      expect(creditLine(CREDITS.plates[2])).toBe('A. Painter · Birds of a Stand-in Land · 1850')
      expect(creditLine(CREDITS.plates[2000])).toBe('B. Engraver · c. 1800')
    })

    it('has words for every ground a plate can be in the public domain on, and names the artist only where that is the ground', () => {
      for (const ground of ['artist', 'before-1870', 'us-before-1929', 'old-publication', 'printed-by-1849'] as const)
        expect(GROUND_TEXT[ground]).withContext(ground).toMatch(/^Public domain: /)
      expect(groundDetail(CREDITS.plates[2])).toBe(' (A. Painter, 1890)')
      expect(groundDetail(CREDITS.plates[2000])).toBe('')
    })
  })

  describe('on the page', () => {
    let fixture: ComponentFixture<PagePlateComponent>
    let spacer: HTMLElement

    const show = (plate: Plate, name: string): HTMLElement => {
      // Far below the visible part of the page, as the plate is on a phone until the visitor scrolls.
      spacer = document.createElement('div')
      spacer.style.height = '5000px'
      document.body.appendChild(spacer)
      fixture = TestBed.createComponent(PagePlateComponent)
      fixture.componentInstance.plate = plate
      fixture.componentInstance.name = name
      fixture.nativeElement.style.width = '320px'
      fixture.detectChanges()
      return fixture.nativeElement
    }

    beforeEach(() => {
      configure(STAND_IN)
      window.scrollTo(0, 0)
      listen()
    })

    afterEach(() => {
      listener?.disconnect()
      spacer?.remove()
      window.scrollTo(0, 0)
    })

    it('shows the credit with the picture\'s place, and asks for the picture only when it comes into view', async () => {
      // A picture address of its own, so that no other spec's request can be taken for this one's.
      const plate: Plate = { picture: 'assets/cards/birds/2.webp?plate-in-view', credit: CREDITS.plates[2] }
      const el = show(plate, 'Acorn Woodpecker')

      // The credit is there from the start, and so is the picture's place, at the plate's shape:
      // who made it, where the scan is, and why it may be shown.
      expect(el.querySelector('figcaption .credit').textContent.trim()).toBe('A. Painter · Birds of a Stand-in Land · 1850')
      expect(el.querySelector('figcaption .source').textContent.trim()).toBe('Source: Wikimedia Commons')
      expect(el.querySelector('figcaption .ground').textContent.trim())
        .toBe('Public domain: the artist died more than 100 years ago (A. Painter, 1890)')
      // This ground says it all: no sentence beside it.
      expect(el.querySelector('figcaption .fact')).toBeNull()
      const link = el.querySelector<HTMLAnchorElement>('figcaption a')
      expect(link.textContent.trim()).toBe('Wikimedia Commons')
      expect(link.href).toBe('https://commons.wikimedia.org/wiki/File:Stand-in_plate_2.jpg')
      expect(link.target).toBe('_blank')
      expect(link.rel).toBe('noopener noreferrer')
      const frame = el.querySelector<HTMLElement>('.frame')
      expect(Math.round(frame.offsetHeight / frame.offsetWidth * 100)).toBe(Math.round(684 / 446 * 100))

      // Out of view: no picture in the page, and the browser has asked for none.
      expect(frame.getBoundingClientRect().top).toBeGreaterThan(window.innerHeight)
      await frames(5)
      fixture.detectChanges()
      expect(el.querySelector('img')).toBeNull()
      expect(requested(plate.picture)).toBe(false)

      // In view: the picture is asked for and drawn, and its place has not changed size.
      const before = frame.getBoundingClientRect().height
      frame.scrollIntoView()
      await until(() => {
        fixture.detectChanges()
        return el.querySelector('img')?.naturalWidth > 0
      }, 'the plate to load once it is in view')
      const img = el.querySelector('img')
      expect(img.getAttribute('src')).toBe(plate.picture)
      expect(img.alt).toBe('Acorn Woodpecker: A. Painter · Birds of a Stand-in Land · 1850')
      await until(() => requested(plate.picture), 'the request for the plate to be listed')
      expect(frame.getBoundingClientRect().height).toBe(before)
    })

    it('names the other species on the plate, where the credit lists any', () => {
      const el = show({ picture: 'assets/cards/birds/2000.webp?plate-also', credit: CREDITS.plates[2000] }, 'Amethyst Woodstar')

      expect(el.querySelector('figcaption .credit').textContent.trim()).toBe('B. Engraver · c. 1800')
      // The source is named as the credit names it: not every scan is on the same site.
      expect(el.querySelector('figcaption .source').textContent.trim()).toBe('Source: A Stand-in Library')
      expect(el.querySelector<HTMLAnchorElement>('figcaption a').href).toBe('https://library.example/stand-in/leaf/2000')
      expect(el.querySelector('figcaption .ground').textContent.trim())
        .toBe('Public domain: made before 1870, and the source states that its artist died more than 100 years ago')
      expect(el.querySelector('figcaption .also').textContent.trim()).toBe('Also on the plate: Calliphlox mitchellii')
    })

    // What a ground can have beside it, each a line of its own after the ground and before
    // whatever else the credit has.
    it('says after the ground what the ground has beside it for this plate', () => {
      const credit: PlateCredit = {
        artist: 'C. Painter', work: 'Birds of a Stand-in Marsh', year: '1918', source: 'A Stand-in Archive', scan: 'A Stand-in Library',
        page: 'https://archive.example/stand-in/leaf/45', ground: 'us-before-1929', last: 'C. Painter', died: 1927, rights: 'none',
        also: ['Calliphlox mitchellii'],
      }
      const el = show({ picture: 'assets/cards/birds/2.webp?plate-facts', credit }, 'Acorn Woodpecker')

      expect(Array.from(el.querySelectorAll('figcaption > span')).map(line => line.textContent.replace(/\s+/g, ' ').trim())).toEqual([
        'C. Painter · Birds of a Stand-in Marsh · 1918',
        'Scan: A Stand-in Library, via A Stand-in Archive',
        'Public domain: published in the United States before 1929',
        'C. Painter died in 1927.',
        'The source states no rights in its record of the book.',
        'Also on the plate: Calliphlox mitchellii',
      ])
    })

    it('says after the ground that the record of the book holds a copyright notice of long ago, with its year', () => {
      const credit: PlateCredit = {
        artist: 'C. Painter', work: 'Birds of a Stand-in Marsh', year: '1862', source: 'A Stand-in Archive', scan: 'A Stand-in Library',
        page: 'https://archive.example/stand-in/leaf/45', ground: 'us-before-1929', rights: 'notice', noticeYear: 1855,
      }
      const el = show({ picture: 'assets/cards/birds/2.webp?plate-notice', credit }, 'Acorn Woodpecker')

      expect(Array.from(el.querySelectorAll('figcaption > span')).map(line => line.textContent.replace(/\s+/g, ' ').trim())).toEqual([
        'C. Painter · Birds of a Stand-in Marsh · 1862',
        'Scan: A Stand-in Library, via A Stand-in Archive',
        'Public domain: published in the United States before 1929',
        'The source notes a copyright of 1855 in its record of the book and says nothing else about rights.',
      ])
    })

    it('waits again when the page moves on to another card\'s plate', async () => {
      const first: Plate = { picture: 'assets/cards/birds/2.webp?plate-first', credit: CREDITS.plates[2] }
      const second: Plate = { picture: 'assets/cards/birds/2000.webp?plate-second', credit: CREDITS.plates[2000] }
      const el = show(first, 'Acorn Woodpecker')
      el.querySelector('.frame').scrollIntoView()
      await until(() => {
        fixture.detectChanges()
        return !!el.querySelector('img')
      }, 'the first plate')

      // The page is scrolled back to its top for the next card, and the plate is out of view again.
      window.scrollTo(0, 0)
      fixture.componentRef.setInput('plate', second)
      fixture.componentRef.setInput('name', 'Amethyst Woodstar')
      fixture.detectChanges()
      await frames(5)
      fixture.detectChanges()
      expect(el.querySelector('img')).toBeNull()
      expect(requested(second.picture)).toBe(false)
      expect(el.querySelector('figcaption .credit').textContent).toContain('B. Engraver')
    })
  })
})
