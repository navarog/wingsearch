import { Component, OnDestroy, inject, signal } from '@angular/core'
import { Dialog, DialogRef } from '@angular/cdk/dialog'
import { Title } from '@angular/platform-browser'
import { Router } from '@angular/router'
import { Store } from '@ngrx/store'
import { Subscription } from 'rxjs'
import { take } from 'rxjs/operators'
import { HOME_TITLE } from '../display/display.component'
import { RULINGS_PATH, State, isRulingsUrl, selectUrl } from '../store/router'
import { ViewAddressService } from '../view-address.service'
import { RULING_FINDER_TITLE_ID, RulingFinderComponent, RulingFinderData, RulingFinderPlace } from './ruling-finder.component'

/**
 * The link from the list to the rules question page, a door of the band at the page's head
 * (src/app/band), and the one place that opens and closes that
 * page's dialog. The dialog follows the address and nothing else: it is open exactly while the
 * address is `/rulings`, with the question the address carries. A click on the link, a shared link,
 * Back and Forward therefore all go the same way, and closing the dialog is leaving the page.
 *
 * The address has two keepers. The router knows the page (`/rulings`) and nothing of the question;
 * the question (`?ask=`) is kept by ViewAddressService, which is what keeps it from any other script
 * on the page (see "View in the address" in CLAUDE.md). So the page is opened and closed by the
 * router's address, and asks the service for the question when it opens.
 *
 * It is opened through the CDK's `Dialog` and not `MatDialog`. DisplayComponent closes every
 * `MatDialog` whenever the address stops naming a card, which would take this one with it; the CDK
 * service is what `MatDialog` is built on, so the focus trap, Escape, the backdrop and the return of
 * focus are the same.
 */
@Component({
  standalone: false,
  selector: 'app-ruling-finder-link',
  templateUrl: './ruling-finder-link.component.html',
  styleUrls: ['./ruling-finder-link.component.scss']
})
export class RulingFinderLinkComponent implements OnDestroy {
  private store = inject<Store<State>>(Store)
  private router = inject(Router)
  private address = inject(ViewAddressService)
  private dialog = inject(Dialog)
  private title = inject(Title)

  readonly path = '/' + RULINGS_PATH

  private ref: DialogRef<void, RulingFinderComponent> | null = null
  /** The router's address, as last heard. */
  private url = ''
  /** The question on the page, or null on every other page. */
  private question: string | null = null
  /** Whether the address is this page's: its door in the band is then the door of the page a visitor is on. */
  readonly onPage = signal(false)
  // Where the reader was when the address took the dialog away, for the way back (see open()).
  private place: RulingFinderPlace | null = null
  private subscription: Subscription

  constructor() {
    // Subscribed in the constructor, which is before DisplayComponent subscribes (in ngOnInit) to
    // the card the address names. On the way from a question to a card this dialog is therefore
    // gone, and the page released, before the card's dialog opens and pins the page for itself. The
    // other way round the card's dialog would find the page already pinned, pin nothing, and leave
    // the list free to scroll behind it once this one closed.
    this.subscription = this.store.select(selectUrl).subscribe(url => this.moved(url || ''))
    // Back or Forward from one question to another: the router has not moved, the question has.
    this.subscription.add(this.address.questionMoved.subscribe(question => {
      if (this.question !== null) this.show(question)
    }))
  }

  /** The router is at `url`: the rules question page with the question its address asks, or another page. */
  private moved(url: string) {
    this.url = url
    if (!isRulingsUrl(url)) return this.show(null)
    // On the way back from a card this is the entry the card was opened from, with its question in
    // it: a card is left by a step back, by its cross and by Escape as by the browser's Back
    // (WayBackService), so the router never writes this page's address from a card.
    this.show(this.address.question)
  }

  /** The page is to show `question`, or, with null, the address is another page's. */
  private show(question: string | null) {
    if (question === null && this.question === null) return
    const leaving = this.question !== null && question === null
    this.question = question
    this.onPage.set(question !== null)
    // The page has a file of its own (tools/card-pages), served with its own title. As with a
    // card's page, the tab goes back to the title it always had once the person moves on.
    if (leaving && this.title.getTitle() !== HOME_TITLE) this.title.setTitle(HOME_TITLE)
    if (question === null) {
      // Taken away by the address, which is a result's card more often than not. When the person
      // closed it, `ref` is gone already and there is no place to come back to.
      this.place = this.ref ? this.ref.componentInstance.place() : null
      return this.close()
    }
    if (this.ref) return this.ref.componentInstance.showQuestion(question)
    // Back from a card: its dialog is still on its way out, for the same reason as above. With no
    // dialog open this runs at once.
    this.dialog.afterAllClosed.pipe(take(1)).subscribe(() => this.open())
  }

  private open() {
    if (this.ref || this.question === null) return
    // The same question as when the address took the dialog away: the way back from a card, by
    // Back or by closing the card. Any other way here starts at the top.
    const place = this.place?.question === this.question ? this.place : undefined
    this.place = null
    const ref = this.ref = this.dialog.open<void, RulingFinderData, RulingFinderComponent>(RulingFinderComponent, {
      data: place ? { question: this.question, place } : { question: this.question },
      panelClass: 'ruling-finder-panel',
      ariaLabelledBy: RULING_FINDER_TITLE_ID,
      // A link with a question in it opens on its results, and the cursor in the box would raise a
      // phone's keyboard over them. Without a question the box is what the page is for.
      autoFocus: this.question ? 'dialog' : 'input',
      // Only this component closes it for a change of address: Back from one question to another
      // has to keep it open.
      closeOnNavigation: false,
    })
    ref.closed.subscribe(() => {
      // Closed by the person (Escape, the backdrop, the button) and not by the address moving on:
      // leave the page, as closing a card's dialog does.
      if (this.ref !== ref) return
      this.ref = null
      this.router.navigate(['/'])
    })
  }

  private close() {
    const ref = this.ref
    this.ref = null
    ref?.close()
  }

  ngOnDestroy() {
    this.subscription.unsubscribe()
    this.close()
  }
}
