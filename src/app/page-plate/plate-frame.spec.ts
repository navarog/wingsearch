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
import { GREATEST, LEAST, MARGIN, PICTURE, PlateBox, STEPS, frameHeight, framesText, heightAt, placing } from './plate-frame'
import { PLATE_PACK, PlateCredit, PlatePack } from '../plates/plates.service'
import { TranslatePipe } from '../translate.pipe'
import ExtraAssets from '../../assets/data/extra-assets.json'
import PlateBoxes from '../../assets/data/plate-boxes.json'
import PlatesFile from '../../assets/data/plates.json'
import PlateFrames from './plate-frames.json'

// The frame of a plate on a card's page (plate-frame.ts): the rule for its height, where the
// picture lies in it, the heights and boxes that are written for the pack the site ships
// (scripts/plates/plate-boxes.mjs), and what the page makes of them.

/**
 * Where a box comes to lie in a frame of that height, in frame widths: its four edges, measured
 * from the frame's left and top. Worked out from the picture's place, as a browser does.
 */
function lies(box: PlateBox, height: number) {
  const at = placing(box, height)
  const tall = height / STEPS
  const [left, top, width, boxHeight] = box
  // The picture's size in frame widths, and from that the size of one of its pixels each way.
  const across = at.width / 100 / PICTURE.width
  const down = at.height / 100 * tall / PICTURE.height
  return {
    left: at.left / 100 + left * across,
    right: at.left / 100 + (left + width) * across,
    top: at.top / 100 * tall + top * down,
    bottom: at.top / 100 * tall + (top + boxHeight) * down,
    tall,
    // A pixel of the picture is as wide as it is tall: the picture is not pulled out of shape.
    square: across / down,
  }
}

