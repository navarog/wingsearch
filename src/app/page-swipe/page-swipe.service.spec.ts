import { ApplicationRef } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { NavigationEnd, NavigationStart, Router } from '@angular/router'
import { Subject } from 'rxjs'
import { CountService } from '../count.service'
import { ListPlaceService } from '../list-place'
import { PageSwipe, STANDS_WITHIN, SwipeStage, ZOOMED_IN } from './page-swipe.service'
import { EDGE_STRIP, PRESS_WITHIN, SwipePage } from './swipe-rules'

// The drag between the list and Birdle, with the shell, the router and the count stood in for: a
// page of the spec's own in the document, touches that are events of the spec's own with the times
// the spec gives them, and slides that end when the spec says so. The rules themselves are held by
// swipe-rules.spec.ts, and a finger drags the built site in e2e/swipe-birdle.spec.ts.
// The count is stood in for by one that notes every use it is told: a drag tells it none, and a
// use that somebody comes to tell from the drag again is seen here.
describe('PageSwipe', () => {
  let swipe: PageSwipe
  let places: ListPlaceService
  let routerEvents: Subject<unknown>
  let navigate: jasmine.Spy
  let arrived: (went: boolean) => void
  let used: jasmine.Spy
  let holder: HTMLElement
  let root: HTMLElement
  let shown: SwipePage | null
  let beside: jasmine.Spy
  let gone: jasmine.Spy
  /** The slides the drag has begun, each with what it moves and how, and what ends it. */
  let slides: { on: Element, frames: Keyframe[], time: KeyframeAnimationOptions, ends: () => void, cancelled: jasmine.Spy }[]
  let now: number
  let width: number

  const layer = () => document.querySelector<HTMLElement>('.page-beside')
  /** Where an element has been moved to across, by its transform, in px: 0 where nothing moves it. */
  const moved = (element: HTMLElement) => Number(/translateX\((-?[\d.]+)px\)/.exec(element.style.transform)?.[1] ?? 0)
  /** The promises of a slide that has ended have been heard. */
  const settled = () => new Promise<void>(done => setTimeout(done))

  /** A touch of the spec's own on `target`: an event as a browser sends it, with the time it is to carry. */
  const pointer = (
    type: string, x: number, y: number, { on = root as Element, kind = 'touch', id = 1, primary = true, after = 16 } = {},
  ) => {
    now += after
    const event = new PointerEvent(type, { pointerType: kind, pointerId: id, isPrimary: primary, clientX: x, clientY: y, bubbles: true })
    Object.defineProperty(event, 'timeStamp', { value: now })
    on.dispatchEvent(event)
  }
  /** A finger down in the middle of the window that has gone `by` across, in two moves, and is held there. */
  const drags = (by: number, how: { on?: Element, from?: number } = {}) => {
    const from = how.from ?? width / 2
    pointer('pointerdown', from, 300, how)
    pointer('pointermove', from + by / 2, 300)
    pointer('pointermove', from + by, 300)
  }
  /** The finger is let go where it is, `after` milliseconds after its last move. */
  const letGo = (x: number, after = 400) => pointer('pointerup', x, 300, { after })
  /** Every slide that runs ends. */
  const slidesEnd = async () => {
    slides.forEach(slide => slide.ends())
    await settled()
  }

  beforeEach(() => {
    routerEvents = new Subject()
    navigate = jasmine.createSpy('navigateByUrl').and.callFake(() => new Promise<boolean>(done => arrived = done))
    used = jasmine.createSpy('used')
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { events: routerEvents, navigateByUrl: navigate } },
        { provide: CountService, useValue: { used } },
      ],
    })
    holder = document.createElement('div')
    root = document.createElement('div')
    root.innerHTML = '<main style="height: 600px"><p>a page</p><input class="field">'
      + '<div class="rail" style="overflow-x: auto"><button>a chip</button></div></main>'
    holder.append(root)
    document.body.append(holder)
    shown = 'list'
    beside = jasmine.createSpy('beside').and.callFake((to: SwipePage, into: HTMLElement) => into.append(`the ${to}`))
    gone = jasmine.createSpy('gone')
    slides = []
    spyOn(Element.prototype, 'animate').and.callFake(function(this: Element, frames: Keyframe[], time: KeyframeAnimationOptions) {
      let ends: () => void
      const finished = new Promise<void>(done => ends = done)
      const cancelled = jasmine.createSpy('cancel')
      slides.push({ on: this, frames, time, ends, cancelled })
      return { finished, cancel: cancelled } as unknown as Animation
    })
    now = 1000
    width = document.documentElement.clientWidth
    swipe = TestBed.inject(PageSwipe)
    places = TestBed.inject(ListPlaceService)
    const stage: SwipeStage = { root, page: () => shown, beside, gone }
    swipe.follow(stage)
  })

  afterEach(() => {
    // The service stops listening when the spec's app is taken down, after this: its page is none from here on.
    shown = null
    layer()?.remove()
    holder.remove()
  })

  describe('a finger that goes the page\'s way', () => {
    it('on the list, to the left: Birdle is drawn into a layer beside it, which takes no press and is kept from a screen reader', () => {
      drags(-40)

      expect(layer()).not.toBeNull()
      expect(layer().parentElement).withContext('outside the page, in the document\'s body').toBe(document.body)
      expect(layer().inert).toBe(true)
      expect(layer().getAttribute('aria-hidden')).toBe('true')
      expect(beside).toHaveBeenCalledOnceWith('puzzle', layer())
      expect(swipe.under).toBe(true)
    })

    it('on Birdle, to the right: the list is drawn beside it', () => {
      shown = 'puzzle'

      drags(40)

      expect(beside).toHaveBeenCalledOnceWith('list', layer())
    })

    it('moves the page by as much as the finger has gone, and the layer with it, edge to edge, by a transform alone', () => {
      drags(-40)
      expect(moved(root)).toBe(-40)
      expect(moved(layer())).withContext('the layer\'s left edge at the page\'s right edge').toBe(width - 40)

      pointer('pointermove', width / 2 - 150, 300)
      expect(moved(root)).toBe(-150)
      expect(moved(layer())).toBe(width - 150)
      expect([root.style.left, root.style.marginLeft, root.style.width, root.style.position])
        .withContext('nothing of the page\'s layout').toEqual(['', '', '', ''])
      expect(layer().style.position).toBe('fixed')
      expect([layer().style.left, layer().style.top, layer().style.width]).toEqual(['0px', '0px', `${width}px`])
    })

    it('on Birdle the page goes right and the list comes in from the left', () => {
      shown = 'puzzle'

      drags(60)

      expect(moved(root)).toBe(60)
      expect(moved(layer())).withContext('the layer\'s right edge at the page\'s left edge').toBe(60 - width)
    })

    it('goes no further back than where it stood, and no further than its own width', () => {
      drags(-40)

      pointer('pointermove', width / 2 + 80, 300)
      expect(moved(root)).withContext('a finger that has come back past where it began').toBe(0)
      expect(moved(layer())).toBe(width)

      pointer('pointermove', width / 2 - 5 * width, 300)
      expect(moved(root)).toBe(-width)
      expect(moved(layer())).toBe(0)
    })

    it('follows the finger across alone: a finger that goes up and down as well moves the page no other way', () => {
      drags(-60)

      pointer('pointermove', width / 2 - 60, 100)
      pointer('pointermove', width / 2 - 70, 520)

      expect(root.style.transform).toBe('translateX(-70px)')
    })

    it('cuts what reaches out of the box around the page sideways while it lasts, so that the window is no wider for it', async () => {
      drags(-40)
      expect(holder.style.overflowX).toBe('clip')

      letGo(width / 2 - 40)
      await slidesEnd()

      expect(holder.style.overflowX).toBe('')
    })
  })

  describe('where no drag begins', () => {
    const nothing = (where: string) => {
      expect(layer()).withContext(`${where}: the layer`).toBeNull()
      expect(root.style.transform).withContext(`${where}: the page`).toBe('')
      expect(beside).withContext(where).not.toHaveBeenCalled()
      expect(swipe.under).withContext(where).toBe(false)
    }

    it('under a mouse or a pen', () => {
      pointer('pointerdown', width / 2, 300, { kind: 'mouse' })
      pointer('pointermove', width / 2 - 200, 300, { kind: 'mouse' })
      nothing('a mouse')
      pointer('pointerup', width / 2 - 200, 300, { kind: 'mouse' })

      pointer('pointerdown', width / 2, 300, { kind: 'pen' })
      pointer('pointermove', width / 2 - 200, 300, { kind: 'pen' })
      nothing('a pen')
    })

    it('within the strip at either side of the window', () => {
      drags(-100, { from: width - EDGE_STRIP + 1 })
      nothing('from the right strip')
      letGo(0)

      shown = 'puzzle'
      drags(100, { from: EDGE_STRIP - 1 })
      nothing('from the left strip')
    })

    it('and one does from the first pixel past the strip', () => {
      drags(-100, { from: width - EDGE_STRIP })

      expect(moved(root)).toBe(-100)
    })

    it('in a text field, and in a box that scrolls by itself', () => {
      drags(-100, { on: root.querySelector('.field') })
      nothing('a text field')
      letGo(0)

      drags(-100, { on: root.querySelector('.rail button') })
      nothing('a chip of a rail that scrolls sideways')
    })

    it('on a page that is zoomed in, which the page then says for its stylesheet; at its own size again a drag begins', () => {
      const scale = spyOnProperty(window.visualViewport, 'scale', 'get').and.returnValue(2)
      window.visualViewport.dispatchEvent(new Event('resize'))
      expect(root.classList.contains(ZOOMED_IN)).withContext('told of the zoom, the page says so').toBe(true)
      expect(ZOOMED_IN).toBe('zoomed-in')

      drags(-100)
      nothing('a page at twice its size')
      letGo(width / 2 - 100)
      expect(slides).toEqual([])
      expect(navigate).not.toHaveBeenCalled()

      scale.and.returnValue(1)
      window.visualViewport.dispatchEvent(new Event('resize'))
      expect(root.classList.contains(ZOOMED_IN)).withContext('at its own size again').toBe(false)
      expect(root.hasAttribute('class')).withContext('and no empty class is left on the page').toBe(false)
      drags(-100)
      expect(layer()).not.toBeNull()
    })

    it('on a page whose zoom nobody told of: the touch asks the scale itself, and the page says so from then on', () => {
      spyOnProperty(window.visualViewport, 'scale', 'get').and.returnValue(1.5)

      drags(-100)

      nothing('a zoomed page, with no word of its zoom before the touch')
      expect(root.classList.contains(ZOOMED_IN)).toBe(true)
    })

    it('while something lies over the page: a sheet that is shown, a pane of a dialog', () => {
      const sheet = document.createElement('dialog')
      document.body.append(sheet)
      sheet.show()
      drags(-100)
      nothing('under a sheet')
      letGo(0)
      sheet.remove()

      const overlay = document.createElement('div')
      overlay.className = 'cdk-overlay-container'
      overlay.innerHTML = '<div class="cdk-overlay-pane"></div>'
      document.body.append(overlay)
      drags(-100)
      nothing('under a card\'s page')
      overlay.remove()
    })

    it('on a page that is neither the list\'s nor Birdle\'s', () => {
      shown = null

      drags(-100)

      nothing('a card\'s address')
    })

    it('with reduced motion asked for: no finger moves a page', () => {
      spyOn(window, 'matchMedia').and.callFake((query: string) => ({ matches: /prefers-reduced-motion: reduce/.test(query) }) as MediaQueryList)

      drags(-100)
      nothing('with reduced motion')
      letGo(width / 2 - 100)

      expect(navigate).not.toHaveBeenCalled()
    })

    it('for a finger that goes the other way, on either page', () => {
      drags(100)
      nothing('the list, to the right')
      letGo(0)

      shown = 'puzzle'
      drags(-100)
      nothing('Birdle, to the left')
    })

    it('for a finger that goes more along than across: that is the browser\'s scroll', () => {
      pointer('pointerdown', width / 2, 300)
      pointer('pointermove', width / 2 - 20, 340)
      pointer('pointermove', width / 2 - 200, 345)

      nothing('a scroll that turns sideways later')
    })

    it('for a finger that has rested before it goes anywhere', () => {
      pointer('pointerdown', width / 2, 300)
      pointer('pointermove', width / 2 - 100, 300, { after: 700 })
      pointer('pointermove', width / 2 - 200, 300)

      nothing('a long press')
    })

    it('with a second finger down before the first has gone anywhere', () => {
      pointer('pointerdown', width / 2, 300)
      pointer('pointerdown', width / 2 + 60, 200, { id: 2, primary: false })
      pointer('pointermove', width / 2 - 100, 300)
      pointer('pointermove', width / 2 - 200, 300)

      nothing('two fingers')
    })

    it('once the browser has taken the touch for its own', () => {
      pointer('pointerdown', width / 2, 300)
      pointer('pointercancel', width / 2, 300)
      pointer('pointermove', width / 2 - 100, 300)

      nothing('a touch that was taken away')
    })
  })

  describe('let go', () => {
    it('past a third of the window\'s width: both slide the rest of the way by their transforms, and then the door is gone through',
      async () => {
      const far = Math.ceil(width / 3) + 5
      drags(-far)
      letGo(width / 2 - far)

      expect(slides.map(slide => slide.on)).toEqual([root, layer()])
      expect(slides.flatMap(slide => slide.frames.flatMap(frame => Object.keys(frame))))
        .withContext('what the slides move').toEqual(Array(4).fill('transform'))
      expect(slides[0].frames).toEqual([{ transform: `translateX(${-far}px)` }, { transform: `translateX(${-width}px)` }])
      expect(slides[1].frames).toEqual([{ transform: `translateX(${width - far}px)` }, { transform: 'translateX(0px)' }])
      expect(Number(slides[0].time.duration)).withContext('how long the slide takes, in ms').toBeLessThan(300)
      expect(navigate).withContext('nothing before the slide has ended').not.toHaveBeenCalled()
      expect(used).not.toHaveBeenCalled()

      await slidesEnd()

      expect(navigate).toHaveBeenCalledOnceWith('/birdle')
      expect(used).withContext('no control\'s name is told: a drag is no press of the door').not.toHaveBeenCalled()
      expect(root.style.transform).withContext('the page that left stands where it stood, under the layer').toBe('')
      expect(moved(layer())).withContext('the page that came covers the window').toBe(0)
      expect(layer()).withContext('the layer stays until the page that came is the page').not.toBeNull()
    })

    it('on Birdle: the router goes to the list\'s address, and the count is told no door\'s name', async () => {
      shown = 'puzzle'
      drags(width / 2)
      letGo(width)
      await slidesEnd()

      expect(navigate).toHaveBeenCalledOnceWith('/')
      expect(used).not.toHaveBeenCalled()
    })

    it('short and slowly: both slide back, and nothing is left: no navigation, nothing counted, no layer, no style on the page',
      async () => {
      drags(-60)
      letGo(width / 2 - 60)

      expect(slides[0].frames).toEqual([{ transform: 'translateX(-60px)' }, { transform: 'translateX(0px)' }])
      expect(layer()).not.toBeNull()
      await slidesEnd()

      expect(layer()).toBeNull()
      expect(gone).toHaveBeenCalledTimes(1)
      expect(navigate).not.toHaveBeenCalled()
      expect(used).not.toHaveBeenCalled()
      expect(root.hasAttribute('style')).withContext('the page\'s own element').toBe(false)
      expect(holder.hasAttribute('style')).withContext('the box around it').toBe(false)
      expect(swipe.under).toBe(false)
    })

    describe('is no press of what lay under the finger', () => {
      /** What of a press reached the page: the kinds of event that a listener in the page heard. */
      let heard: string[]
      const hears = (event: Event) => heard.push(event.type)
      /** The mouse events and the click that a browser makes of a touch it takes for a tap, as events of the spec's own on the page. */
      const press = (how: { pointer?: number, detail?: number } = {}) => {
        const { pointer = 1, detail = 1 } = how
        const events = [
          new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail }),
          new MouseEvent('mouseup', { bubbles: true, cancelable: true, detail }),
          new PointerEvent('click', { bubbles: true, cancelable: true, detail, pointerId: pointer, pointerType: 'touch' }),
        ]
        events.forEach(event => root.querySelector('p').dispatchEvent(event))
        return events.map(event => event.defaultPrevented)
      }

      beforeEach(() => {
        heard = []
        for (const type of ['mousedown', 'mouseup', 'click'])
          root.addEventListener(type, hears)
      })

      it('the mouse events and the click that a browser makes of a touch that was a drag are cancelled and reach nothing in the page',
        async () => {
        // 12px: past what the drag takes for its own, and inside what a browser can still take for a tap.
        drags(-12)
        expect(moved(root)).withContext('the touch is a drag').toBe(-12)
        letGo(width / 2 - 12)

        expect(press()).withContext('each is cancelled: nothing takes the keyboard, nothing is pressed').toEqual([true, true, true])
        expect(heard).toEqual([])
        await slidesEnd()
        expect(navigate).not.toHaveBeenCalled()

        expect(press()).withContext('the next press is the visitor\'s own').toEqual([false, false, false])
        expect(heard).toEqual(['mousedown', 'mouseup', 'click'])
      })

      it('so are those of a drag that was carried across', async () => {
        drags(-Math.ceil(width / 2))
        letGo(width / 2 - Math.ceil(width / 2))

        expect(press()).toEqual([true, true, true])
        expect(heard).toEqual([])
      })

      it('a tap is a press as ever: a finger that went nowhere', () => {
        pointer('pointerdown', width / 2, 300)
        pointer('pointerup', width / 2, 300)

        expect(press()).toEqual([false, false, false])
        expect(heard).toEqual(['mousedown', 'mouseup', 'click'])
      })

      it('so is the press of a finger that went the other way, or more along than across: no drag was begun', () => {
        drags(12)
        letGo(width / 2 + 12)
        expect(press()).toEqual([false, false, false])

        pointer('pointerdown', width / 2, 300)
        pointer('pointermove', width / 2 - 6, 312)
        pointer('pointerup', width / 2 - 6, 312)
        expect(press()).toEqual([false, false, false])
        expect(heard).toEqual(['mousedown', 'mouseup', 'click', 'mousedown', 'mouseup', 'click'])
      })

      it('a click that a key or a script makes straight after a drag is that key\'s, and so is a press that names another pointer', () => {
        drags(-12)
        letGo(width / 2 - 12)

        const byKey = new PointerEvent('click', { bubbles: true, cancelable: true, detail: 0, pointerId: -1 })
        root.querySelector('p').dispatchEvent(byKey)
        const byAnother = new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerId: 2, pointerType: 'touch' })
        root.querySelector('p').dispatchEvent(byAnother)

        expect([byKey.defaultPrevented, byAnother.defaultPrevented]).toEqual([false, false])
        expect(heard).toEqual(['click', 'click'])
        expect(press()).withContext('and the touch\'s own press is still none after them').toEqual([true, true, true])
      })

      it('a press that begins with a touch or a mouse button of its own is that one\'s, however soon it comes', () => {
        drags(-12)
        letGo(width / 2 - 12)
        pointer('pointerdown', width / 2, 300, { kind: 'mouse', id: 5 })

        expect(press({ pointer: 5 })).toEqual([false, false, false])
        expect(heard).toEqual(['mousedown', 'mouseup', 'click'])
      })

      it('a press that comes later than seven tenths of a second after the finger was let go is no press of that touch', () => {
        const clock = performance.now.bind(performance)
        let later = 0
        spyOn(performance, 'now').and.callFake(() => clock() + later)
        drags(-12)
        letGo(width / 2 - 12)

        later = PRESS_WITHIN + 1

        expect(press()).toEqual([false, false, false])
        expect(heard).toEqual(['mousedown', 'mouseup', 'click'])
      })

      it('a touch that the browser took away is followed by no press of its own: the next one is the visitor\'s', () => {
        drags(-12)
        pointer('pointercancel', width / 2 - 12, 300)

        expect(press()).toEqual([false, false, false])
      })
    })

    it('short and fast, a flick: it is carried across', async () => {
      drags(-60)
      letGo(width / 2 - 60, 10)
      await slidesEnd()

      expect(navigate).toHaveBeenCalledOnceWith('/birdle')
    })

    it('far, with the finger flicked back at the end: it springs back', async () => {
      const far = Math.ceil(width / 2)
      drags(-far)
      // Held there, and then back by 60px in two quick moves.
      pointer('pointermove', width / 2 - far + 30, 300, { after: 200 })
      pointer('pointermove', width / 2 - far + 60, 300)
      letGo(width / 2 - far + 60, 10)
      await slidesEnd()

      expect(navigate).not.toHaveBeenCalled()
      expect(layer()).toBeNull()
    })

    it('taken away by the browser, which scrolls or zooms: it springs back', async () => {
      drags(-Math.ceil(width / 2))
      pointer('pointercancel', 0, 0)
      await slidesEnd()

      expect(navigate).not.toHaveBeenCalled()
      expect(used).not.toHaveBeenCalled()
      expect(layer()).toBeNull()
      expect(root.hasAttribute('style')).toBe(false)
    })

    it('where the page stands already, without a slide: a finger that came all the way back', async () => {
      drags(-60)
      pointer('pointermove', width / 2 + 20, 300)
      letGo(width / 2 + 20)
      await settled()

      expect(slides).toEqual([])
      expect(layer()).toBeNull()
      expect(navigate).not.toHaveBeenCalled()
    })
  })

  describe('the page that came', () => {
    const carried = async (from: SwipePage) => {
      shown = from
      const way = from === 'list' ? -1 : 1
      drags(way * Math.ceil(width / 2))
      letGo(width / 2 + way * Math.ceil(width / 2))
      await slidesEnd()
    }

    it('lies under the layer until the layer is taken away, whatever of it has a z-index: the page is a stacking context of its own, '
      + 'while it follows the finger and once its transform is gone', async () => {
      drags(-40)
      expect(getComputedStyle(root).isolation).withContext('while the page follows the finger').toBe('isolate')

      letGo(width / 2 - 40)
      await slidesEnd()
      expect(getComputedStyle(root).isolation).withContext('sprung back: nothing is left').toBe('auto')

      await carried('list')
      expect(layer()).not.toBeNull()
      expect(root.style.transform).withContext('carried across: the page stands where it stood, under the layer').toBe('')
      expect(getComputedStyle(root).isolation).withContext('and is still a stacking context of its own').toBe('isolate')
      expect(Number(getComputedStyle(layer()).zIndex)).withContext('the layer, over a context that has no z-index of its own')
        .toBeGreaterThan(0)

      routerEvents.next(new NavigationEnd(1, '/birdle', '/birdle'))
      TestBed.inject(ApplicationRef).tick()
      expect(layer()).toBeNull()
      expect(getComputedStyle(root).isolation).withContext('the layer is gone').toBe('auto')
    })

    it('Birdle: the layer is taken away in the pass that draws the puzzle in the page, after the router has arrived', async () => {
      await carried('list')
      routerEvents.next(new NavigationStart(1, '/birdle'))
      expect(layer()).withContext('the router is on its way').not.toBeNull()

      routerEvents.next(new NavigationEnd(1, '/birdle', '/birdle'))
      expect(layer()).withContext('arrived, and not drawn yet').not.toBeNull()
      TestBed.inject(ApplicationRef).tick()

      expect(layer()).toBeNull()
      expect(gone).toHaveBeenCalledTimes(1)
      expect(root.hasAttribute('style')).toBe(false)
      expect(swipe.under).toBe(false)
    })

    it('the list: the layer is taken away when the list says that it stands, and not when the router arrives', async () => {
      await carried('puzzle')
      routerEvents.next(new NavigationStart(1, '/'))
      routerEvents.next(new NavigationEnd(1, '/', '/'))
      TestBed.inject(ApplicationRef).tick()
      expect(layer()).withContext('the list is drawn and does not stand yet').not.toBeNull()

      places.stands()

      expect(layer()).toBeNull()
      expect(gone).toHaveBeenCalledTimes(1)
    })

    it('a list that does not say so within nine seconds: the layer is taken away all the same', async () => {
      jasmine.clock().install()
      try {
        shown = 'puzzle'
        drags(Math.ceil(width / 2))
        letGo(width)
        slides.forEach(slide => slide.ends())
        // The promises of the two slides, without a timer: the clock is the spec's.
        for (let turn = 0; turn < 8; turn++)
          await Promise.resolve()
        expect(navigate).toHaveBeenCalledOnceWith('/')
        expect(STANDS_WITHIN).toBe(9000)

        jasmine.clock().tick(STANDS_WITHIN - 1)
        expect(layer()).not.toBeNull()
        jasmine.clock().tick(1)

        expect(layer()).toBeNull()
        expect(gone).toHaveBeenCalledTimes(1)
      } finally {
        jasmine.clock().uninstall()
      }
    })

    it('a navigation that the router refuses: the layer is taken away, and the page stands as it stood', async () => {
      await carried('list')

      arrived(false)
      await settled()

      expect(layer()).toBeNull()
      expect(root.hasAttribute('style')).toBe(false)
    })

    it('hears no later word of the list: a list that stands again long after moves nothing', async () => {
      await carried('puzzle')
      places.stands()
      expect(gone).toHaveBeenCalledTimes(1)

      places.stands()

      expect(gone).toHaveBeenCalledTimes(1)
    })
  })

  describe('one drag at a time', () => {
    it('a finger that comes down while the slide runs begins nothing, and the slide ends as it was to end', async () => {
      const far = Math.ceil(width / 2)
      drags(-far)
      letGo(width / 2 - far)

      drags(-far)
      letGo(width / 2 - far)
      shown = 'puzzle'
      drags(far)
      expect(beside).toHaveBeenCalledTimes(1)
      expect(slides.length).toBe(2)

      await slidesEnd()
      expect(navigate).toHaveBeenCalledOnceWith('/birdle')
    })

    it('a finger that comes down while the page that came is being drawn begins nothing', async () => {
      const far = Math.ceil(width / 2)
      drags(-far)
      letGo(width / 2 - far)
      await slidesEnd()

      shown = 'puzzle'
      drags(far)
      letGo(width)

      expect(beside).toHaveBeenCalledTimes(1)
      expect(navigate).toHaveBeenCalledTimes(1)
    })

    it('ends when somebody else leaves the page while it follows a finger: the browser\'s Back', () => {
      drags(-100)

      routerEvents.next(new NavigationStart(1, '/card/182', 'popstate'))

      expect(layer()).toBeNull()
      expect(gone).toHaveBeenCalledTimes(1)
      expect(root.hasAttribute('style')).toBe(false)
      // The finger that is still down moves nothing any more.
      pointer('pointermove', width / 2 - 200, 300)
      expect(root.style.transform).toBe('')
    })
  })

  describe('when the app is taken down', () => {
    it('hears nothing more: a drag that was under way is over, with no layer and no style left, and a later touch begins none', () => {
      drags(-40)
      expect(layer()).not.toBeNull()

      swipe.ngOnDestroy()

      expect(layer()).toBeNull()
      expect(root.hasAttribute('style')).toBe(false)
      expect(gone).withContext('the shell goes with the app, and is told nothing').not.toHaveBeenCalled()
      pointer('pointermove', width / 2 - 80, 300)
      letGo(width / 2 - 80)
      drags(-60)
      expect(layer()).toBeNull()
      expect(slides).toEqual([])
    })

    it('cancels no press any more: the click after a drag whose finger was let go as the app went', () => {
      const heard: string[] = []
      root.addEventListener('click', event => heard.push(event.type))
      drags(-12)
      letGo(width / 2 - 12)

      swipe.ngOnDestroy()
      const click = new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerId: 1, pointerType: 'touch' })
      root.dispatchEvent(click)

      expect(click.defaultPrevented).toBe(false)
      expect(heard).toEqual(['click'])
    })
  })

  describe('whether a finger has touched the page', () => {
    it('is no until one has, whatever a mouse does, and yes from then on', () => {
      expect(swipe.touched).toBe(false)
      pointer('pointerdown', 10, 10, { kind: 'mouse' })
      expect(swipe.touched).toBe(false)

      pointer('pointerdown', 10, 10)

      expect(swipe.touched).toBe(true)
    })
  })
})
