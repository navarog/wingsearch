import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MatTooltip, MatTooltipModule } from '@angular/material/tooltip'
import { By } from '@angular/platform-browser'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { AnalyticsEventDirective } from '../analytics-event.directive'
import { AnalyticsService } from '../analytics.service'
import { THREE_STATES } from '../search/three-states'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { StatsComponent } from './stats.component'

// The counts of the list: three kinds of card and three habitats. Each is a button that the
// keyboard reaches and Space and Enter press, named by its count and its picture, and it says in
// words whether it is pressed. A habitat has three states, and says the third in its name and each
// of them in a line that describes it.

type Controls = StatsComponent['statsControls']

const EVERYTHING: Controls = {
  habitat: { forest: 0, grassland: 0, wetland: 0 }, birds: true, bonuses: true, hummingbirds: true, rulings: false,
}
const COUNTS = {
  birdCards: 707, hummingbirdCards: 40, bonusCards: 61, rulingCards: 0, fanArtCards: 255,
  habitat: { forest: 403, grassland: 322, wetland: 318 },
}

/**
 * The page around the counts: it keeps the state, as the search form does, and writes down every
 * click and every key that reaches what is around the counts. The counts are drawn twice, so that
 * the lines of the one set and of the other can be told apart.
 */
@Component({
  standalone: false,
  template: `
    <div class="around" (click)="reached.push('click')" (keydown)="reached.push($event.key)">
      <app-stats [statsControls]="controls" (statsChange)="changes.push($event); controls = $event"></app-stats>
      <app-stats [statsControls]="controls"></app-stats>
    </div>`,
})
class PageComponent {
  controls = EVERYTHING
  changes: Controls[] = []
  reached: string[] = []
}

