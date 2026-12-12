import { ChangeDetectorRef, Component, ViewChild, inject, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatAutocompleteModule, MatAutocompleteTrigger } from '@angular/material/autocomplete'
import { MatExpansionModule, MatExpansionPanel } from '@angular/material/expansion'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatSelectModule } from '@angular/material/select'
import { NgxSliderModule } from '@angular-slider/ngx-slider'
import { CountDirective } from './count.directive'
import { CONTROL_NAMES, COUNT_ADDRESSES, COUNT_WINDOW, CountService, LIVE_HOST } from './count.service'

/** A word no page of the site holds, put wherever a visitor's own words can stand. */
const WORD = 'zzyzxq'

// One control of each kind the directive knows, as the site's templates write them.
@Component({
  standalone: false,
  template: `
    <button id="plain" type="button" appCount="filter-reset" (click)="clicks = clicks + 1">Reset {{word}}</button>
    <span id="span" role="button" tabindex="0" appCount="filter-nest" (keydown.enter)="press($event)">{{word}}</span>
    <a id="link" [href]="'https://example.invalid/' + word" [title]="word" appCount="link-source"
      (click)="$event.preventDefault()">{{word}}</a>
    <input id="field" appCount="search-typed" [(ngModel)]="typed">
    @if (!gone) {
      <a id="leaves" href="#" appCount="card-link" (click)="$event.preventDefault(); leave()">{{word}}</a>
    }
    <details><summary id="fold" appCount="related-rulings-fold">{{word}}</summary><p>inside</p></details>
    <div id="stops" (click)="$event.stopPropagation()">
      <span id="inner" appCount="filter-habitats" (click)="$event.stopPropagation()">3</span>
    </div>
    <mat-expansion-panel>
      <mat-expansion-panel-header appCount="filters-opened">
        <input id="in-header" (click)="$event.stopPropagation()">
      </mat-expansion-panel-header>
      <span id="in-panel" appCount="filter-power">in the panel</span>
    </mat-expansion-panel>
    <mat-form-field>
      <mat-select id="many" multiple [(ngModel)]="sets">
        @for (set of ['core', 'european', 'asia']; track set) {
          <mat-option [value]="set" appCount="filter-expansions">{{set}}</mat-option>
        }
      </mat-select>
    </mat-form-field>
    <mat-form-field>
      <input id="bonus" matInput [formControl]="bonus" [matAutocomplete]="auto">
      <mat-autocomplete #auto="matAutocomplete" appCount="bonus-filter">
        @for (card of ['Anatomist', 'Cartographer']; track card) {
          <mat-option [value]="card">{{card}}</mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
    <ngx-slider id="slider" [(value)]="low" [(highValue)]="high" [options]="{ floor: 0, ceil: 6 }" appCount="filter-eggs"></ngx-slider>
  `,
})
class ControlsComponent {
  /** A made-up word in the words and the attributes of the controls: nothing of it may be handed to the count. */
  word = WORD
  clicks = 0
  typed = ''
  sets = ['core']
  bonus = new FormControl('')
  low = 1
  high = 5
  @ViewChild(MatExpansionPanel) panel: MatExpansionPanel
  @ViewChild(MatAutocompleteTrigger) trigger: MatAutocompleteTrigger

  gone = false
  private changes = inject(ChangeDetectorRef)

  // As the filter buttons do it: Enter on the button is a click on it.
  press(event: Event) {
    (event.currentTarget as HTMLElement).click()
  }

  // As a link to a card does it on the rules question page: the click takes the link's own page away.
  leave() {
    this.gone = true
    this.changes.detectChanges()
  }
}

