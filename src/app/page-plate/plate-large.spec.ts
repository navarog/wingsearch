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
import { DENSE_SCREEN, GREATEST, PICTURE, PlateBox, STEPS, framesText, placing, placingBox } from './plate-frame'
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
// draws. The test browser has one device pixel to a CSS pixel, so what it draws is the card's
// picture; that a screen with more takes the larger one is e2e/plate-large.spec.ts.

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

  let http: HttpTestingController
  const configure = (pack?: PlatePack, assetPack = 'plates') => {
    TestBed.configureTestingModule({
      declarations: [PagePlateComponent],
      providers: [
        provideMockStore({ initialState: { app: { translatedContent: {}, assetPack } } }),
        provideHttpClient(),
        provideHttpClientTesting(),
        TranslatePipe,
        { provide: MatDialog, useValue: { open: () => undefined } },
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

    it('asks for nothing unless the visitor has chosen the plates for the cards', async () => {
      configure(FRAMED, 'silhouette')
      const plates = TestBed.inject(PagePlates)
      const store = TestBed.inject(MockStore)
      for (const assetPack of ['silhouette', 'robbie', undefined]) {
        store.setState({ app: { translatedContent: {}, assetPack } })
        expect(await firstValueFrom(plates.plateOf(2))).withContext(String(assetPack)).toBeNull()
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

    it('offers the larger picture to a screen with more device pixels, as a source beside the card\'s picture', async () => {
      const el = show(plate(2, 'large-source'))
      const picture = await drawn(el)
      const source = el.querySelector('.frame picture > source')
      expect(source.getAttribute('srcset')).toBe('assets/cards/birds/2.webp?large-source-larger')
      expect(source.getAttribute('media')).toBe(DENSE_SCREEN)
      expect(DENSE_SCREEN).toBe('(min-resolution: 1.5dppx)')
      // The shape the source says is the bird's box.
      expect([source.getAttribute('width'), source.getAttribute('height')]).toEqual(['272', '340'])
      // The `<img>` is still the card's picture, with the card's picture's size and place.
      expect(picture.getAttribute('src')).toBe('assets/cards/birds/2.webp?large-source')
      expect(picture.hasAttribute('srcset')).toBeFalse()
      expect([picture.getAttribute('width'), picture.getAttribute('height')]).toEqual(['446', '684'])
      const at = placing(BOXES.boxes[2], 98)
      for (const side of ['left', 'top', 'width', 'height'] as const)
        expect(parseFloat(picture.style[side])).withContext(side).toBeCloseTo(at[side], 3)
      // And the place of the larger picture is handed to the stylesheet.
      const alone = placingBox(BOXES.boxes[2], 98)
      for (const side of ['left', 'top', 'width', 'height'] as const)
        expect(parseFloat(picture.style.getPropertyValue(`--box-${side}`))).withContext(side).toBeCloseTo(alone[side], 3)
      expect(picture.classList.contains('larger')).toBeTrue()
    })

    it('draws the card\'s picture on a screen with one device pixel to a CSS pixel, where it always lay', async () => {
      expect(window.devicePixelRatio).withContext('the test browser').toBe(1)
      const el = show(plate(2, 'large-one'))
      const picture = await drawn(el)
      await until(() => picture.naturalWidth > 0, 'the picture to load')
      expect(picture.currentSrc).toContain('assets/cards/birds/2.webp?large-one')
      expect(picture.currentSrc).not.toContain('larger')
      const frame = el.querySelector<HTMLElement>('.frame').getBoundingClientRect()
      const at = placing(BOXES.boxes[2], 98)
      const box = picture.getBoundingClientRect()
      // 320 pixels inside the frame's line of one pixel.
      expect((box.left - frame.left - 1) / 320 * 100).toBeCloseTo(at.left, 1)
      expect(box.width / 320 * 100).toBeCloseTo(at.width, 1)
      expect(getComputedStyle(picture).objectFit).toBe('cover')
    })

    it('has no source for a plate without a larger picture, and the picture as it was', async () => {
      const el = show(plate(2000, 'large-none'))
      const picture = await drawn(el)
      expect(el.querySelector('source')).toBeNull()
      expect(picture.classList.contains('larger')).toBeFalse()
      expect(picture.style.getPropertyValue('--box-left')).toBe('')
      expect(picture.getAttribute('src')).toBe('assets/cards/birds/2000.webp?large-none')
    })

    it('takes the source out with the picture when the page moves on to another card', async () => {
      const el = show(plate(2, 'large-moves'))
      await drawn(el)
      expect(el.querySelector('source')).not.toBeNull()
      fixture.componentRef.setInput('plate', plate(2000, 'large-moves'))
      fixture.detectChanges()
      expect(el.querySelector('img')).toBeNull()
      expect(el.querySelector('source')).toBeNull()
      await drawn(el)
      expect(el.querySelector('source')).toBeNull()
    })

    it('gives a larger picture up that does not arrive, and draws the card\'s picture where it always lay', async () => {
      const el = show(plate(10, 'large-lost'), true)
      const picture = await drawn(el)
      expect(el.querySelector('source')).not.toBeNull()
      expect(el.querySelector('.upscaled')).not.toBeNull()
      // The card's own picture that does not arrive is no reason: the larger one was not the file the browser took.
      picture.dispatchEvent(new Event('error'))
      fixture.detectChanges()
      expect(el.querySelector('source')).not.toBeNull()
      expect(picture.classList.contains('larger')).toBeTrue()

      // The larger picture was the file the browser took, and it did not arrive.
      const taken = new URL('assets/cards/birds/10.webp?large-lost-larger', document.baseURI).href
      Object.defineProperty(picture, 'currentSrc', { value: taken, configurable: true })
      picture.dispatchEvent(new Event('error'))
      fixture.detectChanges()
      expect(el.querySelector('source')).toBeNull()
      const now = el.querySelector('img')
      expect(now.getAttribute('src')).toBe('assets/cards/birds/10.webp?large-lost')
      expect(now.classList.contains('larger')).toBeFalse()
      expect(now.style.getPropertyValue('--box-left')).toBe('')
      const at = placing(BOXES.boxes[10], FRAMED.frames.charCodeAt(1))
      for (const side of ['left', 'top', 'width', 'height'] as const)
        expect(parseFloat(now.style[side])).withContext(side).toBeCloseTo(at[side], 3)
      // Nothing is said of an upscaler under a picture that is not the upscaled one.
      expect(el.querySelector('.upscaled')).toBeNull()

      // The next card's plate is offered its larger picture like any other.
      fixture.componentRef.setInput('plate', plate(2, 'large-lost'))
      fixture.detectChanges()
      await drawn(el)
      expect(el.querySelector('source')).not.toBeNull()
      expect(el.querySelector('img').classList.contains('larger')).toBeTrue()
    })

    it('says "Upscaled for Wingsearch" after the words of the credit of an enlarged picture, and of no other', async () => {
      const el = show(plate(10, 'large-words'), true)
      const lines = [...el.querySelectorAll('figcaption > *')].map(line => line.className || line.tagName)
      // After the sentence about the beak, which was the credit's last, and before the way to the list.
      expect(lines.slice(-3)).toEqual(['note', 'upscaled', 'all'])
      expect(el.querySelector('.upscaled').textContent).toBe(UPSCALED)
      expect(UPSCALED).toBe('Upscaled for Wingsearch')
      // Said where the enlarged picture is the one drawn: this screen draws the card's picture.
      expect(getComputedStyle(el.querySelector('.upscaled')).display).toBe('none')

      for (const id of [2, 2000] as const)
        expect(show(plate(id, 'large-words')).querySelector('.upscaled')).withContext(String(id)).toBeNull()
      // An enlarged picture that the page cannot draw (a pack that does not say where its birds are) is not spoken of.
      const { larger, ...cardOnly } = plate(10, 'large-words')
      expect(larger).toBeDefined()
      expect(show(cardOnly).querySelector('.upscaled')).toBeNull()
    })

    it('says it in the reader\'s language once the language file is here', () => {
      const translate = TestBed.inject(TranslatePipe)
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