describe('StatsComponent', () => {
  let fixture: ComponentFixture<PageComponent>
  let sendEvent: jasmine.Spy

  const rows = (translated: Record<string, string>) =>
    Object.fromEntries(Object.entries(translated).map(([text, Translated]) => [text, { Translated }]))
  const state = (language: string, translated: Record<string, string> = {}) =>
    ({ app: { language, translatedContent: rows(translated), displayedStats: COUNTS } })
  const speak = (translated: Record<string, string>) => {
    TestBed.inject(MockStore).setState(state('de', translated))
    fixture.detectChanges()
  }

  const page = () => fixture.componentInstance
  /** The counts, and the second set of them on the same page. */
  const stats = (which = 0) => fixture.nativeElement.querySelectorAll('app-stats')[which] as HTMLElement
  const buttons = (which = 0) => [...stats(which).querySelectorAll('.stats-entry')] as HTMLButtonElement[]
  /** What a screen reader says for a count: its label where it has one, and else its number and its picture's name. */
  const name = (button: HTMLElement) => button.getAttribute('aria-label')
    ?? `${button.textContent.trim()} ${button.querySelector('img').getAttribute('alt')}`
  const names = (which = 0) => buttons(which).map(name)
  const named = (wanted: string, which = 0) => buttons(which).find(button => name(button) === wanted)
  const pressed = (which = 0) => buttons(which).filter(button => button.getAttribute('aria-pressed') === 'true').map(name)
  /** The line a count is described by. */
  const described = (button: HTMLElement) => document.getElementById(button.getAttribute('aria-describedby'))
  const says = (element: Element) => [element.getAttribute('lang'), element.getAttribute('dir')]
  const click = (wanted: string) => {
    named(wanted).click()
    fixture.detectChanges()
  }
  const key = (target: HTMLElement, pressedKey: 'Enter' | ' ', init: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { key: pressedKey, cancelable: true, bubbles: true, ...init })
    target.dispatchEvent(event)
    fixture.detectChanges()
    return event
  }
  const tip = (button: HTMLElement) =>
    fixture.debugElement.queryAll(By.css('.stats-entry')).find(each => each.nativeElement === button).injector.get(MatTooltip)

  beforeEach(() => {
    sendEvent = jasmine.createSpy('sendEvent')
    TestBed.configureTestingModule({
      imports: [MatTooltipModule],
      declarations: [StatsComponent, PageComponent, AnalyticsEventDirective, ...WORDS],
      providers: [
        provideMockStore({ initialState: state('en') }),
        TranslatePipe,
        { provide: AnalyticsService, useValue: { sendEvent } },
      ],
    })
    fixture = TestBed.createComponent(PageComponent)
    fixture.detectChanges()
  })

  it('draws six buttons, each named by its count and what it counts', () => {
    expect(names()).toEqual([
      '61 bonus cards', '40 hummingbirds', '707 birds', '403 forest birds', '322 grassland birds', '318 wetland birds',
    ])
    for (const button of buttons()) {
      expect(button.tagName).withContext(name(button)).toBe('BUTTON')
      // Not a button that sends a form, and nothing takes it out of the Tab order.
      expect(button.type).withContext(name(button)).toBe('button')
      expect(button.hasAttribute('tabindex')).withContext(name(button)).toBe(false)
      expect(button.disabled).withContext(name(button)).toBe(false)
    }
  })

  it('says of a kind of card whether it is in the list: pressed while it is', () => {
    expect(pressed()).toEqual(['61 bonus cards', '40 hummingbirds', '707 birds'])

    click('40 hummingbirds')

    expect(page().changes).toEqual([{ ...EVERYTHING, hummingbirds: false }])
    expect(pressed()).toEqual(['61 bonus cards', '707 birds'])
    expect(named('40 hummingbirds').classList.contains('inactive')).toBe(true)

    click('40 hummingbirds')
    expect(pressed()).toEqual(['61 bonus cards', '40 hummingbirds', '707 birds'])
  })

  // While a habitat's birds are left out the list has none of them, and its count is 0: "0 forest
  // birds excluded" would say that no forest bird is left out. The name leaves the number out, and
  // is then what a press that leads there is told.
  it('names a habitat whose birds are left out by what is left out, without its count', () => {
    click('403 forest birds')
    click('403 forest birds')

    expect(names()).toEqual([
      '61 bonus cards', '40 hummingbirds', '707 birds', 'forest birds excluded', '322 grassland birds', '318 wetland birds',
    ])
    expect(named('forest birds excluded').getAttribute('aria-label')).not.toMatch(/\d/)
    // The number is still what the button shows.
    expect(named('forest birds excluded').textContent.trim()).toBe('403')
  })

  it('describes a kind of card by what the next press does, which is its tooltip', () => {
    expect(tip(named('707 birds')).message).toBe('Filter out all birds')
    click('707 birds')
    expect(tip(named('707 birds')).message).toBe('Count in all birds')
  })

  it('takes a habitat through its three states, and says each: not pressed, pressed, pressed and "excluded"', () => {
    const forest = named('403 forest birds')
    expect(forest.getAttribute('aria-pressed')).toBe('false')
    expect(forest.hasAttribute('aria-label')).toBe(false)
    expect(described(forest).textContent).toBe(THREE_STATES[0])

    forest.click()
    fixture.detectChanges()
    expect(page().controls.habitat).toEqual({ forest: 1, grassland: 0, wetland: 0 })
    expect(forest.getAttribute('aria-pressed')).toBe('true')
    expect(forest.hasAttribute('aria-label')).toBe(false)
    expect(described(forest).textContent).toBe(THREE_STATES[1])

    forest.click()
    fixture.detectChanges()
    expect(page().controls.habitat).toEqual({ forest: 2, grassland: 0, wetland: 0 })
    expect(forest.getAttribute('aria-pressed')).toBe('true')
    expect(forest.getAttribute('aria-label')).toBe('forest birds excluded')
    expect(forest.classList.contains('exclude')).toBe(true)
    expect(described(forest).textContent).toBe(THREE_STATES[2])

    forest.click()
    fixture.detectChanges()
    expect(page().controls.habitat).toEqual({ forest: 0, grassland: 0, wetland: 0 })
    expect(forest.getAttribute('aria-pressed')).toBe('false')
    expect(forest.hasAttribute('aria-label')).toBe(false)
    expect(described(forest).textContent).toBe(THREE_STATES[0])
    // The two others were not touched.
    expect(names().slice(3)).toEqual(['403 forest birds', '322 grassland birds', '318 wetland birds'])
  })

  it('has a line for each state that says the state and what the next press does, and no two alike', () => {
    expect(new Set(THREE_STATES).size).toBe(3)
    for (const line of THREE_STATES)
      expect(line).toMatch(/^[^.]+\. Press to [^.]+\.$/)
    const lines = [...stats().querySelectorAll('span[hidden]')]
    expect(lines.map(line => line.textContent)).toEqual([...THREE_STATES])
    // Not drawn, and not read by themselves: a button names the one of its state.
    for (const line of lines)
      expect(getComputedStyle(line).display).toBe('none')
  })

  it('names the lines of two sets of counts on one page apart', () => {
    const ids = [...fixture.nativeElement.querySelectorAll('span[hidden]')].map(line => line.id)
    expect(ids.length).toBe(6)
    expect(new Set(ids).size).toBe(6)
    for (const which of [0, 1])
      for (const button of buttons(which).slice(3))
        expect(stats(which).contains(described(button))).withContext(name(button)).toBe(true)
  })

  it('names the three habitats as a group, by what they filter', () => {
    const group = stats().querySelector('[role="group"]')
    expect(group.getAttribute('aria-label')).toBe('Filter birds that can live in a specific habitat')
    expect([...group.querySelectorAll('button')].map(name)).toEqual(['403 forest birds', '322 grassland birds', '318 wetland birds'])
  })

  it('keeps a click on a count from what is around it: a press on a count is the count\'s alone', () => {
    click('61 bonus cards')
    click('403 forest birds')

    expect(page().changes.length).toBe(2)
    expect(page().reached).toEqual([])
  })

  // A browser clicks a button at Enter when the key goes down and again at every repeat of a key
  // that is held, and at Space when the key is let go. Nothing here cancels the first: the click is
  // the browser's.
  it('leaves Enter and Space to press the button, and cancels the repeats of an Enter that is held', () => {
    const birds = named('707 birds')

    expect(key(birds, 'Enter').defaultPrevented).toBe(false)
    expect(key(birds, ' ').defaultPrevented).toBe(false)
    expect(key(birds, 'Enter', { repeat: true }).defaultPrevented).toBe(true)
    expect(key(named('403 forest birds'), 'Enter', { repeat: true }).defaultPrevented).toBe(true)
    // The keys themselves go on to what is around the counts, where nothing acts on them.
    expect(page().reached).toEqual(['Enter', ' ', 'Enter', 'Enter'])
  })

  it('tells Analytics what a click on a count always told it', () => {
    click('707 birds')
    click('318 wetland birds')

    expect(sendEvent.calls.allArgs().map(([event, parameters]) => `${event}/${parameters.event_label}`))
      .toEqual(['Toggle birds/', 'Toggle habitat/wetland'])
  })

  describe('in another language', () => {
    it('names a count in the language where it has the words, and says that the name is English where not', () => {
      speak({ 'forest birds': 'Waldvögel', birds: 'Vögel' })

      expect(names()).toEqual([
        '61 bonus cards', '40 hummingbirds', '707 Vögel', '403 Waldvögel', '322 grassland birds', '318 wetland birds',
      ])
      expect(says(named('707 Vögel').querySelector('img'))).toEqual([null, null])
      expect(says(named('403 Waldvögel').querySelector('img'))).toEqual([null, null])
      expect(says(named('61 bonus cards').querySelector('img'))).toEqual(['en', 'ltr'])
      expect(says(named('322 grassland birds').querySelector('img'))).toEqual(['en', 'ltr'])
    })

    it('says "excluded" in the language\'s own sentence, with the habitat\'s name in it', () => {
      speak({ 'forest birds': 'Waldvögel', '{food} excluded': '{food} ausgeschlossen' })
      click('403 Waldvögel')
      click('403 Waldvögel')

      expect(named('Waldvögel ausgeschlossen').getAttribute('aria-pressed')).toBe('true')
    })

    it('names the group in the language', () => {
      speak({ 'Filter birds that can live in a specific habitat': 'Vögel nach Lebensraum' })

      expect(stats().querySelector('[role="group"]').getAttribute('aria-label')).toBe('Vögel nach Lebensraum')
    })

    it('says that the lines of the three states are English, which they are in every language', () => {
      speak({ 'forest birds': 'Waldvögel' })

      const lines = [...stats().querySelectorAll('span[hidden]')]
      expect(lines.map(line => line.textContent)).toEqual([...THREE_STATES])
      for (const line of lines)
        expect(says(line)).toEqual(['en', 'ltr'])
    })
  })

  it('marks nothing as English on the English site', () => {
    expect(fixture.nativeElement.querySelectorAll('[lang], [dir]').length).toBe(0)
  })
})
