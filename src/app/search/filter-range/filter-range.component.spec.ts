import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { MatIconModule } from '@angular/material/icon'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CountService } from '../../count.service'
import { SearchQuery } from '../../store/app.interfaces'
import { Held, RangeKey } from '../../store/typed-range'
import { TranslatePipe } from '../../translate.pipe'
import { WORDS } from '../../words.directive'
import { FilterRangeComponent } from './filter-range.component'

type Range = SearchQuery['wingspan']

// A page that holds the two typed ranges as the form does: each is handed the range the query holds
// and hands back the range its fields say.
@Component({
  standalone: false,
  template: `
    <app-filter-range key="points" [value]="points()" [held]="held.points"
      (changed)="take('points', $event.range, $event.pressed)"></app-filter-range>
    <app-filter-range key="wingspan" [value]="wingspan()" [held]="held.wingspan"
      (changed)="take('wingspan', $event.range, $event.pressed)"></app-filter-range>`,
})
class FormStandInComponent {
  readonly points = signal<Range>({ min: 0, max: 9 })
  readonly wingspan = signal<Range>({ min: 0, max: 500 })
  held: { [key in RangeKey]: Held } = { points: { lo: 0, hi: 9 }, wingspan: { lo: 8, hi: 303 } }
  changes: [string, Range, boolean][] = []

  take(key: RangeKey, range: Range, pressed: boolean) {
    this[key].set(range)
    this.changes.push([key, range, pressed])
  }
}

