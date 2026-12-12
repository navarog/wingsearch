import { Directive, ElementRef, HostListener, inject } from '@angular/core'

// A card tile is a `mat-card` with a `routerLink`, not a link or a button: on any other element
// RouterLink makes the host focusable (tabindex 0) but only listens for clicks, so a player who
// tabbed to a tile could not open it. Enter and Space click the tile, which runs everything a
// mouse click runs -- the RouterLink navigation and the count of the press -- and nothing else.
@Directive({
  standalone: false,
  selector: '[appPressToOpen]',
  host: { role: 'button', 'aria-haspopup': 'dialog' },
})
export class PressToOpenDirective {
  private host: HTMLElement = inject(ElementRef).nativeElement

  @HostListener('keydown.enter', ['$event'])
  @HostListener('keydown.space', ['$event'])
  onKey(event: KeyboardEvent) {
    // Only a key pressed on the tile itself, and once per press: holding the key repeats keydown.
    if (event.target !== this.host || event.repeat) return
    // Space would otherwise scroll the list behind the dialog it opens.
    event.preventDefault()
    this.host.click()
  }
}