describe('CountDirective', () => {
  let fixture: ComponentFixture<ControlsComponent>
  let used: jasmine.Spy
  let page: HTMLElement

  /** What the service was handed since the last look, call by call. */
  const handed = () => {
    const calls = used.calls.allArgs()
    used.calls.reset()
    return calls
  }
  const element = <T extends HTMLElement = HTMLElement>(selector: string) => page.querySelector<T>(selector)
  /** An option of an open list: Material draws a list outside the element that opens it. */
  const option = (text: string) => Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
    .find(found => found.textContent.trim() === text)
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    used = jasmine.createSpy('used')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatExpansionModule, MatFormFieldModule,
        MatInputModule, MatSelectModule, NgxSliderModule, CountDirective,
      ],
      declarations: [ControlsComponent],
      providers: [{ provide: CountService, useValue: { used } }],
    })
    fixture = TestBed.createComponent(ControlsComponent)
    page = fixture.nativeElement
    document.body.appendChild(page)
    await settle()
  })

  afterEach(() => {
    fixture.destroy()
    page.remove()
  })

  it('hands the service nothing while the page is drawn, and nothing for a value the page sets itself', async () => {
    expect(handed()).toEqual([])

    const component = fixture.componentInstance
    component.typed = `${WORD} heron`
    component.sets = ['core', 'asia']
    component.bonus.setValue('Anatomist')
    component.low = 2
    component.high = 4
    await settle()

    expect(element<HTMLInputElement>('#field').value).toBe(`${WORD} heron`)
    expect(handed()).toEqual([])
  })

  // What takes a control away at its click listens on the control too, and a listener of an
  // element that is gone is not called: the directive's has to be the first.
  it('hears a click before anything else on the element does: a control that takes itself away at the click is counted', () => {
    expect(element('#leaves')).not.toBeNull()

    element('#leaves').click()

    expect(element('#leaves')).toBeNull()
    expect(handed()).toEqual([['card-link']])
  })

  it('hands over the name of a button, a link or a fold\'s line at a click on it, and nothing else of it', () => {
    element('#plain').click()
    expect(handed()).toEqual([['filter-reset']])
    expect(fixture.componentInstance.clicks).toBe(1)

    element('#link').click()
    expect(handed()).toEqual([['link-source']])

    element('#fold').click()
    expect(handed()).toEqual([['related-rulings-fold']])
  })

  it('hands the name over at every click: once for a page load is the service\'s to keep', () => {
    for (let press = 0; press < 3; press++)
      element('#plain').click()

    expect(handed()).toEqual([['filter-reset'], ['filter-reset'], ['filter-reset']])
  })

  it('hears a key that the site\'s own handler turns into a click, and no other key', () => {
    element('#span').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(handed()).toEqual([['filter-nest']])

    element('#span').dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
    element('#span').dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }))
    element('#span').dispatchEvent(new FocusEvent('focus'))
    element('#span').dispatchEvent(new MouseEvent('mouseenter'))
    expect(handed()).toEqual([])
  })

  it('hears a click on a control whose own handler lets the click go no further', () => {
    element('#inner').click()

    expect(handed()).toEqual([['filter-habitats']])
  })

  it('counts a text field when something is typed into it, and not when it is clicked or left', () => {
    const field = element<HTMLInputElement>('#field')
    field.click()
    field.dispatchEvent(new FocusEvent('focus'))
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    field.dispatchEvent(new FocusEvent('blur'))
    expect(handed()).toEqual([])

    field.value = WORD
    field.dispatchEvent(new InputEvent('input', { bubbles: true, data: WORD }))
    // The name, and nothing of what was typed.
    expect(handed()).toEqual([['search-typed']])
  })

  it('counts the header of a panel when the panel is opened, by a click or a key, and not when it is closed', async () => {
    const header = element('mat-expansion-panel-header')
    header.click()
    await settle()
    expect(fixture.componentInstance.panel.expanded).toBeTrue()
    expect(handed()).toEqual([['filters-opened']])

    header.click()
    await settle()
    expect(fixture.componentInstance.panel.expanded).toBeFalse()
    expect(handed()).toEqual([])

    header.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true } as KeyboardEventInit))
    await settle()
    expect(fixture.componentInstance.panel.expanded).toBeTrue()
    expect(handed()).toEqual([['filters-opened']])
  })

  it('counts nothing for a click on a field in the header that keeps its clicks, and a control in the panel by its own name', async () => {
    element('#in-header').click()
    await settle()
    expect(fixture.componentInstance.panel.expanded).toBeFalse()
    expect(handed()).toEqual([])

    element('#in-panel').click()
    expect(handed()).toEqual([['filter-power']])
  })

  it('counts an option of a list when the visitor picks it or takes it away, by the list\'s one name', async () => {
    element('#many .mat-mdc-select-trigger').click()
    await settle()
    expect(handed()).toEqual([])

    option('asia').click()
    await settle()
    expect(fixture.componentInstance.sets).toEqual(['core', 'asia'])
    expect(handed()).toEqual([['filter-expansions']])

    option('core').click()
    await settle()
    expect(fixture.componentInstance.sets).toEqual(['asia'])
    expect(handed()).toEqual([['filter-expansions']])
  })

  it('counts an autocomplete when the visitor picks one of its options, and not what is typed into its field', async () => {
    const field = element<HTMLInputElement>('#bonus')
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    field.value = 'a'
    field.dispatchEvent(new InputEvent('input', { bubbles: true }))
    fixture.componentInstance.trigger.openPanel()
    await settle()
    expect(handed()).toEqual([])

    option('Cartographer').click()
    await settle()
    expect(fixture.componentInstance.bonus.value).toBe('Cartographer')
    expect(handed()).toEqual([['bonus-filter']])
  })

  it('counts a slider when the visitor moves a handle to another value, and not for a key that moves nothing', async () => {
    const handle = element('#slider .ngx-slider-pointer-min')
    handle.dispatchEvent(new FocusEvent('focus'))
    // A key that is no arrow, and Tab let go on the handle: the slider's "end of a change", which is no change.
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', keyCode: 9, bubbles: true } as KeyboardEventInit))
    handle.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', keyCode: 9, bubbles: true } as KeyboardEventInit))
    await settle()
    expect(handed()).toEqual([])

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', keyCode: 39, bubbles: true } as KeyboardEventInit))
    handle.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', keyCode: 39, bubbles: true } as KeyboardEventInit))
    await settle()
    expect(fixture.componentInstance.low).toBe(2)
    // The name, and not the value the handle was moved to.
    expect(handed()).toEqual([['filter-eggs']])
  })

  it('hands over a name of the service\'s list and nothing else, whatever the control holds', async () => {
    element('#plain').click()
    element('#span').click()
    element('#link').click()
    element('#fold').click()
    element<HTMLInputElement>('#field').dispatchEvent(new InputEvent('input', { bubbles: true, data: WORD }))
    element('mat-expansion-panel-header').click()
    await settle()

    const calls = handed()
    expect(calls.length).toBe(6)
    for (const call of calls) {
      expect(call.length).toBe(1)
      expect(CONTROL_NAMES as readonly string[]).toContain(call[0])
    }
    expect(JSON.stringify(calls)).not.toContain(WORD)
  })

  it('listens no longer once its control is gone', () => {
    const [button, field] = [element('#plain'), element<HTMLInputElement>('#field')]
    fixture.destroy()

    button.click()
    field.dispatchEvent(new InputEvent('input', { bubbles: true }))

    expect(handed()).toEqual([])
  })
})

