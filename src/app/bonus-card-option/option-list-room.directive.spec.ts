import { Component, NO_ERRORS_SCHEMA, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatAutocomplete } from '@angular/material/autocomplete'
import { Subject } from 'rxjs'
import {
  listRoom, LIST_GAP, LIST_LEAST, LIST_TALLEST, LIST_UNDER_FROM, OptionListRoomDirective, rowLacks,
} from './option-list-room.directive'

// The room of a field's open list (the bonus cards field's): how tall the list may be, as plain
// sums, above the field and under it, what a row lacks to be whole in the list, and the directive
// that gives the list its room and moves it by what the active row lacks, on a stand-in for
// Material's list. Where the list stands in a window of the site is a browser's to say:
// e2e/bonus-options.spec.ts.

describe('the room of an open list', () => {
  it('is the room under the field where that is as much as Material\'s own list, and the larger of the two rooms where it is less', () => {
    expect(LIST_UNDER_FROM).toBe(256)
    // Under the field: as much as the window has, up to the tallest.
    expect(listRoom(256, 600)).toBe(256)
    expect(listRoom(300, 600)).toBe(300)
    expect(listRoom(393, 0)).toBe(393)
    expect(listRoom(900, 0)).toBe(LIST_TALLEST)
    // Less than that under the field: the list opens upward, and has the room above the field.
    expect(listRoom(255, 327)).toBe(327)
    expect(listRoom(100, 227)).toBe(227)
    expect(listRoom(100, 900)).toBe(LIST_TALLEST)
    // Less on both sides: the larger of the two, and never less than the least.
    expect(listRoom(200, 180)).toBe(200)
    expect(listRoom(100, 120)).toBe(LIST_LEAST)
    expect(listRoom(-20, -5)).toBe(LIST_LEAST)
    // A whole number of pixels.
    expect(listRoom(301.4, 0)).toBe(301)
    expect(listRoom(120, 326.6)).toBe(327)
  })

  it('is never more than the room on the side the list opens to, between the least and the tallest', () => {
    for (let under = 0; under <= 700; under += 37) for (let above = 0; above <= 700; above += 41) {
      const room = listRoom(under, above)
      const has = under >= LIST_UNDER_FROM ? under : Math.max(under, above)
      expect(room).withContext(`${under}px under, ${above}px above`).toBe(Math.max(LIST_LEAST, Math.min(LIST_TALLEST, has)))
    }
  })
})

describe('the room of an open list under a field that has something at the window\'s foot', () => {
  // The third number is the room Material sees under the field, down to the window's foot. The
  // first is the room down to what stays there, which is less.
  it('is the room under the field where the room above is no larger', () => {
    expect(listRoom(331, 60, 401)).toBe(331)
    expect(listRoom(229, 161, 299)).toBe(229)
    expect(listRoom(200, 200, 270)).toBe(200)
  })

  it('is the room above the field only where a list that tall does not fit under the field down to the window\'s foot', () => {
    // 327px do not fit into the 178px under the field: Material puts the list above it.
    expect(listRoom(110, 327, 178)).toBe(327)
    expect(listRoom(170, 242, 238)).toBe(242)
    // 240px fit into the 270px down to the window's foot: Material would put the list under the
    // field, across what stays at the window's foot. So the list has the room under the field.
    expect(listRoom(200, 240, 270)).toBe(200)
    expect(listRoom(170, 200, 238)).toBe(170)
    expect(listRoom(170, 238, 238)).toBe(170)
    // The least a list keeps counts as the list's height in that.
    expect(listRoom(100, 130, 170)).toBe(LIST_LEAST)
    expect(listRoom(100, 130, 150)).toBe(LIST_LEAST)
  })

  it('is no more than the room under the field where Material puts the list there and the room above is the least or more', () => {
    // 180px above the field fit into the 190px down to the window's foot, so the list goes under
    // the field, where it has 120px: it has those, and ends above what stays under the field.
    expect(listRoom(120, 180, 190)).toBe(120)
    expect(listRoom(60, 200, 260)).toBe(60)
    expect(listRoom(159.6, 160, 229.6)).toBe(160)
    // Less than the least on both sides: the least, as ever.
    expect(listRoom(120, 150, 190)).toBe(LIST_LEAST)
    expect(listRoom(120, 100, 190)).toBe(LIST_LEAST)
    // And never less than nothing.
    expect(listRoom(-30, 200, 400)).toBe(0)
  })

  it('goes by what the list holds where that is less than the room above the field', () => {
    // A row of 162px fits into the 178px down to the window's foot, where the 327px of a whole
    // list did not: Material puts such a list under the field, and it has the room there.
    expect(listRoom(110, 327, 178)).toBe(327)
    expect(listRoom(110, 327, 178, 5000)).toBe(327)
    expect(listRoom(110, 327, 178, 162)).toBe(110)
    expect(listRoom(169, 440, 239, 122)).toBe(169)
    // It does not fit into 147px: above the field, with the room there.
    expect(listRoom(110, 327, 147, 162)).toBe(327)
    // Where the list has its room under the field anyway, what it holds changes nothing.
    expect(listRoom(300, 100, 370, 162)).toBe(300)
    expect(listRoom(200, 180, 270, 100)).toBe(200)
  })

  it('is, without the third number, what it is where nothing stays at the window\'s foot', () => {
    for (let under = 0; under <= 500; under += 23) for (let above = 0; above <= 500; above += 29) {
      expect(listRoom(under, above, under)).withContext(`${under}px under, ${above}px above`).toBe(listRoom(under, above))
    }
  })
})

