import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { FitTextDirective, REACH } from './fittext.directive'

// The fit of a text to its box, and of the texts of a column to the column (a bonus card's texts).
//
// The texts here are lines of one letter with a line break between them, so a text's height is its
// number of lines times its line's height in whatever face the browser draws them: the directive
// sets a line 1px taller than its letters, and so does every stylesheet size here. All the numbers
// in the expectations follow from that and from the column below, and each test says its sum.
//
// The column is 200 by 300 px and is laid out as a bonus card is:
//   the title      58 px with its margins, and nothing squeezes it;
//   the condition  a box at least 42 px high (14%), 14 px above it and 4 px under it;
//   the points     one scoring line, 4 px above it and 4 px under it;
//   the note       8 px all round, at most 27 px high (9%);
//   the share      at the foot, 4 px under it.
// So the points' first line stands 8 px under the condition's box, and a column that is too full
// squeezes the condition's box, down to its 42 px, and nothing else.
@Component({
  standalone: false,
  // The sizes come from a stylesheet, as a card's do: what a fit writes on a text is the text's own
  // style, and the fit takes that off to see what the stylesheet asks for.
  styles: [`
    .alone { width: 100px; height: 40px; font-size: 16px; line-height: 17px }
    .column { width: 200px; height: 300px; display: flex; flex-direction: column; text-align: center }
    .title { flex: none; height: 42px; margin: 8px; font-size: 16px; line-height: 17px }
    .condition { min-height: 14%; margin: 14px 14px 4px; font-size: var(--size); line-height: calc(var(--size) + 1px) }
    .scoring { margin: 4px 0; font-size: 15px; line-height: 16px }
    .note { margin: 8px; max-height: 9%; font-size: 13px; line-height: 14px }
    .share { margin-top: auto; margin-bottom: 4px; font-size: 10px; line-height: 11px }
  `],
  template: `
    <div class="alone" [appFitText]="alone()" [minFontSize]="7" [minFontShare]="aloneShare()" [innerHTML]="lines(alone())"></div>
    <div class="column" #column>
      <div class="title" [appFitText]="title()" [minFontSize]="7" [fitColumn]="column" [innerHTML]="lines(title())"></div>
      <div class="condition" [style.--size]="conditionSize() + 'px'" [appFitText]="condition() + '/' + again()" [minFontSize]="7"
        [minFontShare]="leastShare()" [fitColumn]="column" [givesWay]="order().condition" [innerHTML]="lines(condition())"></div>
      <div class="points">
        <div class="scoring" [appFitText]="scoring()" [minFontSize]="7" [fitColumn]="column" [givesWay]="order().scoring"
          [innerHTML]="lines(scoring())"></div>
      </div>
      <div class="note" [appFitText]="note()" [minFontSize]="7" [fitColumn]="column" [givesWay]="order().note"
        [innerHTML]="lines(note())"></div>
      <div class="share" [appFitText]="share()" [minFontSize]="7" [fitColumn]="column" [givesWay]="order().share">x</div>
    </div>`,
})
class HostComponent {
  readonly alone = signal(2)
  readonly aloneShare = signal(0)
  readonly title = signal(1)
  readonly condition = signal(2)
  readonly conditionSize = signal(16)
  readonly scoring = signal(4)
  readonly note = signal(1)
  readonly share = signal(0)
  /** The condition's least size as a share of its stylesheet size. */
  readonly leastShare = signal(0)
  /** Said again, the condition asks for a fit without having changed. */
  readonly again = signal(0)
  readonly order = signal({ condition: 1, share: 2, note: 3, scoring: 4 })
  lines = (count: number) => Array.from({ length: count }, () => 'x').join('<br>')
}

