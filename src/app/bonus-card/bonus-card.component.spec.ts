import { TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideMockStore } from '@ngrx/store/testing'
import { BonusCardComponent, CONDITION_LEAST_SHARE } from './bonus-card.component'
import { FitTextDirective } from '../fittext.directive'
import { IconizePipe } from '../iconize.pipe'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { initialState } from '../store/app.reducer'
import { BonusCard } from '../store/app.interfaces'

const bonuses = initialState.bonusCards as BonusCard[]
const byName = (name: string) => bonuses.find(card => card['Bonus card'] === name)
/** The texts of a card, by the class each has in the template; a scoring line is a `condition`. */
const KINDS = ['title', 'description', 'condition', 'explanation', 'percentage']
/** Forest Ranger has every kind of text: three scoring lines, an explanation and, with a share to show, its share of cards. */
const forestRanger = () => ({ ...byName('Forest Ranger'), '%': 12 }) as BonusCard

// How a bonus card hands its texts to the fit. What the fit does with them is held by
// fittext.directive.spec.ts, on a column of its own, and by the browser tests on the cards.
describe('BonusCardComponent', () => {
  const render = (card: BonusCard) => {
    const fixture = TestBed.createComponent(BonusCardComponent)
    fixture.componentInstance.card = card
    fixture.detectChanges()
    return fixture
  }
  /** The fit of each text of the card, by the text's class. */
  const fits = (card: BonusCard) => {
    const fixture = render(card)
    const wrapper = (fixture.nativeElement as HTMLElement).querySelector('.content-wrapper')
    return {
      wrapper,
      texts: fixture.debugElement.queryAll(By.directive(FitTextDirective)).map(found => ({
        of: KINDS.find(kind => (found.nativeElement as HTMLElement).classList.contains(kind)),
        fit: found.injector.get(FitTextDirective),
      })),
    }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [BonusCardComponent, FitTextDirective, IconizePipe, ...WORDS],
      providers: [provideMockStore({ initialState: { app: { translatedContent: {} } } }), TranslatePipe],
    })
  })

  it('sets a condition in the larger of its two sizes up to 100 letters, a symbol counting as one', () => {
    const size = (condition: string) => {
      const component = render({ ...byName('Forest Ranger'), Condition: condition }).componentInstance
      return component.descriptionFontSize
    }
    expect(size('x'.repeat(100))).toBe('5.2cqh')
    expect(size('x'.repeat(101))).toBe('4.5cqh')
    // `[forest]` is 8 characters as it is written and one symbol as it is drawn.
    expect(size('x'.repeat(99) + '[forest]')).toBe('5.2cqh')
    expect(size('x'.repeat(100) + '[forest]')).toBe('4.5cqh')
    // The English cards as they are: three conditions are over the 100.
    expect(bonuses.filter(card => render(card).componentInstance.descriptionFontSize === '4.5cqh').map(card => card.id).sort())
      .toEqual([1050, 1051, 1054])
  })

  it('draws a scoring line for every step, at the semicolon of a Chinese sentence as at the one of a Latin keyboard', () => {
    const lines = (vp: string) => {
      const card = render({ ...forestRanger(), VP: vp }).nativeElement as HTMLElement
      // Each line as its parts say it, a number marked with #.
      return [...card.querySelectorAll('.points > .condition')].map(line =>
        [...line.querySelectorAll('.part')].map(part => (part.classList.contains('point') ? '#' : '') + part.textContent.trim()))
    }
    // The English line of the card, as it is.
    expect(lines(forestRanger().VP).length).toBe(3)
    // The same three steps as a Chinese line writes them, with the full-width semicolon and colon:
    // each step is a line of its own, with its words and then its number.
    expect(lines('3只连续的鸟：3[point]；4只连续的鸟：5[point]；5只连续的鸟：8[point]'))
      .toEqual([['3只连续的鸟：', '#3'], ['4只连续的鸟：', '#5'], ['5只连续的鸟：', '#8']])
    // The two semicolons in one line.
    expect(lines('a: 1[point]；b: 2[point]; c: 3[point]').map(line => line[1])).toEqual(['#1', '#2', '#3'])
  })

  it('has every text of the card fitted, and all of them with the card as their column', () => {
    const { wrapper, texts } = fits(forestRanger())
    expect(texts.map(text => text.of)).toEqual(['title', 'description', 'condition', 'condition', 'condition', 'explanation', 'percentage'])
    for (const text of texts) {
      expect(text.fit.fitColumn).withContext(text.of).toBe(wrapper as HTMLElement)
    }
  })

  it('has the condition give way first, then the share of cards, the explanation and the scoring lines; the title never', () => {
    const { texts } = fits(forestRanger())
    expect(texts.map(text => [text.of, text.fit.givesWay])).toEqual([
      ['title', 0], ['description', 1], ['condition', 4], ['condition', 4], ['condition', 4], ['explanation', 3], ['percentage', 2],
    ])
  })

  it('lets no text under 7 px, and the condition not under six tenths of its size either', () => {
    expect(CONDITION_LEAST_SHARE).toBe(0.6)
    for (const card of bonuses) {
      for (const text of fits(card).texts) {
        expect(text.fit.minFontSize).withContext(`${card['Bonus card']}, ${text.of}`).toBe(7)
        expect(text.fit.minFontShare).withContext(`${card['Bonus card']}, ${text.of}`).toBe(text.of === 'description' ? 0.6 : 0)
      }
    }
  })
})