describe('what a row lacks to be whole in its list', () => {
  it('is nothing for a row that is whole, to a hundredth of a pixel', () => {
    expect(rowLacks(100, 400, 100, 250)).toBe(0)
    expect(rowLacks(100, 400, 250, 400)).toBe(0)
    expect(rowLacks(100, 400, 99.995, 250)).toBe(0)
    expect(rowLacks(100, 400, 250, 400.005)).toBe(0)
  })

  it('is whole pixels down for a row that ends under the list, and up for one that begins above it', () => {
    // Material scrolls by the row's place in whole pixels: such a row ends up to a pixel outside the list.
    expect(rowLacks(100, 400, 252.78, 400.78)).toBe(1)
    expect(rowLacks(100, 400, 252.03, 400.03)).toBe(1)
    expect(rowLacks(100, 400, 300, 402)).toBe(2)
    expect(rowLacks(100, 400, 99.5, 250)).toBe(-1)
    expect(rowLacks(100, 400, 97.2, 250)).toBe(-3)
    // After the move the row is whole.
    for (const [top, bottom] of [[252.78, 400.78], [99.5, 250], [97.2, 250], [300, 402]]) {
      const by = rowLacks(100, 400, top, bottom)
      expect(rowLacks(100, 400, top - by, bottom - by)).withContext(`${top} to ${bottom}`).toBe(0)
    }
  })

  it('brings a row that is taller than the list to the list\'s top', () => {
    expect(rowLacks(100, 400, 28, 400)).toBe(-72)
    expect(rowLacks(100, 400, 130, 502)).toBe(30)
    expect(rowLacks(100, 400, 100, 472)).toBe(0)
    // And a row that the list has less than a pixel to spare for: a list scrolls by whole pixels.
    expect(rowLacks(100, 400, 100.6, 400.2)).toBe(1)
    expect(rowLacks(100, 400, 97.3, 396.9)).toBe(-3)
    expect(rowLacks(100, 400, 100.3, 399.9)).toBe(0)
    // With a pixel to spare the row is made whole.
    expect(rowLacks(100, 400, 102.5, 401.5)).toBe(2)
  })
})

/** What the directive is told by Material's list: when it opens and closes, when its rows change, and which row the keyboard came to. */
const standIn = () => ({
  id: 'the-open-list',
  opened: new Subject<void>(),
  closed: new Subject<void>(),
  options: { changes: new Subject<void>() },
  optionActivated: new Subject<{ option: { id: string } | null }>(),
})

