import { Component, Input, inject } from '@angular/core'
import { BonusCard, englishOnly } from '../store/app.interfaces'
import { MatDialog } from '@angular/material/dialog'
import { TranslatePipe } from '../translate.pipe'
import { STEP_END } from './step-end'

/** See `conditionLeastShare`. */
export const CONDITION_LEAST_SHARE = 0.6

@Component({
  standalone: false,
  selector: 'app-bonus-card',
  templateUrl: './bonus-card.component.html',
  styleUrls: ['./bonus-card.component.scss']
})
export class BonusCardComponent {
  dialog = inject(MatDialog)
  private translate = inject(TranslatePipe)

  @Input()
  card: BonusCard

  readonly englishOnly = englishOnly

  /** The words after the card's share of the birds, "(25% of cards)", in the site's language. */
  get ofCards(): string {
    return this.translate.transform('of cards')
  }

  get ofCardsInEnglish(): boolean {
    return this.translate.inEnglish('of cards')
  }

  getPointConditions(): { value: string, point: boolean }[][] {
    return this.card.VP ? this.card.VP.split(STEP_END).reduce((acc, condition) => {
      const match = condition.match(/[0-9]+\[point\]/)

      if (!match)
        return [...acc, [{ value: condition, point: false }]]
      if (!match.index)
        return [...acc, [{ value: match[0], point: true }, { value: condition.slice(match[0].length), point: false }]]
      else
        return [...acc, [{ value: condition.slice(0, match.index), point: false }, { value: match[0], point: true }]]
    }, []) : []
  }

  // Same URL the bird card's `<img src>` uses, so the two share one download and one cache
  // entry. Kept out of the stylesheet on purpose -- see bonus-card.component.scss.
  get expansionIndicator(): string {
    return `url(assets/icons/png/expansion-indicators/${this.card.Set}.webp)`
  }

  /**
   * The least size of the condition, as a share of the size the stylesheet asks for.
   */
  readonly conditionLeastShare = CONDITION_LEAST_SHARE

  // The condition's size before it is fitted to the card: two buckets, by its length. `cqh` is 1% of
  // the card's height, which is what the old `cardHeight * 0.052` measured -- the same number,
  // without the JS. The fit only makes it smaller, and only on a card that cannot hold its texts.
  get descriptionFontSize(): string {
    const charCount = this.card.Condition.replace(/\[.*?\]/g, '1').length
    return charCount <= 100 ? '5.2cqh' : '4.5cqh'
  }
}