// The directive with the service itself, as the site has the two: a template that writes a string
// which is no name of the list sends nothing, and a name is sent once.
describe('CountDirective, with the service', () => {
  @Component({
    standalone: false,
    template: `
      <button id="named" type="button" appCount="filter-nest">nest</button>
      <button id="other" type="button" appCount="${WORD}">no name</button>
      <button id="numbered" type="button" appCount="card-opened-bird-182">a card's number</button>
    `,
  })
  class NamedComponent {}

  it('sends the name of the list once for all its clicks, and nothing for a string that is no name', () => {
    const sent: string[] = []
    const window = {
      location: { hostname: LIVE_HOST, origin: `https://${LIVE_HOST}` },
      document: { referrer: '', visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} },
      navigator: { webdriver: false },
      performance: { now: () => 1000 },
      setTimeout: () => 0,
      fetch: (url: string) => {
        sent.push(url)
        return Promise.resolve(new Response(null))
      },
    } as unknown as Window
    Object.defineProperty(window, 'parent', { value: window })
    TestBed.configureTestingModule({
      imports: [CountDirective],
      declarations: [NamedComponent],
      providers: [
        { provide: COUNT_WINDOW, useValue: window },
        {
          provide: COUNT_ADDRESSES,
          useValue: { visits: 'https://visits.count.invalid/count', views: 'https://views.count.invalid/count' },
        },
      ],
    })
    const fixture = TestBed.createComponent(NamedComponent)
    fixture.detectChanges()
    TestBed.inject(CountService).visit('list')
    const press = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(id).click()

    press('#other')
    press('#numbered')
    for (let times = 0; times < 5; times++)
      press('#named')
    press('#other')

    expect(sent).toEqual([
      'https://visits.count.invalid/count?p=%2F',
      'https://views.count.invalid/count?p=wingsearch-view-list&e=true',
      'https://visits.count.invalid/count?p=filter-nest&e=true',
    ])
    fixture.destroy()
  })
})