// A field 40px tall at the window's foot, so that the list has no room under it and opens upward;
// and above it two things that can be named: `.near`, whose foot is `gap` px above the field's
// top, and `.far`, whose foot is 60px further up. A third lies on the field. A fourth, `.foot`,
// stays at the window's lower edge, `footHeight` px tall, and is under a field that stands higher.
@Component({
  standalone: false,
  template: `
    <div class="far" style="position: fixed; left: 0; width: 50px; height: 20px" [style.top.px]="fieldTop() - gap() - 80"></div>
    <div class="near" style="position: fixed; left: 0; width: 50px" [style.height.px]="nearHeight()"
      [style.top.px]="fieldTop() - gap() - nearHeight()"></div>
    <div class="on-the-field" style="position: fixed; left: 0; width: 50px; height: 30px" [style.top.px]="fieldTop() - 10"></div>
    <div class="foot" style="position: fixed; left: 0; width: 50px" [style.height.px]="footHeight()" [style.top.px]="footTop()"></div>
    <mat-form-field style="position: fixed; left: 0; width: 200px; display: block" [style.top.px]="fieldTop()">
      <div class="mat-mdc-text-field-wrapper" style="height: 40px"></div>
      <mat-autocomplete [appListRoom]="clearOf()"></mat-autocomplete>
    </mat-form-field>`,
})
class FieldComponent {
  readonly gap = signal(200)
  readonly nearHeight = signal(20)
  readonly fieldTop = signal(window.innerHeight - 40)
  readonly clearOf = signal('.near, .far')
  readonly footHeight = signal(20)
  readonly footTop = signal(window.innerHeight - 20)
}

