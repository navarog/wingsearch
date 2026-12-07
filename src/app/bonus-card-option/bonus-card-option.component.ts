import { Component, Input } from '@angular/core'
import { BonusCard, englishOnly } from '../store/app.interfaces'

@Component({
  standalone: false,
  selector: 'app-bonus-card-option',
  templateUrl: './bonus-card-option.component.html',
  styleUrls: ['./bonus-card-option.component.scss']
})
export class BonusCardOptionComponent {

  @Input()
  card: BonusCard

  /** Whether a text of the card is the English one, because the language's file has none for it. */
  readonly englishOnly = englishOnly

  constructor() { }

  getPointConditions(): { value: string, point: boolean }[][] {
    return this.card.VP ? this.card.VP.split(';').reduce((acc, condition) => {
      const match = condition.match(/[0-9]+\[point\]/)

      if (!match)
        return acc
      if (!match.index)
        return [...acc, [{ value: match[0], point: true }, { value: condition.slice(match[0].length) + ' ', point: false }]]
      else
        return [...acc, [{ value: condition.slice(0, match.index), point: false }, { value: match[0], point: true }]]
    }, []).slice(0, 1) : []
  }
}
