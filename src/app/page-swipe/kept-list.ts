import { ListLeft } from '../browser-history'
import { ListPlace } from '../list-place'

/** How far past the window's top and foot a row of the list is still kept, in CSS pixels. */
const NEAR = 60

/**
 * The list's page as it was left for the daily puzzle, kept to be shown beside the puzzle while a
 * finger drags the puzzle away (PageSwipe, since December 2026).
 *
 * The app takes the list off the page while the puzzle is shown and draws it anew afterwards, which
 * takes a list of two hundred cards half a second. A drag wants the list at once. So what the list
 * had drawn is kept: the search form's own element with the list in it, as the app left it when it
 * took it off the page. They are the list's own nodes, moved and not copied, and nothing of them is
 * the app's any more: no press reaches them and nothing in them changes. With them a copy of the
 * band and of the footer as they stood above and under the list, and of the page's style sheets:
 * the app takes a part's style sheet out of the page with the part's last element.
 *
 * It is shown in a box that scrolls, at the place the list was left at, so that what sticks to
 * the window's top or foot (the search row, the line that counts the cards) sticks there. Of the
 * list's rows only those near the window are kept: the others would be laid out for nothing, and
 * the room they took is the list's own padding.
 *
 * It is a picture of the list for the time of a drag, and it is given up for the list that the app
 * draws anew as soon as that one stands at its place. It is used only while it is true: for the
 * list that the puzzle's entry of the history keeps, in a window as wide as it was, in the
 * language the page had.
 */
export class KeptList {
  private readonly styles: Node[]
  private readonly band: Node | null
  private readonly foot: Node | null
  private readonly width: number
  private readonly height: number
  private readonly language: string
  private readonly y: number
  /** Takes out the rows that are far from the window: done once the app has taken the list off the page. */
  private prune: (() => void) | null = null
  /** What the puzzle's entry keeps of the list: this is a picture of that list and of no other. */
  private left: ListLeft | null = null
  private page: HTMLElement | null = null

  private constructor(private document: Document, root: HTMLElement, private list: HTMLElement, private place: ListPlace) {
    const view = document.defaultView
    this.styles = Array.from(document.head.querySelectorAll('style')).map(sheet => sheet.cloneNode(true))
    this.band = root.querySelector('app-site-band')?.cloneNode(true) ?? null
    this.foot = root.querySelector(':scope > footer')?.cloneNode(true) ?? null
    this.width = document.documentElement.clientWidth
    this.height = document.documentElement.scrollHeight
    this.language = document.documentElement.lang
    this.y = view.scrollY
    this.prune = this.farRows(view.innerHeight)
  }

  /**
   * The list's page as it stands, read while the list is still on it: null where there is nothing
   * to keep (no list on the page, or a page that a dialog holds still, which stands elsewhere than
   * it says).
   */
  static of(document: Document, root: HTMLElement, place: ListPlace | null): KeptList | null {
    const list = root.querySelector<HTMLElement>(':scope > app-search')
    if (!list || !place || document.documentElement.classList.contains('cdk-global-scrollblock'))
      return null
    return new KeptList(document, root, list, place)
  }

  /** The rows of the list that are far from the window, measured now, and what takes them out later. */
  private farRows(height: number): (() => void) | null {
    const grid = this.list.querySelector<HTMLElement>('.card-grid')
    const rows = grid ? Array.from(grid.children) as HTMLElement[] : []
    if (!grid || !rows.length || !grid.getClientRects().length)
      return null
    const boxes = rows.map(row => row.getBoundingClientRect())
    const near = boxes.map(box => box.bottom > -NEAR && box.top < height + NEAR)
    const first = near.indexOf(true)
    const last = near.lastIndexOf(true)
    const style = this.document.defaultView.getComputedStyle(grid)
    // The room of the rows that go: above the first row that stays, and under the last.
    const above = (first < 0 ? boxes.at(-1).bottom : boxes[first].top) - boxes[0].top
    const under = first < 0 ? 0 : boxes.at(-1).bottom - boxes[last].bottom
    const [top, bottom] = [parseFloat(style.paddingTop) || 0, parseFloat(style.paddingBottom) || 0]
    return () => {
      rows.forEach((row, at) => { if (!near[at]) row.remove() })
      grid.style.paddingTop = `${top + above}px`
      grid.style.paddingBottom = `${bottom + under}px`
    }
  }

  /**
   * The app has taken the list off the page: the rows that are far from the window go, and what
   * the puzzle's entry keeps of the list is noted.
   */
  settle(left: ListLeft | null) {
    this.left = left
    this.prune?.()
    this.prune = null
  }

  /**
   * Whether this is the list that `left` says was left for the puzzle, as a window of this width
   * would show it in the page's language now.
   */
  fits(left: ListLeft | null): boolean {
    const [mine, theirs] = [this.left?.place, left?.place]
    return !!this.left && !!left && this.left.search === left.search
      && !!mine && !!theirs && mine.y === theirs.y && mine.cards === theirs.cards && mine.filters === theirs.filters
      && theirs.y === this.place.y && theirs.cards === this.place.cards && theirs.filters === this.place.filters
      && this.document.documentElement.clientWidth === this.width && this.document.documentElement.lang === this.language
      && !this.list.isConnected
  }

  /** Shows the list in `layer`, a box that cuts what reaches out of it, at the place it was left at. */
  show(layer: HTMLElement) {
    const page = this.page ??= this.document.createElement('div')
    // The shell's own layout: a column that is at least as tall as the window, and as tall as the page was.
    page.style.cssText = `display:flex;flex-direction:column;min-height:max(100%,${this.height}px)`
    if (!page.firstChild)
      page.append(...[this.band, this.list, this.foot].filter(node => !!node))
    layer.append(...this.styles, page)
    layer.scrollTop = this.y
  }

  /** Takes the list out of the layer it was shown in: it is kept for the next drag. */
  hide() {
    this.styles.forEach(sheet => (sheet as Element).remove())
    this.page?.remove()
  }
}