describe('OptionListRoomDirective', () => {
  let list: ReturnType<typeof standIn>
  let panel: HTMLElement
  let fixture: ComponentFixture<FieldComponent>
  const opened = () => {
    fixture.detectChanges()
    list.opened.next()
    return panel.style.maxHeight
  }
  /** The list's rows, each that tall, with ids `row-0`, `row-1`, ... */
  const rows = (...heights: number[]) => {
    panel.replaceChildren(...heights.map((height, index) => {
      const row = document.createElement('div')
      row.id = `row-${index}`
      row.style.height = `${height}px`
      return row
    }))
    return [...panel.children] as HTMLElement[]
  }
  /** Material's own scroll to a row: by the row's place and height in whole pixels. */
  const materialScrollsTo = (row: HTMLElement) => {
    if (row.offsetTop < panel.scrollTop) panel.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.offsetHeight) {
      panel.scrollTop = Math.max(0, row.offsetTop - panel.offsetHeight + row.offsetHeight)
    }
  }
  /** How far a row reaches out of the list, above it and under it, in px. */
  const reach = (row: HTMLElement) => {
    const [box, view] = [row.getBoundingClientRect(), panel.getBoundingClientRect()]
    return { above: Math.max(0, view.top - box.top), under: Math.max(0, box.bottom - view.bottom) }
  }
  /** The list's rows change: Material tells of it while the page is drawn, and the directive goes by the page as it is drawn. */
  const rowsChange = async () => {
    fixture.detectChanges()
    list.options.changes.next()
    const told = panel.style.maxHeight
    await new Promise(done => setTimeout(done))
    return told
  }
  /** The keyboard comes to a row: Material tells of it, then scrolls to it, and the directive moves the list once that is done. */
  const keyboardComesTo = async (row: HTMLElement) => {
    list.optionActivated.next({ option: { id: row.id } })
    materialScrollsTo(row)
    const afterMaterial = reach(row)
    await new Promise(done => setTimeout(done))
    return afterMaterial
  }

  beforeEach(() => {
    list = standIn()
    TestBed.configureTestingModule({
      declarations: [FieldComponent, OptionListRoomDirective],
      providers: [{ provide: MatAutocomplete, useValue: list }],
      schemas: [NO_ERRORS_SCHEMA],
    })
    panel = document.createElement('div')
    panel.id = list.id
    panel.style.cssText = 'position: fixed; left: 300px; top: 0; width: 200px; overflow: auto; max-height: 256px'
    document.body.appendChild(panel)
    // A list that holds more than any room has, as the whole list of the bonus cards does.
    rows(3000)
    fixture = TestBed.createComponent(FieldComponent)
  })
  afterEach(() => panel.remove())

  it('has a window to stand in that is tall enough for these sums', () => {
    // The field's 40px, 200px up to the nearer thing, 60px more to the further one and its 20px.
    expect(window.innerHeight).toBeGreaterThanOrEqual(320)
  })

  it('gives the list that opens upward the room up to the lowest thing it is told of, less the gap', () => {
    // 200px between the field's top and the foot of what is named.
    expect(opened()).toBe(`${200 - LIST_GAP}px`)
  })

  it('gives it the least where the room is less, and the room up to the window\'s top where nothing is named', () => {
    const field = fixture.componentInstance
    field.gap.set(100)
    expect(opened()).toBe(`${LIST_LEAST}px`)
    list.closed.next()
    field.clearOf.set('')
    expect(opened()).toBe(`${listRoom(-LIST_GAP, window.innerHeight - 40 - LIST_GAP)}px`)
    expect(parseFloat(panel.style.maxHeight)).toBeGreaterThan(200)
  })

  it('goes by the lowest of what is named, and by nothing that has no height or does not end above the field', () => {
    const field = fixture.componentInstance
    // `.far` ends 60px further up than `.near`: named alone, it leaves the list that much more.
    field.clearOf.set('.far')
    expect(opened()).toBe(`${260 - LIST_GAP}px`)
    list.closed.next()
    // Both: the nearer one counts.
    field.clearOf.set('.near, .far')
    expect(opened()).toBe(`${200 - LIST_GAP}px`)
    list.closed.next()
    // A thing without a height is not there, and one that lies on the field is not above it.
    field.nearHeight.set(0)
    field.clearOf.set('.near, .far, .on-the-field')
    expect(opened()).toBe(`${260 - LIST_GAP}px`)
  })

  it('gives the list that has Material\'s own height under the field the room under the field', () => {
    // The field at the window's top: nothing above it, and the window under it.
    fixture.componentInstance.fieldTop.set(0)
    const under = window.innerHeight - 40 - LIST_GAP
    expect(under).withContext('the spec\'s window is tall enough for a list under the field').toBeGreaterThanOrEqual(LIST_UNDER_FROM)
    expect(opened()).toBe(`${Math.min(LIST_TALLEST, Math.round(under))}px`)
  })

  it('gives the list that opens under the field the room down to the highest thing it is told of under the field, less the gap', () => {
    const field = fixture.componentInstance
    field.fieldTop.set(0)
    // The window under the field, less the 20px of what stays at its foot.
    const toTheFoot = window.innerHeight - 40 - 20 - LIST_GAP
    expect(toTheFoot).withContext('the spec\'s window is tall enough for a list under the field').toBeGreaterThanOrEqual(LIST_UNDER_FROM)
    field.clearOf.set('.near, .far, .foot')
    expect(opened()).toBe(`${Math.min(LIST_TALLEST, Math.round(toTheFoot))}px`)
    list.closed.next()
    // A thing that begins higher under the field leaves the list less.
    field.footHeight.set(60)
    field.footTop.set(window.innerHeight - 60)
    expect(opened()).toBe(`${Math.min(LIST_TALLEST, Math.round(toTheFoot - 40))}px`)
    list.closed.next()
    // Not named, it is not there to the list.
    field.clearOf.set('.near, .far')
    expect(opened()).toBe(`${Math.min(LIST_TALLEST, Math.round(toTheFoot + 20))}px`)
  })

  it('goes by nothing under the field that has no height, that lies on the field or that begins under the window', () => {
    const field = fixture.componentInstance
    field.fieldTop.set(0)
    const toTheWindow = `${Math.min(LIST_TALLEST, Math.round(window.innerHeight - 40 - LIST_GAP))}px`
    field.clearOf.set('.foot, .on-the-field')
    field.footHeight.set(0)
    expect(opened()).withContext('a thing without a height').toBe(toTheWindow)
    list.closed.next()
    field.footHeight.set(20)
    field.footTop.set(window.innerHeight + 5)
    expect(opened()).withContext('a thing that begins under the window').toBe(toTheWindow)
  })

  it('gives the list the room above the field only where a list that tall does not fit under the field down to the window\'s foot', () => {
    const field = fixture.componentInstance
    field.clearOf.set('.foot')
    // A field a little above the window's middle, and 60px under it something that stays to the
    // window's foot. Above the field is more room than those 60px, but a list as tall as that room
    // fits under the field by Material's rule, which goes down to the window's foot: Material
    // would put it there, across the thing. So the list has the room under the field, and no
    // more: the room above is more than the least, and the list ends above the thing.
    // As much room above the field as Material sees under it: (the window - the field's 40px + the gap) / 2.
    const middle = Math.floor((window.innerHeight - 40 + LIST_GAP) / 2)
    const under = (fieldTop: number) => {
      field.fieldTop.set(fieldTop)
      field.footTop.set(fieldTop + 40 + LIST_GAP + 60)
      field.footHeight.set(window.innerHeight - field.footTop())
      return { above: fieldTop - LIST_GAP, toFoot: window.innerHeight - fieldTop - 40 }
    }
    const high = under(middle - 2)
    expect(high.above).withContext('the spec\'s window is tall enough for these sums').toBeGreaterThan(LIST_LEAST)
    expect(high.above).toBeLessThan(LIST_UNDER_FROM)
    expect(high.above).withContext('a list as tall as the room above fits under the field').toBeLessThanOrEqual(high.toFoot)
    expect(opened()).toBe('60px')
    list.closed.next()
    // The field a little under the window's middle: a list as tall as the room above it does not
    // fit under it, Material puts it above the field, and the list has that room.
    const low = under(middle + 10)
    expect(low.above).withContext('a list as tall as the room above does not fit under the field').toBeGreaterThan(low.toFoot)
    expect(opened()).toBe(`${low.above}px`)
    list.closed.next()
    // The same field with a list of one row, which fits under it: Material puts that list there,
    // and it has the room under the field.
    rows(100)
    expect(low.toFoot).withContext('a row of 100px fits under the field').toBeGreaterThan(100)
    expect(opened()).toBe('60px')
    list.closed.next()
    // And with a row that does not fit there: above the field.
    rows(low.toFoot + 20)
    expect(opened()).toBe(`${low.above}px`)
  })

  it('gives the list its room again when its rows change, once the page is drawn with them', async () => {
    const field = fixture.componentInstance
    expect(opened()).toBe('192px')
    // A typed letter: the page is drawn anew, and what is around the list is somewhere else.
    field.gap.set(190)
    expect(await rowsChange()).withContext('while the page is being drawn').toBe('192px')
    expect(panel.style.maxHeight).withContext('once the page is drawn').toBe('182px')
    // A list that a text has emptied is not open, and is still in the page: it has its room when
    // a text brings rows back, before Material places it and says that it is open.
    list.closed.next()
    field.gap.set(180)
    await rowsChange()
    expect(panel.style.maxHeight).withContext('a list that is not open and is in the page').toBe('172px')
    // The rows of a list that is not in the page change nothing, and nothing fails.
    panel.remove()
    field.gap.set(170)
    await rowsChange()
    expect(panel.style.maxHeight).withContext('a list that is not in the page').toBe('172px')
  })

  it('goes by what the list holds when its rows change', async () => {
    const field = fixture.componentInstance
    field.clearOf.set('.foot')
    // A field a little under the window's middle, with something 60px under it that stays to the
    // window's foot: the whole list does not fit under the field and has the room above it.
    const middle = Math.floor((window.innerHeight - 40 + LIST_GAP) / 2)
    field.fieldTop.set(middle + 10)
    field.footTop.set(middle + 10 + 40 + LIST_GAP + 60)
    field.footHeight.set(window.innerHeight - field.footTop())
    const above = `${middle + 10 - LIST_GAP}px`
    expect(opened()).toBe(above)
    // A text leaves one row, which fits under the field: Material puts the list there.
    rows(100)
    await rowsChange()
    expect(panel.style.maxHeight).withContext('one row').toBe('60px')
    // And the whole list again.
    rows(3000)
    await rowsChange()
    expect(panel.style.maxHeight).withContext('the whole list again').toBe(above)
  })

  it('gives the open list its room again at a resize and at a scroll of anything but the list, and not after it has closed', () => {
    const field = fixture.componentInstance
    expect(opened()).toBe('192px')
    field.gap.set(190)
    fixture.detectChanges()
    expect(panel.style.maxHeight).withContext('nothing told of it yet').toBe('192px')
    window.dispatchEvent(new Event('resize'))
    expect(panel.style.maxHeight).withContext('after a resize').toBe('182px')
    field.gap.set(180)
    fixture.detectChanges()
    document.dispatchEvent(new Event('scroll'))
    expect(panel.style.maxHeight).withContext('after a scroll of the page').toBe('172px')
    // The list's own scroll moves nothing around it.
    field.gap.set(170)
    fixture.detectChanges()
    rows(100, 100, 100, 100)[2].dispatchEvent(new Event('scroll'))
    panel.dispatchEvent(new Event('scroll'))
    expect(panel.style.maxHeight).withContext('after a scroll of the list itself').toBe('172px')
    // Closed: nothing is listened for.
    list.closed.next()
    window.dispatchEvent(new Event('resize'))
    document.dispatchEvent(new Event('scroll'))
    expect(panel.style.maxHeight).withContext('after the list has closed').toBe('172px')
    // And open again.
    expect(opened()).toBe('162px')
  })

  it('listens for nothing once it is gone', async () => {
    expect(opened()).toBe('192px')
    fixture.componentInstance.gap.set(180)
    fixture.detectChanges()
    fixture.destroy()
    window.dispatchEvent(new Event('resize'))
    list.options.changes.next()
    await new Promise(done => setTimeout(done))
    expect(panel.style.maxHeight).toBe('192px')
  })

  it('moves the list down by what a row lacks under the list\'s foot, after Material\'s scroll', async () => {
    fixture.detectChanges()
    panel.style.maxHeight = '200px'
    const [, , , fourth] = rows(87.4, 87.4, 87.4, 87.4, 87.4, 87.4)
    // Material goes by whole pixels: the row ends 0.6px under the list.
    const afterMaterial = await keyboardComesTo(fourth)
    expect(afterMaterial.under).withContext('after Material\'s scroll alone').toBeCloseTo(0.6, 1)
    expect(reach(fourth)).toEqual({ above: 0, under: 0 })
  })

  it('moves the list up by what a row lacks above the list\'s top', async () => {
    fixture.detectChanges()
    panel.style.maxHeight = '200px'
    const all = rows(87.6, 87.6, 87.6, 87.6, 87.6, 87.6)
    panel.scrollTop = 300
    const afterMaterial = await keyboardComesTo(all[1])
    expect(afterMaterial.above).withContext('after Material\'s scroll alone').toBeCloseTo(0.4, 1)
    expect(reach(all[1])).toEqual({ above: 0, under: 0 })
  })

  it('leaves a row that is whole where it is, and shows a row that is taller than the list from its top', async () => {
    fixture.detectChanges()
    panel.style.maxHeight = '200px'
    const [first, tall] = rows(90, 250.5, 90)
    await keyboardComesTo(first)
    expect(panel.scrollTop).toBe(0)
    await keyboardComesTo(tall)
    const [box, view] = [tall.getBoundingClientRect(), panel.getBoundingClientRect()]
    expect(Math.abs(box.top - view.top)).withContext('the tall row begins at the list\'s top').toBeLessThanOrEqual(0.5)
    expect(box.bottom).toBeGreaterThan(view.bottom)
  })

  it('moves nothing for a row that is not told, or that is not in the list', async () => {
    fixture.detectChanges()
    panel.style.maxHeight = '200px'
    rows(87.4, 87.4, 87.4, 87.4)
    panel.scrollTop = 61
    list.optionActivated.next({ option: null })
    list.optionActivated.next({ option: { id: 'no-such-row' } })
    const elsewhere = document.createElement('div')
    elsewhere.id = 'a-row-elsewhere'
    document.body.appendChild(elsewhere)
    list.optionActivated.next({ option: { id: elsewhere.id } })
    await new Promise(done => setTimeout(done))
    elsewhere.remove()
    expect(panel.scrollTop).toBe(61)
  })
})
