import {
  ACROSS, BIRDLE_LIES, CARRIED_FROM, EDGE_STRIP, FLICK, FLICK_WAY, PRESS_WITHIN, RESTED, SLIDE, SLIDE_LEAST, SLOP, ZOOMED_FROM,
  ending, keepsOff, notAFinger, sameTouch, slideTime, somethingOver, taken, wayOn, zoomedIn,
} from './swipe-rules'

// The rules of the drag between the list and Birdle, each by itself: which way, who may begin one
// and where, when a touch is taken for one, and how it ends. PageSwipe follows them
// (page-swipe.service.spec.ts), and the browser tests drag with a finger (e2e/swipe-birdle.spec.ts).
describe('the rules of the drag between the list and Birdle', () => {
  describe('which way', () => {
    it('Birdle lies to the right of the list, as its door stands to the right of "Cards"', () => {
      expect(BIRDLE_LIES).toBe('right')
    })

    it('on the list a finger goes left to bring Birdle, and on Birdle it goes right to bring the list', () => {
      expect(wayOn('list')).toBe(-1)
      expect(wayOn('puzzle')).toBe(1)
    })

    it('is turned by the one word: with Birdle to the left, a finger goes right on the list and left on Birdle', () => {
      expect(wayOn('list', 'left')).toBe(1)
      expect(wayOn('puzzle', 'left')).toBe(-1)
    })
  })

  describe('who may begin one, and where across the window', () => {
    const touch = { kind: 'touch', primary: true, x: 195, width: 390 }

    it('one finger on a touch screen, away from the window\'s sides', () => {
      expect(notAFinger(touch)).toBeNull()
    })

    it('not a mouse and not a pen: they have the band\'s doors', () => {
      expect(notAFinger({ ...touch, kind: 'mouse' })).toBe('kind')
      expect(notAFinger({ ...touch, kind: 'pen' })).toBe('kind')
    })

    it('not a second finger', () => {
      expect(notAFinger({ ...touch, primary: false })).toBe('second')
    })

    it('not within the strip at either side, which is the browser\'s for its Back and Forward: 24px, twice the page\'s side room', () => {
      expect(EDGE_STRIP).toBe(24)
      for (const x of [0, 12, 23, 367, 380, 390])
        expect(notAFinger({ ...touch, x })).withContext(`at ${x} of 390`).toBe('side')
      for (const x of [24, 25, 365, 366])
        expect(notAFinger({ ...touch, x })).withContext(`at ${x} of 390`).toBeNull()
    })

    it('the strip is measured from the window\'s own sides, whatever its width', () => {
      expect(notAFinger({ ...touch, x: 1260, width: 1280 })).toBe('side')
      expect(notAFinger({ ...touch, x: 1256, width: 1280 })).toBeNull()
    })
  })

  describe('where inside the page', () => {
    let root: HTMLElement

    /** A page with `markup` in it, in the document, so that its styles are computed. */
    const page = (markup: string) => {
      root = document.createElement('div')
      root.innerHTML = markup
      document.body.append(root)
      return (selector: string) => root.querySelector(selector)
    }

    afterEach(() => root?.remove())

    it('anywhere on the page\'s own ground, text, pictures, links and buttons', () => {
      const at = page('<main><p>text</p><a href="#">a link</a><button>a button</button><img alt=""></main>')

      for (const what of ['main', 'p', 'a', 'button', 'img'])
        expect(keepsOff(at(what), root)).withContext(what).toBeNull()
    })

    it('not in a text field, a list to choose from or a text that can be edited: a finger moves the text or the caret there', () => {
      const at = page('<label>Search <input></label><textarea></textarea><select><option>one</option></select>'
        + '<div contenteditable="true"><b>bold</b></div><div contenteditable="false"><i>plain</i></div>')

      for (const what of ['input', 'textarea', 'select', 'option', '[contenteditable="true"]', 'b'])
        expect(keepsOff(at(what), root)).withContext(what).toBe('field')
      expect(keepsOff(at('label'), root)).withContext('the label beside a field').toBeNull()
      expect(keepsOff(at('i'), root)).withContext('a text that says it cannot be edited').toBeNull()
    })

    it('not in or over a box that scrolls by itself, sideways or up and down, however deep in it the finger lands', () => {
      const at = page('<div class="rail" style="overflow-x: auto"><button><span>a chip</span></button></div>'
        + '<ul class="options" style="overflow-y: scroll"><li>a bird</li></ul>'
        + '<div class="cut" style="overflow: hidden"><em>cut, and not scrolled</em></div>'
        + '<div class="clip" style="overflow-x: clip"><strong>clipped</strong></div>')

      expect(keepsOff(at('.rail'), root)).toBe('scrolls')
      expect(keepsOff(at('.rail span'), root)).toBe('scrolls')
      expect(keepsOff(at('.options li'), root)).toBe('scrolls')
      expect(keepsOff(at('.cut em'), root)).withContext('a box that only cuts what reaches out of it').toBeNull()
      expect(keepsOff(at('.clip strong'), root)).toBeNull()
    })

    it('not in a box that says something of touches itself, as the frame of a bird\'s two maps does', () => {
      const at = page('<div class="frame" style="touch-action: pan-y pinch-zoom"><svg><path></path></svg></div>'
        + '<div class="plain"><span>x</span></div>')

      expect(keepsOff(at('.frame path'), root)).toBe('touches')
      expect(keepsOff(at('.frame'), root)).toBe('touches')
      expect(keepsOff(at('.plain span'), root)).toBeNull()
    })

    it('goes by the boxes inside the page: what the page itself says of touches or of what reaches out of it keeps nothing off', () => {
      const at = page('<p>text</p>')
      root.style.touchAction = 'pan-y pinch-zoom'
      root.style.overflowX = 'auto'

      expect(keepsOff(at('p'), root)).toBeNull()
      expect(keepsOff(root, root)).toBeNull()
    })

    it('not outside the page: on a layer that lies in the document beside it, or on nothing', () => {
      page('<p>text</p>')
      const beside = document.createElement('div')
      document.body.append(beside)

      expect(keepsOff(beside, root)).toBe('outside')
      expect(keepsOff(document.body, root)).toBe('outside')
      expect(keepsOff(null, root)).toBe('outside')
      beside.remove()
    })
  })

  describe('whether anything lies over the page', () => {
    let added: Element[]

    /** `markup` in the document's body, taken out again after the test. */
    const inThePage = (markup: string) => {
      const holder = document.createElement('div')
      holder.innerHTML = markup
      added.push(holder)
      document.body.append(holder)
      return holder
    }

    beforeEach(() => added = [])
    afterEach(() => {
      added.forEach(one => one.remove())
      document.documentElement.classList.remove('cdk-global-scrollblock')
    })

    it('nothing over a page as it stands, with the overlay\'s container empty and a sheet and a note\'s box in it that are closed', () => {
      inThePage('<div class="cdk-overlay-container"></div><dialog>a sheet</dialog><div popover="manual" class="box">a note</div>')

      expect(somethingOver(document)).toBe(false)
    })

    it('a card\'s page, a dialog or a list of Material\'s: a pane in the overlay\'s container, or its backdrop', () => {
      const overlay = inThePage('<div class="cdk-overlay-container"><div class="cdk-overlay-pane"></div></div>')
      expect(somethingOver(document)).withContext('a pane').toBe(true)

      overlay.innerHTML = '<div class="cdk-overlay-container"><div class="cdk-overlay-backdrop"></div></div>'
      expect(somethingOver(document)).withContext('a backdrop').toBe(true)
    })

    it('a page that a dialog holds still', () => {
      document.documentElement.classList.add('cdk-global-scrollblock')

      expect(somethingOver(document)).toBe(true)
    })

    it('a sheet that is shown: Birdle\'s two', () => {
      const sheet = inThePage('<dialog>How to play</dialog>').querySelector('dialog')
      sheet.show()

      expect(somethingOver(document)).toBe(true)
      sheet.close()
      expect(somethingOver(document)).toBe(false)
    })

    it('a box that is shown as a popover, by the browser or by its class: the language picker\'s panel, the box of a note', () => {
      const holder = inThePage('<div popover="manual">a panel</div><div popover="manual" class="box">a note</div>')
      const [panel, note] = [...holder.querySelectorAll<HTMLElement>('[popover]')]

      panel.showPopover()
      expect(somethingOver(document)).withContext('shown by the browser').toBe(true)
      panel.hidePopover()
      expect(somethingOver(document)).toBe(false)

      note.classList.add('shown')
      expect(somethingOver(document)).withContext('shown by its class').toBe(true)
    })
  })

  describe('when a touch is a drag of ours', () => {
    it('is open until the finger has gone 10px', () => {
      expect(SLOP).toBe(10)
      expect(taken(-9, 0, -1, 0)).toBe('open')
      expect(taken(0, 9, -1, 0)).toBe('open')
      expect(taken(-7, 7, -1, 0)).toBe('open')
    })

    it('is ours where the finger has gone the page\'s way, half as far again across as along at the least', () => {
      expect(ACROSS).toBe(1.5)
      expect(taken(-10, 0, -1, 0)).toBe('ours')
      expect(taken(-30, 20, -1, 0)).toBe('ours')
      expect(taken(-30, -20, -1, 0)).toBe('ours')
      expect(taken(12, 3, 1, 0)).toBe('ours')
    })

    it('is the browser\'s where it has gone more along than that: a scroll', () => {
      expect(taken(-29, 20, -1, 0)).toBe('theirs')
      expect(taken(-10, 20, -1, 0)).toBe('theirs')
      expect(taken(0, -40, -1, 0)).toBe('theirs')
      expect(taken(-12, 12, -1, 0)).toBe('theirs')
    })

    it('is nobody\'s where it has gone the other way', () => {
      expect(taken(40, 0, -1, 0)).toBe('theirs')
      expect(taken(-40, 0, 1, 0)).toBe('theirs')
    })

    it('is the browser\'s after a finger that rested for more than half a second before it went anywhere: a long press', () => {
      expect(RESTED).toBe(500)
      expect(taken(-40, 0, -1, 500)).toBe('ours')
      expect(taken(-40, 0, -1, 501)).toBe('theirs')
      expect(taken(-4, 0, -1, 2000)).withContext('still resting').toBe('open')
    })
  })

  describe('a page that is zoomed in', () => {
    it('is one whose scale is a hundredth above 1 or more: the browser moves the part of it that the window shows', () => {
      expect(ZOOMED_FROM).toBe(1.01)
      expect(zoomedIn(2)).toBe(true)
      expect(zoomedIn(1.01)).toBe(true)
      expect(zoomedIn(5)).toBe(true)
    })

    it('is not a page at its own size, or one that a pinch left a hair larger', () => {
      expect(zoomedIn(1)).toBe(false)
      expect(zoomedIn(1.009)).toBe(false)
      expect(zoomedIn(0.5)).withContext('a page that is shown smaller has nothing out of sight').toBe(false)
    })

    it('is not the page of a browser that says no scale', () => {
      expect(zoomedIn(undefined)).toBe(false)
    })
  })

  describe('the browser\'s own press for a touch that was a drag', () => {
    it('is the mouse events and the click that come once the finger is let go, each of which names no pointer or the drag\'s', () => {
      expect(sameTouch({ type: 'mousedown', detail: 1 }, 7, 0)).toBe(true)
      expect(sameTouch({ type: 'mouseup', detail: 1 }, 7, 2)).toBe(true)
      expect(sameTouch({ type: 'click', detail: 1, pointer: 7 }, 7, 3)).toBe(true)
      expect(sameTouch({ type: 'click', detail: 1 }, 7, 3)).withContext('a click of a browser that names no pointer on it').toBe(true)
    })

    it('may come as late as seven tenths of a second after the finger was let go, and no later', () => {
      expect(PRESS_WITHIN).toBe(700)
      expect(sameTouch({ type: 'click', detail: 1, pointer: 7 }, 7, 700)).toBe(true)
      expect(sameTouch({ type: 'click', detail: 1, pointer: 7 }, 7, 701)).toBe(false)
      expect(sameTouch({ type: 'mousedown', detail: 1 }, 7, 701)).toBe(false)
    })

    it('is not a click that a key or a script made, which counts no press', () => {
      expect(sameTouch({ type: 'click', detail: 0, pointer: -1 }, 7, 3)).toBe(false)
      expect(sameTouch({ type: 'click', detail: 0 }, 7, 3)).toBe(false)
    })

    it('is not a press that names another pointer', () => {
      expect(sameTouch({ type: 'click', detail: 1, pointer: 8 }, 7, 3)).toBe(false)
      expect(sameTouch({ type: 'click', detail: 1, pointer: -1 }, 7, 3)).toBe(false)
    })
  })

  describe('how a drag ends', () => {
    it('is carried across when it is let go past a third of the window\'s width', () => {
      expect(CARRIED_FROM).toBe(1 / 3)
      expect(ending(130, 0, 390)).toBe('across')
      expect(ending(129, 0, 390)).toBe('back')
      expect(ending(427, 0, 1280)).toBe('across')
      expect(ending(426, 0, 1280)).toBe('back')
      expect(ending(390, 0, 390)).toBe('across')
    })

    it('is carried across sooner by a flick: half a pixel a millisecond or more, after 24px at the least', () => {
      expect([FLICK, FLICK_WAY]).toEqual([0.5, 24])
      expect(ending(60, 0.5, 390)).toBe('across')
      expect(ending(60, 0.49, 390)).toBe('back')
      expect(ending(24, 2, 390)).toBe('across')
      expect(ending(23, 2, 390)).withContext('a flick that has hardly gone anywhere').toBe('back')
    })

    it('springs back when the finger was flicked back, however far it had gone', () => {
      expect(ending(300, -0.5, 390)).toBe('back')
      expect(ending(300, -0.49, 390)).toBe('across')
    })

    it('springs back when it is let go short and slowly', () => {
      expect(ending(0, 0, 390)).toBe('back')
      expect(ending(100, 0.2, 390)).toBe('back')
    })

    it('slides the rest of the way in a time that goes by how far that is: under 300 ms, and never under 120', () => {
      expect([SLIDE, SLIDE_LEAST]).toEqual([280, 120])
      expect(slideTime(390, 390)).toBe(280)
      expect(slideTime(260, 390)).toBe(187)
      expect(slideTime(195, 390)).toBe(140)
      expect(slideTime(10, 390)).toBe(120)
      expect(slideTime(0, 390)).toBe(120)
      expect(slideTime(2000, 390)).withContext('never longer than the longest').toBe(280)
    })
  })
})
