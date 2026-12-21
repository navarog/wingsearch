import { TestBed } from '@angular/core/testing'
import { BAR_MEASURE, BarKind, BarRoom, SITE_BARS, roomOf, roomProperty } from './bar-room'

// The site draws its own bar where an element scrolls by itself (src/_scrollbar.scss), in exactly
// the room the browser's own bar takes. What that room is, the browser says: these specs stand in
// for it, so that they hold whatever the browser they run in does with its bars.
describe('the room of the browser\'s own bars, said on the root element', () => {
  const root = document.documentElement
  let rooms: Record<BarKind, number>
  let measured: number
  let before: { class: string | null, style: string | null }

  /** The app starts in a browser whose bars take this much room. */
  const start = (auto: number, thin: number) => {
    rooms = { auto, thin }
    measured = 0
    const measure = { room: (kind: BarKind) => { measured++; return rooms[kind] } }
    TestBed.configureTestingModule({ providers: [{ provide: BAR_MEASURE, useValue: measure }] })
    TestBed.inject(BarRoom).follow()
  }
  const said = () => ({
    class: root.classList.contains(SITE_BARS),
    auto: root.style.getPropertyValue(roomProperty('auto')),
    thin: root.style.getPropertyValue(roomProperty('thin')),
  })
  const NOTHING = { class: false, auto: '', thin: '' }
  const attributes = () => ({ class: root.getAttribute('class'), style: root.getAttribute('style') })
  const resized = () => window.dispatchEvent(new Event('resize'))

  beforeEach(() => {
    before = attributes()
  })

  afterEach(() => {
    for (const [name, value] of Object.entries(before))
      if (value === null) root.removeAttribute(name)
      else root.setAttribute(name, value)
  })

  it('has the class and the two numbers where a bar takes room', () => {
    start(15, 10)

    expect(said()).toEqual({ class: true, auto: '15px', thin: '10px' })
  })

  it('has nothing where bars lie over the content: no class, no number, and no attribute that was not there', () => {
    start(0, 0)

    expect(said()).toEqual(NOTHING)
    expect(attributes()).toEqual(before)
  })

  it('has nothing where only one kind of bar takes room', () => {
    start(15, 0)
    expect(said()).toEqual(NOTHING)
    TestBed.resetTestingModule()

    start(0, 10)
    expect(said()).toEqual(NOTHING)
    expect(attributes()).toEqual(before)
  })

  it('writes a room that is no whole number of pixels to the fourth place, rounded up', () => {
    // 15 and 10 device pixels with the page zoomed to 110%.
    start(15 / 1.1, 10 / 1.1)

    expect(said()).toEqual({ class: true, auto: '13.6364px', thin: '9.091px' })
  })

  it('measures again when the window is resized, and writes nothing where the room is what it was', () => {
    start(15, 10)
    expect(measured).toBe(2)
    const written: string[] = []
    const watch = new MutationObserver(records => written.push(...records.map(record => record.attributeName)))
    watch.observe(root, { attributes: true })

    resized()

    expect(measured).toBe(4)
    expect(watch.takeRecords()).toEqual([])
    expect(written).toEqual([])
    expect(said()).toEqual({ class: true, auto: '15px', thin: '10px' })
    watch.disconnect()
  })

  it('follows a zoom, which is a resize to the page: the numbers are the room as it is then', () => {
    start(15, 10)

    // The page is zoomed to 150%: the browser's bar keeps its device pixels.
    rooms = { auto: 10, thin: 20 / 3 }
    resized()

    expect(said()).toEqual({ class: true, auto: '10px', thin: '6.6667px' })
  })

  it('takes the class and the numbers away when bars take room no longer', () => {
    start(15, 10)

    rooms = { auto: 0, thin: 0 }
    resized()

    expect(said()).toEqual(NOTHING)
  })

  it('sets the class when bars come to take room that took none at the start', () => {
    start(0, 0)

    rooms = { auto: 15, thin: 10 }
    resized()

    expect(said()).toEqual({ class: true, auto: '15px', thin: '10px' })
  })

  it('hears nothing once the app is taken down', () => {
    start(15, 10)
    TestBed.resetTestingModule()

    resized()

    expect(measured).toBe(2)
  })

  describe('the measure in the browser the specs run in', () => {
    /** The room of a bar as a box of the spec's own shows it, in whole pixels. */
    const shown = (kind: BarKind) => {
      const box = document.createElement('div')
      box.style.cssText = 'position: absolute; top: 0; left: 0; width: 80px; height: 80px; overflow: scroll'
      box.style.setProperty('scrollbar-width', kind)
      document.body.appendChild(box)
      const room = box.offsetWidth - box.clientWidth
      box.remove()
      return room
    }

    it('is the room a box that always scrolls gives its bar, for each kind, and leaves nothing in the page', () => {
      const children = document.body.children.length

      for (const kind of ['auto', 'thin'] as BarKind[]) {
        const room = roomOf(document, kind)
        expect(room).toBeGreaterThanOrEqual(0)
        expect(Math.round(room)).toBe(shown(kind))
      }

      expect(document.body.children.length).toBe(children)
    })

    it('is what the app is handed', () => {
      const measure = TestBed.inject(BAR_MEASURE)

      expect(measure.room('auto')).toBe(roomOf(document, 'auto'))
      expect(measure.room('thin')).toBe(roomOf(document, 'thin'))
    })

    it('says a class exactly where that room is some', () => {
      TestBed.inject(BarRoom).follow()

      expect(root.classList.contains(SITE_BARS)).toBe(roomOf(document, 'auto') > 0 && roomOf(document, 'thin') > 0)
    })
  })
})
