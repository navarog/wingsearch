import { Directive, HostListener, inject } from '@angular/core'
import { Router } from '@angular/router'
import { CountService } from './count.service'

@Directive({
  standalone: false,
  selector: '[appLinkWatcher]'
})
export class ApplinkDirective {
  private router = inject(Router)
  private count = inject(CountService)

  @HostListener('click', ['$event.target']) onClick($event) {
    const url: string = $event.getAttribute('applink')
    if (!url)
      return
    if (url.match(/http:\/\/|https:\/\//))
      window.location.href = url
    else {
      // A link to a card in a ruling's text. The count is told that such a link was pressed,
      // and nothing of the link: the card it leads to is counted when its page is drawn.
      if (url.startsWith('/card/'))
        this.count.used('card-link')
      this.router.navigate([url])
    }
  }
}
