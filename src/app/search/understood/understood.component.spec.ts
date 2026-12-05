import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatIconModule } from '@angular/material/icon'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { TranslatePipe } from '../../translate.pipe'
import { Understood } from '../../store/app.interfaces'
import { UnderstoodComponent, showsRow } from './understood.component'

// The row of chips under the search box, rendered for real: what a chip is called, how it is removed.
describe('UnderstoodComponent', () => {
  let fixture: ComponentFixture<UnderstoodComponent>
  let store: MockStore
  let removed: { words: string, index: number, touch: boolean }[]

  const READ: Understood = {
    chips: [
      { words: 'cheap', label: [{ key: 'food cost' }, { text: '≤ 1' }] },
      { words: 'wetland', label: [{ key: 'Wetland' }] },
    ],
    text: 'tuck',
    either: false,
    unused: '',
  }

  const show = (read: Understood) => {
    fixture.componentRef.setInput('read', read)
    fixture.detectChanges()
  }
  const element = (): HTMLElement => fixture.nativeElement
  const chips = (): HTMLButtonElement[] => Array.from(element().querySelectorAll('button.understood-chip'))
  const notes = (): string[] => Array.from(element().querySelectorAll('.understood-note')).map(textOf)
  // What a screen reader reads: every text node, the visually hidden ones included, but not the icon.
  const textOf = (node: Element): string => {
    const copy = node.cloneNode(true) as Element
    copy.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove())
    return copy.textContent.replace(/\s+/g, ' ').trim()
  }
  const nameOf = (chip: Element): string => chip.getAttribute('aria-label')
  const status = (): string => textOf(element().querySelector('[role="status"]'))

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MatIconModule],
      declarations: [UnderstoodComponent, TranslatePipe],
      providers: [TranslatePipe, provideMockStore({ initialState: { app: { translatedContent: {} } } })],
    })
    store = TestBed.inject(MockStore)
    fixture = TestBed.createComponent(UnderstoodComponent)
    removed = []
    fixture.componentInstance.removed.subscribe(event => removed.push(event))
  })

  it('shows nothing when the search was not read as a sentence', () => {
    show(null)

    expect(element().querySelector('.understood')).toBeNull()
    expect(status()).toBe('')
  })

  it('shows a chip for each phrase, and the words that went to the text search', () => {
    show(READ)

    expect(chips().map(chip => chip.querySelector('.understood-label').textContent.replace(/\s+/g, ' ').trim()))
      .toEqual(['food cost ≤ 1', 'Wetland'])
    expect(notes()).toEqual(['Searched for “tuck”'])
  })

  it('makes each chip a real button that says what it is and what it does', () => {
    show(READ)

    expect(chips().every(chip => chip.tagName === 'BUTTON' && chip.type === 'button')).toBeTrue()
    expect(chips().map(nameOf)).toEqual(['Filter understood: food cost ≤ 1. Remove.', 'Filter understood: Wetland. Remove.'])
    // The name contains the text on the chip, so a voice command for what is seen finds it.
    expect(chips().every(chip => nameOf(chip).includes(textOf(chip)))).toBeTrue()
    // The cross is decoration: the name already says Remove.
    expect(chips().every(chip => chip.querySelector('mat-icon').getAttribute('aria-hidden') === 'true')).toBeTrue()
  })

  it('announces the filters in a status region that is there before they are', () => {
    show(null)
    const region = element().querySelector('[role="status"]')
    show(READ)

    expect(element().querySelector('[role="status"]')).toBe(region)
    expect(status()).toBe('Filter understood: food cost ≤ 1, Wetland')
    expect(element().querySelector('[role="status"]').classList).toContain('visually-hidden')
  })

  it('removes a chip on a click', () => {
    show(READ)
    chips()[1].click()

    expect(removed).toEqual([{ words: 'wetland', index: 1, touch: false }])
  })

  it('says whether a finger removed the chip, which a click from the keyboard or a mouse did not', () => {
    show(READ)
    const press = (index: number, pointerType: string) =>
      chips()[index].dispatchEvent(new PointerEvent('pointerdown', { pointerType, bubbles: true }))

    press(1, 'touch')
    chips()[1].click()
    press(0, 'mouse')
    chips()[0].click()
    // No press before it: Enter, Space, or a screen reader's double tap.
    chips()[0].click()

    expect(removed.map(({ touch }) => touch)).toEqual([true, false, false])
  })

  it('forgets a press that did not become a click', () => {
    show(READ)
    const touch = () => chips()[0].dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))

    touch()
    chips()[0].dispatchEvent(new PointerEvent('pointercancel', { pointerType: 'touch', bubbles: true }))
    chips()[0].click()
    touch()
    chips()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    chips()[0].click()

    expect(removed.map(({ touch: byTouch }) => byTouch)).toEqual([false, false])
  })

  it('removes a chip on Delete and on Backspace, and leaves other keys alone', () => {
    show(READ)
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true })
      chips()[0].dispatchEvent(event)
      return event
    }

    expect(press('Delete').defaultPrevented).toBeTrue()
    expect(press('Backspace').defaultPrevented).toBeTrue()
    expect(press('a').defaultPrevented).toBeFalse()
    expect(press('Tab').defaultPrevented).toBeFalse()
    expect(removed).toEqual([{ words: 'cheap', index: 0, touch: false }, { words: 'cheap', index: 0, touch: false }])
  })

  it('says when the cards have any of the words rather than all of them', () => {
    show({ chips: [], text: 'heron egret', either: true, unused: '' })

    expect(notes()).toEqual(['Searched for any of “heron egret”'])
  })

  it('names the words it could not use', () => {
    show({ chips: [READ.chips[1]], text: '', either: false, unused: 'zzz' })

    expect(notes()).toEqual(['Not used: “zzz”'])
  })

  it('shows nothing for a reading with nothing to say', () => {
    // A misspelled name out of a sentence: the note above the cards already says it was a guess.
    show({ chips: [], text: '', either: false, unused: '' })

    expect(element().querySelector('.understood')).toBeNull()
  })

  // The search form asks the same question of the same reading, to say on itself whether its row
  // shows anything (search.component.ts): the answer has to be the row's own.
  it('answers whether it shows anything as it draws: for a chip, for a note, and not for nothing', () => {
    const readings: Understood[] = [
      null,
      READ,
      { chips: [READ.chips[1]], text: '', either: false, unused: '' },
      { chips: [], text: 'heron egret', either: true, unused: '' },
      { chips: [], text: '', either: false, unused: 'zzz' },
      { chips: [], text: '', either: false, unused: '' },
    ]

    for (const read of readings) {
      show(read)
      expect(showsRow(read)).toBe(!!element().querySelector('.understood'))
    }
    expect(readings.map(showsRow)).toEqual([false, true, true, true, true, false])
  })

  it('translates the labels and its own words through the Other sheet', () => {
    store.setState({ app: { translatedContent: {
      Wetland: { Translated: 'Feuchtgebiet' },
      'food cost': { Translated: 'Futterkosten' },
      'Filter understood': { Translated: 'Filter erkannt' },
      Remove: { Translated: 'Entfernen' },
      'Searched for': { Translated: 'Gesucht nach' },
    } } })
    show(READ)

    expect(chips().map(nameOf)).toEqual(['Filter erkannt: Futterkosten ≤ 1. Entfernen.', 'Filter erkannt: Feuchtgebiet. Entfernen.'])
    expect(chips().map(textOf)).toEqual(['Futterkosten ≤ 1', 'Feuchtgebiet'])
    expect(notes()).toEqual(['Gesucht nach “tuck”'])
  })
})