describe('FilterRangeComponent', () => {
  let fixture: ComponentFixture<FormStandInComponent>
  let used: jasmine.Spy

  beforeEach(() => {
    used = jasmine.createSpy('used')
    TestBed.configureTestingModule({
      imports: [MatIconModule],
      declarations: [FormStandInComponent, FilterRangeComponent, TranslatePipe, ...WORDS],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: { translatedContent: {}, language: 'en' } } }),
        { provide: CountService, useValue: { used } },
      ],
    })
    fixture = TestBed.createComponent(FormStandInComponent)
    fixture.detectChanges()
  })

  const form = () => fixture.componentInstance
  const range = (key: RangeKey) => fixture.nativeElement.querySelectorAll('app-filter-range')[key === 'points' ? 0 : 1] as HTMLElement
  const field = (key: RangeKey, end: 'from' | 'to') => range(key).querySelector(`#${key}-${end}`) as HTMLInputElement
  const type = (key: RangeKey, end: 'from' | 'to', text: string) => {
    field(key, end).value = text
    field(key, end).dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }
  const pills = (key: RangeKey) => Array.from(range(key).querySelectorAll('button.pill:not(.star)')) as HTMLButtonElement[]
  const pill = (key: RangeKey, word: string) => pills(key).find(each => each.textContent.trim() === word)
  const star = () => range('wingspan').querySelector('button.pill.star') as HTMLButtonElement
  const press = (button: HTMLElement) => {
    button.click()
    fixture.detectChanges()
  }
  const pressed = (key: RangeKey) => pills(key).filter(each => each.getAttribute('aria-pressed') === 'true')
    .map(each => each.textContent.trim())
  const line = (key: RangeKey) => range(key).querySelector('.rng-say') as HTMLElement
  const said = (key: RangeKey) => line(key).querySelector('span')?.textContent ?? ''
  const clear = (key: RangeKey) => range(key).querySelector('button.rng-clear') as HTMLButtonElement

  describe('the two fields', () => {
    it('are text fields named "From" and "To", empty at first, which say "any" while they are', () => {
      for (const key of ['points', 'wingspan'] as const) {
        for (const [end, name] of [['from', 'From'], ['to', 'To']] as const) {
          expect(field(key, end).tagName).toBe('INPUT')
          expect(field(key, end).type).toBe('text')
          expect(field(key, end).getAttribute('inputmode')).toBe('decimal')
          expect(field(key, end).closest('label').querySelector('span').textContent).toBe(name)
          expect(field(key, end).value).toBe('')
          expect(field(key, end).getAttribute('placeholder')).toBe('any')
          expect(field(key, end).getAttribute('aria-invalid')).toBe('false')
        }
      }
      expect(range('points').querySelector('.rng-unit').textContent).toBe('points')
      expect(range('wingspan').querySelector('.rng-unit').textContent).toBe('cm')
    })

    it('hand the form the range they say at every letter, with an empty field as the end no card is past', () => {
      type('points', 'from', '3')
      expect(form().points()).toEqual({ min: 3, max: 9 })

      type('points', 'to', '5')
      expect(form().points()).toEqual({ min: 3, max: 5 })

      type('points', 'from', '')
      expect(form().points()).toEqual({ min: 0, max: 5 })
      expect(form().changes.length).toBe(3)
      // Typing is no press: the letters of one range are one step back.
      expect(form().changes.every(([, , pressed]) => !pressed)).toBe(true)
    })

    it('hand the form nothing for a letter that leaves the range as it is', () => {
      type('points', 'from', 'a')
      type('points', 'from', 'ab')
      // The end no card is past, typed out, is the range that filters nothing.
      type('points', 'from', '0')

      expect(form().changes).toEqual([])
      expect(form().points()).toEqual({ min: 0, max: 9 })
    })

    it('keep what was typed, letter for letter, while the form hands the same range back', () => {
      type('points', 'from', ' 2,50 ')
      expect(form().points()).toEqual({ min: 2.5, max: 9 })
      expect(field('points', 'from').value).toBe(' 2,50 ')

      type('points', 'to', 'abc')
      expect(field('points', 'to').value).toBe('abc')
      expect(field('points', 'to').getAttribute('aria-invalid')).toBe('true')
      expect(field('points', 'from').getAttribute('aria-invalid')).toBe('false')
    })

    it('are filled with a range the form is handed from outside, and emptied by the range that filters nothing', () => {
      form().wingspan.set({ min: 31, max: 40, flightless: 'out' })
      form().points.set({ min: 7, max: 9 })
      fixture.detectChanges()

      expect([field('wingspan', 'from').value, field('wingspan', 'to').value]).toEqual(['31', '40'])
      expect(star().getAttribute('aria-pressed')).toBe('false')
      expect([field('points', 'from').value, field('points', 'to').value]).toEqual(['7', ''])
      expect(pressed('wingspan')).toEqual(['31–40'])

      // Reset, or a chip that was pressed.
      form().wingspan.set({ min: 0, max: 500 })
      form().points.set({ min: 0, max: 9 })
      fixture.detectChanges()
      expect([field('wingspan', 'from').value, field('wingspan', 'to').value, field('points', 'from').value]).toEqual(['', '', ''])
      expect(pressed('wingspan')).toEqual([])
      expect(form().changes).toEqual([])
    })

    it('are described by the line under them, which is told to a screen reader when it changes', () => {
      expect(field('points', 'from').getAttribute('aria-describedby')).toBe('points-say')
      expect(field('wingspan', 'to').getAttribute('aria-describedby')).toBe('wingspan-say')
      expect(line('points').id).toBe('points-say')
      expect(line('points').getAttribute('role')).toBe('status')
      expect(said('points')).toBe('')
    })
  })

  describe('the pills', () => {
    it('are the ranges the cards hold, each a button that says its range and whether it is on', () => {
      expect(pills('points').map(each => each.textContent.trim())).toEqual(['0–2', '3–4', '5–6', '7–9'])
      expect(pills('wingspan').map(each => each.textContent.trim()))
        .toEqual(['up to 30', '31–40', '41–50', '51–65', '66–75', '76–100', 'over 100'])
      expect(pills('points').map(each => each.getAttribute('aria-label')))
        .toEqual(['Points 0 to 2', 'Points 3 to 4', 'Points 5 to 6', 'Points 7 to 9'])
      expect(pills('wingspan')[0].getAttribute('aria-label')).toBe('Wingspan 0 to 30 cm')
      expect(pills('wingspan')[6].getAttribute('aria-label')).toBe('Wingspan 101 to 500 cm')
      for (const each of [...pills('points'), ...pills('wingspan')]) {
        expect(each.type).toBe('button')
        expect(each.getAttribute('aria-pressed')).toBe('false')
      }
      expect(range('points').querySelector('.pills').getAttribute('role')).toBe('group')
      expect(range('points').querySelector('.pills').getAttribute('aria-label')).toBe('Points: ranges the cards hold')
      expect(range('wingspan').querySelector('.pills').getAttribute('aria-label')).toBe('Wingspan: ranges the cards hold')
    })

    it('fill both fields at a press, and are on while the fields hold their range', () => {
      press(pill('points', '3–4'))

      expect([field('points', 'from').value, field('points', 'to').value]).toEqual(['3', '4'])
      expect(form().points()).toEqual({ min: 3, max: 4 })
      expect(pressed('points')).toEqual(['3–4'])
      expect(pill('points', '3–4').getAttribute('aria-label')).toBe('Points 3 to 4, on')

      // Another pill takes its place, and a typed number takes the mark away.
      press(pill('points', '7–9'))
      expect(pressed('points')).toEqual(['7–9'])
      expect(form().points()).toEqual({ min: 7, max: 9 })
      type('points', 'to', '8')
      expect(pressed('points')).toEqual([])

      // The same numbers typed are the pill's range, and say so.
      type('points', 'to', '9')
      expect(pressed('points')).toEqual(['7–9'])
    })

    it('empty both fields at a press on the one that is on', () => {
      press(pill('wingspan', '41–50'))
      expect(form().wingspan()).toEqual({ min: 41, max: 50 })
      // A press is a choice of its own, and says so to the form.
      expect(form().changes).toEqual([['wingspan', { min: 41, max: 50 }, true]])

      press(pill('wingspan', '41–50'))
      expect([field('wingspan', 'from').value, field('wingspan', 'to').value]).toEqual(['', ''])
      expect(form().wingspan()).toEqual({ min: 0, max: 500 })
      expect(pressed('wingspan')).toEqual([])
    })

    it('leave Enter and Space to the browser, and cancel the repeats of an Enter that is held', () => {
      const key = (init: KeyboardEventInit) => {
        const event = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init })
        pill('points', '3–4').dispatchEvent(event)
        return event.defaultPrevented
      }

      expect(key({ key: 'Enter' })).toBe(false)
      expect(key({ key: ' ' })).toBe(false)
      expect(key({ key: 'Enter', repeat: true })).toBe(true)
    })
  })

  // A flightless bird's wingspan is printed as `*`. Such a bird is in every typed range, as it always
  // was, and nothing is said of it without one. Its button says it the other way round.
  describe('the button for the flightless birds', () => {
    it('is the wingspan\'s alone: the star a card prints, and the word "flightless"', () => {
      expect(range('points').querySelector('.pill.star')).toBeNull()
      expect(star().querySelector('b').textContent).toBe('*')
      expect(star().querySelector('b').getAttribute('aria-hidden')).toBe('true')
      expect(star().querySelector('span').textContent).toBe('flightless')
      expect(star().getAttribute('aria-label')).toBe('Wingspan printed as a star: flightless birds')
    })

    it('is off without a range and on by itself once a number is typed', () => {
      expect(star().getAttribute('aria-pressed')).toBe('false')

      type('wingspan', 'from', '30')
      expect(star().getAttribute('aria-pressed')).toBe('true')
      expect(star().getAttribute('aria-label')).toBe('Wingspan printed as a star: flightless birds, on')
      // The range keeps those birds by itself: the query says nothing of them.
      expect(form().wingspan()).toEqual({ min: 30, max: 500 })
    })

    it('takes those birds out of a typed range at a press, and puts them back at the next', () => {
      type('wingspan', 'from', '30')
      type('wingspan', 'to', '50')

      press(star())
      expect(star().getAttribute('aria-pressed')).toBe('false')
      expect(form().wingspan()).toEqual({ min: 30, max: 50, flightless: 'out' })

      press(star())
      expect(star().getAttribute('aria-pressed')).toBe('true')
      expect(form().wingspan()).toEqual({ min: 30, max: 50 })
    })

    it('shows those birds alone at a press without a range, and every bird again at the next', () => {
      press(star())
      expect(star().getAttribute('aria-pressed')).toBe('true')
      expect(form().wingspan()).toEqual({ min: 0, max: 500, flightless: 'only' })
      expect([field('wingspan', 'from').value, field('wingspan', 'to').value]).toEqual(['', ''])

      press(star())
      expect(star().getAttribute('aria-pressed')).toBe('false')
      expect(form().wingspan()).toEqual({ min: 0, max: 500 })
    })

    it('stays as it was pressed while a range is typed after it', () => {
      type('wingspan', 'from', '30')
      press(star())
      type('wingspan', 'to', '50')

      expect(star().getAttribute('aria-pressed')).toBe('false')
      expect(form().wingspan()).toEqual({ min: 30, max: 50, flightless: 'out' })

      // A pill fills the fields and leaves the star as it was pressed.
      press(pill('wingspan', '66–75'))
      expect(form().wingspan()).toEqual({ min: 66, max: 75, flightless: 'out' })
    })

    // The button keeps nothing that does not show. Pressed on and off again with no range, the
    // form looks as it did when the page opened, and it has to be that form: a range that is
    // typed after it keeps the flightless birds, as the note under the fields says.
    it('leaves nothing behind when it is pressed on and off with no range: a range typed after it keeps those birds', () => {
      press(star())
      press(star())
      expect(star().getAttribute('aria-pressed')).toBe('false')
      expect(clear('wingspan')).toBeNull()

      type('wingspan', 'from', '41')
      type('wingspan', 'to', '50')

      expect(star().getAttribute('aria-pressed')).toBe('true')
      expect(form().wingspan()).toEqual({ min: 41, max: 50 })
    })

    it('leaves nothing behind when it is pressed off and on beside a range: the fields emptied by hand list every bird', () => {
      type('wingspan', 'from', '41')
      press(star())
      press(star())
      expect(star().getAttribute('aria-pressed')).toBe('true')
      expect(form().wingspan()).toEqual({ min: 41, max: 500 })

      type('wingspan', 'from', '')

      expect(star().getAttribute('aria-pressed')).toBe('false')
      expect(form().wingspan()).toEqual({ min: 0, max: 500 })
    })

    it('is as a range has it by itself once a number is typed beside the flightless birds alone, and off when the number goes', () => {
      press(star())
      expect(form().wingspan()).toEqual({ min: 0, max: 500, flightless: 'only' })

      // The form with a pill on and the star on is one form, however it was reached.
      press(pill('wingspan', '41–50'))
      expect(star().getAttribute('aria-pressed')).toBe('true')
      expect(form().wingspan()).toEqual({ min: 41, max: 50 })

      press(pill('wingspan', '41–50'))
      expect(star().getAttribute('aria-pressed')).toBe('false')
      expect(form().wingspan()).toEqual({ min: 0, max: 500 })
    })

    it('is pressed off beside a range and stays off when the range is typed anew, until the fields are empty', () => {
      type('wingspan', 'from', '41')
      press(star())
      type('wingspan', 'from', '4')
      expect(form().wingspan()).toEqual({ min: 4, max: 500, flightless: 'out' })

      // With nothing typed there is no range to take them out of: the button is off, and left alone.
      type('wingspan', 'from', '')
      expect(form().wingspan()).toEqual({ min: 0, max: 500 })

      type('wingspan', 'from', '41')
      expect(star().getAttribute('aria-pressed')).toBe('true')
      expect(form().wingspan()).toEqual({ min: 41, max: 500 })
    })
  })

  // A press is drawn in the page's next pass, and the range the form holds reaches this component
  // with that pass. A second press, or a second letter, can come before it: on a slow device, or
  // from a finger that is quick. It is held against what the form was told, not against what the
  // form had handed in before the first, or a press that takes the first one back is lost.
  describe('two changes before the page has drawn the first', () => {
    it('are two changes: the flightless birds pressed on and off again list every bird', () => {
      star().click()
      star().click()
      fixture.detectChanges()

      expect(form().changes.map(([, range]) => range)).toEqual([{ min: 0, max: 500, flightless: 'only' }, { min: 0, max: 500 }])
      expect(form().wingspan()).toEqual({ min: 0, max: 500 })
      expect(star().getAttribute('aria-pressed')).toBe('false')
    })

    it('are two changes: a pill pressed and pressed again leaves both fields empty', () => {
      pill('points', '3–4').click()
      pill('points', '3–4').click()
      fixture.detectChanges()

      expect(form().points()).toEqual({ min: 0, max: 9 })
      expect([field('points', 'from').value, field('points', 'to').value]).toEqual(['', ''])
      expect(pressed('points')).toEqual([])
    })

    it('are two changes: a number typed and deleted again leaves the field empty and the range open', () => {
      for (const text of ['4', '']) {
        field('wingspan', 'from').value = text
        field('wingspan', 'from').dispatchEvent(new Event('input'))
      }
      fixture.detectChanges()

      expect(form().wingspan()).toEqual({ min: 0, max: 500 })
      expect(field('wingspan', 'from').value).toBe('')
    })

    it('tell the form nothing for a second change that says what the first said', () => {
      for (const text of ['4', '4.0']) {
        field('points', 'from').value = text
        field('points', 'from').dispatchEvent(new Event('input'))
      }
      fixture.detectChanges()

      expect(form().changes).toEqual([['points', { min: 4, max: 9 }, false]])
    })
  })

  // The form's Reset empties the fields whatever they hold (`empty()`): the form hands in the
  // range that filters nothing, which a field that holds no number says already.
  describe('emptied by the form', () => {
    const empty = () => {
      for (const each of fixture.debugElement.queryAll(By.directive(FilterRangeComponent)))
        (each.componentInstance as FilterRangeComponent).empty()
      fixture.detectChanges()
    }

    it('holds no text that is no number any more, and says nothing under the fields', () => {
      type('points', 'from', 'abc')
      type('wingspan', 'to', '*')
      expect(said('points')).toContain('is no number')
      form().changes = []

      empty()

      expect([field('points', 'from').value, field('wingspan', 'to').value]).toEqual(['', ''])
      expect([said('points'), said('wingspan')]).toEqual(['', ''])
      expect(clear('points')).toBeNull()
      // The form took the ranges out of its query itself: it is told nothing.
      expect(form().changes).toEqual([])
    })

    it('is the form of a page that was just opened: a range typed after it keeps the flightless birds', () => {
      press(star())
      press(star())
      empty()

      type('wingspan', 'from', '41')
      type('wingspan', 'to', '50')

      expect(star().getAttribute('aria-pressed')).toBe('true')
      expect(form().wingspan()).toEqual({ min: 41, max: 50 })
    })

    it('tells the count nothing', () => {
      used.calls.reset()
      empty()
      expect(used).not.toHaveBeenCalled()
    })

    it('is what a letter that follows it, before the page is drawn again, is held against', () => {
      type('wingspan', 'from', '41')
      form().changes = []
      // The form's Reset: the query has no range any more, and the fields are emptied in the same turn.
      form().wingspan.set({ min: 0, max: 500 })
      for (const each of fixture.debugElement.queryAll(By.directive(FilterRangeComponent)))
        (each.componentInstance as FilterRangeComponent).empty()
      // The same number typed again at once is a range the form does not hold any more.
      field('wingspan', 'from').value = '41'
      field('wingspan', 'from').dispatchEvent(new Event('input'))
      fixture.detectChanges()

      expect(form().changes).toEqual([['wingspan', { min: 41, max: 500 }, false]])
      expect(field('wingspan', 'from').value).toBe('41')
    })
  })

  describe('the line under the fields', () => {
    it('names what is no number, and says that the end is left open', () => {
      type('points', 'from', 'abc')
      expect(said('points')).toBe('“abc” is no number: that end is left open.')

      type('points', 'to', 'x')
      expect(said('points')).toBe('“abc” and “x” are no numbers: both ends are left open.')
    })

    it('says that no bird fits where the first number is the higher, with a button that swaps the two', () => {
      type('wingspan', 'from', '80')
      type('wingspan', 'to', '20')
      expect(said('wingspan')).toBe('From 80 is above To 20: no bird fits.')
      expect(form().wingspan()).toEqual({ min: 80, max: 20, flightless: 'out' })
      const swap = line('wingspan').querySelector('button.rng-swap') as HTMLButtonElement
      expect(swap.textContent).toBe('Swap them')

      field('wingspan', 'to').focus()
      press(swap)
      expect([field('wingspan', 'from').value, field('wingspan', 'to').value]).toEqual(['20', '80'])
      expect(form().wingspan()).toEqual({ min: 20, max: 80 })
      expect(said('wingspan')).toBe('')
      expect(line('wingspan').querySelector('button')).toBeNull()
      // The button is gone with what it mended: the keyboard is in the first field.
      expect(document.activeElement).toBe(field('wingspan', 'from'))
    })

    it('says what the site\'s birds hold where no card holds such a number', () => {
      type('points', 'from', '12')
      expect(said('points')).toBe('No card holds such a number: the site’s birds have 0 to 9 points.')

      // Up to 5 cm lies under every bird and holds the 0 of the hummingbird cards' data, which the line does not name.
      type('wingspan', 'to', '5')
      expect(said('wingspan')).toBe('No card holds such a number: the site’s birds have 8 to 303 cm, or *.')
    })

    it('says where the flightless birds are, to a visitor who types their star into a field', () => {
      type('wingspan', 'from', '*')
      expect(said('wingspan')).toBe('For the birds printed “*”, press “* flightless” under the fields: a field takes a number.')
    })

    it('is followed by a note on what a field takes, and for the wingspan on the star', () => {
      const note = (key: RangeKey) => range(key).querySelector('.fnote:not(.rng-say)').textContent

      expect(note('points')).toBe('Any number can be typed. An empty field leaves that end open.')
      expect(note('wingspan')).toBe('A flightless bird’s wingspan is printed as *. A typed range keeps those birds in the list; '
        + 'press * to take them out, or press * alone to see only them.')
    })
  })

  describe('the cross that clears the range', () => {
    it('is drawn while a field holds something or the flightless birds are on, and named "Clear"', () => {
      expect(clear('points')).toBeNull()
      expect(clear('wingspan')).toBeNull()

      type('points', 'from', 'x')
      expect(clear('points').getAttribute('aria-label')).toBe('Clear')
      press(star())
      expect(clear('wingspan')).not.toBeNull()
    })

    it('empties both fields, takes the star off, and hands the keyboard to the first field', () => {
      type('wingspan', 'from', '30')
      press(star())
      field('wingspan', 'to').focus()

      press(clear('wingspan'))

      expect([field('wingspan', 'from').value, field('wingspan', 'to').value]).toEqual(['', ''])
      expect(star().getAttribute('aria-pressed')).toBe('false')
      expect(form().wingspan()).toEqual({ min: 0, max: 500 })
      expect(clear('wingspan')).toBeNull()
      expect(document.activeElement).toBe(field('wingspan', 'from'))
    })
  })

  // The count is told which of the two ranges was used, and of a pill its own fixed label. Nothing
  // that was typed is handed over: not a number and not a letter.
  describe('what the count is told', () => {
    const told = () => used.calls.allArgs()

    it('is the range\'s name alone for something typed into a field, at every letter', () => {
      type('points', 'from', '7')
      type('wingspan', 'to', '123')

      expect(told()).toEqual([['filter-points', undefined], ['filter-wingspan', undefined]])
    })

    it('is the range\'s name and the pill\'s fixed label for a press on a pill', () => {
      press(pill('points', '3–4'))
      press(pill('wingspan', 'up to 30'))
      press(pill('wingspan', 'over 100'))
      press(pill('wingspan', '41–50'))

      expect(told()).toEqual([
        ['filter-points', '3-4'], ['filter-wingspan', 'up-to-30'], ['filter-wingspan', 'over-100'], ['filter-wingspan', '41-50'],
      ])
    })

    it('is the wingspan\'s name and "flightless" for the button of the flightless birds', () => {
      press(star())

      expect(told()).toEqual([['filter-wingspan', 'flightless']])
    })

    it('holds no digit that was typed, whatever is typed', () => {
      for (const text of ['7', '77', '123.5', '-9', '31', '40']) {
        type('points', 'from', text)
        type('wingspan', 'to', text)
      }
      type('wingspan', 'from', '8')
      press(line('wingspan').querySelector('button.rng-swap') ?? star())

      const handed = told().flat().filter(Boolean).join(' ')
      expect(handed).not.toMatch(/\d/)
      expect(new Set(told().map(([name]) => name))).toEqual(new Set(['filter-points', 'filter-wingspan']))
    })

    it('is nothing for the cross, and nothing for a range the form hands in', () => {
      type('points', 'from', '3')
      used.calls.reset()

      press(clear('points'))
      form().wingspan.set({ min: 31, max: 40 })
      fixture.detectChanges()

      expect(told()).toEqual([])
    })
  })

  describe('in another language', () => {
    const speak = (translated: { [text: string]: string }) => {
      const translatedContent = Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
      TestBed.inject(MockStore).setState({ app: { translatedContent, language: 'de' } })
      fixture.detectChanges()
    }
    const says = (element: Element) => [element.textContent, element.getAttribute('lang'), element.getAttribute('dir')]

    it('says its words in English, and that they are English, where the language has none for them', () => {
      speak({})
      type('points', 'from', 'abc')

      expect(says(field('points', 'from').closest('label').querySelector('span'))).toEqual(['From', 'en', 'ltr'])
      expect(says(star().querySelector('span'))).toEqual(['flightless', 'en', 'ltr'])
      expect(says(pill('wingspan', 'up to 30').querySelector('span'))).toEqual(['up to 30', 'en', 'ltr'])
      expect(says(line('points').querySelector('span'))).toEqual(['“abc” is no number: that end is left open.', 'en', 'ltr'])
      // A pill of two numbers is no word of any language.
      expect(says(pill('points', '3–4').querySelector('span'))).toEqual(['3–4', null, null])
    })

    it('says them in the language where it has them, with the places filled after that', () => {
      speak({
        From: 'Von', flightless: 'flugunfähig', 'up to {n}': 'bis {n}',
        '“{text}” is no number: that end is left open.': '„{text}“ ist keine Zahl.',
        'Points {lo} to {hi}': 'Punkte {lo} bis {hi}', on: 'an',
      })
      type('points', 'from', 'abc')
      press(pill('points', '3–4'))

      expect(says(field('points', 'from').closest('label').querySelector('span'))).toEqual(['Von', null, null])
      expect(says(star().querySelector('span'))).toEqual(['flugunfähig', null, null])
      expect(says(pills('wingspan')[0].querySelector('span'))).toEqual(['bis 30', null, null])
      expect(pill('points', '3–4').getAttribute('aria-label')).toBe('Punkte 3 bis 4, an')
      type('points', 'to', 'x y')
      type('points', 'from', '')
      expect(says(line('points').querySelector('span'))).toEqual(['„x y“ ist keine Zahl.', null, null])
    })
  })
})