// A control that has a family says beside its name which one of the site's own things it stands
// for (`countOf`), as the template has it from the site's data. The directive hands both over.
describe('CountDirective, with a member of a family', () => {
  @Component({
    standalone: false,
    template: `
      <span id="food" role="button" appCount="filter-food" [countOf]="food()">{{word}}</span>
      <span id="kind" role="button" appCount="filter-card-kinds" countOf="birds">7</span>
      <span id="none" role="button" appCount="filter-nest">no member</span>
      <mat-form-field>
        <mat-select id="sets" multiple [(ngModel)]="sets">
          @for (set of ['core', 'european', 'asia']; track set) {
            <mat-option [value]="set" appCount="filter-expansions" [countOf]="set">{{set}}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field>
        <input id="bonus" matInput [formControl]="bonus" [matAutocomplete]="auto">
        <mat-autocomplete #auto="matAutocomplete" appCount="bonus-filter">
          @for (card of cards; track card.id) {
            <mat-option [value]="card.id" appCount="bonus-filter" [countOf]="card.id">{{card.name}}</mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>
    `,
  })
  class MembersComponent {
    word = WORD
    food = signal('fish')
    sets = ['core']
    bonus = new FormControl('')
    cards = [{ id: 1000, name: 'Anatomist' }, { id: 1004, name: 'Cartographer' }]
    @ViewChild(MatAutocompleteTrigger) trigger: MatAutocompleteTrigger
  }

  let fixture: ComponentFixture<MembersComponent>
  let used: jasmine.Spy
  let page: HTMLElement
  const handed = () => {
    const calls = used.calls.allArgs()
    used.calls.reset()
    return calls
  }
  const option = (text: string) => Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
    .find(found => found.textContent.trim() === text)
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(async () => {
    used = jasmine.createSpy('used')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatFormFieldModule, MatInputModule, MatSelectModule,
        CountDirective,
      ],
      declarations: [MembersComponent],
      providers: [{ provide: CountService, useValue: { used } }],
    })
    fixture = TestBed.createComponent(MembersComponent)
    page = fixture.nativeElement
    document.body.appendChild(page)
    await settle()
  })

  afterEach(() => {
    fixture.destroy()
    page.remove()
  })

  it('hands over the control\'s name and the value the template has for it, and the name alone where the template has none', () => {
    page.querySelector<HTMLElement>('#food').click()
    expect(handed()).toEqual([['filter-food', 'fish']])

    page.querySelector<HTMLElement>('#kind').click()
    expect(handed()).toEqual([['filter-card-kinds', 'birds']])

    page.querySelector<HTMLElement>('#none').click()
    expect(handed()).toEqual([['filter-nest']])
  })

  it('hands over the value as it is at the press, and nothing of what the control shows', async () => {
    fixture.componentInstance.food.set('seed')
    await settle()
    expect(handed()).toEqual([])

    page.querySelector<HTMLElement>('#food').click()

    const calls = handed()
    expect(calls).toEqual([['filter-food', 'seed']])
    expect(JSON.stringify(calls)).not.toContain(WORD)
  })

  it('hands over the option a visitor picks in a list, by the option\'s own value', async () => {
    page.querySelector<HTMLElement>('#sets .mat-mdc-select-trigger').click()
    await settle()
    expect(handed()).toEqual([])

    option('asia').click()
    await settle()
    expect(handed()).toEqual([['filter-expansions', 'asia']])

    option('core').click()
    await settle()
    expect(handed()).toEqual([['filter-expansions', 'core']])
  })

  it('hands over the bonus card a visitor picks by the card\'s number, and nothing of what is typed into the field', async () => {
    const field = page.querySelector<HTMLInputElement>('#bonus')
    field.focus()
    field.value = WORD
    field.dispatchEvent(new InputEvent('input', { bubbles: true, data: WORD }))
    fixture.componentInstance.trigger.openPanel()
    await settle()
    expect(handed()).toEqual([])

    option('Cartographer').click()
    await settle()

    // The list says that a card was picked, and the option says which.
    const calls = handed()
    expect(calls.length).toBe(2)
    expect(calls).toContain(['bonus-filter'])
    expect(calls).toContain(['bonus-filter', 1004])
    expect(JSON.stringify(calls)).not.toContain(WORD)
  })
})

