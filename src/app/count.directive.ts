import { Directive, ElementRef, Input, NgZone, OnDestroy, OnInit, inject } from '@angular/core'
import { MatAutocomplete } from '@angular/material/autocomplete'
import { MatOption } from '@angular/material/core'
import { MatExpansionPanelHeader } from '@angular/material/expansion'
import { MatSelect } from '@angular/material/select'
import { SliderComponent } from '@angular-slider/ngx-slider'
import { Subscription } from 'rxjs'
import { CountSearch } from './count-search'
import { ControlName, CountService } from './count.service'

/**
 * Tells the count without cookies that a visitor used the control it stands on:
 *
 *     <span appCount="filter-nest" …>
 *
 * The value is a name of the service's list of controls (`CONTROL_NAMES`), and the service sends
 * nothing for any other string. Where the control has a family (count-families.ts), the template
 * says beside it which one of the site's own things the control stands for, as the data has it:
 *
 *     <span appCount="filter-nest" [countOf]="button.nest" …>
 *
 * The service looks that value up in the site's own list and sends nothing for one the list does
 * not have. The directive hands over the name and that value and nothing else: nothing of the
 * element, of what it shows or of what was typed into it. The service sends a name once for a
 * page load.
 *
 * What using a control is follows the control:
 *
 *   - a text field (`input`, `textarea`): something was typed into it, which is the browser's
 *     `input` event. A text the page itself puts into the field is none. The search field's
 *     family is what the typing came to, which is known when it rests (`CountSearch`);
 *   - a slider (`ngx-slider`): the visitor moved a handle to another value (`userChange`);
 *   - the header of an expansion panel: the panel was opened. The header opens it on a click and
 *     on Enter and Space, and nothing else in the app opens one;
 *   - a select (`mat-select`): its list was opened;
 *   - an option (`mat-option`): the visitor picked it, by a click or a key. A value the page sets
 *     is none;
 *   - the list of an autocomplete (`mat-autocomplete`): the visitor picked one of its options;
 *   - anything else: a click. That is also what a browser makes of Enter and Space on a button,
 *     of Enter on a link and of both on a fold's line, and what the site's own key handlers make
 *     of them on a card's tile and on a filter's button.
 *
 * It stands beside `appAnalyticsEvent` and knows nothing of it: what Google Analytics is told is
 * that directive's, with its labels, for a visitor who accepted. This one is for every visitor.
 * It listens outside Angular's zone, because counting draws nothing.
 */
@Directive({
  selector: '[appCount]',
})
export class CountDirective implements OnInit, OnDestroy {
  private count = inject(CountService)
  private zone = inject(NgZone)
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private header = inject(MatExpansionPanelHeader, { self: true, optional: true })
  private select = inject(MatSelect, { self: true, optional: true })
  private option = inject(MatOption, { self: true, optional: true })
  private choices = inject(MatAutocomplete, { self: true, optional: true })
  private slider = inject(SliderComponent, { self: true, optional: true })
  private searches = inject(CountSearch)

  /** The control's name: one of the service's list. */
  @Input({ required: true }) appCount: ControlName
  /** Which one of the site's own things the control stands for, where its name has a family: a value of the site's data. */
  @Input() countOf: unknown

  private heard: Subscription | null = null
  private listening: string | null = null
  // A control without a family is handed over by its name alone, as it always was.
  private readonly tell = () => this.countOf === undefined
    ? this.count.used(this.appCount)
    : this.count.used(this.appCount, this.countOf as never)
  private readonly typed = () => {
    this.tell()
    if (this.appCount === 'search-typed')
      this.searches.typed()
  }

  constructor() {
    // A click and a typed letter are listened for from the start, before anything else on the
    // element listens: a link that takes its own page away at the click (a card's link on the
    // rules question page) takes with it every listener that has not run yet.
    if (!this.header && !this.select && !this.option && !this.choices && !this.slider) {
      this.listening = /^(INPUT|TEXTAREA)$/.test(this.host.tagName) ? 'input' : 'click'
      this.zone.runOutsideAngular(() => this.host.addEventListener(this.listening, this.heardOn()))
    }
  }

  ngOnInit(): void {
    if (this.header)
      this.heard = this.header.panel.opened.subscribe(this.tell)
    else if (this.select)
      this.heard = this.select.openedChange.subscribe(open => open && this.tell())
    else if (this.option)
      this.heard = this.option.onSelectionChange.subscribe(change => change.isUserInput && this.tell())
    else if (this.choices)
      this.heard = this.choices.optionSelected.subscribe(this.tell)
    else if (this.slider)
      this.heard = this.slider.userChange.subscribe(this.tell)
  }

  ngOnDestroy(): void {
    this.heard?.unsubscribe()
    if (this.listening)
      this.host.removeEventListener(this.listening, this.heardOn())
  }

  private heardOn() {
    return this.listening === 'input' ? this.typed : this.tell
  }
}
