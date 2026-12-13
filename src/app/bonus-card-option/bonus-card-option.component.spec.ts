import { TestBed } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { BonusCardOptionComponent, Run, scoringSteps } from './bonus-card-option.component'
import { listRoom, LIST_LEAST, LIST_TALLEST, LIST_UNDER_FROM, rowLacks } from './option-list-room.directive'
import { IconizePipe } from '../iconize.pipe'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { initialState } from '../store/app.reducer'
import { BonusCard } from '../store/app.interfaces'

const bonuses = initialState.bonusCards as BonusCard[]
const byName = (name: string) => bonuses.find(card => card['Bonus card'] === name)

/** A text of the card data as an element says it: its markup out, a picture's mark as a gap, spaces made one. */
const said = (text: unknown) => String(text ?? '').replace(/<[^>]*>/g, ' ').replace(/\[[a-z\-_]+\]/g, ' ').replace(/\s+/g, ' ').trim()
/** The pictures a text of the card data draws, by their marks, in order. */
const marks = (text: unknown) => [...String(text ?? '').matchAll(/\[([a-z\-_]+)\]/g)].map(mark => mark[1])
/** The steps of a card's scoring as the data writes them. */
const stepsOf = (vp: unknown) => String(vp ?? '').split(';').filter(step => step.trim())
const text = (element: Element) => element.textContent.replace(/\s+/g, ' ').trim()
/** A text without its spaces. */
const close = (words: string) => words.replace(/ /g, '')
const pictures = (element: Element) => [...element.querySelectorAll('img')].map(img => /([a-z\-_]+)\.webp$/.exec(img.getAttribute('src'))?.[1])
/** A step as `scoringSteps` cut it, put together again. */
const whole = (step: Run[]) => step.flatMap(run => run.pieces.map(piece => piece.value)).join('')
/** The same, a run a string, a kept run between braces. */
const shape = (step: Run[]) => step.map(run => {
  const pieces = run.pieces.map(piece => piece.value).join('|')
  return run.kept ? `{${pieces}}` : pieces
})