// The directive with the service itself: the control's name, then the member's, each once, and
// nothing for a value the site's data does not have.
describe('CountDirective, with the service and a member', () => {
  @Component({
    standalone: false,
    template: `
      <span id="fish" role="button" appCount="filter-food" countOf="fish">fish</span>
      <span id="seed" role="button" appCount="filter-food" countOf="seed">seed</span>
      <span id="word" role="button" appCount="filter-food" countOf="${WORD}">no food</span>
      <span id="nest" role="button" appCount="filter-food" countOf="platform">a nest, with the foods</span>
      <span id="slider" role="button" appCount="filter-eggs" countOf="3">a value</span>
      <span id="card" role="button" appCount="card-opened-bird" [countOf]="182">a card's number</span>
    `,
  })
  class SentComponent {}

  it('sends the control\'s name and the member\'s once each, and the control\'s name alone for a value that is no member', () => {
    const sent: string[] = []
    const later: (() => void)[] = []
    const window = {
      location: { hostname: LIVE_HOST, origin: `https://${LIVE_HOST}` },
      document: { referrer: '', visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} },
      navigator: { webdriver: false },
      performance: { now: () => 1000 + sent.length * 2000 },
      setTimeout: (run: () => void) => later.push(run),
      fetch: (url: string) => {
        sent.push(new URL(url).searchParams.get('p'))
        return Promise.resolve(new Response(null))
      },
    } as unknown as Window
    Object.defineProperty(window, 'parent', { value: window })
    TestBed.configureTestingModule({
      imports: [CountDirective],
      declarations: [SentComponent],
      providers: [
        { provide: COUNT_WINDOW, useValue: window },
        { provide: COUNT_ADDRESSES, useValue: { visits: 'https://visits.count.invalid/count', views: '' } },
      ],
    })
    const fixture = TestBed.createComponent(SentComponent)
    fixture.detectChanges()
    TestBed.inject(CountService).visit('list')
    const press = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(id).click()

    for (const id of ['#word', '#nest', '#fish', '#fish', '#seed', '#fish', '#word', '#slider', '#card', '#card'])
      press(id)

    // A control's name leaves at its press, and which one it was in a task after it.
    expect(sent).toEqual(['/', 'filter-food', 'filter-eggs', 'card-opened-bird'])
    while (later.length)
      later.shift()()
    expect(sent).toEqual(['/', 'filter-food', 'filter-eggs', 'card-opened-bird', 'filter-food-fish', 'filter-food-seed'])
    fixture.destroy()
  })
})

