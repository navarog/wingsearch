import { TestBed } from '@angular/core/testing'
import { HeadForm, HeadPart } from './head-form'
import { headStandIns } from './head-form.fake'
import { DOORS_FROM, THIN_FROM } from './head-widths'

// The form of the head of the list's page: tall at the page's top, thin once the page is scrolled.
// Two lines say which, told by an observer that is in the spec's hands here; the band and the two
// parts of the thin head are stand-ins of plain elements.
describe('HeadForm', () => {
  let stand: ReturnType<typeof headStandIns>
  let head: HeadForm
  let page: HTMLElement
  /** The two lines, as the band draws them. */
  let lower: HTMLElement
  let upper: HTMLElement
  /** Every phase the parts were told to draw, in order. */
  let drawn: string[]

  /** A part of the head: an element of the page with what it holds, which writes down the phase it is told to draw. */
  const part = (holds: string): HeadPart => {
    const root = page.appendChild(document.createElement('div'))
    root.innerHTML = holds
    return { root, draw: () => drawn.push(head.phase()) }
  }
  /** The head, made in a window of a width, with its two lines in the page. */
  function make(width = DOORS_FROM) {
    stand = headStandIns(width)
    TestBed.configureTestingModule({})
    head = TestBed.inject(HeadForm)
    page = document.body.appendChild(document.createElement('div'))
    lower = page.appendChild(document.createElement('span'))
    upper = page.appendChild(document.createElement('span'))
    drawn = []
  }
  /** The lines are watched, and the watcher has said where the page stands as the watching begins: at its top. */
  function watched() {
    head.watch({ thin: lower, tall: upper })
    stand.watcher().sees([lower, false], [upper, false])
  }
  /** The tasks that wait for an animation's end have run. */
  const settled = () => new Promise<void>(done => setTimeout(done))

  afterEach(() => {
    head.watch(null)
    stand.restore()
    page.remove()
  })

  describe('by the window\'s width', () => {
    it('has a thin form from 1024px, and the bird and the doors in it from 1240px, where the thin head was handed its doors', () => {
      make(THIN_FROM - 1)
      expect([head.named(), head.flies()]).toEqual([false, false])
      stand.becomes(THIN_FROM)
      expect([head.named(), head.flies()]).toEqual([true, false])
      stand.becomes(DOORS_FROM)
      // The window has the room, and the thin head has no doors yet.
      expect([head.named(), head.flies()]).toEqual([true, false])
      head.join('doors', part(''))
      expect(head.flies()).toBe(true)
      stand.becomes(DOORS_FROM - 1)
      expect([head.named(), head.flies()]).toEqual([true, false])
      stand.becomes(DOORS_FROM)
      head.join('doors', null)
      expect(head.flies()).toBe(false)
    })
  })

  describe('by its two lines', () => {
    beforeEach(() => make())

    it('is tall until it is told otherwise, and watches the two lines with one observer', () => {
      expect([head.phase(), head.thin()]).toEqual(['tall', false])
      head.watch({ thin: lower, tall: upper })
      expect(stand.watchers().length).toBe(1)
      expect(stand.watcher().watched).toEqual([lower, upper])
      expect(head.phase()).toBe('tall')
    })

    it('goes thin when the lower line has left the window, stays thin between the two, and is tall when the upper one is back', () => {
      head.stage(part(''))
      watched()
      expect(head.phase()).toBe('tall')

      // Down the page: the upper line leaves first, which changes nothing; then the lower one.
      stand.watcher().sees([upper, true])
      expect(head.phase()).toBe('tall')
      stand.watcher().sees([lower, true])
      expect([head.phase(), head.thin()]).toEqual(['thin', true])

      // Back up: the lower line is in the window again, which changes nothing; then the upper one.
      stand.watcher().sees([lower, false])
      expect(head.phase()).toBe('thin')
      stand.watcher().sees([lower, true])
      stand.watcher().sees([lower, false])
      expect(head.phase()).toBe('thin')
      stand.watcher().sees([upper, false])
      expect([head.phase(), head.thin()]).toEqual(['tall', false])

      // Between the two from above: tall stays tall.
      stand.watcher().sees([upper, true])
      stand.watcher().sees([upper, false])
      expect(head.phase()).toBe('tall')
      // One change each way: on the way, and there.
      expect(drawn).toEqual(['thinning', 'thin', 'growing', 'tall'])
    })

    it('goes thin when both lines leave in one call, and tall when both are back in one', () => {
      watched()
      stand.watcher().sees([lower, true], [upper, true])
      expect(head.phase()).toBe('thin')
      stand.watcher().sees([upper, false], [lower, false])
      expect(head.phase()).toBe('tall')
    })

    it('takes the form the lines say first plainly: a page that opens down the list is thin with no way there', () => {
      head.stage(part(''))
      head.watch({ thin: lower, tall: upper })
      stand.watcher().sees([lower, true], [upper, true])
      expect(head.phase()).toBe('thin')
      expect(drawn).toEqual(['thin'])
      // And when the two lines are told of one after the other.
      head.watch(null)
      drawn.length = 0
      head.watch({ thin: lower, tall: upper })
      stand.watcher().sees([upper, true])
      stand.watcher().sees([lower, true])
      expect(drawn).toEqual(['thin'])
      // From then on a change has its way.
      stand.watcher().sees([upper, false], [lower, false])
      expect(drawn).toEqual(['thin', 'growing', 'tall'])
    })

    it('is tall, plainly, once the lines are no longer watched, and lets go of its observer', () => {
      head.stage(part(''))
      watched()
      const watcher = stand.watcher()
      watcher.sees([lower, true], [upper, true])
      drawn.length = 0
      head.watch(null)
      expect(head.phase()).toBe('tall')
      expect(drawn).toEqual(['tall'])
      expect(watcher.watched).toEqual([])
      // Watched anew, it makes a new observer and takes what that one says first plainly.
      head.watch({ thin: lower, tall: upper })
      expect(stand.watchers().length).toBe(2)
      stand.watcher().sees([lower, true], [upper, true])
      expect(drawn).toEqual(['tall', 'thin'])
    })

    it('listens to no scroll', () => {
      const listened = [spyOn(window, 'addEventListener').and.callThrough(), spyOn(document, 'addEventListener').and.callThrough()]
      watched()
      stand.watcher().sees([lower, true], [upper, true])
      stand.watcher().sees([lower, false], [upper, false])
      expect(listened.flatMap(spy => spy.calls.allArgs().map(([kind]) => kind))).not.toContain('scroll')
    })
  })

  describe('while something still moves', () => {
    beforeEach(() => make())

    it('is on its way until every animation of its parts has ended', async () => {
      const band = part('<span class="moves"></span>')
      head.stage(band)
      head.join('name', part('<span class="moves"></span>'))
      watched()
      // What the stylesheets start at a change stands in for by animations of the spec's own.
      const first = band.root.querySelector('.moves').animate([{ opacity: 0 }, { opacity: 1 }], 60_000)
      stand.watcher().sees([lower, true], [upper, true])
      expect(head.phase()).toBe('thinning')
      await settled()
      expect(head.phase()).toBe('thinning')
      first.finish()
      await settled()
      expect(head.phase()).toBe('thin')
      // Each of the two parts drew each phase.
      expect(drawn).toEqual(['thinning', 'thinning', 'thin', 'thin'])
    })

    it('goes on to what moves next when one thing has ended and another has begun', async () => {
      const band = part('<span class="moves"></span><span class="later"></span>')
      head.stage(band)
      watched()
      const first = band.root.querySelector('.moves').animate([{ opacity: 0 }, { opacity: 1 }], 60_000)
      stand.watcher().sees([lower, true], [upper, true])
      const second = band.root.querySelector('.later').animate([{ opacity: 0 }, { opacity: 1 }], 60_000)
      first.finish()
      await settled()
      expect(head.phase()).toBe('thinning')
      second.finish()
      await settled()
      expect(head.phase()).toBe('thin')
    })

    it('turns back in the middle: what the first change waited for does not end the second', async () => {
      const band = part('<span class="moves"></span><span class="back"></span>')
      head.stage(band)
      watched()
      const there = band.root.querySelector('.moves').animate([{ opacity: 0 }, { opacity: 1 }], 60_000)
      stand.watcher().sees([lower, true], [upper, true])
      expect(head.phase()).toBe('thinning')
      // Back above the upper line while the first change is still on its way.
      there.cancel()
      const back = band.root.querySelector('.back').animate([{ opacity: 1 }, { opacity: 0 }], 60_000)
      stand.watcher().sees([lower, false], [upper, false])
      expect(head.phase()).toBe('growing')
      await settled()
      expect(head.phase()).toBe('growing')
      back.finish()
      await settled()
      expect(head.phase()).toBe('tall')
      expect(drawn).toEqual(['thinning', 'growing', 'tall'])
    })
  })

  describe('what flies', () => {
    beforeEach(() => make())

    /** A box of the page at a place: where the band has a thing, or where its twin comes to rest. */
    const at = (name: string, left: number, top: number) =>
      `<span class="${name}" style="position: fixed; left: ${left}px; top: ${top}px; width: 30px; height: 20px"></span>`

    /** What a part of the thin head is told to start from: how far to the side and how far up or down. */
    const from = (twin: HeadPart) =>
      ['--from-x', '--from-y'].map(side => twin.root.querySelector<HTMLElement>('.rest').style.getPropertyValue(side))

    it('is told, at a change, where the band has its name and its bird, seen from where each comes to rest', () => {
      head.stage(part(at('wordmark', 20, 14) + at('bird', 282, 42)))
      const name = part(at('rest', 20, 91))
      const doors = part(at('rest', 1070, 97))
      head.join('name', name)
      head.join('doors', doors)
      watched()
      expect([from(name), from(doors)]).toEqual([['', ''], ['', '']])
      stand.watcher().sees([lower, true], [upper, true])
      expect(from(name)).toEqual(['0px', '-77px'])
      expect(from(doors)).toEqual(['-788px', '-55px'])
    })

    it('starts from just above the window\'s top edge where the band has its name and its bird above the window', () => {
      // The page was brought far down in one step: the band is that far up at the change, and the search row is at the window's top.
      head.stage(part(at('wordmark', 20, -2986) + at('bird', 282, -2958)))
      const name = part(at('rest', 20, 11))
      const doors = part(at('rest', 1070, 17))
      head.join('name', name)
      head.join('doors', doors)
      watched()
      stand.watcher().sees([lower, true], [upper, true])
      // Each is 20px tall: its foot starts on the window's top edge, 20px above it, and not 2997px and 2975px up.
      expect(from(name)).toEqual(['0px', '-31px'])
      expect(from(doors)).toEqual(['-788px', '-37px'])
    })

    it('starts where the band has them while a part of each is still in the window', () => {
      // Scrolled a little further than the lower line before the change is told: the band's name is half out of the window.
      head.stage(part(at('wordmark', 20, -10) + at('bird', 282, 18)))
      const name = part(at('rest', 20, 67))
      const doors = part(at('rest', 1070, 73))
      head.join('name', name)
      head.join('doors', doors)
      watched()
      stand.watcher().sees([lower, true], [upper, true])
      expect(from(name)).toEqual(['0px', '-77px'])
      expect(from(doors)).toEqual(['-788px', '-55px'])
    })

    it('is not measured for a form that is taken plainly', () => {
      head.stage(part(at('wordmark', 20, 14)))
      const name = part(at('rest', 20, 91))
      head.join('name', name)
      head.watch({ thin: lower, tall: upper })
      stand.watcher().sees([lower, true], [upper, true])
      expect(head.phase()).toBe('thin')
      expect(name.root.querySelector<HTMLElement>('.rest').style.getPropertyValue('--from-y')).toBe('')
    })
  })

  describe('the keyboard', () => {
    beforeEach(() => make())

    const links = (twin: HeadPart) => Array.from(twin.root.querySelectorAll('a'))

    it('goes with a link to its twin in the form that takes over, without a scroll of the page, and back with it', () => {
      const band = part('<a href="#name">name</a><a href="#cards">Cards</a><a href="#puzzle">Puzzle</a>')
      const name = part('<a href="#name">name</a>')
      const doors = part('<a href="#cards">Cards</a><a href="#puzzle">Puzzle</a>')
      head.stage(band)
      head.join('name', name)
      head.join('doors', doors)
      watched()
      const twins = [...links(name), ...links(doors)]
      for (const [which, link] of links(band).entries()) {
        const focus = spyOn(twins[which], 'focus').and.callThrough()
        const back = spyOn(link, 'focus').and.callThrough()
        link.focus()
        back.calls.reset()
        stand.watcher().sees([lower, true], [upper, true])
        expect(document.activeElement).toBe(twins[which])
        expect(focus.calls.allArgs()).toEqual([[{ preventScroll: true }]])
        stand.watcher().sees([lower, false], [upper, false])
        expect(document.activeElement).toBe(link)
        expect(back.calls.allArgs()).toEqual([[{ preventScroll: true }]])
      }
    })

    it('stays where it is when it is on nothing of the head, and on a door of the band that has no twin', () => {
      const band = part('<a href="#name">name</a><a href="#cards">Cards</a>')
      const name = part('<a href="#name">name</a>')
      const field = page.appendChild(document.createElement('input'))
      head.stage(band)
      head.join('name', name)
      watched()
      field.focus()
      stand.watcher().sees([lower, true], [upper, true])
      expect(document.activeElement).toBe(field)
      stand.watcher().sees([lower, false], [upper, false])
      expect(document.activeElement).toBe(field)
      // The thin head holds the name alone: the band's door has no twin and keeps the keyboard.
      links(band)[1].focus()
      stand.watcher().sees([lower, true], [upper, true])
      expect(document.activeElement).toBe(links(band)[1])
    })
  })
})
