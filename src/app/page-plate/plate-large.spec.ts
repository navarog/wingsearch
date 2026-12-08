import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { lastValueFrom } from 'rxjs'
import { take, toArray } from 'rxjs/operators'
import { PagePlateComponent } from './page-plate.component'
import { PagePlates, Plate } from './page-plates.service'
import { DENSE_SCREEN, GREATEST, PICTURE, PlateBox, STEPS, framesText, placing, placingBox } from './plate-frame'
import { PLATE_SCREEN } from './plate-screen'
import { PLATE_PACK, PlateCredit, PlatePack, UPSCALED } from '../plates/plates.service'
import { PlateCreditsDialogComponent } from '../plates/plate-credits-dialog.component'
import { initialState } from '../store/app.reducer'
import { TranslatePipe } from '../translate.pipe'
import ExtraAssets from '../../assets/data/extra-assets.json'
import PlateBoxes from '../../assets/data/plate-boxes.json'
import PlatesFile from '../../assets/data/plates.json'

// The larger picture of a plate on a card's page: the bird's box alone, with more pixels, which a
// screen with more device pixels than CSS pixels is given in place of the card's picture
// (scripts/plates/cut-plate.py makes it). Where it lies, who is told of it, and what the page
// draws. The test browser has one device pixel to a CSS pixel, so the specs hand the component a
// screen of their own, which says what they tell it to; what a real screen with more device pixels
// is given, and what goes to paper, is e2e/plate-large.spec.ts.

