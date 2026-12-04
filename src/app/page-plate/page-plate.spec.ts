import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { firstValueFrom } from 'rxjs'
import { PagePlateComponent } from './page-plate.component'
import { PLATE_PACK, PagePlates, Plate, PlatePack, creditLine } from './page-plates.service'
import { TranslatePipe } from '../translate.pipe'
import ExtraAssets from '../../assets/data/extra-assets.json'
import { birdCards } from '../store/card-data'

// A stand-in pack of two plates: one for a bird, one for a hummingbird card. The pictures are two the
// site has anyway (the cards' silhouettes), so the browser the specs run in has something to load.
const STAND_IN: PlatePack = {
  cards: { 2: true, 2000: true },
  picture: id => `assets/cards/birds/${id}.webp`,
  credits: 'stand-in/plates.json',
}
const CREDITS = {
  about: 'A stand-in for the file of credits.',
  plates: {
    2: {
      artist: 'A. Painter', work: 'Birds of a Stand-in Land', year: '1850',
      page: 'https://commons.wikimedia.org/wiki/File:Stand-in_plate_2.jpg', ground: 'artist',
    },
    2000: {
      artist: 'B. Engraver', year: 'c. 1800', page: 'https://commons.wikimedia.org/wiki/File:Stand-in_plate_2000.jpg',
      ground: 'before-1870', also: ['Calliphlox mitchellii'],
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

describe('the plate of a card\'s page', () => {
  let http: HttpTestingController

  const configure = (pack?: PlatePack) => {
    TestBed.configureTestingModule({
      declarations: [PagePlateComponent],
      providers: [
        provideMockStore({ initialState: { app: { translatedContent: {} } } }),
        provideHttpClient(),
        provideHttpClientTesting(),
        TranslatePipe,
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

      const woodpecker = firstValueFrom(plates.plateOf(2))
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      expect(await woodpecker).toEqual({ picture: 'assets/cards/birds/2.webp', credit: CREDITS.plates[2] })

      // The file is asked for once: the second card's credit comes from the same answer.
      expect(await firstValueFrom(plates.plateOf(2000))).toEqual({ picture: 'assets/cards/birds/2000.webp', credit: CREDITS.plates[2000] })
      // A card the pack does not list has none, and the file would not have been asked for either.
      expect(await firstValueFrom(plates.plateOf(3))).toBeNull()
    })

    it('answers none for a picture without a credit: the one is never shown without the other', async () => {
      configure({ ...STAND_IN, cards: { 2: true, 2000: true, 3: true } })
      const plates = TestBed.inject(PagePlates)

      const uncredited = firstValueFrom(plates.plateOf(3))
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      expect(await uncredited).toBeNull()
    })

    it('answers none when the credits cannot be fetched, and asks again for the next card', async () => {
      configure(STAND_IN)
      const plates = TestBed.inject(PagePlates)

      const offline = firstValueFrom(plates.plateOf(2))
      http.expectOne('stand-in/plates.json').flush(null, { status: 504, statusText: 'Gateway Timeout' })
      expect(await offline).toBeNull()

      const online = firstValueFrom(plates.plateOf(2))
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      expect((await online).credit.artist).toBe('A. Painter')
    })

    it('does not look at which pictures the visitor has chosen for the cards', async () => {
      configure(STAND_IN)
      const plates = TestBed.inject(PagePlates)
      const store = TestBed.inject(MockStore)

      for (const assetPack of ['silhouette', 'robbie', 'plates']) {
        store.setState({ app: { translatedContent: {}, assetPack } })
        const plate = firstValueFrom(plates.plateOf(2))
        http.match('stand-in/plates.json').forEach(request => request.flush(CREDITS))
        expect((await plate)?.picture).toBe('assets/cards/birds/2.webp')
      }
    })

    it('writes the credit as artist, work and year, leaving out what is not known', () => {
      expect(creditLine(CREDITS.plates[2])).toBe('A. Painter · Birds of a Stand-in Land · 1850')
      expect(creditLine(CREDITS.plates[2000])).toBe('B. Engraver · c. 1800')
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

      // The credit is there from the start, and so is the picture's place, at the plate's shape.
      expect(el.querySelector('figcaption .credit').textContent.trim())
        .toBe('A. Painter · Birds of a Stand-in Land · 1850 · public domain')
      const link = el.querySelector<HTMLAnchorElement>('figcaption a')
      expect(link.textContent.trim()).toBe('Scan on Wikimedia Commons')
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

      expect(el.querySelector('figcaption .credit').textContent.trim()).toBe('B. Engraver · c. 1800 · public domain')
      expect(el.querySelector('figcaption .also').textContent.trim()).toBe('Also on the plate: Calliphlox mitchellii')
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
