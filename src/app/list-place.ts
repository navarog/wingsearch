import { Injectable } from '@angular/core'

/**
 * Where the list stands: how far down the page, how much of it is drawn (`cards`: its cards, and
 * the rulings that stand before them where the list shows its rulings), and whether the filters
 * are shown.
 */
export interface ListPlace { y: number, cards: number, filters: boolean }

/** The place the list is brought back to, and the language its view is in. */
export interface ListBack extends ListPlace { language: string }

/**
 * The place of the list across a visit to the daily puzzle (since December 2026). The list is taken
 * off the page while the puzzle is shown and drawn anew afterwards, with its first cards and at
 * the page's top. A visitor who comes back from the puzzle by a door of the band finds the list
 * where it stood: the cards that were drawn, the place on the page and the filters shown or
 * hidden as they were left.
 *
 * Two parts meet here and neither knows the other. The list on the page says where it stands for
 * as long as it is drawn (`says`), and stands again where it is told to, once, when it is drawn
 * anew (`again`). ViewAddressService decides when: it notes the place when the list is left for
 * the puzzle, keeps it with the view on the puzzle's entry of the history, and hands it back when
 * the router arrives at the list from the puzzle: by a door, by a finger's drag, which is a door
 * (PageSwipe), and by the browser's Back or Forward where the entry they reach shows the view the
 * puzzle's entry keeps. Never at an entry with another view, and never for a page that was opened
 * by an address.
 *
 * The list also says when it stands (`stands`): at its place again, or as a list that is drawn
 * anew stands. Whoever shows something in the list's stead until then is told once (`whenStands`).
 */
@Injectable({ providedIn: 'root' })
export class ListPlaceService {
  private reader: (() => ListPlace) | null = null
  private back: ListBack | null = null
  private heard: (() => void)[] = []

  /** The list is on the page and says where it stands, until what is handed back here is called. */
  says(reader: () => ListPlace): () => void {
    this.reader = reader
    return () => {
      if (this.reader === reader)
        this.reader = null
    }
  }

  /** Where the list stands now: nothing while no list is on the page. */
  now(): ListPlace | null {
    return this.reader ? this.reader() : null
  }

  /** The list that is drawn next stands at `place` again; with nothing, where a list that is drawn anew stands. */
  comesBack(place: ListBack | null) {
    this.back = place
  }

  /** Where the list that has just been drawn is to stand again: handed out once. */
  again(): ListBack | null {
    const back = this.back
    this.back = null
    return back
  }

  /** Calls `heard` once, the next time a list says that it stands. What is handed back ends the wait. */
  whenStands(heard: () => void): () => void {
    this.heard.push(heard)
    return () => this.heard = this.heard.filter(one => one !== heard)
  }

  /**
   * The list on the page stands: at the place it was to stand at again, with what it had drawn, or
   * where a list that is drawn anew stands. Said by the list, once it is so.
   */
  stands() {
    const heard = this.heard
    this.heard = []
    heard.forEach(one => one())
  }
}