describe('FitTextDirective', () => {
  let fixture: ComponentFixture<HostComponent>
  let host: HostComponent

  const frame = () => new Promise(done => requestAnimationFrame(done))
  /** Draws the host and waits until the fits that asked for a frame have had it. */
  const settle = async () => {
    fixture.detectChanges()
    await frame()
    await frame()
    await frame()
  }
  const el = (name: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.' + name)
  /** The size a fit wrote on a text, '' where it left the stylesheet's. */
  const written = (name: string) => el(name).style.fontSize
  const sizes = () => ({ condition: written('condition'), scoring: written('scoring'), note: written('note'), share: written('share') })
  const bottom = (name: string) => el(name).getBoundingClientRect().bottom
  const columnBottom = () => el('title').parentElement.getBoundingClientRect().bottom

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [HostComponent, FitTextDirective] })
    fixture = TestBed.createComponent(HostComponent)
    host = fixture.componentInstance
  })

  describe('a text alone', () => {
    it('keeps the stylesheet\'s size where that fits its box', async () => {
      // 2 lines of 17 px in a box of 40 px.
      await settle()
      expect(written('alone')).toBe('')
    })

    it('takes the largest whole size at which its lines fit its box', async () => {
      // 3 lines in 40 px: 13 px each at most, which is a size of 12 px.
      host.alone.set(3)
      await settle()
      expect(written('alone')).toBe('12px')
      expect(el('alone').style.lineHeight).toBe('13px')
    })

    it('stops at its least size, and goes back to the stylesheet\'s when the text is short again', async () => {
      host.alone.set(9)
      await settle()
      expect(written('alone')).toBe('7px')

      host.alone.set(1)
      await settle()
      expect(written('alone')).toBe('')
    })

    it('keeps what a script adds to a line when it makes the text smaller, and adds nothing where no language sets it', async () => {
      // A language whose marks stand over and under its letters sets `--script-line`, here half of
      // the letters' size. 3 lines in 40 px are 13.33 px each at most: a size s with s + 1 + s / 2
      // of line is 8 px at most, with lines of 13 px. Without the property it is 12 px (above).
      const page = fixture.nativeElement as HTMLElement
      page.style.setProperty('--script-line', '0.5em')
      host.alone.set(3)
      await settle()
      expect(written('alone')).toBe('8px')
      expect(getComputedStyle(el('alone')).lineHeight).toBe('13px')

      // The property gone, the text is fitted as it always was, and its line is written as it always was.
      page.style.removeProperty('--script-line')
      host.alone.set(4)
      await settle()
      expect(written('alone')).toBe('9px')
      expect(el('alone').style.lineHeight).toBe('10px')
    })

    it('reads what a script adds to a line once for a fit, however many sizes the fit tries', async () => {
      // 3 lines in 40 px with half a size more a line: the fit tries 11, 8 and 9 px before it
      // writes 8 px, and sets a line at each. The property is the language's: one read serves them.
      const page = fixture.nativeElement as HTMLElement
      page.style.setProperty('--script-line', '0.5em')
      const text = el('alone')
      const real = window.getComputedStyle.bind(window)
      let reads = 0
      spyOn(window, 'getComputedStyle').and.callFake((element: Element, pseudo?: string | null) => {
        const style = real(element, pseudo)
        if (element !== text) {
          return style
        }
        return new Proxy(style, {
          get(target, key) {
            if (key === 'getPropertyValue') {
              return (name: string) => {
                reads += name === '--script-line' ? 1 : 0
                return target.getPropertyValue(name)
              }
            }
            const value = Reflect.get(target, key)
            return typeof value === 'function' ? value.bind(target) : value
          },
        })
      })
      const fits = spyOn(FitTextDirective.prototype, 'fit').and.callThrough()
      host.alone.set(3)
      await settle()
      expect(written('alone')).toBe('8px')
      const own = fits.calls.all().filter(call => (call.object as FitTextDirective).el === text).length
      expect(own).toBeGreaterThan(0)
      expect(reads).toBe(own)

      page.style.removeProperty('--script-line')
    })

    it('stops at a share of the stylesheet\'s size where it is given one that is larger than its least size', async () => {
      // Half of 16 px is 8 px, where 9 lines are still 81 px in the box of 40 px.
      host.alone.set(9)
      host.aloneShare.set(0.5)
      await settle()
      expect(written('alone')).toBe('8px')
    })
  })

  describe('the texts of a column', () => {
    it('are left at the stylesheet\'s sizes while the column has room', async () => {
      // 58 + 60 + 72 + 30 + 15 = 235 of 300 px.
      await settle()
      expect(sizes()).toEqual({ condition: '', scoring: '', note: '', share: '' })
    })

    it('leave a condition alone whose last line ends no further than the reach under the top of the points', async () => {
      // 3 lines of 18 px are 54 px. The others take 257 px, which leaves the condition's box 43 px:
      // the lines end 11 px under the box and 3 px under the top of the scoring line, 8 px further down.
      expect(REACH).toEqual({ px: 4, ofALine: 0.3 })
      host.condition.set(3)
      host.conditionSize.set(17)
      host.scoring.set(8)
      await settle()
      expect(sizes()).toEqual({ condition: '', scoring: '', note: '', share: '' })
      expect(el('condition').getBoundingClientRect().height).toBeCloseTo(43, 1)
    })

    it('make a condition smaller that ends further down than that, until it ends above the points, and nothing else', async () => {
      // The same at 18 px: 57 px of lines end 6 px under the top of the scoring line. A text that reached
      // too far is not fitted to the reach: at 17 px it would end 3 px under that top, at 16 px it ends at it.
      host.condition.set(3)
      host.conditionSize.set(18)
      host.scoring.set(8)
      await settle()
      expect(sizes()).toEqual({ condition: '16px', scoring: '', note: '', share: '' })
    })

    it('give a condition no reach beside a scoring line that the column has made smaller', async () => {
      // The condition that was left alone, with 9 scoring lines. Its box is at its least height, 42 px,
      // and its lines end 4 px under the top of the scoring line, which is its reach. But the column is
      // 15 px too full and the share ends under it: the scoring line gives way for that, to 14 px, which
      // leaves the share 9 px (a size of 8 px; its 4 px of margin may leave the column). Beside a scoring
      // line that is no longer the size it was the condition has to end above it: at 15 px its lines end
      // 6 px under its box, 2 px above the scoring line, and at 16 px they would end 1 px under its top.
      host.condition.set(3)
      host.conditionSize.set(17)
      host.scoring.set(9)
      await settle()
      expect(sizes()).toEqual({ condition: '15px', scoring: '14px', note: '', share: '8px' })
    })

    it('take three tenths of a line for the reach where the text is small', async () => {
      // 5 lines of 11 px are 55 px over the same box of 43 px: 4 px under the top of the scoring line,
      // which a line of 18 px may be and a line of 11 px may not (3.3 px). At 9 px it ends above it.
      host.condition.set(5)
      host.conditionSize.set(10)
      host.scoring.set(8)
      await settle()
      expect(sizes()).toEqual({ condition: '9px', scoring: '', note: '', share: '' })
    })

    it('fit a long condition to the room over the points', async () => {
      // 4 lines at 16 px are 68 px over a box of 43 px: 17 px into the scoring line. The lines may
      // take 43 + 8 = 51 px, which is 12 px a line and a size of 11 px.
      host.condition.set(4)
      host.scoring.set(8)
      await settle()
      expect(sizes()).toEqual({ condition: '11px', scoring: '', note: '', share: '' })
      expect(el('condition').style.lineHeight).toBe('12px')
      expect(bottom('share')).toBeLessThanOrEqual(columnBottom() + 0.5)
    })

    it('do not make a condition smaller that cannot help: its box is at its least height', async () => {
      // One line in the 42 px of its box. 9 scoring lines make the column 315 px, so the share ends
      // 11 px under it. With the note and the share at 7 px it is 306 px, still 2 px under it: the
      // scoring line gives way, to 14 px. Then the note fits at its own size again and the share takes
      // 8 px, which ends at the column's edge. The condition has given nothing, because it had nothing.
      host.condition.set(1)
      host.scoring.set(9)
      await settle()
      expect(sizes()).toEqual({ condition: '', scoring: '14px', note: '', share: '8px' })
      expect(bottom('share')).toBeLessThanOrEqual(columnBottom() + 0.5)
    })

    it('leave a text at its size where even every least size leaves the column short', async () => {
      // 40 scoring lines are 328 px at 7 px. Nothing helps, so the condition, whose box is at its
      // least height at any size, keeps the stylesheet's; the others end at their least sizes.
      host.condition.set(1)
      host.scoring.set(40)
      await settle()
      expect(sizes()).toEqual({ condition: '', scoring: '7px', note: '7px', share: '7px' })
    })

    it('let the scoring line give way for a note that is too long at its least size, so that it ends above the share', async () => {
      // 6 lines of a note are 48 px at 7 px, in a box that is held at 27 px: 21 px under the box, and
      // the share begins 8 px and the column's free room under it. With 7 scoring lines that room is
      // 4 px, so the note ends 9 px into the share. The condition's box is at its least height and has
      // nothing to give. With the share at its least the scoring line at 14 px leaves 14 px of room, and
      // the note ends a pixel above the share; the share then takes the 8 px that keep it at the share's top.
      host.scoring.set(7)
      host.note.set(6)
      await settle()
      expect(sizes()).toEqual({ condition: '', scoring: '14px', note: '7px', share: '8px' })
      expect(el('note').getBoundingClientRect().top + 6 * 8).toBeLessThanOrEqual(el('share').getBoundingClientRect().top + 0.5)
    })

    it('give a note no reach: one that ends 2 px under the share\'s top has the condition give way, which goes first', async () => {
      // The same note with 6 scoring lines and a condition of 3 lines, whose 51 px nothing squeezes: the
      // room over the share is 11 px and the note ends 2 px into it. Only a squeezed box has a reach.
      // The condition at 15 px is 48 px, and the note ends a pixel above the share.
      host.condition.set(3)
      host.scoring.set(6)
      host.note.set(6)
      await settle()
      expect(sizes()).toEqual({ condition: '15px', scoring: '', note: '7px', share: '' })
    })

    it('never set a condition under its least share, and let the scoring lines give way then', async () => {
      // 6 lines, and a least size of three quarters of 16 px: 12 px, which is 78 px of lines.
      // The scoring line is fitted first, with the others at their least sizes: 58 + 96 + 8 + 8 lines
      // + 24 + 12 may come to 308 px (the condition's lines may end 8 px under its box, at the top of
      // the scoring line), so a line is 13 px and the size 12 px. That leaves room for the note at its
      // own size and none for the share, and the condition has its 12 px and no more.
      host.condition.set(6)
      host.leastShare.set(0.75)
      host.scoring.set(8)
      await settle()
      expect(sizes()).toEqual({ condition: '12px', scoring: '12px', note: '', share: '7px' })
    })

    it('give way in the order they say: a condition that is the last to give way keeps its size', async () => {
      // The long condition that was fitted to the room over the points, alone. As the last to give way it is fitted
      // first, with the others at their least sizes, and then has all the room it needs. The scoring line
      // may take 14 px beside it (308 px in all), and that leaves the note and the share their least sizes.
      host.condition.set(4)
      host.scoring.set(8)
      host.order.set({ condition: 4, share: 1, note: 2, scoring: 3 })
      await settle()
      expect(sizes()).toEqual({ condition: '', scoring: '14px', note: '7px', share: '7px' })
    })

    it('end at the same sizes whatever sizes were there before', async () => {
      host.condition.set(4)
      host.scoring.set(8)
      await settle()
      const first = sizes()

      // Sizes that no pass would leave, then a pass: the condition is said again, unchanged.
      el('condition').style.fontSize = '9px'
      el('note').style.fontSize = '7px'
      el('share').style.fontSize = '7px'
      host.again.update(n => n + 1)
      await settle()
      expect(sizes()).toEqual(first)

      // And back to the stylesheet's sizes when the column has room again.
      host.condition.set(2)
      host.scoring.set(4)
      await settle()
      expect(sizes()).toEqual({ condition: '', scoring: '', note: '', share: '' })
    })

    // A fit that ran before a font or a picture of the column had arrived was a fit of other lines: the
    // column is fitted again when one arrives. Sizes that no pass would leave stand in for that earlier
    // fit, and nothing of the host changes, so only the arrival can have asked for the pass.
    it('are fitted again when a font has arrived', async () => {
      host.condition.set(4)
      host.scoring.set(8)
      await settle()
      const first = sizes()
      expect(first.condition).toBe('11px')

      el('condition').style.fontSize = '9px'
      el('share').style.fontSize = '7px'
      document.fonts.dispatchEvent(new Event('loadingdone'))
      await settle()
      expect(sizes()).toEqual(first)
    })

    it('are fitted again when a picture in one of them has loaded', async () => {
      host.condition.set(4)
      host.scoring.set(8)
      await settle()
      const first = sizes()
      // A picture in a scoring line, as a card's feather is; it takes no room here, so the sums stay.
      const picture = document.createElement('img')
      picture.hidden = true
      el('scoring').append(picture)

      el('condition').style.fontSize = '9px'
      el('share').style.fontSize = '7px'
      // `load` does not bubble: the texts hear it on its way down.
      picture.dispatchEvent(new Event('load'))
      await settle()
      expect(sizes()).toEqual(first)
    })

    it('are fitted in one pass a frame, whichever of them asked', async () => {
      await settle()
      host.title.set(2)
      host.condition.set(3)
      host.scoring.set(5)
      host.note.set(2)
      // Four texts are drawn anew and each asks for a fit: the column asks for one frame.
      const frames = spyOn(window, 'requestAnimationFrame').and.callThrough()
      fixture.detectChanges()
      expect(frames).toHaveBeenCalledTimes(1)
    })
  })
})