describe('the frame of a plate on a card\'s page', () => {
  describe('how tall it is', () => {
    it('is the lowest step at which the box has the margin on all four sides', () => {
      // 355 by 222: 0.9 * 222 / 355 + 0.1 of the width is 53.03 eightieths.
      expect(frameHeight([73, 160, 355, 222])).toBe(54)
      // 300 by 340: 89.6 eightieths.
      expect(frameHeight([101, 101, 300, 340])).toBe(90)
      // A square box needs the frame square.
      expect(frameHeight([0, 0, 200, 200])).toBe(80)
    })

    it('does not go a step up for the last bit of a division', () => {
      // 102 by 119 needs 92 eightieths exactly, and the arithmetic of the machine gives a hair more.
      expect(((1 - 2 * MARGIN) * 119 / 102 + 2 * MARGIN) * STEPS).toBeGreaterThan(92)
      expect(frameHeight([172, 212, 102, 119])).toBe(92)
      // 272 by 340 needs 98, and gives 98.
      expect(frameHeight([115, 101, 272, 340])).toBe(98)
    })

    it('is never lower than half the width and never taller than the picture\'s own shape', () => {
      // One of the widest boxes of the pack (the Titicaca Grebe's) needs 39.8 eightieths.
      expect(frameHeight([73, 192, 355, 157])).toBe(LEAST)
      // And a line of a box would give a sliver of a frame.
      expect(frameHeight([73, 260, 355, 20])).toBe(LEAST)
      // The tallest box of the pack (the Red-backed Fairywren's) needs 171 eightieths.
      expect(frameHeight([148, 101, 150, 340])).toBe(GREATEST)
      expect(frameHeight([240, 101, 20, 340])).toBe(GREATEST)
      expect(LEAST / STEPS).toBe(0.5)
      // The last step under the shape of the picture, which was every frame's shape.
      expect(GREATEST / STEPS).toBeLessThanOrEqual(PICTURE.height / PICTURE.width)
      expect((GREATEST + 1) / STEPS).toBeGreaterThan(PICTURE.height / PICTURE.width)
    })

    it('is written as one character, and read back', () => {
      expect(framesText([LEAST, 54, 98, GREATEST])).toBe('(6bz')
      expect([0, 1, 2, 3].map(place => heightAt('(6bz', place))).toEqual([LEAST, 54, 98, GREATEST])
      // No height where the text has no character, or one that is no height of a frame.
      expect(heightAt('(6bz', 4)).toBeNull()
      expect(heightAt('(6bz', -1)).toBeNull()
      expect(heightAt('\'{', 0)).toBeNull()
      expect(heightAt('\'{', 1)).toBeNull()
    })
  })

  describe('where the picture lies in it', () => {
    it('lays a box that sets the frame\'s height against the margins at its sides, in the middle', () => {
      const box: PlateBox = [73, 160, 355, 222]
      const at = lies(box, frameHeight(box))
      expect(at.left).toBeCloseTo(MARGIN, 9)
      expect(at.right).toBeCloseTo(1 - MARGIN, 9)
      // Above and below: the margin, and half of what the step up to 54 eightieths added.
      expect(at.top).toBeCloseTo(at.tall - at.bottom, 9)
      expect(at.top).toBeGreaterThanOrEqual(MARGIN)
      expect(at.top - MARGIN).toBeLessThan(0.5 / STEPS)
      expect(at.square).toBeCloseTo(1, 9)
    })

    it('lays a box that is too tall for the tallest frame against the margins above and below, with more room at its sides', () => {
      const box: PlateBox = [148, 101, 150, 340]
      const at = lies(box, frameHeight(box))
      expect(at.top).toBeCloseTo(MARGIN, 9)
      expect(at.bottom).toBeCloseTo(GREATEST / STEPS - MARGIN, 9)
      expect(at.left).toBeCloseTo(1 - at.right, 9)
      expect(at.left).toBeGreaterThan(MARGIN)
      expect(at.square).toBeCloseTo(1, 9)
    })

    it('lays a box that is too wide for the lowest frame against the margins at its sides, with more room above and below', () => {
      const box: PlateBox = [73, 260, 355, 20]
      const at = lies(box, frameHeight(box))
      expect(at.left).toBeCloseTo(MARGIN, 9)
      expect(at.right).toBeCloseTo(1 - MARGIN, 9)
      expect(at.top).toBeCloseTo(0.5 - at.bottom, 9)
      expect(at.top).toBeGreaterThan(0.2)
    })

    it('does not go by where in the picture the box is', () => {
      const first = lies([0, 0, 300, 200], 60)
      const second = lies([146, 484, 300, 200], 60)
      for (const edge of ['left', 'right', 'top', 'bottom'] as const)
        expect(second[edge]).toBeCloseTo(first[edge], 9)
    })
  })

  // What scripts/plates/plate-boxes.mjs wrote for the pack the site ships. That each box is the
  // box of its picture's pixels is for a browser to say, which reads the pictures: e2e/plate-frame.spec.ts.
  describe('the heights and the boxes of the pack', () => {
    const ids = Object.keys((ExtraAssets as Record<string, Record<string, unknown>>)['plates'])
    const boxes = PlateBoxes.boxes as unknown as Record<string, PlateBox>

    it('has a box for every plate, inside the picture, and for nothing else', () => {
      expect(Object.keys(boxes)).toEqual(ids)
      for (const id of ids) {
        const [left, top, width, height] = boxes[id]
        expect(boxes[id].every(Number.isInteger) && boxes[id].length === 4).withContext(id).toBeTrue()
        expect(left >= 0 && top >= 0 && width > 0 && height > 0).withContext(id).toBeTrue()
        expect(left + width <= PICTURE.width && top + height <= PICTURE.height).withContext(id).toBeTrue()
      }
    })

    it('has the height of every plate\'s frame, as the rule gives it for the plate\'s box', () => {
      expect(PlateFrames.heights.length).toBe(ids.length)
      const wrong = ids.filter((id, place) => heightAt(PlateFrames.heights, place) !== frameHeight(boxes[id]))
      expect(wrong).toEqual([])
    })

    it('frames every bird with the margin on all four sides, and no more than a step of room beyond it one way', () => {
      const found: string[] = []
      for (const [place, id] of ids.entries()) {
        const height = heightAt(PlateFrames.heights, place)
        const at = lies(boxes[id], height)
        const margins = { sides: [at.left, 1 - at.right], ends: [at.top, at.tall - at.bottom] }
        if (Math.abs(margins.sides[0] - margins.sides[1]) > 1e-9 || Math.abs(margins.ends[0] - margins.ends[1]) > 1e-9)
          found.push(`${id}: not in the middle`)
        if (Math.min(...margins.sides, ...margins.ends) < MARGIN - 1e-9)
          found.push(`${id}: less than the margin`)
        if (Math.abs(at.square - 1) > 1e-9)
          found.push(`${id}: pulled out of shape`)
        // One way the box is against the margin. The other way it has the margin and at most half
        // a step more on each side, but for the frames at the two ends of what a frame can be.
        const [tight, loose] = [Math.min(margins.sides[0], margins.ends[0]), Math.max(margins.sides[0], margins.ends[0])]
        if (Math.abs(tight - MARGIN) > 1e-9)
          found.push(`${id}: against no margin`)
        if (height > LEAST && height < GREATEST && (margins.sides[0] > MARGIN + 1e-9 || loose - MARGIN > 0.5 / STEPS + 1e-9))
          found.push(`${id}: ${loose} of the width beyond the box`)
      }
      expect(found).toEqual([])
    })
  })

  // A stand-in pack of three plates that says where its birds are. The pictures are silhouettes the
  // site has anyway. (page-plate.spec.ts has a pack that does not, whose pictures are drawn whole.)
  const FRAMED: PlatePack = {
    cards: { 2: true, 10: true, 2000: true },
    picture: id => `assets/cards/birds/${id}.webp`,
    credits: 'stand-in/plates.json',
    frames: framesText([98, 54, GREATEST]),
    boxes: 'stand-in/plate-boxes.json',
  }
  const BOXES: { boxes: Record<string, PlateBox> } = {
    boxes: { 2: [115, 101, 272, 340], 10: [73, 160, 355, 222], 2000: [148, 101, 150, 340] },
  }
  const credit = (artist: string): PlateCredit => ({
    artist, year: '1850', source: 'Wikimedia Commons', page: 'https://commons.wikimedia.org/wiki/File:Stand-in.jpg', ground: 'before-1870',
  })
  const CREDITS = { plates: { 2: credit('A. Painter'), 10: credit('B. Painter'), 2000: credit('C. Painter') } }

  let http: HttpTestingController
  // The choice of a visitor who chose nothing: the page's plate does not go by it.
  const configure = (pack?: PlatePack, assetPack = 'silhouette') => {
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
  /** Everything the page is told about a card's plate, from the first answer to the last. */
  const answers = (plates: PagePlates, id: number) => lastValueFrom(plates.plateOf(id).pipe(take(2), toArray()))

  describe('what the page is told', () => {
    it('is the frame\'s height at once, and the box of the bird with the credit', async () => {
      configure(FRAMED)
      const plates = TestBed.inject(PagePlates)

      const told = answers(plates, 10)
      // The two files are asked for together.
      const [credits, boxes] = [http.expectOne('stand-in/plates.json'), http.expectOne('stand-in/plate-boxes.json')]
      credits.flush(CREDITS)
      boxes.flush(BOXES)
      expect(await told).toEqual([
        { picture: 'assets/cards/birds/10.webp', credit: null, frame: { height: 54, box: null } },
        { picture: 'assets/cards/birds/10.webp', credit: CREDITS.plates[10], frame: { height: 54, box: BOXES.boxes[10] } },
      ])

      // Each file is asked for once: the next card's plate comes from the same answers. Its height
      // is the one at its place among the pack's cards, which go by their ids.
      const next = await answers(plates, 2000)
      expect(next[0].frame).toEqual({ height: GREATEST, box: null })
      expect(next[1].frame).toEqual({ height: GREATEST, box: BOXES.boxes[2000] })
      expect((await answers(plates, 2))[1].frame).toEqual({ height: 98, box: BOXES.boxes[2] })
    })

    it('is no plate while the box of the bird cannot be had, and the file is asked for again for the next card', async () => {
      configure(FRAMED)
      const plates = TestBed.inject(PagePlates)

      const without = answers(plates, 10)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      http.expectOne('stand-in/plate-boxes.json').flush(null, { status: 504, statusText: 'Gateway Timeout' })
      expect((await without)[1]).toBeNull()

      // A file that has no box for the card is no better.
      const missing = answers(plates, 10)
      http.expectOne('stand-in/plate-boxes.json').flush({ boxes: { 2: BOXES.boxes[2] } })
      expect((await missing)[1]).toBeNull()
    })

    it('is a picture to draw whole where the pack\'s heights are not one for each of its cards', async () => {
      // One character short: every card after the gap would get another card's frame.
      configure({ ...FRAMED, frames: framesText([98, 54]) })
      const plates = TestBed.inject(PagePlates)

      const told = answers(plates, 10)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      // Nothing is asked of the file of boxes: without a frame there is no use for one.
      expect(await told).toEqual([
        { picture: 'assets/cards/birds/10.webp', credit: null },
        { picture: 'assets/cards/birds/10.webp', credit: CREDITS.plates[10] },
      ])
    })

    it('is, for every plate the site ships, the height that is written for it and then the box that is', () => {
      configure()
      const plates = TestBed.inject(PagePlates)
      const ids = Object.keys((ExtraAssets as Record<string, Record<string, unknown>>)['plates'])
      const boxes = PlateBoxes.boxes as unknown as Record<string, PlateBox>
      const told: Record<string, Plate[]> = {}
      for (const id of ids)
        plates.plateOf(Number(id)).subscribe(plate => (told[id] ??= []).push(plate))
      http.expectOne('assets/data/plates.json').flush(PlatesFile)
      http.expectOne('assets/data/plate-boxes.json').flush(PlateBoxes)

      const wrong = ids.filter(id => told[id].length !== 2
        || told[id][0].frame.box !== null || told[id][0].frame.height !== frameHeight(boxes[id])
        || told[id][1].frame.height !== told[id][0].frame.height || String(told[id][1].frame.box) !== String(boxes[id]))
      expect(wrong).toEqual([])
      expect(ids.length).toBeGreaterThan(400)
    })

    it('is the same frame and the same box whatever the visitor has chosen for the cards, with each file asked for once', async () => {
      configure(FRAMED, 'silhouette')
      const plates = TestBed.inject(PagePlates)
      const store = TestBed.inject(MockStore)
      const whole = [
        { picture: 'assets/cards/birds/10.webp', credit: null, frame: { height: 54, box: null } },
        { picture: 'assets/cards/birds/10.webp', credit: CREDITS.plates[10], frame: { height: 54, box: BOXES.boxes[10] } },
      ]

      const first = answers(plates, 10)
      http.expectOne('stand-in/plates.json').flush(CREDITS)
      http.expectOne('stand-in/plate-boxes.json').flush(BOXES)
      expect(await first).toEqual(whole)

      for (const assetPack of ['robbie', 'plates', 'a pack the site no longer has', undefined, 'silhouette']) {
        store.setState({ app: { translatedContent: {}, assetPack } })
        expect(await answers(plates, 10)).withContext(String(assetPack)).toEqual(whole)
        http.expectNone(() => true)
      }
    })
  })

  describe('on the page', () => {
    let fixture: ComponentFixture<PagePlateComponent>

    const show = (plate: Plate): HTMLElement => {
      fixture = TestBed.createComponent(PagePlateComponent)
      fixture.componentRef.setInput('plate', plate)
      fixture.componentRef.setInput('name', 'A stand-in')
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

    beforeEach(() => {
      configure(FRAMED)
      window.scrollTo(0, 0)
    })

    it('has the frame at its height before the credit and the box are here, and at the same height after', async () => {
      const el = show({ picture: 'assets/cards/birds/10.webp?frame-first', credit: null, frame: { height: 54, box: null } })
      const frame = el.querySelector<HTMLElement>('.frame')
      // 320 pixels inside its line, and 54 eightieths of that tall.
      expect(frame.clientWidth).toBe(320)
      expect(frame.clientHeight).toBe(216)
      expect(el.querySelector('img')).toBeNull()

      fixture.componentRef.setInput('plate',
        { picture: 'assets/cards/birds/10.webp?frame-first', credit: CREDITS.plates[10], frame: { height: 54, box: BOXES.boxes[10] } })
      fixture.detectChanges()
      frame.scrollIntoView()
      await until(() => {
        fixture.detectChanges()
        return el.querySelector('img')?.naturalWidth > 0
      }, 'the picture in its frame')
      expect(frame.clientHeight).toBe(216)
    })

    it('lays the picture so that the box of the bird fills the frame up to its margin', async () => {
      const box = BOXES.boxes[10]
      const el = show({ picture: 'assets/cards/birds/10.webp?frame-placed', credit: CREDITS.plates[10], frame: { height: 54, box } })
      const frame = el.querySelector<HTMLElement>('.frame')
      frame.scrollIntoView()
      await until(() => {
        fixture.detectChanges()
        return !!el.querySelector('img')
      }, 'the picture in its frame')

      // The frame cuts the picture; what is measured is where the picture's box comes to lie inside the frame's line.
      expect(getComputedStyle(frame).overflow).toBe('hidden')
      const line = frame.getBoundingClientRect()
      const inside = { left: line.left + frame.clientLeft, top: line.top + frame.clientTop }
      const picture = el.querySelector('img').getBoundingClientRect()
      const pixel = picture.width / PICTURE.width
      expect(picture.height / PICTURE.height).toBeCloseTo(pixel, 3)
      const bird = {
        left: picture.left - inside.left + box[0] * pixel,
        right: picture.left - inside.left + (box[0] + box[2]) * pixel,
        top: picture.top - inside.top + box[1] * pixel,
        bottom: picture.top - inside.top + (box[1] + box[3]) * pixel,
      }
      // A margin of 16 pixels at the sides of a frame 320 wide, and the bird 288 wide.
      expect(bird.left).toBeCloseTo(16, 1)
      expect(bird.right).toBeCloseTo(304, 1)
      // 180.1 pixels tall in the 216, in the middle: 17.9 above and below.
      expect(bird.top).toBeCloseTo(17.95, 1)
      expect(bird.bottom).toBeCloseTo(198.05, 1)
    })

    it('takes the picture out when the page moves on to another card, and lays the next one by its own box', async () => {
      // The page keeps this component from one bird to the next.
      const first = { height: 54, box: BOXES.boxes[10] }
      const el = show({ picture: 'assets/cards/birds/10.webp?frame-moves', credit: CREDITS.plates[10], frame: first })
      const frame = el.querySelector<HTMLElement>('.frame')
      frame.scrollIntoView()
      await until(() => {
        fixture.detectChanges()
        return !!el.querySelector('img')
      }, 'the first picture in its frame')

      const next: Plate = {
        picture: 'assets/cards/birds/2000.webp?frame-moves',
        credit: CREDITS.plates[2000],
        frame: { height: GREATEST, box: BOXES.boxes[2000] },
      }
      fixture.componentRef.setInput('plate', next)
      fixture.detectChanges()
      // The frame is the next card's at once, and the first card's picture is not left in it.
      expect(frame.style.aspectRatio).toBe(`${STEPS} / ${GREATEST}`)
      expect(el.querySelector('img')).toBeNull()

      await until(() => {
        fixture.detectChanges()
        return !!el.querySelector('img')
      }, 'the next picture in its frame')
      const picture = el.querySelector('img')
      expect(picture.getAttribute('src')).toBe(next.picture)
      const at = placing(BOXES.boxes[2000], GREATEST)
      for (const side of ['left', 'top', 'width', 'height'] as const)
        expect(parseFloat(picture.style[side])).withContext(side).toBeCloseTo(at[side], 3)
    })

    it('draws the picture whole, in the picture\'s own shape, for a plate that comes without a frame', () => {
      const el = show({ picture: 'assets/cards/birds/10.webp?frame-none', credit: CREDITS.plates[10] })
      const frame = el.querySelector<HTMLElement>('.frame')
      expect(frame.style.aspectRatio).toBe('')
      expect(Math.round(frame.clientHeight / frame.clientWidth * 100)).toBe(Math.round(PICTURE.height / PICTURE.width * 100))
    })
  })
})
