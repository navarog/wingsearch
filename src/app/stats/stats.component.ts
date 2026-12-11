import { Component, Input, Output, EventEmitter, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { DisplayedStats, AppState } from '../store/app.interfaces'
import { Store } from '@ngrx/store'
import { TranslatePipe } from '../translate.pipe'
import { enterOnce, stateLine } from '../search/three-states'

// Two of these can be on a page in turn (in the panel's header, or in the panel on a phone): the
// lines that describe a habitat's count are named apart.
let drawn = 0

@Component({
  standalone: false,
  selector: 'app-stats',
  templateUrl: './stats.component.html',
  styleUrls: ['./stats.component.scss']
})
export class StatsComponent {

  @Input()
  mobile: boolean

  @Input()
  statsControls: {
    habitat: { forest: number, grassland: number, wetland: number }
    birds: boolean,
    bonuses: boolean,
    hummingbirds: boolean,
    rulings: boolean
  }

  @Output()
  statsChange = new EventEmitter()

  stats$: Observable<DisplayedStats>

  private translate = inject(TranslatePipe)
  private lines = `habitat-state-${drawn++}-`

  constructor() {
    const store = inject<Store<{
    app: AppState;
}>>(Store)

    this.stats$ = store.select(({ app }) => app.displayedStats)
  }

  toggleHabitat(habitat: 'forest' | 'grassland' | 'wetland', event: MouseEvent) {
    event.stopPropagation()

    const newStats = {
      ...this.statsControls,
      habitat: {
        ...this.statsControls.habitat,
        [habitat]: (this.statsControls.habitat[habitat] + 1) % 3
      }
    }

    this.statsChange.emit(newStats)
  }

  toggleCards(cards: 'birds' | 'bonuses' | 'hummingbirds', event: MouseEvent) {
    event.stopPropagation()

    const newStats = {
      ...this.statsControls,
      habitat: {
        ...this.statsControls.habitat,
      },
      [cards]: !this.statsControls[cards]
    }

    this.statsChange.emit(newStats)
  }

  words(text: string): string {
    return this.translate.transform(text)
  }

  /**
   * The name of a habitat's count while its birds are left out: "forest birds excluded", as a food
   * that is left out is "fish excluded", and as a press that leads there is told. The number is not
   * in it: the list has none of those birds then, and "0 forest birds excluded" says that no forest
   * bird is left out. In its two other states the count has no name of its own: it is named by what
   * it holds, its number and its picture's name.
   */
  excluded(name: string, state: number): string | null {
    return state === 2 ? this.translate.transform('{food} excluded', { food: this.translate.transform(name) }) : null
  }

  /** The line that describes a habitat's count in a state (search/three-states.ts), and the id of its element. */
  line(state: number): string {
    return stateLine(state)
  }

  lineId(state: number): string {
    return this.lines + state
  }

  once(event: Event) {
    enterOnce(event)
  }
}
