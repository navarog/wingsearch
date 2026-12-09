import { Directive, ElementRef, Input, NgZone, OnDestroy, OnInit, inject } from '@angular/core'
import { MatAutocomplete } from '@angular/material/autocomplete'
import { MatOption } from '@angular/material/core'
import { MatExpansionPanelHeader } from '@angular/material/expansion'
import { MatSelect } from '@angular/material/select'
import { SliderComponent } from '@angular-slider/ngx-slider'
import { Subscription } from 'rxjs'
import { ControlName, CountService } from './count.service'

/**
 * Tells the count without cookies that a visitor used the control it stands on:
 *
 *     <span appCount="filter-nest" …>
 *
 * The value is a name of the service's list of controls (`CONTROL_NAMES`), and the service sends
 * nothing for any other string. The directive hands over that name and nothing else: nothing of
 * the element, of what it shows or of what was typed into it. The service sends a name once for
 * a page load.
 *
 * What using a control is follows the control:
 *
 *   - a text field (`input`, `textarea`): something was typed into it, which is the browser's
 *     `input` event. A text the page itself puts into the field is none;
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

  /** The control's name: one of the service's list. */
  @Input({ required: true }) appCount: ControlName

  private heard: Subscription | null = null
  private listening: string | null = null
  private readonly used = () => this.count.used(this.appCount)

  ngOnInit(): void {
    if (this.header)
      this.heard = this.header.panel.opened.subscribe(this.used)
    else if (this.select)
      this.heard = this.select.openedChange.subscribe(open => open && this.used())
    else if (this.option)
      this.heard = this.option.onSelectionChange.subscribe(change => change.isUserInput && this.used())
    else if (this.choices)
      this.heard = this.choices.optionSelected.subscribe(this.used)
    else if (this.slider)
      this.heard = this.slider.userChange.subscribe(this.used)
    else {
      this.listening = /^(INPUT|TEXTAREA)$/.test(this.host.tagName) ? 'input' : 'click'
      this.zone.runOutsideAngular(() => this.host.addEventListener(this.listening, this.used))
    }
  }

  ngOnDestroy(): void {
    this.heard?.unsubscribe()
    if (this.listening)
      this.host.removeEventListener(this.listening, this.used)
  }
}