// A suggestion of the bonus cards field: the row of a bonus card in the field's open list. What
// the row says is held here, on every bonus card of the data and on made-up ones: the name, the
// condition, every step of the scoring in the data's order, the note. How the row is laid out is
// a browser's to say, and e2e/bonus-options.spec.ts reads it there.
describe('BonusCardOptionComponent', () => {
  const site = { app: { language: 'en', translatedContent: {} } }
  /** The site a test draws its rows on: the first row of a test says which, and `another()` begins anew. */
  let drawnOn: object | null = null
  const another = () => {
    TestBed.resetTestingModule()
    drawnOn = null
  }
  const component = (state: object = site) => {
    if (!drawnOn) {
      TestBed.configureTestingModule({
        declarations: [BonusCardOptionComponent, IconizePipe, ...WORDS],
        providers: [provideMockStore({ initialState: state }), TranslatePipe],
      })
      drawnOn = state
    }
    expect(drawnOn).withContext('one site a test, or another() between two').toBe(state)
    return TestBed.createComponent(BonusCardOptionComponent)
  }
  const render = (card: Partial<BonusCard>, state: object = site) => {
    const fixture = component(state)
    fixture.componentInstance.card = card as BonusCard
    fixture.detectChanges()
    return fixture.nativeElement as HTMLElement
  }
  beforeEach(() => { drawnOn = null })
  /** The parts of a row in the order they are drawn, by their classes. */
  const parts = (row: HTMLElement) => [...row.children].map(child => child.className)

  describe('the steps of a scoring', () => {
    it('are the steps of the data, in the data\'s order, with nothing of a step lost: for every bonus card', () => {
      expect(bonuses.length).toBe(61)
      for (const card of bonuses) {
        const steps = scoringSteps(card.VP)
        expect(steps.map(whole)).withContext(card['Bonus card']).toEqual(stepsOf(card.VP))
      }
      // The cards have steps of each kind: words and then the number, the number first, words alone, and no scoring at all.
      const all = bonuses.flatMap(card => stepsOf(card.VP))
      expect(all.filter(step => /^[^[]*\S\s*[0-9]+\[point\]\s*$/.test(step)).length).withContext('words, then the number').toBeGreaterThan(0)
      expect(all.filter(step => /^\s*[0-9]+\[point\]/.test(step)).length).withContext('the number first').toBeGreaterThan(0)
      expect(all.filter(step => !/[0-9]+\[point\]/.test(step)).length).withContext('words alone').toBeGreaterThan(0)
      expect(bonuses.filter(card => !stepsOf(card.VP).length).length).withContext('no scoring').toBeGreaterThan(0)
    })

    it('keep a number with the word next to it: the last word before it, or the first after it', () => {
      const [first, second] = scoringSteps('2 to 3 birds: 3[point]; 4+ birds: 7[point]')
      expect(shape(first)).toEqual(['2 to 3 ', '{birds: |3[point]}'])
      expect(shape(second)).toEqual([' 4+ ', '{birds: |7[point]}'])
      // The number first: the word after it stays with it, and the rest can break.
      expect(scoringSteps('2[point] per bird').map(shape)).toEqual([['{2[point]| per}', ' bird']])
      // One word and its number.
      expect(scoringSteps('birds: 3[point]').map(shape)).toEqual([['{birds: |3[point]}']])
      // A number alone.
      expect(scoringSteps('5[point]').map(shape)).toEqual([['{5[point]}']])
      // A picture's mark is one letter of a word, whatever its length, and is never parted.
      expect(scoringSteps('each [invertebrate]: 1[point]').map(shape)).toEqual([['each ', '{[invertebrate]: |1[point]}']])
      expect(scoringSteps('each [invertebrate] 1[point]').map(shape)).toEqual([['each ', '{[invertebrate] |1[point]}']])
      const rest = '[fruit][fish][rodent][nectar][wild][forest][grassland][wetland][egg][card][bowl] each'
      expect(scoringSteps(`1[point] [invertebrate][seed]${rest}`).map(shape)).toEqual([['{1[point]| [invertebrate][seed]}', rest]])
      // Which pieces are numbers.
      expect(first.flatMap(run => run.pieces).map(piece => piece.point)).toEqual([false, false, true])
    })

    it('read words alone as one run that can break anywhere, and a step with two numbers as it is written', () => {
      expect(scoringSteps('The Automa keeps the lowest valued one.').map(shape)).toEqual([['The Automa keeps the lowest valued one.']])
      // A language's own line with a comma where the others have a semicolon is one step, with both its numbers.
      const [step, ...more] = scoringSteps('5 of 6 vogels: 3[point], 7+ vogels: 6[point]')
      expect(more).toEqual([])
      expect(shape(step)).toEqual(['5 of 6 ', '{vogels: |3[point]}', ', 7+ ', '{vogels: |6[point]}'])
      // A number, a word and a number: each number is kept with a word.
      expect(scoringSteps('1[point] or 2[point]').map(shape)).toEqual([['{1[point]| or}', ' ', '{2[point]}']])
    })

    it('keep only the end of a run of letters without a space with its number', () => {
      // A short run is a word.
      expect(scoringSteps('鳥2～3羽：3[point]').map(shape)).toEqual([['{鳥2～3羽：|3[point]}']])
      // A long one is a sentence of a script that writes no spaces: its last two letters stay with the number.
      const long = '森林に生息する鳥が連続して3羽：3[point]'
      expect(scoringSteps(long).map(shape)).toEqual([['森林に生息する鳥が連続して3', '{羽：|3[point]}']])
      expect(scoringSteps(long).map(whole)).toEqual([long])
      // And the first two where the number comes first.
      expect(scoringSteps('3[point]森林に生息する鳥が連続して3羽').map(shape)).toEqual([['{3[point]|森林}', 'に生息する鳥が連続して3羽']])
    })

    it('are none where the card has no scoring, and leave out a step that is blank', () => {
      for (const nothing of [null, undefined, '', '   ', ';', ' ; ']) {
        expect(scoringSteps(nothing)).withContext(JSON.stringify(nothing)).toEqual([])
      }
      expect(scoringSteps('a: 1[point]; ;b: 2[point];').map(whole)).toEqual(['a: 1[point]', 'b: 2[point]'])
      // A number that is no text.
      expect(scoringSteps(7).map(whole)).toEqual(['7'])
    })
  })

  describe('a row', () => {
    it('says its card, for every bonus card: the name, the condition, every step in the data\'s order, the note', () => {
      for (const card of bonuses) {
        const row = render(card)
        const name = card['Bonus card']
        const steps = stepsOf(card.VP)
        const note = card['Explanatory text']
        expect(parts(row)).withContext(name)
          .toEqual(['name', 'description', ...(steps.length ? ['points'] : []), ...(note ? ['explanation'] : [])])
        expect(text(row.querySelector('.name'))).withContext(name).toBe(said(name))
        // Two conditions are tables, whose cells a text runs together: by the letters.
        expect(close(text(row.querySelector('.description')))).withContext(name).toBe(close(said(card.Condition)))
        const drawn = [...row.querySelectorAll('.points > .condition')]
        expect(drawn.map(text)).withContext(name).toEqual(steps.map(said))
        expect(drawn.map(pictures)).withContext(name).toEqual(steps.map(marks))
        // Every number has its feather, in its own piece, and every piece is in a step.
        const numbers = steps.map(step => (step.match(/[0-9]+\[point\]/g) ?? []).map(number => parseInt(number, 10).toString()))
        const points = drawn.map(step => [...step.querySelectorAll('.part.point')])
        expect(points.map(step => step.map(text))).withContext(name).toEqual(numbers)
        expect(points.every(step => step.every(point => pictures(point).join() === 'point'))).withContext(name).toBe(true)
        expect(row.querySelectorAll('.part').length).withContext(name).toBe(row.querySelectorAll('.points > .condition .part').length)
        // The note's element holds the whole note, whatever the row shows of it.
        if (note) {
          expect(text(row.querySelector('.explanation'))).withContext(name).toBe(said(note))
          expect(pictures(row.querySelector('.explanation'))).withContext(name).toEqual(marks(note))
        }
        // What the row says, from its first letter to its last, is those texts in that order.
        expect(close(text(row))).withContext(name).toBe(close([name, card.Condition, ...steps, note].map(said).join('')))
      }
    })

    it('draws both steps of Anatomist, each with its number and feather, and the note after them', () => {
      const row = render(byName('Anatomist'))
      expect([...row.querySelectorAll('.points > .condition')].map(text)).toEqual(['2 to 3 birds: 3', '4+ birds: 7'])
      expect([...row.querySelectorAll('.points .part.point')].map(point => [text(point), pictures(point)]))
        .toEqual([['3', ['point']], ['7', ['point']]])
      // The number is kept with the word before it.
      expect([...row.querySelectorAll('.points .keep')].map(text)).toEqual(['birds: 3', 'birds: 7'])
      expect(text(row.querySelector('.explanation'))).toBe(said(byName('Anatomist')['Explanatory text']))
    })

    it('draws nothing for a field that is empty', () => {
      const card = byName('Anatomist')
      for (const vp of [null, undefined, '', '  ', ';']) {
        const row = render({ ...card, VP: vp })
        expect(row.querySelector('.points')).withContext(`a scoring of ${JSON.stringify(vp)}`).toBeNull()
        expect(parts(row)).toEqual(['name', 'description', 'explanation'])
      }
      for (const note of [null, undefined, '']) {
        const row = render({ ...card, 'Explanatory text': note })
        expect(row.querySelector('.explanation')).withContext(`a note of ${JSON.stringify(note)}`).toBeNull()
        expect(parts(row)).toEqual(['name', 'description', 'points'])
      }
      // A card of the data with no scoring.
      const without = bonuses.find(found => !stepsOf(found.VP).length)
      expect(render(without).querySelector('.points')).withContext(without['Bonus card']).toBeNull()
    })

    it('draws a step without a number as its words, and a step with the number first', () => {
      const words = bonuses.find(card => stepsOf(card.VP).length && !/[0-9]+\[point\]/.test(String(card.VP)))
      const row = render(words)
      expect([...row.querySelectorAll('.points > .condition')].map(text)).withContext(words['Bonus card'])
        .toEqual(stepsOf(words.VP).map(said))
      expect(row.querySelector('.points .part.point')).toBeNull()
      const first = render({ ...byName('Anatomist'), VP: '2[point] per bird' })
      expect([...first.querySelectorAll('.points .part')].map(part => [part.classList.contains('point'), text(part)]))
        .toEqual([[true, '2'], [false, 'per'], [false, 'bird']])
      expect(text(first.querySelector('.points .keep'))).toBe('2 per')
    })

    it('follows a card whose scoring changes, and reads the scoring once while it stays', () => {
      const row = component().componentInstance
      row.card = byName('Anatomist')
      const steps = row.steps
      expect(row.steps).toBe(steps)
      row.card = { ...byName('Anatomist') }
      expect(row.steps).withContext('the same scoring on another object').toBe(steps)
      row.card = { ...byName('Anatomist'), VP: '1 bird: 1[point]' }
      expect(row.steps.map(whole)).toEqual(['1 bird: 1[point]'])
    })

    it('says of each text whether it is English, in another language', () => {
      const english = (element: Element) => element.getAttribute('lang') === 'en' && element.getAttribute('dir') === 'ltr'
      const marked = (row: HTMLElement) => ({
        name: english(row.querySelector('.name')), condition: english(row.querySelector('.description')),
        steps: [...row.querySelectorAll('.points > .condition')].map(english), note: english(row.querySelector('.explanation')),
      })
      const german = { app: { language: 'de', translatedContent: {} } }
      // A card of which the language has the name and the scoring, and neither the condition nor the note.
      const card = { ...byName('Anatomist'), translated: ['Bonus card', 'VP'] }
      expect(marked(render(card, german))).toEqual({ name: false, condition: true, steps: [false, false], note: true })
      expect(marked(render({ ...card, translated: ['Condition', 'Explanatory text'] }, german)))
        .toEqual({ name: true, condition: false, steps: [true, true], note: false })
      // On the English site nothing is marked.
      another()
      const row = render(byName('Anatomist'))
      expect(row.querySelectorAll('[lang], [dir]').length).toBe(0)
    })
  })
})

// The room of the field's open list, as plain sums (option-list-room.directive.ts). Where the list
// stands in a window is a browser's to say: e2e/bonus-options.spec.ts.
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