describe('the larger picture of a plate on a card\'s page', () => {
  // A stand-in pack of three plates that says where its birds are, as in plate-frame.spec.ts. One
  // plate has a larger picture from its scan, one an enlarged one, one none.
  const FRAMED: PlatePack = {
    cards: { 2: true, 10: true, 2000: true },
    picture: id => `assets/cards/birds/${id}.webp`,
    larger: id => `stand-in/large/${id}.webp`,
    credits: 'stand-in/plates.json',
    frames: framesText([98, 54, GREATEST]),
    boxes: 'stand-in/plate-boxes.json',
  }
  const BOXES: { boxes: Record<string, PlateBox> } = {
    boxes: { 2: [115, 101, 272, 340], 10: [73, 160, 355, 222], 2000: [148, 101, 150, 340] },
  }
  const credit = (artist: string, large?: PlateCredit['large']): PlateCredit => ({
    artist, year: '1850', source: 'Wikimedia Commons', page: 'https://commons.wikimedia.org/wiki/File:Stand-in.jpg', ground: 'before-1870',
    ...(large ? { large } : {}),
  })
  const CREDITS = { plates: { 2: credit('A. Painter', 'scan'), 10: credit('B. Painter', 'upscaled'), 2000: credit('C. Painter') } }

  // The screen the component asks: it says what a spec sets, and tells its listeners of a change as a
  // media query list does. `tell()` alone is a change the browser tells of late, with the answer as it is by then.
  class Screen extends EventTarget {
    matches = false
    listeners = 0
    turn(dense: boolean) {
      this.matches = dense
      this.tell()
    }
    tell() {
      this.dispatchEvent(new Event('change'))
    }
    override addEventListener(...args: Parameters<EventTarget['addEventListener']>) {
      this.listeners++
      super.addEventListener(...args)
    }
    override removeEventListener(...args: Parameters<EventTarget['removeEventListener']>) {
      this.listeners--
      super.removeEventListener(...args)
    }
  }
  let screen: Screen

  let http: HttpTestingController
  // The choice of a visitor who chose nothing: the page's plate does not go by it.
  const configure = (pack?: PlatePack, assetPack = 'silhouette') => {
    screen = new Screen()
    TestBed.configureTestingModule({
      declarations: [PagePlateComponent],
      providers: [
        provideMockStore({ initialState: { app: { translatedContent: {}, assetPack } } }),
        provideHttpClient(),
        provideHttpClientTesting(),
        TranslatePipe,
        { provide: MatDialog, useValue: { open: () => undefined } },
        { provide: PLATE_SCREEN, useValue: screen },
        ...(pack ? [{ provide: PLATE_PACK, useValue: pack }] : []),
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    http = TestBed.inject(HttpTestingController)
  }
  afterEach(() => {
    http?.verify()
    http = undefined
  })
  const answers = (plates: PagePlates, id: number) => lastValueFrom(plates.plateOf(id).pipe(take(2), toArray()))

  describe('where it lies', () => {
    it('is exactly where the bird\'s box of the card\'s picture lies, in every frame the site ships', () => {
      const boxes = PlateBoxes.boxes as unknown as Record<string, PlateBox>
      const wrong: string[] = []
      for (const [id, box] of Object.entries(boxes)) {
        for (const height of [40, 54, 98, GREATEST]) {
          const whole = placing(box, height)
          const alone = placingBox(box, height)
          // The box's place in the card's picture, in percent of the frame, each way.
          const of = {
            left: whole.left + box[0] / PICTURE.width * whole.width,
            top: whole.top + box[1] / PICTURE.height * whole.height,
            width: box[2] / PICTURE.width * whole.width,
            height: box[3] / PICTURE.height * whole.height,
          }
          for (const side of ['left', 'top', 'width', 'height'] as const) {
            if (Math.abs(of[side] - alone[side]) > 1e-9)
              wrong.push(`${id} at ${height}: ${side} ${alone[side]}, and the box lies at ${of[side]}`)
          }
        }
      }
      expect(wrong).toEqual([])
      expect(Object.keys(boxes).length).toBeGreaterThan(400)
    })

    it('fills the frame up to the margin one way and stands in the middle the other', () => {
      // 355 by 222 in a frame 54 eightieths tall: 90% of the width, from 5%.
      const wide = placingBox([73, 160, 355, 222], 54)
      expect(wide.left).toBeCloseTo(5, 9)
      expect(wide.width).toBeCloseTo(90, 9)
      expect(wide.top + wide.height / 2).toBeCloseTo(50, 9)
      // 150 by 340 in the tallest frame: from margin to margin top to bottom, in the middle across.
      const tall = placingBox([148, 101, 150, 340], GREATEST)
      expect(tall.top).toBeCloseTo(0.05 / (GREATEST / STEPS) * 100, 9)
      expect(tall.left + tall.width / 2).toBeCloseTo(50, 9)
    })
  })

  describe('what the page is told', () => {
    it('is the larger picture\'s address with the credit that says there is one, and never before it', async () => {
      configure(FRAMED)
      const plates = TestBed.inject(PagePlates)

      const told = answers(plates, 2)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      http.expectOne('stand-in/plate-boxes.json').flush(BOXES)
      expect(await told).toEqual([
        { picture: 'assets/cards/birds/2.webp', credit: null, frame: { height: 98, box: null } },
        {
          picture: 'assets/cards/birds/2.webp', larger: 'stand-in/large/2.webp', credit: CREDITS.plates[2],
          frame: { height: 98, box: BOXES.boxes[2] },
        },
      ])
      // An enlarged one is a larger picture like the other; the credit is what says which.
      expect((await answers(plates, 10))[1].larger).toBe('stand-in/large/10.webp')
      // A plate whose credit names none has none.
      expect('larger' in (await answers(plates, 2000))[1]).toBeFalse()
    })

    it('is no larger picture from a pack that has none, or that does not say where its birds are', async () => {
      const { larger, ...without } = FRAMED
      expect(larger).toBeDefined()
      configure(without)
      const told = answers(TestBed.inject(PagePlates), 2)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      http.expectOne('stand-in/plate-boxes.json').flush(BOXES)
      expect('larger' in (await told)[1]).toBeFalse()

      TestBed.resetTestingModule()
      const { frames, boxes, ...whole } = FRAMED
      expect([frames, boxes].every(Boolean)).toBeTrue()
      configure(whole)
      const drawnWhole = answers(TestBed.inject(PagePlates), 2)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      // The larger picture is the box alone: without the box nothing says where it lies.
      expect(await drawnWhole).toEqual([
        { picture: 'assets/cards/birds/2.webp', credit: null },
        { picture: 'assets/cards/birds/2.webp', credit: CREDITS.plates[2] },
      ])
    })

    it('is, for the pack the site ships, a larger picture exactly for the plates whose credit names one', () => {
      configure()
      const plates = TestBed.inject(PagePlates)
      const ids = Object.keys((ExtraAssets as Record<string, Record<string, unknown>>)['plates'])
      const credits = PlatesFile.plates as unknown as Record<string, PlateCredit>
      const told: Record<string, Plate[]> = {}
      for (const id of ids)
        plates.plateOf(Number(id)).subscribe(plate => (told[id] ??= []).push(plate))
      http.expectOne('assets/data/plates.json').flush(PlatesFile)
      http.expectOne('assets/data/plate-boxes.json').flush(PlateBoxes)

      const wrong = ids.filter(id => told[id][0].larger !== undefined
        || told[id][1].larger !== (credits[id].large ? `assets/cards/birds-plates/large/${id}.webp` : undefined))
      expect(wrong).toEqual([])
      expect(ids.filter(id => credits[id].large).length).toBeGreaterThan(300)
    })

    it('is the larger picture\'s address whatever the visitor has chosen for the cards', async () => {
      configure(FRAMED, 'silhouette')
      const plates = TestBed.inject(PagePlates)
      const store = TestBed.inject(MockStore)

      const first = answers(plates, 2)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      http.expectOne('stand-in/plate-boxes.json').flush(BOXES)
      expect((await first)[1].larger).toBe('stand-in/large/2.webp')

      for (const assetPack of ['robbie', 'plates', 'a pack the site no longer has', undefined, 'silhouette']) {
        store.setState({ app: { translatedContent: {}, assetPack } })
        const told = await answers(plates, 2)
        expect('larger' in told[0]).withContext(String(assetPack)).toBeFalse()
        expect(told[1].larger).withContext(String(assetPack)).toBe('stand-in/large/2.webp')
        http.expectNone(() => true)
      }
    })
  })

  describe('on the page', () => {
    let fixture: ComponentFixture<PagePlateComponent>

    const show = (plate: Plate, beakNote = false): HTMLElement => {
      fixture = TestBed.createComponent(PagePlateComponent)
      fixture.componentRef.setInput('plate', plate)
      fixture.componentRef.setInput('name', 'A stand-in')
      fixture.componentRef.setInput('beakNote', beakNote)
      fixture.nativeElement.style.width = '322px'
      fixture.detectChanges()
      return fixture.nativeElement
    }
    const until = async (done: () => boolean, what: string) => {
      for (let i = 0; i < 200; i++) {
        if (done())
          return
        await new Promise(resolve => setTimeout(resolve, 25))
      }
      throw new Error(`waited 5 s for ${what}`)
    }
    const drawn = async (el: HTMLElement) => {
      el.querySelector<HTMLElement>('.frame').scrollIntoView()
      await until(() => {
        fixture.detectChanges()
        return !!el.querySelector('img')
      }, 'the picture in its frame')
      return el.querySelector('img')
    }
    const plate = (id: 2 | 10 | 2000, query: string): Plate => ({
      picture: `assets/cards/birds/${id}.webp?${query}`,
      ...(CREDITS.plates[id].large ? { larger: `assets/cards/birds/${id}.webp?${query}-larger` } : {}),
      credit: CREDITS.plates[id],
      frame: { height: FRAMED.frames.charCodeAt([2, 10, 2000].indexOf(id)), box: BOXES.boxes[id] },
    })

    beforeEach(() => {
      configure(FRAMED)
      window.scrollTo(0, 0)
    })

    const dense = (is = true) => screen.matches = is
    const sides = ['left', 'top', 'width', 'height'] as const
    /** Holds a picture to the card's file of a plate, laid as the card's picture is. */
    const expectTheCards = (picture: HTMLImageElement, id: 2 | 10 | 2000, query: string) => {
      expect(picture.getAttribute('src')).toBe(`assets/cards/birds/${id}.webp?${query}`)
      expect([picture.getAttribute('width'), picture.getAttribute('height')]).toEqual(['446', '684'])
      expect(picture.classList.contains('alone')).toBeFalse()
      const at = placing(BOXES.boxes[id], FRAMED.frames.charCodeAt([2, 10, 2000].indexOf(id)))
      for (const side of sides)
        expect(parseFloat(picture.style[side])).withContext(side).toBeCloseTo(at[side], 3)
    }
    /** Holds a picture to the larger file of a plate, laid where the bird's box lies. */
    const expectTheLarger = (picture: HTMLImageElement, id: 2 | 10, query: string) => {
      expect(picture.getAttribute('src')).toBe(`assets/cards/birds/${id}.webp?${query}-larger`)
      // The shape the picture says of itself is the bird's box.
      expect([picture.getAttribute('width'), picture.getAttribute('height')]).toEqual(BOXES.boxes[id].slice(2).map(String))
      expect(picture.classList.contains('alone')).toBeTrue()
      const at = placingBox(BOXES.boxes[id], FRAMED.frames.charCodeAt([2, 10, 2000].indexOf(id)))
      for (const side of sides)
        expect(parseFloat(picture.style[side])).withContext(side).toBeCloseTo(at[side], 3)
    }
    /** What the frame holds: one picture, and nothing that hands a file over by a condition of its own. */
    const expectOnePicture = (el: HTMLElement) => {
      expect(el.querySelectorAll('.frame img').length).toBe(1)
      expect(el.querySelector('.frame picture, .frame source')).toBeNull()
      const picture = el.querySelector('.frame img')
      expect(['srcset', 'sizes'].filter(name => picture.hasAttribute(name))).toEqual([])
    }

    it('asks the real screen for one and a half device pixels to a CSS pixel, where a spec hands in no other', () => {
      expect(DENSE_SCREEN).toBe('(min-resolution: 1.5dppx)')
      TestBed.resetTestingModule()
      TestBed.configureTestingModule({})
      const asked = spyOn(window, 'matchMedia').and.callThrough()
      const real = TestBed.inject(PLATE_SCREEN)
      expect(asked).toHaveBeenCalledOnceWith(DENSE_SCREEN)
      expect(window.devicePixelRatio).withContext('the test browser').toBe(1)
      expect(real.matches).toBeFalse()
    })

    it('draws the larger picture on a screen with more device pixels, alone, where the bird\'s box lies', async () => {
      dense()
      const el = show(plate(2, 'large-dense'))
      const picture = await drawn(el)
      expectOnePicture(el)
      expectTheLarger(picture, 2, 'large-dense')
      await until(() => picture.naturalWidth > 0, 'the picture to load')
      // In the frame it is the bird's box: 320 pixels inside the frame's line of one pixel.
      const frame = el.querySelector<HTMLElement>('.frame').getBoundingClientRect()
      const at = placingBox(BOXES.boxes[2], 98)
      const box = picture.getBoundingClientRect()
      expect((box.left - frame.left - 1) / 320 * 100).toBeCloseTo(at.left, 1)
      expect(box.width / 320 * 100).toBeCloseTo(at.width, 1)
      expect(getComputedStyle(picture).objectFit).toBe('fill')
    })

    it('draws the card\'s picture on a screen with one device pixel to a CSS pixel, where it always lay', async () => {
      const el = show(plate(2, 'large-one'))
      const picture = await drawn(el)
      expectOnePicture(el)
      expectTheCards(picture, 2, 'large-one')
      await until(() => picture.naturalWidth > 0, 'the picture to load')
      expect(picture.currentSrc).toContain('assets/cards/birds/2.webp?large-one')
      expect(picture.currentSrc).not.toContain('larger')
      const frame = el.querySelector<HTMLElement>('.frame').getBoundingClientRect()
      const at = placing(BOXES.boxes[2], 98)
      const box = picture.getBoundingClientRect()
      expect((box.left - frame.left - 1) / 320 * 100).toBeCloseTo(at.left, 1)
      expect(box.width / 320 * 100).toBeCloseTo(at.width, 1)
      expect(getComputedStyle(picture).objectFit).toBe('cover')
    })

    it('draws the card\'s picture of a plate without a larger one on every screen', async () => {
      dense()
      const el = show(plate(2000, 'large-none'))
      const picture = await drawn(el)
      expectOnePicture(el)
      expectTheCards(picture, 2000, 'large-none')
      // A larger picture the page cannot lay (a pack that does not say where its birds are) is not drawn either.
      const { frame, ...whole } = plate(2, 'large-whole')
      expect(frame && whole.larger).toBeTruthy()
      const drawnWhole = await drawn(show(whole))
      expect(drawnWhole.getAttribute('src')).toBe('assets/cards/birds/2.webp?large-whole')
      expect(drawnWhole.getAttribute('style') || '').toBe('')
    })

    // The file and its place are one answer. Whenever the screen changes, the picture that was drawn
    // goes with its element: an `<img>` that is handed another address goes on drawing the picture it
    // has until the next one is here, and would draw it in the other's place meanwhile.
    it('follows a screen that changes with another element for the other file, never the old picture in the new place', async () => {
      const el = show(plate(2, 'large-changes'))
      const card = await drawn(el)
      expectTheCards(card, 2, 'large-changes')

      screen.turn(true)
      fixture.detectChanges()
      expectOnePicture(el)
      const larger = el.querySelector('img')
      expect(larger).not.toBe(card)
      expect(card.isConnected).toBeFalse()
      expectTheLarger(larger, 2, 'large-changes')

      screen.turn(false)
      fixture.detectChanges()
      expectOnePicture(el)
      const again = el.querySelector('img')
      expect(again).not.toBe(larger)
      expect(larger.isConnected).toBeFalse()
      expectTheCards(again, 2, 'large-changes')
    })

    // Paper counts as a dense screen, so on the way to paper a screen with one device pixel says that
    // it is dense. The page keeps the picture it has: the other file would have to be fetched while
    // the sheet is made. This is what a page printed from one device pixel had wrong.
    it('keeps the picture it has while the page is on its way to paper, and its place with it', async () => {
      const el = show(plate(10, 'large-paper'), true)
      const card = await drawn(el)
      expect(el.querySelector('.upscaled')).toBeNull()

      window.dispatchEvent(new Event('beforeprint'))
      screen.turn(true)
      fixture.detectChanges()
      expect(el.querySelector('img')).toBe(card)
      expectTheCards(card, 10, 'large-paper')
      expect(el.querySelector('.upscaled')).toBeNull()
      // Back on the screen. A browser can tell of the change to paper only now: the answer is the screen's as it is.
      screen.matches = false
      window.dispatchEvent(new Event('afterprint'))
      screen.tell()
      fixture.detectChanges()
      expect(el.querySelector('img')).toBe(card)
      expectTheCards(card, 10, 'large-paper')

      // From a dense screen the larger picture goes to paper, and stays.
      screen.turn(true)
      fixture.detectChanges()
      const larger = el.querySelector('img')
      expectTheLarger(larger, 10, 'large-paper')
      window.dispatchEvent(new Event('beforeprint'))
      screen.tell()
      fixture.detectChanges()
      window.dispatchEvent(new Event('afterprint'))
      screen.tell()
      fixture.detectChanges()
      expect(el.querySelector('img')).toBe(larger)
      expect(el.querySelector('.upscaled')).not.toBeNull()
      // And the screen is asked again once the page is back from paper.
      screen.turn(false)
      fixture.detectChanges()
      expectTheCards(el.querySelector('img'), 10, 'large-paper')
    })

    // A page that is printed whole is cut where a sheet ends. The plate with its credit is one thing
    // that no sheet may end in: through the frame the plate was drawn on two sheets. The rule is the
    // stylesheet's and has no condition, so it is the same for whichever file is drawn.
    it('says that no sheet ends in the plate or between the plate and its credit, whichever file is drawn', async () => {
      for (const isDense of [false, true]) {
        screen.matches = isDense
        const el = show(plate(10, 'large-sheet'), true)
        await drawn(el)
        const figure = el.querySelector('figure')
        expect(figure.contains(el.querySelector('.frame'))).toBeTrue()
        expect(figure.contains(el.querySelector('figcaption .credit'))).toBeTrue()
        expect(getComputedStyle(figure).breakInside).toBe('avoid')
      }
    })

    it('takes the picture out when the page moves on to another card, and asks the screen for that card\'s', async () => {
      dense()
      const el = show(plate(2, 'large-moves'))
      expectTheLarger(await drawn(el), 2, 'large-moves')
      fixture.componentRef.setInput('plate', plate(2000, 'large-moves'))
      fixture.detectChanges()
      expect(el.querySelector('img')).toBeNull()
      expectTheCards(await drawn(el), 2000, 'large-moves')
      fixture.componentRef.setInput('plate', plate(10, 'large-moves'))
      fixture.detectChanges()
      expect(el.querySelector('img')).toBeNull()
      expectTheLarger(await drawn(el), 10, 'large-moves')
    })

    it('listens to the screen while it is on the page, and no longer', () => {
      expect(screen.listeners).toBe(0)
      show(plate(2, 'large-listens'))
      expect(screen.listeners).toBe(1)
      fixture.destroy()
      expect(screen.listeners).toBe(0)
    })

    it('gives a larger picture up that does not arrive, and draws the card\'s picture where it always lay', async () => {
      dense()
      const el = show(plate(10, 'large-lost'), true)
      const picture = await drawn(el)
      expectTheLarger(picture, 10, 'large-lost')
      expect(el.querySelector('.upscaled')).not.toBeNull()

      // The larger picture was the file that was drawn, and it did not arrive.
      picture.dispatchEvent(new Event('error'))
      fixture.detectChanges()
      expectOnePicture(el)
      const now = el.querySelector('img')
      expect(now).not.toBe(picture)
      expectTheCards(now, 10, 'large-lost')
      // Nothing is said of an upscaler under a picture that is not the upscaled one.
      expect(el.querySelector('.upscaled')).toBeNull()

      // The card's own picture that does not arrive changes nothing: there is no other file to draw.
      now.dispatchEvent(new Event('error'))
      fixture.detectChanges()
      expect(el.querySelector('img')).toBe(now)
      // Nor does a screen that changes bring a picture back that did not arrive.
      screen.turn(false)
      fixture.detectChanges()
      screen.turn(true)
      fixture.detectChanges()
      expect(el.querySelector('img')).toBe(now)
      expectTheCards(now, 10, 'large-lost')

      // The next card's plate is given its larger picture like any other.
      fixture.componentRef.setInput('plate', plate(2, 'large-lost'))
      fixture.detectChanges()
      expectTheLarger(await drawn(el), 2, 'large-lost')
    })

    it('leaves the larger picture alone when the card\'s own does not arrive on a screen with one device pixel', async () => {
      const el = show(plate(2, 'large-cards-lost'))
      const card = await drawn(el)
      card.dispatchEvent(new Event('error'))
      screen.turn(true)
      fixture.detectChanges()
      expectTheLarger(el.querySelector('img'), 2, 'large-cards-lost')
    })

    it('says "Upscaled for Wingsearch" after the words of the credit of an enlarged picture, where that picture is drawn', async () => {
      dense()
      const el = show(plate(10, 'large-words'), true)
      const lines = [...el.querySelectorAll('figcaption > *')].map(line => line.className || line.tagName)
      // After the sentence about the beak, which was the credit's last, and before the way to the list.
      expect(lines.slice(-3)).toEqual(['note', 'upscaled', 'all'])
      expect(el.querySelector('.upscaled').textContent).toBe(UPSCALED)
      expect(UPSCALED).toBe('Upscaled for Wingsearch')
      expect(getComputedStyle(el.querySelector('.upscaled')).display).not.toBe('none')
      // It is said before the picture is in view: the credit does not change when the picture is put in.
      expect(el.querySelector('img')).toBeNull()

      for (const id of [2, 2000] as const)
        expect(show(plate(id, 'large-words')).querySelector('.upscaled')).withContext(String(id)).toBeNull()
      // An enlarged picture that the page cannot draw (a pack that does not say where its birds are) is not spoken of.
      const { frame, ...whole } = plate(10, 'large-words')
      expect(frame).toBeDefined()
      expect(show(whole).querySelector('.upscaled')).toBeNull()
      // Nor is one on a screen that draws the card's picture: such a screen is told nothing new.
      dense(false)
      const one = show(plate(10, 'large-words'), true)
      expect(one.querySelector('.upscaled')).toBeNull()
      expect([...one.querySelectorAll('figcaption > *')].map(line => line.className || line.tagName).slice(-2)).toEqual(['note', 'all'])
      // It comes and goes with the picture when the screen changes.
      screen.turn(true)
      fixture.detectChanges()
      expect(one.querySelector('.upscaled').textContent).toBe(UPSCALED)
    })

    it('says it in the reader\'s language once the language file is here', () => {
      const translate = TestBed.inject(TranslatePipe)
      dense()
      const el = show(plate(10, 'large-language'))
      expect(el.querySelector('.upscaled').textContent).toBe(UPSCALED)
      const spoken = spyOn(translate, 'transform').and.callFake((text: string) => text === UPSCALED ? 'Für Wingsearch hochskaliert' : text)
      fixture.componentRef.setInput('name', 'A stand-in, again')
      fixture.detectChanges()
      expect(spoken).toHaveBeenCalledWith(UPSCALED)
      expect(el.querySelector('.upscaled').textContent).toBe('Für Wingsearch hochskaliert')
    })
  })
})

// The list of every credit says the same of an enlarged picture, in that plate's row, on every screen:
// the list is about the pack, not about what one screen draws.
describe('the credits list and the larger pictures', () => {
  let http: HttpTestingController
  afterEach(() => http?.verify())

  const rowsOf = (file: unknown, translatedContent: Record<string, unknown> = {}): HTMLElement[] => {
    TestBed.configureTestingModule({
      declarations: [PlateCreditsDialogComponent, TranslatePipe],
      providers: [
        provideMockStore({ initialState: { app: { ...initialState, translatedContent } } }),
        provideHttpClient(),
        provideHttpClientTesting(),
        TranslatePipe,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
    http = TestBed.inject(HttpTestingController)
    const fixture = TestBed.createComponent(PlateCreditsDialogComponent)
    fixture.detectChanges()
    http.expectOne('assets/data/plates.json').flush(file)
    fixture.detectChanges()
    return Array.from(fixture.nativeElement.querySelectorAll('li'))
  }
  const text = (el: Element) => el.textContent.replace(/\s+/g, ' ').trim()
  const [first, second, third] = initialState.birdCards
  const credit = (large?: PlateCredit['large']): PlateCredit => ({
    artist: 'A. Painter', year: '1850', source: 'Wikimedia Commons', page: 'https://commons.wikimedia.org/wiki/File:Stand-in.jpg',
    ground: 'before-1870', ...(large ? { large } : {}),
  })
  const FILE = { plates: { [first.id]: credit('upscaled'), [second.id]: credit('scan'), [third.id]: credit() } }

  it('says "Upscaled for Wingsearch" in the row of a plate whose larger picture was enlarged, as its last line, and in no other', () => {
    const rows = rowsOf(FILE)
    expect(rows.length).toBe(3)
    const named = (id: number) => initialState.birdCards.find(card => card.id === id)['Common name']
    const by = (id: number) => rows.find(row => text(row.querySelector('.bird')) === named(id))
    expect(text(by(first.id).querySelector('.upscaled'))).toBe(UPSCALED)
    expect(by(first.id).lastElementChild.classList.contains('upscaled')).toBeTrue()
    expect(getComputedStyle(by(first.id).querySelector('.upscaled')).display).not.toBe('none')
    for (const id of [second.id, third.id])
      expect(by(id).querySelector('.upscaled')).withContext(String(id)).toBeNull()
  })

  it('says it in the site\'s language', () => {
    const rows = rowsOf(FILE, { [UPSCALED]: { Translated: 'Für Wingsearch hochskaliert' } })
    expect(rows.map(row => row.querySelector('.upscaled')).filter(Boolean).map(text)).toEqual(['Für Wingsearch hochskaliert'])
  })

  it('says it for exactly the shipped plates whose credit says so', () => {
    const credits = PlatesFile.plates as unknown as Record<string, PlateCredit>
    const rows = rowsOf(PlatesFile)
    expect(rows.length).toBe(Object.keys(credits).length)
    const enlarged = Object.values(credits).filter(row => row.large === 'upscaled').length
    expect(rows.filter(row => row.querySelector('.upscaled')).length).toBe(enlarged)
  })
})