// The links of the footer and the links to a source say which link it was by a fixed word that is
// written beside the name in the template (count-families.ts, `FOOTER_LINKS` and `SOURCE_KINDS`).
// A link that is added later without such a word, or with a word the code does not have, is still
// counted: by the fixed name alone, and never by a word of its own.
describe('CountDirective, with the service and a link that has no word of the code', () => {
  @Component({
    standalone: false,
    template: `
      <a id="plain" appCount="link-footer" href="https://example.org/${WORD}">a link that was added without a word</a>
      <a id="worded" appCount="link-footer" countOf="${WORD}" href="https://example.org/">a link with a word the code does not have</a>
      <a id="titled" appCount="link-footer" countOf="Jost" href="https://example.org/">a word written as the page shows it</a>
      <a id="author" appCount="link-footer" countOf="author" href="https://example.org/">a link with its word</a>
      <a id="source" appCount="link-source" href="https://example.org/${WORD}">a source that was added without a word</a>
      <a id="other" appCount="link-source" countOf="author" href="https://example.org/">a source with the word of another family</a>
      <a id="scan" appCount="link-source" countOf="scan" href="https://example.org/">a source with its word</a>
    `,
  })
  class LinksComponent {}

  /** The service with a stand-in browser that writes down the names it sends, and the links, kept from being followed. */
  function links() {
    const sent: string[] = []
    const later: (() => void)[] = []
    const window = {
      location: { hostname: LIVE_HOST, origin: `https://${LIVE_HOST}` },
      document: { referrer: '', visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} },
      navigator: { webdriver: false },
      performance: { now: () => 1000 + sent.length * 2000 },
      setTimeout: (run: () => void) => later.push(run),
      fetch: (url: string) => {
        sent.push(new URL(url).searchParams.get('p'))
        return Promise.resolve(new Response(null))
      },
    } as unknown as Window
    Object.defineProperty(window, 'parent', { value: window })
    TestBed.configureTestingModule({
      imports: [CountDirective],
      declarations: [LinksComponent],
      providers: [
        { provide: COUNT_WINDOW, useValue: window },
        { provide: COUNT_ADDRESSES, useValue: { visits: 'https://visits.count.invalid/count', views: '' } },
      ],
    })
    const fixture = TestBed.createComponent(LinksComponent)
    fixture.detectChanges()
    const page = fixture.nativeElement as HTMLElement
    page.addEventListener('click', event => event.preventDefault())
    TestBed.inject(CountService).visit('list')
    const press = (id: string) => page.querySelector<HTMLElement>(id).click()
    const rest = () => {
      while (later.length)
        later.shift()()
    }
    return { sent, press, rest, fixture }
  }

  it('sends the fixed name alone for a link without a word, and for a word the code does not have', () => {
    const { sent, press, rest, fixture } = links()

    for (const id of ['#plain', '#worded', '#titled', '#plain'])
      press(id)
    rest()
    expect(sent).toEqual(['/', 'link-footer'])

    for (const id of ['#source', '#other'])
      press(id)
    rest()
    expect(sent).toEqual(['/', 'link-footer', 'link-source'])
    // No word of the link, of its address or of what was written beside the name is in what was sent.
    expect(sent.join(' ')).not.toContain(WORD)
    fixture.destroy()
  })

  it('sends which link it was after the fixed name where the link has a word of the code, once, also after links without one', () => {
    const { sent, press, rest, fixture } = links()

    for (const id of ['#plain', '#author', '#worded', '#author', '#source', '#scan', '#scan'])
      press(id)
    rest()

    expect(sent).toEqual(['/', 'link-footer', 'link-source', 'link-footer-author', 'link-source-scan'])
    fixture.destroy()
  })
})
