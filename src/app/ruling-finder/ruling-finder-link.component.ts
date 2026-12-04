import { Component, OnDestroy, inject } from '@angular/core'
import { Dialog, DialogRef } from '@angular/cdk/dialog'
import { Title } from '@angular/platform-browser'
import { Router } from '@angular/router'
import { Store } from '@ngrx/store'
import { Subscription } from 'rxjs'
import { take } from 'rxjs/operators'
import { HOME_TITLE } from '../display/display.component'
import { RULINGS_PATH, State, selectRulingQuestion } from '../store/router'
import { RULING_FINDER_TITLE_ID, RulingFinderComponent, RulingFinderData, RulingFinderPlace } from './ruling-finder.component'

/**
 * The link from the list to the rules question page, and the one place that opens and closes that
 * page's dialog. The dialog follows the address and nothing else: it is open exactly while the
 * address is `/rulings`, with the question the address carries. A click on the link, a shared link,
 * Back and Forward therefore all go the same way, and closing the dialog is leaving the page.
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
  private dialog = inject(Dialog)
  private title = inject(Title)

  readonly path = '/' + RULINGS_PATH

  private ref: DialogRef<void, RulingFinderComponent> | null = null
  private question: string | null = null
  // Where the reader was when the address took the dialog away, for the way back (see open()).
  private place: RulingFinderPlace | null = null
  private subscription: Subscription

  constructor() {
    // Subscribed in the constructor, which is before DisplayComponent subscribes (in ngOnInit) to
    // the card the address names. On the way from a question to a card this dialog is therefore
    // gone, and the page released, before the card's dialog opens and pins the page for itself. The
    // other way round the card's dialog would find the page already pinned, pin nothing, and leave
    // the list free to scroll behind it once this one closed.
    this.subscription = this.store.select(selectRulingQuestion).subscribe(question => {
      const leaving = this.question !== null && question === null
      this.question = question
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
    })
  }

  private open() {
    if (this.ref || this.question === null) return
    // The same question as when the address took the dialog away: Back from a card, or the card
    // closed. Any other way here starts at the top.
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
